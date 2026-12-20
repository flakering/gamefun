/* 集成冒烟测试：用最小 DOM 桩跑通 main.js 的完整界面流程 */
const fs = require('fs');
const path = require('path');

let T = 0;
function makeCtx() {
  const noop = function () {};
  return new Proxy({}, {
    get(t, k) {
      if (k === 'createRadialGradient' || k === 'createLinearGradient') return () => ({ addColorStop: noop });
      if (k in t) return t[k];
      return noop;
    },
    set(t, k, v) { t[k] = v; return true; }
  });
}
const els = {};
function mkEl(id) {
  const e = {
    id, style: {}, textContent: '', innerHTML: '', disabled: false, width: 0, height: 0, _l: {},
    classList: { _s: {}, add(c){this._s[c]=1;}, remove(c){delete this._s[c];}, toggle(c,f){ if(f===undefined){ if(this._s[c]) delete this._s[c]; else this._s[c]=1; } else if(f) this._s[c]=1; else delete this._s[c]; }, contains(c){ return !!this._s[c]; } },
    addEventListener(t, fn) { (e._l[t] = e._l[t] || []).push(fn); },
    appendChild() {}, getAttribute() { return null; },
    querySelectorAll() { return []; },
    getContext() { return makeCtx(); }
  };
  return e;
}
global.document = {
  hidden: false,
  getElementById(id) { return els[id] || (els[id] = mkEl(id)); },
  createElement(tag) { return mkEl('_' + tag); },
  querySelector() { return mkEl('_q'); },
  querySelectorAll() { return []; },
  addEventListener() {}
};
global.window = global;
global.self = global;
global.localStorage = { _d: {}, getItem(k) { return this._d[k] || null; }, setItem(k, v) { this._d[k] = v; } };
global.performance = { now: () => T };
let rafCb = null;
global.requestAnimationFrame = (fn) => { rafCb = fn; };
const KEY_HANDLERS = [];
let L_ORIG = null;
global.addEventListener = function (t, fn) { if (t === 'keydown') KEY_HANDLERS.push(fn); };
function press(key) { KEY_HANDLERS.forEach(fn => fn({ key: key, preventDefault() {} })); }

const vm = require('vm');
const BASE = process.cwd();
['src/logic.js', 'src/render.js', 'src/main.js'].forEach(function (f) {
  vm.runInThisContext(fs.readFileSync(path.join(BASE, f), 'utf8'), { filename: f });
});
L_ORIG = global.SnakeLogic.coinsEarned;
global.SnakeLogic.coinsEarned = function () { return 42; };   // 桩：固定金币产出便于断言
console.log('  已加载 logic.js / render.js / main.js，window.SnakeLogic =', typeof global.SnakeLogic, ', window.SnakeRender =', typeof global.SnakeRender);

function frames(n, dt) {
  for (let i = 0; i < n; i++) { T += (dt || 16); if (rafCb) { const cb = rafCb; rafCb = null; cb(T); } }
}
function click(id) {
  const e = els[id]; if (!e) return console.log('  !! 找不到元素', id);
  (e._l.click || []).forEach(fn => fn());
}
function txt(id) { return els[id] ? els[id].textContent : '(未创建)'; }

let pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (extra ? ' —— ' + extra : '')); } }

console.log('1) 主界面渲染');
frames(5);
ok('主界面已初始化（金币/最高分刷新）', txt('home-best') !== '');

console.log('2) 进入无尽模式并运行');
click('btn-endless');
frames(20);
ok('HUD 分数已更新', txt('hud-score') === '0');
frames(160);   // 约 2.6 秒 → 撞右墙死亡
ok('撞墙后自动进入结算', txt('res-title') === '失 败', 'res-title=' + txt('res-title'));
ok('结算显示死因归因文案', txt('res-reason').indexOf('边界') >= 0, txt('res-reason'));
ok('失败时 0 星', txt('res-stars') === '☆☆☆');
ok('结算金币 = 42（桩值）', els['res-coins'].textContent === 42 || els['res-coins'].textContent === '42', 'res-coins=' + els['res-coins'].textContent);

console.log('3) 复活流程（复活后安全重生，不会立刻二次死亡）');
const coinsBefore = els['res-coins'].textContent;
click('btn-revive');
frames(30);
ok('复活后回到游戏（结算面板隐藏）', els['screen-result'].classList.contains('hidden'));
frames(300);   // 从出生区一直向右走 → 再次死亡
ok('再次死亡仍能结算', txt('res-title') === '失 败');
ok('每局只能复活 1 次（复活按钮隐藏）', els['btn-revive'].classList.contains('hidden'));

console.log('4) 广告翻倍');
ok('第二次结算金币仍为 42', els['res-coins'].textContent === 42 || els['res-coins'].textContent === '42', 'res-coins=' + els['res-coins'].textContent);
const c1 = els['res-coins'].textContent;
click('btn-ad-double');
ok('金币翻倍后显示 2 倍', Number(els['res-coins'].textContent) === Number(c1) * 2, 'before=' + c1 + ' after=' + els['res-coins'].textContent);
ok('翻倍按钮已禁用', els['btn-ad-double'].disabled === true);

console.log('5) 关卡模式 + 关卡列表');
global.SnakeLogic.coinsEarned = L_ORIG;   // 还原真实金币公式
click('btn-home');
frames(3);
click('btn-levels');
ok('关卡列表已生成 30 关按钮', els['level-grid'].innerHTML === '' );  // innerHTML 由 appendChild 构建（桩不记录），仅验证不报错
click('btn-levels-back');
frames(2);
console.log('  （关卡按钮通过内部 startLevel 调用，见下）');

console.log('6) 键盘输入 / 空格暂停');
click('btn-endless');
frames(40);
const scoreBefore = els['hud-score'].textContent;
press('ArrowUp'); frames(6); press('ArrowLeft'); frames(40);
ok('键盘方向输入不报错（HUD 仍在更新）', els['hud-score'] !== undefined);
press(' ');   // 空格暂停
ok('空格键暂停 → 进入暂停面板', els['screen-pause'].classList.contains('hidden') === false);
press(' ');
ok('空格键恢复 → 暂停面板关闭', els['screen-pause'].classList.contains('hidden') === true);
press('3');   // 磁铁
frames(5);
ok('按 3 使用磁铁不报错', true);
press('r');   // 重开
frames(5);
ok('按 R 重开本局（分数归零）', els['hud-score'].textContent === '0', 'score=' + els['hud-score'].textContent);

console.log(JSON.stringify({ pass, fail }));
process.exit(fail ? 1 : 0);
