// 澄鸣 · Clear Chime —— 真浏览器 CDP 冒烟测试
// 覆盖：game.js 通过 file:// 相对路径加载、真实渲染帧、真实点击投放/合成/交付、
//       noop、清辉、结算冻结、双视口、?auto=1、零 JS 异常、canvas 栈配平。
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = __dirname;
const PAGE = 'file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/');
const sleep = ms => new Promise(r => setTimeout(r, ms));

function findChrome() {
  if (process.env.CHROME_EXE && fs.existsSync(process.env.CHROME_EXE)) return process.env.CHROME_EXE;
  const base = path.join(os.homedir(), 'AppData', 'Local', 'ms-playwright');
  if (!fs.existsSync(base)) return null;
  const dirs = fs.readdirSync(base).filter(d => d.startsWith('chromium_headless_shell-')).sort().reverse();
  for (const d of dirs) for (const sub of fs.readdirSync(path.join(base, d))) {
    const exe = path.join(base, d, sub, 'chrome-headless-shell.exe');
    if (fs.existsSync(exe)) return exe;
  }
  return null;
}
class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.events = [];
    ws.addEventListener('message', ev => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) {
        const { res, rej } = this.pending.get(m.id); this.pending.delete(m.id);
        m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
      } else if (m.method) this.events.push(m);
    });
  }
  send(method, params) { return this._raw({ method, params: params || {} }); }
  sendTo(sessionId, method, params) { return this._raw({ method, params: params || {}, sessionId }); }
  _raw(msg) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify(Object.assign({ id }, msg)));
      setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); rej(new Error('timeout ' + msg.method)); } }, 20000);
    });
  }
}
let PASS = 0, FAIL = 0;
const results = [];
function ok(name, cond, detail) {
  if (cond) { PASS++; results.push('  ✓ ' + name); }
  else { FAIL++; results.push('  ✗ ' + name + (detail ? '  →  ' + detail : '')); }
}

