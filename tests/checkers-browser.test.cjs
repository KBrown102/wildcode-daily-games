// 474 逐格成王 · Checkers · 真浏览器 CDP 冒烟
// 覆盖：真点开始→遮罩消失→指针可达棋盘→真点棋子走子→悔棋→提示→静音联动→
//       强制吃子/连跳/升王真点击→终局结算→auto=1 真画面→移动触摸→双端零异常
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAGE = 'file:///' + path.join(ROOT, 'games', '474-checkers', 'index.html').replace(/\\/g, '/');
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
const ok = (name, cond, detail) => { if (cond) { PASS++; console.log('  ✓ ' + name + (detail ? '  ' + detail : '')); } else { FAIL++; console.log('  ✗ ' + name + (detail ? '  →  ' + detail : '')); } };

(async () => {
  const exe = findChrome();
  if (!exe) { console.error('找不到 chrome-headless-shell'); process.exit(2); }
  const port = 10000 + Math.floor(Math.random() * 300);
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port,
    '--user-data-dir=' + path.join(os.tmpdir(), 'cdp-ck-' + port),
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
    if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.text || '') + ' :: ' + expr.slice(0, 120));
    return r.result.value;
  };
  const mouse = async (type, x, y) =>
    S('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: type === 'mouseMoved' ? 0 : 1, buttons: type === 'mousePressed' ? 1 : 0 });
  const click = async (x, y) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); };
  const cellPoint = async (r, c) => ev(`(()=>{const e=document.querySelector('.cell[data-r="${r}"][data-c="${c}"]');const b=e.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}})()`);
  const clickCell = async (r, c) => { const p = await cellPoint(r, c); await click(p.x, p.y); };

  await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: 720, height: 1160, deviceScaleFactor: 1, mobile: false });
  await S('Page.navigate', { url: PAGE });
  await sleep(1800);

  /* 1. 加载基线 */
  ok('测试钩子就绪', await ev('!!window.__CK && !!window.CKRules'));
  ok('BGM 引擎已加载', await ev('!!window.BGM'));
  ok('棋盘 64 格已生成', await ev('document.querySelectorAll("#board .cell").length===64'));
  ok('棋盘 24 枚开局子', await ev('document.querySelectorAll("#board .piece").length===24'));
  ok('背景 canvas 已绘制(非透明)', await ev(`(()=>{const c=document.getElementById('cv');const d=c.getContext('2d').getImageData(360,300,1,1).data;return d[0]+d[1]+d[2]>0})()`));

  /* 2. 真点开始 → 遮罩消失 → 棋盘指针可达 */
  const btn = await ev('(()=>{const e=document.getElementById("btnStart"),r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await click(btn.x, btn.y);
  await sleep(300);
  ok('真点开始后遮罩收掉', await ev('document.getElementById("ovStart").style.display==="none"'));
  ok('进入 play 阶段', await ev('window.__CK.st.phase==="play"'));
  const cc = await cellPoint(5, 2);
  ok('棋盘格指针可达(无遮罩拦截)', await ev(`(()=>{const e=document.elementFromPoint(${cc.x},${cc.y});return !!(e&&e.closest&&e.closest('.cell'))})()`));

  /* 3. 真点棋子选中 → 真点落点走子 */
  const mv = await ev('(()=>{const m=window.CKRules.genMoves(window.__CK.st.board,1)[0];return {fr:m.from[0],fc:m.from[1],tr:m.to[0],tc:m.to[1]}})()');
  await clickCell(mv.fr, mv.fc);
  await sleep(120);
  ok('真点墨子进入选中态', await ev('window.__CK.st.sel!==null'));
  ok('亮出合法落点', await ev('window.__CK.st.targets.length>0'));
  await clickCell(mv.tr, mv.tc);
  await sleep(120);
  ok('真点落子后步数增加', await ev('window.__CK.st.moves===1'));
  ok('落子后轮到对手', await ev('window.__CK.st.turn===-1'));
  await sleep(900); // 等 AI 应手
  ok('对手已应手、回到玩家', await ev('window.__CK.st.turn===1 && window.__CK.st.moves>=2'));

  /* 4. 悔棋零惩罚 */
  const beforeUndo = await ev('window.__CK.state().moves');
  const ub = await ev('(()=>{const e=document.getElementById("btnUndo"),r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await click(ub.x, ub.y);
  await sleep(150);
  ok('悔棋后步数回退', await ev('window.__CK.state().moves') < beforeUndo);
  ok('悔棋计数增加', await ev('window.__CK.state().undos===1'));

  /* 5. 提示 */
  const hb = await ev('(()=>{const e=document.getElementById("btnHint"),r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await click(hb.x, hb.y);
  await sleep(100);
  ok('提示给出一手', await ev('window.__CK.st.hint!==null'));

  /* 6. 强制吃子 + 连跳（真点击） */
  await ev('(()=>{const b=Array.from({length:8},()=>Array(8).fill(0));b[6][1]=1;b[5][2]=-1;b[3][2]=-1;window.__CK.setBoard(b);return true})()');
  await sleep(80);
  const jmv = await ev('(()=>{const ms=window.CKRules.genMoves(window.__CK.st.board,1);const m=ms.find(x=>x.caps.length===2);return m?{fr:m.from[0],fc:m.from[1]}:null})()');
  ok('连跳局面已布置', !!jmv);
  await clickCell(jmv.fr, jmv.fc);
  await sleep(80);
  const j1 = await ev('(()=>{const m=window.__CK.st.targets[0];return m?{tr:m.to[0],tc:m.to[1]}:null})()');
  ok('第一步落点可选', !!j1);
  await clickCell(j1.tr, j1.tc);
  await sleep(100);
  ok('连跳第一跳后 comboLocked', await ev('window.__CK.st.comboLocked===true'));
  const j2 = await ev('(()=>{const m=window.__CK.st.targets[0];return m?{tr:m.to[0],tc:m.to[1]}:null})()');
  ok('连跳第二跳目标可选', !!j2);
  await clickCell(j2.tr, j2.tc);
  await sleep(150);
  ok('连跳结束后清锁', await ev('window.__CK.st.comboLocked===false'));
  ok('连跳吃掉两枚敌子', await ev('window.__CK.state().capsMy===2'));

  /* 7. 升王真点击 */
  await ev('(()=>{const b=Array.from({length:8},()=>Array(8).fill(0));b[2][2]=1;b[1][3]=-1;window.__CK.setBoard(b);return true})()');
  await sleep(60);
  const kmv = await ev('(()=>{const m=window.CKRules.genMoves(window.__CK.st.board,1).find(x=>x.caps.length>0);return {fr:m.from[0],fc:m.from[1],tr:m.to[0],tc:m.to[1]}})()');
  await clickCell(kmv.fr, kmv.fc); await sleep(60); await clickCell(kmv.tr, kmv.tc); await sleep(100);
  ok('升王标记已记录', await ev('window.__CK.state().madeKing===true'));

  /* 8. 静音联动 BGM（先摆正常局面，避免结算遮罩拦截按钮） */
  await ev('(()=>{window.__CK.setBoard(window.CKRules.createBoard());return true})()');
  await sleep(60);
  ok('静音测试时无结算遮罩', await ev('document.getElementById("ovResult").style.display!=="flex"'));
  const mb = await ev('(()=>{const e=document.getElementById("btnMute"),r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await click(mb.x, mb.y); await sleep(80);
  ok('静音后存档 mute=true', await ev('window.__CK.state().mute===true'));
  ok('静音联动到 BGM（引擎内 muted 同步）', await ev('window.BGM && window.BGM.state().muted===true'));
  await click(mb.x, mb.y); await sleep(80);
  ok('取消静音恢复', await ev('window.__CK.state().mute===false && window.BGM.state().muted===false'));

  /* 9. 终局结算：摆成 AI 只剩一子被吃光 */
  await ev('(()=>{const b=Array.from({length:8},()=>Array(8).fill(0));b[5][2]=-1;b[6][1]=1;window.__CK.setBoard(b);return true})()');
  await sleep(60);
  const emv = await ev('(()=>{const m=window.CKRules.genMoves(window.__CK.st.board,1).find(x=>x.caps.length>0);return m?{fr:m.from[0],fc:m.from[1]}:null})()');
  ok('终局吃子局面存在合法吃法', !!emv);
  await clickCell(emv.fr, emv.fc); await sleep(60);
  const e1 = await ev('(()=>{const m=window.__CK.st.targets[0];return {tr:m.to[0],tc:m.to[1]}})()');
  await clickCell(e1.tr, e1.tc); await sleep(250);
  ok('吃光对手进入结算', await ev('window.__CK.st.phase==="over"'));
  ok('结算遮罩显示', await ev('document.getElementById("ovResult").style.display==="flex"'));
  ok('胜局计数 +1', await ev('window.__CK.state().wins>=1'));

  /* 10. auto 真画面 */
  await S('Page.navigate', { url: PAGE + '?auto=1' });
  await sleep(1200);
  ok('auto 隐藏遮罩', await ev('document.documentElement.classList.contains("autoshot")'));
  ok('auto 摆出残局棋子', await ev('document.querySelectorAll("#board .piece").length>=8'));

  /* 11. 移动视口 */
  await S('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await S('Page.navigate', { url: PAGE });
  await sleep(1400);
  ok('移动视口无横向溢出', await ev('document.documentElement.scrollWidth<=window.innerWidth+2'));
  ok('移动视口棋盘仍 64 格', await ev('document.querySelectorAll("#board .cell").length===64'));

  /* 12. 零异常 */
  const errs = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown' || (e.method === 'Log.entryAdded' && e.params.entry.level === 'error'));
  ok('全程零 JS 异常/控制台错误', errs.length === 0, errs.length ? JSON.stringify(errs.slice(0, 2)).slice(0, 300) : '');

  console.log('\n=== checkers-browser: ' + PASS + ' passed, ' + FAIL + ' failed ===');
  try { ws.close(); } catch (_) {}
  proc.kill();
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
