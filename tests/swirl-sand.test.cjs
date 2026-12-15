// 451 摇沙成光 · 无头 harness
// 用法: node tests/swirl-sand.test.cjs [--calibrate]
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'games', '451-swirl-sand', 'index.html');
const html = fs.readFileSync(FILE, 'utf8');

let pass = 0, fail = 0;
function T(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? '  ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? '  ' + extra : '')); }
}

// ---------- 提取 <script> ----------
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
T('脚本可提取', scripts.length >= 1);

// ---------- 桩 DOM / Canvas ----------
function makeCtxStub() {
  const noop = () => {};
  return new Proxy({
    canvas: {},
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    measureText: () => ({ width: 10 }),
  }, {
    get(t, k) { if (k in t) return t[k]; return noop; },
    set() { return true; }
  });
}
function makeCanvasStub() {
  return {
    width: 0, height: 0, style: {},
    getContext: () => makeCtxStub(),
    addEventListener: () => {},
    setPointerCapture: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 720, height: 960 }),
  };
}
const elements = {};
function el(id) {
  if (id === 'cv') { return makeCanvasStub(); }
  if (!elements[id]) {
    elements[id] = {
      id, style: {}, textContent: '', innerHTML: '',
      classList: { add: () => {}, remove: () => {}, contains: () => false },
      addEventListener: () => {},
      appendChild: () => {}, setAttribute: () => {},
    };
  }
  return elements[id];
}
const store = {};
const sandbox = {
  console, Math, JSON, performance: { now: () => Date.now() },
  location: { search: '' },
  localStorage: {
    getItem: k => store[k] !== undefined ? store[k] : null,
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; },
  },
  document: {
    getElementById: el,
    createElement: () => makeCanvasStub(),
    documentElement: { classList: { add: () => {} } },
    addEventListener: () => {},
  },
  window: null, // 下面自指
  addEventListener: () => {},
  requestAnimationFrame: () => 0,
  setTimeout: (fn) => 0,
  devicePixelRatio: 1,
  innerWidth: 720, innerHeight: 960,
};
sandbox.window = sandbox;
sandbox.AudioContext = undefined;
sandbox.webkitAudioContext = undefined;

const mainCode = scripts[0];
let loadErr = null;
try {
  new vm.Script(mainCode, { filename: '451-main.js' }); // 语法检查
  T('语法检查通过', true);
} catch (e) { loadErr = e; T('语法检查通过', false, e.message); }
if (loadErr) { console.log('FAILED', fail, 'PASSED', pass); process.exit(1); }

try {
  vm.createContext(sandbox);
  vm.runInContext(mainCode, sandbox, { filename: '451-main.js' });
  T('桩环境加载零异常', true);
} catch (e) { T('桩环境加载零异常', false, e.message); console.log('FAILED'); process.exit(1); }

const api = sandbox.window.__swirl;
T('测试钩子就绪', !!api);

// ---------- 场景辅助 ----------
function runFrames(seconds, swirlA, swirlW) {
  const dt = 1 / 60;
  let steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    if (swirlA !== undefined) api.setSwirl(swirlA, swirlW);
    api.st.time += dt;
    api.physicsStep(dt);
    if (i % 12 === 0) api.checkCondense();
    // 凝聚动画推进（与主循环一致）
    for (let k = api.st.condensing.length - 1; k >= 0; k--) {
      const cg = api.st.condensing[k];
      cg.t += dt / 0.55;
      if (cg.t >= 1) {
        let orb = { ci: cg.ci, ang: 0.6, orbR: 140, r: 9 + Math.sqrt(cg.pts.length) * 1.7, born: 1 };
        api.st.orbs.push(orb);
        api.st.condensing.splice(k, 1);
      }
    }
  }
}
function grainsAllFiniteInBowl() {
  const R = api.TUNE.R;
  return api.st.grains.every(g => isFinite(g.x) && isFinite(g.y) && Math.hypot(g.x - 360, g.y - 455) < R + 2);
}

// ---------- 测 1：noop 恒 0 ----------
api.startLevel(0);
runFrames(6, 0, 0); // A=0 冻结
T('noop 6 秒零凝聚', api.st.orbs.length === 0 && api.st.grains.length === 72,
  'grains=' + api.st.grains.length + ' orbs=' + api.st.orbs.length);
// A 衰减到 0 后冻结
api.setSwirl(1, 1.2); runFrames(0.5);
api.setSwirl(0, 0); runFrames(2);
const posAfterFreeze = api.st.grains.slice(0, 5).map(g => g.x.toFixed(1) + ',' + g.y.toFixed(1)).join('|');
runFrames(2);
const posAfterFreeze2 = api.st.grains.slice(0, 5).map(g => g.x.toFixed(1) + ',' + g.y.toFixed(1)).join('|');
T('不摇就冻结（位置不变）', posAfterFreeze === posAfterFreeze2);

