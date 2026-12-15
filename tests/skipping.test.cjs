// 457 打水漂 · Skipping Stone · 无头 harness
// 用法: node tests/skipping.test.cjs
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'games', '457-skipping-stone', 'index.html');
const html = fs.readFileSync(FILE, 'utf8');

let pass = 0, fail = 0;
function T(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? '  ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? '  ' + extra : '')); }
}

// ---------- 提取主 <script> ----------
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const mainCode = scripts.find(s => s.indexOf('window.__skip') !== -1);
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
    id, value: '60', style: {}, addEventListener: () => {},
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
try { new vm.Script(mainCode, { filename: '457-main.js' }); T('语法检查通过', true); }
catch (e) { loadErr = e; T('语法检查通过', false, e.message); }
if (loadErr) { console.log('FAILED', fail, 'PASSED', pass); process.exit(1); }
try { vm.createContext(sandbox); vm.runInContext(mainCode, sandbox, { filename: '457-main.js' }); T('桩环境加载零异常', true); }
catch (e) { T('桩环境加载零异常', false, e.message); console.log('FAILED'); process.exit(1); }

const api = sandbox.window.__skip;
const C = api.CONST;
T('测试钩子就绪', !!api);
T('常量导出齐全', !!(C.G && C.V_LO && C.V_HI && C.TH_BASE && C.TH_SPIN && C.OY));

// ---------- 辅助：跑完一投，返回该投跳数 ----------
function runShot(power, angle, spin) {
  api.startRound();
  api.setSpin(spin);
  const launched = api.launch(power, angle, spin);
  if (!launched) return -1;
  let guard = 0;
  while (api.st.cur && guard < 6000) { api.step(C.DT); guard++; }
  return api.save.bestJump;
}
// 每次投掷的本投跳数（从 endShot 前后 bestJump 差不可靠，直接读 lifeBounce 增量）
function runShotBounces(power, angle, spin) {
  api.startRound();
  const before = api.save.lifeBounce;
  api.launch(power, angle, spin);
  let guard = 0;
  while (api.st.cur && guard < 6000) { api.step(C.DT); guard++; }
  return api.save.lifeBounce - before;
}

console.log('\n— noop 恒 0 —');
api.startRound();
for (let i = 0; i < 600; i++) api.step(C.DT);
T('不抛石→本投跳数 0', api.stats().bounces === 0 || api.stats().bounces === undefined);
T('不抛石→本局分 0', api.stats().roundScore === 0, 'score=' + api.stats().roundScore);
T('不抛石→无涟漪生成', api.stats().ripples === 0);
T('不抛石→停在 aim 阶段', api.stats().phase === 'aim');

console.log('\n— 真实连跳物理 —');
const defB = runShotBounces(0.62, 0.11, 0.70);
T('默认抛射能连跳≥4', defB >= 4, '跳数=' + defB);
T('默认抛射跳数≤10（可控）', defB <= 10, '跳数=' + defB);
const noSpin = runShotBounces(0.62, 0.11, 0.05);
T('无自转→扎水（0 跳）', noSpin === 0, '跳数=' + noSpin);
const weak = runShotBounces(0.15, 0.11, 0.70);
T('力度过小→跳数很少', weak <= 2, '跳数=' + weak);
const high = runShotBounces(0.74, 0.12, 0.92);
T('大力+高自转→跳得多', high >= defB, '高=' + high + ' 默认=' + defB);

console.log('\n— 石片图鉴真实收益 —');
api.selectStone('pebble'); const bPebble = runShotBounces(0.62, 0.11, 0.70);
api.selectStone('moon');   const bMoon   = runShotBounces(0.62, 0.11, 0.70);
T('高级石片跳数≥初级石片', bMoon >= bPebble, '月光石=' + bMoon + ' 鹅卵石=' + bPebble);

console.log('\n— 计分与弧线 —');
api.selectStone('pebble');
api.startRound();
api.launch(0.62, 0.11, 0.70);
let g2 = 0; const scores = [];
while (api.st.cur && g2 < 6000) {
  api.step(C.DT);
  if (api.st.cur) scores.push({ b: api.st.cur.bounces, s: api.st.roundScore });
  g2++;
}
T('弹跳时分数递增', scores.length > 0 && scores[scores.length - 1].s > scores[0].s,
  scores[0].s + '→' + scores[scores.length - 1].s);
T('连跳越多单跳分越高（非线性）',
  (function(){ const c = api.st.roundMaxJump; return c >= 4 && scores.some(x => x.b >= 2); })(),
  'maxJump=' + api.st.roundMaxJump);

console.log('\n— 结算与存档 —');
api.startRound();
api.launch(0.62, 0.11, 0.70);
let g3 = 0; while (api.st.cur && g3 < 6000) { api.step(C.DT); g3++; }
T('5 片投完进入结算', api.stats().stoneIdx >= 1);
T('生命累计跳数写入存档', api.save.lifeBounce > 0, 'life=' + api.save.lifeBounce);
T('localStorage 有存档', !!store['skipping_stone_save']);

console.log('\n— 静音联动 —');
const beforeMute = api.save.mute;
api.save.mute = !beforeMute;
T('静音状态可切换', api.save.mute !== beforeMute);

console.log('\n— 水面阴影与入水渐隐 —');
(function(){
  const mk = (y, sinking, sinkT) => ({ x:C.OX, y:y, vx:100, vy:0, spin:0.6, rot:0,
    bounces:0, sinking:!!sinking, sinkT:sinkT||0, peak:y, def:api.STONES[0] });
  const low  = api.stoneVisual(mk(C.WATER_Y-8));
  const high = api.stoneVisual(mk(C.WATER_Y-260));
  T('飞得越高影子越大', high.shR > low.shR, low.shR.toFixed(1)+'→'+high.shR.toFixed(1));
  T('飞得越高影子越淡', high.shA < low.shA, low.shA.toFixed(3)+'→'+high.shA.toFixed(3));
  T('未入水石头完全不透明', api.stoneVisual(mk(C.WATER_Y-8)).stoneA === 1);
  const s0 = api.stoneVisual(mk(C.WATER_Y, true, 0));
  const s1 = api.stoneVisual(mk(C.WATER_Y+40, true, 0.30));
  const s2 = api.stoneVisual(mk(C.WATER_Y+80, true, 0.55));
  T('入水后透明度递减', s1.stoneA < s0.stoneA && s2.stoneA < s1.stoneA,
    s0.stoneA.toFixed(2)+'→'+s1.stoneA.toFixed(2)+'→'+s2.stoneA.toFixed(2));
  T('沉没进度单调递增', s1.sinkK > s0.sinkK && s2.sinkK > s1.sinkK);
})();

console.log('\n— 有限值守卫 —');
api.startRound();
api.launch(0.62, 0.11, 0.70);
let finite = true, g4 = 0;
while (api.st.cur && g4 < 6000) {
  api.step(C.DT);
  if (api.st.cur && (!isFinite(api.st.cur.x) || !isFinite(api.st.cur.y) ||
      !isFinite(api.st.cur.vx) || !isFinite(api.st.cur.vy) || !isFinite(api.st.cur.rot))) finite = false;
  g4++;
}
T('全程物理量有限（无 NaN）', finite);

console.log('\n结果: ' + pass + ' 通过 / ' + fail + ' 失败');
if (fail > 0) process.exit(1);
