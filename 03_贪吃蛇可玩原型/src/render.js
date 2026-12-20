/* 贪吃蛇：蛇行进化 —— Canvas 渲染层（只负责画，不含任何玩法逻辑） */
(function (root) {
  'use strict';
  var L = root.SnakeLogic;
  var CFG = L.CFG;
  var CELL = CFG.CELL;

  var COL = {
    bg: '#0E1A16', grid: '#16241F', gridHi: '#1B2C26',
    obs: '#3A4A45', obsHi: '#4C5F59',
    snakeHead: '#7BF3C4', snakeA: '#2EC48E', snakeB: '#157A5C',
    normal: '#FF5C7A', golden: '#F2A61E', bomb: '#E14B4B',
    white: '#FFFFFF', text: '#E8F5F0'
  };

  function rgba(hex, a) {
    var h = hex.replace('#', '');
    var r = parseInt(h.substring(0, 2), 16), g = parseInt(h.substring(2, 4), 16), b = parseInt(h.substring(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }
  function mix(h1, h2, t) {
    var a = h1.replace('#', ''), b = h2.replace('#', '');
    var out = '#';
    for (var i = 0; i < 3; i++) {
      var v = Math.round(parseInt(a.substr(i * 2, 2), 16) * (1 - t) + parseInt(b.substr(i * 2, 2), 16) * t);
      out += ('0' + v.toString(16)).slice(-2);
    }
    return out;
  }
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function createRenderer(canvas) {
    var ctx = canvas.getContext('2d');
    var W = CFG.COLS * CELL, H = CFG.ROWS * CELL;
    var fx = { particles: [], floats: [], shake: 0, flash: 0, flashColor: '#E14B4B' };
    var lastNow = 0;

    function burst(x, y, color, n) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2, sp = 0.04 + Math.random() * 0.12;
        fx.particles.push({
          x: x * CELL + CELL / 2, y: y * CELL + CELL / 2,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: 1, max: 1, color: color, size: 2 + Math.random() * 3
        });
      }
    }
    function floatText(x, y, txt, color, size) {
      fx.floats.push({ x: x * CELL + CELL / 2, y: y * CELL + CELL / 2, text: txt, color: color, life: 1, size: size || 13 });
    }

    function applyEvents(events) {
      if (!events) return;
      for (var i = 0; i < events.length; i++) {
        var e = events[i];
        if (e.type === 'eat') {
          var col = e.foodType === 'golden' ? COL.golden : COL.normal;
          burst(e.x, e.y, col, e.foodType === 'golden' ? 16 : 8);
          floatText(e.x, e.y, '+' + e.gain, col, e.foodType === 'golden' ? 16 : 13);
          if (e.combo >= 2) floatText(e.x, e.y - 0.6, 'x' + e.mult.toFixed(1) + ' 连击', COL.golden, 11);
          fx.shake = Math.max(fx.shake, e.foodType === 'golden' ? 5 : 2);
        } else if (e.type === 'bomb') {
          burst(e.x, e.y, COL.bomb, 20);
          floatText(e.x, e.y, '-20', COL.bomb, 16);
          fx.shake = 10; fx.flash = 0.55; fx.flashColor = COL.bomb;
        } else if (e.type === 'shield') {
          burst(e.x, e.y, '#58A6FF', 22);
          floatText(e.x, e.y, '护盾挡下！', '#58A6FF', 14);
          fx.shake = 8; fx.flash = 0.3; fx.flashColor = '#58A6FF';
        } else if (e.type === 'die') {
          burst(e.x, e.y, '#FFFFFF', 26);
          fx.shake = 16; fx.flash = 0.7; fx.flashColor = COL.bomb;
        } else if (e.type === 'win') {
          fx.flash = 0.35; fx.flashColor = COL.snakeA;
        } else if (e.type === 'item') {
          floatText(Math.floor(CFG.COLS / 2), Math.floor(CFG.ROWS / 2) - 2,
            L.CFG.ITEMS[e.item].name + ' 启动', COL.snakeHead, 15);
        } else if (e.type === 'wrap') {
          burst(e.x, e.y, '#58A6FF', 10);
        }
      }
    }

    function drawFood(f, now) {
      var cx = f.x * CELL + CELL / 2, cy = f.y * CELL + CELL / 2;
      var pulse = 1 + Math.sin(now / 260 + f.x) * 0.08;
      ctx.save();
      if (f.type === 'normal') {
        var g = ctx.createRadialGradient(cx - 3, cy - 4, 1, cx, cy, 10);
        g.addColorStop(0, '#FFB3C2'); g.addColorStop(1, COL.normal);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(cx, cy, 7 * pulse, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = rgba('#2EC48E', 0.9); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(cx + 2, cy - 8, 3, Math.PI * 0.2, Math.PI * 1.2); ctx.stroke();
      } else if (f.type === 'golden') {
        ctx.shadowColor = COL.golden; ctx.shadowBlur = 14;
        ctx.fillStyle = COL.golden;
        ctx.beginPath(); ctx.arc(cx, cy, 8 * pulse, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#FFF6DC';
        ctx.beginPath(); ctx.arc(cx - 2, cy - 2, 3, 0, Math.PI * 2); ctx.fill();
        // TTL 环
        var frac = Math.max(0, f.ttl / CFG.FOOD.golden.ttl);
        ctx.strokeStyle = COL.golden; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(cx, cy, 11.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); ctx.stroke();
      } else if (f.type === 'bomb') {
        var bp = 1 + Math.sin(now / 120) * 0.12;
        ctx.shadowColor = COL.bomb; ctx.shadowBlur = 12;
        ctx.fillStyle = '#26332F';
        ctx.beginPath(); ctx.arc(cx, cy, 8 * bp, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = COL.bomb; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(cx, cy, 8 * bp, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = COL.bomb; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('!', cx, cy + 1);
        var frac2 = Math.max(0, f.ttl / CFG.FOOD.bomb.ttl);
        ctx.strokeStyle = rgba('#E14B4B', 0.55); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(cx, cy, 11.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac2); ctx.stroke();
      }
      ctx.restore();
    }

    function drawSnake(state, now) {
      var s = state.snake;
      var alpha = state.buffs.ghostMs > 0 ? 0.62 : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      for (var i = s.length - 1; i >= 1; i--) {
        var t = i / Math.max(1, s.length - 1);
        var col = mix(COL.snakeA, COL.snakeB, t);
        var pad = 2 + t * 1.2;
        ctx.fillStyle = col;
        rr(ctx, s[i].x * CELL + pad, s[i].y * CELL + pad, CELL - pad * 2, CELL - pad * 2, 6);
        ctx.fill();
        if (i % 3 === 0) {
          ctx.fillStyle = rgba('#FFFFFF', 0.10);
          rr(ctx, s[i].x * CELL + pad + 3, s[i].y * CELL + pad + 3, CELL - pad * 2 - 6, 4, 2);
          ctx.fill();
        }
      }
      var h = s[0];
      var hx = h.x * CELL + CELL / 2, hy = h.y * CELL + CELL / 2;
      if (state.buffs.invincibleMs > 0) {
        ctx.beginPath(); ctx.arc(hx, hy, CELL * 0.85, 0, Math.PI * 2);
        ctx.fillStyle = rgba('#58A6FF', 0.18 + Math.sin(now / 90) * 0.08); ctx.fill();
      }
      if (state.buffs.magnetMs > 0) {
        ctx.beginPath(); ctx.arc(hx, hy, (CFG.ITEMS.magnet.range + 0.5) * CELL, 0, Math.PI * 2);
        ctx.strokeStyle = rgba('#58A6FF', 0.35); ctx.lineWidth = 2; ctx.setLineDash([6, 6]); ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.fillStyle = COL.snakeHead;
      rr(ctx, h.x * CELL + 1.5, h.y * CELL + 1.5, CELL - 3, CELL - 3, 8);
      ctx.fill();
      // 眼睛（跟随方向）
      var d = state.dir;
      var ex = d.y !== 0 ? 6 : (d.x > 0 ? 4 : -4);
      var ey = d.x !== 0 ? 6 : (d.y > 0 ? 4 : -4);
      ctx.fillStyle = '#0E1A16';
      ctx.beginPath(); ctx.arc(hx - ex * 0.5, hy - ey * 0.5, 2.1, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(hx + ex * 0.5, hy + ey * 0.5, 2.1, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    function drawObstacles(state) {
      for (var i = 0; i < state.obstacles.length; i++) {
        var o = state.obstacles[i];
        ctx.fillStyle = COL.obs;
        rr(ctx, o.x * CELL + 1.5, o.y * CELL + 1.5, CELL - 3, CELL - 3, 5);
        ctx.fill();
        ctx.fillStyle = COL.obsHi;
        rr(ctx, o.x * CELL + 4, o.y * CELL + 4, CELL - 8, 5, 2.5);
        ctx.fill();
      }
    }

    function draw(state, now) {
      var dt = lastNow ? Math.min(48, now - lastNow) : 16;
      lastNow = now;

      // 适配 devicePixelRatio：按画布实际尺寸设置缩放，逻辑坐标始终是 432×576
      ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
      ctx.save();
      if (fx.shake > 0.2) {
        ctx.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake);
        fx.shake *= 0.86;
      } else fx.shake = 0;

      // 背景 + 网格
      ctx.fillStyle = COL.bg;
      ctx.fillRect(-20, -20, W + 40, H + 40);
      ctx.strokeStyle = COL.grid;
      ctx.lineWidth = 1;
      for (var x = 0; x <= CFG.COLS; x++) {
        ctx.beginPath(); ctx.moveTo(x * CELL, 0); ctx.lineTo(x * CELL, H); ctx.stroke();
      }
      for (var y = 0; y <= CFG.ROWS; y++) {
        ctx.beginPath(); ctx.moveTo(0, y * CELL); ctx.lineTo(W, y * CELL); ctx.stroke();
      }
      // 棋盘边框（撞墙死亡的位置提示）
      ctx.strokeStyle = state.buffs.ghostMs > 0 ? rgba('#58A6FF', 0.8) : COL.gridHi;
      ctx.lineWidth = 3;
      ctx.strokeRect(1.5, 1.5, W - 3, H - 3);

      drawObstacles(state);
      if (state.buffs.slowMs > 0) {
        ctx.fillStyle = rgba('#58A6FF', 0.06);
        ctx.fillRect(0, 0, W, H);
      }
      for (var i = 0; i < state.foods.length; i++) drawFood(state.foods[i], now);
      drawSnake(state, now);

      // 粒子
      for (var p = fx.particles.length - 1; p >= 0; p--) {
        var pt = fx.particles[p];
        pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 0.0006 * dt;
        pt.life -= dt / 520;
        if (pt.life <= 0) { fx.particles.splice(p, 1); continue; }
        ctx.globalAlpha = Math.max(0, pt.life);
        ctx.fillStyle = pt.color;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size * pt.life, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
      }
      // 飘字
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (var f = fx.floats.length - 1; f >= 0; f--) {
        var fl = fx.floats[f];
        fl.y -= 0.035 * dt;
        fl.life -= dt / 900;
        if (fl.life <= 0) { fx.floats.splice(f, 1); continue; }
        ctx.globalAlpha = Math.max(0, Math.min(1, fl.life * 1.4));
        ctx.font = 'bold ' + fl.size + 'px system-ui, -apple-system, "PingFang SC", sans-serif';
        ctx.fillStyle = '#0E1A16';
        ctx.fillText(fl.text, fl.x + 1, fl.y + 1);
        ctx.fillStyle = fl.color;
        ctx.fillText(fl.text, fl.x, fl.y);
        ctx.globalAlpha = 1;
      }
      ctx.restore();

      // 全屏闪光
      if (fx.flash > 0.01) {
        ctx.fillStyle = rgba(fx.flashColor, fx.flash * 0.55);
        ctx.fillRect(0, 0, W, H);
        fx.flash *= 0.86;
      } else fx.flash = 0;
    }

    return {
      draw: draw, applyEvents: applyEvents, fx: fx,
      clearFx: function () { fx.particles.length = 0; fx.floats.length = 0; fx.shake = 0; fx.flash = 0; },
      logicalWidth: W, logicalHeight: H
    };
  }

  root.SnakeRender = { createRenderer: createRenderer };
})(typeof self !== 'undefined' ? self : this);
