/* 贪吃蛇：蛇行进化 —— 纯逻辑层（不依赖 DOM / Canvas，可在 Node 中单测）
 * 所有数值与《贪吃蛇_完整策划案.md》第 6 章、Excel 数值表保持同一口径。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SnakeLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CFG = {
    COLS: 18, ROWS: 24, CELL: 24,
    INIT_LEN: 3,
    BASE_TICK: 180, ACCEL_PER_SEG: 8, ACCEL_PER_LEVEL: 3, MIN_TICK: 80,
    COMBO_WINDOW: 3000, COMBO_STEP: 0.1, COMBO_CAP: 10,
    FOOD_SAFE_DIST: 2,
    INPUT_QUEUE_MAX: 2,
    FOOD: {
      normal: { score: 10, grow: 1, ttl: 0, prob: 1 },
      golden: { score: 50, grow: 2, ttl: 8000, prob: 0.12 },
      bomb:   { score: -20, grow: 0, ttl: 6000, prob: 0.10, minLevel: 6 }
    },
    ITEMS: {
      shield: { name: '护盾', duration: 0, invincible: 1500 },
      ghost:  { name: '穿墙', duration: 6000 },
      magnet: { name: '磁铁', duration: 8000, range: 3 },
      slow:   { name: '减速', duration: 8000, factor: 1.6 }
    },
    // 30 关配置（与 Excel「04_关卡配置」一致）
    LEVELS: [
      { id: 1,  chapter: 1, goalType: 'eat',   goalValue: 6,    obstacles: 0,  targetTime: 30 },
      { id: 2,  chapter: 1, goalType: 'eat',   goalValue: 8,    obstacles: 0,  targetTime: 35 },
      { id: 3,  chapter: 1, goalType: 'eat',   goalValue: 10,   obstacles: 0,  targetTime: 40 },
      { id: 4,  chapter: 1, goalType: 'eat',   goalValue: 12,   obstacles: 0,  targetTime: 45 },
      { id: 5,  chapter: 1, goalType: 'eat',   goalValue: 14,   obstacles: 0,  targetTime: 50 },
      { id: 6,  chapter: 1, goalType: 'eat',   goalValue: 16,   obstacles: 0,  targetTime: 55 },
      { id: 7,  chapter: 2, goalType: 'eat',   goalValue: 18,   obstacles: 2,  targetTime: 55 },
      { id: 8,  chapter: 2, goalType: 'eat',   goalValue: 20,   obstacles: 3,  targetTime: 60 },
      { id: 9,  chapter: 2, goalType: 'eat',   goalValue: 22,   obstacles: 4,  targetTime: 65 },
      { id: 10, chapter: 2, goalType: 'eat',   goalValue: 24,   obstacles: 5,  targetTime: 70 },
      { id: 11, chapter: 2, goalType: 'score', goalValue: 800,  obstacles: 6,  targetTime: 75 },
      { id: 12, chapter: 2, goalType: 'eat',   goalValue: 26,   obstacles: 6,  targetTime: 75 },
      { id: 13, chapter: 3, goalType: 'eat',   goalValue: 28,   obstacles: 4,  targetTime: 75 },
      { id: 14, chapter: 3, goalType: 'eat',   goalValue: 30,   obstacles: 5,  targetTime: 80 },
      { id: 15, chapter: 3, goalType: 'eat',   goalValue: 32,   obstacles: 6,  targetTime: 85 },
      { id: 16, chapter: 3, goalType: 'score', goalValue: 1500, obstacles: 7,  targetTime: 90 },
      { id: 17, chapter: 3, goalType: 'eat',   goalValue: 35,   obstacles: 8,  targetTime: 90 },
      { id: 18, chapter: 3, goalType: 'eat',   goalValue: 38,   obstacles: 8,  targetTime: 90 },
      { id: 19, chapter: 4, goalType: 'score', goalValue: 1800, obstacles: 8,  targetTime: 90 },
      { id: 20, chapter: 4, goalType: 'eat',   goalValue: 40,   obstacles: 10, targetTime: 95 },
      { id: 21, chapter: 4, goalType: 'score', goalValue: 2200, obstacles: 10, targetTime: 100 },
      { id: 22, chapter: 4, goalType: 'eat',   goalValue: 44,   obstacles: 12, targetTime: 100 },
      { id: 23, chapter: 4, goalType: 'score', goalValue: 2600, obstacles: 12, targetTime: 110 },
      { id: 24, chapter: 4, goalType: 'eat',   goalValue: 48,   obstacles: 14, targetTime: 110 },
      { id: 25, chapter: 5, goalType: 'score', goalValue: 3000, obstacles: 10, targetTime: 110 },
      { id: 26, chapter: 5, goalType: 'score', goalValue: 3200, obstacles: 12, targetTime: 115 },
      { id: 27, chapter: 5, goalType: 'score', goalValue: 3400, obstacles: 14, targetTime: 120 },
      { id: 28, chapter: 5, goalType: 'score', goalValue: 3600, obstacles: 14, targetTime: 120 },
      { id: 29, chapter: 5, goalType: 'score', goalValue: 3800, obstacles: 16, targetTime: 125 },
      { id: 30, chapter: 5, goalType: 'score', goalValue: 4000, obstacles: 18, targetTime: 130 }
    ]
  };

  var DIRS = {
    up: { x: 0, y: -1 }, down: { x: 0, y: 1 },
    left: { x: -1, y: 0 }, right: { x: 1, y: 0 }
  };
  var DIR_NAMES = ['up', 'down', 'left', 'right'];

  /* ---------- 工具 ---------- */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function manhattan(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }
  function sameCell(a, b) { return a.x === b.x && a.y === b.y; }
  function hasObstacle(state, x, y) {
    for (var i = 0; i < state.obstacles.length; i++) {
      if (state.obstacles[i].x === x && state.obstacles[i].y === y) return true;
    }
    return false;
  }
  function hitsBody(body, x, y) {
    for (var i = 0; i < body.length; i++) if (body[i].x === x && body[i].y === y) return true;
    return false;
  }
  function normalizeDir(d) {
    if (typeof d === 'string') return DIRS[d] || null;
    if (d && typeof d.x === 'number' && typeof d.y === 'number') return { x: d.x, y: d.y };
    return null;
  }

  /* ---------- 公式 ---------- */
  // tickMs = clamp(180 − floor((len−3)/4)×8 − (level−1)×3, 80, 180)
  function speedTick(len, level) {
    var lv = level || 1;
    var t = CFG.BASE_TICK - Math.floor((len - CFG.INIT_LEN) / 4) * CFG.ACCEL_PER_SEG - (lv - 1) * CFG.ACCEL_PER_LEVEL;
    return clamp(t, CFG.MIN_TICK, CFG.BASE_TICK);
  }
  // 连击倍率 = 1 + min(combo−1, 10) × 0.1
  function multiplier(combo) {
    if (combo <= 1) return 1;
    return Math.round((1 + Math.min(combo - 1, CFG.COMBO_CAP) * CFG.COMBO_STEP) * 100) / 100;
  }
  function currentTickMs(state) {
    var t = speedTick(state.snake.length, state.speedLevel);
    if (state.buffs.slowMs > 0) t = Math.round(t * CFG.ITEMS.slow.factor);
    return t;
  }
  function getLevelConfig(levelId) {
    for (var i = 0; i < CFG.LEVELS.length; i++) if (CFG.LEVELS[i].id === levelId) return CFG.LEVELS[i];
    return CFG.LEVELS[0];
  }

  /* ---------- 创建对局 ---------- */
  function createGame(opts) {
    opts = opts || {};
    var mode = opts.mode === 'endless' ? 'endless' : 'level';
    var levelId = mode === 'level' ? clamp(opts.levelId || 1, 1, CFG.LEVELS.length) : 0;
    var lv = mode === 'level' ? getLevelConfig(levelId) : null;
    var seed = (opts.seed === undefined || opts.seed === null) ? (Date.now() % 2147483647) : opts.seed;
    var rng = mulberry32(seed);

    var startY = Math.floor(CFG.ROWS / 2);
    var snake = [];
    for (var i = 0; i < CFG.INIT_LEN; i++) snake.push({ x: CFG.INIT_LEN - i + 1, y: startY });

    var counts = opts.items || { shield: 1, ghost: 1, magnet: 1, slow: 1 };

    var state = {
      mode: mode,
      levelId: levelId,
      level: lv,
      cols: CFG.COLS, rows: CFG.ROWS,
      speedLevel: mode === 'level' ? levelId : 1,
      snake: snake,
      dir: { x: 1, y: 0 },
      queue: [],
      pendingGrow: 0,
      foods: [],
      obstacles: [],
      score: 0,
      eaten: 0,
      combo: 0,
      comboMs: 0,
      elapsedMs: 0,
      tickMs: CFG.BASE_TICK,
      alive: true,
      over: false,
      won: false,
      paused: false,
      deathCause: null,
      revives: 0,
      items: { shield: counts.shield || 0, ghost: counts.ghost || 0, magnet: counts.magnet || 0, slow: counts.slow || 0 },
      buffs: { ghostMs: 0, magnetMs: 0, slowMs: 0, invincibleMs: 0 },
      stats: { foods: 0, bombs: 0, shields: 0, maxCombo: 0, wraps: 0 },
      events: [],
      rng: rng,
      seed: seed
    };

    if (lv && lv.obstacles > 0) generateObstacles(state, lv.obstacles);
    spawnFood(state, 'normal');
    state.rng = rng;
    return state;
  }

  function generateObstacles(state, count) {
    var startY = Math.floor(state.rows / 2);
    var placed = 0, guard = 0;
    while (placed < count && guard < 2000) {
      guard++;
      var x = Math.floor(state.rng() * state.cols);
      var y = Math.floor(state.rng() * state.rows);
      // 出生区（蛇初始所在行 + 右侧 6 格）与边界内 1 格不放障碍
      if (y === startY && x < 8) continue;
      if (x === 0 || y === 0 || x === state.cols - 1 || y === state.rows - 1) continue;
      var bad = false;
      for (var i = 0; i < state.obstacles.length; i++) {
        if (state.obstacles[i].x === x && state.obstacles[i].y === y) { bad = true; break; }
      }
      if (bad) continue;
      for (var j = 0; j < state.snake.length; j++) {
        if (state.snake[j].x === x && state.snake[j].y === y) { bad = true; break; }
      }
      if (bad) continue;
      state.obstacles.push({ x: x, y: y });
      placed++;
    }
  }

  function cellFree(state, x, y, avoidHeadDist, ignoreFoods) {
    if (x < 0 || x >= state.cols || y < 0 || y >= state.rows) return false;
    for (var i = 0; i < state.snake.length; i++) if (state.snake[i].x === x && state.snake[i].y === y) return false;
    if (hasObstacle(state, x, y)) return false;
    if (!ignoreFoods) {
      for (var j = 0; j < state.foods.length; j++) if (state.foods[j].x === x && state.foods[j].y === y) return false;
    }
    if (avoidHeadDist && state.snake.length) {
      if (manhattan({ x: x, y: y }, state.snake[0]) <= avoidHeadDist) return false;
    }
    return true;
  }

  function randomFreeCell(state, avoidHeadDist) {
    var total = state.cols * state.rows;
    for (var tryN = 0; tryN < 400; tryN++) {
      var x = Math.floor(state.rng() * state.cols);
      var y = Math.floor(state.rng() * state.rows);
      if (cellFree(state, x, y, avoidHeadDist)) return { x: x, y: y };
    }
    // 退化：全盘扫描（棋盘快满时）
    for (var yy = 0; yy < state.rows; yy++) {
      for (var xx = 0; xx < state.cols; xx++) {
        if (cellFree(state, xx, yy, 0)) return { x: xx, y: yy };
      }
    }
    return null;
  }

  function spawnFood(state, type) {
    var def = CFG.FOOD[type];
    if (!def) return null;
    var cell = randomFreeCell(state, CFG.FOOD_SAFE_DIST);
    if (!cell) return null;
    var food = { x: cell.x, y: cell.y, type: type, ttl: def.ttl };
    state.foods.push(food);
    state.events.push({ type: 'spawn', food: type, x: cell.x, y: cell.y });
    return food;
  }

  function ensureFoods(state) {
    var hasNormal = false, hasGolden = false, hasBomb = false;
    for (var i = 0; i < state.foods.length; i++) {
      var t = state.foods[i].type;
      if (t === 'normal') hasNormal = true;
      if (t === 'golden') hasGolden = true;
      if (t === 'bomb') hasBomb = true;
    }
    if (!hasNormal) {
      if (!spawnFood(state, 'normal')) { win(state, 'full'); return; }
    }
    if (state.over) return;
    if (!hasGolden && state.rng() < CFG.FOOD.golden.prob) spawnFood(state, 'golden');
    if (!hasBomb && state.speedLevel >= CFG.FOOD.bomb.minLevel && state.rng() < CFG.FOOD.bomb.prob) spawnFood(state, 'bomb');
  }

  function magnetPull(state) {
    var head = state.snake[0];
    var range = CFG.ITEMS.magnet.range;
    for (var i = 0; i < state.foods.length; i++) {
      var f = state.foods[i];
      if (f.type === 'bomb') continue;
      if (manhattan(f, head) > range) continue;
      var dx = head.x - f.x, dy = head.y - f.y;
      var nx = f.x, ny = f.y;
      if (Math.abs(dx) >= Math.abs(dy)) { if (dx !== 0) nx += dx > 0 ? 1 : -1; }
      else { if (dy !== 0) ny += dy > 0 ? 1 : -1; }
      if (nx === head.x && ny === head.y) continue;
      var blocked = false;
      for (var j = 0; j < state.snake.length; j++) if (state.snake[j].x === nx && state.snake[j].y === ny) { blocked = true; break; }
      if (!blocked && hasObstacle(state, nx, ny)) blocked = true;
      for (var k = 0; k < state.foods.length; k++) {
        if (k !== i && state.foods[k].x === nx && state.foods[k].y === ny) blocked = true;
      }
      if (!blocked) { f.x = nx; f.y = ny; }
    }
  }

  /* ---------- 输入 ---------- */
  function setDirection(state, d) {
    if (state.over || state.paused) return false;   // 暂停/结束时的输入直接丢弃
    var nd = normalizeDir(d);
    if (!nd) return false;
    var last = state.queue.length ? state.queue[state.queue.length - 1] : state.dir;
    if (nd.x === -last.x && nd.y === -last.y) return false;  // 禁止 180° 反向
    if (nd.x === last.x && nd.y === last.y) return false;    // 同向不重复入队
    if (state.queue.length >= CFG.INPUT_QUEUE_MAX) return false;
    state.queue.push(nd);
    return true;
  }

  function useItem(state, key) {
    if (state.over || state.paused) return false;
    var def = CFG.ITEMS[key];
    if (!def) return false;
    if (key === 'shield') {
      // 护盾是被动触发型，此处不消耗
      return false;
    }
    if (state.items[key] <= 0) return false;
    var buffKey = key + 'Ms';
    if (state.buffs[buffKey] > 0) return false;   // 已在生效中
    state.items[key] -= 1;
    state.buffs[buffKey] = def.duration;
    state.events.push({ type: 'item', item: key });
    return true;
  }

  /* ---------- 结算相关 ---------- */
  function die(state, cause, x, y) {
    state.alive = false; state.over = true; state.won = false; state.deathCause = cause;
    var head = state.snake[0];
    state.events.push({ type: 'die', cause: cause, x: x === undefined ? head.x : x, y: y === undefined ? head.y : y });
  }
  function win(state, cause) {
    if (state.over) return;
    state.over = true; state.won = true; state.alive = false;
    state.events.push({ type: 'win', cause: cause || 'goal' });
  }
  function triggerShield(state, cause) {
    state.items.shield -= 1;
    state.snake = state.snake.slice(0, Math.min(3, state.snake.length));
    state.pendingGrow = 0;
    state.buffs.invincibleMs = CFG.ITEMS.shield.invincible;
    state.stats.shields += 1;
    state.events.push({ type: 'shield', cause: cause });
  }
  function computeStars(state) {
    if (!state.won) return 0;
    var lv = state.level;
    var stars = 1;
    if (lv && state.elapsedMs <= lv.targetTime * 1000) stars = 2;
    if (stars === 2 && state.revives === 0) stars = 3;
    return stars;
  }
  function coinsEarned(state) {
    var base = Math.floor(state.score / 10);
    if (state.won && state.level) {
      base += 50 + (state.level.chapter - 1) * 25;   // 首通奖励
      base += computeStars(state) * 10;              // 每颗星 +10
    }
    return base;
  }
  // 安全重生：把蛇放回棋盘中央附近，清掉周围障碍，避免「复活即二次死亡」
  function safeRespawn(state) {
    var sy = Math.floor(state.rows / 2);
    var sx = 4;
    var found = false;
    for (var attempt = 0; attempt < 30 && !found; attempt++) {
      var clear = true;
      for (var dy = -1; dy <= 1 && clear; dy++) {
        for (var dx = -1; dx <= 1; dx++) {
          if (hasObstacle(state, sx + dx, sy + dy)) { clear = false; break; }
        }
      }
      if (clear) { found = true; break; }
      sy = ((sy + 2) % (state.rows - 2)) + 1;
    }
    state.snake = [{ x: sx, y: sy }, { x: sx - 1, y: sy }, { x: sx - 2, y: sy }];
    state.dir = { x: 1, y: 0 };
    state.queue = [];
    // 清掉出生点 1 格内的障碍与食物，保证重生安全
    state.obstacles = state.obstacles.filter(function (o) {
      return Math.abs(o.x - sx) > 1 || Math.abs(o.y - sy) > 1;
    });
    state.foods = state.foods.filter(function (f) {
      return Math.abs(f.x - sx) > 1 || Math.abs(f.y - sy) > 1;
    });
    if (state.snake.length >= 3 && state.foods.length === 0) spawnFood(state, 'normal');
  }

  function revive(state) {
    if (!state.over || state.won || state.revives >= 1) return false;
    state.revives += 1;
    state.over = false; state.alive = true; state.won = false; state.deathCause = null;
    safeRespawn(state);
    state.pendingGrow = 0;
    state.combo = 0; state.comboMs = 0;
    state.buffs.invincibleMs = CFG.ITEMS.shield.invincible;
    state.events.push({ type: 'revive' });
    return true;
  }

  function advanceTimers(state, dt) {
    var b = state.buffs;
    b.ghostMs = Math.max(0, b.ghostMs - dt);
    b.magnetMs = Math.max(0, b.magnetMs - dt);
    b.slowMs = Math.max(0, b.slowMs - dt);
    b.invincibleMs = Math.max(0, b.invincibleMs - dt);
    if (state.combo > 0) {
      state.comboMs = Math.max(0, state.comboMs - dt);
      if (state.comboMs <= 0) state.combo = 0;
    }
    for (var i = state.foods.length - 1; i >= 0; i--) {
      var f = state.foods[i];
      if (f.ttl > 0) {
        f.ttl -= dt;
        if (f.ttl <= 0) {
          state.events.push({ type: 'expire', food: f.type, x: f.x, y: f.y });
          state.foods.splice(i, 1);
        }
      }
    }
  }

  /* ---------- 主循环：推进一个 tick ---------- */
  function step(state) {
    if (state.over || state.paused) return state.events;
    state.events = [];

    var usedTick = currentTickMs(state);
    state.tickMs = usedTick;
    // 时间推进放在 tick 开始：保证本 tick 内新设置的计时器（连击/无敌）不会被立刻扣掉
    state.elapsedMs += usedTick;
    advanceTimers(state, usedTick);

    if (state.queue.length > 0) state.dir = state.queue.shift();

    var head = state.snake[0];
    var nx = head.x + state.dir.x;
    var ny = head.y + state.dir.y;
    var wrapped = false;

    // 1. 撞墙
    if (nx < 0 || nx >= state.cols || ny < 0 || ny >= state.rows) {
      if (state.buffs.ghostMs > 0) {
        nx = (nx + state.cols) % state.cols;
        ny = (ny + state.rows) % state.rows;
        wrapped = true;
        state.stats.wraps += 1;
        state.events.push({ type: 'wrap', x: nx, y: ny });
      } else if (state.items.shield > 0 && state.buffs.invincibleMs <= 0) {
        triggerShield(state, 'wall');
        return state.events;
      } else {
        die(state, 'wall', head.x, head.y);
        return state.events;
      }
    }

    // 2. 目标格判定
    var foodIdx = -1;
    for (var i = 0; i < state.foods.length; i++) {
      if (state.foods[i].x === nx && state.foods[i].y === ny) { foodIdx = i; break; }
    }
    var food = foodIdx >= 0 ? state.foods[foodIdx] : null;
    var willGrow = !!(food && CFG.FOOD[food.type].grow > 0);
    var tailMoves = state.pendingGrow <= 0 && !willGrow;

    if (hasObstacle(state, nx, ny)) {
      if (state.items.shield > 0 && state.buffs.invincibleMs <= 0) {
        triggerShield(state, 'obstacle');
        return state.events;
      }
      die(state, 'obstacle', head.x, head.y);
      return state.events;
    }

    var body = tailMoves ? state.snake.slice(0, state.snake.length - 1) : state.snake.slice();
    if (hitsBody(body, nx, ny) && state.buffs.invincibleMs <= 0) {
      if (state.items.shield > 0) {
        triggerShield(state, 'self');
        return state.events;
      }
      die(state, 'self', head.x, head.y);
      return state.events;
    }

    // 3. 移动 + 吃
    state.snake.unshift({ x: nx, y: ny });
    var grow = 0;
    if (food) {
      if (food.type === 'bomb') {
        state.score = Math.max(0, state.score - 20);
        state.combo = 0; state.comboMs = 0;
        state.foods.splice(foodIdx, 1);
        state.stats.bombs += 1;
        state.events.push({ type: 'bomb', x: nx, y: ny, score: state.score });
      } else {
        state.combo += 1;
        state.comboMs = CFG.COMBO_WINDOW;
        if (state.combo > state.stats.maxCombo) state.stats.maxCombo = state.combo;
        var mult = multiplier(state.combo);
        var gain = Math.floor(CFG.FOOD[food.type].score * mult);
        state.score += gain;
        grow = CFG.FOOD[food.type].grow;
        state.eaten += 1;
        state.stats.foods += 1;
        state.foods.splice(foodIdx, 1);
        state.events.push({
          type: 'eat', foodType: food.type, x: nx, y: ny,
          gain: gain, mult: mult, combo: state.combo, score: state.score
        });
      }
    }
    state.pendingGrow += grow;
    if (state.pendingGrow > 0) state.pendingGrow -= 1;
    else state.snake.pop();

    // 4. 磁铁吸附
    if (state.buffs.magnetMs > 0) magnetPull(state);

    // 5. 食物维护（含满屏判定）
    ensureFoods(state);
    if (state.over) return state.events;

    // 6. 关卡目标判定（目标优先于任何后续判定）
    if (state.mode === 'level' && state.level) {
      var lv = state.level;
      if (lv.goalType === 'eat' && state.eaten >= lv.goalValue) win(state, 'goal');
      else if (lv.goalType === 'score' && state.score >= lv.goalValue) win(state, 'goal');
    }
    return state.events;
  }

  return {
    CFG: CFG, DIRS: DIRS, DIR_NAMES: DIR_NAMES,
    createGame: createGame, step: step, setDirection: setDirection, useItem: useItem,
    revive: revive, safeRespawn: safeRespawn, computeStars: computeStars, coinsEarned: coinsEarned,
    speedTick: speedTick, multiplier: multiplier, currentTickMs: currentTickMs,
    spawnFood: spawnFood, getLevelConfig: getLevelConfig,
    manhattan: manhattan, sameCell: sameCell, cellFree: cellFree, hasObstacle: hasObstacle,
    _mulberry32: mulberry32
  };
});
