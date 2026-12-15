/* 476 蜂阵 · 真浏览器 CDP 冒烟（开局链路 / 真拖拽开火 / 击杀 / 静音 / 图鉴 / 结算 / auto / 移动端） */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const PAGE = 'file:///' + path.join(ROOT, 'games', '476-swarm-dive', 'index.html').replace(/\\/g, '/');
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
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.events = [];
    ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && this.pending.has(m.id)) { const p = this.pending.get(m.id); this.pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); } else if (m.method) this.events.push(m); });
  }
  send(method, params, sessionId) { const id = ++this.id; return new Promise((res, rej) => { this.pending.set(id, { res, rej }); this.ws.send(JSON.stringify({ id, method, params: params || {}, sessionId })); setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); rej(new Error('timeout ' + method)); } }, 20000); }); }
}
let PASS = 0, FAIL = 0;
const ok = (name, cond, extra) => { if (cond) { PASS++; console.log('  ✓ ' + name); } else { FAIL++; console.log('  ✗ ' + name + (extra === undefined ? '' : ' → ' + extra)); } };
(async () => {
  const exe = findChrome(); if (!exe) throw new Error('找不到 chrome-headless-shell');
  const port = 10600 + Math.floor(Math.random() * 300);
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + path.join(os.tmpdir(), 'cdp-swarm-' + port), '--hide-scrollbars', '--allow-file-access-from-files', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check', '--window-size=640,960'], { stdio: 'ignore' });
  let wsUrl = null;
  for (let i = 0; i < 70; i++) { try { const v = await (await fetch('http://127.0.0.1:' + port + '/json/version')).json(); if (v.webSocketDebuggerUrl) { wsUrl = v.webSocketDebuggerUrl; break; } } catch (e) { await sleep(150); } }
  if (!wsUrl) { proc.kill(); throw new Error('CDP 连不上'); }
  const ws = new WebSocket(wsUrl); await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
  const cdp = new CDP(ws); const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' }); const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => cdp.send(m, p, sessionId);
  const ev = async expr => { const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error('eval: ' + JSON.stringify(r.exceptionDetails).slice(0, 300)); return r.result.value; };
  const mouse = (type, x, y, buttons) => S('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: type === 'mousePressed' || type === 'mouseReleased' ? 1 : 0, buttons });
  const click = async (x, y) => { await mouse('mouseMoved', x, y, 0); await mouse('mousePressed', x, y, 1); await mouse('mouseReleased', x, y, 0); };
  const center = id => ev(`(()=>{const e=document.getElementById(${JSON.stringify(id)}),r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  const cvBox = () => ev(`(()=>{const r=document.getElementById('cv').getBoundingClientRect();return {l:r.left,t:r.top,w:r.width,h:r.height}})()`);

  await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: 640, height: 960, deviceScaleFactor: 1, mobile: false });
  await S('Page.navigate', { url: PAGE }); await sleep(1400);
  ok('测试钩子与内核就绪', await ev('!!window.__SWARM && !!window.SwarmSim && window.__SWARM.world.state==="ready"'));
  ok('BGM 引擎已加载', await ev('!!window.BGM'));
  ok('Canvas 世界已绘制（非全黑）', await ev(`(()=>{const c=document.getElementById('cv'),g=c.getContext('2d'),d=g.getImageData(240,400,1,1).data;return d[0]+d[1]+d[2]>12})()`));
  ok('开场遮罩可见', await ev('document.getElementById("ovStart").hidden===false'));

  /* ---------- 开局链路：真实 DOM 点击 ---------- */
  const bs = await center('btnStart'); await click(bs.x, bs.y); await sleep(320);
  ok('真点「投币」后开场遮罩消失', await ev('document.getElementById("ovStart").hidden===true'));
  ok('进入第 1 波 playing、三命', await ev('window.__SWARM.world.state==="playing" && window.__SWARM.world.wave===1 && window.__SWARM.world.lives===3'));
  ok('画布中心指针可达（无遮罩拦截）', await ev('document.elementFromPoint(innerWidth/2,innerHeight/2).id==="cv"'));

  /* ---------- 真实拖动：飞船跟手 + 按住开火 ---------- */
  const box = await cvBox();
  const py = (yLog) => box.t + yLog / 720 * box.h;
  const px = (xLog) => box.l + xLog / 480 * box.w;
  await mouse('mouseMoved', px(110), py(640), 0);
  await mouse('mousePressed', px(110), py(640), 1);
  await sleep(380);
  ok('按住画面：飞船朝指针移动', Math.abs(await ev('window.__SWARM.world.player.x') - 110) < 34, await ev('window.__SWARM.world.player.x'));
  ok('按住画面即自动开火（shots>0）', await ev('window.__SWARM.world.stats.shots>0 && window.__SWARM.world.input.firing===true'), await ev('window.__SWARM.world.stats.shots'));
  await mouse('mouseReleased', px(110), py(640), 0);
  await sleep(160);
  ok('松手即停火', await ev('window.__SWARM.world.input.firing===false'));

  /* ---------- 真实瞄准拖拽 4 秒：能打死敌机得分 ---------- */
  const shootAt = async () => {
    const p = await ev(`(()=>{const r=document.getElementById('cv').getBoundingClientRect();const w=window.__SWARM.world;let best=null;for(const e of w.enemies){if(e.alive&&(!best||e.y>best.y))best=e;}const ex=best?best.x:240;return {x:r.left+ex/480*r.width,y:r.top+640/720*r.height};})()`);
    await mouse('mouseMoved', p.x, p.y, 1);
  };
  await mouse('mousePressed', px(240), py(640), 1);
  const t0 = Date.now();
  while (Date.now() - t0 < 4200) { await shootAt(); await sleep(70); }
  const hit = await ev('({score:window.__SWARM.world.score,kills:window.__SWARM.world.stats.kills,chain:window.__SWARM.world.stats.bestChain,wave:window.__SWARM.world.wave})');
  ok('真实拖拽瞄准 4 秒能击落敌机得分', hit.score > 0 && hit.kills >= 1, JSON.stringify(hit));
  ok('击落计入连击', hit.chain >= 1, hit.chain);
  ok('HUD 得分与内部一致', String(hit.score) === await ev('document.getElementById("score").textContent'), await ev('document.getElementById("score").textContent'));
  await mouse('mouseReleased', px(240), py(640), 0);

  /* ---------- 静音联动 BGM ---------- */
  const mb = await center('btnMute'); await click(mb.x, mb.y); await sleep(120);
  ok('静音：存档与 BGM 同步', await ev('window.__SWARM.save.muted===true && window.BGM.state().muted===true'));
  await click(mb.x, mb.y); await sleep(120);
  ok('取消静音恢复 BGM', await ev('window.__SWARM.save.muted===false && window.BGM.state().muted===false'));

  /* ---------- 图鉴 ---------- */
  const bb = await center('btnBook'); await click(bb.x, bb.y); await sleep(150);
  ok('图鉴打开、5 条蜂种', await ev('document.getElementById("ovBook").hidden===false && document.querySelectorAll("#bookList .book-item").length===5'));
  ok('图鉴里已有击落记录（非全锁）', await ev('document.querySelectorAll("#bookList .book-item:not(.locked)").length>=1'));
  const bk = await center('btnBookBack'); await click(bk.x, bk.y); await sleep(120);
  ok('图鉴可关闭', await ev('document.getElementById("ovBook").hidden===true'));

  /* ---------- 结算：真实子弹打空最后一条命 ---------- */
  await ev('(()=>{const w=window.__SWARM.world;w.lives=1;w.shields=0;w.player.invuln=0;w.ebullets.push({x:w.player.x,y:w.player.y,vx:0,vy:0});})()');
  await sleep(500);
  ok('生命归零进入结算遮罩', await ev('window.__SWARM.world.state==="over" && document.getElementById("ovResult").hidden===false'));
  ok('最佳与累计成绩已持久化', await ev('window.__SWARM.save.best>0 && window.__SWARM.save.total>0 && window.__SWARM.save.codex.drone+window.__SWARM.save.codex.soldier>0'), await ev('JSON.stringify({b:window.__SWARM.save.best,t:window.__SWARM.save.total})'));
  ok('结算面板与得分一致', (await ev('document.getElementById("resTitle").textContent')) === String(await ev('window.__SWARM.world.score')));

  const ab = await center('btnAgain'); await click(ab.x, ab.y); await sleep(250);
  ok('「再投一枚币」重开：分数清零、满命', await ev('window.__SWARM.world.state==="playing" && window.__SWARM.world.score===0 && window.__SWARM.world.lives===3 && document.getElementById("ovResult").hidden===true'));

  /* ---------- 键盘兜底 ---------- */
  const kx0 = await ev('window.__SWARM.world.player.x');
  await S('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 });
  await sleep(260);
  await S('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 });
  ok('方向键也能移动飞船', (await ev('window.__SWARM.world.player.x')) < kx0 - 20, kx0 + ' -> ' + await ev('window.__SWARM.world.player.x'));

  /* ---------- auto 截图 ---------- */
  await S('Page.navigate', { url: PAGE + '?auto=1' }); await sleep(1300);
  ok('auto：autoshot 类 + 覆盖层隐藏', await ev('document.documentElement.classList.contains("autoshot") && document.getElementById("ovStart").hidden===true'));
  ok('auto：世界非空场（有敌机/有得分）', await ev('window.__SWARM.world.enemies.length>0 && window.__SWARM.world.score>0'), await ev('JSON.stringify({e:window.__SWARM.world.enemies.length,s:window.__SWARM.world.score})'));
  ok('auto：画面有亮像素（真实渲染）', await ev(`(()=>{const c=document.getElementById('cv'),g=c.getContext('2d'),d=g.getImageData(0,0,480,720).data;let n=0;for(let i=0;i<d.length;i+=4){if(d[i]+d[i+1]+d[i+2]>120)n++;}return n>2500;})()`), await ev(`(()=>{const c=document.getElementById('cv'),g=c.getContext('2d'),d=g.getImageData(0,0,480,720).data;let n=0;for(let i=0;i<d.length;i+=4){if(d[i]+d[i+1]+d[i+2]>120)n++;}return n;})()`));

  /* ---------- 移动端 ---------- */
  await S('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await S('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  await S('Page.navigate', { url: PAGE }); await sleep(1300);
  ok('移动视口无横向溢出', await ev('document.documentElement.scrollWidth<=window.innerWidth+2'));
  const ms = await center('btnStart');
  await S('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: ms.x, y: ms.y }] });
  await S('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(300);
  ok('移动端点开始 → 进入游戏', await ev('document.getElementById("ovStart").hidden===true && window.__SWARM.world.state==="playing"'));
  const mbox = await cvBox();
  const tx = mbox.l + 0.3 * mbox.w, ty = mbox.t + 0.88 * mbox.h;
  await S('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: tx, y: ty }] });
  await sleep(420);
  ok('移动触摸拖动：飞船跟手', Math.abs(await ev('window.__SWARM.world.player.x') - 0.3 * 480) < 40, await ev('window.__SWARM.world.player.x'));
  ok('移动触摸按住即开火', await ev('window.__SWARM.world.stats.shots>0 && window.__SWARM.world.input.firing===true'));
  await S('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(150);
  ok('移动端松手停火', await ev('window.__SWARM.world.input.firing===false'));

  const errs = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown' || (e.method === 'Log.entryAdded' && e.params.entry.level === 'error'));
  ok('全程零 JS 异常/控制台错误', errs.length === 0, errs.length ? JSON.stringify(errs.slice(0, 2)).slice(0, 400) : '');
  console.log('\n=== swarm-browser: ' + PASS + ' passed, ' + FAIL + ' failed ===');
  try { ws.close(); } catch (_) {} proc.kill(); process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
