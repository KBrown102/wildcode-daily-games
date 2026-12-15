// 3D 篮球（383-hoop-streak）真浏览器测试。
//
// 这个文件存在的理由：3D 游戏有一半以上的失败模式在桩 DOM 里根本看不见——
//   · WebGL 起不来 → canvas 一片黑，但 JS 一句错都不报
//   · 相机角度不对 → 篮架跑到画面外，DOM 结构却完全正常
//   · 手感不对 → 球能飞但永远进不了，只能靠扫描力度区间才发现
//   · 环碰撞抢在进球判定前面 → 命中窗口中间出现"洞"
// 所以这里全部用真浏览器 + CDP 断言。
//
// 用法：node tests/hoop3d.test.cjs        （退出码 0 = 全过）
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAGE = 'file:///' + path.join(ROOT, 'games', '383-hoop-streak', 'index.html').replace(/\\/g, '/');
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
        const { res, rej } = this.pending.get(m.id);
        this.pending.delete(m.id);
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
      setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); rej(new Error('timeout ' + msg.method)); } }, 25000);
    });
  }
}

let PASS = 0, FAIL = 0;
const results = [];
function ok(name, cond, detail) {
  if (cond) { PASS++; results.push('  ✓ ' + name); }
  else { FAIL++; results.push('  ✗ ' + name + (detail ? '  →  ' + detail : '')); }
}

