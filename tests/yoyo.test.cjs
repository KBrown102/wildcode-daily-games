// 468 溜溜球 · Yo-Yo · 无头 harness
// 用法: node tests/yoyo.test.cjs
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'games', '468-yoyo', 'index.html');
const html = fs.readFileSync(FILE, 'utf8');

let pass = 0, fail = 0;
function T(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? '  ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? '  ' + extra : '')); }
}

/* ---------- 提取主脚本 ---------- */
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const mainCode = scripts.find(s => s.indexOf('window.__yoyo') !== -1);
T('主脚本可提取', !!mainCode);
T('接了共享 BGM 引擎', html.indexOf('../_lib/bgm.js') !== -1);
T('静音联动 BGM.setMuted', html.indexOf('BGM.setMuted') !== -1);
T('BGM.play 用 bright 预设', html.indexOf("BGM.play('bright'") !== -1);
T('支持 auto=1 截图', html.indexOf('auto=1') !== -1);
T('autoshot 隐藏 overlay', /html\.autoshot \.overlay\{display:none!important;?\}/.test(html));

/* ---------- 桩 DOM / Canvas ---------- */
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
  }, { get(t, k) { if (k in t) return t[k]; return noop; }, set() { return true; } });
}
function makeCanvasStub() {
  return {
    width: 0, height: 0, style: {},
    getContext: () => makeCtxStub(),
    addEventListener: () => {}, setPointerCapture: () => {}, releasePointerCapture: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 720, height: 1160 }),
  };
}
function newHarness(search) {
  const elements = {};
  function el(id) {
    if (id === 'cv') return (elements.cv || (elements.cv = makeCanvasStub()));
    if (!elements[id]) {
      elements[id] = {
        id, style: {}, textContent: '', innerHTML: '', value: '0', disabled: false,
        classList: { add: () => {}, remove: () => {}, contains: () => false },
        addEventListener: () => {}, appendChild: () => {}, setAttribute: () => {}, getAttribute: () => '',
      };
    }
    return elements[id];
  }
  const store = {};
  const sandbox = {
    console, Math, JSON, Date,
    performance: { now: () => Date.now() },
    setTimeout, clearTimeout, setInterval, clearInterval,
    location: { search: search || '' },
    localStorage: {
      getItem: k => store[k] !== undefined ? store[k] : null,
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: k => { delete store[k]; },
    },
    document: {
      getElementById: el,
      createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => makeCtxStub(), classList: { add: () => {} } }),
      querySelectorAll: () => [],
      documentElement: { classList: { add: () => {} }, style: { setProperty: () => {} } },
      addEventListener: () => {},
    },
    window: null, addEventListener: () => {}, requestAnimationFrame: () => 0,
    devicePixelRatio: 1, innerWidth: 720, innerHeight: 1160,
    navigator: { userActivation: { hasBeenActive: true } },
  };
  sandbox.window = sandbox;
  sandbox.AudioContext = undefined;
  sandbox.webkitAudioContext = undefined;
  let loadErr = null;
  try { new vm.Script(mainCode, { filename: '468-main.js' }); }
  catch (e) { loadErr = e; }
  if (loadErr) return { error: loadErr };
  try { vm.createContext(sandbox); vm.runInContext(mainCode, sandbox, { filename: '468-main.js' }); }
  catch (e) { return { error: e }; }
  return { S: sandbox.window.__yoyo, sb: sandbox, els: elements };
}

const H = newHarness('');
T('语法 + 桩环境加载零异常', !H.error, H.error ? H.error.message : '');
if (H.error) { console.log('FAILED', fail, 'PASSED', pass); process.exit(1); }
const S = H.S;
const C = S.CONST;
function step(n) { for (let i = 0; i < n; i++) S.stepPhysics(C.DT); }
function toSleep() { S.throwBall(); let g = 0; while (S.st.phase === 'unwind' && g < 3000) { S.stepPhysics(C.DT); g++; } }

/* ========== 组1：noop 恒 0 ========== */
console.log('\n[组1] noop 恒 0 / 静置不涨分');
S.resetSave(); S.throwBall();
step(120 * 35); // 抛球后完全不操作，静置 35 秒
let s = S.stats();
T('静置到底不涨分(noop)', s.score === 0, 'score=' + s.score);
T('静置无接住', s.catches === 0);
T('静置无待兑现分', s.pending === 0);
S.resetSave(); S.startRound(); step(120 * 20);
T('手握球时不抛也恒 0', S.stats().score === 0);

