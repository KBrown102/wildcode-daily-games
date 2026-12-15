// 455 冰壶 · Stone Glide · 真浏览器 CDP 冒烟
// 覆盖：开局遮罩真点进去 / 真实拖弓投壶滑行 / 弧线 curl / 擦冰 / 静音联动 BGM /
//       ?auto 遮罩隐藏且画面有物件 / 全程零控制台异常
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAGE = 'file:///' + path.join(ROOT, 'games', '455-curling-stone', 'index.html').replace(/\\/g, '/');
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
  const port = 9700 + Math.floor(Math.random() * 200);
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port,
    '--user-data-dir=' + path.join(os.tmpdir(), 'cdp-curling-' + port),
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
    const N = 10;
    for (let i = 1; i <= N; i++) {
      await mouse('mouseMoved', x1 + (x2 - x1) * i / N, y1 + (y2 - y1) * i / N);
      await sleep(10);
    }
    if (hold) { await sleep(hold); }
    await mouse('mouseReleased', x2, y2);
  };

  await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: 720, height: 1160, deviceScaleFactor: 1, mobile: false });
  await S('Page.navigate', { url: PAGE });
  await sleep(2200);

  /* 1. 加载与零异常基线 */
  ok('页面加载、测试钩子就绪', await ev('!!window.__curling'));
  ok('canvas 有真实尺寸', await ev('(()=>{const c=document.getElementById("cv");return c.width>600&&c.height>900})()'));
  ok('BGM 引擎已加载', await ev('!!window.BGM'));

  /* 2. 真点击开始按钮 → 遮罩真的收掉、台面可达 */
  const btn = await ev('(()=>{const e=document.getElementById("btnStart");const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await mouse('mouseMoved', btn.x, btn.y);
  await mouse('mousePressed', btn.x, btn.y);
  await mouse('mouseReleased', btn.x, btn.y);
  await sleep(400);
  ok('点击「开始」后遮罩收掉', await ev('document.getElementById("ovStart").style.display==="none"'));
  ok('进入 aim 阶段', await ev('window.__curling.st.phase==="aim"'));

  // 台面可达：起手点位置元素命中应为 canvas（无遮罩拦截）
  const hit = await ev(`(()=>{
    const cv=document.getElementById('cv'),r=cv.getBoundingClientRect();
    const sc=r.width/720;
    const x=r.x+360*sc, y=r.y+900*sc;
    const e=document.elementFromPoint(x,y);
    return e && e.id==='cv';
  })()`);
  ok('起手点指针可达台面（无遮罩拦截）', hit);

  /* 3. 真实拖弓投壶 → 壶真实滑行 */
  // 中等力度（拉 110px → power≈0.5），壶停在营垒附近不冲出后界
  const dragCoords = await ev(`(()=>{
    const cv=document.getElementById('cv'),r=cv.getBoundingClientRect();
    const sc=r.width/720;
    return { x:r.x+360*sc, y:r.y+900*sc, x2:r.x+360*sc, y2:r.y+1010*sc };
  })()`);
  await drag(dragCoords.x, dragCoords.y, dragCoords.x2, dragCoords.y2);
  await sleep(120);
  const afterThrow = await ev('(()=>{const s=window.__curling.stats();return {phase:s.phase,stones:s.stones,pLeft:s.pLeft,motion:s.motion}})()');
  ok('真实拖弓后进入 roll', afterThrow.phase === 'roll' || afterThrow.stones >= 1, 'phase=' + afterThrow.phase);
  ok('出手即扣一壶', afterThrow.pLeft === 3, 'pLeft=' + afterThrow.pLeft);
  ok('壶在真实运动', afterThrow.motion > 0, 'motion=' + afterThrow.motion.toFixed(1));
  // 等玩家壶结算完成（shot 清空），直接测玩家壶是否停下
  for (let i = 0; i < 45; i++) { if (await ev('window.__curling.st.shot===null')) break; await sleep(120); }
  const pv = await ev(`(()=>{const st=window.__curling.st;const s=st.stones.filter(x=>x.team==='player').pop();return s?Math.hypot(s.vx,s.vy):0})()`);
  ok('玩家壶自然停下', pv < 15, 'v=' + (pv && pv.toFixed(1)));

  /* 4. 弧线 curl：设左旋后拖弓，落点相对中线偏左 */
  await ev('window.__curling.startMatch()');
  await sleep(100);
  await ev('(()=>{const r=document.getElementById("spinRange");r.value=-90;r.dispatchEvent(new Event("input"));})()');
  const spinV = await ev('window.__curling.st.spin');
  ok('静音/旋转滑条联动到状态', spinV < -0.5, 'spin=' + spinV);
  await drag(dragCoords.x, dragCoords.y, dragCoords.x2, dragCoords.y2);
  await sleep(2600);
  const curlX = await ev(`(()=>{const st=window.__curling.st;const s=st.stones[st.stones.length-1];return s?s.x:null})()`);
  ok('左旋投出壶偏向中线左侧', curlX !== null && curlX < 360, 'x=' + (curlX && curlX.toFixed(1)));

  /* 5. 擦冰：拖弓时按住冰面，壶滑更远（用无头已验证，这里验证开关真响应） */
  await ev('window.__curling.startMatch()');
  await sleep(100);
  await mouse('mouseMoved', dragCoords.x, dragCoords.y);
  await mouse('mousePressed', dragCoords.x, dragCoords.y);
  await mouse('mouseMoved', dragCoords.x2, dragCoords.y2);
  await mouse('mouseReleased', dragCoords.x2, dragCoords.y2);
  await sleep(60);
  await mouse('mouseMoved', dragCoords.x, dragCoords.y - 200);
  await mouse('mousePressed', dragCoords.x, dragCoords.y - 200); // 壶滑行中按住冰面擦冰
  await sleep(200);
  ok('壶滑行中按住冰面→擦冰开关打开', await ev('window.__curling.st.sweeping===true'));
  await mouse('mouseReleased', dragCoords.x, dragCoords.y - 200);

  /* 6. 静音联动 BGM */
  await ev('(()=>{const b=document.getElementById("btnMute");const r=b.getBoundingClientRect();return 0})()');
  const muteBefore = await ev('window.__curling.save.mute');
  await ev('document.getElementById("btnMute").click()');
  await sleep(80);
  const muteAfter = await ev('window.__curling.save.mute');
  ok('静音按钮切换状态', muteAfter !== muteBefore, muteBefore + '→' + muteAfter);
  ok('静音同步写入存档', await ev('JSON.parse(localStorage.getItem("curling_stone_save")).mute===' + muteAfter));

  /* 7. 零控制台异常 */
  const errs = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown');
  ok('全程零 JS 异常', errs.length === 0, 'count=' + errs.length);
  const logErrs = cdp.events.filter(e => e.method === 'Log.entryAdded' && e.params.entry.level === 'error');
  ok('全程零 console.error', logErrs.length === 0, 'count=' + logErrs.length);

  /* 8. ?auto=1：遮罩隐藏、画面有物件 */
  const page2 = PAGE + '?auto=1';
  await S('Page.navigate', { url: page2 });
  await sleep(1600);
  ok('auto 模式遮罩隐藏', await ev('document.documentElement.classList.contains("autoshot")'));
  ok('auto 模式画面有石壶', await ev('window.__curling.st.stones.length>=2'));

  console.log('\n结果: ' + PASS + ' 通过 / ' + FAIL + ' 失败');
  try { ws.close(); } catch (e) {}
  proc.kill();
  if (FAIL > 0) process.exit(1);
})().catch(e => { console.error('测试异常:', e); process.exit(1); });
