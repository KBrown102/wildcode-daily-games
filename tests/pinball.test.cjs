// 466 弹球台 · Neon Pinball · 无头物理内核测试
// 用法: node tests/pinball.test.cjs
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'games', '466-neon-pinball', 'index.html');
const html = fs.readFileSync(FILE, 'utf8');

let pass = 0, fail = 0;
function T(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? '  ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? '  →  ' + extra : '')); }
}

const scripts = [...html.matchAll(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const mainCode = scripts.find(s => s.indexOf('window.__pin') !== -1);
T('主脚本可提取', !!mainCode);
T('接了共享 BGM 引擎', html.indexOf('../_lib/bgm.js') !== -1);
T('BGM.play 用 hype 预设', html.indexOf("BGM.play('hype'") !== -1);
T('静音联动 BGM.setMuted', html.indexOf('BGM.setMuted') !== -1);
T('auto 截图冻结标志存在', html.indexOf('st.autoFreeze=true') !== -1);
T('固定步长 1/240', html.indexOf('DT:1/240') !== -1);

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
    documentElement: { classList: { add: () => {}, remove: () => {} }, style: { setProperty: () => {} } },
    addEventListener: () => {},
  },
  window: null, addEventListener: () => {}, requestAnimationFrame: () => 0,
  devicePixelRatio: 1, innerWidth: 720, innerHeight: 1160,
};
sandbox.window = sandbox;
sandbox.AudioContext = undefined; sandbox.webkitAudioContext = undefined;

try { new vm.Script(mainCode, { filename: '466-main.js' }); T('语法检查通过', true); }
catch (e) { T('语法检查通过', false, e.message); console.log('FAILED'); process.exit(1); }
try { vm.createContext(sandbox); vm.runInContext(mainCode, sandbox, { filename: '466-main.js' }); T('桩环境加载零异常', true); }
catch (e) { T('桩环境加载零异常', false, e.message); console.log('FAILED'); process.exit(1); }

const api = sandbox.window.__pin;
T('测试钩子就绪', !!api);
const C = api.CONST, st = api.st, SAVE = api.SAVE;
function stepN(n) { for (let i = 0; i < n; i++) api.step(C.DT); }
function stepUntil(cond, max) { let n = 0; while (!cond() && n < max) { api.step(C.DT); n++; } return n; }
function placeBall(x, y, vx, vy) {
  st.balls = [{ x, y, vx, vy, r: C.BALL_R, live: true, trail: [] }];
  st.waiting = false;
}
function clearSave() { SAVE.best = {}; SAVE.mute = false; SAVE.bestMult = 0; SAVE.bestCombo = 0; SAVE.unlocked = 1; for (const k in store) delete store[k]; }

/* ---- 初始状态 ---- */
api.start();
T('开局进入 play/game', st.phase === 'play' && st.view === 'game');
T('开局待发射 waiting', st.waiting === true && st.balls.length === 1);
T('开局三颗球', st.ballsLeft === 3);
T('开局倍率 ×1', st.mult === 1 && st.score === 0);

/* ---- noop 恒 0 ---- */
api.start();
stepN(25 * 240);
T('静置 25 秒恒 0（noop）', st.score === 0);
T('静置后仍在待发射', st.waiting === true && st.balls[0].live === false);

/* ---- 发射：上行并进入主台面 ---- */
api.start(); api.beginCharge(); st.plunger = 1; api.launch();
const b0 = st.balls[0];
T('发射后球 live 且上行', b0.live === true && b0.vy < 0);
let minY = 9999, minX = 9999;
for (let i = 0; i < 220; i++) { api.step(C.DT); if (b0.y < minY) minY = b0.y; if (b0.x < minX) minX = b0.x; }
T('发射球上到顶部（minY<330）', minY < 330, 'minY=' + minY.toFixed(0));
T('发射球经弯道进入主台面（minX<566）', minX < 566, 'minX=' + minX.toFixed(0));

/* ---- 缓冲柱加分 ---- */
api.start(); placeBall(210, 380, 0, 280);
const sc0 = st.score;
stepUntil(() => st.score > sc0, 140);
T('撞缓冲柱加分', st.score > sc0, 'score=' + st.score);

