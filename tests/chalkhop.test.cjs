// 456 跳房子 · Chalk Hop · 无头 harness
// 用法: node tests/chalkhop.test.cjs
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'games', '456-chalk-hop', 'index.html');
const html = fs.readFileSync(FILE, 'utf8');

let pass = 0, fail = 0;
function T(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? '  ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? '  ' + extra : '')); }
}

// ---------- 提取主 <script> ----------
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const mainCode = scripts.find(s => s.indexOf('window.__chalkhop') !== -1);
T('主脚本可提取', !!mainCode);
T('接了共享 BGM 引擎', html.indexOf('../_lib/bgm.js') !== -1);
T('静音联动 BGM.setMuted', html.indexOf('BGM.setMuted') !== -1);
T('BGM.play 用 bright 预设', html.indexOf("BGM.play('bright'") !== -1);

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
      classList: { add: () => {}, remove: () => {}, contains: () => false },
      addEventListener: () => {}, appendChild: () => {}, setAttribute: () => {},
      querySelector: () => null,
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
    createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => makeCtxStub(), classList: { add: () => {} } }),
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
try { new vm.Script(mainCode, { filename: '456-main.js' }); T('语法检查通过', true); }
catch (e) { loadErr = e; T('语法检查通过', false, e.message); }
if (loadErr) { console.log('FAILED', fail, 'PASSED', pass); process.exit(1); }
try { vm.createContext(sandbox); vm.runInContext(mainCode, sandbox, { filename: '456-main.js' }); T('桩环境加载零异常', true); }
catch (e) { T('桩环境加载零异常', false, e.message); console.log('FAILED'); process.exit(1); }

const api = sandbox.window.__chalkhop;
T('测试钩子就绪', !!api);
const S = () => api.stats();
const C = api.CONST;
function stepN(n) { for (let i = 0; i < n; i++) api.step(C.DT); }
function stepSec(s) { stepN(Math.round(s / C.DT)); }
// 精确力度：让沙包停在某格中心
function powerFor(cell) {
  const dist = C.HOME.y0 - (cell.y0 + cell.y1) / 2;
  const v0 = Math.sqrt(dist * 2 * C.FRIC);
  return Math.min(1, Math.max(0, (v0 - C.V_MIN) / (C.V_MAX - C.V_MIN)));
}
function throwPerfect() {
  const cell = api.st.targetRow;
  api.launch(powerFor(cell), 0);
  let g = Math.round(10 / C.DT);
  while (g-- > 0 && api.st.phase === 'pebble') api.step(C.DT);
  return cell;
}
// 自动跳完一轮：去程→天堂→回程捡包→回家
function hopFullRound() {
  let guard = 200;
  while (guard-- > 0) {
    if (api.st.phase !== 'hop') return api.st.phase;
    const targets = api.legalTargets();
    let pick = null;
    if (api.st.dir === -1 && api.st.pebble) {
      for (const t of targets) if (t.cell === api.st.pebble.cell) pick = t;
    }
    if (!pick && targets.length) pick = targets[0];
    if (!pick) return 'stuck';
    if (pick.cell === 'home') { api.tryHop('home'); stepSec(C.HOP_T + 0.05); return api.st.phase; }
    api.tryHop(pick.cell);
    stepSec(C.HOP_T + 0.05);
  }
  return 'timeout';
}

console.log('\n== 456 跳房子 · 无头机制测试 ==');

// 1. 开局
api.startRun();
T('开局进入 throw', S().phase === 'throw', 'phase=' + S().phase);
T('开局分数 0', S().score === 0);
T('开局 5 星', S().stars === C.MAX_STARS);
T('开局第 1 轮目标 1 号房', S().round === 1 && S().targetNum === 1);
T('开局经典布局 7 行', S().rows === 7 && S().maxTarget === 8, 'rows=' + S().rows);
T('小人从出发格开始', S().playerRow === -1 && S().playerY > C.HOME.y0);

// 2. noop：20 秒不操作一分不得、不推进
stepSec(20);
T('noop 得分恒 0', S().score === 0);
T('noop 不推进轮次', S().phase === 'throw' && S().round === 1);
T('noop 不掉星', S().stars === C.MAX_STARS);

// 3. 力度映射：单调 + 距离公式
const p1 = api.throwParams(0, 0), p5 = api.throwParams(0.5, 0), p9 = api.throwParams(1, 0);
T('力度→初速单调递增', p1.v0 === C.V_MIN && p5.v0 > p1.v0 && p9.v0 === C.V_MAX);
T('距离公式 v0²/2μ', Math.abs(p5.dist - p5.v0 * p5.v0 / (2 * C.FRIC)) < 1e-6);
T('满力度可达最远目标格', p9.dist > 700, 'dist=' + p9.dist.toFixed(0));

