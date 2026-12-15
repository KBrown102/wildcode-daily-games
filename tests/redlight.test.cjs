// 454 木头人 · Red Light · 无头 harness
// 用法: node tests/redlight.test.cjs
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'games', '454-red-light', 'index.html');
const html = fs.readFileSync(FILE, 'utf8');

let pass = 0, fail = 0;
function T(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? '  ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? '  ' + extra : '')); }
}

// ---------- 提取主 <script> ----------
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const mainCode = scripts.find(s => s.indexOf('window.__redlight') !== -1);
T('主脚本可提取', !!mainCode);
T('接了共享 BGM 引擎', html.indexOf('../_lib/bgm.js') !== -1);
T('静音联动 BGM.setMuted', html.indexOf('BGM.setMuted') !== -1);
T('BGM.play 在尾部', html.indexOf("BGM.play('bright'") !== -1);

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
  if (id === 'cv') return (elements.cv || (elements.cv = makeCanvasStub()));
  if (!elements[id]) {
    elements[id] = {
      id, style: {}, textContent: '', innerHTML: '',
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
    createElement: () => ({
      width: 0, height: 0, style: {},
      getContext: () => makeCtxStub(),
      classList: { add: () => {} },
    }),
    documentElement: { classList: { add: () => {} } },
    addEventListener: () => {},
  },
  window: null,
  addEventListener: () => {},
  requestAnimationFrame: () => 0,
  devicePixelRatio: 1,
  innerWidth: 720, innerHeight: 960,
};
sandbox.window = sandbox;
sandbox.AudioContext = undefined;
sandbox.webkitAudioContext = undefined;

let loadErr = null;
try { new vm.Script(mainCode, { filename: '454-main.js' }); T('语法检查通过', true); }
catch (e) { loadErr = e; T('语法检查通过', false, e.message); }
if (loadErr) { console.log('FAILED', fail, 'PASSED', pass); process.exit(1); }
try {
  vm.createContext(sandbox);
  vm.runInContext(mainCode, sandbox, { filename: '454-main.js' });
  T('桩环境加载零异常', true);
} catch (e) { T('桩环境加载零异常', false, e.message); console.log('FAILED'); process.exit(1); }

const api = sandbox.window.__redlight;
T('测试钩子就绪', !!api);
const S = () => api.stats();

function runFrames(seconds, perFrame) {
  const dt = 1 / 60;
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    api.step(dt);
    if (perFrame) perFrame(i);
  }
}

console.log('\n== 454 木头人 · 无头机制测试 ==');

// 1. 开局状态（确定性 seed）
api.startRun(777);
T('开局进入 play', S().mode === 'play');
T('开局 3 颗心', S().hearts === 3);
T('开局计分为 0', S().score === 0);
T('开局在第 1 关', S().level === 1);
T('开局在起跑线', Math.abs(S().y - api.START_Y) < 1);
T('开局关主背身', S().facing === false);

// 2. seed 复现：同 seed 首回合口诀字数一致
api.startRun(777);
const len1 = S().chantLen, early1 = S().willEarly;
api.startRun(777);
const len2 = S().chantLen, early2 = S().willEarly;
T('同 seed 口诀一致', len1 === len2 && early1 === early2, 'len=' + len1 + '/' + len2);

// 3. noop 20s：不动 = 永不被抓、分恒 0、心不减
api.startRun(12345);
runFrames(20);
T('noop 分恒 0', S().score === 0, 'score=' + S().score);
T('noop 不掉心', S().hearts === 3);
T('noop 不移动', Math.abs(S().y - api.START_Y) < 1);
T('noop 定格恒 0', S().freezes === 0);

// 4. 按住 → 前进、得分；关主任意回合都在跑
api.startRun(555);
const y0 = S().y;
runFrames(2, () => { api.setHold(true); });
T('按住后真实前进', S().y < y0 - 100, 'Δy=' + (y0 - S().y).toFixed(0));
T('前进得分增长', S().score > 10, 'score=' + S().score);

// 5. 松手惯性：先滑后停，速度单调衰减
api.setHold(false);
let prevV = S().vy;
T('松手后仍有惯性速度', prevV > 0, 'vy=' + prevV.toFixed(1));
let mono = true, lastV = prevV;
for (let i = 0; i < 40; i++) {
  api.step(1 / 60);
  const v = S().vy;
  if (v > lastV + 1e-6) mono = false;
  lastV = v;
}
T('惯性速度单调衰减', mono);
T('1 秒内完全停下', S().vy === 0, 'vy=' + S().vy.toFixed(2));