/* ========== 组2：真物理 ========== */
console.log('\n[组2] 放绳真物理 / 转速累积');
S.resetSave(); S.startRound();
let r = S.throwBall();
T('抛球成功', r.ok && S.st.phase === 'unwind');
T('抛出有初速', S.st.omega > 0, 'omega=' + S.st.omega.toFixed(1));
step(60); // 0.5s
let om05 = S.st.omega;
step(60); // 1s
T('放绳中转速随下落增长', S.st.omega > om05, 'om0.5=' + om05.toFixed(0) + ' om1=' + S.st.omega.toFixed(0));
let g = 0; while (S.st.phase === 'unwind' && g < 3000) { S.stepPhysics(C.DT); g++; }
T('球能到达底端进入休眠', S.st.phase === 'sleep', 'phase=' + S.st.phase);
T('底端 s=最大绳长', Math.abs(S.st.s - C.L_MAX) < 1e-6, 's=' + S.st.s);
T('底端转速足够收绳', S.st.omega > C.MIN_REEL_OMEGA, 'omega=' + S.st.omega.toFixed(0) + ' min=' + C.MIN_REEL_OMEGA.toFixed(0));
const omBottom = S.st.omega;
step(120); // 休眠 1s
T('休眠期转速衰减', S.st.omega < omBottom, 'bottom=' + omBottom.toFixed(0) + ' now=' + S.st.omega.toFixed(0));
T('休眠期球停在底端', Math.abs(S.st.s - C.L_MAX) < 1e-6);
T('休眠计时在走', S.st.sleepT > 0.9, 'sleepT=' + S.st.sleepT.toFixed(2));

/* ========== 组3：收绳窗口梯度 ========== */
console.log('\n[组3] 收绳窗口：早收得 / 晚收废');
function reelAfter(sec) {
  S.resetSave(); S.startRound(); toSleep();
  step(Math.round(sec * 120));
  if (S.st.phase !== 'sleep') return { ok: false, caught: 0 };
  const ok = S.tug().ok;
  step(120 * 5);
  return { ok, caught: S.st.catches, score: S.st.roundScore };
}
const early = reelAfter(0.5), mid = reelAfter(3.0), late = reelAfter(6.5);
T('睡0.5s能收住并得分', early.ok && early.caught === 1 && early.score > 0, 'score=' + early.score);
T('睡3s仍能收住', mid.ok && mid.caught === 1, 'score=' + mid.score);
T('睡越久接住奖励越高', mid.score > early.score, 'early=' + early.score + ' mid=' + mid.score);
T('睡6.5s转速不够、收绳失败', !late.ok && late.caught === 0, 'score=' + late.score);
T('收绳失败后分数作废(不白送)', late.score === 0, 'score=' + late.score);

/* ========== 组4：花式 vs 收绳的存钱罐张力 ========== */
console.log('\n[组4] 花式待兑现：接住才落袋');
function tricksThenReel(n) {
  S.resetSave(); S.startRound(); toSleep();
  let done = 0;
  for (let k = 0; k < n; k++) { const rr = S.trick('world'); if (rr.ok) done++; for (let j = 0; j < 40; j++) S.stepPhysics(C.DT); }
  const pend = S.st.pending, om = S.st.omega, combo = S.st.trickCombo;
  const tugOk = S.tug().ok; step(120 * 5);
  return { done, pend, om, combo, tugOk, caught: S.st.catches, score: S.st.roundScore };
}
const t2 = tricksThenReel(2), t4 = tricksThenReel(4), t6 = tricksThenReel(6), t10 = tricksThenReel(10);
T('做花式累积待兑现分', t4.pend > 0, 'pend=' + t4.pend);
T('做花式吃掉转速', t4.om < omBottom, 'om=' + t4.om.toFixed(0));
T('4个花式仍能收住并落袋', t4.tugOk && t4.caught === 1 && t4.score >= t4.pend, 'pend=' + t4.pend + ' banked=' + t4.score);
T('6个花式转速见底、收不住', !t6.tugOk && t6.caught === 0, 'om=' + t6.om.toFixed(0));
T('没接住则花式分作废(反刷分)', t6.score === 0 && t10.score === 0, 't6=' + t6.score + ' t10=' + t10.score);
T('花式越多待兑现越高', t10.pend > t4.pend, 't4=' + t4.pend + ' t10=' + t10.pend);
T('连招记录更新', S.save.bestCombo >= 10, 'bestCombo=' + S.save.bestCombo);

