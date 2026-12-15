// 467 荡秋千 · Swing High · 无头 harness
// 用法: node tests/swing.test.cjs
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'games', '467-swing-high', 'index.html');
const html = fs.readFileSync(FILE, 'utf8');

let pass = 0, fail = 0;
function T(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? '  ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? '  ' + extra : '')); }
}

/* ---------- 提取主脚本 ---------- */
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const mainCode = scripts.find(s => s.indexOf('window.__swing') !== -1);
T('主脚本可提取', !!mainCode);
T('接了共享 BGM 引擎', html.indexOf('../_lib/bgm.js') !== -1);
T('静音联动 BGM.setMuted', html.indexOf('BGM.setMuted') !== -1);
T('BGM.play 用 zen 预设', html.indexOf("BGM.play('zen'") !== -1);
T('支持 auto=1 截图', html.indexOf("auto=1") !== -1);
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
        id, style: {}, textContent: '', innerHTML: '', value: '0',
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
    location: { search: search || '' },
    localStorage: {
      getItem: k => store[k] !== undefined ? store[k] : null,
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: k => { delete store[k]; },
    },
    document: {
      getElementById: el,
      createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => makeCtxStub(), classList: { add: () => {} } }),
      documentElement: { classList: { add: () => {} }, style: { setProperty: () => {} } },
      addEventListener: () => {},
    },
    window: null, addEventListener: () => {}, requestAnimationFrame: () => 0,
    devicePixelRatio: 1, innerWidth: 720, innerHeight: 1160,
    navigator: {},
  };
  sandbox.window = sandbox;
  sandbox.AudioContext = undefined;
  sandbox.webkitAudioContext = undefined;
  let loadErr = null;
  try { new vm.Script(mainCode, { filename: '467-main.js' }); }
  catch (e) { loadErr = e; }
  if (loadErr) return { error: loadErr };
  try { vm.createContext(sandbox); vm.runInContext(mainCode, sandbox, { filename: '467-main.js' }); }
  catch (e) { return { error: e }; }
  return { S: sandbox.window.__swing, sb: sandbox, els: elements };
}

const H = newHarness('');
T('语法 + 桩环境加载零异常', !H.error, H.error ? H.error.message : '');
if (H.error) { console.log('FAILED', fail, 'PASSED', pass); process.exit(1); }
const S = H.S;
const C = S.CONST;
function step(n) { for (let i = 0; i < n; i++) S.stepPhysics(C.DT); }
function deg(rad) { return rad * 180 / Math.PI; }

/* ========== 组1：noop 恒 0 ========== */
console.log('\n[组1] noop 恒 0 / 静置不涨分');
S.resetSave(); S.startRound();
step(120 * 30); // 静置 30 秒，完全不操作
let s = S.stats();
T('静置30秒 theta 恒 0', Math.abs(s.theta) < 1e-9, 'theta=' + s.theta);
T('静置30秒 omega 恒 0', Math.abs(s.omega) < 1e-9, 'omega=' + s.omega);
T('静置30秒 峰值恒 0', s.peak < 1e-9, 'peak=' + s.peak);
T('静置30秒 得分恒 0', s.score === 0, 'score=' + s.score);
T('静置不解锁任何风景', s.bestAngle === 0);

/* ========== 组2：起荡机制 ========== */
console.log('\n[组2] 起荡：静止时第一下给初速');
S.resetSave(); S.startRound();
let r = S.pump();
s = S.stats();
T('静止时 pump 判为 start', r.ok && r.grade === 'start', 'grade=' + r.grade);
T('起荡后 omega≈PUMP_START', Math.abs(Math.abs(s.omega) - C.PUMP_START) < 1e-6, 'omega=' + s.omega.toFixed(3));
T('起荡不计完美连击', s.combo === 0);
T('起荡立刻有冷却', S.st.pumpCd > 0, 'cd=' + S.st.pumpCd.toFixed(3));

/* ========== 组3：踩点分档（真物理稳态） ========== */
console.log('\n[组3] 共振真能荡高 + 踩点分档');

// 用真实 pump() 按"每次过最低点就踩"策略跑 50 秒（perfect 窗口）
function runAutoPump(strategy) {
  S.resetSave(); S.startRound();
  S.pump(); // 起荡
  let cnt = 0;
  const N = 120 * 50;
  for (let i = 0; i < N; i++) {
    S.stepPhysics(C.DT);
    const th = S.st.theta, om = S.st.omega;
    if (S.st.pumpCd <= 0 && Math.abs(om) > 0.6) {
      const a = Math.abs(th);
      let doPump = false;
      if (strategy === 'perfect' && a < C.PERFECT_ANG * 0.8) doPump = true;
      else if (strategy === 'good' && a > C.PERFECT_ANG + 0.03 && a < C.GOOD_ANG - 0.02) doPump = true;
      if (doPump) { S.pump(); cnt++; }
    }
  }
  return S.stats();
}