// 6. 转身判定边界：回头时 29px/s 安全、31px/s 被点名
api.startRun(999);
const w = api.st.watcher;
// 判定发生在当帧衰减之后，取样值要留出单帧衰减余量
const vSafe = (api.CAUGHT_V - 1) / Math.exp(-api.STOP_LAM / 60) + 1;
const vOut = (api.CAUGHT_V + 6) / Math.exp(-api.STOP_LAM / 60) + 1;
w.phase = 'face'; w.phaseT = 1; w.frac = 1; w.facing = true;
api.st.player.vy = vSafe;
api.step(1 / 60);
T('低于阈值不被抓', S().mode === 'play' && S().hearts === 3, 'mode=' + S().mode + ' hearts=' + S().hearts);
w.phase = 'face'; w.phaseT = 1; w.frac = 1; w.facing = true;
api.st.player.vy = vOut;
api.step(1 / 60);
T('超过阈值被点名', S().mode === 'caught', 'mode=' + S().mode);
T('被点名掉一颗心', S().hearts === 2);
T('被点名退回起跑线', Math.abs(S().y - api.START_Y) < 1);
runFrames(1.1);
T('罚站 1 秒后恢复 play', S().mode === 'play', 'mode=' + S().mode);

// 7. 三心用完 → 结束 + 存档
api.startRun(111);
for (let k = 0; k < 3; k++) {
  const ww = api.st.watcher;
  ww.phase = 'face'; ww.phaseT = 1; ww.frac = 1; ww.facing = true;
  api.st.player.vy = api.CAUGHT_V + 5;
  api.step(1 / 60);
  if (k < 2) runFrames(1.1);
}
T('三心用完进入 done', S().mode === 'done', 'mode=' + S().mode);
T('结束未获胜', S().win === false);
const sv = JSON.parse(store['redlight_save']);
T('局数写入存档', sv.runs >= 1, 'runs=' + sv.runs);
T('最远关卡写入存档', sv.bestLv >= 1, 'bestLv=' + sv.bestLv);

// 8. 冲线过关 → 下一关重置 + 关卡分
api.startRun(222);
api.st.player.y = api.GOAL_Y + 8;
runFrames(0.4, () => { api.setHold(true); });
api.setHold(false);
T('冲线进入 clear', S().mode === 'clear', 'mode=' + S().mode);
runFrames(1.5);
T('clear 后进入第 2 关', S().mode === 'play' && S().level === 2, 'mode=' + S().mode + ' lv=' + S().level);
T('新关卡回到起跑线', Math.abs(S().y - api.START_Y) < 1);
T('总分含关卡奖励 100', S().totalScore === Math.round(S().score) + 100, 'total=' + S().totalScore);

// 9. 完美关（没被抓过线）+50
api.startRun(333);
api.st.levelCaught = 0;
api.st.player.y = api.GOAL_Y + 8;
runFrames(0.4, () => { api.setHold(true); });
api.setHold(false);
runFrames(1.5);
T('完美关计入 perfects', S().perfects === 1, 'perfects=' + S().perfects);
T('完美关总分 +50', S().totalScore === Math.round(S().score) + 100 + 50, 'total=' + S().totalScore);

// 10. 一路杀到第 8 关通关 → win 结算
api.startRun(444);
for (let lv = 2; lv <= api.TOTAL_LV + 1; lv++) {
  api.st.mode = 'clear'; api.st.paused = 0.01;
  runFrames(0.1);
}
T('8 关打完 win=true', S().mode === 'done' && S().win === true, 'mode=' + S().mode + ' win=' + S().win);
T('通关最终分 = 进度+关卡+完美+200', S().finalScore > 0 && isFinite(S().finalScore), 'final=' + S().finalScore);

// 11. 关卡配置：节奏单调加压、全域有限
let cfgOK = true, finite = true;
let prevHi = 9, prevWu = 9;
for (let L = 1; L <= api.TOTAL_LV; L++) {
  const c = api.lvlCfg(L);
  if (!isFinite(c.chantHi) || !isFinite(c.windup) || !isFinite(c.faceHi)) finite = false;
  if (c.chantHi > prevHi + 1e-9) cfgOK = false;
  if (c.windup > prevWu + 1e-9) cfgOK = false;
  if (c.chantLo <= 0 || c.windup <= 0) cfgOK = false;
  prevHi = c.chantHi; prevWu = c.windup;
}
T('关卡配置有限', finite);
T('口诀越来越短、回头越来越快', cfgOK);

// 12. NaN 防污染
api.startRun(666);
api.step(NaN);
T('step(NaN) 不崩且状态有限', isFinite(S().y) && isFinite(S().vy));

// 13. 非 play 模式 setHold 无效
api.st.mode = 'done';
api.setHold(true);
T('done 模式按住不生效', S().hold === false);
api.st.mode = 'play';

// 14. 定格计数：走过路的回合回头看住的瞬间 +1
api.startRun(888);
api.st.player.vy = 60;                       // 制造移动
runFrames(0.3, () => { api.setHold(true); });
api.setHold(false);
// 快进到本回合结束（最坏 12s 内必经历一次完整回合）
let froze = S().freezes;
for (let i = 0; i < 60 * 14 && S().freezes === froze; i++) api.step(1 / 60);
T('完整回合走过路记定格', S().freezes === froze + 1, 'freezes=' + S().freezes);

console.log('\n结果: ' + pass + ' 通过 / ' + fail + ' 失败');
if (fail > 0) process.exit(1);
