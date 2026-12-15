// 447.1《玻璃弹珠 · 立体清台 3D》真浏览器 3D 专项测试（CDP + SwiftShader）。
// 3D 的失败几乎都以「画面不对」而非「报错」出现，所以全部在真浏览器里断言：
//   · WebGL 起不来 → 一片黑但 JS 不报错
//   · 相机角度不对 → 球跑到画面外，DOM 却正常
//   · 翻滚是假的 → 球在位移但姿态不变
//   · 结算提前/滞后 → 数量对了但 cleared 时机不对
// 用法：node tests/marble3d.test.cjs   （退出码 0 = 全过）
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const PAGE = 'file:///' + path.join(ROOT, 'games', '447.01-marble-sweep3d', 'index.html').replace(/\\/g, '/');
const sleep = ms => new Promise(r => setTimeout(r, ms));

function findChrome() {
  if (process.env.CHROME_EXE && fs.existsSync(process.env.CHROME_EXE)) return process.env.CHROME_EXE;
  const sys = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  if (fs.existsSync(sys)) return sys;
  const base = path.join(os.homedir(), 'AppData', 'Local', 'ms-playwright');
  if (!fs.existsSync(base)) return null;
  const dirs = fs.readdirSync(base).filter(d => d.startsWith('chromium_headless_shell-')).sort();
  for (const d of dirs.reverse()) for (const sub of fs.readdirSync(path.join(base, d))) {
    const exe = path.join(base, d, sub, 'chrome-headless-shell.exe');
    if (fs.existsSync(exe)) return exe;
  }
  return null;
}
class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.events = [];
    ws.addEventListener('message', ev => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) { const { res, rej } = this.pending.get(m.id); this.pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); }
      else if (m.method) this.events.push(m);
    });
  }
  send(method, params) { return this._raw({ method, params: params || {} }); }
  sendTo(sessionId, method, params) { return this._raw({ method, params: params || {}, sessionId }); }
  _raw(msg) {
    const id = ++this.id;
    return new Promise((res, rej) => { this.pending.set(id, { res, rej }); this.ws.send(JSON.stringify(Object.assign({ id }, msg))); setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); rej(new Error('timeout ' + msg.method)); } }, 25000); });
  }
}
let PASS = 0, FAIL = 0;
const results = [];
function ok(name, cond, detail) {
  const line = cond ? '  ✓ ' + name : '  ✗ ' + name + (detail ? '  →  ' + detail : '');
  results.push(line); if (cond) PASS++; else FAIL++;
}

