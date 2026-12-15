/* 475 投石机 · 真浏览器 CDP 冒烟 */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const PAGE = 'file:///' + path.join(ROOT, 'games', '475-trebuchet', 'index.html').replace(/\\/g, '/');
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
  const port = 10400 + Math.floor(Math.random() * 200);
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + path.join(os.tmpdir(), 'cdp-treb-' + port), '--hide-scrollbars', '--allow-file-access-from-files', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check', '--window-size=720,1160'], { stdio: 'ignore' });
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

  await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: 720, height: 1160, deviceScaleFactor: 1, mobile: false });
  await S('Page.navigate', { url: PAGE }); await sleep(1500);
  ok('测试钩子与物理内核就绪', await ev('!!window.__TREB && !!window.TB'));
  ok('BGM 引擎已加载', await ev('!!window.BGM'));
  ok('Canvas 世界已绘制', await ev(`(()=>{const d=document.getElementById('cv').getContext('2d').getImageData(360,500,1,1).data;return d[0]+d[1]+d[2]>30})()`));

  const bs = await center('btnStart'); await click(bs.x, bs.y); await sleep(250);
  ok('真点开始后遮罩消失', await ev('document.getElementById("ovStart").hidden===true'));
  ok('进入 ready 且余石 5', await ev('window.__TREB.world.phase==="ready" && window.__TREB.world.shotsLeft===5'));
  ok('画布指针可达无遮罩拦截', await ev('document.elementFromPoint(360,650).id==="cv"'));

  await click(360, 650); await sleep(120);
  ok('轻点不会误发射', await ev('window.__TREB.world.shotsLeft===5 && window.__TREB.world.phase==="ready"'));
  await mouse('mouseMoved', 250, 650, 0); await mouse('mousePressed', 250, 650, 1); await mouse('mouseMoved', 400, 650, 1); await mouse('mouseReleased', 400, 650, 0);
  await sleep(2600);
  const shot = await ev('({shots:window.__TREB.world.shotsLeft,score:window.__TREB.world.score,fallen:window.TB.stats(window.__TREB.world).fallen,bells:window.TB.stats(window.__TREB.world).bells})');
  ok('真实拖拽松手完成发射', shot.shots === 4, JSON.stringify(shot));
  ok('真实浏览器中木塔倒塌并得分', shot.fallen >= 5 && shot.score > 0, JSON.stringify(shot));
  ok('真实命中敲响金铃', shot.bells >= 1, JSON.stringify(shot));

  const mb = await center('btnMute'); await click(mb.x, mb.y); await sleep(100);
  ok('静音存档与 BGM 同步', await ev('window.__TREB.save.muted===true && window.BGM.state().muted===true'));
  await click(mb.x, mb.y); await sleep(100);
  ok('取消静音恢复 BGM', await ev('window.__TREB.save.muted===false && window.BGM.state().muted===false'));

  const bb = await center('btnBook'); await click(bb.x, bb.y); await sleep(100);
  ok('弹药谱含三种弹药', await ev('document.querySelectorAll("#bookList .book-item").length===3'));
  await click((await center('btnBookBack')).x, (await center('btnBookBack')).y);

  await ev('window.__TREB.world.phase="ready";window.__TREB.world.shotsLeft=1;window.TB.launch(window.__TREB.world,window.TB.RELEASE_DEFAULT,.86,"stone")'); await sleep(8000);
  ok('五发流程进入结算遮罩', await ev('window.__TREB.world.phase==="over" && !document.getElementById("ovResult").hidden'));
  ok('最佳与累计成绩已持久化', await ev('window.__TREB.save.best>0 && window.__TREB.save.total>0'));

  await S('Page.navigate', { url: PAGE + '?auto=1' }); await sleep(1200);
  ok('auto 隐藏所有覆盖层', await ev('document.documentElement.classList.contains("autoshot") && document.getElementById("ovStart").hidden'));
  ok('auto 定格真实飞行画面', await ev('!!window.__TREB.world.projectile || window.__TREB.world.score>0'));

  await S('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await S('Page.navigate', { url: PAGE }); await sleep(1200);
  ok('移动视口无横向溢出', await ev('document.documentElement.scrollWidth<=window.innerWidth+2'));
  const ms = await center('btnStart');
  await S('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: ms.x, y: ms.y }] });
  await S('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(200);
  ok('移动端可点开始', await ev('document.getElementById("ovStart").hidden===true'));

  const errs = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown' || (e.method === 'Log.entryAdded' && e.params.entry.level === 'error'));
  ok('全程零 JS 异常/控制台错误', errs.length === 0, errs.length ? JSON.stringify(errs.slice(0, 2)).slice(0, 300) : '');
  console.log('\n=== trebuchet-browser: ' + PASS + ' passed, ' + FAIL + ' failed ===');
  try { ws.close(); } catch (_) {} proc.kill(); process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
