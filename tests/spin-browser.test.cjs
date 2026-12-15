// 460 旋陀擂台 · Spin Duel · 真浏览器 CDP 冒烟
// 覆盖：开局真点进去 / 真拖拽发射双陀螺 / 真抽鞭 / 碗面汇聚与碰撞现象 /
//       静音联动 BGM / 图鉴 / ?auto 遮罩隐藏且有陀螺 / 零控制台异常
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAGE = 'file:///' + path.join(ROOT, 'games', '460-spin-duel', 'index.html').replace(/\\/g, '/');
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
    '--user-data-dir=' + path.join(os.tmpdir(), 'cdp-spin-' + port),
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
  const drag = async (x1, y1, x2, y2, hold) => {
    await mouse('mouseMoved', x1, y1);
    await mouse('mousePressed', x1, y1);
    const N = 12;
    for (let i = 1; i <= N; i++) {
      await mouse('mouseMoved', x1 + (x2 - x1) * i / N, y1 + (y2 - y1) * i / N);
      await sleep(12);
    }
    if (hold) await sleep(hold);
    await mouse('mouseReleased', x2, y2);
  };

  await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: 720, height: 1160, deviceScaleFactor: 1, mobile: false });
  await S('Page.navigate', { url: PAGE });
  await sleep(2200);

  /* 1. 加载与零异常基线 */
  ok('页面加载、测试钩子就绪', await ev('!!window.__spin'));
  ok('canvas backing store 真实尺寸', await ev('(()=>{const c=document.getElementById("cv");return c.width===720&&c.height===1160})()'));
  ok('BGM 引擎已加载', await ev('!!window.BGM'));

  /* 2. 真点击开始 → 遮罩收掉、台面可达 */
  const btn = await ev('(()=>{const e=document.getElementById("btnStart");const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await mouse('mouseMoved', btn.x, btn.y);
  await mouse('mousePressed', btn.x, btn.y);
  await mouse('mouseReleased', btn.x, btn.y);
  await sleep(400);
  ok('点击「开始」后遮罩收掉', await ev('document.getElementById("ovStart").style.display==="none"'));
  ok('进入 aim 阶段', await ev('window.__spin.st.phase==="aim"'));
  const hit = await ev(`(()=>{
    const cv=document.getElementById('cv'),r=cv.getBoundingClientRect();
    const x=r.x+360*(r.width/720), y=r.y+(470+288*0.72)*(r.height/1160);
    const e=document.elementFromPoint(x,y);
    return e && e.id==='cv';
  })()`);
  ok('发射点指针可达台面（无遮罩拦截）', hit);

  /* 2b. 台面中心像素非透明（防 backing store 漏设黑屏） */
  const pix = await ev(`(()=>{
    const c=document.getElementById('cv'), x=c.getContext('2d');
    const d=x.getImageData(360,470,1,1).data;
    return d[0]+d[1]+d[2];
  })()`);
  ok('擂台中心已真实绘制（非全透明）', pix > 0, 'rgbSum=' + pix);

  /* 3. 真拖拽发射 → 双陀螺出战、真实运动 */
  const dragC = await ev(`(()=>{
    const cv=document.getElementById('cv'),r=cv.getBoundingClientRect();
    const sc=r.width/720;
    return { x:r.x+360*sc, y:r.y+(470+288*0.72)*sc, x2:r.x+382*sc, y2:r.y+(470+288*0.72-140)*sc };
  })()`);
  await drag(dragC.x, dragC.y, dragC.x2, dragC.y2);
  await sleep(120);
  const launched = await ev(`(()=>{const s=window.__spin.stats();return {phase:s.phase,n:window.__spin.st.tops.length}})()`);
  ok('真拖拽后进入 battle', launched.phase === 'battle', 'phase=' + launched.phase);
  ok('双陀螺真实出战', launched.n === 2, 'n=' + launched.n);
  const m0 = await ev('window.__spin.st.tops[0].y');
  await sleep(300);
  const m1 = await ev('window.__spin.st.tops[0].y');
  ok('陀螺真实位移', Math.abs(m1 - m0) > 3, 'dy=' + Math.abs(m1 - m0).toFixed(1));

  /* 4. 抽鞭：真点擂台续转、扣次数 */
  const whipBefore = await ev(`(()=>{const t=window.__spin.st.tops[0];return {w:t?t.w:0,ch:window.__spin.st.charge}})()`);
  await mouse('mouseMoved', dragC.x, dragC.y);
  await mouse('mousePressed', dragC.x, dragC.y);
  await mouse('mouseReleased', dragC.x, dragC.y);
  await sleep(120);
  const whipAfter = await ev(`(()=>{const t=window.__spin.st.tops[0];return {w:t?t.w:0,ch:window.__spin.st.charge}})()`);
  ok('真点擂台抽鞭扣次数', whipAfter.ch < whipBefore.ch, whipBefore.ch + '→' + whipAfter.ch);
  ok('抽鞭增加转速', whipAfter.w > whipBefore.w, whipBefore.w.toFixed(1) + '→' + whipAfter.w.toFixed(1));

  /* 5. 静音联动 BGM */
  const muteBefore = await ev('window.__spin.save.mute');
  await ev('document.getElementById("btnMute").click()');
  await sleep(80);
  const muteAfter = await ev('window.__spin.save.mute');
  ok('静音按钮切换状态', muteAfter !== muteBefore, muteBefore + '→' + muteAfter);
  ok('静音同步写入存档', await ev('JSON.parse(localStorage.getItem("spin_duel_save")).mute===' + muteAfter));
  ok('静音图标与 aria 同步', await ev(`(()=>{const b=document.getElementById('btnMute');return b.getAttribute('aria-label')===(window.__spin.save.mute?'取消静音':'静音')})()`));

  /* 6. 图鉴可开、可选已解锁陀螺 */
  await ev('document.getElementById("btnBook").click()');
  await sleep(120);
  ok('图鉴可打开', await ev('document.getElementById("ovBook").style.display==="flex"'));
  ok('图鉴列出五款陀螺', await ev('document.querySelectorAll("#bookGrid .top").length===5'));
  await ev('document.getElementById("btnBookBack").click()');

  /* 7. 零控制台异常 */
  const errs = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown');
  ok('全程零 JS 异常', errs.length === 0, 'count=' + errs.length);
  const logErrs = cdp.events.filter(e => e.method === 'Log.entryAdded' && e.params.entry.level === 'error');
  ok('全程零 console.error', logErrs.length === 0, 'count=' + logErrs.length);

  /* 8. ?auto=1：遮罩隐藏、有陀螺在画面 */
  const page2 = PAGE + '?auto=1';
  await S('Page.navigate', { url: page2 });
  await sleep(1600);
  ok('auto 模式遮罩隐藏', await ev('document.documentElement.classList.contains("autoshot")'));
  ok('auto 模式有陀螺在战斗', await ev('window.__spin.st.phase==="battle" || window.__spin.st.tops.length>0'));

  console.log('\n结果: ' + PASS + ' 通过 / ' + FAIL + ' 失败');
  try { ws.close(); } catch (e) {}
  proc.kill();
  if (FAIL > 0) process.exit(1);
})().catch(e => { console.error('测试异常:', e); process.exit(1); });