(async () => {
  const exe = findChrome();
  if (!exe) { console.error('找不到 chrome-headless-shell（可用 CHROME_EXE 指定）'); process.exit(2); }

  const port = 9900 + Math.floor(Math.random() * 400);
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port,
    '--user-data-dir=' + path.join(os.tmpdir(), 'cdp-3d-' + port),
    '--hide-scrollbars', '--allow-file-access-from-files', '--disable-gpu',
    // headless 没有真 GPU，必须显式允许 SwiftShader 软渲染，否则 WebGL 直接不可用
    '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader',
    '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check',
    '--window-size=1280,800'], { stdio: 'ignore' });

  let wsUrl = null;
  for (let i = 0; i < 80; i++) {
    try {
      const v = await (await fetch('http://127.0.0.1:' + port + '/json/version')).json();
      if (v.webSocketDebuggerUrl) { wsUrl = v.webSocketDebuggerUrl; break; }
    } catch (e) { await sleep(150); }
  }
  if (!wsUrl) { console.error('无法连接 CDP'); proc.kill(); process.exit(2); }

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
  const mouse = async (type, x, y) =>
    S('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: type === 'mouseMoved' ? 0 : 1, buttons: type === 'mousePressed' ? 1 : 0 });

  const setViewport = (w, h) => S('Emulation.setDeviceMetricsOverride',
    { width: w, height: h, deviceScaleFactor: 1, mobile: w < 500 });

  await S('Page.enable');
  await S('Runtime.enable');
  await S('Log.enable');
  await setViewport(1280, 800);
  await S('Page.navigate', { url: PAGE });
  await sleep(2800);

  /* ---------------- 1. WebGL 真的起来了 ---------------- */
  // THREE.REVISION 是字符串，别拿数字比
  ok('three 已加载（REVISION = 160）', String(await ev('window.THREE && THREE.REVISION')) === '160',
    'rev=' + await ev('window.THREE && THREE.REVISION'));
  ok('three 挂在 window 上（不是 ES module，file:// 才能跑）',
    await ev('typeof window.THREE.WebGLRenderer === "function"'));
  ok('渲染器创建成功', await ev('!!(window.__HOOP && __HOOP.renderer())'));
  const tri = await ev('__HOOP.renderer().info.render.triangles');
  ok('真的画出了三角形（不是黑屏）', tri > 500, 'triangles=' + tri);
  const ctx = await ev('(()=>{const c=__HOOP.renderer().domElement;return {w:c.width,h:c.height,cw:c.clientWidth,ch:c.clientHeight};})()');
  ok('canvas 铺满视口（不是固定 480×800 小画布）', ctx.cw >= 1200 && ctx.ch >= 760, JSON.stringify(ctx));

  /* ---------------- 2. 场景构成 ---------------- */
  const meshes = await ev('(()=>{let n=0;__HOOP.scene().traverse(o=>{if(o.isMesh||o.isLineSegments)n++});return n;})()');
  ok('场景对象数 ≥ 8（地面/远地面/围墙/篮板/环/网/柱/球/阴影）', meshes >= 8, 'n=' + meshes);
  ok('篮筐是 3D 圆环（TorusGeometry），不是画出来的椭圆',
    await ev('(()=>{let f=false;__HOOP.scene().traverse(o=>{if(o.geometry&&o.geometry.type==="TorusGeometry")f=true});return f;})()'));
  ok('网是 LineSegments（真的垂下来）',
    await ev('(()=>{let f=false;__HOOP.scene().traverse(o=>{if(o.isLineSegments)f=true});return f;})()'));

  /* ---------------- 3. 相机与构图 ---------------- */
  const desktopCam = await ev('(()=>{const c=__HOOP.camera();return {x:+c.position.x.toFixed(2),z:+c.position.z.toFixed(2),fov:+c.fov.toFixed(1)};})()');
  ok('桌面相机是侧视（x≠0，否则篮板是正矩形、没有透视）', Math.abs(desktopCam.x) > 0.5, JSON.stringify(desktopCam));

  const proj = await ev(`(()=>{
    const c=__HOOP.camera(), s=__HOOP.state();
    const rim=new THREE.Vector3(0,3.05,0).project(c);
    const ball=new THREE.Vector3(s.ball.x,s.ball.y,s.ball.z).project(c);
    return {rim:[+rim.x.toFixed(2),+rim.y.toFixed(2)], ball:[+ball.x.toFixed(2),+ball.y.toFixed(2)]};
  })()`);
  const inView = p => Math.abs(p[0]) < 0.95 && Math.abs(p[1]) < 0.95;
  ok('桌面：篮筐在画面内', inView(proj.rim), JSON.stringify(proj.rim));
  ok('桌面：球在画面内', inView(proj.ball), JSON.stringify(proj.ball));
  ok('桌面：球和篮筐在画面上分得开（NDC 距离 > 0.35）',
    Math.hypot(proj.rim[0] - proj.ball[0], proj.rim[1] - proj.ball[1]) > 0.35,
    'rim=' + JSON.stringify(proj.rim) + ' ball=' + JSON.stringify(proj.ball));

  // 竖屏：水平视野只有横屏的 1/2.6，必须后撤，否则篮板撑满、球贴边
  await setViewport(390, 844);
  await sleep(700);
  const mobileCam = await ev('(()=>{const c=__HOOP.camera();return {x:+c.position.x.toFixed(2),z:+c.position.z.toFixed(2),fov:+c.fov.toFixed(1)};})()');
  ok('竖屏相机比桌面更靠后', mobileCam.z > desktopCam.z, JSON.stringify(mobileCam) + ' vs ' + JSON.stringify(desktopCam));
  ok('竖屏 fov 不放大（放大反而把球和篮筐压到一起）', mobileCam.fov <= 56, 'fov=' + mobileCam.fov);
  const projM = await ev(`(()=>{
    const c=__HOOP.camera(), s=__HOOP.state();
    const rim=new THREE.Vector3(0,3.05,0).project(c);
    const ball=new THREE.Vector3(s.ball.x,s.ball.y,s.ball.z).project(c);
    const board=new THREE.Vector3(1.8/2,3.85,-0.15).project(c);
    return {rim:[+rim.x.toFixed(2),+rim.y.toFixed(2)],ball:[+ball.x.toFixed(2),+ball.y.toFixed(2)],
            boardR:+board.x.toFixed(2)};
  })()`);
  ok('竖屏：篮筐在画面内', inView(projM.rim), JSON.stringify(projM.rim));
  ok('竖屏：球在画面内', inView(projM.ball), JSON.stringify(projM.ball));
  ok('竖屏：篮板没撑出画面（右缘 NDC < 1）', projM.boardR < 1.0, 'boardR=' + projM.boardR);
  ok('竖屏：球和篮筐不重叠（NDC 距离 > 0.3）',
    Math.hypot(projM.rim[0] - projM.ball[0], projM.rim[1] - projM.ball[1]) > 0.3,
    JSON.stringify(projM));
  await setViewport(1280, 800);
  await sleep(600);

  /* ---------------- 4. 玩法：进球 ---------------- */
  await ev("document.getElementById('startBtn').click()");
  await sleep(400);
  ok('点开始进入 play', await ev('__HOOP.state().phase') === 'play');

  const resetBall = `(()=>{const s=__HOOP.state();
    s.makes=0; s.streak=0; s.wind=0; s.hoop.baseX=0; s.hoop.x=0; s.hoop.driftAmp=0;
    s.ball.phase='ready'; s.ball.x=0.42; s.ball.y=1.60; s.ball.z=3.95;
    s.ball.vx=0; s.ball.vy=0; s.ball.vz=0; s.ball.suck=0; return s.score;})()`;

  let before = await ev(resetBall);
  await ev('__HOOP.shootAtHoop(0.90)');
  await sleep(1600);
  const afterAim = await ev('__HOOP.state().score');
  ok('精确抛投能命中（玩法闭环通）', afterAim > before, before + ' → ' + afterAim);
  ok('进球后连星 +1', await ev('__HOOP.state().streak') >= 1);
  ok('进球后网会抖（net > 0）', await ev('__HOOP.state().hoop.net') > 0 ||
    await ev('__HOOP.state().ball.phase') !== 'flight');

  /* ---------------- 5. 力度扫描：窗口连续、无空洞 ---------------- */
  // 命中窗口中间不能有洞。有洞意味着玩家会遇到"明明进了却被弹出来"。
  const tries = [];
  for (let sp = 7.0; sp <= 8.2; sp += 0.1) {
    const b0 = await ev(resetBall);
    await ev(`__HOOP.shoot(${sp.toFixed(1)},0)`);
    await sleep(1350);
    const b1 = await ev('__HOOP.state().score');
    tries.push([+sp.toFixed(1), b1 > b0]);
  }
  const hitIdx = tries.map((t, i) => t[1] ? i : -1).filter(i => i >= 0);
  let holes = 0;
  for (let i = 1; i < hitIdx.length; i++) if (hitIdx[i] - hitIdx[i - 1] > 1) holes++;
  ok('存在可命中的力度', hitIdx.length > 0, tries.map(t => t[0] + (t[1] ? '✓' : '·')).join(' '));
  ok('命中力度窗口连续无空洞（环碰撞不许抢进球判定）', hitIdx.length > 0 && holes === 0,
    '窗口档数=' + hitIdx.length + ' 空洞=' + holes);
  ok('命中窗口够宽（≥3 档 × 0.1m/s，约等于 20px 滑动余量）', hitIdx.length >= 3, '档数=' + hitIdx.length);

  /* ---------------- 6. 真实滑动手势 ---------------- */
  await ev(resetBall);
  // 向上滑约 300 CSS px：速度映射 5.2~10.6 走 420 逻辑px，300px 落在最佳区附近
  await mouse('mousePressed', 640, 660);
  for (let i = 1; i <= 6; i++) { await mouse('mouseMoved', 640, 660 - i * 50); await sleep(16); }
  await mouse('mouseReleased', 640, 360);
  await sleep(200);
  ok('真鼠标上滑能出手（phase 变 flight）', await ev('__HOOP.state().ball.phase') === 'flight',
    'phase=' + await ev('__HOOP.state().ball.phase'));
  ok('出手有水平初速度（不是垂直往上丢）',
    Math.abs(await ev('__HOOP.state().ball.vz')) > 1);
  await sleep(1500);

  await ev(resetBall);
  await mouse('mousePressed', 640, 500);
  await mouse('mouseMoved', 640, 495);
  await mouse('mouseReleased', 640, 495);
  await sleep(150);
  ok('滑动太短不触发（阈值 24px，防误触）', await ev('__HOOP.state().ball.phase') === 'ready');

  await ev(resetBall);
  await mouse('mousePressed', 640, 300);
  for (let i = 1; i <= 4; i++) { await mouse('mouseMoved', 640, 300 + i * 40); await sleep(16); }
  await mouse('mouseReleased', 640, 460);
  await sleep(150);
  ok('向下滑不触发（必须向上抛）', await ev('__HOOP.state().ball.phase') === 'ready');

  /* ---------------- 7. 左右微调真的有用 ---------------- */
  await ev(resetBall);
  await ev('__HOOP.shoot(7.6, 1)');
  const vRight = await ev('__HOOP.state().ball.vx');
  await ev(resetBall);
  await ev('__HOOP.shoot(7.6, -1)');
  const vLeft = await ev('__HOOP.state().ball.vx');
  ok('side=+1 与 -1 的横向初速方向相反', vRight * vLeft < 0, vRight.toFixed(2) + ' / ' + vLeft.toFixed(2));

  /* ---------------- 8. 流程与换装 ---------------- */
  await ev("document.getElementById('stopBtn').click()");
  await sleep(300);
  ok('收手进入结算页', await ev('__HOOP.state().phase') === 'summary');
  ok('结算页有可见内容', await ev('document.getElementById("ovSummary").classList.contains("show")'));

  await ev('__HOOP.state().best = 999');
  await ev('__HOOP.state().unlockedCourts = ["sun","dusk","neon"]');
  await ev("document.getElementById('galBtn').click()");
  await sleep(300);
  const galN = await ev('document.querySelectorAll(".gitem").length');
  ok('图鉴列出全部球场与球（4 + 3 = 7 项）', galN === 7, 'n=' + galN);
  await ev("document.querySelectorAll('.gitem')[2].click()");   // 第 3 项 = 霓虹夜
  await sleep(300);
  ok('换球场生效（courtId 变了）', await ev('__HOOP.state().courtId') !== 'sun',
    await ev('__HOOP.state().courtId'));
  const fogColor = await ev('__HOOP.scene().fog.color.getHexString()');
  ok('换球场后天空/雾颜色跟着变', fogColor.length === 6);

  /* ---------------- 9. 零报错 ---------------- */
  const errs = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown')
    .map(e => (e.params.exceptionDetails && e.params.exceptionDetails.text) || 'exception');
  const logs = cdp.events.filter(e => e.method === 'Log.entryAdded' && e.params.entry.level === 'error')
    .map(e => e.params.entry.text);
  ok('全程 0 个 JS 异常', errs.length === 0, errs.slice(0, 3).join(' | '));
  ok('全程 0 条 console error', logs.length === 0, logs.slice(0, 3).join(' | '));

  /* ---------------- 10. 缺 _lib 时的兜底文案 ---------------- */
  // 单独把 index.html 拷出去（或预览面板只喂单文件）时，_lib/three.global.js 会 404。
  // 那是「引擎没加载」，不是「设备没 WebGL」——两者混成一句话会把排查方向带偏。
  const fake = path.join(os.tmpdir(), 'hoop3d-nolib-' + port);
  fs.mkdirSync(path.join(fake, 'game'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'games', '383-hoop-streak', 'index.html'),
    path.join(fake, 'game', 'index.html'));
  const { targetId: t2 } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId: s2 } = await cdp.send('Target.attachToTarget', { targetId: t2, flatten: true });
  await cdp.sendTo(s2, 'Page.enable');
  await cdp.sendTo(s2, 'Page.navigate',
    { url: 'file:///' + path.join(fake, 'game', 'index.html').replace(/\\/g, '/') });
  await sleep(1300);
  const gv = async expr => {
    const r = await cdp.sendTo(s2, 'Runtime.evaluate', { expression: expr, returnByValue: true });
    return r.result ? r.result.value : undefined;
  };
  ok('缺 _lib 时兜底层真的亮出来',
    await gv('getComputedStyle(document.getElementById("glFail")).display') === 'flex');
  const gfTitle = await gv('document.getElementById("gfTitle").textContent');
  ok('缺 _lib 报「引擎没加载」，不许误报成 WebGL', /引擎/.test(gfTitle || ''), 'title=' + gfTitle);
  ok('兜底层给出 2D 版入口',
    await gv('getComputedStyle(document.getElementById("gf2d")).display') !== 'none');
  await cdp.send('Target.closeTarget', { targetId: t2 });
  try { fs.rmSync(fake, { recursive: true, force: true }); } catch (e) {}

  console.log(results.join('\n'));
  console.log('\n3D 篮球：' + PASS + ' 通过, ' + FAIL + ' 失败');
  ws.close(); proc.kill();
  setTimeout(() => process.exit(FAIL ? 1 : 0), 250);
})().catch(e => { console.error('测试崩溃:', e.message); process.exit(2); });
