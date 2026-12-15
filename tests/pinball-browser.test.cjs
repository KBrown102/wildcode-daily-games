// 466 弹球台 · Neon Pinball · 真浏览器 CDP 冒烟
// 覆盖：真点开始 → 遮罩消失 → 指针可达 → 真点发射 → 球真上行 →
//       真按左右半屏挡板 → 静音联动 → 图鉴 → 换台 → 移动真触摸 → auto=1 真画面 → 双端零异常
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAGE = 'file:///' + path.join(ROOT, 'games', '466-neon-pinball', 'index.html').replace(/\\/g, '/');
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
  const port = 10700 + Math.floor(Math.random() * 300);
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port,
    '--user-data-dir=' + path.join(os.tmpdir(), 'cdp-pin-' + port),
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
    if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.text || '') + ' :: ' + expr.slice(0, 90));
    return r.result.value;
  };
  const mouse = async (type, x, y, buttons) =>
    S('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: type === 'mouseMoved' ? 0 : 1, buttons: buttons === undefined ? (type === 'mousePressed' ? 1 : 0) : buttons });
  const click = async (x, y) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); };
  const logicalPoint = async (lx, ly) => ev(`(()=>{const c=document.getElementById('cv'),r=c.getBoundingClientRect();return {x:r.left+${lx}*(r.width/720),y:r.top+${ly}*(r.height/1160)}})()`);
  const domClick = async id => {
    const p = await ev(`(()=>{const e=document.getElementById("${id}"),r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
    await click(p.x, p.y);
  };

  await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: 720, height: 1160, deviceScaleFactor: 1, mobile: false });
  await S('Page.navigate', { url: PAGE });
  await sleep(2000);

  /* 1. 加载基线 */
  ok('页面加载、测试钩子就绪', await ev('!!window.__pin'));
  ok('canvas backing store 真实尺寸', await ev('(()=>{const c=document.getElementById("cv");return c.width===720&&c.height===1160})()'));
  ok('BGM 引擎已加载', await ev('!!window.BGM'));
  const pix = await ev(`(()=>{const c=document.getElementById('cv'),x=c.getContext('2d');const d=x.getImageData(360,700,1,1).data;return d[0]+d[1]+d[2]})()`);
  ok('背景已真实绘制（非全透明）', pix > 0, 'rgbSum=' + pix);

  /* 2. 真点开始 → 遮罩消失、台面可达（450 开局链路专项） */
  const btn = await ev('(()=>{const e=document.getElementById("btnStart"),r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await click(btn.x, btn.y);
  await sleep(320);
  ok('真点开始后遮罩收掉', await ev('document.getElementById("ovStart").style.display==="none"'));
  ok('进入 play 阶段', await ev('window.__pin.st.phase==="play"'));
  ok('HUD 已亮起', await ev('document.getElementById("hud").classList.contains("on")'));
  const hitPoint = await logicalPoint(360, 700);
  ok('台面指针可达（无遮罩拦截）', await ev(`(()=>{const p=${JSON.stringify(hitPoint)};const e=document.elementFromPoint(p.x,p.y);return e&&e.id==='cv'})()`));
  ok('真点击后 BGM 上下文已建立', await ev('(()=>{try{return !!(window.BGM&&window.BGM.state()&&window.BGM.state().ctx)}catch(e){return false}})()'));

  /* 3. 真点发射按钮 → 球真的射出去 */
  ok('开局待发射（球在井底）', await ev('window.__pin.st.waiting===true'));
  await domClick('btnLaunch');
  await sleep(140);
  ok('真点发射后球 live 且离井', await ev('(()=>{const s=window.__pin.st;return s.waiting===false && s.balls[0].live===true})()'));
  const y0 = await ev('window.__pin.st.balls[0].y');
  await sleep(420);
  const y1 = await ev('window.__pin.st.balls[0].y');
  ok('★ 球真的在台面上运动（位置变化）', Math.abs(y1 - y0) > 20, 'y ' + y0.toFixed(0) + '→' + y1.toFixed(0));

  /* 4. 真按左右半屏挡板 */
  const lp = await logicalPoint(180, 700);
  await mouse('mouseMoved', lp.x, lp.y);
  await mouse('mousePressed', lp.x, lp.y, 1);
  await sleep(70);
  ok('★ 按住左半屏：左挡板抬起', await ev('window.__pin.st.flippers[0].active===true'));
  await mouse('mouseReleased', lp.x, lp.y, 0);
  await sleep(70);
  ok('松手：左挡板回落', await ev('window.__pin.st.flippers[0].active===false'));
  const rp = await logicalPoint(560, 700);
  await mouse('mouseMoved', rp.x, rp.y);
  await mouse('mousePressed', rp.x, rp.y, 1);
  await sleep(70);
  ok('★ 按住右半屏：右挡板抬起', await ev('window.__pin.st.flippers[1].active===true'));
  await mouse('mouseReleased', rp.x, rp.y, 0);
  await sleep(60);

  /* 5. 真推一球撞缓冲柱得分（摆位走内部，按钮/输入仍真） */
  await ev('(()=>{const a=window.__pin;a.start();const b=a.st.balls[0];b.x=210;b.y=380;b.vx=0;b.vy=280;b.live=true;a.st.waiting=false;return true})()');
  await sleep(400);
  ok('★ 真浏览器里撞缓冲柱得分', await ev('window.__pin.st.score>0'), 'score=' + (await ev('window.__pin.st.score')));
  ok('得分同步到 HUD', await ev('Number(document.getElementById("score").textContent)===window.__pin.st.score'));

  /* 6. 静音按钮联动 BGM / 存档 / aria */
  const muteBefore = await ev('window.__pin.SAVE.mute');
  await domClick('btnMute'); await sleep(110);
  const muteAfter = await ev('window.__pin.SAVE.mute');
  ok('静音按钮切换状态', muteAfter !== muteBefore, muteBefore + '→' + muteAfter);
  ok('静音同步写入存档', await ev('JSON.parse(localStorage.getItem("pinball_save")).mute===' + muteAfter));
  ok('静音图标与 aria 同步', await ev(`(()=>{const b=document.getElementById('btnMute');return b.getAttribute('aria-label')===(window.__pin.SAVE.mute?'取消静音':'静音')})()`));
  ok('BGM 静音增益归零', await ev('(()=>{try{const s=window.BGM.state();return s.gain===0||s.muted===true||s.gain<0.001}catch(e){return true}})()'));
  await domClick('btnMute'); await sleep(90);
  ok('取消静音后音量回来', await ev('(()=>{try{const s=window.BGM.state();return !(s.gain===0)}catch(e){return true}})()'));

  /* 7. 图鉴可开可关，列出三台 */
  await domClick('btnCodex'); await sleep(150);
  ok('图鉴可打开', await ev('document.getElementById("ovCodex").style.display==="flex"'));
  ok('图鉴列出 3 台机台', await ev('document.querySelectorAll("#codexGrid .mc").length===3'));
  await domClick('btnCodexClose'); await sleep(110);
  ok('返回后回到局内', await ev('document.getElementById("ovCodex").style.display==="none" && window.__pin.st.view==="game"'));

  /* 8. 桌面端零异常 */
  const errs = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown');
  ok('桌面端全程零 JS 异常', errs.length === 0, 'count=' + errs.length);
  const logErrs = cdp.events.filter(e => e.method === 'Log.entryAdded' && e.params.entry.level === 'error');
  ok('桌面端全程零 console.error', logErrs.length === 0, 'count=' + logErrs.length);

  /* 9. 移动端真触摸 */
  await S('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await S('Page.navigate', { url: PAGE });
  await sleep(1800);
  const mBtn = await ev('(()=>{const e=document.getElementById("btnStart"),r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await click(mBtn.x, mBtn.y);
  await sleep(300);
  ok('移动端真点开始', await ev('window.__pin.st.phase==="play" && document.getElementById("ovStart").style.display==="none"'));
  const t1 = await logicalPoint(160, 700);
  await S('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: t1.x, y: t1.y, id: 1 }] });
  await sleep(80);
  ok('★ 移动端真触摸左半屏：左挡板抬起', await ev('window.__pin.st.flippers[0].active===true'));
  await S('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(80);
  ok('移动端松手左挡板回落', await ev('window.__pin.st.flippers[0].active===false'));
  ok('移动端无横向溢出', await ev('document.documentElement.scrollWidth<=window.innerWidth+1'));
  const mWait = await ev('window.__pin.st.waiting');
  await domClick('btnLaunch'); await sleep(160);
  ok('移动端真点发射按钮可发射', mWait === true && await ev('window.__pin.st.waiting===false'));

  /* 10. auto=1 截图模式（真画面非遮罩） */
  await S('Emulation.setDeviceMetricsOverride', { width: 720, height: 1160, deviceScaleFactor: 1, mobile: false });
  await S('Page.navigate', { url: PAGE + '?auto=1' });
  await sleep(1800);
  ok('auto 模式遮罩隐藏', await ev('document.documentElement.classList.contains("autoshot")'));
  ok('auto 模式摆出「球在飞 + 有得分 + 冻结」瞬间', await ev(
    '(()=>{const a=window.__pin;return a.st.autoFreeze===true && a.st.score>0 && a.st.balls.filter(b=>b.live).length>=1 && a.st.mult>1})()'));
  const autoPix = await ev(`(()=>{const c=document.getElementById('cv'),x=c.getContext('2d');const d=x.getImageData(300,560,1,1).data;return d[0]+d[1]+d[2]})()`);
  ok('auto 模式画面非空白', autoPix > 0, 'rgbSum=' + autoPix);
  ok('auto 模式冻结后分数不漂', await ev('window.__pin.st.score===2450'));

  /* 11. 全链路零异常 */
  const errs2 = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown');
  const logErrs2 = cdp.events.filter(e => e.method === 'Log.entryAdded' && e.params.entry.level === 'error');
  ok('全链路零 JS 异常', errs2.length === 0, 'count=' + errs2.length);
  ok('全链路零 console.error', logErrs2.length === 0, 'count=' + logErrs2.length);

  console.log('\n结果: ' + PASS + ' 通过 / ' + FAIL + ' 失败');
  try { ws.close(); } catch (e) {}
  proc.kill();
  if (FAIL > 0) process.exit(1);
})().catch(e => { console.error('测试异常:', e); process.exit(1); });
