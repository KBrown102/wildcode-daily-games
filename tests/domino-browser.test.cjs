// 459 骨牌连锁 · Domino Cascade · 真浏览器 CDP 冒烟
// 覆盖：开局遮罩真点进去 / 指针可达台面 / 真点击摆牌推倒连锁 / 间距断链 /
//       静音联动 BGM / 骨牌图鉴 / ?auto 遮罩隐藏且有倒下的骨牌 / 全程零控制台异常
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAGE = 'file:///' + path.join(ROOT, 'games', '459-domino-cascade', 'index.html').replace(/\\/g, '/');
const sleep = ms => new Promise(r => setTimeout(r, ms));

function findChrome() {
  if (process.env.CHROME_EXE && fs.existsSync(process.env.CHROME_EXE)) return process.env.CHROME_EXE;
  /* 系统 Chrome 优先；headless-shell 内核在本套 CDP 脚本里会卡 Page.enable timeout，不作兜底。可用 CHROME_EXE 显式覆盖。 */
  const sys = ['C://Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C://Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    path.join(os.homedir(), 'AppData', 'Local', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/chromium'];
  for (const exe of sys) if (fs.existsSync(exe)) return exe;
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
function ok(name, cond, detail) {
  if (cond) { PASS++; console.log('  ✓ ' + name + (detail ? '  ' + detail : '')); }
  else { FAIL++; console.log('  ✗ ' + name + (detail ? '  →  ' + detail : '')); }
}

(async () => {
  const exe = findChrome();
  if (!exe) { console.error('找不到 chrome-headless-shell'); process.exit(2); }
  const port = 9900 + Math.floor(Math.random() * 200);
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port,
    '--user-data-dir=' + path.join(os.tmpdir(), 'cdp-domino-' + port),
    '--hide-scrollbars', '--allow-file-access-from-files', '--disable-gpu',
    '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check',
    '--window-size=720,1160'], { stdio: 'ignore' });
  let wsUrl = null;
  for (let i = 0; i < 60; i++) {
    try { const v = await (await fetch('http://127.0.0.1:' + port + '/json/version')).json();
      if (v.webSocketDebuggerUrl) { wsUrl = v.webSocketDebuggerUrl; break; } } catch (e) { await sleep(150); }
  }
  if (!wsUrl) { console.error('CDP 连不上'); proc.kill(); process.exit(2); }
  const ws = new WebSocket(wsUrl);
  await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
  const cdp = new CDP(ws);
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => cdp.sendTo(sessionId, m, p);
  const ev = async expr => {
    const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.text || '') + ' :: ' + expr.slice(0, 100));
    return r.result.value;
  };
  const mouse = async (type, x, y) =>
    S('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: type === 'mouseMoved' ? 0 : 1, buttons: type === 'mousePressed' ? 1 : 0 });
  const click = async (x, y) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); };

  await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: 720, height: 1160, deviceScaleFactor: 1, mobile: false });
  await S('Page.navigate', { url: PAGE });
  await sleep(2200);

  /* 1. 加载与零异常基线 */
  ok('页面加载、测试钩子就绪', await ev('!!window.__domino'));
  ok('canvas 有真实尺寸', await ev('(()=>{const c=document.getElementById("cv");return c.width>600&&c.height>900||c.getBoundingClientRect().width>600})()'));
  ok('BGM 引擎已加载', await ev('!!window.BGM'));
  ok('初始有开始遮罩', await ev('document.getElementById("ovStart").style.display!=="none"'));

  /* 2. 真点击开始 → 遮罩收掉、台面可达 */
  const btn = await ev('(()=>{const e=document.getElementById("btnStart");const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await click(btn.x, btn.y);
  await sleep(400);
  ok('点击「开始」后遮罩收掉', await ev('document.getElementById("ovStart").style.display==="none"'));
  ok('HUD 已显示', await ev('document.getElementById("hud").classList.contains("on")'));
  ok('进入 test 阶段', await ev('window.__domino.st.phase==="test"'));
  const hit = await ev(`(()=>{
    const cv=document.getElementById('cv'),r=cv.getBoundingClientRect();
    const sc=r.width/720, C=window.__domino.CONST;
    const x=r.x+(C.GRID_X+2*C.CELL)*sc, y=r.y+(C.GRID_Y+2*C.CELL)*sc;
    const e=document.elementFromPoint(x,y);
    return e && e.id==='cv';
  })()`);
  ok('网格区指针可达（无遮罩拦截）', hit);

  /* 3. 真点击摆牌 → 骨牌数减少 */
  // L1: 起点(0,2)，摆 (1,2),(2,2),(3,2) 三块后推倒
  const cellPt = await ev(`(()=>{
    const cv=document.getElementById('cv'),r=cv.getBoundingClientRect(),sc=r.width/720;
    const C=window.__domino.CONST;
    return {x:r.x+(C.GRID_X+1*C.CELL+C.CELL/2)*sc, y:r.y+(C.GRID_Y+2*C.CELL+C.CELL/2)*sc, sc:sc,
      cell:C.CELL, gx:C.GRID_X, gy:C.GRID_Y};
  })()`);
  const before = await ev('window.__domino.stats().tiles');
  await click(cellPt.x, cellPt.y);
  await sleep(120);
  const afterOne = await ev('window.__domino.stats().tiles');
  ok('真点击空格摆下一块骨牌', afterOne === before + 1, before + '→' + afterOne);
  const placedXY = await ev('(()=>{const t=window.__domino.st.tiles;return t.length?[t[t.length-1].gx,t[t.length-1].gy]:null})()');
  ok('骨牌落在正确网格 (1,2)', placedXY && placedXY[0] === 1 && placedXY[1] === 2, JSON.stringify(placedXY));

  /* 3b. 真点击「转向」改骨牌朝向 */
  await click(cellPt.x, cellPt.y);  // 已占格 → rotateMode 转向
  await sleep(100);
  const dirNow = await ev('(()=>{const ts=window.__domino.st.tiles,t=ts[ts.length-1];return t?{dir:t.dir,usr:t.usrDir}:null})()');
  ok('点击已放骨牌触发转向并锁定 usrDir', dirNow.dir === 1 && dirNow.usr === 1, JSON.stringify(dirNow));
  // 转回朝右（再点3次），或直接清掉重摆
  await ev('window.__domino.resetBoard()');
  await sleep(100);

  /* 4. 真摆完整链 + 真点推倒 → 连锁点亮 */
  for (const gx of [1, 2, 3]) {
    const p = await ev(`(()=>{const r=document.getElementById('cv').getBoundingClientRect(),sc=r.width/720,C=window.__domino.CONST;return {x:r.x+(C.GRID_X+${gx}*C.CELL+C.CELL/2)*sc,y:r.y+(C.GRID_Y+2*C.CELL+C.CELL/2)*sc}})()`);
    await click(p.x, p.y);
    await sleep(60);
  }
  const tilesNow = await ev('window.__domino.stats().tiles');
  ok('真摆 3 块骨牌', tilesNow === 3, 'tiles=' + tilesNow);
  const pushBtn = await ev('(()=>{const e=document.getElementById("btnPush");const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await click(pushBtn.x, pushBtn.y);
  await sleep(150);
  ok('点推倒进入 cascade', await ev('window.__domino.st.phase==="cascade"||window.__domino.st.phase==="result"'));
  // 等连锁跑完
  for (let i = 0; i < 60; i++) { if (await ev('window.__domino.st.phase==="result"')) break; await sleep(80); }
  const afterChain = await ev('window.__domino.stats()');
  ok('连锁倒下 3 块', afterChain.chain >= 3, 'chain=' + afterChain.chain);
  ok('目标灯点亮', afterChain.goalLit === 1, 'lit=' + afterChain.goalLit);
  ok('结算面板出现', await ev('document.getElementById("ovResult").style.display==="flex"'));
  ok('L1 过关拿星', afterChain.star >= 1, 'star=' + afterChain.star);

  /* 5. 静音联动 BGM */
  await ev('document.getElementById("ovResult").style.display="none"');
  const muteBefore = await ev('window.__domino.save.mute');
  await ev('document.getElementById("btnMute").click()');
  await sleep(80);
  const muteAfter = await ev('window.__domino.save.mute');
  ok('静音按钮切换状态', muteAfter !== muteBefore, muteBefore + '→' + muteAfter);
  ok('静音写入存档', await ev('JSON.parse(localStorage.getItem("domino459_v1")).mute===' + muteAfter));
  ok('静音图标同步', await ev('document.getElementById("btnMute").textContent==="' + (muteAfter ? '🔇' : '🔊') + '"'));

  /* 6. 骨牌图鉴可开 */
  const bookBtn = await ev('(()=>{const b=document.getElementById("btnBook");const r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await click(bookBtn.x, bookBtn.y);
  await sleep(150);
  ok('骨牌图鉴可打开', await ev('document.getElementById("ovBook").style.display==="flex"'));
  ok('图鉴渲染 5 款皮肤', await ev('document.getElementById("bookGrid").children.length===5'));
  await ev('document.getElementById("btnBookBack").click()');

  /* 7. 移动端触摸：真触摸摆牌 */
  await ev('window.__domino.loadLevel(2)');
  await ev('document.getElementById("ovResult").style.display="none"');
  await sleep(80);
  const tp = await ev(`(()=>{const r=document.getElementById('cv').getBoundingClientRect(),sc=r.width/720,C=window.__domino.CONST;return {x:r.x+(C.GRID_X+C.CELL+C.CELL/2)*sc,y:r.y+(C.GRID_Y+2*C.CELL+C.CELL/2)*sc}})()`);
  const tBefore = await ev('window.__domino.stats().tiles');
  await S('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: tp.x, y: tp.y, id: 1 }] });
  await S('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(120);
  const tAfter = await ev('window.__domino.stats().tiles');
  ok('移动端触摸能摆牌', tAfter === tBefore + 1, tBefore + '→' + tAfter);

  /* 8. auto 模式：遮罩隐藏且预摆连锁 */
  const page2 = 'file:///' + path.join(ROOT, 'games', '459-domino-cascade', 'index.html').replace(/\\/g, '/') + '?auto=1';
  await S('Page.navigate', { url: page2 });
  await sleep(2000);
  ok('auto 模式 autoshot 类已加', await ev('document.documentElement.classList.contains("autoshot")'));
  ok('auto 模式遮罩隐藏', await ev('getComputedStyle(document.getElementById("ovStart")).display==="none"'));
  const autoSt = await ev('window.__domino.stats()');
  ok('auto 已预摆骨牌', autoSt.tiles > 0 || autoSt.down > 0, 'tiles=' + autoSt.tiles + ' down=' + autoSt.down);
  ok('auto 已推进连锁', autoSt.down > 0 || autoSt.chain > 0, 'down=' + autoSt.down + ' chain=' + autoSt.chain);

  /* 9. 零控制台异常 */
  const errs = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown');
  ok('全程零 JS 异常', errs.length === 0, 'count=' + errs.length);
  const logErrs = cdp.events.filter(e => e.method === 'Log.entryAdded' && e.params.entry.level === 'error');
  ok('全程零 console.error', logErrs.length === 0, 'count=' + logErrs.length);

  console.log('\n========== ' + PASS + ' 通过 ' + FAIL + ' 失败 ==========');
  try { proc.kill(); } catch (e) {}
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(2); });
