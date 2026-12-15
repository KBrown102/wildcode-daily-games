// 453 一镜到底 · One Take · 真浏览器 CDP 冒烟
// 覆盖：开局遮罩真点进去 / 真实拖拽运镜跟焦 / noop 失焦基线 / 静音联动 BGM /
//       ?auto 遮罩隐藏且已预推进抓拍 / 全程零控制台异常
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAGE = 'file:///' + path.join(ROOT, 'games', '453-one-take', 'index.html').replace(/\\/g, '/');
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
  if (cond) { PASS++; console.log('  ✓ ' + name + (detail ? '  ' + detail : '')); }
  else { FAIL++; console.log('  ✗ ' + name + (detail ? '  →  ' + detail : '')); }
}

(async () => {
  const exe = findChrome();
  if (!exe) { console.error('找不到 chrome-headless-shell'); process.exit(2); }
  const port = 9900 + Math.floor(Math.random() * 300);
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port,
    '--user-data-dir=' + path.join(os.tmpdir(), 'cdp-onetake-' + port),
    '--hide-scrollbars', '--allow-file-access-from-files', '--disable-gpu',
    '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check',
    '--window-size=720,960'], { stdio: 'ignore' });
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

  await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: 720, height: 960, deviceScaleFactor: 1, mobile: false });
  await S('Page.navigate', { url: PAGE });
  await sleep(2200);

  /* 1. 加载与零异常基线 */
  ok('页面加载、测试钩子就绪', await ev('!!window.__onetake'));
  ok('canvas 有真实尺寸', await ev('(()=>{const c=document.getElementById("cv");return c.width>300&&c.height>500})()'));

  /* 2. 开局 noop：演员在远处，不运镜就失焦（评分红线） */
  ok('开局 noop 失焦', await ev('window.__onetake.st.focusOK===false'));
  ok('开局镜感为 0', await ev('window.__onetake.st.focalTime===0'));

  /* 3. 真点击开镜 → 遮罩真的收掉 */
  const btn = await ev('(()=>{const e=document.getElementById("btnStart");const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await mouse('mouseMoved', btn.x, btn.y);
  await mouse('mousePressed', btn.x, btn.y);
  await mouse('mouseReleased', btn.x, btn.y);
  await sleep(400);
  ok('点击「开镜」后遮罩收掉', await ev('document.getElementById("ovStart").style.display==="none"'));
  ok('进入拍摄 mode=play', await ev('window.__onetake.st.mode==="play"'));
  ok('HUD 可见', await ev('document.getElementById("hud").classList.contains("on")'));

  /* 4. 真实拖拽运镜 → 相机移动并跟焦到演员 */
  const actorX = await ev('window.__onetake.st.actor.x');
  // camX 需从 80 摇到 actorX：世界→屏幕 dx = -(ΔcamX)（panBy 减号），拖左为正 ΔcamX
  const camX0 = await ev('window.__onetake.st.camX');
  const dCam = actorX - camX0 + 30; // 略微过头一点，误差容忍
  const startX = 600, startY = 480;
  let x = startX;
  const N = 24;
  await mouse('mouseMoved', x, startY);
  await mouse('mousePressed', x, startY);
  for (let i = 1; i <= N; i++) {
    x = startX - (dCam) * i / N; // 向左拖 dCam px
    await mouse('mouseMoved', x, startY);
    await sleep(14);
  }
  await mouse('mouseReleased', x, startY);
  await sleep(500);
  const camX1 = await ev('window.__onetake.st.camX');
  ok('拖拽后相机真实移动', camX1 > camX0 + 300, camX0.toFixed(0) + '→' + camX1.toFixed(0) + ' (目标≈' + actorX.toFixed(0) + ')');
  ok('跟焦成功 focusOK=true', await ev('window.__onetake.st.focusOK===true'), 'camX=' + camX1.toFixed(0) + ' actorX=' + (await ev('window.__onetake.st.actor.x')).toFixed(0));
  ok('跟焦后镜感在累积', await ev('window.__onetake.st.focalTime>0.3'));

  /* 5. 静音按钮联动 */
  await ev('window.BGM && BGM.play && BGM.play("zen",{volume:0.45})');
  const mutePos = await ev('(()=>{const r=document.getElementById("btnMute").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await mouse('mouseMoved', mutePos.x, mutePos.y);
  await mouse('mousePressed', mutePos.x, mutePos.y);
  await mouse('mouseReleased', mutePos.x, mutePos.y);
  await sleep(300);
  ok('静音按钮切图标', await ev('document.getElementById("btnMute").textContent') === '🔇');
  ok('BGM muted 联动', await ev('window.BGM ? BGM.isMuted() === true : true'));
  await mouse('mousePressed', mutePos.x, mutePos.y);
  await mouse('mouseReleased', mutePos.x, mutePos.y);
  await sleep(300);
  ok('取消静音恢复', await ev('window.BGM ? BGM.isMuted() === false : true'));

  /* 6. ?auto=1 遮罩隐藏、直接开局、已预推进且有抓拍 */
  const { targetId: t2 } = await cdp.send('Target.createTarget', { url: PAGE + '?auto=1' });
  const { sessionId: s2 } = await cdp.send('Target.attachToTarget', { targetId: t2, flatten: true });
  await sleep(2500);
  const autoOk = await cdp.sendTo(s2, 'Runtime.evaluate', {
    expression: 'document.documentElement.classList.contains("autoshot") && getComputedStyle(document.getElementById("ovStart")).display==="none" && window.__onetake.st.mode==="play"',
    returnByValue: true
  });
  ok('?auto=1 遮罩隐藏、直接开局', autoOk.result.value === true);
  const autoState = await cdp.sendTo(s2, 'Runtime.evaluate', {
    expression: '({x:Math.round(window.__onetake.st.actor.x), cap:window.__onetake.st.captured, t:Math.round(window.__onetake.st.time)})',
    returnByValue: true
  });
  const av = autoState.result.value;
  ok('auto 画面已推进（演员出镜）', av && av.x > 900, 'actorX=' + (av && av.x));
  ok('auto 已抓拍首个名场面', av && av.cap >= 1, 'captured=' + (av && av.cap));
  await cdp.send('Target.closeTarget', { targetId: t2 });

  /* 7. 全程零异常 */
  const errs = [];
  for (const e of cdp.events) {
    if (e.method === 'Runtime.exceptionThrown') errs.push((e.params.exceptionDetails.exception && e.params.exceptionDetails.exception.description) || e.params.exceptionDetails.text);
    if (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error') errs.push(JSON.stringify(e.params.args).slice(0, 200));
    if (e.method === 'Log.entryAdded' && e.params.entry.level === 'error') errs.push(e.params.entry.text);
  }
  ok('全程零控制台异常', errs.length === 0, errs.slice(0, 2).join(' | '));

  console.log('\n结果: ' + PASS + ' 通过 / ' + FAIL + ' 失败');
  proc.kill();
  ws.close();
  if (FAIL > 0) process.exit(1);
})().catch(e => { console.error(e); process.exit(2); });
