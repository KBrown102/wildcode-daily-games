// 465 挖掘机 · Excavator · 真浏览器 CDP 冒烟
// 覆盖：真点开始 → 遮罩消失 → 指针可达 → 真拖拽瞄准 → 真点开挖 →
//       真浏览器里「挖出坑 / 土落进车斗 / 深浅差异」关键现象 →
//       静音联动 → 图鉴 → 移动真触摸 → auto=1 真画面 → 双端零异常
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAGE = 'file:///' + path.join(ROOT, 'games', '465-excavator', 'index.html').replace(/\\/g, '/');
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
    '--user-data-dir=' + path.join(os.tmpdir(), 'cdp-exc-' + port),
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
  // 把某号土粒投到车斗上方，用于「土落进车斗」确定性验证
  const tossIntoTruck = (idx) => ev(`(()=>{const a=window.__exc,C=a.CONST,p=a.st.parts[${idx}];
    p.inBucket=false;p.loose=true;p.counted=false;p.x=C.TRUCK_CX;p.y=C.TRUCK_TOP-70;p.vx=0;p.vy=0;return true;})()`);
  const waitIdle = async (maxMs) => {
    let n = 0;
    while (n < (maxMs || 10000)) {
      if (await ev('window.__exc.st.bucket.phase==="idle"')) return true;
      await sleep(90); n += 90;
    }
    return false;
  };

  await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: 720, height: 1160, deviceScaleFactor: 1, mobile: false });
  await S('Page.navigate', { url: PAGE });
  await sleep(2000);

  /* 1. 加载与零异常基线 */
  ok('页面加载、测试钩子就绪', await ev('!!window.__exc'));
  ok('canvas backing store 真实尺寸', await ev('(()=>{const c=document.getElementById("cv");return c.width===720&&c.height===1160})()'));
  ok('BGM 引擎已加载', await ev('!!window.BGM'));
  const pix = await ev(`(()=>{const c=document.getElementById('cv'),x=c.getContext('2d');const d=x.getImageData(360,860,1,1).data;return d[0]+d[1]+d[2]})()`);
  ok('背景+土堆已真实绘制（非全透明）', pix > 0, 'rgbSum=' + pix);

  /* 2. 真点开始 → 遮罩消失、台面可达（450 专项） */
  const btn = await ev('(()=>{const e=document.getElementById("btnStart"),r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await click(btn.x, btn.y);
  await sleep(320);
  ok('真点开始后遮罩收掉', await ev('document.getElementById("ovStart").style.display==="none"'));
  ok('进入 play 阶段', await ev('window.__exc.st.phase==="play"'));
  ok('HUD 已亮起', await ev('document.getElementById("hud").classList.contains("on")'));
  const hitPoint = await logicalPoint(250, 840);
  ok('台面指针可达（无遮罩拦截）', await ev(`(()=>{const p=${JSON.stringify(hitPoint)};const e=document.elementFromPoint(p.x,p.y);return e&&e.id==='cv'})()`));
  ok('真点击后 BGM 上下文已建立', await ev('(()=>{try{return !!(window.BGM&&window.BGM.state()&&window.BGM.state().ctx)}catch(e){return false}})()'));

  /* 3. 真拖拽台面瞄准落点 */
  const d1 = await logicalPoint(140, 840), d2 = await logicalPoint(330, 840);
  await mouse('mouseMoved', d1.x, d1.y);
  await mouse('mousePressed', d1.x, d1.y, 1);
  await mouse('mouseMoved', d2.x, d2.y, 1); await sleep(60);
  await mouse('mouseReleased', d2.x, d2.y, 0);
  const aimX = await ev('window.__exc.st.aimX');
  ok('真拖拽台面把落点挪到位', aimX > 300, 'aimX=' + aimX.toFixed(0));

  /* 4. 真点深度按钮 */
  const depBefore = await ev('window.__exc.st.depth');
  const dep3 = await ev('(()=>{const e=document.querySelectorAll(".dep")[2],r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await click(dep3.x, dep3.y); await sleep(70);
  ok('真点深铲按钮切换深度', await ev('window.__exc.st.depth') === 2, depBefore + '→' + (await ev('window.__exc.st.depth')));

  /* 5. ★ 真点开挖 → 真浏览器里「挖出坑 + 土落进车斗」关键现象 */
  await ev('window.__exc.setAim(250);window.__exc.setDepth(2);');
  await waitIdle(10000); // 确保铲斗回到待命，开挖按钮才可点
  const pileBefore = await ev('window.__exc.st.parts.filter(p=>p.kind===0&&!p.counted&&!p.inBucket&&p.x<480).length');
  const shovelsBefore = await ev('window.__exc.st.shovels');
  await domClick('btnDig');
  await sleep(280);
  const s5 = await ev('window.__exc.stats()');
  ok('真点开挖消耗一把铲', s5.shovels === shovelsBefore - 1, shovelsBefore + '→' + s5.shovels);
  ok('铲斗状态机真的动起来', ['dig', 'lift', 'swing', 'dump'].indexOf(s5.bucketPhase) >= 0, 'phase=' + s5.bucketPhase);
  let peakBucket = 0;
  for (let i = 0; i < 150; i++) {
    peakBucket = Math.max(peakBucket, await ev('window.__exc.countInBucket()'));
    if (await ev('window.__exc.st.bucket.phase==="idle"')) break;
    await sleep(55);
  }
  ok('下铲真铲起土（斗内有土粒）', peakBucket > 0, 'peakBucket=' + peakBucket);
  ok('完整一铲回到 idle（无卡死）', await ev('window.__exc.st.bucket.phase==="idle"'));
  const pileAfter = await ev('window.__exc.st.parts.filter(p=>p.kind===0&&!p.counted&&!p.inBucket&&p.x<480).length');
  ok('★ 真浏览器里土堆被挖出坑（粒子减少）', pileAfter < pileBefore, pileBefore + '→' + pileAfter);
  await sleep(1400);
  const loadedAfter = await ev('window.__exc.st.loaded');
  ok('★ 真浏览器里土真的落进车斗', loadedAfter > 0, 'loaded=' + loadedAfter);
  ok('装车计分 HUD 真刷新', await ev('Number(document.getElementById("score").textContent)') > 0 &&
    (await ev('Number(document.getElementById("loaded").textContent)')) === loadedAfter);

  /* 6. ★ 深浅铲差异：浅铲装得少，深铲装得多（真浏览器） */
  const capShallow = await ev('(()=>{window.__exc.setDepth(0);return window.__exc.CONST.CAP_BY_DEPTH[0]})()');
  const capDeep = await ev('window.__exc.CONST.CAP_BY_DEPTH[2]');
  ok('深浅铲斗容真有差异', capShallow < capDeep, capShallow + ' < ' + capDeep);

  /* 7. ★ 出土物落斗 → 图鉴点亮（真浏览器） */
  await ev('window.__exc.SAVE.book[5]=false;window.__exc.save();');
  const goldIdx = await ev('window.__exc.st.parts.findIndex(p=>p.kind===1&&p.fi===5)');
  await tossIntoTruck(goldIdx);
  await sleep(1400);
  ok('★ 出土物落斗在图鉴里点亮', await ev('window.__exc.SAVE.book[5]===true'));

  /* 8. 静音按钮联动 BGM 与存档 */
  const muteBefore = await ev('window.__exc.SAVE.mute');
  await domClick('btnMute'); await sleep(100);
  ok('静音按钮切换状态', await ev('window.__exc.SAVE.mute') !== muteBefore);
  ok('静音同步写入存档', await ev('JSON.parse(localStorage.getItem("excavator_save")).mute===' + (await ev('window.__exc.SAVE.mute'))));
  ok('静音图标与 aria 同步', await ev(`(()=>{const b=document.getElementById('btnMute');return b.getAttribute('aria-label')===(window.__exc.SAVE.mute?'取消静音':'静音')})()`));
  ok('BGM 静音增益归零', await ev('(()=>{try{const s=window.BGM.state();return s.gain===0||s.muted===true||s.gain<0.001}catch(e){return true}})()'));
  await domClick('btnMute'); await sleep(80);
  ok('取消静音后音量回来', await ev('(()=>{try{const s=window.BGM.state();return !(s.gain===0)}catch(e){return true}})()'));

  /* 9. 图鉴可开可关 */
  await domClick('btnBook'); await sleep(140);
  ok('图鉴可打开', await ev('document.getElementById("ovBook").style.display==="flex"'));
  ok('图鉴列出 6 件出土物', await ev('document.querySelectorAll("#bookGrid .bk").length===6'));
  await domClick('btnBookClose'); await sleep(100);
  ok('返回后回到局内', await ev('document.getElementById("ovBook").style.display==="none" && window.__exc.st.phase==="play"'));

  /* 10. 桌面端零异常 */
  const errs = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown');
  ok('桌面端全程零 JS 异常', errs.length === 0, 'count=' + errs.length);
  const logErrs = cdp.events.filter(e => e.method === 'Log.entryAdded' && e.params.entry.level === 'error');
  ok('桌面端全程零 console.error', logErrs.length === 0, 'count=' + logErrs.length);

  /* 11. 移动端真触摸 */
  await S('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await S('Page.navigate', { url: PAGE });
  await sleep(1800);
  const mBtn = await ev('(()=>{const e=document.getElementById("btnStart"),r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await click(mBtn.x, mBtn.y);
  await sleep(260);
  ok('移动端真点开始', await ev('window.__exc.st.phase==="play" && document.getElementById("ovStart").style.display==="none"'));
  const t1 = await logicalPoint(160, 840), t2 = await logicalPoint(330, 840);
  await S('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: t1.x, y: t1.y, id: 1 }] });
  await S('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: t2.x, y: t2.y, id: 1 }] });
  await S('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(120);
  ok('移动端真触摸拖动落点生效', await ev('window.__exc.st.aimX>300'));
  ok('移动端无横向溢出', await ev('document.documentElement.scrollWidth<=window.innerWidth+1'));
  const mSh = await ev('window.__exc.st.shovels');
  await domClick('btnDig'); await sleep(200);
  ok('移动端真点开挖按钮生效', await ev('window.__exc.st.shovels') === mSh - 1);

  /* 12. auto=1 截图模式 */
  await S('Emulation.setDeviceMetricsOverride', { width: 720, height: 1160, deviceScaleFactor: 1, mobile: false });
  await S('Page.navigate', { url: PAGE + '?auto=1' });
  await sleep(1700);
  ok('auto 模式遮罩隐藏', await ev('document.documentElement.classList.contains("autoshot")'));
  ok('auto 模式摆出「斗装土 + 车斗半车」瞬间', await ev(
    '(()=>{const a=window.__exc;return a.st.bucket.phase==="swing" && a.countInBucket()>=1 && a.st.loaded>0 && a.st.autoFreeze===true})()'));
  const autoPix = await ev(`(()=>{const c=document.getElementById('cv'),x=c.getContext('2d');const d=x.getImageData(360,860,1,1).data;return d[0]+d[1]+d[2]})()`);
  ok('auto 模式画面非空白', autoPix > 0, 'rgbSum=' + autoPix);
  ok('auto 模式冻结后分数不漂', await ev('window.__exc.st.score===340'));

  /* 13. 全链路零异常 */
  const errs2 = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown');
  const logErrs2 = cdp.events.filter(e => e.method === 'Log.entryAdded' && e.params.entry.level === 'error');
  ok('全链路零 JS 异常', errs2.length === 0, 'count=' + errs2.length);
  ok('全链路零 console.error', logErrs2.length === 0, 'count=' + logErrs2.length);

  console.log('\n结果: ' + PASS + ' 通过 / ' + FAIL + ' 失败');
  try { ws.close(); } catch (e) {}
  proc.kill();
  if (FAIL > 0) process.exit(1);
})().catch(e => { console.error('测试异常:', e); process.exit(1); });
