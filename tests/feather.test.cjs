// 461 羽毽 · Feather Keep · 无头物理内核测试
// 用法: node tests/feather.test.cjs
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'games', '461-feather-keep', 'index.html');
const html = fs.readFileSync(FILE, 'utf8');

let pass = 0, fail = 0;
function T(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? '  ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? '  →  ' + extra : '')); }
}

const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const mainCode = scripts.find(s => s.indexOf('window.__feather') !== -1);
T('主脚本可提取', !!mainCode);
T('接了共享 BGM 引擎', html.indexOf('../_lib/bgm.js') !== -1);
T('BGM.play 用 bright 预设', html.indexOf("BGM.play('bright'") !== -1);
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

try { new vm.Script(mainCode, { filename: '461-main.js' }); T('语法检查通过', true); }
catch (e) { T('语法检查通过', false, e.message); console.log('FAILED'); process.exit(1); }
try { vm.createContext(sandbox); vm.runInContext(mainCode, sandbox, { filename: '461-main.js' }); T('桩环境加载零异常', true); }
catch (e) { T('桩环境加载零异常', false, e.message); console.log('FAILED'); process.exit(1); }

const api = sandbox.window.__feather;
T('测试钩子就绪', !!api);
const C = api.CONST, st = api.st;
function stepN(n) { for (let i = 0; i < n; i++) api.step(C.DT); }
function place(x, y, vx, vy) {
  st.shuttle.x = x; st.shuttle.y = y; st.shuttle.vx = vx; st.shuttle.vy = vy;
  st.shuttle.alive = true;
}

console.log('\n== 461 羽毽 · 无头物理测试 ==');

/* 1. noop 恒 0 */
api.start();
stepN(Math.round(20 / C.DT));
T('noop 得分恒 0', st.score === 0, 'score=' + st.score);
T('noop 不产生命中', st.hits === 0, 'hits=' + st.hits);
T('落地三次自然收工', st.phase === 'result' && st.lives === 0, 'phase=' + st.phase + ' lives=' + st.lives);

/* 2. 主动起脚：真实碰撞、向上初速、计分连击 */
api.start();
st.foot.x = 360; st.foot.targetX = 360; st.foot.vx = 0;
place(360, C.FOOT_Y - 60, 0, 280);
T('起脚 API 成功', api.kick() === true);
stepN(Math.round(0.10 / C.DT));
T('命中后毽子向上飞', st.shuttle && st.shuttle.vy < -500, 'vy=' + (st.shuttle ? st.shuttle.vy.toFixed(0) : 'none'));
T('命中计数为 1', st.hits === 1, 'hits=' + st.hits);
T('连续脚数增加', st.streak === 1 && st.combo === 1);
T('命中得分大于 0', st.score > 0, 'score=' + st.score);

/* 3. 甜区判定：正中且下落到脚边给精准奖励 */
api.start();
st.foot.x = 360; st.foot.targetX = 360; st.foot.vx = 0;
place(360, C.FOOT_Y - 70, 0, 320);
api.kick(); stepN(Math.round(0.10 / C.DT));
T('正中甜区判精准', st.perfect === 1 && st.lastContact && st.lastContact.perfect === true);

/* 4. 踢空断连击，但不扣命 */
api.start();
st.combo = 5; st.streak = 5;
place(360, 300, 0, 0);
api.kick(); stepN(Math.round(0.22 / C.DT));
T('踢空不计命中', st.hits === 0);
T('踢空断连击', st.combo === 0 && st.streak === 0);
T('踢空不扣命', st.lives === C.MAX_LIVES);

/* 5. 脚的位置决定横向出球方向 */
api.start();
st.foot.x = 360; st.foot.targetX = 360; st.foot.vx = 0;
place(400, C.FOOT_Y - 60, 0, 280); api.kick(); stepN(Math.round(0.10 / C.DT));
const vxRight = st.shuttle ? st.shuttle.vx : 0;
api.start();
st.foot.x = 360; st.foot.targetX = 360; st.foot.vx = 0;
place(320, C.FOOT_Y - 60, 0, 280); api.kick(); stepN(Math.round(0.10 / C.DT));
const vxLeft = st.shuttle ? st.shuttle.vx : 0;
T('踩右侧把毽子踢向右', vxRight > 30, 'vx=' + vxRight.toFixed(1));
T('踩左侧把毽子踢向左', vxLeft < -30, 'vx=' + vxLeft.toFixed(1));

/* 6. 羽毛空气阻力：高速下落被减速到终端速度附近 */
api.start();
place(360, 100, 0, 900); st.wind = 0; st.windTarget = 0;
stepN(Math.round(1.0 / C.DT));
T('空气阻力使下落减速', st.shuttle && st.shuttle.vy < 900 && st.shuttle.vy > 300,
  'vy=' + (st.shuttle ? st.shuttle.vy.toFixed(1) : 'none'));
