// 462 抓子儿 · Pebble Catch · 真浏览器 CDP 冒烟
// 覆盖：真点开始 → 遮罩消失 → 指针可达 → 真蓄力抛 → 真点抓子 → 真点接住 →
//       静音联动 → 图鉴 → 移动真触摸 → auto=1 真画面 → 双端零异常
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAGE = 'file:///' + path.join(ROOT, 'games', '462-pebble-catch', 'index.html').replace(/\\/g, '/');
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
  const port = 10000 + Math.floor(Math.random() * 300);
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port,
    '--user-data-dir=' + path.join(os.tmpdir(), 'cdp-pebble-' + port),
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
  const logicalPoint = async (lx, ly) => ev(`(()=>{const c=document.getElementById('cv'),r=c.getBoundingClientRect();return {x:r.left+${lx}*(r.width/720),y:r.top+${ly}*(r.height/1160)}})()`);

  await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: 720, height: 1160, deviceScaleFactor: 1, mobile: false });
  await S('Page.navigate', { url: PAGE });
  await sleep(2000);

  /* 1. 加载与零异常基线 */
  ok('页面加载、测试钩子就绪', await ev('!!window.__pebble'));
  ok('canvas backing store 真实尺寸', await ev('(()=>{const c=document.getElementById("cv");return c.width===720&&c.height===1160})()'));
  ok('BGM 引擎已加载', await ev('!!window.BGM'));
  const pix = await ev(`(()=>{const c=document.getElementById('cv'),x=c.getContext('2d');const d=x.getImageData(360,690,1,1).data;return d[0]+d[1]+d[2]})()`);
  ok('粉笔圈背景已真实绘制（非全透明）', pix > 0, 'rgbSum=' + pix);

  /* 2. 真点开始 → 遮罩消失、台面可达 */
  const btn = await ev('(()=>{const e=document.getElementById("btnStart"),r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await click(btn.x, btn.y);
  await sleep(300);
  ok('真点开始后遮罩收掉', await ev('document.getElementById("ovStart").style.display==="none"'));
  ok('进入 play 阶段', await ev('window.__pebble.st.phase==="play"'));
  const hitPoint = await logicalPoint(360, 690);
  ok('台面指针可达（无遮罩拦截）', await ev(`(()=>{const p=${JSON.stringify(hitPoint)};const e=document.elementFromPoint(p.x,p.y);return e&&e.id==='cv'})()`));

  /* 3. 真蓄力抛 + 真点抓子 + 真点接住：完整一抛 */
  // 真按住蓄力松手抛出
  const tossPoint = await logicalPoint(360, 1010);
  await mouse('mouseMoved', tossPoint.x, tossPoint.y);
  await mouse('mousePressed', tossPoint.x, tossPoint.y);
  await sleep(60);
  ok('真按住进入蓄力', await ev('window.__pebble.st.holdT>=0 && window.__pebble.st.power>0'));
  await mouse('mouseReleased', tossPoint.x, tossPoint.y);
  await sleep(40);
  ok('真松手抛出母石', await ev('window.__pebble.st.mother.active===true'));

  // 强制满力抛（真输入已验证链路），把母石安置在可抓高区，真点石子抓起
  await ev(`(()=>{const a=window.__pebble,s=a.st,C=a.CONST;
    s.mother.active=true;s.mother.resolved=false;s.mother.x=C.CX;s.mother.y=520;
    s.mother.vx=0;s.mother.vy=-100;s.hand.reachT=0;return true})()`);
  const s0 = await ev('(()=>{const s=window.__pebble.st.stones[0];return {x:s.x,y:s.y}})()');
  const stonePoint = await logicalPoint(s0.x, s0.y);
  const beforeGrab = await ev('window.__pebble.st.collected');
  await click(stonePoint.x, stonePoint.y);
  await sleep(80);
  ok('真点石子抓起（collected 增加）', await ev('window.__pebble.st.collected') > beforeGrab,
    'collected=' + await ev('window.__pebble.st.collected'));

  // 把母石安置到接球区，真点一下接住
  await ev(`(()=>{const a=window.__pebble,s=a.st,C=a.CONST;
    s.mother.active=true;s.mother.resolved=false;s.mother.x=C.CX;s.mother.y=C.HAND_Y-30;
    s.mother.vx=0;s.mother.vy=300;return true})()`);
  const catchPoint = await logicalPoint(360, 990);
  await click(catchPoint.x, catchPoint.y);
  await sleep(80);
  const afterCatch = await ev('window.__pebble.stats()');
  ok('真点接住母石（本抛结算）', afterCatch.tosses === 1, 'tosses=' + afterCatch.tosses);
  ok('本抛有真实得分', afterCatch.score > 0, 'score=' + afterCatch.score);

  /* 4. 静音按钮联动 BGM 与存档 */
  const muteBefore = await ev('window.__pebble.save.mute');
  await ev('document.getElementById("btnMute").click()');
  await sleep(100);
  const muteAfter = await ev('window.__pebble.save.mute');
  ok('静音按钮切换状态', muteAfter !== muteBefore, muteBefore + '→' + muteAfter);
  ok('静音同步写入存档', await ev('JSON.parse(localStorage.getItem("pebble_catch_v1")).mute===' + muteAfter));
  ok('静音图标与 aria 同步', await ev(`(()=>{const b=document.getElementById('btnMute');return b.getAttribute('aria-label')===(window.__pebble.save.mute?'取消静音':'静音')})()`));

  /* 5. 图鉴可开可选 */
  await ev('document.getElementById("btnBook").click()');
  await sleep(120);
  ok('图鉴可打开', await ev('document.getElementById("ovBook").style.display==="flex"'));
  ok('图鉴列出五种石子', await ev('document.querySelectorAll("#bookGrid .pebble").length===5'));
  await ev('document.getElementById("btnBookBack").click()');
  await sleep(100);
  ok('返回后回到局内', await ev('document.getElementById("ovBook").style.display==="none" && window.__pebble.st.phase==="play"'));

  /* 6. 零异常 */
  const errs = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown');
  ok('桌面端全程零 JS 异常', errs.length === 0, 'count=' + errs.length);
  const logErrs = cdp.events.filter(e => e.method === 'Log.entryAdded' && e.params.entry.level === 'error');
  ok('桌面端全程零 console.error', logErrs.length === 0, 'count=' + logErrs.length);

  /* 7. 移动端真触摸 */
  await S('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await S('Page.navigate', { url: PAGE });
  await sleep(1800);
  const mBtn = await ev('(()=>{const e=document.getElementById("btnStart"),r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await click(mBtn.x, mBtn.y);
  await sleep(250);
  ok('移动端真点开始', await ev('window.__pebble.st.phase==="play" && document.getElementById("ovStart").style.display==="none"'));
  await ev(`(()=>{const a=window.__pebble,s=a.st,C=a.CONST;
    s.mother.active=false;s.mother.resolved=false;s.holdT=-1;return true})()`);
  const mp = await logicalPoint(360, 1010);
  await S('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: mp.x, y: mp.y, id: 1 }] });
  await sleep(90);
  await S('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(80);
  ok('移动端真触摸能抛出', await ev('window.__pebble.st.mother.active===true'));
  ok('移动端无横向溢出', await ev('document.documentElement.scrollWidth<=window.innerWidth+1'));

  /* 8. auto=1 截图模式 */
  await S('Emulation.setDeviceMetricsOverride', { width: 720, height: 1160, deviceScaleFactor: 1, mobile: false });
  await S('Page.navigate', { url: PAGE + '?auto=1' });
  await sleep(1700);
  ok('auto 模式遮罩隐藏', await ev('document.documentElement.classList.contains("autoshot")'));
  ok('auto 模式母石在空中且已抓子得分', await ev('(()=>{const a=window.__pebble;return a.st.mother.active && a.st.mother.y<940 && a.st.collected>0 && a.st.score>0})()'));
  const autoPix = await ev(`(()=>{const c=document.getElementById('cv'),x=c.getContext('2d');const d=x.getImageData(360,690,1,1).data;return d[0]+d[1]+d[2]})()`);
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
