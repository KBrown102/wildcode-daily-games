// 458 跳皮筋 · Rubber Band Hop · 真浏览器 CDP 冒烟
// 覆盖：开局遮罩真点进去 / 指针可达台面 / 真踩点跳跃得分 / 静音联动 BGM /
//       花式图鉴 / ?auto 遮罩隐藏且有跳跃演出 / 全程零控制台异常
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAGE = 'file:///' + path.join(ROOT, 'games', '458-rubber-band', 'index.html').replace(/\\/g, '/');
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
  const port = 9800 + Math.floor(Math.random() * 200);
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port,
    '--user-data-dir=' + path.join(os.tmpdir(), 'cdp-rubber-' + port),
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

  await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: 720, height: 1160, deviceScaleFactor: 1, mobile: false });
  await S('Page.navigate', { url: PAGE });
  await sleep(2200);

  /* 1. 加载与零异常基线 */
  ok('页面加载、测试钩子就绪', await ev('!!window.__rubber'));
  ok('canvas 有真实尺寸', await ev('(()=>{const c=document.getElementById("cv");return c.width>600&&c.height>900})()'));
  ok('BGM 引擎已加载', await ev('!!window.BGM'));
  ok('开局遮罩初始可见', await ev('document.getElementById("ovStart").style.display!=="none"'));

  /* 2. 真点击开始 → 遮罩收掉、台面可达 */
  const btn = await ev('(()=>{const e=document.getElementById("btnStart");const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await mouse('mouseMoved', btn.x, btn.y);
  await mouse('mousePressed', btn.x, btn.y);
  await mouse('mouseReleased', btn.x, btn.y);
  await sleep(400);
  ok('点击「开始」后遮罩收掉', await ev('document.getElementById("ovStart").style.display==="none"'));
  ok('进入 play 阶段', await ev('window.__rubber.st.mode==="play"'));
  ok('HUD 已显示', await ev('document.getElementById("hud").classList.contains("on")'));
  const hit = await ev(`(()=>{
    const cv=document.getElementById('cv'),r=cv.getBoundingClientRect();
    const x=r.x+r.width/2, y=r.y+r.height*0.62;
    const e=document.elementFromPoint(x,y);
    return e && e.id==='cv';
  })()`);
  ok('指针可达台面（无遮罩拦截）', hit);

  /* 3. 真踩点跳跃：把 t 设到判定点后真点击画布 → 得分增长 + 连跳 */
  await ev('window.__rubber.start()');
  const before = await ev('window.__rubber.st.score');
  await ev('window.__rubber.setT(0.5*window.__rubber.period())');
  const cy = await ev('(()=>{const r=document.getElementById("cv").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height*0.62}})()');
  await mouse('mouseMoved', cy.x, cy.y);
  await mouse('mousePressed', cy.x, cy.y);
  await mouse('mouseReleased', cy.x, cy.y);
  await sleep(120);
  const after = await ev('(()=>{const s=window.__rubber.st;return {score:s.score,combo:s.combo,hp:s.hp}})()');
  ok('真点击画布→踩点得分增长', after.score > before, before + '→' + after.score);
  ok('真点击画布→连跳+1', after.combo === 1, 'combo=' + after.combo);
  ok('完美踩点不掉心', after.hp === 3, 'hp=' + after.hp);

  /* 3b. 真键盘空格跳 */
  await ev('window.__rubber.start(); window.__rubber.setT(0.5*window.__rubber.period())');
  await S('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
  await S('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
  await sleep(100);
  ok('空格键也能踩点跳', await ev('window.__rubber.st.combo===1'));

  /* 3c. 连跳升级（内部 API 精确推进） */
  const lvl = await ev(`(()=>{
    const a=window.__rubber; a.start();
    for(let i=0;i<a.CONST.HITS_PER_LEVEL;i++){ a.setT(0.5*a.period()); a.st.jumpT=0; a.doJump(); }
    return {level:a.st.level,bpm:a.st.bpm};
  })()`);
  ok('连跳攒够升级', lvl.level === 1, 'level=' + lvl.level);
  ok('升级后 BPM 变快', lvl.bpm > 92, 'bpm=' + lvl.bpm);

  /* 4. 静音联动 BGM */
  const muteBefore = await ev('window.__rubber.save.mute');
  await ev('document.getElementById("btnMute").click()');
  await sleep(80);
  const muteAfter = await ev('window.__rubber.save.mute');
  ok('静音按钮切换状态', muteAfter !== muteBefore, muteBefore + '→' + muteAfter);
  ok('静音写入存档', await ev('JSON.parse(localStorage.getItem("rubberband_save_v1")).mute===' + muteAfter));

  /* 5. 花式图鉴可开 */
  await ev('window.__rubber.setPerfect(140)');
  const bookBtn = await ev('(()=>{const b=document.getElementById("btnBook");const r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await mouse('mouseMoved', bookBtn.x, bookBtn.y);
  await mouse('mousePressed', bookBtn.x, bookBtn.y);
  await mouse('mouseReleased', bookBtn.x, bookBtn.y);
  await sleep(150);
  ok('花式图鉴可打开', await ev('document.getElementById("ovBook").style.display==="flex"'));
  ok('图鉴渲染出 5 个花式', await ev('document.querySelectorAll("#flowerGrid .flower").length===5'));
  await ev('document.getElementById("btnBookClose").click()');

  /* 6. 零控制台异常 */
  const errs = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown');
  ok('全程零 JS 异常', errs.length === 0, 'count=' + errs.length + (errs[0] ? ' :: '+JSON.stringify(errs[0].params.exceptionDetails&&errs[0].params.exceptionDetails.text) : ''));
  const logErrs = cdp.events.filter(e => e.method === 'Log.entryAdded' && e.params.entry.level === 'error');
  ok('全程零 console.error', logErrs.length === 0, 'count=' + logErrs.length);

  /* 7. ?auto=1：遮罩隐藏、有跳跃演出 */
  const page2 = PAGE + '?auto=1';
  await S('Page.navigate', { url: page2 });
  await sleep(1600);
  ok('auto 模式遮罩隐藏', await ev('document.documentElement.classList.contains("autoshot")'));
  ok('auto 模式有跳跃演出（分数>0）', await ev('window.__rubber.st.score>0 || window.__rubber.st.jumpT>0'));

  console.log('\n结果: ' + PASS + ' 通过 / ' + FAIL + ' 失败');
  try { ws.close(); } catch (e) {}
  proc.kill();
  if (FAIL > 0) process.exit(1);
})().catch(e => { console.error('测试异常:', e); process.exit(1); });
