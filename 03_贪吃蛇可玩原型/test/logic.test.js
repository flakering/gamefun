/* 贪吃蛇逻辑层自动化测试 —— 对应策划案第十三章「测试用例 T01-T14」
 * 运行：nodejs test/logic.test.js */
var L = require('../src/logic.js');

var pass = 0, fail = 0, fails = [];
function ok(name, cond, extra) {
  if (cond) { pass++; }
  else { fail++; fails.push(name + (extra ? ' —— ' + extra : '')); }
}
function eq(name, actual, expect) {
  ok(name, actual === expect, 'actual=' + JSON.stringify(actual) + ' expect=' + JSON.stringify(expect));
}
function fresh(levelId) {
  var s = L.createGame({ mode: 'level', levelId: levelId || 1, seed: 12345 });
  s.rng = function () { return 0.5; };   // 关闭金果/炸弹的随机生成，保证确定性
  s.foods = [];
  return s;
}
function head(s) { return s.snake[0]; }
function putFood(s, type, dx, dy) {
  s.foods = [{ x: head(s).x + (dx || 0), y: head(s).y + (dy || 0), type: type, ttl: L.CFG.FOOD[type].ttl }];
}

/* ---- T01 初始状态与基础移动 ---- */
(function () {
  var s = fresh(1);
  eq('T01 初始蛇长', s.snake.length, 3);
  eq('T01 初始方向向右', s.dir.x + ',' + s.dir.y, '1,0');
  var before = head(s);
  L.step(s);
  eq('T01 向右前进 1 格', head(s).x, before.x + 1);
  eq('T01 未吃食物长度不变', s.snake.length, 3);
  eq('T01 蛇尾让位', s.snake[2].x, before.x - 1);
})();

/* ---- T02 吃普通果实 ---- */
(function () {
  var s = fresh(1);
  putFood(s, 'normal', 1, 0);
  L.step(s);
  eq('T02 长度 +1', s.snake.length, 4);
  eq('T02 分数 +10（×1.0）', s.score, 10);
  eq('T02 连击 +1', s.combo, 1);
  eq('T02 连击计时重置为 3s', s.comboMs, 3000);
})();

/* ---- T03 连击倍率递增 ---- */
(function () {
  var s = fresh(1);
  var gains = [];
  for (var i = 0; i < 3; i++) {
    putFood(s, 'normal', 1, 0);
    L.step(s);
    gains.push(s.score);
  }
  eq('T03 三连吃得分 10/21/33', gains.join('/'), '10/21/33');
  eq('T03 倍率 1.0 → 1.1 → 1.2', [L.multiplier(1), L.multiplier(2), L.multiplier(3)].join('/'), '1/1.1/1.2');
  eq('T03 倍率封顶 ×2.0', L.multiplier(11), 2);
  eq('T03 超过 11 连仍为 ×2.0', L.multiplier(30), 2);
})();

/* ---- T04 连击窗口超时归零 ---- */
(function () {
  var s = fresh(1);
  s.cols = 200;                                  // 拉宽棋盘避免撞墙
  putFood(s, 'normal', 1, 0);
  L.step(s);
  eq('T04 吃到后 combo=1', s.combo, 1);
  s.foods = [];
  var steps = 0;
  while (s.combo > 0 && steps < 40) { L.step(s); steps++; }
  ok('T04 3 秒内未进食则连击归零', s.combo === 0, 'steps=' + steps + ' combo=' + s.combo);
  ok('T04 归零耗时约 3 秒', steps * 180 >= 3000 && steps * 180 <= 3300, 'elapsed=' + steps * 180);
})();

/* ---- T05 撞墙死亡 ---- */
(function () {
  var s = fresh(1);
  s.snake = [{ x: 0, y: 5 }, { x: 1, y: 5 }, { x: 2, y: 5 }];
  s.dir = { x: -1, y: 0 };
  s.items.shield = 0;
  L.step(s);
  eq('T05 撞墙死亡', s.over, true);
  eq('T05 死因=wall', s.deathCause, 'wall');
  eq('T05 未通关', s.won, false);
})();

/* ---- T06 穿墙 buff ---- */
(function () {
  var s = fresh(1);
  s.snake = [{ x: 0, y: 5 }, { x: 1, y: 5 }, { x: 2, y: 5 }];
  s.dir = { x: -1, y: 0 };
  s.items.shield = 0;
  s.buffs.ghostMs = 2000;
  L.step(s);
  eq('T06 穿墙后仍存活', s.over, false);
  eq('T06 从对侧穿出', head(s).x, s.cols - 1);
})();

