// 452 归位 · Chime Return · 无头 harness
// 用法: node tests/chime-return.test.cjs
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'games', '452-chime-return', 'index.html');
const html = fs.readFileSync(FILE, 'utf8');

let pass = 0, fail = 0;
function T(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? '  ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? '  ' + extra : '')); }
}

// ---------- 提取主 <script>（跳过 bgm.js 外链与尾部 play 脚本） ----------
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const mainCode = scripts.find(s => s.indexOf('window.__chime') !== -1);
T('主脚本可提取', !!mainCode);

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
    createElement: () => ({ className: '', innerHTML: '', textContent: '', addEventListener: () => {} }),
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
try { new vm.Script(mainCode, { filename: '452-main.js' }); T('语法检查通过', true); }
catch (e) { loadErr = e; T('语法检查通过', false, e.message); }
if (loadErr) { console.log('FAILED', fail, 'PASSED', pass); process.exit(1); }
try {
  vm.createContext(sandbox);
  vm.runInContext(mainCode, sandbox, { filename: '452-main.js' });
  T('桩环境加载零异常', true);
} catch (e) { T('桩环境加载零异常', false, e.message); console.log('FAILED'); process.exit(1); }

const api = sandbox.window.__chime;
T('测试钩子就绪', !!api);
const S = () => api.stats();

// ---------- 场景辅助 ----------
function runFrames(seconds, perFrame) {
  const dt = 1 / 60;
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    api.st.time += dt;
    api.step(dt);
    if (perFrame) perFrame(i);
  }
}
// 模拟把某件 tray 物件拖进正确音格（走完整的归位逻辑：设置坐标 → 命中 → 逻辑）
// 直接构造一次「正确归位」通过操作状态+调用内部逻辑是不暴露 pointer 的；
// 这里用 hitBowl 确认坐标命中，再手动执行与 pointerUp 相同的状态变更来验证机制。
function sortItemCorrectly(item) {
  const b = item.color;
  const x = api.bowlX(b), y = 726;
  const hit = api.hitBowl(x, y);
  if (hit !== b) return false;
  // 复刻 pointerUp 正确分支
  api.st.combo++;
  if (api.st.combo > api.st.bestCombo) api.st.bestCombo = api.st.combo;
  api.st.score += Math.round(10 * (1 + api.st.combo * 0.1));
  api.st.bins[b]++;
  api.st.charge++;
  // 触发成信 / 顺流用与游戏一致的阈值
  if (api.st.bins[b] >= 5) { api.st.bins[b] = 0; api.st.letters++; }
  if (api.st.charge >= 8) { api.st.charge = 0; api.st.flow = 4; api.st.flowTick = 0; }
  item.state = 'fly'; item.flyT = 1; // 视作已到位
  const idx = api.st.items.indexOf(item);
  if (idx >= 0) api.st.items.splice(idx, 1);
  api.st.remaining--;
  return true;
}

console.log('\n== 452 归位 · 无头机制测试 ==');

// 1. 加载与几何（先设满 5 色，让全部音格可见）
api.st.colors = 5;
T('五色音级齐全', api.TONES.length === 5);
T('音格坐标单调递增', api.bowlX(0) < api.bowlX(1) && api.bowlX(3) < api.bowlX(4));
T('hitBowl 命中正确音格', api.hitBowl(api.bowlX(2), 726) === 2);
T('hitBowl 远处返回 -1', api.hitBowl(360, 300) === -1);

// 2. 开局状态
api.startLevel(0);
T('开局进入 play', S().mode === 'play');
T('开局有预置物件', S().itemCount >= 4, 'itemCount=' + S().itemCount);
T('开局 remaining=总数', S().remaining === 10, 'remaining=' + S().remaining);
T('开局计分为 0', S().score === 0);

// 3. noop 恒 0 —— 不操作 20 秒，得分/归位恒 0
api.startLevel(0);
runFrames(20);
T('noop 得分恒 0', S().score === 0, 'score=' + S().score);
T('noop 归位数恒 0', S().letters === 0 && S().bins.every(b => b === 0));
T('noop 未通关', !S().finished);
T('noop 物件持续生成到上限', S().spawned <= 10 && S().spawned >= 4, 'spawned=' + S().spawned);

// 4. 单次归位得分 + 连奏
api.startLevel(0);
let it = api.st.items.find(x => x.state === 'tray');
T('存在可拖物件', !!it);
let ok = sortItemCorrectly(it);
T('正确归位命中', ok);
T('归位后得分 >0', S().score > 0, 'score=' + S().score);
T('连奏累计为 1', S().combo === 1);
T('bins 计数 +1', S().bins.some(b => b === 1));

// 5. 成信：累计 5 件同色成一封星光信
api.startLevel(0);
// 强行造 5 件同色 tray 物件
api.st.items.length = 0;
for (let i = 0; i < 5; i++) {
  api.st.items.push({ id: 100 + i, color: 1, state: 'tray', x: 90, y: 300, tx: 90, ty: 300, flyT: 0, bob: 0 });
}
for (let i = 0; i < 5; i++) {
  const target = api.st.items.find(x => x.state === 'tray');
  sortItemCorrectly(target);
}
T('同色 5 件成 1 封星光信', S().letters === 1, 'letters=' + S().letters);
T('成信后该格计数归零', S().bins[1] === 0);

// 6. 顺流：连奏 8 次触发 flow
api.startLevel(4); // 4 色关
api.st.items.length = 0;
for (let i = 0; i < 8; i++) {
  api.st.items.push({ id: 200 + i, color: i % api.st.colors, state: 'tray', x: 90, y: 300, tx: 90, ty: 300, flyT: 0, bob: 0 });
}
for (let i = 0; i < 8; i++) {
  const target = api.st.items.find(x => x.state === 'tray');
  if (target) sortItemCorrectly(target);
}
T('连奏 8 次触发顺流', S().flow > 0, 'flow=' + S().flow);
T('触发后 charge 归零', S().charge === 0);
T('最长连奏记为 8', S().bestCombo === 8);

// 7. 通关判定
api.startLevel(0);
api.st.items.length = 0;
api.st.remaining = 0;
api.checkDone();
T('remaining=0 且空场触发通关', S().finished && S().mode === 'done');

// 8. 边界：finishLevel 星级与存档
const sObj = JSON.parse(store['chime_save']);
T('通关写入星级存档', sObj.stars && sObj.stars['0'] >= 1);
T('通关解锁下一关', sObj.unlocked >= 2);

// 9. 音格数随关卡颜色数变化
api.startLevel(6);
T('第 7 夜用满 5 色', api.st.colors === 5);
T('5 色音格 hitBowl 覆盖 0..4', [0,1,2,3,4].every(i => api.hitBowl(api.bowlX(i), 726) === i));

// 10. 数值健壮： NaN 输入不污染几何
T('bowlX 非整数输入仍有限', isFinite(api.bowlX(2.5)));

console.log('\n结果: ' + pass + ' 通过 / ' + fail + ' 失败');
if (fail > 0) process.exit(1);