/* ---- lane 下落点亮 ---- */
api.start(); placeBall(150, 188, 0, 320);
stepUntil(() => st.lanes[0].lit, 220);
T('下落经过点亮 lane', st.lanes[0].lit === true);

/* ---- 挡板击打：把球打回去 ---- */
api.start(); api.beginCharge(); st.plunger = 1; api.launch();
const b1 = st.balls[0];
b1.x = 275; b1.y = 930; b1.vx = 0; b1.vy = 160; b1.live = true; st.waiting = false;
stepN(24);
const beforeVy = b1.vy;
api.flip('L', true);
stepN(12);
api.flip('L', false);
T('球落到挡板（落前向下）', beforeVy > 0, 'vy=' + beforeVy.toFixed(0));
T('挥挡板把球向上打回（vy<0）', b1.vy < 0, 'vy=' + b1.vy.toFixed(0));

/* ---- 掉球：ballsLeft 减 / 倍率归零 / lane 重置 / 自动重发 ---- */
api.start();
st.mult = 5; st.lanes[0].lit = true; st.lanes[1].lit = true;
const bl0 = st.ballsLeft;
placeBall(360, 1058, 0, 320);
stepUntil(() => st.ballsLeft < bl0, 700);
T('不操作最终掉球（ballsLeft-1）', st.ballsLeft === bl0 - 1, 'ballsLeft=' + st.ballsLeft);
T('掉球后倍率归零', st.mult === 1);
T('掉球后 lane 重置', st.lanes.every(l => !l.lit));
T('掉球后自动重发（waiting）', st.waiting === true);

/* ---- 三球用完进入结算 ---- */
api.start();
let guard = 0;
while (st.phase === 'play' && guard < 6) {
  placeBall(360, 1058, 0, 320);
  stepUntil(() => st.ballsLeft <= 0 || st.waiting, 900);
  guard++;
  if (st.phase !== 'play') break;
}
T('三球用完进入结算（phase=over/view=end）', st.phase === 'over' && st.view === 'end');

/* ---- 多球 ---- */
api.start(); placeBall(360, 620, 0, 120);
const liveBefore = st.balls.filter(b => b.live).length;
api.triggerMultiball();
const liveAfter = st.balls.filter(b => b.live).length;
T('多球触发（+2 球）', liveAfter >= liveBefore + 2, liveBefore + '→' + liveAfter);

/* ---- 倍率随命中增长 ---- */
api.start();
for (let i = 0; i < 20; i++) api.addScore(100, 300, 500);
T('倍率随连击增长（mult>=2）', st.mult >= 2, 'mult=' + st.mult);

/* ---- 最高分写入存档 ---- */
clearSave(); api.start();
st.score = 7777;
api.finish();
T('最高分写入存档', api.bestOf('orion') >= 7777, 'best=' + api.bestOf('orion'));

/* ---- 换台不越解锁 ---- */
clearSave(); SAVE.unlocked = 1; api.loadMachine(0); st.phase = 'idle';
api.switchMachine();
T('换台不越解锁（仍第 1 台）', st.machineIdx === 0);

/* ---- 三台机台几何各自成立 ---- */
for (let mi = 0; mi < api.MACHINES.length; mi++) {
  api.loadMachine(mi);
  T('机台 ' + api.MACHINES[mi].id + ' 缓冲柱/通道齐全',
    st.machine.bumpers.length >= 2 && st.lanes.length >= 4 && st.walls.length > 20);
}

/* ---- render 零异常 ---- */
api.start();
try { api.render(); T('render 零异常', true); } catch (e) { T('render 零异常', false, e.message); }

/* ---- tags / 3D 留 2D 断言（无 three 依赖） ---- */
T('未引入 three（2D 弹球台）', html.indexOf('three.global.js') === -1);

console.log('\n' + (fail === 0 ? 'PASS' : 'FAIL') + '  ' + pass + ' 通过 ' + fail + ' 失败');
process.exit(fail === 0 ? 0 : 1);
