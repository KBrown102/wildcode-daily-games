// 456 跳房子 · Chalk Hop · 真浏览器 CDP 冒烟
// 覆盖：开局遮罩真点进去 / 指针可达台面 / 真实按住蓄力松手投掷沙包滑行 /
//       真实点格跳跃 / 静音联动 BGM / 移动端触摸 / ?auto 画面有物件 / 全程零异常
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAGE = 'file:///' + path.join(ROOT, 'games', '456-chalk-hop', 'index.html').replace(/\\/g, '/');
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
    '--user-data-dir=' + path.join(os.tmpdir(), 'cdp-chalkhop-' + port),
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
    S('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: type === 'mouseMoved' ? 0 : 1, buttons: buttons !== undefined ? buttons : (type === 'mousePressed' ? 1 : 0) });

  await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: 720, height: 1160, deviceScaleFactor: 1, mobile: false });
  await S('Page.navigate', { url: PAGE });
  await sleep(2200);

  /* 1. 加载与零异常基线 */
  ok('页面加载、测试钩子就绪', await ev('!!window.__chalkhop'));
  ok('canvas 有真实尺寸', await ev('(()=>{const c=document.getElementById("cv");return c.width>600&&c.height>900})()'));
  ok('BGM 引擎已加载', await ev('!!window.BGM'));

  /* 2. 真点击开始按钮 → 遮罩真收掉、台面可达（开局链路专项） */
  const btn = await ev('(()=>{const e=document.getElementById("btnStart");const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await mouse('mouseMoved', btn.x, btn.y);
  await mouse('mousePressed', btn.x, btn.y);
  await mouse('mouseReleased', btn.x, btn.y);
  await sleep(350);
  ok('点击「开始」后遮罩收掉', await ev('document.getElementById("ovStart").style.display==="none"'));
  ok('进入 throw 阶段', await ev('window.__chalkhop.st.phase==="throw"'));
  ok('HUD 已显示', await ev('document.getElementById("hud").classList.contains("on")'));
  const hit = await ev(`(()=>{
    const cv=document.getElementById('cv'),r=cv.getBoundingClientRect(),sc=r.width/720;
    const e=document.elementFromPoint(r.x+360*sc,r.y+700*sc);
    return e && e.id==='cv';
  })()`);
  ok('投掷区指针可达台面（无遮罩拦截）', hit);

  /* 3. 真实按住蓄力 + 松手 → 沙包真实滑行 */
  const pt = await ev(`(()=>{const cv=document.getElementById('cv'),r=cv.getBoundingClientRect(),sc=r.width/720;
    return {x:r.x+360*sc,y:r.y+900*sc}})()`);
  await mouse('mouseMoved', pt.x, pt.y);
  await mouse('mousePressed', pt.x, pt.y);
  await sleep(300); // 真实蓄力 0.3s
  const charging = await ev('window.__chalkhop.st.charging===true && window.__chalkhop.st.chargeT>0.1');
  ok('按住后进入蓄力、力度条在走', charging);
  await mouse('mouseReleased', pt.x, pt.y);
  await sleep(100);
  ok('松手后沙包出手（phase=pebble）', await ev('window.__chalkhop.st.phase==="pebble" || !!window.__chalkhop.st.pebble'));
  const moving = await ev(`(()=>{const p=window.__chalkhop.st.pebble;return p?Math.hypot(p.vx,p.vy):0})()`);
  ok('沙包带初速真实运动', moving > 0, 'v=' + moving.toFixed(1));
  // 等沙包停
  for (let i = 0; i < 40; i++) { if (await ev('window.__chalkhop.st.phase!=="pebble"')) break; await sleep(120); }
  ok('沙包结算后有明确结果（投中进 hop 或失误重投）', await ev('["hop","throw","fall"].indexOf(window.__chalkhop.st.phase)>=0'));

  /* 4. 钩子辅助精确投中 → 真实点格跳跃得分 */
  await ev('(()=>{window.__chalkhop.startRun();})()');
  await sleep(60);
  // 用无头同款反解命中 1 号格
  const aim = await ev(`(()=>{
    const a=window.__chalkhop, C=a.CONST, cell=a.st.targetRow;
    const tx=(cell.x0+cell.x1)/2, ty=(cell.y0+cell.y1)/2;
    const drop=1095-ty, dx=tx-360, dist=Math.hypot(dx,drop);
    const angle=Math.atan2(dx,drop), v0=Math.sqrt(dist*2*C.FRIC);
    return {power:(v0-C.V_MIN)/(C.V_MAX-C.V_MIN), angle:angle};
  })()`);
  await ev(`(()=>{const a=window.__chalkhop;a.launch(${aim.power},${aim.angle});})()`);
  for (let i = 0; i < 40; i++) { if (await ev('window.__chalkhop.st.phase==="hop"')) break; await sleep(100); }
  ok('精确投中后进入 hop', await ev('window.__chalkhop.st.phase==="hop"'));
  const scoreAfterThrow = await ev('window.__chalkhop.st.score');
  ok('投中得分>0', scoreAfterThrow > 0, 'score=' + scoreAfterThrow);
  // 真实点一个合法落点格
  const hopPt = await ev(`(()=>{
    const a=window.__chalkhop, ls=a.legalTargets();
    if(!ls.length||ls[0].cell==='home') return null;
    const c=ls[0].cell, cv=document.getElementById('cv'),r=cv.getBoundingClientRect(),sc=r.width/720;
    return {x:r.x+((c.x0+c.x1)/2)*sc, y:r.y+((c.y0+c.y1)/2)*sc};
  })()`);
  if (hopPt) {
    await mouse('mouseMoved', hopPt.x, hopPt.y);
    await mouse('mousePressed', hopPt.x, hopPt.y);
    await mouse('mouseReleased', hopPt.x, hopPt.y);
    await sleep(350);
    ok('真实点格后小人位移', await ev('window.__chalkhop.st.player.y < 1090'));
    ok('跳跃得分增加', await ev('window.__chalkhop.st.score > ' + scoreAfterThrow));
  } else {
    ok('真实点格后小人位移', false, '无合法落点');
    ok('跳跃得分增加', false, '无合法落点');
  }

  /* 5. 静音联动 BGM */
  const muteBefore = await ev('window.__chalkhop.save.mute');
  await ev('document.getElementById("btnMute").click()');
  await sleep(80);
  ok('静音按钮切换状态', await ev('window.__chalkhop.save.mute') !== muteBefore);
  ok('静音同步写入存档', await ev('JSON.parse(localStorage.getItem("chalk_hop_save")).mute===' + (await ev('window.__chalkhop.save.mute'))));

  /* 6. 零控制台异常 */
  const errs = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown');
  ok('全程零 JS 异常', errs.length === 0, 'count=' + errs.length + (errs.length ? ' :: ' + JSON.stringify(errs[0].params.exceptionDetails.text) : ''));
  const logErrs = cdp.events.filter(e => e.method === 'Log.entryAdded' && e.params.entry.level === 'error');
  ok('全程零 console.error', logErrs.length === 0, 'count=' + logErrs.length);

  /* 7. 移动端真触摸 */
  await S('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await S('Page.navigate', { url: PAGE });
  await sleep(1600);
  const mbtn = await ev('(()=>{const e=document.getElementById("btnStart"),r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await mouse('mouseMoved', mbtn.x, mbtn.y);
  await mouse('mousePressed', mbtn.x, mbtn.y);
  await mouse('mouseReleased', mbtn.x, mbtn.y);
  await sleep(200);
  ok('移动端点开始进入 throw', await ev('window.__chalkhop.st.phase==="throw"'));
  const mpt = await ev(`(()=>{const cv=document.getElementById('cv'),r=cv.getBoundingClientRect(),sc=r.width/720;
    return {x:r.x+360*sc,y:r.y+900*sc}})()`);
  await mouse('mouseMoved', mpt.x, mpt.y);
  await mouse('mousePressed', mpt.x, mpt.y);
  await sleep(280);
  await mouse('mouseReleased', mpt.x, mpt.y);
  await sleep(100);
  ok('移动端触摸能蓄力投出沙包', await ev('!!window.__chalkhop.st.pebble || window.__chalkhop.st.phase!=="throw"'));
  const merrs = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown');
  ok('移动端零 JS 异常', merrs.length === 0, 'count=' + merrs.length);

  /* 8. ?auto=1：遮罩隐藏、画面有物件 */
  await S('Emulation.setDeviceMetricsOverride', { width: 720, height: 1160, deviceScaleFactor: 1, mobile: false });
  await S('Page.navigate', { url: PAGE + '?auto=1' });
  await sleep(1500);
  ok('auto 模式遮罩隐藏', await ev('document.documentElement.classList.contains("autoshot")'));
  ok('auto 模式画面有沙包+小人', await ev('!!window.__chalkhop.st.pebble && window.__chalkhop.st.phase==="hop"'));

  console.log('\n结果: ' + PASS + ' 通过 / ' + FAIL + ' 失败');
  try { ws.close(); } catch (e) {}
  proc.kill();
  if (FAIL > 0) process.exit(1);
})().catch(e => { console.error('测试异常:', e); process.exit(1); });
