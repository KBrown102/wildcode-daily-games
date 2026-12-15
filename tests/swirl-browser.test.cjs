// 451 摇沙成光 · 真浏览器专项冒烟（CDP 直连，不依赖 playwright）
// 覆盖：开局遮罩真的点得进去 / 真实指针画圈真的搅得动 / 搅动真的会成珠 /
//       静音按钮联动 BGM / 零控制台异常
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAGE = 'file:///' + path.join(ROOT, 'games', '451-swirl-sand', 'index.html').replace(/\\/g, '/');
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
        const { res, rej } = this.pending.get(m.id);
        this.pending.delete(m.id);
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
  if (cond) { PASS++; console.log('  ✓ ' + name); }
  else { FAIL++; console.log('  ✗ ' + name + (detail ? '  →  ' + detail : '')); }
}

(async () => {
  const exe = findChrome();
  if (!exe) { console.error('找不到 chrome-headless-shell'); process.exit(2); }
  const port = 9500 + Math.floor(Math.random() * 400);
  const userDir = path.join(os.tmpdir(), 'cdp-swirl-' + port);
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port,
    '--user-data-dir=' + userDir, '--hide-scrollbars', '--allow-file-access-from-files',
    '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check',
    '--window-size=720,960'], { stdio: 'ignore' });
  let wsUrl = null;
  for (let i = 0; i < 60; i++) {
    try {
      const v = await (await fetch('http://127.0.0.1:' + port + '/json/version')).json();
      if (v.webSocketDebuggerUrl) { wsUrl = v.webSocketDebuggerUrl; break; }
    } catch (e) { await sleep(150); }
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
    if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.text || '') + ' :: ' + expr.slice(0, 80));
    return r.result.value;
  };
  const mouse = async (type, x, y) =>
    S('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: type === 'mouseMoved' ? 0 : 1, buttons: type === 'mousePressed' ? 1 : 0 });

  await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: 720, height: 960, deviceScaleFactor: 1, mobile: false });
  await S('Page.navigate', { url: PAGE });
  await sleep(2200);

  /* 1. 加载与零异常 */
  ok('页面加载、测试钩子就绪', await ev('!!window.__swirl'));

  /* 2. 真点击开始按钮 → 遮罩真的收掉、真的进局 */
  const btn = await ev('(()=>{const e=document.getElementById("btnStart");const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await mouse('mouseMoved', btn.x, btn.y);
  await mouse('mousePressed', btn.x, btn.y);
  await mouse('mouseReleased', btn.x, btn.y);
  await sleep(400);
  ok('点击「开始」后遮罩收掉（display none）',
    await ev('document.getElementById("ovStart").style.display==="none"'));
  ok('进入对局（mode=play）', await ev('window.__swirl.st.mode==="play"'));

  /* 3. 真实指针画圈 → 搅动因子真的起来（事件链路通） */
  const cx = await ev('(()=>{const c=document.getElementById("cv").getBoundingClientRect();return {x:c.x+c.width/2,y:c.y+c.height*0.47}})()');
  const before = await ev('window.__swirl.st.grains.slice(0,3).map(g=>g.x.toFixed(1)).join(",")');
  const R1 = 150;
  await mouse('mouseMoved', cx.x + R1, cx.y);
  await mouse('mousePressed', cx.x + R1, cx.y); // 先按下：ptr.down 置位
  for (let lap = 0; lap < 4; lap++) {
    for (let a = 0; a <= 24; a++) {
      const th = (a / 24) * Math.PI * 2 + lap * 0.3;
      await mouse('mouseMoved', cx.x + Math.cos(th) * R1, cx.y + Math.sin(th) * R1);
      await sleep(8);
    }
  }
  await mouse('mouseReleased', cx.x + R1, cx.y);
  const A = await ev('window.__swirl.st.A');
  ok('真实画圈搅动 A>0.15（事件链路通）', A > 0.15, 'A=' + A.toFixed(3));
  const after = await ev('window.__swirl.st.grains.slice(0,3).map(g=>g.x.toFixed(1)).join(",")');
  ok('沙粒真的动了', before !== after);

  /* 4. autoSpin 恒定快搅 → 真的会成珠（真 rAF 主循环跑通） */
  await ev('window.__swirl.st.autoSpin = true');
  let locked = 0;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    locked = await ev('window.__swirl.st.orbs.length + window.__swirl.st.condensing.length');
    if (locked > 0) break;
  }
  await ev('window.__swirl.st.autoSpin = false');
  ok('持续搅动 20s 内至少 1 色成珠', locked > 0, 'locked=' + locked);

  /* 5. 静音按钮联动 */
  await ev('window.BGM && BGM.play && BGM.play("zen",{volume:0.45})');
  await mouse('mouseMoved', 690, 930); await mouse('mousePressed', 690, 930); await mouse('mouseReleased', 690, 930);
  await sleep(300);
  const mutedIcon = await ev('document.getElementById("btnMute").textContent');
  ok('静音按钮切图标', mutedIcon === '🔇', 'icon=' + mutedIcon);
  ok('BGM muted 联动', await ev('window.BGM ? BGM.isMuted() === true : true'));
  await mouse('mousePressed', 690, 930); await mouse('mouseReleased', 690, 930);
  await sleep(300);
  ok('取消静音恢复', await ev('window.BGM ? BGM.isMuted() === false : true'));

  /* 6. ?auto=1 遮罩隐藏 */
  const { targetId: t2 } = await cdp.send('Target.createTarget', { url: PAGE + '?auto=1' });
  const { sessionId: s2 } = await cdp.send('Target.attachToTarget', { targetId: t2, flatten: true });
  await sleep(2500);
  const ovHidden = await cdp.sendTo(s2, 'Runtime.evaluate', { expression: 'document.documentElement.classList.contains("autoshot") && getComputedStyle(document.getElementById("ovStart")).display==="none"', returnByValue: true });
  ok('?auto=1 遮罩隐藏、直接开局', ovHidden.result.value === true);
  await cdp.send('Target.closeTarget', { targetId: t2 });

  /* 7. 全程零异常 */
  const errs = [];
  for (const e of cdp.events) {
    if (e.method === 'Runtime.exceptionThrown') errs.push(e.params.exceptionDetails.exception ? e.params.exceptionDetails.exception.description : e.params.exceptionDetails.text);
    if (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error') errs.push(JSON.stringify(e.params.args).slice(0, 200));
  }
  ok('全程零 JS 异常 / 控制台错误', errs.length === 0, errs.slice(0, 3).join(' | '));

  console.log('\n结果: ' + PASS + ' 通过, ' + FAIL + ' 失败');
  proc.kill();
  process.exit(FAIL > 0 ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
