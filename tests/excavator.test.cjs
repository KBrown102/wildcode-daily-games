// 465 挖掘机 · Excavator · 无头物理内核测试
// 用法: node tests/excavator.test.cjs
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'games', '465-excavator', 'index.html');
const html = fs.readFileSync(FILE, 'utf8');

let pass = 0, fail = 0;
function T(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? '  ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? '  →  ' + extra : '')); }
}

const scripts = [...html.matchAll(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const mainCode = scripts.find(s => s.indexOf('window.__exc') !== -1);
T('主脚本可提取', !!mainCode);
T('接了共享 BGM 引擎', html.indexOf('../_lib/bgm.js') !== -1);
T('BGM.play 用 heal 预设', html.indexOf("BGM.play('heal'") !== -1);
T('静音联动 BGM.setMuted', html.indexOf('BGM.setMuted') !== -1);
T('auto 截图冻结标志存在', html.indexOf('st.autoFreeze=true') !== -1);
T('backing store 落盘', html.indexOf('cv.width=C.W;cv.height=C.H') !== -1);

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
      id, style: {}, textContent: '', innerHTML: '', value: '0', disabled: false,
      classList: { add: () => {}, remove: () => {}, toggle: () => {}, contains: () => false },
      addEventListener: () => {}, appendChild: () => {}, setAttribute: () => {}, getAttribute: () => '',
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 720, height: 1160 }),
    };
  }
  return elements[id];
}
const depEls = [0, 1, 2].map(d => ({
  _d: d, style: {}, classList: { add: () => {}, remove: () => {}, toggle: () => {}, contains: () => false },
  addEventListener: () => {}, setAttribute: () => {}, getAttribute: () => String(d),
}));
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
    createElement: () => makeCanvasStub(),
    querySelectorAll: sel => sel === '.dep' ? depEls : [],
    documentElement: { classList: { add: () => {}, remove: () => {} }, style: { setProperty: () => {} } },
    addEventListener: () => {},
  },
  window: null, addEventListener: () => {}, requestAnimationFrame: () => 0,
  devicePixelRatio: 1, innerWidth: 720, innerHeight: 1160,
};
sandbox.window = sandbox;
sandbox.AudioContext = undefined; sandbox.webkitAudioContext = undefined;

try { new vm.Script(mainCode, { filename: '465-main.js' }); T('语法检查通过', true); }
catch (e) { T('语法检查通过', false, e.message); console.log('FAILED'); process.exit(1); }
try { vm.createContext(sandbox); vm.runInContext(mainCode, sandbox, { filename: '465-main.js' }); T('桩环境加载零异常', true); }
catch (e) { T('桩环境加载零异常', false, e.message); console.log('FAILED'); process.exit(1); }

const api = sandbox.window.__exc;
T('测试钩子就绪', !!api);
const C = api.CONST, st = api.st, SAVE = api.SAVE;
function stepN(n) { for (let i = 0; i < n; i++) api.step(C.DT); }
function runDig(depth, aimX, maxSteps) {
  // 摆好落点与深度后开挖，一直推进到回到 idle（一个完整周期）
  api.st.aimX = aimX; api.st.depth = depth;
  api.startDig();
  let n = 0;
  while (api.st.bucket.phase !== 'idle' && n < (maxSteps || 2200)) { api.step(C.DT); n++; }
  return n;
}

/* ============ 1. 土堆真物理 ============ */
api.start();
T('开局 phase/view 正确', st.phase === 'play' && st.view === 'game');
T('土粒总数正确', st.parts.length === C.N_SOIL + api.FINDS.length * 2, 'parts=' + st.parts.length);
T('土堆顶高度合理', st.pileTop > C.FLOOR - 320 && st.pileTop < C.FLOOR - 40, 'pileTop=' + st.pileTop.toFixed(1));
const soilInPile = () => st.parts.filter(p => p.kind === 0 && !p.counted && !p.inBucket && p.x < C.TRUCK_L - 20).length;

/* ============ 2. noop 恒 0 ============ */
api.start();
const score0 = st.score, loaded0 = st.loaded, pile0 = soilInPile();
stepN(3000); // 静置 25 秒
T('noop：静置 25 秒分数恒 0', st.score === score0 && st.loaded === loaded0, 'score=' + st.score + ' loaded=' + st.loaded);
T('noop：土堆不自己流进车斗', soilInPile() === pile0, 'before=' + pile0 + ' after=' + soilInPile());
T('noop：铲斗保持待命', st.bucket.phase === 'idle');

