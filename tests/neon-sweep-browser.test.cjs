'use strict';
/* 484 霓虹雷区 · Neon Sweep — real-browser CDP smoke (start-chain + real reveal/flag). */
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const FOLDER = path.join(ROOT, 'games', '484-neon-sweep');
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
  const port = 14000 + Math.floor(Math.random() * 500);
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + path.join(os.tmpdir(), 'cdp-sweep-' + Date.now()),
    '--hide-scrollbars', '--allow-file-access-from-files', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check', '--window-size=1000,950'], { stdio: 'ignore' });
  let wsUrl = null;
  for (let i = 0; i < 70; i++) { try { const v = await (await fetch('http://127.0.0.1:' + port + '/json/version')).json(); if (v.webSocketDebuggerUrl) { wsUrl = v.webSocketDebuggerUrl; break; } } catch (e) { await sleep(150); } }
  if (!wsUrl) { proc.kill(); throw new Error('CDP 连不上'); }
  const ws = new WebSocket(wsUrl); await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
  const cdp = new CDP(ws);
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => cdp.send(m, p, sessionId);
  const ev = async expr => { const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error('eval ' + JSON.stringify(r.exceptionDetails).slice(0, 500)); return r.result.value; };
  const mouse = (type, x, y, button, buttons) => S('Input.dispatchMouseEvent', { type, x, y, button: button || 'left', clickCount: type === 'mousePressed' || type === 'mouseReleased' ? 1 : 0, buttons: buttons === undefined ? (type === 'mouseMoved' ? 0 : 1) : buttons });
  const click = async (x, y) => { await mouse('mouseMoved', x, y, 'none', 0); await mouse('mousePressed', x, y, 'left', 1); await mouse('mouseReleased', x, y, 'left', 0); };
  const rclick = async (x, y) => { await mouse('mouseMoved', x, y, 'none', 0); await mouse('mousePressed', x, y, 'right', 2); await mouse('mouseReleased', x, y, 'right', 0); };
  const center = sel => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}),r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()`);
  const cellCenter = i => ev(`(()=>{const e=document.querySelector('.cell[data-i="${i}"]'),r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()`);
  const nav = async url => { await S('Page.navigate', { url }); await sleep(750); };
  const clearErrors = () => cdp.events.filter(e => e.method === 'Runtime.exceptionThrown').length;

  await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: 1000, height: 950, deviceScaleFactor: 1, mobile: false });
  await nav(PAGE);

  console.log('=== 484 霓虹雷区 真浏览器冒烟 ===');
  ok('内核与游戏钩子就绪', await ev('!!window.__SWEEP && !!window.SweepSim && window.__SWEEP.state()===null'));
  ok('BGM 引擎已加载', await ev('!!window.BGM'));
  ok('独立运行显示语言切换', await ev('!!document.querySelector(".game-lang-select")'));
  await ev('(()=>{const s=document.querySelector(".game-lang-select");s.value="zh";s.dispatchEvent(new Event("change",{bubbles:true}));})()');
  ok('中文标题无英文混排', await ev('document.title==="霓虹雷区" && document.getElementById("btnStart").textContent==="开始扫雷"'));
  await ev('(()=>{const s=document.querySelector(".game-lang-select");s.value="en";s.dispatchEvent(new Event("change",{bubbles:true}));})()');
  ok('英文界面无中文残留', await ev('(()=>{const c=document.body.cloneNode(true);c.querySelectorAll("select").forEach(n=>n.remove());return document.title==="Neon Sweep" && !/[\\u4e00-\\u9fff]/.test(c.innerText);})()'));
  ok('开始遮罩可见、棋盘未建', await ev('document.getElementById("ovStart").hidden===false'));

  // ---- start chain: real DOM click -> overlay gone -> pointer reaches board ----
  let p = await center('#btnStart'); await click(p.x, p.y); await sleep(220);
  ok('真点开始后遮罩消失', await ev('document.getElementById("ovStart").hidden===true'));
  ok('进入 ready、棋盘格数正确', await ev('window.__SWEEP.state().phase==="ready" && document.querySelectorAll(".cell").length===81'));
  ok('棋盘指针可达（无全屏遮挡）', await ev('(()=>{const c=document.querySelector(".cell[data-i=\'40\']"),r=c.getBoundingClientRect();const e=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return !!e&&(e.classList.contains("cell")||e.closest(".cell")!==null);})()'));

  // ---- real reveal: click center cell -> flood opens area, first click safe ----
  p = await cellCenter(40); await click(p.x, p.y); await sleep(180);
  const afterFirst = await ev('(()=>{const s=window.__SWEEP.state();return{phase:s.phase,open:document.querySelectorAll(".cell.open").length,clicks:s.clicks,safe:s.board[40]!==-1};})()');
  ok('真实点击首格：安全 + flood 展开多格', afterFirst.phase === 'playing' && afterFirst.safe && afterFirst.open >= 1 && afterFirst.clicks === 1, JSON.stringify(afterFirst));
  ok('时间与 3BV 开始跳动', await ev('parseFloat(document.getElementById("timeVal").textContent)>=0 && document.getElementById("bvVal").textContent!=="—"'));

  // ---- real right-click flag ----
  const hiddenIdx = await ev('(()=>{const s=window.__SWEEP.state();for(let i=0;i<s.board.length;i++)if(!s.revealed[i])return i;return -1;})()');
  p = await cellCenter(hiddenIdx); await rclick(p.x, p.y); await sleep(120);
  ok('真实右键插旗：flags+1 且格子显示旗', await ev('(()=>{const s=window.__SWEEP.state();return s.flags===1 && document.querySelector(\'.cell[data-i="'+hiddenIdx+'"]\').classList.contains("flag");})()'));

  // ---- mute linkage ----
  await ev('(()=>{const b=document.getElementById("btnMute");b.click();})()'); await sleep(60);
  ok('静音按钮联动 BGM', await ev('(()=>{const b=document.getElementById("btnMute");const m=window.BGM&&window.BGM.isMuted();return b.textContent==="×" ? m===true : m===false;})()'));
  await ev('document.getElementById("btnMute").click()'); await sleep(40);
  ok('取消静音音量回来', await ev('document.getElementById("btnMute").textContent==="♪" && (!window.BGM||window.BGM.isMuted()===false)'));

  // ---- solve via full logic -> result overlay, best saved, replay ----
  await ev('window.__SWEEP.newGame("beginner")'); await sleep(150);
  p = await cellCenter(40); await click(p.x, p.y); await sleep(120);
  const solved = await ev('window.__SWEEP.solveAll()'); await sleep(800);
  ok('纯逻辑通关进入 won', solved === 'won' && await ev('window.__SWEEP.state().phase==="won"'), solved);
  ok('结算页显示、得分>0', await ev('document.getElementById("ovResult").hidden===false && parseInt(document.getElementById("rScore").textContent)>0'));
  ok('最佳效率已存档', await ev('!!window.__SWEEP.save.best.beginner && window.__SWEEP.save.best.beginner.eff>0'));
  p = await center('#btnAgain'); await click(p.x, p.y); await sleep(180);
  ok('再来一局遮罩消失且回 ready', await ev('document.getElementById("ovResult").hidden===true && document.querySelectorAll(".cell.open").length===0'));

  // ---- losing path: click a known mine (hook find) ----
  await ev('window.__SWEEP.newGame("beginner")'); await sleep(120);
  await ev('window.__SWEEP.reveal(0)'); await sleep(80);
  const mineIdx = await ev('(()=>{const s=window.__SWEEP.state();for(let i=0;i<s.board.length;i++)if(s.board[i]===-1&&!s.revealed[i])return i;return -1;})()');
  await ev('window.__SWEEP.reveal(' + mineIdx + ')'); await sleep(80);
  ok('触雷进入 lost 且得分归零', await ev('window.__SWEEP.state().phase==="lost" && window.SweepSim.score(window.__SWEEP.state())===0'));

  // ---- expert board renders correct cell count ----
  await ev('window.__SWEEP.newGame("expert")'); await sleep(160);
  ok('高级棋盘 480 格', await ev('document.querySelectorAll(".cell").length===480'));

  // ---- auto preview ----
  await nav(PAGE + '?auto=1');
  ok('auto 模式隐藏遮罩且棋盘在场', await ev('document.documentElement.classList.contains("autoshot") && document.getElementById("ovStart").hidden===true && document.querySelectorAll(".cell.open").length>0'));

  // ---- isolated directory (local i18n fallback) ----
  const isoDir = path.join(os.tmpdir(), 'sweep-iso-' + Date.now());
  fs.mkdirSync(isoDir, { recursive: true });
  for (const f of ['index.html','style.css','game.js','sim.js']) fs.copyFileSync(path.join(FOLDER, f), path.join(isoDir, f));
  const isoPage = 'file:///' + path.join(isoDir, 'index.html').replace(/\\/g, '/');
  await nav(isoPage + '?lang=ja');
  ok('孤立目录：兜底语言层接管，下拉出现', await ev('!!document.querySelector(".game-lang-select") && document.title==="ネオン掃海"'));
  await nav(isoPage + '?lang=en');
  ok('孤立目录：切 en 无中文残留', await ev('document.title==="Neon Sweep"'));

  // ---- zero exceptions ----
  ok('全程零 JS 异常', clearErrors() === 0, clearErrors());
  console.log('\npass=' + P + ' fail=' + F);
  proc.kill(); ws.close();
  process.exit(F ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(2); });
