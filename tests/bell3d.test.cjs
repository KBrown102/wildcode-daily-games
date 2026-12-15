// 428 鸣钟 3D 真浏览器测试（CDP + SwiftShader 软渲染）。
// 3D 的失败几乎都以「画面不对」而非「报错」出现，所以这里全部在真浏览器里断言。
// 用法：node tests/bell3d.test.cjs   （退出码 0 = 全过）
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAGE = 'file:///' + path.join(ROOT, 'games', '428-bell-chime', 'index.html').replace(/\\/g, '/');
const sleep = ms => new Promise(r => setTimeout(r, ms));

function findChrome() {
  if (process.env.CHROME_EXE && fs.existsSync(process.env.CHROME_EXE)) return process.env.CHROME_EXE;
  const sys = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  if (fs.existsSync(sys)) return sys;
  const base = path.join(os.homedir(), 'AppData', 'Local', 'ms-playwright');
  if (!fs.existsSync(base)) return null;
  const dirs = fs.readdirSync(base).filter(d => d.startsWith('chromium_headless_shell-')).sort();
  for (const d of dirs.reverse()) {
    for (const sub of fs.readdirSync(path.join(base, d))) {
      const exe = path.join(base, d, sub, 'chrome-headless-shell.exe');
      if (fs.existsSync(exe)) return exe;
    }
  }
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
  const line = cond ? '  ✓ ' + name : '  ✗ ' + name + (detail ? '  →  ' + detail : '');
  results.push(line); console.log(line);
  if (cond) PASS++; else FAIL++;
}