/* ============ 3. 挖掘真铲起土 + 土堆出现坑 ============ */
api.start();
const beforeDig = soilInPile();
api.st.aimX = C.PILE_CX; api.st.depth = 2; // 深铲，确保够到土
api.startDig();
let maxInBucket = 0, digSteps = 0;
while (st.bucket.phase === 'dig' && digSteps < 400) { api.step(C.DT); maxInBucket = Math.max(maxInBucket, api.countInBucket()); digSteps++; }
T('下铲阶段真铲起土粒（非脚本）', maxInBucket > 0, 'maxInBucket=' + maxInBucket);
const afterDig = soilInPile();
T('挖过后土堆出现真坑（粒子减少）', afterDig < beforeDig, 'before=' + beforeDig + ' after=' + afterDig);

/* ============ 4. 一铲完整周期 → 土落进车斗计分 ============ */
let n = 0;
while (st.bucket.phase !== 'idle' && n < 2200) { api.step(C.DT); n++; }
stepN(240); // 让落下的土沉降进车斗
T('完整周期后回到待命', st.bucket.phase === 'idle', 'steps=' + n);
T('土落进车斗 → 装车方数 > 0', st.loaded > 0, 'loaded=' + st.loaded);
T('土落进车斗 → 得分 > 0', st.score > 0, 'score=' + st.score);
T('一铲消耗 1 把', st.shovels === C.SHOVELS - 1, 'shovels=' + st.shovels);

/* ============ 5. 深铲 vs 浅铲：捕获量差异 ============ */
function digCaptured(depth) {
  api.start();api.st.aimX = C.PILE_CX;api.st.depth = depth;api.startDig();
  let mx = 0, k = 0;
  while (st.bucket.phase === 'dig' && k < 400) { api.step(C.DT); mx = Math.max(mx, api.countInBucket()); k++; }
  return mx;
}
const shallow = digCaptured(0), deep = digCaptured(2);
T('深铲铲起 >= 浅铲（真实差异）', deep >= shallow, 'shallow=' + shallow + ' deep=' + deep);

/* ============ 6. 出土物：落进车斗 → 点亮图鉴 + 额外计分 ============ */
// 挖掘→落斗主链路已在前项验证；这里专测「出土物计分」这一环节：
// 取一件尚未点亮的稀有物，投到车斗上方让其自由落下（真物理落斗）
api.start();
const rare = st.parts.find(p => p.kind === 1 && p.fi === 5); // 金块，稀有度最高
SAVE.book[5] = false; // 清除前置挖掘测试可能点亮的状态，独立验证本环节
const scoreBeforeFind = st.score;
if (rare) {
  rare.inBucket = false; rare.loose = true; rare.counted = false;
  rare.x = C.TRUCK_CX; rare.y = C.TRUCK_TOP - 60; rare.vx = 0; rare.vy = 0;
}
stepN(180); // 落到车斗并触发 onCounted
T('出土物落斗 → 图鉴点亮', SAVE.book[5] === true, 'book[5]=' + SAVE.book[5]);
T('出土物落斗 → 额外计分', st.score - scoreBeforeFind >= api.FINDS[5].pts,
  'delta=' + (st.score - scoreBeforeFind) + ' expect>=' + api.FINDS[5].pts);
T('出土物计入挖到件数', st.finds >= 1 && st.runFinds >= 1);

/* ============ 7. 一局 10 铲 → 结算 ============ */
api.start();
for (let s = 0; s < C.SHOVELS; s++) {
  api.st.aimX = C.PILE_L + 40 + (s * 47) % (C.PILE_R - C.PILE_L - 80);
  api.st.depth = s % 3;
  const used = runDig(api.st.depth, api.st.aimX, 2400);
  if (used >= 2400) break;
  stepN(160);
}
T('十铲后进入结算', st.phase === 'over', 'phase=' + st.phase + ' shovels=' + st.shovels);
T('结算写入生涯最佳', SAVE.best > 0, 'best=' + SAVE.best);

/* ============ 8. 粒子有限值守卫 ============ */
const allFinite = st.parts.every(p => isFinite(p.x) && isFinite(p.y) && isFinite(p.vx) && isFinite(p.vy) && isFinite(p.r));
T('所有粒子坐标/速度有限（无 NaN 传染）', allFinite);

/* ============ 9. 渲染零异常（桩） ============ */
let renderErr = null;
try { api.render(); } catch (e) { renderErr = e.message; }
T('render 零异常', !renderErr, renderErr || '');

console.log('\nRESULT ' + pass + ' pass / ' + fail + ' fail');
if (fail > 0) process.exit(1);