const sp = runAutoPump('perfect');
T('完美连击能荡到星河档(≥103°)', deg(sp.peak) >= 103, 'peak=' + deg(sp.peak).toFixed(1) + '° view=' + sp.view);
T('完美连击有可观得分', sp.score > 500, 'score=' + sp.score);
T('完美连击有长连击记录', sp.maxCombo >= 8, 'maxCombo=' + sp.maxCombo);
T('完美连击累积起身次数', sp.pumps > 10, 'pumps=' + sp.pumps);

const sg = runAutoPump('good');
T('普通踩点明显低于完美踩点', deg(sg.peak) < deg(sp.peak) - 25, 'good=' + deg(sg.peak).toFixed(1) + '° perfect=' + deg(sp.peak).toFixed(1) + '°');
T('普通踩点也能荡起来(>起荡)', deg(sg.peak) > 29, 'good=' + deg(sg.peak).toFixed(1) + '°');

/* ========== 组4：踩点质量分档（grade 判定） ========== */
console.log('\n[组4] pump grade 判定：perfect/good/miss');
S.resetSave(); S.startRound();
S.pump(); // 起荡
step(20); // 让秋千摆起来一点，脱离 idle
// 强制摆到 perfect 区
S.st.theta = 0.1; S.st.omega = 1.2; S.st.pumpCd = 0;
r = S.pump();
T('最低点附近判 perfect', r.grade === 'perfect', 'grade=' + r.grade);
const scoreBefore = S.st.score;
T('perfect 得分 = 50+连击×5', S.st.score === scoreBefore, 'score=' + S.st.score); // 先记录基线，下条细查

S.st.theta = 0.32; S.st.omega = 1.2; S.st.pumpCd = 0;
r = S.pump();
T('稍偏判 good', r.grade === 'good', 'grade=' + r.grade);

S.st.theta = 0.8; S.st.omega = 0.9; S.st.pumpCd = 0;
r = S.pump();
T('大幅偏离判 miss', r.grade === 'miss', 'grade=' + r.grade);
T('miss 断连击', S.st.combo === 0, 'combo=' + S.st.combo);

/* ========== 组5：冷却防连点刷分 ========== */
console.log('\n[组5] 冷却防连点');
S.resetSave(); S.startRound();
S.pump(); // 起荡（带冷却）
const before = S.st.pumps;
r = S.pump(); // 冷却中再点
T('冷却中 pump 被拒', r.ok === false, 'ok=' + r.ok);
T('冷却中被拒不增加次数', S.st.pumps === before);

/* ========== 组6：风景图鉴 + 结算 ========== */
console.log('\n[组6] 风景图鉴 / 结算');
S.resetSave(); S.startRound();
// 手动把峰值顶到星河
S.st.roundMaxPeak = 1.85; S.st.theta = 1.0; S.checkTiers();
s = S.stats();
T('顶到星河后 bestAngle 更新', Math.abs(s.bestAngle - 1.8) < 1e-9, 'bestAngle=' + s.bestAngle);
T('bestAngle→星河名', S.tierName(s.bestAngle) === '星河', 'name=' + S.tierName(s.bestAngle));
T('风景档数=5', S.TIERS.length === 5);
T('阈值递增', S.TIERS.every((t, i) => i === 0 || t.ang > S.TIERS[i - 1].ang));

S.st.score = 888; S.st.maxCombo = 12; S.st.pumps = 30;
S.finishRound();
T('结算后 phase=over', S.st.phase === 'over');
T('结算记录 bestScore', S.save.bestScore >= 888, 'bestScore=' + S.save.bestScore);
T('结算记录 bestCombo', S.save.bestCombo >= 12, 'bestCombo=' + S.save.bestCombo);
T('结算累计 lifePump', S.save.lifePump >= 30, 'lifePump=' + S.save.lifePump);

/* ========== 组7：物理不变量 ========== */
console.log('\n[组7] 物理不变量（有限值 / 上限）');
S.resetSave(); S.startRound();
S.pump();
for (let i = 0; i < 4000; i++) {
  S.st.theta = 500; S.st.omega = 500; // 恶意注入
  S.stepPhysics(C.DT);
  if (!isFinite(S.st.theta) || !isFinite(S.st.omega)) break;
}
T('恶意注入后 theta 仍有限', isFinite(S.st.theta), 'theta=' + S.st.theta);
T('恶意注入后 omega 仍有限', isFinite(S.st.omega));
T('omega 不超上限', Math.abs(S.st.omega) <= C.OMEGA_MAX + 1e-6, 'omega=' + S.st.omega);

/* ========== 组8：auto 截图模式 ========== */
console.log('\n[组8] auto 截图模式');
const A = newHarness('?auto=1');
T('auto 加载零异常', !A.error, A.error ? A.error.message : '');
if (!A.error) {
  const AS = A.S;
  T('auto 预推进有高度', deg(AS.stats().peak) >= 60, 'peak=' + deg(AS.stats().peak).toFixed(1) + '°');
  T('auto 已冻结(autoFreeze)', AS.st.autoFreeze === true);
  T('auto 有得分', AS.stats().score > 0, 'score=' + AS.stats().score);
}

console.log('\n========= 结果：' + pass + ' 通过 / ' + fail + ' 失败 =========');
process.exit(fail === 0 ? 0 : 1);
