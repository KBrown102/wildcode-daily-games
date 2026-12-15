// 458 跳皮筋 · Rubber Band Hop · 无头 harness
// 用法: node tests/rubber.test.cjs
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'games', '458-rubber-band', 'index.html');
const html = fs.readFileSync(FILE, 'utf8');

let pass = 0, fail = 0;
function T(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? '  ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? '  ' + extra : '')); }
}

// ---------- 提取主 <script> ----------
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const mainCode = scripts.find(s => s.indexOf('window.__rubber') !== -1);
T('主脚本可提取', !!mainCode);
T('接了共享 BGM 引擎', html.indexOf('../_lib/bgm.js') !== -1);
T('静音联动 BGM.setMuted', html.indexOf('BGM.setMuted') !== -1);
T('BGM.play 用 bright 预设', html.indexOf("BGM.play('bright'") !== -1);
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
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    putImageData: noop,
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
      id, style: {}, textContent: '', innerHTML: '', value: '0',
      className: '',
      classList: { add: () => {}, remove: () => {}, contains: () => false },
      addEventListener: () => {}, appendChild: () => {}, setAttribute: () => {},
      closest: () => null,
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
try { new vm.Script(mainCode, { filename: '458-main.js' }); T('语法检查通过', true); }
catch (e) { loadErr = e; T('语法检查通过', false, e.message); }
if (loadErr) { console.log('FAILED', fail, 'PASSED', pass); process.exit(1); }
try { vm.createContext(sandbox); vm.runInContext(mainCode, sandbox, { filename: '458-main.js' }); T('桩环境加载零异常', true); }
catch (e) { T('桩环境加载零异常', false, e.message); console.log('FAILED'); process.exit(1); }

const api = sandbox.window.__rubber;
const C = api.CONST;
T('测试钩子就绪', !!api);
T('常量导出齐全', !!(C.W && C.H && C.LEVELS && C.BPM0 && C.PERFECT && C.GOOD && C.JUMP_T));
T('五级高度齐全', C.LEVELS.length === 5);
T('五级高度单调递增', C.LEVELS.every((l,i)=>i===0||l.y<C.LEVELS[i-1].y));

// ---------- 判型窗口 ----------
console.log('\n— 踩点判型（判型机制元）—');
T('正中点 u=0.5 判完美', api.judge(0.5)==='perfect', '→'+api.judge(0.5));
T('附近 u=0.53 判完美/不错', ['perfect','good'].indexOf(api.judge(0.53))>=0, '→'+api.judge(0.53));
T('稍偏 u=0.28 判不错', api.judge(0.28)==='good', '→'+api.judge(0.28));
T('大偏 u=0.2 判踩空', api.judge(0.2)==='miss', '→'+api.judge(0.2));
T('反相 u=0 判踩空', api.judge(0)==='miss', '→'+api.judge(0));
T('反相 u=1 判踩空', api.judge(1)==='miss', '→'+api.judge(1));
T('missDist 环形对称', Math.abs(api.missDist(0)-api.missDist(1))<1e-9);
T('missDist 在判定点最小', api.missDist(0.5)<api.missDist(0.4) && api.missDist(0.5)<api.missDist(0.6));

// ---------- noop 恒 0 ----------
console.log('\n— noop 恒 0 —');
api.start(); api.setT(0);
T('不跳→分数 0', api.st.score===0, 'score='+api.st.score);
T('不跳→连跳 0', api.st.combo===0);
T('不跳→心仍满', api.st.hp===C.MAX_HP);
T('不跳→停在脚踝级', api.st.level===0);

// ---------- 真实跳跃与计分 ----------
console.log('\n— 踩点跳跃、连跳与升级 —');
api.start();
function jumpAt(u){ api.setT(u*api.period()); api.doJump(); }
jumpAt(0.5);
T('完美命中→连跳 1', api.st.combo===1, 'combo='+api.st.combo);
T('完美命中→得分>0', api.st.score>0, 'score='+api.st.score);
T('完美命中→心不减', api.st.hp===C.MAX_HP);
api.st.jumpT=0; api.setT(0); api.doJump();
T('踩空→连跳断', api.st.combo===0);
T('踩空→掉一心', api.st.hp===C.MAX_HP-1, 'hp='+api.st.hp);
// 蓄满 8 次命中升级
api.start();
for(let i=0;i<C.HITS_PER_LEVEL;i++){ jumpAt(0.5); api.st.jumpT=0; }
T('8 次命中升到膝盖级', api.st.level===1, 'level='+api.st.level);
T('升级后 BPM 变快', api.st.bpm===C.BPM0+C.BPM_STEP, 'bpm='+api.st.bpm);
T('升级有加分', api.st.score >= C.HITS_PER_LEVEL*100+100);

// ---------- 花式图鉴解锁 ----------
console.log('\n— 花式图鉴（成长弧线）—');
const beforeUnlocked = api.save.unlocked.length;
api.setPerfect(140);
T('累计完美解锁全部花式', api.save.unlocked.length===api.FLOWERS.length,
  api.save.unlocked.length+'/'+api.FLOWERS.length);
T('解锁数比初始多', api.save.unlocked.length>beforeUnlocked);
T('风车跳已解锁', api.save.unlocked.indexOf('windmill')>=0);

// ---------- 结算与存档 ----------
console.log('\n— 结算与存档 —');
api.start(); api.setT(0.5*api.period());
// 连踩空三次结算
api.setT(0); api.doJump(); api.st.jumpT=0;
api.setT(0); api.doJump(); api.st.jumpT=0;
api.setT(0); api.doJump();
T('三次踩空进入结算', api.st.mode==='over', 'mode='+api.st.mode);
T('存档 best 写入 localStorage', !!store['rubberband_save_v1']);
T('结算后 doJump 无效', (function(){ const s=api.st.score; api.doJump(); return api.st.score===s; })());

// ---------- 视觉投影/有限值 ----------
console.log('\n— 有限值与投影 —');
api.start();
let finite=true;
for(let u=0;u<=1;u+=0.01){ api.setT(u*api.period()); const by=api.bandY();
  if(!isFinite(by)||by<0||by>C.H) finite=false; }
T('皮筋高度全程有限且在画面内', finite);
T('皮筋摆动幅度正确', Math.abs(api.bandY()-api.CONST.LEVELS[0].y)<=C.AMP+0.001);

// ---------- 静音联动 ----------
console.log('\n— 静音 —');
T('静音字段存在', typeof api.save.mute==='boolean');

console.log('\n结果: ' + pass + ' 通过 / ' + fail + ' 失败');
if (fail > 0) process.exit(1);
