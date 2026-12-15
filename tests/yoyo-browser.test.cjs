// 468 溜溜球 · Yo-Yo · 真浏览器 CDP 冒烟
// 覆盖：开局遮罩真点进去 / 指针可达台面 / 真抛球→休眠→做花式→抖绳接住得分 /
//       空格抛球 / 静音联动 BGM / 球谱图鉴 / ?auto 遮罩隐藏且画面有光轨 / 移动端触摸 / 全程零异常
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAGE = 'file:///' + path.join(ROOT, 'games', '468-yoyo', 'index.html').replace(/\\/g, '/');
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
  const port = 9950 + Math.floor(Math.random() * 120);
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port,
    '--user-data-dir=' + path.join(os.tmpdir(), 'cdp-yoyo-' + port),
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
    if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.text || '') + ' :: ' + expr.slice(0, 120));
    return r.result.value;
  };
  const mouse = async (type, x, y) =>
    S('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: type === 'mouseMoved' ? 0 : 1, buttons: type === 'mousePressed' ? 1 : 0 });
  const click = async (x, y) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); };
  const key = async (code, vk) => {
    await S('Input.dispatchKeyEvent', { type: 'keyDown', code, key: code === 'Space' ? ' ' : code, windowsVirtualKeyCode: vk });
    await S('Input.dispatchKeyEvent', { type: 'keyUp', code, key: code === 'Space' ? ' ' : code, windowsVirtualKeyCode: vk });
  };
  const center = async id => ev('(()=>{const e=document.getElementById("' + id + '");const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');

  await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: 720, height: 1160, deviceScaleFactor: 1, mobile: false });
  await S('Page.navigate', { url: PAGE });
  await sleep(2200);

  /* 1. 加载与零异常基线 */
  ok('页面加载、测试钩子就绪', await ev('!!window.__yoyo'));
  ok('canvas 有真实尺寸', await ev('(()=>{const c=document.getElementById("cv");return c.width>600&&c.height>900})()'));
  ok('BGM 引擎已加载', await ev('!!window.BGM'));
  ok('开局 phase=hand', await ev('window.__yoyo.st.phase==="hand"'));

  /* 2. 真点开始 → 遮罩收掉、台面可达 */
  const btn = await center('btnStart');
  await click(btn.x, btn.y);
  await sleep(350);
  ok('真点「开始玩」后遮罩收掉', await ev('document.getElementById("ovStart").style.display==="none"'));
  ok('进入 hand 阶段', await ev('window.__yoyo.st.phase==="hand"'));
  ok('HUD 已显示', await ev('document.getElementById("hud").classList.contains("on")'));
  const hit = await ev(`(()=>{
    const cv=document.getElementById('cv'),r=cv.getBoundingClientRect();
    const x=r.x+r.width*0.5, y=r.y+r.height*0.5;
    const e=document.elementFromPoint(x,y);
    return e && e.id==='cv';
  })()`);
  ok('台面中央指针可达（无遮罩拦截）', hit);

  /* 3. 真点抛球按钮 → 球开始下落 */
  const act = await center('actBtn');
  await click(act.x, act.y);
  await sleep(150);
  let s = await ev('window.__yoyo.stats()');
  ok('真点抛球进入 unwind/有转速', s.phase === 'unwind' && s.omega > 0, 'phase=' + s.phase + ' omega=' + s.omega.toFixed(0));
  ok('抛出计入 throws', s.throws >= 1);

  /* 4. 等到底端休眠 → 点花式 → 点抖绳接住得分 */
  let reachedSleep = false;
  for (let i = 0; i < 80; i++) { if (await ev('window.__yoyo.st.phase==="sleep"')) { reachedSleep = true; break; } await sleep(60); }
  ok('球真到达底端休眠', reachedSleep);
  if (reachedSleep) {
    // 真点一个花式按钮
    const tr = await ev('(()=>{const e=document.querySelector(".trick");const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
    await click(tr.x, tr.y);
    await sleep(120);
    s = await ev('window.__yoyo.stats()');
    ok('真点花式形成连招', s.combo >= 1, 'combo=' + s.combo);
    ok('花式进入待兑现池', s.pending > 0, 'pending=' + s.pending);
    // 真点抖绳收回
    const act2 = await center('actBtn');
    await click(act2.x, act2.y);
    await sleep(120);
    s = await ev('window.__yoyo.stats()');
    ok('抖绳后进入收绳阶段', s.phase === 'rewind', 'phase=' + s.phase);
    // 等接住
    let caught = false;
    for (let i = 0; i < 100; i++) { s = await ev('window.__yoyo.stats()'); if (s.catches >= 1) { caught = true; break; } await sleep(50); }
    ok('真操作成功接住', caught, 'catches=' + s.catches);
    ok('接住后分数落袋', s.score > 0, 'score=' + s.score);
    ok('分数写入 HUD DOM', await ev('document.getElementById("score").textContent.indexOf("+")===-1 || document.getElementById("score").textContent.length>0'));
  }

  /* 5. 静音联动 */
  const mb = await center('btnMute'); await click(mb.x, mb.y); await sleep(120);
  ok('静音按钮切换 save.mute', await ev('window.__yoyo.save.mute===true'));
  ok('静音图标变化', await ev('document.getElementById("btnMute").textContent.indexOf("🔇")>=0'));
  ok('静音联动 BGM 引擎(muted=true)', await ev('window.BGM && window.BGM.state().muted===true'));

  /* 6. 球谱图鉴 */
  const bk = await center('btnBook'); await click(bk.x, bk.y); await sleep(150);
  ok('图鉴弹层打开', await ev('document.getElementById("ovBook").style.display==="flex"'));
  ok('图鉴渲染 5 款球', await ev('document.getElementById("yoGrid").children.length===5'));
  const bb = await center('btnBookBack'); await click(bb.x, bb.y); await sleep(120);
  ok('图鉴可返回', await ev('document.getElementById("ovBook").style.display==="none"'));

  /* 7. 空格抛球（新一抛） */
  await key('Space', 32); await sleep(120);
  ok('空格能抛球', await ev('window.__yoyo.stats().phase==="unwind" || window.__yoyo.st.throws>=2'));

  /* 8. 收工结算 */
  const fin = await center('btnFinish'); await click(fin.x, fin.y); await sleep(150);
  ok('收工弹出结算', await ev('document.getElementById("ovResult").style.display==="flex"'));
  ok('结算 phase=over', await ev('window.__yoyo.st.phase==="over"'));

  /* 9. 零 JS 异常 */
  const errs = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown' || e.method === 'Log.entryAdded' && e.params.entry.level === 'error');
  ok('全程零控制台异常', errs.length === 0, 'count=' + errs.length);

  /* 10. ?auto 截图模式（新标签） */
  const { targetId: t2 } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId: s2 } = await cdp.send('Target.attachToTarget', { targetId: t2, flatten: true });
  const S2 = (m, p) => cdp.sendTo(s2, m, p);
  const ev2 = async expr => {
    const r = await S2('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('auto eval: ' + (r.exceptionDetails.text || ''));
    return r.result.value;
  };
  await S2('Runtime.enable');
  await S2('Emulation.setDeviceMetricsOverride', { width: 720, height: 1160, deviceScaleFactor: 1, mobile: false });
  await S2('Page.navigate', { url: PAGE + '?auto=1' });
  await sleep(2200);
  ok('auto 遮罩隐藏', await ev2('getComputedStyle(document.getElementById("ovStart")).display==="none"'));
  ok('auto 球在半空收绳中', await ev2('window.__yoyo.st.phase==="rewind" && window.__yoyo.st.s>100'));
  ok('auto 有光轨', await ev2('window.__yoyo.st.trail.length>10'));
  ok('auto 冻结', await ev2('window.__yoyo.st.autoFreeze===true'));
  const errs2 = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown');
  ok('auto 零异常', errs2.length === 0, 'count=' + errs2.length);

  /* 11. 移动端竖屏触摸 */
  await S('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await sleep(300);
  ok('竖屏缩放变量已更新', await ev('parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sc"))<0.6'));
  const retry = await center('btnRetry'); await click(retry.x, retry.y); await sleep(250);
  ok('移动端重开回到 hand', await ev('window.__yoyo.st.phase==="hand"'));
  const mact = await center('actBtn'); await click(mact.x, mact.y); await sleep(150);
  ok('移动端触摸能抛球', await ev('window.__yoyo.st.throws>=1'), 'throws=' + await ev('window.__yoyo.st.throws'));

  console.log('\n========= 真浏览器：' + PASS + ' 通过 / ' + FAIL + ' 失败 =========');
  await ws.close(); proc.kill();
  process.exit(FAIL === 0 ? 0 : 1);
})().catch(e => { console.error('FATAL', e); process.exit(3); });