/* ========== 组5：卡绳 / 冷却 ========== */
console.log('\n[组5] 卡绳断连招 / 冷却防连点');
S.resetSave(); S.startRound(); toSleep();
r = S.trick('dog');
T('花式成功', r.ok && S.st.trickCombo === 1);
const again = S.trick('dog');
T('冷却中花式被拒', !again.ok && again.reason === 'cd');
S.st.omega = C.TRICK_MIN - 5; S.st.trickCd = 0;
const stall = S.trick('world');
T('低转速花式卡绳', !stall.ok && stall.reason === 'stall');
T('卡绳断连招', S.st.trickCombo === 0);

/* ========== 组6：接住奖励 + 连击倍率 ========== */
console.log('\n[组6] 接住奖励 / 连续接住倍率');
S.resetSave(); S.startRound();
function catchOne() { toSleep(); step(60); S.tug(); step(120 * 5); }
catchOne(); const c1 = S.stats();
catchOne(); const c2 = S.stats();
T('连续接住两次都得分', c1.score > 0 && c2.score > c1.score, 'c1=' + c1.score + ' c2=' + c2.score);
T('catchStreak 递增', c2.catchStreak === 2, 'streak=' + c2.catchStreak);
T('接住奖励含转速与休眠', c1.score >= 60, 'c1=' + c1.score);

/* ========== 组7：五款球图鉴 + 结算 ========== */
console.log('\n[组7] 五款球图鉴 / 收工结算');
T('球谱共5款', S.YOYOS.length === 5);
T('解锁阈值递增', S.YOYOS.every((y, i) => i === 0 || y.need > S.YOYOS[i - 1].need));
T('好球轴径(spin)更高', S.YOYOS[4].spin > S.YOYOS[0].spin, '木=' + S.YOYOS[0].spin + ' 星=' + S.YOYOS[4].spin);
T('好球轴承(fric)更低', S.YOYOS[4].fric < S.YOYOS[0].fric);
// 好球底端转速更高 = 更难烧完
S.resetSave(); S.setYo(4); S.startRound(); toSleep();
const starBottom = S.st.omega;
S.resetSave(); S.setYo(0); S.startRound(); toSleep();
T('星核球底端转速显著高于木轮', starBottom > S.st.omega + 50, 'star=' + starBottom.toFixed(0) + ' wood=' + S.st.omega.toFixed(0));
// 结算
S.resetSave(); S.startRound();
S.st.roundScore = 888; S.st.pending = 100; S.st.maxComboThisRound = 12; S.st.bestSleepThisRound = 6.2;
S.finishRound();
T('结算后 phase=over', S.st.phase === 'over');
T('结算累计 totalScore', S.save.totalScore >= 888, 'total=' + S.save.totalScore);
T('结算记录 bestScore', S.save.bestScore >= 888);
T('结算记录 bestSleep', S.save.bestSleep >= 6.2);

/* ========== 组8：物理不变量 ========== */
console.log('\n[组8] 物理不变量（有限值 / 非负）');
S.resetSave(); S.startRound(); S.throwBall();
for (let i = 0; i < 5000; i++) {
  S.st.omega = 500; S.st.vs = 900; S.st.s = -50;
  S.stepPhysics(C.DT);
  if (!isFinite(S.st.s) || !isFinite(S.st.omega) || !isFinite(S.st.vs)) break;
}
T('恶意注入后 s 仍有限', isFinite(S.st.s), 's=' + S.st.s);
T('恶意注入后 omega 仍有限', isFinite(S.st.omega));
T('恶意注入后 vs 仍有限', isFinite(S.st.vs));
T('omega 不为负', S.st.omega >= 0);

/* ========== 组9：auto 截图模式 ========== */
console.log('\n[组9] auto 截图模式');
const A = newHarness('?auto=1');
T('auto 加载零异常', !A.error, A.error ? A.error.message : '');
if (!A.error) {
  const AS = A.S;
  T('auto 已冻结(autoFreeze)', AS.st.autoFreeze === true);
  T('auto 球在半空收绳中', AS.st.phase === 'rewind' && AS.st.s > 100, 'phase=' + AS.st.phase + ' s=' + AS.st.s.toFixed(0));
  T('auto 有光轨', AS.st.trail.length > 10, 'trail=' + AS.st.trail.length);
  T('auto 有待兑现分(画面有分)', AS.stats().pending > 0, 'pending=' + AS.stats().pending);
}

console.log('\n========= 结果：' + pass + ' 通过 / ' + fail + ' 失败 =========');
process.exit(fail === 0 ? 0 : 1);