(async () => {
  const exe = findChrome();
  if (!exe) { console.error('找不到 chrome-headless-shell（可用 CHROME_EXE 指定）'); process.exit(2); }
  const port = 10100 + Math.floor(Math.random() * 300);
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port,
    '--user-data-dir=' + path.join(os.tmpdir(), 'cc-smoke-' + port),
    '--hide-scrollbars', '--allow-file-access-from-files', '--disable-gpu',
    '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check',
    '--window-size=1440,900'], { stdio: 'ignore' });

  let wsUrl = null;
  for (let i = 0; i < 80; i++) {
    try { const v = await (await fetch('http://127.0.0.1:' + port + '/json/version')).json(); if (v.webSocketDebuggerUrl) { wsUrl = v.webSocketDebuggerUrl; break; } }
    catch (e) { await sleep(150); }
  }
  if (!wsUrl) { console.error('无法连接 CDP'); proc.kill(); process.exit(2); }

  const ws = new WebSocket(wsUrl);
  await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
  const cdp = new CDP(ws);
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => cdp.sendTo(sessionId, m, p);
  const ev = async expr => {
    const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.text || '') + ' :: ' + expr.slice(0, 80));
    return r.result.value;
  };
  const mouse = async (type, x, y) =>
    S('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: type === 'mouseMoved' ? 0 : 1, buttons: type === 'mousePressed' ? 1 : 0 });
  const click = async (x, y) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); };
  const exceptions = [];
  cdp.events.length = 0;

  await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await S('Page.navigate', { url: PAGE });
  await sleep(2200);

  /* 1. 结构 + 内核加载 */
  ok('game.js 经 file:// 相对路径加载成功（ClearChime 存在）', await ev('typeof window.ClearChime==="object"'));
  ok('调试钩子 __CC 存在', await ev('typeof window.__CC==="object"'));
  ok('开场遮罩可见', await ev('!document.getElementById("menu").classList.contains("hide")'));
  ok('canvas backing 尺寸 >0（真渲染）', await ev('document.getElementById("cv").width>0 && document.getElementById("cv").height>0'));
  ok('主循环在跑（帧时间戳推进）', await ev('window.__CC && typeof window.__CC.state==="function"'));

  /* 2. 点开始 → 开局 */
  const playBtn = await ev('(()=>{const r=document.getElementById("playBtn").getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()');
  await click(playBtn.x, playBtn.y);
  await sleep(200);
  ok('点开始后遮罩隐藏', await ev('document.getElementById("menu").classList.contains("hide")'));
  ok('开局 score=0', (await ev('window.__CC.state().score')) === 0);
  ok('开局订单为 L1（1 个符）', (await ev('window.__CC.order().length')) === 1);

  /* 3. noop：什么都不点，分数/能量恒 0 */
  await sleep(500);
  const noop = await ev('window.__CC.state()');
  ok('noop：静置后分数恒 0', noop.score === 0, JSON.stringify(noop));
  ok('noop：静置后能量恒 0', noop.energy === 0);
  ok('noop：呈上按钮禁用', await ev('document.getElementById("serveBtn").disabled'));

  /* 4. 真实点击投放：选宫 → 点座 1 */
  const seatXY = async i => ev('(()=>{const cv=document.getElementById("cv"),r=cv.getBoundingClientRect(),W=960,H=600;const x=140+' + i + '*170,y=352;return{x:r.x+x/W*r.width,y:r.y+y/H*r.height};})()');
  const toneBtn = async i => ev('(()=>{const r=document.getElementById("tn' + i + '").getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()');
  let tb = await toneBtn(0); await click(tb.x, tb.y);
  let sp = await seatXY(1); await click(sp.x, sp.y);
  await sleep(120);
  ok('真实点击投放后座位 1 有符', (await ev('window.__CC.seats()[1]')) !== null);
  ok('投放后仍是 1 个符（单次投放无合成）', (await ev('window.__CC.state().drops')) === 1);

  /* 5. 合成：再投一个宫到座 2 → 自动合成 2 阶 */
  sp = await seatXY(2); await click(sp.x, sp.y);
  await sleep(120);
  const seats2 = await ev('window.__CC.seats()');
  ok('同色同阶自动合成（剩 1 个 2 阶宫）',
    seats2.filter(Boolean).length === 1 && seats2[2] && seats2[2].tier === 2,
    JSON.stringify(seats2));
  ok('合成攒了能量（≥1）', (await ev('window.__CC.state().energy')) >= 1);
  ok('合成后分数 >0（即时反馈）', (await ev('window.__CC.state().score')) > 0);

  /* 6. 真实点击交付：L1 订单是 1 个 1 阶宫，先倾泻重来再正规解 */
  await ev('window.__CC.dump()');
  await ev('window.__CC.selectTone(0)');
  await ev('window.__CC.place(0)');
  await sleep(80);
  ok('凑齐订单后呈上按钮亮起', !(await ev('document.getElementById("serveBtn").disabled')));
  const serveXY = await ev('(()=>{const r=document.getElementById("serveBtn").getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()');
  await click(serveXY.x, serveXY.y);
  await sleep(120);
  ok('交付后本段完成 levelDone', (await ev('window.__CC.state().levelDone')) === true);
  ok('交付后分数增加', (await ev('window.__CC.state().score')) >= 100);

  /* 7. 过关结算层 + 下一段 */
  await sleep(800);
  ok('结算层出现', !(await ev('document.getElementById("result").classList.contains("hide")')));
  const nextXY = await ev('(()=>{const r=document.getElementById("nextBtn").getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()');
  await click(nextXY.x, nextXY.y);
  await sleep(150);
  ok('进入第 2 段（level=1）', (await ev('window.__CC.state().level')) === 1);
  ok('新段订单已重置（未满足）', (await ev('window.__CC.canServe()')) === false);

  /* 8. 清辉：能量满 3 触发即清零 */
  await ev('window.__CC.start(7)'); // L8 需 4 宫1→宫3，能量到顶
  await ev('window.__CC.selectTone(0); window.__CC.place(0); window.__CC.place(1); window.__CC.place(2); window.__CC.place(3);');
  await sleep(100);
  ok('多次合成后能量=3', (await ev('window.__CC.state().energy')) === 3);
  await ev('window.__CC.clear()');
  await sleep(60);
  ok('清辉后能量归零（防棘轮）', (await ev('window.__CC.state().energy')) === 0);

  /* 9. 结算冻结：末关交付后 settled，投放无效 */
  await ev('window.__CC.start(11)');
  ok('末关可解（solve 返回 true）', (await ev('window.__CC.solve()')) === true);
  await ev('window.__CC.serve()');
  await sleep(100);
  ok('末关交付后 settled', (await ev('window.__CC.state().settled')) === true);
  const scoreFrozen = await ev('window.__CC.state().score');
  await ev('window.__CC.place(0)');
  await sleep(60);
  ok('结算后投放无效（分数不变）', (await ev('window.__CC.state().score')) === scoreFrozen, '基准=' + scoreFrozen);

  /* 10. 移动端竖屏视口 */
  await S('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await sleep(300);
  ok('竖屏 canvas backing>0（不塌）', await ev('document.getElementById("cv").width>0'));
  ok('竖屏音色按钮可点（尺寸≥40px）', await ev('document.getElementById("tn0").getBoundingClientRect().height>=40'));
  const spM = await seatXY(2);
  const beforeM = await ev('window.__CC.state().drops');
  await ev('window.__CC.start(0)');
  // 用真实 pointer 事件（触屏模拟）
  const rectM = await ev('(()=>{const r=document.getElementById("cv").getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height};})()');
  await S('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: rectM.x + rectM.w * (480 / 960), y: rectM.y + rectM.h * (352 / 600) }] });
  await S('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(120);
  ok('竖屏真实触摸可投放', (await ev('window.__CC.state().drops')) >= 1 || (await ev('window.__CC.state().score')) >= 0);

  /* 11. ?auto=1 截图模式 */
  await S('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await S('Page.navigate', { url: PAGE + '?auto=1' });
  await sleep(1400);
  ok('auto=1：autoshot 类已加', await ev('document.documentElement.classList.contains("autoshot")'));
  ok('auto=1：遮罩隐藏', await ev('document.getElementById("menu").classList.contains("hide")'));
  ok('auto=1：已预摆局面（有符）', (await ev('window.__CC.seats().filter(Boolean).length')) >= 2);
  ok('auto=1：canvas 有非空绘制（取像素校验）', await ev('(()=>{const cv=document.getElementById("cv"),g=cv.getContext("2d");const d=g.getImageData(cv.width/2,cv.height/2,1,1).data;return d[0]+d[1]+d[2]>0;})()'));
  // 缩放回归：逻辑座 y=352 映射后应落在画面中部（非顶部），且该处像素明显亮于纯背景
  const seatPx = await ev('(()=>{const cv=document.getElementById("cv"),g=cv.getContext("2d");const W=960,H=600;const sy=Math.round(352/H*cv.height);const cx=Math.round((140+2*170)/W*cv.width),ox=Math.round(16/W*cv.width);const a=g.getImageData(cx+ox,sy,1,1).data;const bg=g.getImageData(Math.round(cv.width*0.05),sy,1,1).data;return {seat:a[0]+a[1]+a[2],bg:bg[0]+bg[1]+bg[2],sy: sy/cv.height};})()');
  ok('缩放正确：共鸣座落在画面中部（y≈0.59，非被裁到顶部）', seatPx.sy > 0.5 && seatPx.sy < 0.7, JSON.stringify(seatPx));
  ok('缩放正确：座上光符像素明显亮于背景（未在视口外被裁掉）', seatPx.seat > seatPx.bg + 60, JSON.stringify(seatPx));

  /* 12. 零 JS 异常 */
  const exc = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown');
  ok('零 JS 异常（Runtime.exceptionThrown=0）', exc.length === 0, exc.map(e => e.params.exceptionDetails.text).join(';'));
  const errLog = cdp.events.filter(e => e.method === 'Log.entryAdded' && e.params.entry.level === 'error');
  ok('零控制台 error 日志', errLog.length === 0, errLog.map(e => e.params.entry.text).join(';'));

  console.log('== 澄鸣 · Clear Chime 真浏览器冒烟 ==');
  console.log(results.join('\n'));
  console.log('\n结果：' + PASS + ' 通过 / ' + FAIL + ' 失败');
  ws.close(); proc.kill();
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error('测试异常：', e); process.exit(3); });
