// 462 抓子儿 · Pebble Catch · 无头物理内核测试
// 用法: node tests/pebble.test.cjs
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'games', '462-pebble-catch', 'index.html');
const html = fs.readFileSync(FILE, 'utf8');

let pass = 0, fail = 0;
function T(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? '  ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? '  →  ' + extra : '')); }
}

const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const mainCode = scripts.find(s => s.indexOf('window.__pebble') !== -1);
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
  document: {
    getElementById: el,
    createElement: () => ({ style: {}, innerHTML: '', className: '', addEventListener: () => {}, classList: { add: () => {} } }),
    documentElement: { classList: { add: () => {}, remove: () => {} }, style: { setProperty: () => {} } },
    addEventListener: () => {},
  },
  window: null, addEventListener: () => {}, requestAnimationFrame: () => 0,
  devicePixelRatio: 1, innerWidth: 720, innerHeight: 1160,
};
sandbox.window = sandbox;
sandbox.AudioContext = undefined; sandbox.webkitAudioContext = undefined;

try { new vm.Script(mainCode, { filename: '462-main.js' }); T('语法检查通过', true); }
catch (e) { T('语法检查通过', false, e.message); console.log('FAILED'); process.exit(1); }
try { vm.createContext(sandbox); vm.runInContext(mainCode, sandbox, { filename: '462-main.js' }); T('桩环境加载零异常', true); }
catch (e) { T('桩环境加载零异常', false, e.message); console.log('FAILED'); process.exit(1); }

const api = sandbox.window.__pebble;
T('测试钩子就绪', !!api);
const C = api.CONST, st = api.st;
function stepN(n) { for (let i = 0; i < n; i++) api.step(C.DT); }

// 抛一次并跑到落回（不含 start，由调用方决定是否重置整局）
// 返回本次 lastCatch 快照（grabbed 已在 resolve 时统计好，grabbedThis 会被清零）
function doToss(power, need, mode) {
  st.need = need;
  api.toss(power);
  let steps = 0;
  while (st.mother.active && !st.mother.resolved && steps < 500) {
    api.step(C.DT);
    if (!st.mother.resolved && st.mother.y < C.CATCH_TOP) {
      for (let i = 0; i < 5; i++) {
        if (!st.stones[i].grabbed) { api.grab(i); break; }
      }
    }
    if (mode === 'catch' && api.canCatch()) { api.tryCatch(); break; }
    steps++;
  }
  return st.lastCatch;
}

console.log('\n== 462 抓子儿 · 无头物理测试 ==');

/* 1. noop 恒 0 */
api.start();
stepN(600);
T('noop：不抛不抓，分数恒 0', st.score === 0, 'score=' + st.score);
T('noop：不抛时抓子无效', api.grab(0) === false && st.collected === 0);
T('noop：未抛时 tryCatch 无效', api.tryCatch() === false);
T('noop：未抛时 resolve 无效', api.resolve('catch') === false);

/* 2. 蓄力三角波 */
api.start();
api.beginCharge();
for (let i = 0; i < 40; i++) api.chargeLevel(C.DT);
T('蓄力：力条从 0 升起', st.power > 0 && st.power < 1, 'power=' + st.power.toFixed(3));
let sawHigh = false;
for (let i = 0; i < 200; i++) { api.chargeLevel(C.DT); if (st.power > 0.9) sawHigh = true; }
T('蓄力：力条能到高位（三角波）', sawHigh);

/* 3. 真抛物线：上升 vy<0 / 最高点 vy≈0 / 下落 vy>0 */
api.start();
api.toss(0.8);
let minVy = 0, maxVy = 0, minY = 1e9, sawUp = false, sawDown = false;
for (let i = 0; i < 400 && st.mother.active && !st.mother.resolved; i++) {
  api.step(C.DT);
  minVy = Math.min(minVy, st.mother.vy); maxVy = Math.max(maxVy, st.mother.vy);
  minY = Math.min(minY, st.mother.y);
  if (st.mother.vy < -100) sawUp = true;
  if (st.mother.vy > 100) sawDown = true;
}
T('抛物线：先上升（vy<0）', sawUp && minVy < -600, 'minVy=' + minVy.toFixed(0));
T('抛物线：后下落（vy>0）', sawDown && maxVy > 600, 'maxVy=' + maxVy.toFixed(0));
T('抛物线：到达足够高度', minY < 560, 'apexY=' + minY.toFixed(0));

