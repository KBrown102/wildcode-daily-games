// 460 旋陀擂台 · Spin Duel · 无头物理内核测试
// 用法: node tests/spin.test.cjs
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'games', '460-spin-duel', 'index.html');
const html = fs.readFileSync(FILE, 'utf8');

let pass = 0, fail = 0;
function T(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? '  ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? '  →  ' + extra : '')); }
}

/* ---------- 提取主脚本 ---------- */
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const mainCode = scripts.find(s => s.indexOf('window.__spin') !== -1);
T('主脚本可提取', !!mainCode);
T('接了共享 BGM 引擎', html.indexOf('../_lib/bgm.js') !== -1);
T('静音联动 BGM.setMuted', html.indexOf('BGM.setMuted') !== -1);
T('BGM.play 用 hype 预设', html.indexOf("BGM.play('hype'") !== -1);

/* ---------- 桩 DOM / Canvas ---------- */
function makeCtxStub() {
  const noop = () => {};
  return new Proxy({
    canvas: {},
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    createPattern: () => ({}),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    putImageData: noop, measureText: () => ({ width: 10 }),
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
  if (id === 'ratioRange') return (elements[id] || (elements[id] = { id, value: '70', style: {}, addEventListener: () => {} }));
  if (!elements[id]) {
    elements[id] = {
      id, style: {}, textContent: '', innerHTML: '', value: '0',
      classList: { add: () => {}, remove: () => {}, toggle: () => {}, contains: () => false },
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
sandbox.AudioContext = undefined; sandbox.webkitAudioContext = undefined;

try { new vm.Script(mainCode, { filename: '460-main.js' }); T('语法检查通过', true); }
catch (e) { T('语法检查通过', false, e.message); console.log('FAILED'); process.exit(1); }
try { vm.createContext(sandbox); vm.runInContext(mainCode, sandbox, { filename: '460-main.js' }); T('桩环境加载零异常', true); }
catch (e) { T('桩环境加载零异常', false, e.message); console.log('FAILED'); process.exit(1); }

const api = sandbox.window.__spin;
T('测试钩子就绪', !!api);
const C = api.CONST, st = api.st;
function stepN(n) { for (let i = 0; i < n; i++) api.step(C.DT); }
const CX = C.CX, CY = C.CY, R = C.R;

console.log('\n== 460 旋陀擂台 · 无头物理测试 ==');

/* 1. noop 恒 0：不发射永远不得分、不进 battle */
api.startRound();
stepN(Math.round(20 / C.DT));
T('noop 得分恒 0', st.score === 0, 'score=' + st.score);
T('noop 不进 battle', st.phase === 'aim' && st.tops.length === 0, 'phase=' + st.phase);
T('noop 抽鞭无效', api.whip() === false && st.charge === C.WHIP_MAX);

/* 2. 发射：双陀螺真实生成、真实位移 */
api.startRound();
api.setRatio(70);
api.launch(0, -1, 0.7, 0.7);
T('发射后进入 battle', st.phase === 'battle');
T('双陀螺同时出战', st.tops.length === 2 && !!st.tops[0] && !!st.tops[1]);
const p0 = { x: st.tops[0].x, y: st.tops[0].y, w: st.tops[0].w };
stepN(Math.round(0.4 / C.DT));
const p1 = { x: st.tops[0].x, y: st.tops[0].y, w: st.tops[0].w };
const moved = Math.hypot(p1.x - p0.x, p1.y - p0.y);
T('玩家陀螺真实位移', moved > 10, 'moved=' + moved.toFixed(1) + 'px');
T('角速度随时间衰减', p1.w < p0.w, p0.w.toFixed(2) + '→' + p1.w.toFixed(2));

/* 3. 碗面向心汇聚：静止在边缘的陀螺被拉向中心 */
api.startRound();
api.launch(0, -1, 0.5, 0.6);
const a = st.tops[0], b = st.tops[1];
// 玩家置边缘近静止、高转（抑制进动干扰）；敌人放到对角远处
a.x = CX + R * 0.92; a.y = CY; a.vx = 0; a.vy = 0; a.w = 15; a.phi = 0;
b.x = CX - R * 0.92; b.y = CY; b.vx = 0; b.vy = 0; b.w = 15; b.phi = 0;
const rStart = Math.hypot(a.x - CX, a.y - CY);
stepN(Math.round(0.6 / C.DT));
const rEnd = Math.hypot(a.x - CX, a.y - CY);
T('碗面向心：边缘陀螺径向距离减小', rEnd < rStart - 5, rStart.toFixed(0) + '→' + rEnd.toFixed(0));

/* 4. 高转欺低转：碰撞时高转掉速明显少于低转 */
api.startRound();
api.launch(0, -1, 0.5, 0.6);
const hi = st.tops[0], lo = st.tops[1];
hi.x = CX - 20; hi.y = CY; hi.vx = 200; hi.vy = 0; hi.w = 15; hi.out = false;
lo.x = CX + 20; lo.y = CY; lo.vx = -200; lo.vy = 0; lo.w = 12; lo.out = false;
const hiW0 = hi.w, loW0 = lo.w;
api.step(C.DT);
const hiLoss = hiW0 - hi.w, loLoss = loW0 - lo.w;
T('碰撞真实发生并掉速', hiLoss > 0 && loLoss > 0, 'hi-' + hiLoss.toFixed(2) + ' lo-' + loLoss.toFixed(2));
T('高转欺低转：低转掉速 > 高转', loLoss > hiLoss * 1.5, 'hi=' + hiLoss.toFixed(2) + ' lo=' + loLoss.toFixed(2));

/* 5. 抽鞭续转：增加转速、扣次数、有冷却 */
api.startRound();
api.launch(0, -1, 0.5, 0.4);
const wBefore = st.tops[0].w, chBefore = st.charge;
T('抽鞭成功', api.whip() === true);
T('抽鞭增加转速', st.tops[0].w > wBefore, wBefore.toFixed(2) + '→' + st.tops[0].w.toFixed(2));
T('抽鞭扣一次余量', st.charge === chBefore - 1, chBefore + '→' + st.charge);
T('冷却期再抽无效', api.whip() === false);
stepN(Math.round(0.3 / C.DT));
T('冷却后可继续抽', api.whip() === true);

/* 6. 配比影响初始转速：稳比脆转得久 */
api.startRound(); api.setRatio(10); api.launch(0, -1, 0.6, 0.1);
const wLow = st.tops[0].w;
api.startRound(); api.setRatio(100); api.launch(0, -1, 0.6, 1.0);
const wHigh = st.tops[0].w;
T('高配比初始转速更高（操作有意义）', wHigh > wLow * 1.3, wLow.toFixed(1) + '→' + wHigh.toFixed(1));

/* 7. 击飞出圈 → win 得分与连胜 */
api.startRound();
api.launch(0, -1, 0.6, 0.8);
st.tops[1].x = CX + R + 30; st.tops[1].y = CY;
st.tops[1].out = true; st.tops[1].outReason = 'ring'; st.tops[1].outRec = true; st.tops[1].survT = 0.5;
st.tops[0].out = false; st.tops[0].w = 10;
api.step(C.DT);
T('击飞敌人判胜', st.phase === 'result' && st.result === 'win', 'result=' + st.result);
T('胜利连胜 +1', st.streak === 1, 'streak=' + st.streak);
T('胜利有得分', st.score > 0, 'score=' + st.score);
T('击飞计入本局', st.latestKo === 1);

/* 8. 失败：转速掉光判负、连胜清零 */
api.startRound();
st.streak = 3;
api.launch(0, -1, 0.6, 0.3);
st.tops[0].w = 0.5; st.tops[0].out = true; st.tops[0].outRec = true; st.tops[0].survT = 1;
st.tops[1].out = false; st.tops[1].w = 12;
api.step(C.DT);
T('转速掉光判负', st.phase === 'result' && st.result === 'lose', 'result=' + st.result);
T('失败连胜清零', st.streak === 0);

/* 9. 长跑无 NaN、无死循环 */
api.startRound();
api.launch(20, -30, 1, 0.9);
let finite = true, frames = 0;
while (st.phase === 'battle' && frames < 5000) {
  api.step(C.DT); frames++;
  st.tops.forEach(t => { if (!isFinite(t.x) || !isFinite(t.y) || !isFinite(t.w) || !isFinite(t.vx)) finite = false; });
}
T('长跑全程有限值（无 NaN）', finite, 'frames=' + frames);
T('回合能自然结束（无死循环）', st.phase === 'result', 'phase=' + st.phase + ' frames=' + frames);

/* 10. 图鉴解锁阈值单调 */
const needs = api.TOPS.map(t => t.need);
T('图鉴解锁阈值递增', needs.every((v, i) => i === 0 || v > needs[i - 1]), needs.join(','));

console.log('\n结果: ' + pass + ' 通过 / ' + fail + ' 失败');
process.exit(fail > 0 ? 1 : 0);