(async () => {
  const exe = findChrome();
  if (!exe) { console.error('找不到 chrome（可用 CHROME_EXE 指定）'); process.exit(2); }
  const port = 9800 + Math.floor(Math.random() * 400);
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port,
    '--user-data-dir=' + path.join(os.tmpdir(), 'cdp-bell3d-' + port),
    '--hide-scrollbars', '--allow-file-access-from-files', '--disable-gpu',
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

  await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable');
  await setViewport(1280, 800);
  await S('Page.navigate', { url: PAGE });
  await sleep(3000);

  /* 1. WebGL 真起来了 */
  ok('three 已加载（REVISION=160）', String(await ev('window.THREE && THREE.REVISION')) === '160',
    'rev=' + await ev('window.THREE && THREE.REVISION'));
  ok('逻辑内核已加载', await ev('typeof window.BellCore === "object"'));
  ok('渲染器创建成功', await ev('!!(window.__BELL && __BELL.renderer())'));
  const tri = await ev('__BELL.renderer().info.render.triangles');
  ok('真的画出三角形（非黑屏，triangles>500）', tri > 500, 'triangles=' + tri);
  const ctx = await ev('(()=>{const c=__BELL.renderer().domElement;return {cw:c.clientWidth,ch:c.clientHeight};})()');
  ok('canvas 铺满视口', ctx.cw >= 1200 && ctx.ch >= 760, JSON.stringify(ctx));

  /* 2. 场景构成 */
  const meshes = await ev('(()=>{let n=0;__BELL.scene().traverse(o=>{if(o.isMesh||o.isPoints||o.isLineSegments)n++});return n;})()');
  ok('场景对象数 ≥ 15（球道/五钟/横梁/球/拖尾/粒子/星空）', meshes >= 15, 'n=' + meshes);
  ok('五口编钟是 LatheGeometry 真 3D 旋转体',
    await ev('(()=>{let n=0;__BELL.scene().traverse(o=>{if(o.geometry&&o.geometry.type==="LatheGeometry")n++});return n;})()') >= 5);
  ok('相机是 3/4 侧视（x≠0，否则球道无纵深）',
    Math.abs(await ev('__BELL.camera().position.x')) > 0.5);

  /* 3. 关键物体投影在 NDC±1 内 */
  const proj = await ev(`(()=>{
    const c=__BELL.camera(), B=__BELL.core;
    const bells=B.BELL_X.map(x=>{const v=new THREE.Vector3(x,1.3,B.BELL_Z).project(c);return [+v.x.toFixed(2),+v.y.toFixed(2)];});
    const ball=new THREE.Vector3(0,B.BALL_R,B.START_Z).project(c);
    return {bells, ball:[+ball.x.toFixed(2),+ball.y.toFixed(2)]};
  })()`);
  const inView = p => Math.abs(p[0]) < 1 && Math.abs(p[1]) < 1;
  ok('桌面：五口钟都在画面内', proj.bells.every(inView), JSON.stringify(proj.bells));
  ok('桌面：光球在画面内', inView(proj.ball), JSON.stringify(proj.ball));
  ok('桌面：球与钟阵在画面上分得开（NDC 距离>0.3）',
    Math.hypot(proj.bells[2][0]-proj.ball[0], proj.bells[2][1]-proj.ball[1]) > 0.3,
    'ball=' + JSON.stringify(proj.ball) + ' mid=' + JSON.stringify(proj.bells[2]));

  /* 4. 竖屏单独调（水平视野只有横屏 1/2.6） */
  const deskCam = await ev('(()=>{const c=__BELL.camera();return {x:+c.position.x.toFixed(2),z:+c.position.z.toFixed(2)};})()');
  await setViewport(390, 844); await sleep(800);
  const mobCam = await ev('(()=>{const c=__BELL.camera();return {x:+c.position.x.toFixed(2),z:+c.position.z.toFixed(2),fov:+c.fov.toFixed(1)};})()');
  ok('竖屏相机比桌面更靠后', mobCam.z > deskCam.z, JSON.stringify(mobCam) + ' vs ' + JSON.stringify(deskCam));
  ok('竖屏 fov 不放大（≤56）', mobCam.fov <= 56, 'fov=' + mobCam.fov);
  const projM = await ev(`(()=>{
    const c=__BELL.camera(), B=__BELL.core;
    const bells=B.BELL_X.map(x=>{const v=new THREE.Vector3(x,1.3,B.BELL_Z).project(c);return [+v.x.toFixed(2),+v.y.toFixed(2)];});
    const ball=new THREE.Vector3(0,B.BALL_R,B.START_Z).project(c);
    return {bells,ball:[+ball.x.toFixed(2),+ball.y.toFixed(2)]};
  })()`);
  ok('竖屏：五口钟都在画面内', projM.bells.every(inView), JSON.stringify(projM.bells));
  ok('竖屏：光球在画面内', inView(projM.ball), JSON.stringify(projM.ball));
  await setViewport(1280, 800); await sleep(700);

  /* 5. 玩法闭环：真实投球撞钟得分 */
  await ev("document.getElementById('startBtn').click()"); await sleep(300);
  ok('点开始进入 play', await ev('__BELL.state().phase') === 'play');
  const before = await ev('__BELL.state().score');
  await ev('__BELL.throwAt(0)');               // 瞄准 L1 目标宫(0)
  await sleep(2200);                            // 球滚 15m 约 1.5~2s
  const after = await ev('__BELL.state().score');
  ok('真实投球撞对得分（玩法闭环通）', after > before, before + ' → ' + after);
  ok('撞钟后 hits≥1', await ev('__BELL.state().hits') >= 1);

  /* 6. 命中窗口连续无洞（aim 扫描 → 命中钟 index 单调） */
  const sweep = await ev(`(()=>{
    const B=__BELL.core, out=[];
    for(let a=-0.45;a<=0.45;a+=0.02){
      const x=B.predictLandX(a,0.55); let bi=-1,bd=1e9;
      B.BELL_X.forEach((bx,j)=>{const d=Math.abs(x-bx);if(d<bd){bd=d;bi=j;}});
      out.push(bd<=B.HIT_R?bi:-1);
    }
    return out;
  })()`);
  const valid = sweep.filter(x => x >= 0);
  ok('aim 扫描覆盖全部 5 口钟', new Set(valid).size === 5, 'set=' + [...new Set(valid)].join(','));
  let drops = 0;
  for (let i = 1; i < valid.length; i++) if (valid[i] < valid[i - 1]) drops++;
  ok('命中窗口连续无洞（钟 index 单调）', drops === 0, 'drops=' + drops);

  /* 7. 操作：按住拖动瞄准（瞄准线常驻）、在球道松手发射；点按钮/纯点击不误投 */
  const reset = `(()=>{const s=__BELL.state();s.ball.phase='ready';s.ball.x=0;s.ball.z=__BELL.core.START_Z;s.ball.vx=0;s.ball.vz=0;return 1;})()`;
  await ev(reset); await sleep(120);
  ok('已取消投出按钮', await ev('document.getElementById("fireBtn")===null'));

  // 纯点击（几乎无位移）松手 —— 不发射，防「到处点点点突然飞出去」
  await mouse('mousePressed', 640, 500);
  await mouse('mouseMoved', 642, 498);
  await mouse('mouseReleased', 642, 498);
  await sleep(150);
  ok('纯点击不发射（球仍就绪）', await ev('__BELL.state().ball.phase') === 'ready',
    'phase=' + await ev('__BELL.state().ball.phase'));

  // 向右下起手、向左上滑（aim<0）+ 向上给力，在球道（canvas）上松手 → 发射
  await ev(reset); await sleep(80);
  await mouse('mousePressed', 640, 680);
  for (let i = 1; i <= 6; i++) { await mouse('mouseMoved', 640 - i * 22, 680 - i * 42); await sleep(16); }
  await mouse('mouseReleased', 508, 428);
  await sleep(200);
  ok('球道内拖动松手即发射（phase=rolling）', await ev('__BELL.state().ball.phase') !== 'ready',
    'phase=' + await ev('__BELL.state().ball.phase'));
  ok('拖动更新了瞄准 aim<0', await ev('__BELL.aim().a') < 0, 'a=' + await ev('__BELL.aim().a'));
  ok('出手有前进速度 vz<0', await ev('__BELL.state().ball.vz') < 0);
  await sleep(2200);
  ok('球自动回位可再投', await ev('__BELL.state().ball.phase') === 'ready');

  // 瞄准线屏幕等距：投影后相邻点的屏幕间距应均匀（max/min < 2.2），杜绝「中间跳过去」
  const spread = await ev('__BELL.aimSpread()');
  ok('瞄准线投影点屏幕等距（max/min<2.2）', spread && spread.ratio < 2.2, JSON.stringify(spread));
  ok('瞄准线点数充足（≥18）', spread && spread.n >= 18, JSON.stringify(spread));

  // 落点环可见
  ok('落点环可见', await ev(`(()=>{const r=__BELL.scene().children.filter(o=>o.geometry&&o.geometry.type==='RingGeometry');return r.length>0&&r.some(o=>o.visible);})()`));

  /* 8. 结算冻结 & 静音持久化 */
  await ev("document.getElementById('stopBtn').click()"); await sleep(300);
  ok('收手进入结算页', await ev('__BELL.state().phase') === 'over');
  ok('结算页可见', await ev('document.getElementById("ovSummary").classList.contains("show")'));
  const frozen = await ev('__BELL.state().finalScore');
  await ev('__BELL.tick(0.03)');
  ok('结算后分数冻结', await ev('__BELL.state().score') === frozen);
  await ev("document.getElementById('againBtn').click()"); await sleep(200);
  ok('再来一趟回到 play', await ev('__BELL.state().phase') === 'play');

  /* 9. 零报错 */
  const errs = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown')
    .map(e => (e.params.exceptionDetails && e.params.exceptionDetails.text) || 'exception');
  const logs = cdp.events.filter(e => e.method === 'Log.entryAdded' && e.params.entry.level === 'error')
    .map(e => e.params.entry.text);
  ok('全程 0 个 JS 异常', errs.length === 0, errs.slice(0, 3).join(' | '));
  ok('全程 0 条 console error', logs.length === 0, logs.slice(0, 3).join(' | '));

  /* 10. 缺 _lib 时的兜底文案 */
  const fake = path.join(os.tmpdir(), 'bell3d-nolib-' + port);
  fs.mkdirSync(path.join(fake, 'game'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'games', '428-bell-chime', 'index.html'), path.join(fake, 'game', 'index.html'));
  fs.copyFileSync(path.join(ROOT, 'games', '428-bell-chime', 'game.js'), path.join(fake, 'game', 'game.js'));
  const { targetId: t2 } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId: s2 } = await cdp.send('Target.attachToTarget', { targetId: t2, flatten: true });
  await cdp.sendTo(s2, 'Page.enable');
  await cdp.sendTo(s2, 'Page.navigate', { url: 'file:///' + path.join(fake, 'game', 'index.html').replace(/\\/g, '/') });
  await sleep(1200);
  const gv = async expr => { const r = await cdp.sendTo(s2, 'Runtime.evaluate', { expression: expr, returnByValue: true }); return r.result ? r.result.value : undefined; };
  ok('缺 _lib 时兜底层亮出来', await gv('getComputedStyle(document.getElementById("glFail")).display') === 'flex');
  ok('缺 _lib 报「引擎」而非误报 WebGL', /引擎/.test(await gv('document.getElementById("gfTitle").textContent') || ''));
  await cdp.send('Target.closeTarget', { targetId: t2 });
  try { fs.rmSync(fake, { recursive: true, force: true }); } catch (e) {}

  console.log(results.join('\n'));
  console.log('\n鸣钟 3D：' + PASS + ' 通过, ' + FAIL + ' 失败');
  ws.close(); proc.kill();
  setTimeout(() => process.exit(FAIL ? 1 : 0), 250);
})().catch(e => { console.error('测试崩溃:', e.message); process.exit(2); });