/* 4. 滞空闸门：满力可抓满 5 颗，低力抓不满 */
api.start(); const cFull = doToss(1.0, 5, 'catch');
const fullGrab = cFull ? cFull.grabbed : -1;
T('满力滞空：能抓满 5 颗（目标可达）', fullGrab === 5, '抓到 ' + fullGrab + '/5');
api.start(); const cLow = doToss(0.0, 5, 'catch');
const lowGrab = cLow ? cLow.grabbed : -1;
T('低力滞空：抓不满 5 颗（力度有意义）', lowGrab < 5, '抓到 ' + lowGrab + '/5');
T('力度改变可抓数（真滞空闸门）', fullGrab > lowGrab, fullGrab + ' > ' + lowGrab);

/* 5. 抓取冷却：同一帧不能连抓多颗 */
api.start();
api.toss(1.0);
for (let i = 0; i < 30; i++) api.step(C.DT);
const g1 = api.grab(0), g2 = api.grab(1);
T('抓取冷却：一次只抓一颗', g1 === true && g2 === false, 'g1=' + g1 + ' g2=' + g2);

/* 6. 接住判定：可抓区不触发接，落回低处才触发 */
api.start();
api.toss(0.9);
for (let i = 0; i < 40; i++) api.step(C.DT);
T('高处时不能接（还在抓子阶段）', api.canCatch() === false, 'y=' + st.mother.y.toFixed(0));
let caught = false, wasPerfect = false;
for (let i = 0; i < 400 && st.mother.active && !st.mother.resolved; i++) {
  api.step(C.DT);
  if (api.canCatch()) { caught = api.tryCatch(); wasPerfect = st.perfectCatch > 0; break; }
}
T('落回低处可接住', caught === true);
T('掌心区接住判为巧劲', wasPerfect === true, 'perfect=' + st.perfectCatch);

/* 7. 完成度：抓够 need 才进轮，抓不够保留分但不进轮 */
api.start();
doToss(1.0, 1, 'catch');
T('抓够 1 颗：进第 1 轮', st.round === 1 && st.need === 2, 'round=' + st.round + ' need=' + st.need);
const scoreAfterComplete = st.score;
doToss(0.0, 5, 'catch');
T('抓不够：不进轮', st.round === 1, 'round=' + st.round);
T('抓不够：已抓的分保留', st.score > scoreAfterComplete, st.score + ' > ' + scoreAfterComplete);

/* 8. 漏接：断连击、记 miss */
api.start();
api.toss(1.0);
api.grab(0);
let missed = false;
for (let i = 0; i < 600 && st.mother.active; i++) { api.step(C.DT); if (st.missCount > 0) { missed = true; break; } }
T('漏接：自动结算 miss', missed && st.combo === 0, 'miss=' + st.missCount + ' combo=' + st.combo);

/* 9. 结算：抛数用尽进 result */
api.start();
st.tosses = st.maxTosses - 1;
api.toss(0.7);
for (let i = 0; i < 600 && st.mother.active; i++) { api.step(C.DT); if (api.canCatch()) { api.tryCatch(); break; } }
T('抛数用尽：进入结算', st.phase === 'result', 'phase=' + st.phase);

/* 10. 存档：最佳分/最长连抓/累计抓子 */
T('存档写入最佳分', JSON.parse(store[C ? 'pebble_catch_v1' : 'pebble_catch_v1']).bestScore >= 0);
T('存档含累计抓子字段', 'totalGrab' in JSON.parse(store['pebble_catch_v1']));

/* 11. 图鉴解锁阈值单调 */
T('石子图鉴阈值递增', api.STONES.every((s, i) => i === 0 || s.need > api.STONES[i - 1].need));

/* 12. 数值有限性：长时间跑不产生 NaN */
api.start();
api.toss(1.0);
let finite = true;
for (let i = 0; i < 2000; i++) {
  api.step(C.DT);
  if (!isFinite(st.mother.x) || !isFinite(st.mother.y) || !isFinite(st.score) || !isFinite(st.power)) { finite = false; break; }
  if (!st.mother.active && i % 200 === 0) api.toss(0.5 + (i % 3) * 0.2);
}
T('长跑无 NaN（母石/分数/力条有限）', finite);

/* 13. 甜区判定 */
api.start();
api.toss((C.PERFECT_A + C.PERFECT_B) / 2);
T('甜区力道判 sweet', st.sweet === true, 'power=' + st.tossPower.toFixed(2));
api.start();
api.toss(0.1);
T('非甜区力道不判 sweet', st.sweet === false);

console.log('\n通过 ' + pass + ' / 失败 ' + fail);
console.log(fail === 0 ? 'ALL PASS' : 'FAILED');
process.exit(fail === 0 ? 0 : 1);
