// 457 打水漂 · Skipping Stone · 真浏览器 CDP 冒烟
// 覆盖：开局遮罩真点进去 / 真拖拽抛石连跳 / 自转扎水对照 / 静音联动 BGM /
//       石片图鉴 / ?auto 遮罩隐藏且有石片 / 全程零控制台异常
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAGE = 'file:///' + path.join(ROOT, 'games', '457-skipping-stone', 'index.html').replace(/\\/g, '/');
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
    '--user-data-dir=' + path.join(os.tmpdir(), 'cdp-skip-' + port),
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
  ok('页面加载、测试钩子就绪', await ev('!!window.__skip'));
  ok('canvas 有真实尺寸', await ev('(()=>{const c=document.getElementById("cv");return c.width>600&&c.height>900})()'));
  ok('BGM 引擎已加载', await ev('!!window.BGM'));

  /* 2. 真点击开始 → 遮罩收掉、台面可达 */
  const btn = await ev('(()=>{const e=document.getElementById("btnStart");const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await mouse('mouseMoved', btn.x, btn.y);
  await mouse('mousePressed', btn.x, btn.y);
  await mouse('mouseReleased', btn.x, btn.y);
  await sleep(400);
  ok('点击「开始」后遮罩收掉', await ev('document.getElementById("ovStart").style.display==="none"'));
  ok('进入 aim 阶段', await ev('window.__skip.st.phase==="aim"'));
  const hit = await ev(`(()=>{
    const cv=document.getElementById('cv'),r=cv.getBoundingClientRect();
    const sc=r.width/720, C=window.__skip.CONST;
    const x=r.x+C.SX_NEAR*sc, y=r.y+(C.NEAR_Y-C.STONE_R)*sc;
    const e=document.elementFromPoint(x,y);
    return e && e.id==='cv';
  })()`);
  ok('近处石片指针可达台面（无遮罩拦截）', hit);

  /* 2b. 自转面板必须在屏幕上方 */
  const panelTop = await ev(`(()=>{
    const p=document.getElementById('spinPanel'), cv=document.getElementById('cv');
    return p.getBoundingClientRect().top - cv.getBoundingClientRect().top;
  })()`);
  ok('自转面板在屏幕上方（top < 画布 40%）', panelTop < 1160*0.4, 'top=' + panelTop.toFixed(0));

  /* 3. 真拖拽抛石 → 石片连跳 */
  const dragC = await ev(`(()=>{
    const cv=document.getElementById('cv'),r=cv.getBoundingClientRect();
    const sc=r.width/720, C=window.__skip.CONST;
    // 从近处石片(230,972)往屏幕下方拉到(250,1112)：约140px→中力度，近垂直下拉=小平角
    return { x:r.x+C.SX_NEAR*sc, y:r.y+(C.NEAR_Y-C.STONE_R)*sc, x2:r.x+250*sc, y2:r.y+1112*sc };
  })()`);
  await drag(dragC.x, dragC.y, dragC.x2, dragC.y2);
  await sleep(120);
  const afterThrow = await ev('(()=>{const s=window.__skip.stats();return {phase:s.phase,motion:s.motion,bounces:s.bounces}})()');
  ok('真拖拽后进入 fly', afterThrow.phase === 'fly' || afterThrow.bounces > 0, 'phase=' + afterThrow.phase);
  ok('石片真实运动', afterThrow.motion > 0, 'motion=' + (afterThrow.motion && afterThrow.motion.toFixed(1)));
  // 等这一投结束
  for (let i = 0; i < 60; i++) { if (await ev('window.__skip.st.cur===null')) break; await sleep(80); }
  const afterShot = await ev('(()=>{const s=window.__skip.stats();return {bestJump:s.bestJump,ripples:s.ripples,life:s.lifeBounce}})()');
  ok('抛石产生了弹跳（最佳跳数>0）', afterShot.bestJump > 0, 'bestJump=' + afterShot.bestJump);
  ok('生命累计跳数增长', afterShot.life > 0, 'life=' + afterShot.life);

  /* 3b. 透视现象：由近及远——石头越飞越小、屏幕 y 向地平线收敛、起点在屏幕下方 */
  const persp = await ev(`(()=>{
    const a=window.__skip; a.startRound(); a.launch(0.7,0.11,0.7);
    const s0=a.screen();
    for(let i=0;i<120;i++) a.step(a.CONST.DT);   // ~1.0s 飞行（已落两跳）
    const s1=a.screen();
    return { s0:{x:s0.x,y:s0.y,s:s0.s}, s1:{x:s1.x,y:s1.y,s:s1.s},
             hz:a.CONST.HZ_Y, nearY:a.CONST.NEAR_Y,
             stillFlying:a.st.cur!==null, bounces:a.st.cur?a.st.cur.bounces:-1, rip:a.st.ripples.length };
  })()`);
  ok('起手石片在屏幕下方近处', persp.s0.y > persp.nearY*0.9, 'y0=' + persp.s0.y.toFixed(0));
  ok('起手石片近处满缩放', persp.s0.s > 0.9, 's0=' + persp.s0.s.toFixed(2));
  ok('飞行后石片变小（近大远小）', persp.s1.s < persp.s0.s - 0.05, persp.s0.s.toFixed(2)+'→'+persp.s1.s.toFixed(2));
  ok('飞行后屏幕 y 向地平线收敛（由近及远）', persp.s1.y < persp.s0.y - 40, persp.s0.y.toFixed(0)+'→'+persp.s1.y.toFixed(0));
  ok('飞行中产生了涟漪', persp.rip > 0, 'rip=' + persp.rip);
  ok('透视下仍能连跳', persp.bounces >= 2, 'bounces=' + persp.bounces);

  /* 3c. 画面任意处（远离石头）按下拖拽也能抛石 */
  await ev('window.__skip.startRound()');
  const far = await ev(`(()=>{
    const cv=document.getElementById('cv'),r=cv.getBoundingClientRect();
    const sc=r.width/720, s0=window.__skip.screen();
    // 从屏幕上方 (360,320) 往下拖 140px——远离近处石片(约 230,972)
    return { x:r.x+360*sc, y:r.y+320*sc, x2:r.x+360*sc, y2:r.y+460*sc, stoneY:r.y+s0.y*sc };
  })()`);
  ok('起手点确实远离石片', Math.abs(far.y - far.stoneY) > 400,
    '起点y=' + far.y.toFixed(0) + ' 石片y=' + far.stoneY.toFixed(0));
  await drag(far.x, far.y, far.x2, far.y2);
  await sleep(120);
  const farShot = await ev('(()=>{const s=window.__skip.stats();return {phase:s.phase,motion:s.motion}})()');
  ok('画面任意处按下拖拽也能抛石', farShot.phase === 'fly' || farShot.motion > 0, 'phase=' + farShot.phase);

  /* 3d. 拖 UI 控件不会误触发抛石 */
  await ev('window.__skip.startRound()');
  const rg = await ev(`(()=>{const e=document.getElementById('spinRange'),r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  await drag(rg.x, rg.y, rg.x+40, rg.y);
  await sleep(80);
  ok('拖自转滑条不误触发抛石', await ev('window.__skip.st.aim===null && window.__skip.st.cur===null'));

  /* 3e. 水面阴影高度调制 + 入水渐隐（内部 API 精确对照） */
  const vis = await ev(`(()=>{
    const a=window.__skip, C=a.CONST;
    const mk=(y,sinking,sinkT)=>({x:C.OX,y:y,vx:100,vy:0,spin:0.6,rot:0,bounces:0,
      sinking:!!sinking,sinkT:sinkT||0,peak:y,def:a.STONES[0]});
    const low=a.stoneVisual(mk(C.WATER_Y-8)), high=a.stoneVisual(mk(C.WATER_Y-260));
    const dry=a.stoneVisual(mk(C.WATER_Y-8));
    const s0=a.stoneVisual(mk(C.WATER_Y,true,0));
    const s1=a.stoneVisual(mk(C.WATER_Y+40,true,0.30));
    const s2=a.stoneVisual(mk(C.WATER_Y+80,true,0.55));
    return { lowR:low.shR, highR:high.shR, lowA:low.shA, highA:high.shA, dryA:dry.stoneA,
      sinkA:[s0.stoneA,s1.stoneA,s2.stoneA], sinkK:[s0.sinkK,s1.sinkK,s2.sinkK] };
  })()`);
  ok('飞得越高影子越大', vis.highR > vis.lowR, vis.lowR.toFixed(1)+'→'+vis.highR.toFixed(1));
  ok('飞得越高影子越淡', vis.highA < vis.lowA, vis.lowA.toFixed(3)+'→'+vis.highA.toFixed(3));
  ok('未入水石头完全不透明', vis.dryA === 1);
  ok('入水后透明度渐隐', vis.sinkA[1] < vis.sinkA[0] && vis.sinkA[2] < vis.sinkA[1],
    vis.sinkA.map(function(x){return x.toFixed(2)}).join('→'));

  /* 4. 自转对照：无转扎水（内部 API 精确对照） */
  await ev(`(()=>{
    const a=window.__skip; a.startRound(); a.setSpin(0.05); a.launch(0.62,0.11,0.05);
    let g=0; while(a.st.cur && g<6000){ a.step(a.CONST.DT); g++; }
    window.__noSpinBounces = a.save.lifeBounce;
  })()`);
  const noSpinLife = await ev('window.__noSpinBounces');
  await ev(`(()=>{
    const a=window.__skip; a.startRound(); a.setSpin(0.7); a.launch(0.62,0.11,0.7);
    let g=0; while(a.st.cur && g<6000){ a.step(a.CONST.DT); g++; }
    window.__spinBounces = a.save.lifeBounce - window.__noSpinBounces;
  })()`);
  const spinLife = await ev('window.__spinBounces');
  ok('无自转投掷几乎不跳', noSpinLife - (afterShot.life) < 1 || noSpinLife < 1, 'noSpinLife=' + noSpinLife);
  ok('有自转投掷明显连跳', spinLife >= 4, 'spinBounces=' + spinLife);

  /* 5. 静音联动 BGM */
  const muteBefore = await ev('window.__skip.save.mute');
  await ev('document.getElementById("btnMute").click()');
  await sleep(80);
  const muteAfter = await ev('window.__skip.save.mute');
  ok('静音按钮切换状态', muteAfter !== muteBefore, muteBefore + '→' + muteAfter);
  ok('静音同步写入存档', await ev('JSON.parse(localStorage.getItem("skipping_stone_save")).mute===' + muteAfter));

  /* 6. 石片图鉴可开 */
  await ev('window.__skip.startRound()');
  const stoneBtn = await ev('(()=>{const b=document.getElementById("btnStone");const r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await mouse('mouseMoved', stoneBtn.x, stoneBtn.y);
  await mouse('mousePressed', stoneBtn.x, stoneBtn.y);
  await mouse('mouseReleased', stoneBtn.x, stoneBtn.y);
  await sleep(150);
  ok('石片图鉴可打开', await ev('document.getElementById("ovStone").style.display==="flex"'));
  await ev('document.getElementById("btnStoneBack").click()');

  /* 7. 零控制台异常 */
  const errs = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown');
  ok('全程零 JS 异常', errs.length === 0, 'count=' + errs.length);
  const logErrs = cdp.events.filter(e => e.method === 'Log.entryAdded' && e.params.entry.level === 'error');
  ok('全程零 console.error', logErrs.length === 0, 'count=' + logErrs.length);

  /* 8. ?auto=1：遮罩隐藏、画面有石片在飞 */
  const page2 = PAGE + '?auto=1';
  await S('Page.navigate', { url: page2 });
  await sleep(1600);
  ok('auto 模式遮罩隐藏', await ev('document.documentElement.classList.contains("autoshot")'));
  ok('auto 模式有石片在画面', await ev('!!window.__skip.st.cur || window.__skip.stats().bestJump>0'));

  console.log('\n结果: ' + PASS + ' 通过 / ' + FAIL + ' 失败');
  try { ws.close(); } catch (e) {}
  proc.kill();
  if (FAIL > 0) process.exit(1);
})().catch(e => { console.error('测试异常:', e); process.exit(1); });