/* ---- T07 护盾触发 ---- */
(function () {
  var s = fresh(1);
  s.snake = [{ x: 0, y: 5 }, { x: 1, y: 5 }, { x: 2, y: 5 }, { x: 3, y: 5 }, { x: 4, y: 5 }];
  s.dir = { x: -1, y: 0 };
  s.items.shield = 1;
  L.step(s);
  eq('T07 护盾触发后存活', s.over, false);
  eq('T07 护盾被消耗', s.items.shield, 0);
  eq('T07 蛇身截断为 3 节', s.snake.length, 3);
  ok('T07 获得 1.5s 无敌', s.buffs.invincibleMs === 1500, 'inv=' + s.buffs.invincibleMs);
})();

/* ---- T08 撞自己死亡 ---- */
(function () {
  var s = fresh(1);
  s.snake = [{ x: 5, y: 5 }, { x: 4, y: 5 }, { x: 4, y: 4 }, { x: 5, y: 4 }, { x: 6, y: 4 }, { x: 6, y: 5 }];
  s.dir = { x: 0, y: -1 };
  s.items.shield = 0;
  L.step(s);
  eq('T08 撞自己死亡', s.over, true);
  eq('T08 死因=self', s.deathCause, 'self');
})();

/* ---- T09 禁止 180° 反向 ---- */
(function () {
  var s = fresh(1);
  eq('T09 反向输入被拒绝', L.setDirection(s, 'left'), false);
  eq('T09 队列保持为空', s.queue.length, 0);
  eq('T09 方向仍为向右', s.dir.x, 1);
  eq('T09 合法转向被接受', L.setDirection(s, 'up'), true);
  eq('T09 队列中已有 up 时不可再反向 down', L.setDirection(s, 'down'), false);
})();

/* ---- T10 暂停时输入丢弃 ---- */
(function () {
  var s = fresh(1);
  s.paused = true;
  eq('T10 暂停时输入被丢弃', L.setDirection(s, 'up'), false);
  eq('T10 队列为空', s.queue.length, 0);
  s.paused = false;
  L.step(s);
  eq('T10 恢复后方向不变', s.dir.x + ',' + s.dir.y, '1,0');
})();

/* ---- T11 输入缓冲队列（最多 2 个，逐 tick 消费） ---- */
(function () {
  var s = fresh(1);
  eq('T11 入队 up', L.setDirection(s, 'up'), true);
  eq('T11 入队 left', L.setDirection(s, 'left'), true);
  eq('T11 队列已满（第 3 个被拒）', L.setDirection(s, 'down'), false);
  L.step(s);
  eq('T11 第 1 个 tick 执行 up', s.dir.x + ',' + s.dir.y, '0,-1');
  L.step(s);
  eq('T11 第 2 个 tick 执行 left', s.dir.x + ',' + s.dir.y, '-1,0');
})();

/* ---- T12 食物生成合法性 ---- */
(function () {
  var s = L.createGame({ mode: 'level', levelId: 6, seed: 777 });
  var bad = 0, n = 200, checked = 0;
  for (var i = 0; i < n; i++) {
    s.foods = [];
    var f = L.spawnFood(s, 'normal');
    if (!f) continue;
    checked++;
    if (L.hasObstacle(s, f.x, f.y)) bad++;
    for (var j = 0; j < s.snake.length; j++) if (s.snake[j].x === f.x && s.snake[j].y === f.y) bad++;
    if (L.manhattan(f, s.snake[0]) <= L.CFG.FOOD_SAFE_DIST) bad++;
  }
  ok('T12 生成 ' + checked + ' 个食物全部合法（不在蛇身/障碍上、且距蛇头 > 2 格）', bad === 0 && checked > 150, 'bad=' + bad);
})();

/* ---- T13 关卡目标达成即通关 ---- */
(function () {
  var s = fresh(1);              // 1-1 目标：吃 6 个
  for (var i = 0; i < 6; i++) { putFood(s, 'normal', 1, 0); L.step(s); }
  eq('T13 达成目标通关', s.won, true);
  eq('T13 通关时游戏结束', s.over, true);
  eq('T13 三星评价（用时 1.08s ≤ 30s 且未复活）', L.computeStars(s), 3);
  var scoreAtWin = s.score, lenAtWin = s.snake.length;
  putFood(s, 'normal', 1, 0);
  L.step(s);
  eq('T13 通关后不再推进 tick（分数不变）', s.score, scoreAtWin);
  eq('T13 通关后长度不变', s.snake.length, lenAtWin);
})();