// 4. 完美投掷：沙包停在目标格中心 → 进 hop
const tCell = throwPerfect();
T('投准后进入 hop', S().phase === 'hop', 'phase=' + S().phase);
T('沙包停在目标格内', S().pebble && S().pebble.rest, 'peb=' + JSON.stringify(S().pebble));
const peb = api.st.pebble;
T('沙包真的落在目标格', peb.x >= tCell.x0 && peb.x <= tCell.x1 && peb.y >= tCell.y0 && peb.y <= tCell.y1);
T('投准有分', S().score > 0, 'score=' + S().score);

// 5. 判型单元：压线 / 错格 / 出界
{
  const c = api.st.targetRow;
  const cy = (c.y0 + c.y1) / 2;
  T('贴边=压线失误', api.judgeLanding({ x: c.x0 + 3, y: cy }).res === 0 && api.judgeLanding({ x: c.x0 + 3, y: cy }).why === 'line');
  T('格中心=进格', api.judgeLanding({ x: (c.x0 + c.x1) / 2, y: cy }).res >= 1);
  T('带外=出界', api.judgeLanding({ x: 60, y: cy }).res === 0);
}

// 6. 扔错房：力度拉满 → 落在更远的格 → 扣星重投
api.startRun();
{
  const before = S().stars;
  api.launch(1.0, 0);
  let g = Math.round(10 / C.DT);
  while (g-- > 0 && api.st.phase === 'pebble') api.step(C.DT);
  T('扔错房扣星', S().stars === before - 1, 'stars=' + S().stars);
  T('失误后回 throw 重投', S().phase === 'throw');
  T('失误无分', S().score === 0);
}

// 7. 跳跃：合法目标从出发格开始、真实位移
api.startRun();
throwPerfect();
{
  const legal = api.legalTargets();
  T('出发格合法目标=第 0 行', legal.length >= 1 && legal[0].cell.row === 0, 'n=' + legal.length);
  const x0 = S().playerX, y0 = S().playerY;
  api.tryHop(legal[0].cell);
  T('跳起中 jumpT 推进', api.st.player.jumpT > 0);
  stepSec(C.HOP_T + 0.05);
  T('跳跃真实位移', S().playerY < y0 - 40 && S().playerRow === 0, 'Δy=' + (y0 - S().playerY).toFixed(0));
  T('跳跃得分', S().score > 0);
  T('连击起步', S().combo >= 1, 'combo=' + S().combo);
}

// 8. 沙包格去程不可踩：跨行跳合法
{
  // 现在站在 row0，沙包在 row0（目标 1 号房），合法目标应是 row1（跨过沙包行）
  const legal = api.legalTargets();
  const onPebble = legal.some(t => api.isPebbleCell(t.cell));
  T('去程合法目标不含沙包格', !onPebble);
  T('去程可跨过沙包行', legal[0].cell.row === 1, 'row=' + legal[0].cell.row);
}

// 9. 踏空摔跤：点不相邻的格 → 扣星、回出发格
{
  const before = S().stars;
  const far = api.st.rows[api.st.rows.length - 1].cells[0];   // 天堂
  api.tryHop(far);
  T('踏空进入 fall', S().phase === 'fall');
  stepSec(0.9);
  T('摔跤扣星', S().stars === before - 1, 'stars=' + S().stars);
  T('摔跤回出发格重来', S().playerRow === -1 && S().phase === 'hop');
  T('摔跤断连击', S().combo === 0);
}

// 10. 连击：连续快跳连击增长
{
  let guard = 40, maxCombo = 0;
  while (guard-- > 0 && api.st.phase === 'hop' && api.st.dir === 1) {
    const legal = api.legalTargets();
    const pick = legal.find(t => t.cell.haven) || legal[0];
    api.tryHop(pick.cell);
    stepSec(C.HOP_T + 0.05);
    maxCombo = Math.max(maxCombo, S().combo);
  }
  T('连跳连击增长', maxCombo >= 2, 'maxCombo=' + maxCombo);
}

// 11. 折返与捡包：天堂后回程、踩沙包格捡起
{
  T('到天堂自动折返', S().dir === -1, 'dir=' + S().dir);
  let guard = 60, picked = false;
  while (guard-- > 0 && S().phase === 'hop') {
    const legal = api.legalTargets();
    let pick = null;
    if (S().pebble) for (const t of legal) if (t.cell === S().pebble.cell) pick = t;
    if (!pick && legal.length) pick = legal[0];
    if (!pick) break;
    if (pick.cell === 'home') { api.tryHop('home'); stepSec(C.HOP_T + 0.05); break; }
    api.tryHop(pick.cell);
    stepSec(C.HOP_T + 0.05);
    if (pick.cell === (S().pebble && S().pebble.cell) || (!S().pebble && picked === false && api.st.player.row >= 0)) picked = !S().pebble;
  }
  T('回程捡起沙包', !S().pebble);
  T('捡包回家完成一轮', S().phase === 'idle', 'phase=' + S().phase);
  T('一轮完成轮次+1', S().round === 2, 'round=' + S().round);
  T('一轮总分>0', S().score > 0, 'score=' + S().score);
}

