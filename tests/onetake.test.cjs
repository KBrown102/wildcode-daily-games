// 453 一镜到底 · One Take · 无头 harness
// 用法: node tests/onetake.test.cjs
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'games', '453-one-take', 'index.html');
const html = fs.readFileSync(FILE, 'utf8');

let pass = 0, fail = 0;
function T(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? '  ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? '  ' + extra : '')); }
}

// ---------- 提取主 <script>（跳过 bgm.js 外链与尾部 play 脚本） ----------
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const mainCode = scripts.find(s => s.indexOf('window.__onetake') !== -1);
T('主脚本可提取', !!mainCode);

// ---------- 桩 DOM / Canvas ----------
function makeCtxStub() {
  const noop = () => {};
  return new Proxy({
    canvas: {},
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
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
try { new vm.Script(mainCode, { filename: '453-main.js' }); T('语法检查通过', true); }
catch (e) { loadErr = e; T('语法检查通过', false, e.message); }
if (loadErr) { console.log('FAILED', fail, 'PASSED', pass); process.exit(1); }
try {
  vm.createContext(sandbox);
  vm.runInContext(mainCode, sandbox, { filename: '453-main.js' });
  T('桩环境加载零异常', true);
} catch (e) { T('桩环境加载零异常', false, e.message); console.log('FAILED'); process.exit(1); }

const api = sandbox.window.__onetake;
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

console.log('\n== 453 一镜到底 · 无头机制测试 ==');

// 1. 开局状态（确定性 seed）
api.startTake(12345);
T('开局进入 play', S().mode === 'play');
T('开局计分为 0', S().score === 0);
T('开局 6 个戏点', S().beats === 6, 'beats=' + S().beats);
T('演员在起点', Math.abs(S().actorX - 620) < 1, 'actorX=' + S().actorX);

// 2. seed 可复现
api.startTake(777);
const bx1 = api.st.beats.map(b => Math.round(b.x)).join(',');
const tps1 = api.st.beats.map(b => b.type).join(',');
api.startTake(777);
const bx2 = api.st.beats.map(b => Math.round(b.x)).join(',');
T('同 seed 场景一致', bx1 === bx2 && tps1 === tps1);

// 3. noop 恒 0 —— 不运镜 20 秒，镜感/得分/名场面恒 0
api.startTake(12345);
runFrames(20);
T('noop 镜感恒 0', S().focalTime === 0, 'focalTime=' + S().focalTime);
T('noop 名场面恒 0', S().captured === 0);
T('noop 失焦判定成立', S().focusOK === false, 'actorX=' + S().actorX.toFixed(0) + ' camX=' + S().camX.toFixed(0));
T('noop 对焦质量≈0', S().focusQ < 0.1, 'focusQ=' + S().focusQ.toFixed(3));

// 4. 运镜跟焦 → 镜感累积、五声步音触发
api.startTake(12345);
runFrames(8, () => { api.st.camX = api.st.actor.x; });
T('跟焦后 focusOK=true', S().focusOK === true);
T('跟焦镜感 > 4s', S().focalTime > 4, 'focalTime=' + S().focalTime.toFixed(2));
T('对焦时五声步音在响', S().lastNoteT > 0, 'lastNoteT=' + S().lastNoteT.toFixed(2));

// 5. 高光抓拍：镜头架在戏点处等演员走进来（特写）
api.startTake(12345);
const b0 = api.st.beats[0];
api.st.camX = b0.x;
api.setZoom(1.22);
runFrames(24);
T('戏点被抓拍', b0.captured === true, 'type=' + b0.type + ' actorX=' + S().actorX.toFixed(0));
T('特写标记成立', b0.closeup === true, 'zoom=' + S().zoom);
T('名场面计数=1', S().captured === 1);

// 6. 非特写抓拍：zoom 拉远后抓第二个戏点
let b1 = null, idx1 = -1;
api.startTake(12345);
for (let i = 0; i < api.st.beats.length; i++) if (api.st.beats[i].x > 1500) { b1 = api.st.beats[i]; idx1 = i; break; }
T('找到第二个远处戏点', !!b1, 'x=' + (b1 && b1.x.toFixed(0)));
api.st.camX = b1.x;
api.setZoom(1.0);
runFrames(36);
T('非特写抓拍成功', b1.captured === true);
T('非特写不加特写标', b1.closeup === false);
T('名场面计数=1', S().captured === 1);

// 7. 走完全程 → 杀青结算，分数=镜感%+名场面分
api.startTake(12345);
// 抓满全部 6 个：镜头逐段架到每个戏点（跳过即兴停顿的不确定性，直接每帧把相机对准"下一个未抓的戏点"）
runFrames(180, () => {
  const a = api.st.actor;
  let next = null;
  for (const b of api.st.beats) if (!b.captured && !b.done) { next = b; break; }
  api.st.camX = next ? next.x : a.x;
  api.setZoom(1.0);
});
T('全程走完触发杀青', S().finished === true, 'actorX=' + S().actorX.toFixed(0) + ' time=' + S().time.toFixed(1));
T('结算进入 done', S().mode === 'done');
const focalPct = Math.round(Math.min(1, S().focalTime / S().time) * 100);
const expectScore = focalPct + api.st.beats.filter(b => b.captured).length * 25;
T('总分 = 镜感% + 名场面分', S().score === expectScore, 'score=' + S().score + ' expect=' + expectScore + ' focal=' + focalPct);
T('抓拍数 ≥ 5', S().captured >= 5, 'captured=' + S().captured);

// 8. 存档：最佳分与场记
const sObj = JSON.parse(store['onetake_save']);
T('最佳分写入存档', sObj.best >= expectScore, 'best=' + sObj.best);
T('已拍条数 ≥ 1', sObj.takes >= 1);

// 9. 变焦钳制 0.8~1.5
api.setZoom(3.5);
T('zoom 上限 1.5', S().zoom === 1.5);
api.setZoom(0.1);
T('zoom 下限 0.8', S().zoom === 0.8);
api.setZoom(NaN);
T('NaN 输入保持有限', isFinite(S().zoom));

// 10. 运镜钳制与 NaN 防污染
api.panBy(NaN);
T('panBy(NaN) 不污染 camX', isFinite(S().camX));
api.panBy(-99999);
T('camX 下限钳制 ≥ 0', S().camX >= 0);

// 11. 地面函数有限性
let allFinite = true;
for (let x = -100; x < api.WORLD_LEN + 500; x += 137) if (!isFinite(api.groundH(x))) allFinite = false;
T('groundH 全域有限', allFinite);

console.log('\n结果: ' + pass + ' 通过 / ' + fail + ' 失败');
if (fail > 0) process.exit(1);
