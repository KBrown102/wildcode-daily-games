'use strict';
/* 483 拂布 · Cloth Flick — real-browser CDP smoke (start-chain + real gesture). */
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const FOLDER = path.join(ROOT, 'games', '483-cloth-flick');
const PAGE = 'file:///' + path.join(FOLDER, 'index.html').replace(/\\/g, '/');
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
    ws.addEventListener('message', ev => { const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) { const p = this.pending.get(m.id); this.pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
      else if (m.method) this.events.push(m); }); }
  send(method, params, sessionId) { const id = ++this.id; return new Promise((res, rej) => {
    this.pending.set(id, { res, rej }); this.ws.send(JSON.stringify({ id, method, params: params || {}, sessionId }));
    setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); rej(new Error('timeout ' + method)); } }, 20000); }); }
}
let P = 0, F = 0; const ok = (n, c, e) => { if (c) { P++; console.log('  ✓ ' + n); } else { F++; console.log('  ✗ ' + n + (e === undefined ? '' : ' → ' + e)); } };

(async () => {
  const exe = findChrome(); if (!exe) throw new Error('找不到 Chrome');
  const port = 13000 + Math.floor(Math.random() * 400);
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + path.join(os.tmpdir(), 'cdp-cloth-' + Date.now()),
    '--hide-scrollbars', '--allow-file-access-from-files', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check', '--window-size=1000,900'], { stdio: 'ignore' });
  let wsUrl = null;
  for (let i = 0; i < 70; i++) { try { const v = await (await fetch('http://127.0.0.1:' + port + '/json/version')).json(); if (v.webSocketDebuggerUrl) { wsUrl = v.webSocketDebuggerUrl; break; } } catch (e) { await sleep(150); } }
  if (!wsUrl) { proc.kill(); throw new Error('CDP 连不上'); }
  const ws = new WebSocket(wsUrl); await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
  const cdp = new CDP(ws);
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => cdp.send(m, p, sessionId);
  const ev = async expr => { const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error('eval ' + JSON.stringify(r.exceptionDetails).slice(0, 500)); return r.result.value; };
  const mouse = (type, x, y, buttons) => S('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: type === 'mousePressed' || type === 'mouseReleased' ? 1 : 0, buttons });
  const click = async (x, y) => { await mouse('mouseMoved', x, y, 0); await mouse('mousePressed', x, y, 1); await mouse('mouseReleased', x, y, 0); };
  const center = sel => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}),r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()`);
  const nav = async url => { await S('Page.navigate', { url }); await sleep(700); };

  await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: 1000, height: 900, deviceScaleFactor: 1, mobile: false });
  await nav(PAGE);

  console.log('=== 483 拂布 真浏览器冒烟 ===');
  ok('内核与游戏钩子就绪', await ev('!!window.__CLOTH && !!window.ClothSim && window.__CLOTH.state()===null'));
  ok('BGM 引擎已加载', await ev('!!window.BGM'));
  ok('独立运行显示语言切换', await ev('!!document.querySelector(".game-lang-select")'));
  await ev('(()=>{const s=document.querySelector(".game-lang-select");s.value="zh";s.dispatchEvent(new Event("change",{bubbles:true}));})()');
  ok('中文标题与按钮无英文混排', await ev('document.title.includes("拂布") && document.getElementById("btnStart").textContent==="摆好桌子"'));
  await ev('(()=>{const s=document.querySelector(".game-lang-select");s.value="en";s.dispatchEvent(new Event("change",{bubbles:true}));})()');
  ok('英文界面无中文残留', await ev('(()=>{const c=document.body.cloneNode(true);c.querySelectorAll("select").forEach(n=>n.remove());return document.title.indexOf("Cloth Flick")>=0 && !/[\\u4e00-\\u9fff]/.test(c.innerText);})()'));
  ok('画布已绘制非空餐桌', await ev(`(()=>{const c=document.getElementById('game'),d=c.getContext('2d').getImageData(0,0,960,620).data;let n=0;for(let i=0;i<d.length;i+=400)if(d[i]+d[i+1]+d[i+2]>80)n++;return n>2000})()`));
  ok('开始遮罩可见、结果遮罩隐藏', await ev('document.getElementById("ovStart").hidden===false && document.getElementById("ovResult").hidden===true'));

  // ---- start chain: real DOM click -> overlay gone -> pointer reaches canvas ----
  let p = await center('#btnStart'); await click(p.x, p.y); await sleep(200);
  ok('真点开始后遮罩消失', await ev('document.getElementById("ovStart").hidden===true'));
  ok('对局进入 playing、有餐具、分数 0', await ev('window.__CLOTH.state().phase==="playing" && window.__CLOTH.state().dishes.length>=3 && window.__CLOTH.state().score===0'));
  ok('游戏区指针可达（无全屏遮挡）', await ev('(()=>{const e=document.elementFromPoint(innerWidth/2,innerHeight/2);return e&&e.id==="game";})()'));

  // ---- real gesture: flick the cloth corner fast, away from paperweight ----
  const geo = await ev(`(()=>{const s=window.__CLOTH.state();const sa=s.blockerAngle+Math.PI;return{
    x:495-Math.cos(sa)*330, y:310-Math.sin(sa)*210,
    dx:Math.cos(sa), dy:Math.sin(sa), before:s.score};})()`);
  const cvRect = await ev(`(()=>{const r=document.getElementById('game').getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height};})()`);
  const gx = cvRect.x + geo.x / 960 * cvRect.w;
  const gy = cvRect.y + geo.y / 620 * cvRect.h;
  const gdx = geo.dx / 960 * cvRect.w, gdy = geo.dy / 620 * cvRect.h;
  await mouse('mouseMoved', gx, gy, 0);
  await mouse('mousePressed', gx, gy, 1);
  for (let i = 1; i <= 6; i++) { await mouse('mouseMoved', gx + gdx * 26 * i, gy + gdy * 26 * i, 1); await sleep(8); }
  await mouse('mouseReleased', gx + gdx * 156, gy + gdy * 156, 0);
  await sleep(60);
  const flicked = await ev('window.__CLOTH.state().cloth.active || window.__CLOTH.state().cloth.travel>0 || window.__CLOTH.state().score>'+geo.before);
  await ev('window.__CLOTH.tick(600)');
  ok('真实快速手势抽出桌布并结算得分', flicked && await ev('window.__CLOTH.state().score>'+geo.before), await ev('JSON.stringify({s:window.__CLOTH.state().score,p:window.__CLOTH.state().phase,flicked:'+flicked+'})'));

  // ---- hook-driven perfect flick (deterministic safe angle) ----
  await ev('window.__CLOTH.start()'); await sleep(120);
  await ev('window.__CLOTH.safeFlick(1)');
  await ev('window.__CLOTH.tick(600)');
  ok('快抽避镇纸：满桌保住 + perfect 奖', await ev('window.__CLOTH.state().lastResult && window.__CLOTH.state().lastResult.perfect===true'), await ev('JSON.stringify(window.__CLOTH.state().lastResult)'));
  ok('分数写入 HUD', await ev('parseInt(document.getElementById("score").textContent)>0'));

  // ---- charm + collection + mute ----
  ok('稳手护符 HUD 有显示', await ev('document.getElementById("charms").textContent.length>0'));
  await ev('window.__CLOTH.advance()'); await sleep(80);
  await ev('(()=>{const s=window.__CLOTH.state();window.__CLOTH.sim.flick(s,0.2,s.blockerAngle);})()'); await sleep(700);
  let p2 = await center('#btnBook'); await click(p2.x, p2.y); await sleep(120);
  ok('餐具图鉴打开且有 5 格', await ev('document.getElementById("ovBook").hidden===false && document.querySelectorAll(".book-cell").length===5'));
  await ev('document.getElementById("btnBookClose").click()'); await sleep(80);
  ok('图鉴关闭后回到游戏（遮罩全隐藏）', await ev('document.getElementById("ovBook").hidden===true && document.getElementById("ovStart").hidden===true && document.getElementById("ovResult").hidden===true'));
  await ev('document.getElementById("btnMute").click()'); await sleep(60);
  ok('静音按钮联动 BGM（两者同状态）', await ev('(()=>{const b=document.getElementById("btnMute");const m=window.BGM&&window.BGM.isMuted();return b.textContent==="×" ? m===true : m===false;})()'));
  await ev('document.getElementById("btnMute").click()'); await sleep(40);
  ok('取消静音后音量回来', await ev('document.getElementById("btnMute").textContent==="♪" && (!window.BGM||window.BGM.isMuted()===false)'));

  // ---- settle -> result -> again ----
  await ev('window.__CLOTH.start()'); await sleep(100);
  await ev('window.__CLOTH.safeFlick(0.15)');
  await ev('window.__CLOTH.tick(600)');
  await sleep(200);
  ok('全灭进入结算页', await ev('document.getElementById("ovResult").hidden===false && window.__CLOTH.state().phase==="over"'), await ev('JSON.stringify({p:window.__CLOTH.state().phase,lr:window.__CLOTH.state().lastResult})'));
  p2 = await center('#btnAgain'); await click(p2.x, p2.y); await sleep(160);
  ok('再来一桌遮罩消失且重新 playing', await ev('document.getElementById("ovResult").hidden===true && window.__CLOTH.state().phase==="playing" && window.__CLOTH.state().table===0'));

  // ---- auto preview ----
  await nav(PAGE + '?auto=1');
  ok('auto 模式隐藏遮罩且非空场', await ev('document.documentElement.classList.contains("autoshot") && document.getElementById("ovStart").hidden===true'));
  ok('auto 画布渲染出餐具', await ev(`(()=>{const s=window.__CLOTH.state();return !!s && s.dishes.length>=3;})()`));

  // ---- isolated directory (only the game folder copied) -> local i18n fallback ----
  const iso = path.join(os.tmpdir(), 'cloth-iso-' + Date.now());
  fs.mkdirSync(iso, { recursive: true });
  for (const f of fs.readdirSync(FOLDER)) fs.copyFileSync(path.join(FOLDER, f), path.join(iso, f));
  const isoPage = 'file:///' + path.join(iso, 'index.html').replace(/\\/g, '/');
  await nav(isoPage);
  ok('孤立目录（无 _lib）仍能开局、语言层兜底生效', await ev('!!window.__CLOTH && !!document.querySelector(".game-lang-select")'));
  await ev('document.getElementById("btnStart").click()'); await sleep(120);
  ok('孤立目录真开局且无崩溃', await ev('window.__CLOTH.state() && window.__CLOTH.state().phase==="playing"'));

  // ---- mobile touch viewport ----
  await S('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await nav(PAGE);
  await ev('document.getElementById("btnStart").click()'); await sleep(120);
  ok('移动端 playing 且画布在视口内', await ev('(()=>{const r=document.getElementById("game").getBoundingClientRect();return window.__CLOTH.state().phase==="playing" && r.width<=innerWidth+1 && r.left>=-1;})()'));

  // ---- zero console errors / exceptions (exclude the isolated-dir _lib 404s, which are expected & handled by fallback) ----
  const errs = cdp.events.filter(e => {
    if (e.method === 'Runtime.exceptionThrown') return true;
    if (e.method === 'Log.entryAdded' && e.params.entry.level === 'error') {
      const u = e.params.entry.url || '';
      if (u.indexOf('_lib/') >= 0 && e.params.entry.text.indexOf('ERR_FILE_NOT_FOUND') >= 0) return false;
      return true;
    }
    return false;
  });
  ok('全程零 JS 异常 / 零 console.error（排除预期的 _lib 404）', errs.length === 0, errs.slice(0, 3).map(e => JSON.stringify(e.params).slice(0, 160)).join(' | '));

  console.log('\n结果: ' + P + '/' + (P + F));
  ws.close(); proc.kill();
  process.exit(F ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(2); });
