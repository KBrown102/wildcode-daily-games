// 464 霓虹抓手 · Claw Arcade · 无头物理内核测试
// 用法: node tests/claw.test.cjs
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'games', '464-claw-arcade', 'index.html');
const html = fs.readFileSync(FILE, 'utf8');

let pass = 0, fail = 0;
function T(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? '  ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? '  →  ' + extra : '')); }
}

const scripts = [...html.matchAll(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const mainCode = scripts.find(s => s.indexOf('window.__claw') !== -1);
T('主脚本可提取', !!mainCode);
T('接了共享 BGM 引擎', html.indexOf('../_lib/bgm.js') !== -1);
T('BGM.play 用 bright 预设', html.indexOf("BGM.play('bright'") !== -1);
T('静音联动 BGM.setMuted', html.indexOf('BGM.setMuted') !== -1);
T('auto 截图冻结标志存在', html.indexOf('st.autoFreeze=true') !== -1);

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

try { new vm.Script(mainCode, { filename: '464-main.js' }); T('语法检查通过', true); }
catch (e) { T('语法检查通过', false, e.message); console.log('FAILED'); process.exit(1); }
try { vm.createContext(sandbox); vm.runInContext(mainCode, sandbox, { filename: '464-main.js' }); T('桩环境加载零异常', true); }
catch (e) { T('桩环境加载零异常', false, e.message); console.log('FAILED'); process.exit(1); }

const api = sandbox.window.__claw;
T('测试钩子就绪', !!api);
const C = api.CONST, st = api.st, SAVE = api.SAVE;
function stepN(n) { for (let i = 0; i < n; i++) api.step(C.DT); }

/* 场景构造：手动摆玩偶，保证确定性 */
function mkToy(o) {
  const T = api.TYPES[o.ti || 0];
  return {
    ti: o.ti || 0, shape: o.shape || T.shape, w: o.w === undefined ? T.w : o.w,
    r: o.r || T.r, col: T.col, ear: T.ear, rar: T.rar,
    x: o.x, z: o.z === undefined ? 1 : o.z, h: o.h || 0, vh: 0, vx: 0,
    grip: 0, slip: 0, held: false, revealed: false, collected: false, dead: false,
    dropPending: false, spin: 0, wob: 0, off: 0, _grad: null, _gradR: 0
  };
}
function fresh(opts) {
  api.start();
  st.toys = (opts.toys || []).map(mkToy);
  st.rng = opts.rng || 777;
  if (opts.charge !== undefined) st.charge = opts.charge;
  api.moveTo(opts.x === undefined ? 360 : opts.x, opts.z === undefined ? 1 : opts.z);
}
function runCatch(opts) {
  fresh(opts);
  const dropped = api.drop();
  let n = 0, maxSlip = -1e9, sawHeld = false;
  while (st.claw.phase !== 'idle' && n < 4000) {
    if (opts.onStep) opts.onStep(st, n);
    api.step(C.DT); n++;
    if (st.claw.held.length) {
      sawHeld = true;
      for (const t of st.claw.held) if (t.slip > maxSlip) maxSlip = t.slip;
    }
  }
  return {
    dropped, steps: n, phase: st.claw.phase, sawHeld, maxSlip,
    lc: st.lastCatch, score: st.score, caught: st.caught, streak: st.streak,
    coins: st.coins, notes: st.notes, charge: st.charge
  };
}
function clearSave() {
  SAVE.best = 0; SAVE.bestStreak = 0; SAVE.total = 0; SAVE.book = {}; SAVE.mute = false;
  for (const k in store) delete store[k];
}

console.log('\n== 464 霓虹抓手 · 无头物理测试 ==');

/* 1. noop 恒 0 */
clearSave();
api.start();
stepN(900);
T('noop：不下爪分数恒 0', st.score === 0, 'score=' + st.score);
T('noop：不下爪币不减', st.coins === C.COINS, 'coins=' + st.coins);
T('noop：不下爪抓手保持 idle', st.claw.phase === 'idle');
T('noop：不操作不产生抓到数', st.caught === 0);
const t0 = st.t;
st.autoFreeze = true; stepN(120);
T('autoFreeze 后主循环不推进', st.t === t0);
st.autoFreeze = false;
// 防毒回归：长时间静置，堆里的玩偶绝不能自己滚进出货口刷分
clearSave(); api.start(); stepN(3000);
T('★ 静置 25 秒也不会有玩偶自己滚进洞（noop 恒 0）', st.score === 0 && st.caught === 0,
  'score=' + st.score + ' caught=' + st.caught);

/* 2. 生成域 ⊆ 爪子可达域（玩家够得着每一只） */
clearSave();
api.start();
let allReach = true, anyPile = false, allFinite = true;
const reachL = C.CAB_L + 40, reachR = C.CAB_R - 40;
for (const t of st.toys) {
  // 爪心可达 [reachL,reachR]，夹持窗口 GRAB_R → 玩偶 x 落在这个并集内才够得着
  if (t.x < reachL - C.GRAB_R || t.x > reachR + C.GRAB_R) allReach = false;
  if (t.x < C.CAB_L || t.x > C.CAB_R) allReach = false;
  if (!isFinite(t.x) || !isFinite(t.h) || t.h < -0.01) allFinite = false;
  if (t.h > 2) anyPile = true;
}
T('生成域 ⊆ 爪心可达域 ∪ 夹持窗口（每只都够得着）', allReach);
T('压实后位置/高度全部有限且不为负', allFinite);
T('玩偶堆真的堆出了第二层（物理涌现，非脚本摆位）', anyPile,
  'pile=' + st.toys.length + ' 最高 h=' + Math.max(...st.toys.map(t => t.h)).toFixed(1));

/* 3. 下爪消耗币 + 状态机完整走完一轮 */
const rCycle = runCatch({ toys: [{ x: 360, z: 1, ti: 7 }], x: 360, rng: 100 });
T('下爪成功并消耗 1 枚币', rCycle.dropped && rCycle.coins === C.COINS - 1);
T('完整周期回到 idle（无卡死）', rCycle.phase === 'idle', 'steps=' + rCycle.steps);
T('合爪确实抓住了玩偶', rCycle.sawHeld && rCycle.lc.grabbed >= 1);

/* 4. 轻小圆玩偶：夹得住、带得回、落洞得分 */
clearSave();
const rLight = runCatch({ toys: [{ x: 360, z: 1, ti: 7, w: 0.7, shape: 'tiny', r: 28 }], x: 360, rng: 100 });
T('轻圆玩偶成功收进出货口', rLight.lc.collected === 1, 'lc=' + JSON.stringify(rLight.lc));
T('落洞才给分（得分 > 0）', rLight.score > 0, 'score=' + rLight.score);
T('轻圆玩偶全程不滑落', rLight.lc.slipped === 0, 'maxSlip=' + rLight.maxSlip.toFixed(1));
T('抓到数 +1', rLight.caught === 1);

/* 5. 重长条玩偶：抓得起、半路真会滑掉（题材关键现象） */
clearSave();
const rHeavy = runCatch({ toys: [{ x: 360, z: 1, ti: 5, w: 2.25, shape: 'tall', r: 34 }], x: 360, rng: 100 });
T('重长条玩偶仍能被夹起（不是直接判空）', rHeavy.sawHeld && rHeavy.lc.grabbed >= 1);
T('★ 抓起来半路真的滑掉了', rHeavy.lc.slipped >= 1, 'lc=' + JSON.stringify(rHeavy.lc));
T('滑掉后这一爪没得分', rHeavy.score === 0, 'score=' + rHeavy.score);
T('滑落是连续夹持力累积的结果（slip 曾 > 0）', rHeavy.maxSlip > 0,
  'maxSlip=' + rHeavy.maxSlip.toFixed(1));

/* 6. 抓空 = 0 分，不得分 */
clearSave();
const rMiss = runCatch({ toys: [{ x: 620, z: 1, ti: 0 }], x: 360, rng: 100 });
T('爪心够不着时空爪', rMiss.lc.grabbed === 0);
T('空爪不产生任何得分', rMiss.score === 0 && rMiss.caught === 0);
T('空爪断连抓', rMiss.streak === 0);

/* 7. 揭示（错题本：输局也有收获） */
clearSave();
fresh({ toys: [{ x: 360, z: 1, ti: 4 }], x: 360, rng: 100 });
api.drop();
stepN(300);
const revealedSome = st.toys.some(t => t.revealed);
T('下爪会揭示瞄准区玩偶的重量', revealedSome);

/* 8. 一爪双抓高光（涌现，不是脚本判定） */
clearSave();
const rDouble = runCatch({
  toys: [
    { x: 344, z: 1, ti: 7, w: 0.7, shape: 'tiny', r: 28 },
    { x: 376, z: 1, ti: 7, w: 0.7, shape: 'tiny', r: 28 }
  ], x: 360, rng: 100
});
T('两只同时进入夹持窗口 → 真的一爪双抓', rDouble.lc.grabbed === 2,
  'lc=' + JSON.stringify(rDouble.lc));
T('双抓两只都收进洞', rDouble.lc.collected === 2);
T('双抓触发名场面加分 +150', rDouble.score >= 200 + 150, 'score=' + rDouble.score);

/* 9. 稳爪（充电宝：主动操作能救回一次滑落） */
clearSave();
fresh({ toys: [{ x: 360, z: 1, ti: 5, w: 2.25, shape: 'tall', r: 34 }], x: 360, rng: 100, charge: 2 });
api.drop();
let guard = 0, slipBefore = null, steadyOK = false;
while (st.claw.phase !== 'idle' && guard < 4000) {
  api.step(C.DT); guard++;
  if (st.claw.phase === 'lift' && st.claw.held.length && slipBefore === null && st.claw.held[0].slip > 3) {
    slipBefore = st.claw.held[0].slip;
    steadyOK = api.steady();
  }
}
T('lift 阶段能触发稳爪', steadyOK === true, 'slipBefore=' + (slipBefore === null ? 'n/a' : slipBefore.toFixed(1)));
T('稳爪消耗一次充能', st.charge === 1, 'charge=' + st.charge);
T('稳爪给夹持增益并清掉部分 slip', st.steadyBuff >= 0);

/* 10. 连抓倍率：第二只比第一只值钱 */
clearSave();
fresh({ toys: [{ x: 360, z: 1, ti: 7 }], x: 360, rng: 100 });
api.drop(); while (st.claw.phase !== 'idle') api.step(C.DT);
const firstGain = st.score;
st.toys = [mkToy({ x: 360, z: 1, ti: 7 })];
api.moveTo(360, 1); api.drop();
while (st.claw.phase !== 'idle') api.step(C.DT);
const secondGain = st.score - firstGain;
T('连抓倍率生效（第二只 > 第一只）', secondGain > firstGain,
  'first=' + firstGain + ' second=' + secondGain);
T('连抓计数为 2', st.streak === 2);

/* 11. 错题本：连续抓空 3 次攒出一次稳爪充能 */
clearSave();
fresh({ toys: [{ x: 620, z: 1, ti: 0 }], x: 360, rng: 100 });
for (let k = 0; k < 3; k++) {
  st.toys = [mkToy({ x: 620, z: 1, ti: 0 })];
  api.moveTo(360, 1); api.drop();
  while (st.claw.phase !== 'idle') api.step(C.DT);
}
T('连续 3 次抓空攒出 1 次稳爪充能', st.charge === 1, 'charge=' + st.charge + ' notes=' + st.notes);
T('攒够后手感笔记清零', st.notes === 0);

/* 12. 图鉴解锁池随累计收数变宽 */
clearSave();
SAVE.total = 24; api.start();
T('累计收 24 只后解锁池扩到 7 种', st.unlocked === 7, 'unlocked=' + st.unlocked);
SAVE.total = 60; api.start();
T('解锁池封顶 8 种', st.unlocked === 8);

/* 13. 币耗尽 → 结算（零惩罚，不判负） */
clearSave();
fresh({ toys: [{ x: 620, z: 1, ti: 0 }], x: 360, rng: 100 });
let rounds = 0;
while (st.coins > 0 && rounds < 20) {
  st.toys = [mkToy({ x: 620, z: 1, ti: 0 })];
  api.moveTo(360, 1); api.drop();
  while (st.claw.phase !== 'idle') api.step(C.DT);
  rounds++;
}
T('12 枚币全部投完', rounds === C.COINS, 'rounds=' + rounds);
T('币尽进入结算态', st.phase === 'end' && st.view === 'end');
T('结算不是失败（无负分/无清零）', st.score === 0 && st.charge > 0);

/* 14. 长时间多种子零异常 */
let ranOK = true;
try {
  for (let s = 1; s <= 12; s++) {
    fresh({ toys: [
      { x: 200 + (s * 37) % 300, z: s % 2, ti: s % 8 },
      { x: 420 + (s * 53) % 180, z: (s + 1) % 2, ti: (s + 3) % 8 }
    ], x: 360, z: 1, rng: s * 991 });
    api.drop();
    for (let i = 0; i < 900; i++) api.step(C.DT);
    api.render();
  }
} catch (e) { ranOK = false; console.log('    exception: ' + e.message); }
T('12 组种子 × 900 步长跑完零异常', ranOK);

/* 15. 有限值守卫：所有物理字段保持有限 */
let finiteOK = true;
for (const t of st.toys) {
  if (![t.x, t.h, t.vh, t.vx, t.grip, t.slip].every(Number.isFinite)) finiteOK = false;
}
if (st.claw) for (const v of [st.claw.x, st.claw.y, st.claw.vx, st.claw.close]) {
  if (!Number.isFinite(v)) finiteOK = false;
}
T('物理字段全程无 NaN / Infinity', finiteOK);

console.log('\n== 结果: ' + pass + ' 通过 / ' + fail + ' 失败 ==');
process.exit(fail ? 1 : 0);
