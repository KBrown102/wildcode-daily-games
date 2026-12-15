// 463 竹蜻蜓 · Bamboo Copter · 真浏览器 CDP 冒烟
// 覆盖：真点开始 → 遮罩消失 → 指针可达 → 真拖拽搓动起飞 → 真移动指针带倾角 →
//       静音联动 → 图鉴 → 移动真触摸搓动 → auto=1 真画面 → 双端零异常
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAGE = 'file:///' + path.join(ROOT, 'games', '463-bamboo-copter', 'index.html').replace(/\\/g, '/');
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
  const port = 10300 + Math.floor(Math.random() * 300);
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port,
    '--user-data-dir=' + path.join(os.tmpdir(), 'cdp-copter-' + port),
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
  const mouse = async (type, x, y, buttons) =>
    S('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: type === 'mouseMoved' ? 0 : 1, buttons: buttons === undefined ? (type === 'mousePressed' ? 1 : 0) : buttons });
  const click = async (x, y) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); };
  const logicalPoint = async (lx, ly) => ev(`(()=>{const c=document.getElementById('cv'),r=c.getBoundingClientRect();return {x:r.left+${lx}*(r.width/720),y:r.top+${ly}*(r.height/1160)}})()`);
  const startButton = async () => ev('(()=>{const e=document.getElementById("btnStart"),r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');

  await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: 720, height: 1160, deviceScaleFactor: 1, mobile: false });
  await S('Page.navigate', { url: PAGE });
  await sleep(2000);

  /* 1. 加载与零异常基线 */
  ok('页面加载、测试钩子就绪', await ev('!!window.__copter'));
  ok('canvas backing store 真实尺寸', await ev('(()=>{const c=document.getElementById("cv");return c.width===720&&c.height===1160})()'));
  ok('BGM 引擎已加载', await ev('!!window.BGM'));
  const pix = await ev(`(()=>{const c=document.getElementById('cv'),x=c.getContext('2d');const d=x.getImageData(360,700,1,1).data;return d[0]+d[1]+d[2]})()`);
  ok('背景已真实绘制（非全透明）', pix > 0, 'rgbSum=' + pix);

  /* 2. 真点开始 → 遮罩消失、台面可达 */
  const btn = await startButton();
  await click(btn.x, btn.y);
  await sleep(300);
  ok('真点开始后遮罩收掉', await ev('document.getElementById("ovStart").style.display==="none"'));
  ok('进入 play 阶段', await ev('window.__copter.st.phase==="play"'));
  const hitPoint = await logicalPoint(360, 700);
  ok('台面指针可达（无遮罩拦截）', await ev(`(()=>{const p=${JSON.stringify(hitPoint)};const e=document.elementFromPoint(p.x,p.y);return e&&e.id==='cv'})()`));

  /* 3. 真拖拽搓动 → 松手起飞 */
  const p1 = await logicalPoint(140, 1000), p2 = await logicalPoint(400, 1000),
        p3 = await logicalPoint(160, 1000), p4 = await logicalPoint(430, 1000);
  await mouse('mouseMoved', p1.x, p1.y);
  await mouse('mousePressed', p1.x, p1.y, 1);
  for (const p of [p2, p3, p4]) { await mouse('mouseMoved', p.x, p.y, 1); await sleep(35); }
  const spinBefore = await ev('window.__copter.st.spin');
  ok('真拖拽把转速搓过起飞线', spinBefore >= 46, 'spin=' + spinBefore.toFixed(1));
  await mouse('mouseReleased', p4.x, p4.y, 0);
  await sleep(80);
  const launched = await ev('window.__copter.stats()');
  ok('真松手起飞', launched.mode === 'fly' && launched.attempts === 1, JSON.stringify({mode:launched.mode,attempts:launched.attempts}));
  await sleep(500);
  const flying = await ev('window.__copter.stats()');
  ok('起飞后真的爬升（高度>0）', flying.height > 20, 'height=' + flying.height.toFixed(0));
  ok('飞行时间推进', flying.flightT > 0.25, 't=' + flying.flightT.toFixed(2));

  /* 4. 真移动指针带倾角 */
  const tiltPoint = await logicalPoint(600, 620);
  await mouse('mouseMoved', tiltPoint.x, tiltPoint.y, 0);
  await sleep(260);
  const tilt = await ev('window.__copter.st.tilt');
  ok('真移动指针能带出右倾角', tilt > 0.05, 'tilt=' + tilt.toFixed(3));
  const vx = await ev('window.__copter.st.copter.vx');
  ok('倾角带来真实横向速度', vx > 10, 'vx=' + vx.toFixed(1));

  /* 5. 纸铃计分钩子与即时反馈 */
  const scoreBefore = await ev('window.__copter.st.score');
  await ev('window.__copter.checkRings(300,825,300,825)');
  ok('穿过纸铃有真实加分', await ev('window.__copter.st.score') > scoreBefore);
  ok('得分字幕真的亮起', await ev('document.getElementById("banner").classList.contains("show")'));

  /* 6. 静音按钮联动 BGM 与存档 */
  const muteBefore = await ev('window.__copter.save.mute');
  await ev('document.getElementById("btnMute").click()');
  await sleep(100);
  const muteAfter = await ev('window.__copter.save.mute');
  ok('静音按钮切换状态', muteAfter !== muteBefore, muteBefore + '→' + muteAfter);
  ok('静音同步写入存档', await ev('JSON.parse(localStorage.getItem("bamboo_copter_v1")).mute===' + muteAfter));
  ok('静音图标与 aria 同步', await ev(`(()=>{const b=document.getElementById('btnMute');return b.getAttribute('aria-label')===(window.__copter.save.mute?'取消静音':'静音')})()`));

  /* 7. 图鉴可开可选 */
  await ev('document.getElementById("btnBook").click()');
  await sleep(120);
  ok('图鉴可打开', await ev('document.getElementById("ovBook").style.display==="flex"'));
  ok('图鉴列出五种竹料', await ev('document.querySelectorAll("#bookGrid .copter").length===5'));
  await ev('document.getElementById("btnBookBack").click()');
  await sleep(100);
  ok('返回后回到局内', await ev('document.getElementById("ovBook").style.display==="none" && window.__copter.st.phase==="play"'));

  /* 8. 零异常 */
  const errs = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown');
  ok('桌面端全程零 JS 异常', errs.length === 0, 'count=' + errs.length);
  const logErrs = cdp.events.filter(e => e.method === 'Log.entryAdded' && e.params.entry.level === 'error');
  ok('桌面端全程零 console.error', logErrs.length === 0, 'count=' + logErrs.length);

  /* 9. 移动端真触摸搓动 */
  await S('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await S('Page.navigate', { url: PAGE });
  await sleep(1800);
  const mBtn = await startButton();
  await click(mBtn.x, mBtn.y);
  await sleep(250);
  ok('移动端真点开始', await ev('window.__copter.st.phase==="play" && document.getElementById("ovStart").style.display==="none"'));
  const t1 = await logicalPoint(120, 1000), t2 = await logicalPoint(420, 1000),
        t3 = await logicalPoint(140, 1000), t4 = await logicalPoint(440, 1000);
  await S('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: t1.x, y: t1.y, id: 1 }] });
  for (const p of [t2, t3, t4]) { await S('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: p.x, y: p.y, id: 1 }] }); await sleep(40); }
  await S('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(100);
  ok('移动端真触摸搓动能起飞', await ev('window.__copter.st.mode==="fly"'));
  ok('移动端无横向溢出', await ev('document.documentElement.scrollWidth<=window.innerWidth+1'));

  /* 10. auto=1 截图模式 */
  await S('Emulation.setDeviceMetricsOverride', { width: 720, height: 1160, deviceScaleFactor: 1, mobile: false });
  await S('Page.navigate', { url: PAGE + '?auto=1' });
  await sleep(1700);
  ok('auto 模式遮罩隐藏', await ev('document.documentElement.classList.contains("autoshot")'));
  ok('auto 模式竹蜻蜓在空中且已有得分', await ev('(()=>{const a=window.__copter;return a.st.mode==="fly" && a.st.copter.y<700 && a.st.rings===2 && a.st.score>0})()'));
  const autoPix = await ev(`(()=>{const c=document.getElementById('cv'),x=c.getContext('2d');const d=x.getImageData(360,700,1,1).data;return d[0]+d[1]+d[2]})()`);
  ok('auto 模式画面非空白', autoPix > 0, 'rgbSum=' + autoPix);
  const errs2 = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown');
  const logErrs2 = cdp.events.filter(e => e.method === 'Log.entryAdded' && e.params.entry.level === 'error');
  ok('全链路零 JS 异常', errs2.length === 0, 'count=' + errs2.length);
  ok('全链路零 console.error', logErrs2.length === 0, 'count=' + logErrs2.length);

  console.log('\n结果: ' + PASS + ' 通过 / ' + FAIL + ' 失败');
  try { ws.close(); } catch (e) {}
  proc.kill();
  if (FAIL > 0) process.exit(1);
})().catch(e => { console.error('测试异常:', e); process.exit(1); });
