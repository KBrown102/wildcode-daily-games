// 463 竹蜻蜓 · Bamboo Copter · 无头物理内核测试
// 用法: node tests/copter.test.cjs
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'games', '463-bamboo-copter', 'index.html');
const html = fs.readFileSync(FILE, 'utf8');

let pass = 0, fail = 0;
function T(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? '  ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? '  →  ' + extra : '')); }
}

const scripts = [...html.matchAll(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const mainCode = scripts.find(s => s.indexOf('window.__copter') !== -1);
T('主脚本可提取', !!mainCode);
T('接了共享 BGM 引擎', html.indexOf('../_lib/bgm.js') !== -1);
T('BGM.play 用 heal 预设', html.indexOf("BGM.play('heal'") !== -1);
T('静音联动 BGM.setMuted', html.indexOf('BGM.setMuted') !== -1);

function makeCtxStub() {
  const noop = () => {};
  return new Proxy({
    canvas: {},
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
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
  if (!elements[id]) {
    elements[id] = {
      id, style: {}, textContent: '', innerHTML: '', value: '0',
      classList: { add: () => {}, remove: () => {}, toggle: () => {}, contains: () => false },
      addEventListener: () => {}, appendChild: () => {}, setAttribute: () => {}, getAttribute: () => '',
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 720, height: 1160 }),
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
  navigator: { userActivation: { hasBeenActive: true }, vibrate: () => true },
  document: {
    getElementById: el,
    createElement: () => ({ style: {}, innerHTML: '', className: '', addEventListener: () => {}, appendChild: () => {}, classList: { add: () => {} } }),
    documentElement: { classList: { add: () => {}, remove: () => {} }, style: { setProperty: () => {} } },
    addEventListener: () => {},
  },
  window: null, addEventListener: () => {}, requestAnimationFrame: () => 0,
  devicePixelRatio: 1, innerWidth: 720, innerHeight: 1160,
};
sandbox.window = sandbox;
sandbox.AudioContext = undefined; sandbox.webkitAudioContext = undefined;

try { new vm.Script(mainCode, { filename: '463-main.js' }); T('语法检查通过', true); }
catch (e) { T('语法检查通过', false, e.message); console.log('FAILED'); process.exit(1); }
try { vm.createContext(sandbox); vm.runInContext(mainCode, sandbox, { filename: '463-main.js' }); T('桩环境加载零异常', true); }
catch (e) { T('桩环境加载零异常', false, e.message); console.log('FAILED'); process.exit(1); }

const api = sandbox.window.__copter;
T('测试钩子就绪', !!api);
const C = api.CONST, st = api.st;
function stepN(n) { for (let i = 0; i < n; i++) api.step(C.DT); }
function flyUntilLand(maxSteps, tiltFn) {
  let n = 0;
  while (st.mode === 'fly' && n < (maxSteps || 1200)) {
    if (tiltFn) st.keyTilt = tiltFn(st.flightT, st.copter.x, st.copter.y);
    api.step(C.DT); n++;
  }
  return n;
}

console.log('\n== 463 竹蜻蜓 · 无头物理测试 ==');

/* 1. noop 恒 0 */
api.start();
stepN(600);
T('noop：不搓不飞，分数恒 0', st.score === 0, 'score=' + st.score);
T('noop：不出手不记次数', st.attempts === 0, 'attempts=' + st.attempts);
api.rubTo(200); api.rubTo(260);
T('不足阈值时松手不起飞', api.launch() === false && st.mode === 'rub');
T('不足阈值时分数仍为 0', st.score === 0);

/* 2. 搓动：位移越多转速越高，回搓有换向奖励 */
api.start();
api.rubTo(120); api.rubTo(420);
const spinOneWay = st.spin;
T('单向搓动累积转速', spinOneWay > 50, 'spin=' + spinOneWay.toFixed(1));
api.start();
api.rubTo(120); api.rubTo(300); api.rubTo(180); api.rubTo(360);
T('来回搓有换向奖励（更快过线）', st.spin > spinOneWay, st.spin.toFixed(1) + ' > ' + spinOneWay.toFixed(1));
T('转速被上限钳制', st.spin <= C.MAX_SPIN, 'spin=' + st.spin);

/* 3. 起飞需要过线；起飞后先升后落 */
api.start();
st.spin = 72;
T('过线后能起飞', api.launch() === true && st.mode === 'fly' && st.attempts === 1);
let minY = 9999, sawUp = false, sawDown = false, maxAir = 0;
while (st.mode === 'fly' && maxAir < 12) {
  api.step(C.DT); maxAir += C.DT;
  minY = Math.min(minY, st.copter.y);
  if (st.copter.vy < -120) sawUp = true;
  if (st.copter.vy > 120) sawDown = true;
}
T('先上升（vy<0）', sawUp);
T('后下落（vy>0）', sawDown);
T('真升力能爬到高处', minY < 400, 'apexY=' + minY.toFixed(0));
T('飞行有真实滞空', maxAir > 3.5, 'air=' + maxAir.toFixed(2));
T('落地自动结算', st.mode === 'settle' && st.score > 0, 'score=' + st.score);

/* 4. 倾角真影响横向轨迹（不是贴纸动画） */
function xAfter(tilt, steps) {
  api.start(); st.spin = 72; api.launch();
  st.keyTilt = tilt;
  stepN(steps);
  return st.copter.x;
}
const xLeft = xAfter(-1, 120), xCenter = xAfter(0, 120), xRight = xAfter(1, 120);
T('左倾真的往左飞', xLeft < xCenter - 40, xLeft.toFixed(0) + ' < ' + xCenter.toFixed(0));
T('右倾真的往右飞', xRight > xCenter + 40, xRight.toFixed(0) + ' > ' + xCenter.toFixed(0));

/* 5. 转速决定高度（充电宝：搓得多飞得高） */
function heightFor(spin) {
  api.start(); st.spin = spin; api.launch();
  let lo = 9999;
  while (st.mode === 'fly') { api.step(C.DT); lo = Math.min(lo, st.copter.y); }
  return C.START_Y - lo;
}
const hLow = heightFor(50), hHigh = heightFor(72);
T('满转速比低转速飞得高', hHigh > hLow + 200, hHigh.toFixed(0) + ' > ' + hLow.toFixed(0));

/* 6. 纸铃真实可达：每个目标至少要被某组倾角扫到 */
const profiles = [
  ['left', () => -1],
  ['right', () => 1],
  ['center', () => 0],
  ['wave1', (t) => Math.sin(t * 2.2) > 0 ? 1 : -1],
  ['wave2', (t) => Math.cos(t * 1.6) > 0 ? 1 : -1],
  ['steer', (t, x, y) => x < 360 ? 1 : -1],
  ['lateLeft', (t) => t < 0.65 ? 1 : -1],
  ['lateRight', (t) => t < 0.65 ? -1 : 1],
  ['pulse', (t) => (t % 0.9) < 0.45 ? -1 : 1],
];
for (let idx = 0; idx < C.TARGETS.length; idx++) {
  let hitBy = '';
  for (const [name, fn] of profiles) {
    api.start(); st.spin = 72; api.launch();
    flyUntilLand(1200, fn);
    if (st.targets[idx].hit) { hitBy = name; break; }
  }
  T('纸铃 ' + (idx + 1) + ' 在弹道可达域内', !!hitBy, hitBy || ('(' + C.TARGETS[idx].x + ',' + C.TARGETS[idx].y + ') 扫不到'));
}

/* 7. 纸铃计分与分段奖励 */
api.start(); st.spin = 72; api.launch();
const beforeRing = st.score;
api.checkRings(300, 825, 300, 825);
T('穿过纸铃真加分', st.score > beforeRing, '+' + (st.score - beforeRing));
T('同一纸铃不重复计分', (function () { const s = st.score; api.checkRings(300, 825, 300, 825); return st.score === s; })());

/* 8. 五飞收工，错题本笔记不白费 */
api.start();
for (let i = 0; i < C.MAX_FLIGHTS; i++) {
  st.spin = 52;
  api.launch();
  flyUntilLand(1200);
  stepN(130);
}
T('五飞后进入结算页', st.phase === 'result', 'phase=' + st.phase);
T('结算写入最佳分存档', JSON.parse(store['bamboo_copter_v1']).bestScore >= st.score);
T('低分飞行留下手感笔记', st.notes > 0, 'notes=' + st.notes);

/* 9. 图鉴阈值递增且手感参数真实不同 */
T('竹料阈值递增', api.STYLES.every((s, i) => i === 0 || s.need > api.STYLES[i - 1].need));
T('竹料 lift/mass/drag 有真实差异', new Set(api.STYLES.map(s => s.lift + '/' + s.mass + '/' + s.drag)).size === api.STYLES.length);

/* 10. 长跑数值有限性：倾角、转速、位置、分数都不能 NaN */
api.start(); st.spin = 72; api.launch();
let finite = true;
for (let i = 0; i < 2400; i++) {
  st.keyTilt = Math.sin(i / 37) > 0 ? 1 : -1;
  api.step(C.DT);
  if (!isFinite(st.copter.x) || !isFinite(st.copter.y) || !isFinite(st.copter.vx) || !isFinite(st.copter.vy) || !isFinite(st.spin) || !isFinite(st.tilt) || !isFinite(st.score)) { finite = false; break; }
}
T('长跑无 NaN（位置/速度/转速/倾角/分数有限）', finite);

console.log('\n通过 ' + pass + ' / 失败 ' + fail);
console.log(fail === 0 ? 'ALL PASS' : 'FAILED');
process.exit(fail === 0 ? 0 : 1);
