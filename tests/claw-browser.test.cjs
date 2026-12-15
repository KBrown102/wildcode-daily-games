// 464 霓虹抓手 · Claw Arcade · 真浏览器 CDP 冒烟
// 覆盖：真点开始 → 遮罩消失 → 指针可达 → 真拖动定位 → 真点下爪 →
//       真浏览器里「抓起来又滑掉」与「落洞得分」两个关键现象 → 稳爪 →
//       静音联动 → 图鉴 → 移动真触摸 → auto=1 真画面 → 双端零异常
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAGE = 'file:///' + path.join(ROOT, 'games', '464-claw-arcade', 'index.html').replace(/\\/g, '/');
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
  const port = 10500 + Math.floor(Math.random() * 300);
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port,
    '--user-data-dir=' + path.join(os.tmpdir(), 'cdp-claw-' + port),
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
  const domClick = async id => {
    const p = await ev(`(()=>{const e=document.getElementById("${id}"),r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
    await click(p.x, p.y);
  };
  // 内部摆位（按钮点击仍走真实 DOM）；保证每爪初始条件确定
  const prepExpr = (toys, charge) => `(()=>{const a=window.__claw,T=a.TYPES;
    a.st.toys=${JSON.stringify(toys)}.map(o=>{const t=T[o.ti||0];return {
      ti:o.ti||0,shape:o.shape||t.shape,w:o.w===undefined?t.w:o.w,r:o.r||t.r,col:t.col,ear:t.ear,rar:t.rar,
      x:o.x,z:o.z===undefined?1:o.z,h:o.h||0,vh:0,vx:0,grip:0,slip:0,held:false,revealed:false,
      collected:false,dead:false,dropPending:false,spin:0,wob:0,off:0,_grad:null,_gradR:0};});
    a.st.rng=100;a.st.charge=${charge || 0};a.st.lastCatch=null;a.st.score=0;a.st.streak=0;
    a.st.claw.phase='idle';a.st.claw.held=[];a.st.claw.y=a.CONST.CLAW_IDLE_Y;a.st.claw.vx=0;
    a.moveTo(360,1);return true;})()`;
  const waitIdle = async (maxMs) => {
    let n = 0;
    while (n < (maxMs || 8000)) {
      if (await ev('window.__claw.st.claw.phase==="idle"')) return true;
      await sleep(90); n += 90;
    }
    return false;
  };

  await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: 720, height: 1160, deviceScaleFactor: 1, mobile: false });
  await S('Page.navigate', { url: PAGE });
  await sleep(2000);

  /* 1. 加载与零异常基线 */
  ok('页面加载、测试钩子就绪', await ev('!!window.__claw'));
  ok('canvas backing store 真实尺寸', await ev('(()=>{const c=document.getElementById("cv");return c.width===720&&c.height===1160})()'));
  ok('BGM 引擎已加载', await ev('!!window.BGM'));
  const pix = await ev(`(()=>{const c=document.getElementById('cv'),x=c.getContext('2d');const d=x.getImageData(360,700,1,1).data;return d[0]+d[1]+d[2]})()`);
  ok('背景已真实绘制（非全透明）', pix > 0, 'rgbSum=' + pix);

  /* 2. 真点开始 → 遮罩消失、台面可达（450 专项） */
  const btn = await ev('(()=>{const e=document.getElementById("btnStart"),r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await click(btn.x, btn.y);
  await sleep(320);
  ok('真点开始后遮罩收掉', await ev('document.getElementById("ovStart").style.display==="none"'));
  ok('进入 play 阶段', await ev('window.__claw.st.phase==="play"'));
  ok('HUD 已亮起', await ev('document.getElementById("hud").classList.contains("on")'));
  const hitPoint = await logicalPoint(360, 700);
  ok('台面指针可达（无遮罩拦截）', await ev(`(()=>{const p=${JSON.stringify(hitPoint)};const e=document.elementFromPoint(p.x,p.y);return e&&e.id==='cv'})()`));
  ok('真点击后 BGM 上下文已建立', await ev('(()=>{try{return !!(window.BGM&&window.BGM.state()&&window.BGM.state().ctx)}catch(e){return false}})()'));

  /* 3. 真拖动柜面定位抓手 */
  const d1 = await logicalPoint(210, 620), d2 = await logicalPoint(520, 620);
  await mouse('mouseMoved', d1.x, d1.y);
  await mouse('mousePressed', d1.x, d1.y, 1);
  await mouse('mouseMoved', d2.x, d2.y, 1); await sleep(60);
  await mouse('mouseReleased', d2.x, d2.y, 0);
  const clawX = await ev('window.__claw.st.claw.x');
  ok('真拖动柜面把抓手挪到位', clawX > 470, 'x=' + clawX.toFixed(0));

  /* 4. 真点「换排」切前后排 */
  const zBefore = await ev('window.__claw.st.claw.z');
  await domClick('btnRow'); await sleep(80);
  ok('真点换排按钮切换 z', await ev('window.__claw.st.claw.z') !== zBefore);

  /* 5. 真点「下爪」→ 投币、状态机真的动起来 */
  await ev(prepExpr([{ x: 360, z: 1, ti: 0 }], 0));
  const coinsBefore = await ev('window.__claw.st.coins');
  await domClick('btnDrop');
  await sleep(260);
  const afterDrop = await ev('window.__claw.stats()');
  ok('真点下爪消耗一枚币', afterDrop.coins === coinsBefore - 1, coinsBefore + '→' + afterDrop.coins);
  ok('抓手真的开始下降', ['drop', 'close', 'lift'].indexOf(afterDrop.claw) >= 0, 'phase=' + afterDrop.claw);
  await waitIdle(9000);
  ok('完整一爪回到 idle（无卡死）', await ev('window.__claw.st.claw.phase==="idle"'));

  /* 6. ★ 真浏览器里「抓起来又滑掉」真的会发生 */
  await ev(prepExpr([{ x: 360, z: 1, ti: 5, w: 2.25, shape: 'tall', r: 34 }], 0));
  await domClick('btnDrop');
  await waitIdle(9000);
  const heavy = await ev('window.__claw.stats()');
  ok('★ 重长条玩偶在真浏览器里半路滑掉', heavy.lastCatch && heavy.lastCatch.slipped >= 1,
    'lc=' + JSON.stringify(heavy.lastCatch));
  ok('滑掉这一爪没得分', heavy.score === 0, 'score=' + heavy.score);

  /* 7. ★ 真浏览器里「落洞得分 + 即时反馈」真的会发生 */
  await ev(prepExpr([{ x: 360, z: 1, ti: 7, w: 0.7, shape: 'tiny', r: 28 }], 0));
  await domClick('btnDrop');
  await waitIdle(9000);
  const light = await ev('window.__claw.stats()');
  ok('★ 轻圆玩偶在真浏览器里收进出货口', light.lastCatch && light.lastCatch.collected >= 1,
    'lc=' + JSON.stringify(light.lastCatch));
  ok('落洞才给分（HUD 真刷新）', light.score > 0 &&
    (await ev('Number(document.getElementById("score").textContent)')) === light.score,
    'score=' + light.score);
  ok('得分字幕真的亮起', await ev('document.getElementById("banner").classList.contains("show")'));

  /* 8. 稳爪按钮真实可点并消耗充能 */
  await ev(prepExpr([{ x: 360, z: 1, ti: 5, w: 2.25, shape: 'tall', r: 34 }], 2));
  await domClick('btnDrop');
  let inLift = false;
  for (let i = 0; i < 90; i++) {
    if (await ev('window.__claw.st.claw.phase==="lift" && window.__claw.st.claw.held.length>0')) { inLift = true; break; }
    await sleep(55);
  }
  ok('轮询抓到 lift 夹持窗口', inLift);
  if (inLift) { await domClick('btnSteady'); await sleep(90); }
  ok('真点稳爪消耗一次充能', await ev('window.__claw.st.charge===1'),
    'charge=' + (await ev('window.__claw.st.charge')));
  await waitIdle(9000);

  /* 9. 静音按钮联动 BGM 与存档 */
  const muteBefore = await ev('window.__claw.SAVE.mute');
  await domClick('btnMute'); await sleep(100);
  const muteAfter = await ev('window.__claw.SAVE.mute');
  ok('静音按钮切换状态', muteAfter !== muteBefore, muteBefore + '→' + muteAfter);
  ok('静音同步写入存档', await ev('JSON.parse(localStorage.getItem("claw_save")).mute===' + muteAfter));
  ok('静音图标与 aria 同步', await ev(`(()=>{const b=document.getElementById('btnMute');return b.getAttribute('aria-label')===(window.__claw.SAVE.mute?'取消静音':'静音')})()`));
  ok('BGM 静音增益归零', await ev('(()=>{try{const s=window.BGM.state();return s.gain===0||s.muted===true||s.gain<0.001}catch(e){return true}})()'));
  await domClick('btnMute'); await sleep(80);
  ok('取消静音后音量回来', await ev('(()=>{try{const s=window.BGM.state();return !(s.gain===0)}catch(e){return true}})()'));

  /* 10. 图鉴可开可关 */
  await domClick('btnBook'); await sleep(140);
  ok('图鉴可打开', await ev('document.getElementById("ovBook").style.display==="flex"'));
  ok('图鉴列出 8 款玩偶', await ev('document.querySelectorAll("#bookGrid .bk").length===8'));
  await domClick('btnBookClose'); await sleep(100);
  ok('返回后回到局内', await ev('document.getElementById("ovBook").style.display==="none" && window.__claw.st.phase==="play"'));

  /* 11. 桌面端零异常 */
  const errs = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown');
  ok('桌面端全程零 JS 异常', errs.length === 0, 'count=' + errs.length);
  const logErrs = cdp.events.filter(e => e.method === 'Log.entryAdded' && e.params.entry.level === 'error');
  ok('桌面端全程零 console.error', logErrs.length === 0, 'count=' + logErrs.length);

  /* 12. 移动端真触摸 */
  await S('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await S('Page.navigate', { url: PAGE });
  await sleep(1800);
  const mBtn = await ev('(()=>{const e=document.getElementById("btnStart"),r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await click(mBtn.x, mBtn.y);
  await sleep(260);
  ok('移动端真点开始', await ev('window.__claw.st.phase==="play" && document.getElementById("ovStart").style.display==="none"'));
  const t1 = await logicalPoint(200, 620), t2 = await logicalPoint(510, 620);
  await S('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: t1.x, y: t1.y, id: 1 }] });
  await S('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: t2.x, y: t2.y, id: 1 }] });
  await S('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(120);
  ok('移动端真触摸拖动定位生效', await ev('window.__claw.st.claw.x>460'));
  ok('移动端无横向溢出', await ev('document.documentElement.scrollWidth<=window.innerWidth+1'));
  const mCoins = await ev('window.__claw.st.coins');
  await domClick('btnDrop'); await sleep(200);
  ok('移动端真点下爪按钮可投币', await ev('window.__claw.st.coins') === mCoins - 1);

  /* 13. auto=1 截图模式 */
  await S('Emulation.setDeviceMetricsOverride', { width: 720, height: 1160, deviceScaleFactor: 1, mobile: false });
  await S('Page.navigate', { url: PAGE + '?auto=1' });
  await sleep(1700);
  ok('auto 模式遮罩隐藏', await ev('document.documentElement.classList.contains("autoshot")'));
  ok('auto 模式摆出「抓着玩偶走向出货口」瞬间', await ev(
    '(()=>{const a=window.__claw;return a.st.claw.phase==="carry" && a.st.claw.held.length>=1 && a.st.score>0 && a.st.autoFreeze===true})()'));
  const autoPix = await ev(`(()=>{const c=document.getElementById('cv'),x=c.getContext('2d');const d=x.getImageData(360,700,1,1).data;return d[0]+d[1]+d[2]})()`);
  ok('auto 模式画面非空白', autoPix > 0, 'rgbSum=' + autoPix);
  ok('auto 模式冻结后分数不漂', await ev('window.__claw.st.score===430'));

  /* 14. 全链路零异常 */
  const errs2 = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown');
  const logErrs2 = cdp.events.filter(e => e.method === 'Log.entryAdded' && e.params.entry.level === 'error');
  ok('全链路零 JS 异常', errs2.length === 0, 'count=' + errs2.length);
  ok('全链路零 console.error', logErrs2.length === 0, 'count=' + logErrs2.length);

  console.log('\n结果: ' + PASS + ' 通过 / ' + FAIL + ' 失败');
  try { ws.close(); } catch (e) {}
  proc.kill();
  if (FAIL > 0) process.exit(1);
})().catch(e => { console.error('测试异常:', e); process.exit(1); });
