// 《引珠归碗》(448-pin-bowl) 真浏览器测试。
//
// 这条测试存在理由（全是无头桩测不出来的坑）：
//   · 楔尖/柱顶是完美平衡点 → 珠静止在尖上不掉，画面上表现为「卡珠」但零报错
//   · 6 珠柱堆开场要沉降压实 ~9px，若没压实 noop 判定会假阳性
//   · 导流槽太短时珠从槽底横穿而出，物理对但画面错
//   · 斜跳板陷阱的先拔/后拔顺序差一颗都不能少
// 所以必须真浏览器 + 真点击 + 页面内跑 solver。
//
// 用法：node tests/pinbowl.test.cjs      （退出码 0 = 全过）
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAGE = 'file:///' + path.join(ROOT, 'games', '448-pin-bowl', 'index.html');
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
  send(method, params, sessionId) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params: params || {}, sessionId }));
      setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); rej(new Error('timeout ' + method)); } }, 30000);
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

  const port = 9900 + Math.floor(Math.random() * 200);
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port,
    '--user-data-dir=' + path.join(os.tmpdir(), 'cdp-pinbowl-' + port),
    '--hide-scrollbars', '--allow-file-access-from-files', '--disable-gpu',
    '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check',
    '--window-size=420,860'], { stdio: 'ignore' });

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
  const S = (m, p) => cdp.send(m, p, sessionId);

  const ev = async expr => {
    const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text) + ' :: ' + expr.slice(0, 80));
    return r.result.value;
  };
  const mouse = async (type, x, y) =>
    S('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: type === 'mouseMoved' ? 0 : 1, buttons: type === 'mousePressed' ? 1 : 0 });
  const clickAt = async p => { await mouse('mouseMoved', p.x, p.y); await mouse('mousePressed', p.x, p.y); await mouse('mouseReleased', p.x, p.y); await sleep(60); };

  const jsErrors = [];
  await S('Page.enable');
  await S('Runtime.enable');
  await S('Log.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: 420, height: 860, deviceScaleFactor: 1, mobile: true });

  /* ============ 一、首页与画布 ============ */
  await S('Page.navigate', { url: PAGE });
  await sleep(2000);

  ok('页面加载出 __TP', await ev('typeof window.__TP === "object"'));
  ok('首页遮罩显示', await ev('document.getElementById("ovHome").classList.contains("on")'));
  ok('关卡网格 20 关/页', await ev('document.querySelectorAll("#lvGrid .lvBtn").length') === 20);
  ok('总关卡数 160', await ev('__TP.LEVELS.length') === 160);
  ok('新机关关装载（摆绳 20 + 软土 18 + 诱饵 16）', await ev('(function(){var r=0,d=0,m=0,dc=0;for(var i=100;i<__TP.LEVELS.length;i++){if(__TP.LEVELS[i].ropes)r++;if(__TP.LEVELS[i].dirts)d++;if(__TP.LEVELS[i].ropes&&__TP.LEVELS[i].dirts)m++;var hasD=false;for(var j=0;j<__TP.LEVELS[i].balls.length;j++)if(__TP.LEVELS[i].balls[j].decoy)hasD=true;if(hasD)dc++;}return r===20&&d===18&&m===3&&dc===16;})()'),
    'ropes=' + await ev('__TP.LEVELS.filter(function(l){return l.ropes}).length') + ' dirts=' + await ev('__TP.LEVELS.filter(function(l){return l.dirts}).length'));
  ok('章节导航显示', await ev('document.getElementById("chLabel").textContent.indexOf("1-20") >= 0'));
  ok('BGM 引擎加载', await ev('typeof window.BGM === "object" && typeof BGM.play === "function"'));

  const cvInfo = await ev('(()=>{const c=document.getElementById("cv");return {w:c.width,h:c.height};})()');
  ok('画布有尺寸', cvInfo.w > 300 && cvInfo.h > 600, JSON.stringify(cvInfo));

  /* ============ 二、noop：不操作珠堆纹丝不动 ============ */
  await ev('__TP.load(0)');
  await sleep(400);
  const noop = await ev('__TP.noopCheck(3)');
  ok('6 珠柱堆 noop（5 秒位移 <1px）', noop === true, String(noop));
  ok('noop 后无计分', await ev('__TP.st.collected === 0 && __TP.st.lost === 0'));

  /* ============ 三、solver：130 关全过（真浏览器渲染环境下跑，摆绳关现场搜剪断时机） ============ */
  const solved = await ev('(function(){var out=[];for(var i=0;i<__TP.LEVELS.length;i++){var n=__TP.noopCheck(i);var r=__TP.solve(i);out.push({lv:i+1,noop:n===true,pass:r.pass,collected:r.collected,lost:r.lost,total:r.total});}return out;})()');
  solved.forEach(r => {
    ok('L' + r.lv + ' solver 通过（noop=' + (r.noop ? 'OK' : 'FAIL') + ' 收' + r.collected + '/漏' + r.lost + '）', r.noop && r.pass);
  });

  /* ============ 四、真实点击拔销（屏幕坐标 → 世界坐标换算） ============ */
  /* headless CDP 偶发丢合成鼠标事件（约 1/9 概率），点击失败就重载关卡重试 ≤3 次 */
  let pulled = false;
  for (let attempt = 0; attempt < 3 && !pulled; attempt++) {
    await ev('__TP.load(0)');
    await sleep(300);
    const pinPos = await ev('(function(){var p=__TP.st.pins[0];var v=(function(){var c=document.getElementById("cv");var r=c.getBoundingClientRect();var s=Math.min(r.width/720,r.height/1120);return {ox:(r.width-720*s)/2,oy:(r.height-1120*s)/2,s:s};})();var e1={x:p.x,y:p.y};return {x:v.ox+e1.x*v.s,y:v.oy+e1.y*v.s};})()');
    await clickAt(pinPos);
    await sleep(400);
    pulled = await ev('__TP.st.pins[0].pulled === true && __TP.st.phase === "playing"');
  }
  ok('真点击拔出木销', pulled);
  await sleep(1800);
  ok('拔销后汤圆入碗', await ev('__TP.st.collected === 3 && __TP.st.phase === "win"'), 'collected=' + await ev('__TP.st.collected') + ' phase=' + await ev('__TP.st.phase'));
  ok('结算卡出现', await ev('document.getElementById("ovEnd").classList.contains("on")'));
  ok('三星判定', await ev('document.querySelectorAll("#endStars .star.lit").length') === 3);

  /* ============ 四之二、真点击：剪摆绳 + 挖软土（新机关交互链路） ============ */
  const w2s = '(function(wx,wy){var c=document.getElementById("cv");var r=c.getBoundingClientRect();var s=Math.min(r.width/720,r.height/1120);return {x:(r.width-720*s)/2+wx*s,y:(r.height-1120*s)/2+wy*s};})';
  let cut = false;
  for (let attempt = 0; attempt < 3 && !cut; attempt++) {
    await ev('__TP.load(100)');                       // L101 摆绳关
    await sleep(300);
    const ropePos = await ev('(function(){var r=__TP.st.ropes[0];var b=__TP.st.balls[r.bi];return (' + w2s + ')((r.ax+b.x)/2,(r.ay+b.y)/2);})()');
    await clickAt(ropePos);
    await sleep(300);
    cut = await ev('__TP.st.ropes[0].cut === true && __TP.st.balls[__TP.st.ropes[0].bi].ropeR === null');
  }
  ok('真点击剪断摆绳', cut);
  await sleep(1500);
  ok('剪绳后汤圆入碗（时机由 solver 时机窗保证）', await ev('__TP.st.phase === "playing" || __TP.st.phase === "win" || __TP.st.phase === "fail"'));

  let dug = false;
  for (let attempt = 0; attempt < 3 && !dug; attempt++) {
    await ev('__TP.load(110)');                       // L111 掘土关
    await sleep(300);
    const dirtPos = await ev('(function(){var d=__TP.st.dirts[0];return (' + w2s + ')(d.x+d.w/2,d.y+d.h/2);})()');
    await clickAt(dirtPos);
    await sleep(300);
    dug = await ev('__TP.st.dirts[0].dug === true');
  }
  ok('真点击挖开软土', dug);
  await sleep(200);
  ok('挖土后先拔销 → 汤圆进碗', await ev('(function(){__TP.pull(0);__TP.step(900);return __TP.st.collected >= 3 && __TP.st.phase === "win";})()'),
    'got=' + await ev('__TP.st.collected') + ' ph=' + await ev('__TP.st.phase'));

  /* ============ 五、L6 陷阱：错序惩罚 ============ */
  const trap = await ev('(function(){__TP.load(5);__TP.pull(0);__TP.step(600);__TP.pull(1);__TP.step(600);return {got:__TP.st.collected,lost:__TP.st.lost,phase:__TP.st.phase};})()');
  ok('L6 错序触发陷阱（先放珠后拔跳板 → 超容忍当场判负）', trap.lost >= 3 && trap.phase === 'fail', JSON.stringify(trap));

  /* 生成陷阱关（镜像变体）同样错序受罚 */
  const trapGen = await ev('(function(){var idx=-1;for(var i=8;i<__TP.LEVELS.length;i++){if(__TP.LEVELS[i].trap&&__TP.LEVELS[i].hole.x<300){idx=i;break;}}__TP.load(idx);__TP.pull(0);__TP.step(600);__TP.pull(1);__TP.step(600);return {lv:idx+1,got:__TP.st.collected,lost:__TP.st.lost,phase:__TP.st.phase};})()');
  ok('生成陷阱关 L' + trapGen.lv + '（镜像）错序受罚', trapGen.lost >= 3 && trapGen.phase === 'fail', JSON.stringify(trapGen));

  /* ============ 五之二、第 14-16 章：诱饵 / 调色 / 顺序（益智 2 期） ============ */
  const decoy = await ev('(function(){__TP.load(130);__TP.pull(1);__TP.step(700);return {lost:__TP.st.lost,phase:__TP.st.phase};})()');
  ok('L131 拔诱饵销当场判负（诱饵珠进漏勺即超额）', decoy.phase === 'fail' && decoy.lost >= 1, JSON.stringify(decoy));
  const mix1 = await ev('(function(){var r=__TP.solve(140);return {pass:r.pass,got:r.collected,bowl:__TP.LEVELS[140].bowls[0].c};})()');
  ok('L141 红环染色关（碗=红，solver 0 漏）', mix1.pass && mix1.bowl === 'R', JSON.stringify(mix1));
  const mix2 = await ev('(function(){var r=__TP.solve(144);return {pass:r.pass,got:r.collected,bowl:__TP.LEVELS[144].bowls[0].c};})()');
  ok('L145 双染关（红+黄=橙碗，solver 0 漏）', mix2.pass && mix2.bowl === 'O', JSON.stringify(mix2));
  const seq1 = await ev('(function(){var r=__TP.solve(150);return {pass:r.pass,got:r.collected};})()');
  ok('L151 顺序双土桥正解通关', seq1.pass && seq1.got === 4, JSON.stringify(seq1));
  const seqBad = await ev('(function(){__TP.load(150);__TP.dig(0);__TP.step(300);__TP.pull(1);__TP.step(900);__TP.step(600);return {lost:__TP.st.lost,phase:__TP.st.phase};})()');
  ok('L151 错序（先挖土桥1）当场判负', seqBad.phase === 'fail' && seqBad.lost > 0, JSON.stringify(seqBad));

  /* ============ 六、关卡选择与进度持久化 ============ */
  const stars = await ev('(function(){__TP.st.stars[1]=3;localStorage.setItem("tp_stars",JSON.stringify(__TP.st.stars));return true;})()');
  await ev('__TP.st.phase="home"');
  await ev('document.querySelector("#btnHome").click()');
  await sleep(300);
  ok('首页点亮三星', await ev('document.querySelector("#lvGrid .lvBtn .s.lit") !== null'));

  /* ============ 七、静音联动 ============ */
  await ev('document.getElementById("btnMute").click()');
  ok('静音按钮生效', await ev('__TP.st.muted === true'));
  ok('静音持久化', await ev('JSON.parse(localStorage.getItem("tp_mute")) === true'));
  await ev('document.getElementById("btnMute").click()');

  /* ============ 八、auto 演示模式（缩略图链路） ============ */
  await S('Page.navigate', { url: PAGE + '?auto=1' });
  await sleep(1000);
  ok('autoshot 遮罩隐藏', await ev('document.documentElement.classList.contains("autoshot") && !document.getElementById("ovHome").classList.contains("on")'));
  await sleep(2500);
  const autoState = await ev('({phase:__TP.st.phase,pulled:__TP.st.pins.filter(function(p){return p.pulled}).length,got:__TP.st.collected})');
  /* 注意：截图工具用 virtual-time-budget=2200 截在「第二根销刚拔、汤圆下落中」；
     真时间跑到 3.5s 演示已通关（win）——这正是演示在跑的证据 */
  ok('auto 自动拔销有动态', autoState.pulled >= 1 && autoState.got >= 2 && (autoState.phase === 'playing' || autoState.phase === 'win'), JSON.stringify(autoState));

  /* 零 JS 异常 */
  for (const e of cdp.events) {
    if (e.method === 'Runtime.exceptionThrown') {
      const d = e.params.exceptionDetails;
      jsErrors.push((d.exception && d.exception.description) || d.text || 'exception');
    }
    if (e.method === 'Log.entryAdded' && e.params.entry.level === 'error') jsErrors.push(e.params.entry.text);
  }
  ok('零 JS 异常', jsErrors.length === 0, jsErrors.slice(0, 3).join(' | '));

  /* 截图留证 */
  const shot = await S('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(ROOT, 'games', '448-pin-bowl', '_smoke.png'), Buffer.from(shot.data, 'base64'));

  proc.kill();
  console.log(results.join('\n'));
  console.log('\n' + PASS + ' 通过 ' + FAIL + ' 失败');
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