// ---------- 测 2：L1 恒定搅拌可通关 + 量耗时 ----------
api.startLevel(0);
let t0 = 0, done1 = false;
for (let s = 0; s < 240; s += 1/60) {
  api.setSwirl(1, 1.25); api.st.time += 1/60;
  api.physicsStep(1/60);
  if ((Math.round(s * 60)) % 12 === 0) api.checkCondense();
  for (let k = api.st.condensing.length - 1; k >= 0; k--) {
    const cg = api.st.condensing[k];
    cg.t += (1/60) / 0.55;
    if (cg.t >= 1) { api.st.orbs.push({ ci: cg.ci, ang: .6, orbR: 140, r: 10, born: 1 }); api.st.condensing.splice(k, 1); }
  }
  if (api.st.grains.length === 0 && api.st.condensing.length === 0) { t0 = s; done1 = true; break; }
}
T('L1 恒定搅拌可通关', done1, '耗时=' + t0.toFixed(1) + 's');
T('L1 沙粒始终在盏内', grainsAllFiniteInBowl());

// ---------- 测 3：全 8 关扫测（恒定搅拌 240s 上限） ----------
const times = [];
let allDone = true;
for (let lv = 0; lv < api.LEVELS.length; lv++) {
  api.startLevel(lv);
  let done = false, tt = 0;
  for (let s = 0; s < 240; s += 1/60) {
    api.setSwirl(1, 1.25); api.st.time += 1/60;
    api.physicsStep(1/60);
    if ((Math.round(s * 60)) % 12 === 0) api.checkCondense();
    for (let k = api.st.condensing.length - 1; k >= 0; k--) {
      const cg = api.st.condensing[k];
      cg.t += (1/60) / 0.55;
      if (cg.t >= 1) { api.st.orbs.push({ ci: cg.ci, ang: .6, orbR: 140, r: 10, born: 1 }); api.st.condensing.splice(k, 1); }
    }
    if (api.st.grains.length === 0 && api.st.condensing.length === 0) { done = true; tt = s; break; }
  }
  times.push(tt);
  if (!done) allDone = false;
  if (!grainsAllFiniteInBowl()) T('L' + (lv + 1) + ' 沙粒在盏内', false);
}
T('全部 8 关可通关', allDone, '耗时=[' + times.map(t => t.toFixed(0)).join(',') + ']s');

// ---------- 测 4：L6 有中柱关卡零异常 & 边界 ----------
api.startLevel(5);
runFrames(4, 1, 1.25);
T('中柱关 4 秒零异常', grainsAllFiniteInBowl(), 'grains=' + api.st.grains.length);

// ---------- 测 5：进度比例单调不减（充电宝：只增不减） ----------
api.startLevel(0);
let monoOK = true, lastP = [0, 0, 0];
for (let i = 0; i < 900; i++) {
  api.setSwirl(1, 1.25);
  api.physicsStep(1/60);
  if (i % 12 === 0) {
    api.checkCondense();
    for (let c = 0; c < 3; c++) if (api.st.progress[c] < lastP[c] - 1e-9) monoOK = false;
    for (let c = 0; c < 3; c++) lastP[c] = api.st.progress[c];
  }
}
T('凝聚进度只增不减', monoOK);

// ---------- 测 6：通关结算 → 星级 + 解锁 + 最佳持久化 ----------
function getSave() { return JSON.parse(store['swirl_save']); }
api.startLevel(0);
api.st.time = 12; // 低于 PAR3[0]=20 → 3 星
api.finishLevel();
T('3 星判定', getSave().stars['0'] === 3, 'stars=' + JSON.stringify(getSave().stars));
T('解锁下一关', getSave().unlocked >= 2);
T('最佳用时落盘', getSave().best.t0 === 12);
api.startLevel(1);
api.st.time = 500;
api.finishLevel();
T('高耗时 1 星', (getSave().stars['1'] || 0) === 1);

// ---------- 测 7：3 星可达（模拟认真搅拌 < PAR3） ----------
const st7 = [0, 1, 4]; // 抽查 L1/L2/L5（无柱）
for (const lv of st7) {
  api.startLevel(lv);
  let done = -1;
  const dt = 1 / 60;
  for (let s = 0; s < 300; s += dt) {
    api.setSwirl(1, 1.2); api.st.time += dt;
    api.physicsStep(dt);
    if (Math.round(s * 60) % 12 === 0) api.checkCondense();
    for (let k = api.st.condensing.length - 1; k >= 0; k--) {
      const cg = api.st.condensing[k];
      cg.t += dt / 0.55;
      if (cg.t >= 1) { api.st.orbs.push({ ci: cg.ci, ang: .6, orbR: 140, r: 10, born: 1 }); api.st.condensing.splice(k, 1); }
    }
    if (api.st.grains.length === 0 && api.st.condensing.length === 0) { done = s; break; }
  }
  T('L' + (lv + 1) + ' 3 星可达', done > 0 && done <= api.PAR3[lv], 'sim=' + done.toFixed(1) + 's ≤ PAR3=' + api.PAR3[lv] + 's');
}

console.log('PASSED ' + pass + '  FAILED ' + fail);
process.exit(fail > 0 ? 1 : 0);
process.exit(fail > 0 ? 1 : 0);
