/* 贪吃蛇：蛇行进化 —— 交互与主循环（UI 状态机 + 输入 + 存档） */
(function () {
  'use strict';
  var L = window.SnakeLogic, R = window.SnakeRender, CFG = L.CFG;
  function $(id) { return document.getElementById(id); }

  /* ---------- 存档 ---------- */
  var SAVE_KEY = 'snake_evolve_save_v1';
  function loadSave() {
    var def = { bestEndless: 0, bestLevel: {}, stars: {}, unlocked: 1, coins: 0 };
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return def;
      var o = JSON.parse(raw);
      return {
        bestEndless: o.bestEndless || 0, bestLevel: o.bestLevel || {},
        stars: o.stars || {}, unlocked: o.unlocked || 1, coins: o.coins || 0
      };
    } catch (e) { return def; }
  }
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }
  var save = loadSave();

  /* ---------- 画布 ---------- */
  var canvas = $('game');
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = CFG.COLS * CFG.CELL * dpr;
  canvas.height = CFG.ROWS * CFG.CELL * dpr;
  var renderer = R.createRenderer(canvas);

  /* ---------- 运行时状态 ---------- */
  var state = null;
  var phase = 'home';            // home | levels | playing | paused | result
  var acc = 0, last = 0;
  var pendingCoins = 0, adDoubled = false;
  var curMode = 'level', curLevel = 1;

  var SCREENS = ['screen-home', 'screen-levels', 'screen-pause', 'screen-result'];
  function showScreen(id) {
    SCREENS.forEach(function (s) { $(s).classList.toggle('hidden', s !== id); });
    $('hud').classList.toggle('hidden', !(phase === 'playing' || phase === 'paused'));
  }

  /* ---------- 轻量 toast ---------- */
  var toastEl = document.createElement('div');
  toastEl.style.cssText = 'position:absolute;left:50%;top:16%;transform:translateX(-50%);' +
    'background:rgba(14,26,22,.92);border:1px solid rgba(46,196,142,.45);color:#E8F5F0;' +
    'padding:8px 14px;border-radius:10px;font-size:13px;opacity:0;transition:opacity .2s;' +
    'pointer-events:none;z-index:9;white-space:nowrap;';
  $('stage').appendChild(toastEl);
  var toastTimer = null;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.style.opacity = '1';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.style.opacity = '0'; }, 1300);
  }

  /* ---------- 开局 ---------- */
  function seedNow() { return (Date.now() % 2147483647) ^ Math.floor(Math.random() * 100000); }

  function begin() {
    acc = 0; last = performance.now();
    pendingCoins = 0; adDoubled = false;
    renderer.clearFx();
    phase = 'playing';
    state.paused = false;
    showScreen(null);
  }
  function startLevel(id) {
    curMode = 'level'; curLevel = id;
    state = L.createGame({ mode: 'level', levelId: id, seed: seedNow() });
    begin();
  }
  function startEndless() {
    curMode = 'endless'; curLevel = 0;
    state = L.createGame({ mode: 'endless', seed: seedNow() });
    begin();
  }
  function restart() {
    if (curMode === 'level') startLevel(curLevel); else startEndless();
  }
  function toHome() {
    phase = 'home'; state = null;
    refreshHome();
    showScreen('screen-home');
  }

  function togglePause(force) {
    if (phase === 'playing' || force === true) {
      if (!state || state.over) return;
      phase = 'paused'; state.paused = true;
      $('pause-info').textContent = '分数 ' + state.score + ' · 长度 ' + state.snake.length;
      showScreen('screen-pause');
    } else if (phase === 'paused') {
      phase = 'playing'; state.paused = false;
      acc = 0; showScreen(null);
    }
  }

  /* ---------- 结算 ---------- */
  function finishGame() {
    phase = 'result';
    var won = state.won;
    var stars = L.computeStars(state);

    if (state.mode === 'level') {
      var prev = save.stars[state.levelId] || 0;
      if (stars > prev) save.stars[state.levelId] = stars;
      var k = 'lv' + state.levelId;
      if (state.score > (save.bestLevel[k] || 0)) save.bestLevel[k] = state.score;
      if (won && state.levelId + 1 <= CFG.LEVELS.length) {
        save.unlocked = Math.max(save.unlocked, state.levelId + 1);
      }
    } else {
      if (state.score > save.bestEndless) save.bestEndless = state.score;
    }

    pendingCoins = L.coinsEarned(state);
    save.coins += pendingCoins;
    persist();

    // ---- 填充结算面板 ----
    $('res-title').textContent = won ? '通 关 ！' : '失 败';
    $('res-stars').textContent = won ? ('★'.repeat(stars) + '☆'.repeat(3 - stars)) : '☆☆☆';
    $('res-score').textContent = state.score;
    $('res-best').textContent = state.mode === 'level'
      ? (save.bestLevel['lv' + state.levelId] || 0) : save.bestEndless;
    $('res-coins').textContent = pendingCoins;
    $('res-combo').textContent = state.stats.maxCombo + ' 连（最高 ×' + L.multiplier(state.stats.maxCombo) + '）';

    var reasonEl = $('res-reason');
    if (won) {
      reasonEl.textContent = stars === 3 ? '三星达成：用时 ' + (state.elapsedMs / 1000).toFixed(1) + 's ≤ ' +
        state.level.targetTime + 's，且未使用复活'
        : (stars === 2 ? '两星：用时达标，但用掉了复活次数' : '一星：通关即成功，试试在 ' + state.level.targetTime + 's 内完成');
    } else {
      var map = {
        wall: '撞到了边界 —— 下次进入拐角前提前转向（提示：穿墙道具可救）',
        self: '咬到了自己 —— 身体变长后要给自己留出回旋空间',
        obstacle: '撞上了障碍物 —— 这条路走不通，换一条路线'
      };
      reasonEl.textContent = map[state.deathCause] || '本局结束';
    }

    var canRevive = !won && state.revives < 1;
    $('btn-revive').classList.toggle('hidden', !canRevive);
    $('btn-ad-double').classList.toggle('hidden', pendingCoins <= 0);
    $('btn-ad-double').disabled = false;
    $('btn-ad-double').textContent = '📺 看广告翻倍金币（模拟）';
    var canNext = won && state.mode === 'level' && state.levelId < CFG.LEVELS.length;
    $('btn-next').classList.toggle('hidden', !canNext);
    $('btn-next').textContent = '下一关 ' + (state.mode === 'level' ? (state.levelId + 1) : '') + ' →';

    showScreen('screen-result');
  }

  /* ---------- 主循环 ---------- */
  function frame(now) {
    var dt = last ? Math.min(120, now - last) : 16;
    last = now;

    if (state && phase === 'playing') {
      acc += dt;
      var guard = 0;
      while (phase === 'playing' && !state.over && guard++ < 12) {
        var need = L.currentTickMs(state);
        if (acc < need) break;
        acc -= need;
        var ev = L.step(state);
        renderer.applyEvents(ev);
      }
      if (state.over) finishGame();
    }

    if (state) renderer.draw(state, now);
    updateHud();
    requestAnimationFrame(frame);
  }

  /* ---------- HUD ---------- */
  var hudCache = {};
  function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
  function setWidth(id, pct) {
    var v = Math.max(0, Math.min(100, pct)).toFixed(0) + '%';
    if (hudCache['w' + id] !== v) { hudCache['w' + id] = v; $(id).style.width = v; }
  }
  function updateHud() {
    if (!state || (phase !== 'playing' && phase !== 'paused')) return;
    setText('hud-score', String(state.score));
    setText('hud-timer', (state.elapsedMs / 1000).toFixed(1) + 's');

    if (state.mode === 'level' && state.level) {
      var lv = state.level;
      setText('hud-goal-label', '目标：' + (lv.goalType === 'eat' ? '吃 ' + lv.goalValue + ' 个' : '达到 ' + lv.goalValue + ' 分'));
      var cur = lv.goalType === 'eat' ? state.eaten : state.score;
      setText('hud-goal', cur + ' / ' + lv.goalValue);
      setWidth('hud-goal-bar', cur / lv.goalValue * 100);
    } else {
      setText('hud-goal-label', '长度');
      setText('hud-goal', String(state.snake.length));
      setWidth('hud-goal-bar', state.snake.length / 50 * 100);
    }

    var comboEl = $('hud-combo');
    if (state.combo >= 2) {
      comboEl.classList.add('active');
      setText('hud-combo-text', '连击 ' + state.combo + ' 连　×' + L.multiplier(state.combo).toFixed(1));
      setWidth('hud-combo-bar', state.comboMs / CFG.COMBO_WINDOW * 100);
    } else {
      comboEl.classList.remove('active');
      setText('hud-combo-text', '连击 ×1.0（3 秒内连吃两颗即可起连击）');
      setWidth('hud-combo-bar', 0);
    }

    ['shield', 'ghost', 'magnet', 'slow'].forEach(function (k) {
      var btn = document.querySelector('[data-item="' + k + '"]');
      if (!btn) return;
      $('cnt-' + k).textContent = state.items[k];
      btn.classList.toggle('off', state.items[k] <= 0);
      btn.classList.toggle('on', k !== 'shield' && state.buffs[k + 'Ms'] > 0);
    });
  }

  /* ---------- 输入 ---------- */
  var KEYMAP = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right'
  };
  var ITEMKEY = { '1': 'shield', '2': 'ghost', '3': 'magnet', '4': 'slow' };

  window.addEventListener('keydown', function (e) {
    var k = e.key;
    if (k === ' ' || k === 'Spacebar') {
      e.preventDefault();
      if (phase === 'playing' || phase === 'paused') togglePause();
      return;
    }
    if (phase !== 'playing' || !state) {
      if ((k === 'r' || k === 'R') && phase === 'result') restart();
      return;
    }
    if (KEYMAP[k]) { e.preventDefault(); L.setDirection(state, KEYMAP[k]); return; }
    if (ITEMKEY[k]) { e.preventDefault(); useItem(ITEMKEY[k]); return; }
    if (k === 'r' || k === 'R') { restart(); }
  });

  function useItem(key) {
    if (phase !== 'playing' || !state) return;
    if (key === 'shield') { toast('护盾会在致命撞击时自动触发，无需手动使用'); return; }
    if (state.items[key] <= 0) { toast(CFG.ITEMS[key].name + ' 已用完'); return; }
    if (state.buffs[key + 'Ms'] > 0) { toast(CFG.ITEMS[key].name + ' 正在生效中'); return; }
    L.useItem(state, key);
    renderer.applyEvents(state.events);
  }

  // 触屏滑动
  var tsx = 0, tsy = 0, touching = false;
  canvas.addEventListener('touchstart', function (e) {
    var t = e.changedTouches[0]; tsx = t.clientX; tsy = t.clientY; touching = true;
    e.preventDefault();
  }, { passive: false });
  canvas.addEventListener('touchend', function (e) {
    if (!touching) return; touching = false;
    var t = e.changedTouches[0];
    var dx = t.clientX - tsx, dy = t.clientY - tsy;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 12) return;
    if (phase !== 'playing' || !state) return;
    if (Math.abs(dx) > Math.abs(dy)) L.setDirection(state, dx > 0 ? 'right' : 'left');
    else L.setDirection(state, dy > 0 ? 'down' : 'up');
    e.preventDefault();
  }, { passive: false });

  // 道具按钮
  Array.prototype.forEach.call(document.querySelectorAll('[data-item]'), function (btn) {
    btn.addEventListener('click', function () { useItem(btn.getAttribute('data-item')); });
  });
  $('btn-pause').addEventListener('click', function () { togglePause(); });

  /* ---------- 界面按钮 ---------- */
  $('btn-endless').addEventListener('click', startEndless);
  $('btn-levels').addEventListener('click', function () {
    renderLevels(); phase = 'levels'; showScreen('screen-levels');
  });
  $('btn-levels-back').addEventListener('click', toHome);
  $('btn-resume').addEventListener('click', function () { togglePause(); });
  $('btn-restart').addEventListener('click', restart);
  $('btn-quit').addEventListener('click', toHome);
  $('btn-again').addEventListener('click', restart);
  $('btn-home').addEventListener('click', toHome);
  $('btn-next').addEventListener('click', function () {
    if (state && state.mode === 'level' && state.levelId < CFG.LEVELS.length) startLevel(state.levelId + 1);
  });
  $('btn-revive').addEventListener('click', function () {
    if (!state || state.won) return;
    save.coins -= pendingCoins; pendingCoins = 0; adDoubled = false; persist();   // 撤回本次结算，复活后重算
    if (!L.revive(state)) { toast('本局复活次数已用完'); return; }
    renderer.applyEvents(state.events);
    phase = 'playing'; acc = 0; state.paused = false; showScreen(null);
    toast('已复活，获得 1.5 秒无敌');
  });
  $('btn-ad-double').addEventListener('click', function () {
    if (adDoubled || pendingCoins <= 0) return;
    save.coins += pendingCoins; persist();
    $('res-coins').textContent = pendingCoins * 2;
    adDoubled = true;
    var b = $('btn-ad-double');
    b.disabled = true; b.textContent = '✓ 已翻倍 +' + pendingCoins;
    toast('（原型模拟：真实版本此处播放激励视频）');
  });

  /* ---------- 关卡列表 / 主界面刷新 ---------- */
  function renderLevels() {
    var grid = $('level-grid');
    grid.innerHTML = '';
    for (var i = 1; i <= CFG.LEVELS.length; i++) {
      (function (id) {
        var unlocked = id <= save.unlocked;
        var st = save.stars[id] || 0;
        var b = document.createElement('button');
        b.className = 'lv' + (unlocked ? '' : ' locked') + (st === 3 ? ' perfect' : '');
        b.innerHTML = '<b>' + id + '</b><span>' + (unlocked ? '★'.repeat(st) + '☆'.repeat(3 - st) : '🔒') + '</span>';
        b.addEventListener('click', function () {
          if (!unlocked) { toast('先通过第 ' + (id - 1) + ' 关解锁'); return; }
          startLevel(id);
        });
        grid.appendChild(b);
      })(i);
    }
  }
  function refreshHome() {
    $('home-best').textContent = save.bestEndless;
    var total = 0;
    for (var k in save.stars) if (save.stars.hasOwnProperty(k)) total += save.stars[k];
    $('home-stars').textContent = total + ' / ' + (CFG.LEVELS.length * 3);
    $('home-coins').textContent = save.coins;
  }

  /* ---------- 切后台自动暂停 ---------- */
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && phase === 'playing') togglePause(true);
  });
  window.addEventListener('blur', function () { if (phase === 'playing') togglePause(true); });

  /* ---------- 启动 ---------- */
  refreshHome();
  showScreen('screen-home');
  requestAnimationFrame(frame);
})();
