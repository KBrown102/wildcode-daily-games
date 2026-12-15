// 455 冰壶 · Stone Glide · 无头 harness
// 用法: node tests/curling.test.cjs
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'games', '455-curling-stone', 'index.html');
const html = fs.readFileSync(FILE, 'utf8');

let pass = 0, fail = 0;
function T(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? '  ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? '  ' + extra : '')); }
}

// ---------- 提取主 <script> ----------
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const mainCode = scripts.find(s => s.indexOf('window.__curling') !== -1);
T('主脚本可提取', !!mainCode);
T('接了共享 BGM 引擎', html.indexOf('../_lib/bgm.js') !== -1);
T('静音联动 BGM.setMuted', html.indexOf('BGM.setMuted') !== -1);
T('BGM.play 用 zen 预设', html.indexOf("BGM.play('zen'") !== -1);

// ---------- 桩 DOM / Canvas ----------
function makeCtxStub() {
  const noop = () => {};
  return new Proxy({
    canvas: {},
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    createPattern: () => ({}),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    putImageData: noop,
    measureText: () => ({ width: 10 }),
  }, { get(t, k) { if (k in t) return t[k]; return noop; }, set() { return true; } });
}
function makeCanvasStub() {
  return {
    width: 0, height: 0, style: {},
    getContext: () => makeCtxStub(),
    addEventListener: () => {}, setPointerCapture: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 720, height: 1160 }),
  };
}
const elements = {};
function el(id) {
  if (id === 'cv') return (elements.cv || (elements.cv = makeCanvasStub()));
  if (id === 'spinRange') return (elements[id] || (elements[id] = {
    id, value: '0', style: {}, addEventListener: () => {},
  }));
  if (!elements[id]) {
    elements[id] = {
      id, style: {}, textContent: '', innerHTML: '', value: '0',
      classList: { add: () => {}, remove: () => {}, contains: () => false },
      addEventListener: () => {}, appendChild: () => {}, setAttribute: () => {},
    };
  }
  return elements[id];
}
const store = {};
const sandbox = {
  console, Math, JSON, Date,
  performance: { now: () => Date.now() },
  setTimeout, clearTimeout, setInterval, clearInterval,
  location: { search: '' },
  localStorage: {
    getItem: k => store[k] !== undefined ? store[k] : null,
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; },
  },
  document: {
    getElementById: el,
    createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => makeCtxStub(), classList: { add: () => {} } }),
    documentElement: { classList: { add: () => {} }, style: { setProperty: () => {} } },
    addEventListener: () => {},
  },
  window: null, addEventListener: () => {}, requestAnimationFrame: () => 0,
  devicePixelRatio: 1, innerWidth: 720, innerHeight: 1160,
};
sandbox.window = sandbox;
sandbox.AudioContext = undefined;
sandbox.webkitAudioContext = undefined;

let loadErr = null;
try { new vm.Script(mainCode, { filename: '455-main.js' }); T('语法检查通过', true); }
catch (e) { loadErr = e; T('语法检查通过', false, e.message); }
if (loadErr) { console.log('FAILED', fail, 'PASSED', pass); process.exit(1); }
try { vm.createContext(sandbox); vm.runInContext(mainCode, sandbox, { filename: '455-main.js' }); T('桩环境加载零异常', true); }
catch (e) { T('桩环境加载零异常', false, e.message); console.log('FAILED'); process.exit(1); }

const api = sandbox.window.__curling;
T('测试钩子就绪', !!api);
const S = () => api.stats();
const C = api.CONST;
function stepN(n, per) { for (let i = 0; i < n; i++) { api.step(C.DT); if (per) per(i); } }
function settle(maxSec) { // 推进直到 phase 不再是 roll
  let n = Math.round((maxSec || 12) / C.DT);
  while (n-- > 0 && api.st.phase === 'roll') api.step(C.DT);
}

console.log('\n== 455 冰壶 · 无头机制测试 ==');

// 1. 开局
api.startMatch();
T('开局进入 aim', S().phase === 'aim', 'phase=' + S().phase);
T('开局轮到玩家', S().turn === 'player');
T('开局计分 0:0', S().pScore === 0 && S().aScore === 0);
T('开局第 1 局', S().end === 1);
T('开局各 4 壶', S().pLeft === 4 && S().aLeft === 4);
T('开局场上无壶', S().stones === 0);

// 2. noop：不投壶，20 秒一分不得、不推进
api.startMatch();
stepN(Math.round(20 / C.DT));
T('noop 得分恒 0', S().pScore === 0 && S().aScore === 0);
T('noop 不推进回合', S().phase === 'aim' && S().turn === 'player' && S().end === 1);
T('noop 场上无壶', S().stones === 0);

// 3. 拉弓换算：符号与力度
api.startMatch();
let a = api.aimParams({ ox: C.REL_X, oy: C.REL_Y, cx: C.REL_X, cy: C.REL_Y + 200 });
T('直下拉角度≈0', Math.abs(a.angle) < 1e-6 && a.pull > 100, 'angle=' + a.angle.toFixed(3));
T('拉满力度=1', a.power === 1, 'power=' + a.power);
a = api.aimParams({ ox: C.REL_X, oy: C.REL_Y, cx: C.REL_X - 60, cy: C.REL_Y + 100 });
T('往左下拖→朝右上发射', a.angle > 0, 'angle=' + a.angle.toFixed(3));
a = api.aimParams({ ox: C.REL_X, oy: C.REL_Y, cx: C.REL_X + 60, cy: C.REL_Y + 100 });
T('往右下拖→朝左上发射', a.angle < 0, 'angle=' + a.angle.toFixed(3));
a = api.aimParams({ ox: C.REL_X, oy: C.REL_Y, cx: C.REL_X, cy: C.REL_Y - 300 });
T('反向拖角度仍夹紧', Math.abs(a.angle) <= 0.361, 'angle=' + a.angle.toFixed(3));

