// 459 骨牌连锁 · Domino Cascade · 无头 harness
// 用法: node tests/domino.test.cjs
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'games', '459-domino-cascade', 'index.html');
const html = fs.readFileSync(FILE, 'utf8');

let pass = 0, fail = 0;
function T(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? '  ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? '  ' + extra : '')); }
}

// ---------- 提取主 <script> ----------
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const mainCode = scripts.find(s => s.indexOf('window.__domino') !== -1);
T('主脚本可提取', !!mainCode);
T('接了共享 BGM 引擎', html.indexOf('../_lib/bgm.js') !== -1);
T('静音联动 BGM.setMuted', html.indexOf('BGM.setMuted') !== -1);
T('BGM.play 用 hype 预设', html.indexOf("BGM.play('hype'") !== -1);
T('支持 ?auto=1 截图模式', html.indexOf('auto=1') !== -1);
T('autoshot 隐藏遮罩样式存在', html.indexOf('html.autoshot .overlay{display:none') !== -1);

// ---------- 桩 DOM / Canvas ----------
function makeCtxStub() {
  const noop = () => {};
  return new Proxy({
    canvas: {},
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    createPattern: () => ({}),
    measureText: () => ({ width: 10 }),
    setTransform: noop,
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
      id, style: {}, textContent: '', innerHTML: '', value: '0', disabled: false, className: '',
      classList: { add: () => {}, remove: () => {}, contains: () => false, toggle: () => {} },
      addEventListener: () => {}, appendChild: () => {}, setAttribute: () => {}, closest: () => null,
      get offsetWidth() { return 100; },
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
    createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => makeCtxStub(),
      classList: { add: () => {} }, setAttribute: () => {}, addEventListener: () => {},
      appendChild: () => {}, innerHTML: '', className: '' }),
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
try { new vm.Script(mainCode, { filename: '459-main.js' }); T('语法检查通过', true); }
catch (e) { loadErr = e; T('语法检查通过', false, e.message); }
if (loadErr) { console.log('FAILED', fail, 'PASSED', pass); process.exit(1); }
try { vm.createContext(sandbox); vm.runInContext(mainCode, sandbox, { filename: '459-main.js' }); T('桩环境加载零异常', true); }
catch (e) { T('桩环境加载零异常', false, e.message); console.log('FAILED'); process.exit(1); }

const api = sandbox.window.__domino;
const C = api.CONST;
const DT = C.DT;
function run(n) { for (let i = 0; i < n; i++) api.stepPhysics(DT); }
function put(x, y, dir) { api.st.tiles.push({ gx: x, gy: y, dir: dir || 0, ang: 0, t: 0, state: 'idle', aBy: 0, usrDir: dir || 0 }); }

T('测试钩子就绪', !!api);
T('常量导出齐全', !!(C.W && C.H && C.REACH && C.CELL && C.FALL_TIME && C.CONTACT && C.GOAL_R));
T('8 个场景齐全', api.LEVELS.length === 8);
T('每关都有目标与预算', api.LEVELS.every(l => l.goals.length >= 1 && l.budget >= 3));
T('REACH > CELL（相邻骨牌够得着）', C.REACH > C.CELL, C.REACH + '>' + C.CELL);
T('REACH < 2*CELL（隔一格必断）', C.REACH < 2 * C.CELL, C.REACH + '<' + 2 * C.CELL);

// ---------- noop 恒 0（核心防毒） ----------
console.log('\n— noop 恒 0 —');
api.loadLevel(1);
run(600);
let s = api.stats();
T('不操作：0 连锁', s.chain === 0, 'chain=' + s.chain);
T('不操作：0 分', s.score === 0, 'score=' + s.score);
T('不操作：目标 0 点亮', s.goalLit === 0);
T('不操作：phase 仍 test', s.phase === 'test');
api.startChain();  // 空台面推倒
run(200);
s = api.stats();
T('空台面推倒：不进 cascade', s.phase === 'test', 'phase=' + s.phase);
T('空台面推倒：0 分', s.score === 0);

// ---------- 连锁传播（位移链） ----------
console.log('\n— 连锁传播 —');
api.loadLevel(1);
put(1, 2, 0); put(2, 2, 0); put(3, 2, 0);
api.startChain(); run(600);
s = api.stats();
T('直线链全部倒下', s.down === 4, 'down=' + s.down);
T('连锁计数 = 3 块玩家骨牌', s.chain === 3, 'chain=' + s.chain);
T('终点目标点亮', s.goalLit === 1 && s.goalMax === 1);
T('过关结算', s.phase === 'result' && s.star === 3, 'star=' + s.star);
T('得分 > 0（有操作才有分）', s.score > 0, 'score=' + s.score);

// ---------- 间距断链 ----------
console.log('\n— 间距断链（题材真实性） —');
api.loadLevel(1);
put(1, 2, 0); put(3, 2, 0);  // 隔一格：间距 200 > REACH 118
api.startChain(); run(600);
s = api.stats();
T('隔一格：后一块不被触发', s.down === 2, 'down=' + s.down);
T('隔一格：链断目标不亮', s.goalLit === 0, 'lit=' + s.goalLit);
T('隔一格：低分（仅起点不白送）', s.score < 120, 'score=' + s.score);

// ---------- 转向拐弯（usrDir） ----------
console.log('\n— 转向拐弯 —');
api.loadLevel(3);  // 起点(0,1)朝右，目标(2,4)
// 直线到(2,1)，再转向朝下铺到目标
put(1, 1, 0);
put(2, 1, 1);  // usrDir=1 朝下，拐弯
put(2, 2, 1); put(2, 3, 1); put(2, 4, 1);
api.startChain(); run(600);
s = api.stats();
T('拐弯链全部倒下', s.down === 6, 'down=' + s.down);
T('拐弯后目标点亮', s.goalLit === 1, 'lit=' + s.goalLit);

// ---------- usrDir 锁定不被撞击方向覆盖 ----------
console.log('\n— usrDir 锁定 —');
api.loadLevel(3);
api.placeTile(1, 1);
api.rotateTile(1, 1);  // dir 0->1
let afterRotate = api.st.tiles[0];
T('rotateTile 写入 usrDir', afterRotate.usrDir === 1, 'usrDir=' + afterRotate.usrDir);

// ---------- tipOf 方向正确性 ----------
console.log('\n— 顶端方向 —');
api.loadLevel(1);
let t0 = { gx: 0, gy: 2, dir: 0, t: C.FALL_TIME };
let tip = api.tipOf(t0);
T('dir=0 顶端向右延伸', tip.x > api.cellX(0) && Math.abs(tip.y - api.cellY(2)) < 1);
t0.dir = 1; tip = api.tipOf(t0);
T('dir=1 顶端向下延伸', tip.y > api.cellY(2) && Math.abs(tip.x - api.cellX(0)) < 1);
t0.dir = 2; tip = api.tipOf(t0);
T('dir=2 顶端向左延伸', tip.x < api.cellX(0));
t0.dir = 3; tip = api.tipOf(t0);
T('dir=3 顶端向上延伸', tip.y < api.cellY(2));

// ---------- 全关卡可解性（真实 solver 复验） ----------
console.log('\n— 全 8 关可解性（ghost solver 复验） —');
for (let lv = 1; lv <= 8; lv++) {
  api.loadLevel(lv);
  const sol = api.ghostSolution();
  T('L' + lv + ' 有解', sol.length > 0 && sol.length <= api.stats().budget, '牌=' + sol.length + '/' + api.stats().budget);
  sol.forEach(t => put(t[0], t[1], t[2]));
  api.startChain(); run(2400);
  s = api.stats();
  T('L' + lv + ' 全目标点亮', s.goalLit === s.goalMax, s.goalLit + '/' + s.goalMax + ' 连锁' + s.chain);
  T('L' + lv + ' 判定过关', s.star >= 1, 'star=' + s.star);
}

// ---------- 皮肤解锁与图鉴进度 ----------
console.log('\n— 图鉴进度 —');
T('皮肤 5 款', api.SKINS.length === 5);
T('首款皮肤 0 块解锁', api.SKINS[0].need === 0);
T('皮肤解锁阈值递增', api.SKINS.every((sk, i) => i === 0 || sk.need > api.SKINS[i - 1].need));
T('累计推倒数已记录', api.save.lifeTiles > 0, 'life=' + api.save.lifeTiles);

// ---------- 计分：起点不白送 ----------
console.log('\n— 计分防毒 —');
api.save.stars = {};  // 清掉前面复验写入的历史星级，避免读到旧星
api.loadLevel(2);
put(1, 2, 0);  // 只摆一块，撞到中间目标前的一个
api.startChain(); run(600);
s = api.stats();
T('部分点亮不得满分', s.score < 400, 'score=' + s.score);
T('未全亮不给星', s.star === 0, 'star=' + s.star);

console.log('\n========== ' + pass + ' 通过 ' + fail + ' 失败 ==========');
process.exit(fail ? 1 : 0);