(async () => {
  const exe = findChrome();
  if (!exe) { console.error('找不到 chrome（可用 CHROME_EXE 指定）'); process.exit(2); }
  const port = 10100 + Math.floor(Math.random() * 400);
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port,
    '--user-data-dir=' + path.join(os.tmpdir(), 'cdp-marble3d-' + port),
    '--hide-scrollbars', '--allow-file-access-from-files', '--disable-gpu',
    '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader',
    '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check',
    '--window-size=1280,800'], { stdio: 'ignore' });
  let wsUrl = null;
  for (let i = 0; i < 80; i++) {
    try { const v = await (await fetch('http://127.0.0.1:' + port + '/json/version')).json(); if (v.webSocketDebuggerUrl) { wsUrl = v.webSocketDebuggerUrl; break; } } catch (e) { await sleep(150); }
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
    if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception ? (r.exceptionDetails.exception.description || r.exceptionDetails.text) : r.exceptionDetails.text) + ' :: ' + expr.slice(0, 120));
    return r.result.value;
  };
  const mouse = async (type, x, y) => S('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: type === 'mouseMoved' ? 0 : 1, buttons: type === 'mousePressed' ? 1 : 0 });
  const setViewport = (w, h) => S('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 500 });

  await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable');
  await setViewport(1280, 800);
  await S('Page.navigate', { url: PAGE });
  await sleep(2200);

  /* 1. WebGL 真起来了 */
  ok('three 已加载（REVISION=160）', String(await ev('window.THREE && THREE.REVISION')) === '160');
  ok('BGM 引擎已加载', await ev('!!window.BGM'));
  ok('__SWEEP 钩子已挂', await ev('!!window.__SWEEP'));
  ok('降级层未误亮', !(await ev('document.getElementById("fail").classList.contains("show")')));
  const tri = await ev('__SWEEP.renderer().info.render.triangles');
  ok('真的画出三角形（非黑屏，triangles>500）', tri > 500, 'triangles=' + tri);
  /* 首页 showcase：地面1 + 粉笔圈1 + 4 组展示球×(实心主体球1 + 阴影1) = 10 mesh、4 个真球体。
     弹珠已改为「一颗实心球」，不再有半透明外壳/小内核/彩带环，故计数比旧分层版少。 */
  const meshes = await ev('(()=>{let n=0;__SWEEP.scene().traverse(o=>{if(o.isMesh)n++});return n;})()');
  ok('首页展示球是真 3D 网格（≥8，非 2D 贴花）', meshes >= 8, 'n=' + meshes);
  const spheres = await ev('(()=>{let n=0;__SWEEP.scene().traverse(o=>{if(o.geometry&&o.geometry.type==="SphereGeometry")n++});return n;})()');
  ok('首页展示球用真球体几何（≥4）', spheres >= 4, 'spheres=' + spheres);
  ok('渲染器是 WebGL', await ev('!!__SWEEP.renderer().getContext()'));
  ok('pixelRatio ≤ 1.6', await ev('__SWEEP.renderer().getPixelRatio()') <= 1.6);

  /* 2. 相机：正交 + 近正俯视（看成平面但不侧翻） */
  ok('相机是正交（OrthographicCamera）', await ev('__SWEEP.camera().isOrthographicCamera === true'));
  const cam = await ev('(()=>{const c=__SWEEP.camera();return {x:c.position.x,y:c.position.y,z:c.position.z};})()');
  ok('相机在正上方（y 远大于水平位移）', cam.y > 5 && cam.y > Math.abs(cam.z) * 3, JSON.stringify(cam));
  ok('倾角很小（|z|/y < 0.25，俯视看成平面）', Math.abs(cam.z) / cam.y < 0.25, 'ratio=' + (Math.abs(cam.z) / cam.y).toFixed(3));
  ok('相机 x 居中（不侧翻成竖轮）', Math.abs(cam.x) < 0.05, 'x=' + cam.x);

  /* 3. 开局：首页静态展示球，场景不空 */
  ok('开局前展示球存在（首页不空场）', await ev('(()=>{let n=0;__SWEEP.scene().traverse(o=>{if(o.isGroup&&o.visible)n++});return n;})()') >= 4);
  ok('首页遮罩可见', await ev('document.getElementById("ovHome").classList.contains("show")'));

  /* 4. 点开始 → 3D 弹珠对象按 CORE 数量建立 */
  await ev("document.getElementById('btnStart').click()"); await sleep(500);
  ok('点开始进入游戏态', await ev('__SWEEP.state.started === true'));
  const oc = await ev('__SWEEP.objCount()');
  ok('3D 弹珠对象 = 6 目标珠 + 2 母珠 = 8', oc === 8, 'objCount=' + oc);
  /* 开局后每珠 = 1 实心主体球(grp) + 高光 + 阴影 = 3 mesh，8 珠 = 24；
     加地面/粉笔圈/showcase 常驻 8 = 34，其中 SphereGeometry = 8 主体 + 8 高光 + showcase 4 = 20。 */
  const meshesIn = await ev('(()=>{let n=0;__SWEEP.scene().traverse(o=>{if(o.isMesh)n++});return n;})()');
  ok('开局场景 mesh ≥ 30（每珠实心球/高光/阴影齐全）', meshesIn >= 30, 'n=' + meshesIn);
  const spheresIn = await ev('(()=>{let n=0;__SWEEP.scene().traverse(o=>{if(o.geometry&&o.geometry.type==="SphereGeometry")n++});return n;})()');
  ok('开局真 3D 球体几何 ≥ 16（每珠实心球+高光）', spheresIn >= 16, 'spheres=' + spheresIn);
  /* 回归断言：珠子必须是不透明实心球，绝不能再套半透明外壳（气泡感） */
  const ghost = await ev(`(()=>{
    const S=__SWEEP.scene(); let big=0, bad=0;
    S.traverse(o=>{ if(!o.isMesh||!o.geometry||o.geometry.type!=='SphereGeometry')return;
      const r=(o.geometry.parameters||{}).radius||0; if(r<0.08)return; big++;
      const m=o.material; if(m.transparent||m.opacity<1) bad++; });
    return {big:big, bad:bad};
  })()`);
  ok('弹珠是不透明实心球（无半透明外壳/气泡感）', ghost.big >= 8 && ghost.bad === 0, JSON.stringify(ghost));
  ok('HUD 显示圈内剩 6 颗', /剩 6/.test(await ev('document.getElementById("oppLeft").textContent')));
  ok('对手名牌显示对手名', /二狗子/.test(await ev('document.getElementById("nametag").textContent')));

  /* 5. 关键物体投影在 NDC±1 内（桌面 + 竖屏） */
  const proj = await ev(`(()=>{
    const s=__SWEEP.state.sim, out=[];
    s.marbles.forEach(m=>{ if(!m.alive) return; const v=__SWEEP.ndc(m.x,m.y); out.push([+v.x.toFixed(3),+v.y.toFixed(3)]); });
    const e=__SWEEP.ndc(300,0);
    return {balls:out, edge:[+e.x.toFixed(3),+e.y.toFixed(3)]};
  })()`);
  const inView = p => Math.abs(p[0]) < 1 && Math.abs(p[1]) < 1;
  ok('桌面：所有弹珠都在画面内（NDC±1）', proj.balls.every(inView), JSON.stringify(proj.balls));
  ok('桌面：粉笔圈边缘在画面内', inView(proj.edge), JSON.stringify(proj.edge));
  ok('桌面：圈半径占画面有效比例（NDC 0.35~0.95）', Math.abs(proj.edge[0]) > 0.35 && Math.abs(proj.edge[0]) < 0.95, 'edgeX=' + proj.edge[0]);

  await setViewport(390, 844); await sleep(700);
  const projM = await ev(`(()=>{
    const s=__SWEEP.state.sim, out=[];
    s.marbles.forEach(m=>{ if(!m.alive) return; const v=__SWEEP.ndc(m.x,m.y); out.push([+v.x.toFixed(3),+v.y.toFixed(3)]); });
    return {balls:out, edge:__SWEEP.ndc(300,0), left:__SWEEP.camera().left, right:__SWEEP.camera().right, top:__SWEEP.camera().top};
  })()`);
  ok('竖屏：所有弹珠仍在画面内（后撤相机生效）', projM.balls.every(inView), JSON.stringify(projM.balls));
  ok('竖屏：粉笔圈左右缘不撑出画面', Math.abs(projM.edge.x) < 1, 'edgeX=' + projM.edge.x);
  ok('竖屏：正交视野按比例调整（top > 桌面）', projM.top > 1.7, 'top=' + projM.top.toFixed(3));
  await setViewport(1280, 800); await sleep(600);

  /* 6. 真 3D 翻滚：球位移的同时姿态四元数真的变了（不是 2D 贴花假转）。
        滚动是连续累积的，最终姿态可能恰好回到接近整圈 → 采样整段过程取峰值偏离，
        比只测某一时刻的「非单位」更稳。 */
  const q0 = JSON.parse(await ev('JSON.stringify(__SWEEP.quatOf("ps"))'));
  await ev('__SWEEP.shoot(-Math.PI/2, 0.85)'); // 母珠向上弹，必滚动
  let devMax = 0, q1 = q0;
  for (let i = 0; i < 8; i++) {
    await sleep(90);
    q1 = JSON.parse(await ev('JSON.stringify(__SWEEP.quatOf("ps"))'));
    devMax = Math.max(devMax, Math.abs(q1[0]) + Math.abs(q1[1]) + Math.abs(q1[2]));
  }
  ok('出杆后母珠 3D 姿态改变（真翻滚）', q0.join() !== q1.join(), 'devMax=' + devMax.toFixed(4));
  ok('滚动过程姿态明显偏离单位四元数（非 2D 贴花假转）', devMax > 0.15, 'devMax=' + devMax.toFixed(4));
  ok('姿态四元数仍是规范化的', Math.abs(Math.hypot(q1[0], q1[1], q1[2], q1[3]) - 1) < 0.01);

  /* 等物理收敛 + AI 回合 → 回到玩家（轮转不死锁） */
  let backToP = false, lastPh = '';
  for (let i = 0; i < 60; i++) {
    await sleep(300);
    const ph = await ev('__SWEEP.state.sim.phase + "|" + __SWEEP.state.sim.turn');
    lastPh = ph;
    if (ph === 'p_aim|P') { backToP = true; break; }
  }
  ok('一杆打完 → 轮转回玩家（AI 陪练不死锁）', backToP, lastPh);

  /* 7. 真实拖拽手势能触发（三条件防误投） */
  const shotsBefore = await ev('__SWEEP.state.sim.shotsP');
  await mouse('mousePressed', 640, 560);
  await mouse('mouseMoved', 642, 558);
  await mouse('mouseReleased', 642, 558);
  await sleep(150);
  ok('纯点击不发射（位移 < 18px 视为取消）', await ev('__SWEEP.state.sim.shotsP') === shotsBefore);
  await mouse('mousePressed', 640, 620);
  for (let i = 1; i <= 6; i++) { await mouse('mouseMoved', 640 - i * 14, 620 - i * 26); await sleep(14); }
  await mouse('mouseReleased', 556, 464);
  await sleep(200);
  ok('画面内拖拽松手即发射', await ev('__SWEEP.state.sim.shotsP') > shotsBefore,
    'shots ' + shotsBefore + ' → ' + await ev('__SWEEP.state.sim.shotsP'));

  /* 8. 清台结算：全部弹出后才结算，数量不为 0 时不结算 */
  await ev('__SWEEP.startRound(0, false)'); await sleep(200);
  /* 同一同步块内 settle + 显式同步一帧 HUD 再读文本：
     手动注入绕过了事件链，也避免下一帧 AI 出杆造成「剩 5」读数抖动。 */
  const notYet = await ev(`(()=>{const S=__SWEEP.state.sim;
    const bs=S.marbles.filter(m=>!m.shooter&&m.alive);
    bs[0].alive=false; bs[0].out=true; bs[0].scored=true;
    S.outsLast=0; S.lastOwner='P'; S.phase='physics';
    S.marbles.forEach(m=>{m.vx=0;m.vy=0;}); S.settle();
    __SWEEP.updateHUD();
    return {phase:S.phase, left:S.targetsLeft(), hud:document.getElementById("oppLeft").textContent};})()`);
  ok('只弹出 1 颗（还剩 5 颗）→ 不结算', notYet.phase !== 'cleared', JSON.stringify(notYet));
  ok('HUD 同步显示剩余数', /剩 5/.test(notYet.hud), notYet.hud);
  await ev('__SWEEP.forceClear()'); await sleep(1100);
  ok('全部弹出 → cleared', await ev('__SWEEP.state.sim.phase') === 'cleared');
  ok('清台结算卡出现（延时演出后）', await ev('document.getElementById("ovClear").classList.contains("show")'));
  ok('结算卡有星', await ev('document.querySelectorAll("#clearStars i.on").length') >= 1);
  ok('结算文案写明「全圈清台」', /清台/.test(await ev('document.getElementById("clearNote").textContent')));
  ok('本地存了星级', await ev('localStorage.getItem("ms3d_stars")') !== null);

  /* 9. noop 恒 0（浏览器层） */
  await ev('document.getElementById("btnReplay").click()'); await sleep(300);
  const noop = await ev('(()=>{const S=__SWEEP.state.sim;return {p:S.phase,score:S.scoreP,shotsA:S.shotsA};})()');
  ok('重开后回到 p_aim', noop.p === 'p_aim');
  await sleep(1600);
  const noop2 = await ev('(()=>{const S=__SWEEP.state.sim;return {p:S.phase,score:S.scoreP,shotsA:S.shotsA};})()');
  ok('不操作 1.6s：phase 仍 p_aim', noop2.p === 'p_aim', noop2.p);
  ok('不操作：score 恒 0', noop2.score === 0);
  ok('不操作：AI 不自行出杆', noop2.shotsA === 0);

  /* 10. 静音联动 BGM + 持久化 */
  const mb = await ev(`(()=>{const r=document.getElementById('btnMute').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()`);
  await ev("document.getElementById('btnMute').click()"); await sleep(150);
  ok('静音后 BGM 同步静音', await ev('window.BGM && BGM.state().muted === true'));
  await ev("document.getElementById('btnMute').click()"); await sleep(150);
  ok('取消静音后 BGM 恢复', await ev('window.BGM && BGM.state().muted === false'));
  ok('静音状态落盘', await ev('localStorage.getItem("ms3d_muted")') !== null);

  /* 11. 暂停冻结物理 */
  await ev('__SWEEP.startRound(0, false)'); await sleep(150);
  await ev("document.getElementById('btnPause').click()"); await sleep(200);
  ok('暂停面板出现', await ev('document.getElementById("ovPause").classList.contains("show")'));
  const phaseP = await ev('__SWEEP.state.sim.phase');
  await ev('__SWEEP.shoot(0, 0.5)');
  await sleep(500);
  ok('暂停时物理冻结（phase 不变）', await ev('__SWEEP.state.sim.phase') === phaseP, phaseP);
  await ev("document.getElementById('btnResume').click()"); await sleep(150);
  ok('继续后暂停面板收起', !(await ev('document.getElementById("ovPause").classList.contains("show")')));

  /* 12. 缺 _lib 时的兜底：报「引擎」而非误报 WebGL，绝不黑屏 */
  const fake = path.join(os.tmpdir(), 'marble3d-nolib-' + port);
  fs.mkdirSync(path.join(fake, 'game'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'games', '447.01-marble-sweep3d', 'index.html'), path.join(fake, 'game', 'index.html'));
  fs.copyFileSync(path.join(ROOT, 'games', '447.01-marble-sweep3d', 'game.js'), path.join(fake, 'game', 'game.js'));
  const { targetId: t2 } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId: s2 } = await cdp.send('Target.attachToTarget', { targetId: t2, flatten: true });
  await cdp.sendTo(s2, 'Page.enable');
  await cdp.sendTo(s2, 'Page.navigate', { url: 'file:///' + path.join(fake, 'game', 'index.html').replace(/\\/g, '/') });
  await sleep(1200);
  const gv = async expr => { const r = await cdp.sendTo(s2, 'Runtime.evaluate', { expression: expr, returnByValue: true }); return r.result ? r.result.value : undefined; };
  ok('缺 _lib 时兜底层亮出来', await gv('document.getElementById("fail").classList.contains("show")'));
  ok('缺 _lib 报「引擎」而非误报 WebGL', /引擎/.test(await gv('document.getElementById("failTitle").textContent') || ''));
  await cdp.send('Target.closeTarget', { targetId: t2 });
  try { fs.rmSync(fake, { recursive: true, force: true }); } catch (e) {}

  /* 13. 零报错 */
  const errs = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown')
    .map(e => (e.params.exceptionDetails && e.params.exceptionDetails.text) || 'exception');
  const logs = cdp.events.filter(e => e.method === 'Log.entryAdded' && e.params.entry.level === 'error')
    .map(e => e.params.entry.text);
  ok('全程 0 个 JS 异常', errs.length === 0, errs.slice(0, 3).join(' | '));
  ok('全程 0 条 console error', logs.length === 0, logs.slice(0, 3).join(' | '));

  console.log(results.join('\n'));
  console.log('\n玻璃弹珠 3D：' + PASS + ' 通过, ' + FAIL + ' 失败');
  ws.close(); proc.kill();
  setTimeout(() => process.exit(FAIL ? 1 : 0), 250);
})().catch(e => { console.error('测试崩溃:', e.message); process.exit(2); });