// 4. 物理真实性：直投后速度单调衰减、最终停下、确实位移
api.startMatch();
api.launch('player', 0, 0.62, 0);
const s0 = api.st.stones[api.st.stones.length - 1];
const y0 = s0.y;
let mono = true, prevSp = Math.hypot(s0.vx, s0.vy), maxSp = prevSp;
let guard = Math.round(8 / C.DT);
while (guard-- > 0 && api.st.phase === 'roll') {
  api.step(C.DT);
  const sp = Math.hypot(s0.vx, s0.vy);
  if (sp > prevSp + 1e-6) mono = false;
  prevSp = sp;
}
T('直投速度单调衰减', mono);
T('直投最终停下', prevSp === 0, 'sp=' + prevSp.toFixed(2));
T('直投真实位移', s0.y < y0 - 300, 'Δy=' + (y0 - s0.y).toFixed(0));

// 5. 弧线（curl）：同力度，右旋 vs 左旋落点左右相反
function landingX(spin) {
  api.startMatch();
  api.launch('player', 0, 0.62, spin);
  const st = api.st.stones[api.st.stones.length - 1];
  let g = Math.round(9 / C.DT);
  while (g-- > 0 && api.st.phase === 'roll') api.step(C.DT);
  return st.x;
}
const xR = landingX(0.9), xL = landingX(-0.9), xN = landingX(0);
T('右旋向右偏', xR > xN + 8, 'xR=' + xR.toFixed(1) + ' xN=' + xN.toFixed(1));
T('左旋向左偏', xL < xN - 8, 'xL=' + xL.toFixed(1));
T('弧线左右对称有区分', xR - xL > 25, 'span=' + (xR - xL).toFixed(1));

// 6. 擦冰：按住擦冰让壶滑更远
function landingY(sweep) {
  api.startMatch();
  api.launch('player', 0, 0.45, 0);
  const st = api.st.stones[api.st.stones.length - 1];
  let g = Math.round(12 / C.DT);
  while (g-- > 0 && api.st.phase === 'roll') { api.startSweep(sweep); api.step(C.DT); }
  return st.y;
}
const yNo = landingY(false), ySweep = landingY(true);
T('擦冰让壶滑更远', ySweep < yNo - 25, 'yNo=' + yNo.toFixed(0) + ' ySweep=' + ySweep.toFixed(0));

// 7. 碰撞：掷出的壶撞静止壶，静止壶被撞动
api.startMatch();
api.st.stones.push(api.makeStone('ai', C.REL_X, C.REL_Y - 260, 0, 0, 0));
const target = api.st.stones[0];
const tx0 = target.y;
api.launch('player', 0, 0.62, 0);
settle(9);
T('碰撞把对方壶撞动', target.y < tx0 - 4, 'Δy=' + (tx0 - target.y).toFixed(1));

// 8. 得分判型：营内离圆心最近者得分
api.startMatch();
api.st.stones.push(api.makeStone('player', C.HOUSE.x, C.HOUSE.y, 0, 0, 0));
api.st.stones.push(api.makeStone('ai', C.HOUSE.x + 55, C.HOUSE.y, 0, 0, 0));
api.scoreEnd();
T('玩家壶更靠近圆心→玩家得分', S().pScore >= 1, 'pScore=' + S().pScore);
T('计分后进入 score 阶段', S().phase === 'score');

// 9. 空局不得分
api.startMatch();
api.st.stones.push(api.makeStone('player', 100, 900, 0, 0, 0)); // 营外
api.scoreEnd();
T('无人进营为空局', S().pScore === 0 && S().aScore === 0);

// 10. 完整一场：8 杆投完自动计分、推进到下一局
api.startMatch();
function throwAndSettle() {
  api.launch('player', 0, 0.62, 0);
  settle(9);
  // AI 回合（若还有），等待其自动出手并结算
  let g = Math.round(6 / C.DT);
  while (g-- > 0 && S().turn === 'ai' && S().phase !== 'score') api.step(C.DT);
}
// 直接跑完整场：一直自动推进，玩家每次 aim 就投
let steps = Math.round(120 / C.DT);
while (steps-- > 0 && S().phase !== 'matchEnd') {
  if (S().phase === 'aim' && S().turn === 'player' && S().pLeft > 0) api.launch('player', 0, 0.62, 0);
  api.step(C.DT);
}
T('整场能推进到 matchEnd', S().phase === 'matchEnd', 'phase=' + S().phase + ' end=' + S().end);
T('整场局数到 3', S().end === 3, 'end=' + S().end);
T('整场壶数耗尽', S().pLeft === 0 && S().aLeft === 0);

// 11. 存档写入
const sv = JSON.parse(store['curling_stone_save']);
T('存档含 best', typeof sv.best === 'number');
T('存档含 total', typeof sv.total === 'number' && sv.total >= 0);

// 12. NaN 防污染
api.startMatch();
api.step(NaN);
T('step(NaN) 不崩', isFinite(S().pScore) && isFinite(S().aScore));

console.log('\n结果: ' + pass + ' 通过 / ' + fail + ' 失败');
if (fail > 0) process.exit(1);