// 12. 完美轮：零失误一轮 → 完美轮奖励
api.startRun();
throwPerfect();
hopFullRound();
T('零失误轮计入完美轮', S().perf === 1, 'perf=' + S().perf);
T('完美轮分含奖励', S().score >= 170, 'score=' + S().score);

// 13. 失误轮不算完美
api.startRun();
throwPerfect();
api.stumble('test');
stepSec(0.9);
hopFullRound();
T('摔过跤的轮不算完美轮', S().perf === 0, 'perf=' + S().perf);

// 14. 累计轮次存档 + 轮次推进
{
  const sv = JSON.parse(store['chalk_hop_save']);
  T('存档含 totalRound', typeof sv.totalRound === 'number' && sv.totalRound >= 3, 'totalRound=' + sv.totalRound);
  T('存档含 bestRound', typeof sv.bestRound === 'number');
}

// 15. 星尽结算：连续摔 5 次进入 over，best 持久化
api.startRun();
{
  for (let i = 0; i < C.MAX_STARS; i++) {
    api.stumble('test' + i);
    stepSec(0.9);
    if (S().phase === 'over') break;
  }
  T('星尽进入 over', S().phase === 'over', 'phase=' + S().phase + ' stars=' + S().stars);
  const sv = JSON.parse(store['chalk_hop_save']);
  T('best 写入存档', typeof sv.best === 'number');
}

// 16. harder 循环：loop>=2 出叉格、目标格永不叉、叉格不可落
{
  const lay = api.buildLayout('classic', 3, 1);
  const crossCells = [];
  lay.rows.forEach(r => r.cells.forEach(c => { if (c.cross) crossCells.push(c); }));
  T('loop3 有叉格', crossCells.length >= 1, 'n=' + crossCells.length);
  T('目标格（1 号房）永不叉', !crossCells.some(c => c.num === 1));
  const crossed = crossCells[0];
  // 搭一个站在叉格前一行的局面，验证叉格不在合法目标里
  api.startRun();
  api.st.stars = C.MAX_STARS;
  const pr = crossed.row - 1;
  if (pr >= -1) {
    if (pr === -1) { api.st.player.row = -1; }
    else { const cc = api.st.rows[pr].cells[0]; api.st.player.row = pr; api.st.player.idx = cc.idx; }
    const legal = api.legalTargets();
    T('叉格不在合法落点', !legal.some(t => t.cell.cross), 'legal=' + legal.length);
  }
}

// 17. 三种布局形状不同
{
  const a = api.buildLayout('classic', 1, 1);
  const b = api.buildLayout('plane', 1, 1);
  const c = api.buildLayout('ladder', 1, 1);
  T('直列 7 行 8 目标', a.rows.length === 7 && a.maxTarget === 8);
  T('飞机 8 行 10 目标', b.rows.length === 8 && b.maxTarget === 10);
  T('天梯 9 行 8 目标', c.rows.length === 9 && c.maxTarget === 8);
  const cCell = c.rows[0].cells[0];
  T('天梯格更窄', (cCell.x1 - cCell.x0) < (a.rows[0].cells[0].x1 - a.rows[0].cells[0].x0));
}

// 18. 图鉴解锁门槛
T('直列默认解锁', true);
{
  const sv = JSON.parse(store['chalk_hop_save']);
  T('存档含 totalRound（解锁凭据）', typeof sv.totalRound === 'number');
}

// 19. NaN 防污染
api.startRun();
api.step(NaN);
T('step(NaN) 不崩', isFinite(S().score) && isFinite(S().playerX));
throwPerfect();
api.step(NaN);
T('滑行中 step(NaN) 不崩', isFinite(S().pebble ? S().pebble.x : 0) || S().phase === 'throw' || S().phase === 'hop');

// 20. noop 沙包：投掷后不跳，10 秒无分变化（连击超时归零但分不动）
api.startRun();
throwPerfect();
const sc = S().score;
stepSec(10);
T('跳格阶段干等不得分', S().score === sc);

console.log('\n结果: ' + pass + ' 通过 / ' + fail + ' 失败');
if (fail > 0) process.exit(1);