/* ---- T14 速度公式 ---- */
(function () {
  eq('T14 长度 3 → 180ms', L.speedTick(3, 1), 180);
  eq('T14 长度 15 → 156ms', L.speedTick(15, 1), 156);
  eq('T14 长度 31 → 124ms', L.speedTick(31, 1), 124);
  eq('T14 长度 63 → 下限 80ms', L.speedTick(63, 1), 80);
  eq('T14 长度 3 + 第 30 关 → 93ms', L.speedTick(3, 30), 93);
  eq('T14 减速道具将 tick ×1.6', (function () {
    var s = fresh(1); s.buffs.slowMs = 5000; return L.currentTickMs(s);
  })(), 288);
})();

/* ---- 补充：金果 / 炸弹 / 道具 / 复活 ---- */
(function () {
  var s = fresh(1);
  putFood(s, 'golden', 1, 0);
  L.step(s);
  eq('金果 +50 分', s.score, 50);
  eq('金果 +2 长度（第 1 tick 后长 4）', s.snake.length, 4);
  L.step(s);
  eq('金果 +2 长度（第 2 tick 后长 5）', s.snake.length, 5);
})();

(function () {
  var s = fresh(7);
  putFood(s, 'normal', 1, 0); L.step(s);       // 先拿 10 分 + combo=1
  putFood(s, 'bomb', 1, 0); L.step(s);
  eq('炸弹果扣 20 分', s.score, 0);
  eq('炸弹果清空连击', s.combo, 0);
  eq('炸弹果不增长', s.snake.length, 4);
})();

(function () {
  var s = fresh(1);
  eq('磁铁可使用', L.useItem(s, 'magnet'), true);
  eq('磁铁库存 -1', s.items.magnet, 0);
  eq('磁铁 buff 生效 8s', s.buffs.magnetMs, 8000);
  eq('同一 buff 生效中不可重复使用', L.useItem(s, 'magnet'), false);
  eq('护盾为被动触发，不可主动使用', L.useItem(s, 'shield'), false);
  eq('无库存道具不可使用', L.useItem(s, 'ghost'), true);   // ghost 仍有 1 个
  eq('ghost 用完后不可再用', L.useItem(s, 'ghost'), false);
})();

(function () {
  var s = fresh(1);
  s.snake = [{ x: 0, y: 5 }, { x: 1, y: 5 }, { x: 2, y: 5 }];
  s.dir = { x: -1, y: 0 }; s.items.shield = 0;
  L.step(s);
  eq('死亡后 revive 成功', L.revive(s), true);
  eq('复活后存活', s.over, false);
  eq('复活次数 = 1', s.revives, 1);
  eq('复活后无敌 1.5s', s.buffs.invincibleMs, 1500);
  eq('复活后安全重生（蛇长 3、朝右、回到出生区）', s.snake.length + '/' + s.dir.x + '/' + s.snake[0].x, '3/1/4');
  ok('复活后蛇头周围 1 格无障碍', (function () {
    for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
      if (L.hasObstacle(s, s.snake[0].x + dx, s.snake[0].y + dy)) return false;
    }
    return true;
  })());
  // 复活后不应立刻二次死亡：连续推进 5 个 tick 仍然存活
  for (var t = 0; t < 5; t++) L.step(s);
  eq('复活后 5 个 tick 内不会二次死亡', s.over, false);
  s.over = true;
  eq('每局仅可复活 1 次', L.revive(s), false);
})();

(function () {
  var s = fresh(1);
  s.score = 800;
  eq('未通关：金币 = floor(score/10)', L.coinsEarned(s), 80);
  s.won = true; s.elapsedMs = 5000; s.revives = 0;   // 用时达标 + 未复活 → 3 星
  eq('通关 3 星：80 + 首通50 + 3星×10 = 160', L.coinsEarned(s), 160);
  s.revives = 1;                                     // 用时达标但用过复活 → 2 星
  eq('通关 2 星：80 + 首通50 + 2星×10 = 150', L.coinsEarned(s), 150);
  s.elapsedMs = 40000; s.revives = 0;                // 超时 → 1 星
  eq('通关 1 星：80 + 首通50 + 1星×10 = 140', L.coinsEarned(s), 140);
  eq('未通关 0 星', L.computeStars((function () { var t = fresh(1); return t; })()), 0);
  var t = fresh(1);
  t.won = true; t.elapsedMs = 40000;
  eq('超时通关 = 1 星', L.computeStars(t), 1);
  t.elapsedMs = 10000; t.revives = 1;
  eq('用时达标但用过复活 = 2 星', L.computeStars(t), 2);
})();

(function () {
  var s = fresh(1);
  eq('暂停时不推进 tick', (function () { s.paused = true; var x = head(s).x; L.step(s); return head(s).x === x; })(), true);
})();

console.log('通过 ' + pass + ' / ' + (pass + fail));
if (fail) {
  console.log('失败用例：');
  fails.forEach(function (f) { console.log('  ✗ ' + f); });
  process.exit(1);
} else {
  console.log('全部用例通过 ✓');
}