T('下落速度有限且小于重力自由落体', isFinite(st.shuttle.vy) && st.shuttle.vy < 980 + 900);

/* 7. 风铃圈线段穿越判定（不能只判前后点） */
T('线段穿过圆心命中', api.segmentCircle(300, 600, 420, 600, 360, 600, 50) === true);
T('线段绕开圆圈不命中', api.segmentCircle(300, 600, 420, 600, 360, 680, 50) === false);
api.start();
st.ring = { x: 360, y: C.RING_Y, r: C.RING_R, active: true, flash: 0, cooldown: 0 };
place(360, C.RING_Y + 120, 0, -760);
stepN(Math.round(0.35 / C.DT));
T('真实上穿风铃圈计分', st.ringsGot === 1 && st.score >= C.RING_BONUS, 'rings=' + st.ringsGot + ' score=' + st.score);

/* 8. 落地扣命与最终结算写档 */
api.start();
place(360, C.GROUND_Y + 30, 0, 600);
api.step(C.DT);
T('落地扣一次机会', st.lives === C.MAX_LIVES - 1 && st.lastReason === 'miss', 'lives=' + st.lives);
T('落地后等待重新捡起', st.respawnT > 0 && st.shuttle === null);
stepN(Math.round(0.6 / C.DT));
T('重生后毽子回到场上', !!st.shuttle);
st.lives = 1; place(360, C.GROUND_Y + 30, 0, 600); api.step(C.DT);
T('最后一次落地结算', st.phase === 'result' && st.lives === 0);
T('最佳连续写入存档', JSON.parse(store['feather_keep_v1']).bestStreak >= st.bestInRun);

/* 9. 长跑无 NaN、渲染无异常 */
api.start();
let finite = true;
for (let i = 0; i < 2400; i++) {
  api.step(C.DT);
  if (i % 90 === 0 && st.phase === 'play') api.kick();
  const s = st.shuttle, f = st.foot;
  if (!isFinite(f.x) || !isFinite(st.wind) || !isFinite(st.score)) finite = false;
  if (s && (!isFinite(s.x) || !isFinite(s.y) || !isFinite(s.vx) || !isFinite(s.vy))) finite = false;
}
T('长跑全程有限值（无 NaN）', finite);
let renderOK = true;
try { api.render(); api.render(); } catch (e) { renderOK = false; }
T('渲染路径零异常', renderOK);

/* 10. 图鉴阈值单调递增 */
const needs = api.FEATHERS.map(f => f.need);
T('图鉴解锁阈值递增', needs.every((v, i) => i === 0 || v > needs[i - 1]), needs.join(','));

/* 11. 风铃圈生成域必须落在弹道可达域内（扫 >=720 组参数） */
// 复现核心物理：起脚 vy=-power，重力 + 平方空气阻力；圈判定半径 r*0.78
function reach(power, startY, cy) {
  let y = startY, vy = -power, prev = y;
  for (let i = 0; i < 800; i++) {
    prev = y;
    vy += (C.GRAVITY - C.AIR_DRAG * vy * Math.abs(vy)) * C.DT;
    y += vy * C.DT;
    if ((prev - cy) * (y - cy) <= 0 || Math.abs(y - cy) <= C.RING_R * 0.78) return true;
    if (vy > 0 && y > startY + 30) break;
  }
  return false;
}
const bandLo = C.RING_Y - 45, bandHi = C.RING_Y + 45;
let sweep = 0, sweepOK = 0, minRate = 1, maxRate = 0, zeroBands = 0;
for (let cy = bandLo; cy <= bandHi; cy += 5) {
  let ok = 0, n = 0;
  for (let p = 760; p <= 1030; p += 15) {
    for (let sy = 904; sy <= 1008; sy += 13) {
      sweep++; n++;
      if (reach(p, sy, cy)) { ok++; sweepOK++; }
    }
  }
  const rate = ok / n;
  if (rate <= 0) zeroBands++;
  minRate = Math.min(minRate, rate); maxRate = Math.max(maxRate, rate);
}
T('可达域扫描量 >=720', sweep >= 720, 'sweep=' + sweep);
T('风铃圈整条生成带都在弹道可达域内', zeroBands === 0,
  'y=' + bandLo + '..' + bandHi + ' 最低可达率=' + (minRate * 100).toFixed(1) + '%');
T('风铃圈仍有挑战（非白送）', minRate < 0.95 && sweepOK / sweep < 0.98,
  '最低=' + (minRate * 100).toFixed(1) + '% 最高=' + (maxRate * 100).toFixed(1) + '%');

console.log('\n结果: ' + pass + ' 通过 / ' + fail + ' 失败');
process.exit(fail > 0 ? 1 : 0);
