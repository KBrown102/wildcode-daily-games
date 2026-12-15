// 真浏览器集成测试（CDP 直连，不依赖 playwright 模块）。
//
// 覆盖「横向列表翻页 + 封面/hover 预览」这两块只有真机才暴露的东西：
//   桩 DOM 测不出 scrollLeft 缓动曲线、::-webkit-scrollbar 是否真的隐藏、
//   CSS :hover 是否真的触发、背景图是否真的 200。
//
// 用法：node tests/browser.test.cjs
// 退出码 0 = 全过；1 = 有断言失败。
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAGE = 'file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/');
const sleep = ms => new Promise(r => setTimeout(r, ms));

function findChrome() {
  if (process.env.CHROME_EXE && fs.existsSync(process.env.CHROME_EXE)) return process.env.CHROME_EXE;
  // 优先系统 Chrome：headless-shell 在某些 Windows 上 Page.enable 会卡死（CDP 扁平会话不响应），
  // 系统 Chrome 的 --headless=new 稳定。可用 CHROME_EXE 显式覆盖。
  const sysCandidates = [
    'C:////Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:////Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    path.join(os.homedir(), 'AppData', 'Local', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/chromium'
  ];
  for (const exe of sysCandidates) if (fs.existsSync(exe)) return exe;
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
      setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); rej(new Error('timeout ' + msg.method)); } }, 20000);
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

  const port = 9500 + Math.floor(Math.random() * 400);
  const userDir = path.join(os.tmpdir(), 'cdp-test-' + port);
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port,
    '--user-data-dir=' + userDir, '--hide-scrollbars', '--allow-file-access-from-files',
    '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check',
    '--window-size=1440,900'], { stdio: 'ignore' });

  let wsUrl = null;
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch('http://127.0.0.1:' + port + '/json/version');
      const v = await r.json();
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
    if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.text || '') + ' :: ' + expr.slice(0, 80));
    return r.result.value;
  };
  const mouse = async (type, x, y) =>
    S('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: type === 'mouseMoved' ? 0 : 1, buttons: type === 'mousePressed' ? 1 : 0 });

  await S('Page.enable');
  await S('Runtime.enable');
  await S('Log.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await S('Page.navigate', { url: PAGE });
  await sleep(2400);

  /* ---------------- 0. hash 路由 + 返回恢复（2026-12-15 详情页改造） ----------------
     桩 DOM 测不出地址栏与回退历史，这几条只有真浏览器能验。 */
  ok('卡片是真 <a href="#/game/...">', await ev(
    '[...document.querySelectorAll(".gcard")].some(e=>e.tagName==="A"&&(e.getAttribute("href")||"").indexOf("#/game/")===0)'));
  ok('筛选/排序进 hash', await ev(`(()=>{
    goBrowse('cat','解谜'); setSort('click'); window.scrollTo(0,600);
    return location.hash.includes('mode=cat')&&location.hash.includes('cat=')&&location.hash.includes('sort=click');})()`));
  ok('进游戏 push 到 #/game/', await ev(`(()=>{
    goGame('001-karesansui/index.html'); return location.hash.indexOf('#/game/')===0;})()`));
  ok('进游戏计数只 +1（无双渲染）',
    (await ev('JSON.parse(localStorage.getItem("dg:plays")||"{}")["001-karesansui/index.html"]')) === 1);
  ok('进游戏 depth>0（钻取压栈）', (await ev('history.state && history.state.depth')) > 0);
  await ev('goBack()'); await sleep(500);
  const bx = JSON.parse(await ev('JSON.stringify({v:state.view,c:state.cat,s:state.sort,y:window.scrollY})'));
  ok('返回恢复浏览页', bx.v === 'browse', JSON.stringify(bx));
  ok('返回恢复分类', bx.c === '解谜', JSON.stringify(bx));
  ok('返回恢复排序', bx.s === 'click', JSON.stringify(bx));
  ok('返回恢复滚动位置', bx.y > 0, JSON.stringify(bx));
  // 分享链接直达（用真实文件名；replaceState 把 depth 归零，模拟新标签打开）
  await ev('history.replaceState({dg:1,depth:0},"","#/game/002-riverlantern/index.html"); applyHash()');
  await sleep(500);
  ok('hash 直达进游戏', (await ev('state.view')) === 'game', await ev('state.view'));
  await ev('goBack()'); await sleep(500);
  ok('直达返回回首页', (await ev('state.view')) === 'home', await ev('state.view'));
  await ev('goHome()'); await sleep(600);   // 复位，供后续用例

  /* ---------------- 0.4 分享深链：boot 垫发现页栈底（收口 F，2026-12-15） ---------------- */
  // 用真实 navigate 触发 boot 垫片（replaceState 模拟不到 boot 里的垫页逻辑）
  await S('Page.navigate', { url: 'about:blank' });
  await S('Page.navigate', { url: PAGE + '#/browse?mode=cat&cat=物理' }); await sleep(1400);
  ok('深链分类页：state 带 tab=cats 且 depth=1',
    (await ev('history.state.tab')) === 'cats' && (await ev('history.state.depth')) === 1,
    await ev('JSON.stringify(history.state)'));
  await ev('goProfile()'); await sleep(300);                  // 点「我的」
  ok('深链页切「我的」仍是平级 replace（depth 不变）', (await ev('history.state.depth')) === 1,
    await ev('JSON.stringify(history.state)'));
  await ev('goHome()'); await sleep(700);                     // 点「发现」→ goBack 到栈底
  ok('深链页切回发现落到 #/（不是回到物理分类页）',
    (await ev('state.view')) === 'home' && (await ev('location.hash')) === '#/',
    await ev('state.view + " | " + location.hash'));
  // 系统返回键：从深链直达游戏按返回，回发现且留在站内
  await S('Page.navigate', { url: 'about:blank' });
  await S('Page.navigate', { url: PAGE + '#/game/001-karesansui/index.html' }); await sleep(1400);
  ok('深链游戏：栈底已垫发现（depth=1,root=true）',
    (await ev('history.state.depth')) === 1 && (await ev('history.state.root')) === true);
  await ev('history.back()'); await sleep(700);
  ok('深链游戏按系统返回：回发现且留站内', (await ev('state.view')) === 'home' && !(await ev('location.hash')).startsWith('#/game/'),
    await ev('state.view + " | " + location.hash'));
  // E：手改地址栏产生的 state=null，applyHash 入口补 root:false 兜底
  await ev('history.replaceState(null,"","#/fav"); lastWrittenHash=null; applyHash()'); await sleep(400);
  ok('state=null 兜底补 root:false + tab=fav',
    (await ev('history.state.root')) === false && (await ev('history.state.tab')) === 'fav',
    await ev('JSON.stringify(history.state)'));
  await ev('goHome()'); await sleep(500);

  /* ---------------- 0.5 tab 回起点 + 连退两级（2026-12-15 导航改造第 3 步） ---------------- */
  await ev('goHome()'); await sleep(400);
  await ev("goBrowse('all')"); await sleep(300);          // 发现 → 分类 tab（push）
  await ev('goFavTab()'); await sleep(300);               // 分类 → 收藏 tab（平级 replace）
  await ev('goProfile()'); await sleep(300);              // 收藏 → 我的 tab（平级 replace）
  ok('tab 切换后 depth 只加一层', (await ev('history.state.depth')) === 1,
    await ev('history.state && JSON.stringify(history.state)'));
  await ev('goHome()'); await sleep(600);                 // 切回发现：一次退到栈底
  ok('四个 tab 后切回发现一次到位', (await ev('state.view')) === 'home', await ev('state.view'));
  await ev("goCat('解谜')"); await sleep(300);            // 钻取到某分类
  await ev("goGame('001-karesansui/index.html')"); await sleep(500);
  await ev('goBack()'); await sleep(500);
  ok('连退一级落到分类', (await ev('state.view')) === 'browse' && (await ev('state.cat')) === '解谜');
  await ev('goBack()'); await sleep(500);
  ok('连退两级落到发现', (await ev('state.view')) === 'home', await ev('state.view'));
  await ev('goHome()'); await sleep(400);                 // 复位

  /* ---------------- 0.8 一级导航统一 + 真 a（导航改造第 4 步） ---------------- */
  ok('顶栏四个一级入口',
    await ev(`[...document.querySelectorAll('#mainnav .nv')].map(e=>e.dataset.nav).join(',')==='home,cats,fav,me'`));
  ok('顶栏/底栏/logo 都是真 <a>', await ev(`
    document.getElementById('logo').tagName==='A' &&
    [...document.querySelectorAll('#mainnav .nv,#tabbar a')].every(e=>e.tagName==='A'&&e.getAttribute('href'))`));
  await ev('goProfile()'); await sleep(300);
  ok('个人页顶栏高亮「我的」',
    await ev(`document.querySelector('#mainnav [data-nav=me]').classList.contains('on')`));
  ok('个人页内容在前、设置折叠在后', await ev(`(()=>{
    const ps=[...document.querySelectorAll('.profile .psec')];
    const one=ps.find(e=>e.classList.contains('psettings'));
    return !!one && one.tagName==='DETAILS' && ps.indexOf(one)===ps.length-1;})()`));
  await ev('goFavTab()'); await sleep(300);
  ok('收藏页顶栏高亮「收藏」',
    await ev(`document.querySelector('#mainnav [data-nav=fav]').classList.contains('on')`));
  ok('收藏页底栏高亮「收藏」',
    await ev(`document.querySelector('#tabbar [data-tab=fav]').classList.contains('on')`));
  await ev('goHome()'); await sleep(300);
  ok('首页隐藏返回按钮', !(await ev('document.body.classList.contains("subview")')));
  await ev("goCat('解谜')"); await sleep(300);
  ok('分类二级页显示返回按钮', await ev('document.body.classList.contains("subview")'));
  /* 键名统一回归：站内从分类页钻进游戏，桌面顶栏「分类」仍高亮（tab 由 browse 统一为 cats） */
  await ev('goGame("001-karesansui/index.html")'); await sleep(450);
  ok('分类页钻进游戏：顶栏「分类」高亮（键名统一）',
    await ev(`document.querySelector('#mainnav [data-nav=cats]').classList.contains('on')`),
    await ev('JSON.stringify(history.state)'));
  await ev('goHome()'); await sleep(600);

  /* ---------------- 0.9 PC 分类/收藏页布局回归（2026-12-15，bhead 漏闭合） ----------------
     症状：漏 </div> 后 bar / 标签面板 / grid 被吞进 .bhead 的 flex 容器，
     PC 宽屏下 grid 被压成 221px 单列，右侧大片留白；收藏页同病（共用 renderBrowse）。 */
  await ev('goBrowse("all")'); await sleep(400);
  const pcL = await ev(`(()=>{const w=document.querySelector('#view .wrap'),b=document.querySelector('#view .bhead'),g=document.querySelector('#view .grid');return{
    wrap:w.getBoundingClientRect().width,grid:g.getBoundingClientRect().width,
    cols:getComputedStyle(g).gridTemplateColumns.split(' ').length,
    parent:g.parentElement.className,kids:[...b.children].map(e=>e.className||e.tagName),
    barParent:document.querySelector('#view .bar').parentElement.className,
    tpParent:document.querySelector('#tagpanelBox').parentElement.className};})()`);
  ok('PC 分类页：bhead 只含标题与计数', pcL.kids.length === 2 && pcL.kids[1] === 'bcnt', JSON.stringify(pcL.kids));
  ok('PC 分类页：工具条/标签面板/网格直属 wrap',
    pcL.barParent === 'wrap' && pcL.tpParent === 'wrap' && pcL.parent === 'wrap', JSON.stringify(pcL));
  ok('PC 分类页：网格铺满内容宽且 ≥4 列', pcL.grid > pcL.wrap * 0.9 && pcL.cols >= 4, JSON.stringify(pcL));
  ok('PC 分类页：无横向溢出', await ev('document.documentElement.scrollWidth<=window.innerWidth'));
  await ev('setLayout("list")'); await sleep(300);
  ok('PC 分类页：列表模式通栏',
    (await ev('document.querySelector("#view .grid").getBoundingClientRect().width')) > pcL.wrap * 0.9);
  await ev('setLayout("grid")'); await sleep(200);
  await ev('goFavTab()'); await sleep(350);
  const favL = await ev(`(()=>{const b=document.querySelector('#view .bhead'),g=document.querySelector('#view .grid'),e=document.querySelector('#view .empty');return{
    kids:[...b.children].map(x=>x.className||x.tagName),parent:g?g.parentElement.className:(e?e.parentElement.className:'none')};})()`);
  ok('PC 收藏页：同一渲染函数未复发',
    favL.kids.length === 2 && favL.parent === 'wrap', JSON.stringify(favL));
  await ev('goHome()'); await sleep(350);

  /* ---------------- 0.95 竖屏设计稿游戏详情页框（2026-12-15） ----------------
     manifest.portrait → build_index.py → games-data.js → g.portrait：
     PC 端按各自 W/H 给竖屏 iframe 框，否则 16:9 框把等比缩放的游戏压成中间窄带。 */
  await ev("goGame('468-yoyo/index.html')"); await sleep(900);
  const pf = await ev(`(()=>{const f=document.querySelector('#view.game .frame-wrap'),i=document.getElementById('gameFrame'),d=i&&i.contentDocument,v=d&&d.querySelector('#view');const r=e=>e?e.getBoundingClientRect():null;
    return{cls:f&&f.className,pr:f&&f.style.getPropertyValue('--pr'),fw:f&&r(f).width,fh:f&&r(f).height,
      iw:i&&r(i).width,vw:v&&r(v).width};})()`);
  ok('竖屏款：frame-wrap 带 portrait 且 --pr=720/1160',
    /portrait/.test(pf.cls || '') && pf.pr === '720/1160', JSON.stringify(pf));
  ok('竖屏款：框比例≈720/1160', Math.abs(pf.fw / pf.fh - 720 / 1160) < 0.02, JSON.stringify(pf));
  ok('竖屏款：高度受 78vh 上限约束', pf.fh <= 0.78 * 900 + 2 && pf.fh <= 820, JSON.stringify(pf));
  ok('竖屏款：游戏舞台铺满 iframe 宽（>0.9）', pf.vw / pf.iw > 0.9, JSON.stringify(pf));
  ok('竖屏款：无横向溢出', await ev('document.documentElement.scrollWidth<=window.innerWidth'));
  await ev("goGame('283-springrun/index.html')"); await sleep(800);
  const pf2 = await ev(`(()=>{const f=document.querySelector('#view.game .frame-wrap');return{
    pr:f.style.getPropertyValue('--pr'),ratio:f.getBoundingClientRect().width/f.getBoundingClientRect().height};})()`);
  ok('竖屏款：比例按各自设计稿（480/900≈0.533）',
    pf2.pr === '480/900' && Math.abs(pf2.ratio - 480 / 900) < 0.02, JSON.stringify(pf2));
  await ev("goGame('477-traffic-pulse/index.html')"); await sleep(800);
  const pf3 = await ev(`(()=>{const f=document.querySelector('#view.game .frame-wrap');return{
    cls:f.className,ratio:f.getBoundingClientRect().width/f.getBoundingClientRect().height};})()`);
  ok('横屏款：无 portrait class 且仍是 16/9',
    !/portrait/.test(pf3.cls) && Math.abs(pf3.ratio - 16 / 9) < 0.02, JSON.stringify(pf3));
  await ev('goHome()'); await sleep(350);

  /* ---------------- 1. 结构 ---------------- */
  const rails = await ev('document.querySelectorAll(".railwrap").length');
  ok('首页有横向分区（railwrap ≥ 2）', rails >= 2, '实际 ' + rails);
  ok('每个分区都有左右两个按钮',
    await ev('[...document.querySelectorAll(".railwrap")].every(w=>w.querySelector(".railbtn.prev")&&w.querySelector(".railbtn.next"))'));

  /* ---------------- 2. 滑条真的不显示了 ---------------- */
  const hgap = await ev('(()=>{const r=document.querySelector(".rail");return {o:r.offsetHeight,c:r.clientHeight,w:r.offsetWidth,cw:r.clientWidth};})()');
  ok('rail 无可见横向滚动条（offsetHeight==clientHeight）', hgap.o === hgap.c, JSON.stringify(hgap));
  ok('rail 无可见纵向滚动条（offsetWidth==clientWidth）', hgap.w === hgap.cw, JSON.stringify(hgap));
  ok('CSS 声明了隐藏滚动条',
    await ev('(()=>{const s=getComputedStyle(document.querySelector(".rail"));return s.scrollbarWidth==="none"||s.getPropertyValue("scrollbar-width")==="none";})()'));

  /* ---------------- 3. 首屏按钮禁用态 ---------------- */
  ok('起始位置 prev 按钮隐藏（.off）',
    await ev('document.querySelector(".railwrap .railbtn.prev").classList.contains("off")'));
  ok('起始位置 next 按钮可见',
    await ev('!document.querySelector(".railwrap .railbtn.next").classList.contains("off")'));
  const btnOp = await ev('parseFloat(getComputedStyle(document.querySelector(".railwrap .railbtn.next")).opacity)');
  ok('按钮常显（opacity > 0.3，不是藏起来）', btnOp > 0.3, 'opacity=' + btnOp);

  /* ---------------- 4. 点 next：真的滚了，而且是缓动不是瞬移 ---------------- */
  // 主页改版后首个 rail 在首屏之下，先把第一个分区滚进视野再点按钮
  await ev('document.querySelector(".railwrap").scrollIntoView({block:"center"})');
  await sleep(300);
  const nb = await ev('(()=>{const e=document.querySelector(".railwrap .railbtn.next");const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');
  await mouse('mouseMoved', nb.x, nb.y);
  await mouse('mousePressed', nb.x, nb.y);
  await mouse('mouseReleased', nb.x, nb.y);
  // 采样：若是一次性跳变，第 1 次采样就到位；缓动则能看到多个中间值
  const samples = [];
  for (let i = 0; i < 8; i++) {
    samples.push(await ev('document.querySelector(".rail").scrollLeft'));
    await sleep(60);
  }
  const finalL = await ev('document.querySelector(".rail").scrollLeft');
  const distinct = new Set(samples.map(v => Math.round(v))).size;
  ok('点 next 后发生了横向滚动', finalL > 10, 'scrollLeft=' + finalL);
  ok('滚动是缓动的（采样到 ≥3 个不同中间位置）', distinct >= 3, '采样=' + samples.map(v => Math.round(v)).join(','));
  ok('滚动过程单调不倒退', samples.every((v, i) => i === 0 || v >= samples[i - 1] - 1),
    samples.map(v => Math.round(v)).join(','));
  ok('到位后 prev 按钮解除隐藏',
    await ev('!document.querySelector(".railwrap .railbtn.prev").classList.contains("off")'));

  /* ---------------- 5. 点 prev 回原位 ---------------- */
  const pb = await ev('(()=>{const e=document.querySelector(".railwrap .railbtn.prev");const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');
  await mouse('mouseMoved', pb.x, pb.y);
  await mouse('mousePressed', pb.x, pb.y);
  await mouse('mouseReleased', pb.x, pb.y);
  await sleep(900);
  ok('点 prev 回到最左（scrollLeft≈0）', (await ev('document.querySelector(".rail").scrollLeft')) <= 2);

  /* ---------------- 6. 封面 vs hover 预览 ---------------- */
  // 把指针挪到空白处：上一节点按钮时指针停在 rail 左缘，会顺带 hover 到第一张卡
  await mouse('mouseMoved', 1430, 12);
  await sleep(900);   // 等淡出过渡（.42s）走完再读，否则会读到 0.001 这种中间值
  // 2026-12-15：封面由 CSS 背景改成真 <img loading=lazy>（豆姐第七轮）
  const cov = await ev('(()=>{const e=document.querySelector(".gcard .cov");return e?{src:e.getAttribute("src"),loading:e.loading,decoding:e.decoding}:null;})()');
  ok('卡片封面是真 <img src=covers/>', !!(cov && cov.src && cov.src.includes('covers/')), JSON.stringify(cov));
  ok('封面图 loading=lazy', !!(cov && cov.loading === 'lazy'), JSON.stringify(cov));
  ok('封面图 decoding=async', !!(cov && cov.decoding === 'async'), JSON.stringify(cov));
  // 注意：file:// 下 fetch 一律失败（跨源），必须用 Image() 真实解码来验图
  ok('封面图存在且可解码',
    await ev(`new Promise(res=>{const i=new Image();i.onload=()=>res(true);i.onerror=()=>res(false);i.src='covers/001-karesansui.webp';})`));
  const pv = await ev('(()=>{const e=document.querySelector(".gcard .pv");return {has:!!e,op:parseFloat(getComputedStyle(e).opacity),bg:getComputedStyle(e).backgroundImage};})()');
  ok('卡片里有独立的预览层 .pv', pv.has);
  ok('预览层默认不可见（opacity < 0.05）', pv.op < 0.05, 'opacity=' + pv.op);
  ok('预览层用的是 thumbs/ 游戏内画面', pv.bg.includes('thumbs/'), pv.bg.slice(0, 80));

  // 先把第一张卡滚进视口中心，否则卡片中心可能在视口外（y<0）导致 :hover 不触发
  await ev('document.querySelector(".gcard").scrollIntoView({block:"center"})');
  await sleep(300);
  const card = await ev('(()=>{const e=document.querySelector(".gcard");const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');
  await mouse('mouseMoved', card.x, card.y);
  await sleep(700);
  const pvOn = await ev('parseFloat(getComputedStyle(document.querySelector(".gcard:hover .pv")).opacity)');
  ok('鼠标悬浮后预览层淡入（opacity 1）', pvOn === 1, 'opacity=' + pvOn);

  /* ---------------- 7. 封面全覆盖 ---------------- */
  const coverRate = await ev(`(async()=>{
    const fs=[...new Set(window.GAMES_DATA.map(g=>g.file.split('/')[0]))];
    const probe=fs.slice(0,40);
    let hit=0;
    for(const f of probe){
      const good=await new Promise(res=>{const i=new Image();i.onload=()=>res(true);i.onerror=()=>res(false);i.src='covers/'+f+'.webp';});
      if(good) hit++;
    }
    return {hit, n:probe.length, total:fs.length};
  })()`);
  ok('抽样 40 款封面全部可加载', coverRate.hit === coverRate.n, JSON.stringify(coverRate));
  const coverFiles = fs.readdirSync(path.join(ROOT, 'covers')).filter(f => f.endsWith('.webp')).length;
  ok('covers/ 覆盖全库（数量 ≥ 游戏款数）', coverFiles >= coverRate.total, coverFiles + ' vs ' + coverRate.total);
  ok('games-data 带 cover/thumb 标记（缺图不发请求）',
    await ev('window.GAMES_DATA.every(g=>g.cover===0||g.cover===1) && window.GAMES_DATA.every(g=>g.thumb===0||g.thumb===1)'));
  ok('缺 thumbs 的卡片不渲染预览层（避免 404）',
    await ev(`(()=>{const g=window.GAMES_DATA.find(x=>x.thumb===0);if(!g)return true;
      return !document.querySelector('.gcard[data-file="'+g.file+'"] .pv');})()`));

  /* ---------------- 8. 窄屏 ---------------- */
  await S('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await S('Emulation.setTouchEmulationEnabled', { enabled: true });
  await sleep(600);
  await ev('window.dispatchEvent(new Event("resize"))');
  await sleep(500);
  // 窄屏下首个 rail 同样可能在视口外，先滚进视野
  await ev('document.querySelector(".railwrap").scrollIntoView({block:"center"})');
  await sleep(300);
  const mOp = await ev('parseFloat(getComputedStyle(document.querySelector(".railwrap .railbtn.next")).opacity)');
  ok('窄屏按钮常显（无 hover 也能翻页）', mOp > 0.9, 'opacity=' + mOp);
  const mRect = await ev('(()=>{const e=document.querySelector(".railwrap .railbtn.next");const r=e.getBoundingClientRect();return {x:r.x,right:r.right,vw:innerWidth};})()');
  ok('窄屏按钮不溢出视口', mRect.right <= mRect.vw + 1 && mRect.x >= -1, JSON.stringify(mRect));
  const mNext = await ev('(()=>{const e=document.querySelector(".railwrap .railbtn.next");const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');
  await mouse('mousePressed', mNext.x, mNext.y);
  await mouse('mouseReleased', mNext.x, mNext.y);
  await sleep(900);
  ok('窄屏点 next 也能翻页', (await ev('document.querySelector(".rail").scrollLeft')) > 10);

  /* ---------------- 8.4 断档区：1000px 鼠标窗口（导航改造第 5 步） ---------------- */
  await S('Emulation.setDeviceMetricsOverride', { width: 1000, height: 800, deviceScaleFactor: 1, mobile: false });
  await S('Emulation.setTouchEmulationEnabled', { enabled: false });
  await S('Page.navigate', { url: PAGE + '#/' });
  await sleep(600);
  ok('1000px 鼠标：底栏不可见', (await ev('getComputedStyle(document.getElementById("tabbar")).display')) === 'none');
  ok('1000px 鼠标：顶栏四入口可见',
    await ev(`[...document.querySelectorAll('#mainnav .nv')].every(e=>getComputedStyle(e).display!=='none')`));
  ok('1000px 鼠标：无横向溢出', await ev('document.documentElement.scrollWidth<=window.innerWidth'));

  /* ---------------- 8.5 手机沉浸式详情页（2026-12-15） ----------------
     切到 390×844 触屏视口，验证 iframe 铺满 / 悬浮按钮 / 抽屉 / 锁滚。 */
  await S('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await S('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  // 先验非沉浸式页面：735 行作用域修复后，手机普通页四条导航必须可见（曾经被裸选择器掐掉）
  await S('Page.navigate', { url: PAGE + '#/' });
  await sleep(900);
  ok('手机：普通页底栏可见（735 作用域修复）',
    (await ev('getComputedStyle(document.getElementById("tabbar")).display')) === 'flex');
  ok('手机：普通页顶栏可见',
    (await ev('getComputedStyle(document.getElementById("topbar")).display')) !== 'none');
  ok('手机：搜索图标可见', (await ev('getComputedStyle(document.getElementById("searchBtn")).display')) !== 'none');
  ok('手机：顶栏语言/头像已收起',
    (await ev('getComputedStyle(document.getElementById("langWrap")).display')) === 'none' &&
    (await ev('getComputedStyle(document.getElementById("avatarBtn")).display')) === 'none');
  ok('手机：顶栏主导航收起，导航交给底栏',
    (await ev('getComputedStyle(document.getElementById("mainnav")).display')) === 'none' &&
    (await ev('getComputedStyle(document.getElementById("tabbar")).display')) === 'flex');
  ok('手机：顶栏 logo/搜索不溢出屏幕', await ev(`(()=>{const cw=document.documentElement.clientWidth;
    return [...document.querySelectorAll('#logo,#searchBtn')].every(e=>{
      const r=e.getBoundingClientRect(); return r.left>=-1 && r.right<=cw+1;});})()`));
  await ev('goBrowse("all")'); await sleep(350);
  await ev('openSearch()'); await sleep(200);
  ok('手机：点搜索图标浮层展开', await ev('document.getElementById("searchSheet").classList.contains("open")'));
  ok('手机：搜索浮层输入框已同步聚焦（G）', await ev('document.activeElement===document.getElementById("qs")'),
    await ev('document.activeElement && document.activeElement.id'));
  /* D 返工回归：逐字键入时浮层不关、焦点不丢，hash 里 q 始终是完整词 */
  await ev('document.getElementById("qs").value="方"; onSheetInput()'); await sleep(300);
  ok('手机：逐字键入第 1 字浮层保持打开',
    await ev('document.getElementById("searchSheet").classList.contains("open")') &&
    await ev('document.activeElement===document.getElementById("qs")'));
  await ev('document.getElementById("qs").value="方块"; onSheetInput()'); await sleep(300);
  ok('手机：逐字键入第 2 字仍在浮层内且 q 完整',
    await ev('document.getElementById("searchSheet").classList.contains("open")') &&
    (await ev('state.q')) === '方块' &&
    decodeURIComponent(await ev('location.hash')).indexOf('q=方块') >= 0,
    await ev('state.q + " | " + decodeURIComponent(location.hash)'));
  await ev('onSheetSearch()'); await sleep(300);
  ok('手机：回车确认后浮层才收起（D）',
    !(await ev('document.getElementById("searchSheet").classList.contains("open")')) &&
    (await ev('state.q')) === '方块' && (await ev('state.view')) === 'browse');
  await ev('closeSearch()'); await sleep(200);
  /* 8.6 筛选抽屉遮罩 + 收起条入面板（收口 B+C） */
  await ev('goBrowse("all")'); await sleep(350);
  await ev('openFilter()'); await sleep(300);
  ok('手机：抽屉有遮罩', await ev('!!document.getElementById("filterMask")'));
  ok('手机：body 锁滚（filter-open）', await ev('document.body.classList.contains("filter-open")'));
  const fc = JSON.parse(await ev(`JSON.stringify((()=>{
    const box=document.getElementById('tagpanelBox'), f=box&&box.querySelector('.fclose');
    if(!box||!f) return {ok:false};
    const br=box.getBoundingClientRect(), fr=f.getBoundingClientRect();
    return {ok:true, inside:true, gap:Math.round(fr.top-br.top), boxH:Math.round(br.height)};})())`));
  ok('手机：收起条在面板内部且贴近顶部（不再悬空）', fc.ok && fc.gap < 60, JSON.stringify(fc));
  // 点面板外的遮罩：关闭抽屉、解锁滚动，且不跳走
  const before = await ev('location.hash');
  await ev('document.getElementById("filterMask").click()'); await sleep(350);
  ok('手机：点遮罩关闭抽屉并解锁', !(await ev('state.filterOpen')) && !(await ev('document.body.classList.contains("filter-open")')));
  ok('手机：点遮罩不跳到游戏', (await ev('location.hash')) === before);
  /* 8.7 分类页吸顶工具条紧贴顶栏（收口 A） */
  await ev('window.scrollTo(0,1500)'); await sleep(350);
  const stick = JSON.parse(await ev(`JSON.stringify((()=>{
    const bar=document.querySelector('#view .bar'), tb=document.getElementById('topbar');
    if(!bar||!tb) return {ok:false};
    const br=bar.getBoundingClientRect(), tr=tb.getBoundingClientRect();
    return {ok:true, gap:Math.round(br.top-tr.bottom), tbh:getComputedStyle(document.documentElement).getPropertyValue('--tbh').trim(),
      pos:getComputedStyle(bar).position};})())`));
  ok('手机：滚动后吸顶条紧贴顶栏无缝（gap≈0）', stick.ok && stick.gap >= -1 && stick.gap <= 2, JSON.stringify(stick));
  ok('手机：--tbh 已写入实测顶栏高', /\d+px/.test(stick.tbh), JSON.stringify(stick));
  await ev('window.scrollTo(0,0)');
  await ev('goHome()'); await sleep(400);
  await S('Page.navigate', { url: PAGE + '#/game/001-karesansui/index.html' });
  await sleep(1600);
  ok('手机：body 进入 immersive', await ev('document.body.classList.contains("immersive")'));
  ok('手机：沉浸态底栏隐藏', (await ev('getComputedStyle(document.getElementById("tabbar")).display')) === 'none');
  ok('手机：悬浮按钮可见', (await ev('getComputedStyle(document.getElementById("immerseFab")).display')) === 'flex');
  const ifr = JSON.parse(await ev('JSON.stringify((()=>{const e=document.getElementById("gameFrame"),s=getComputedStyle(e),r=e.getBoundingClientRect();return{p:s.position,w:Math.round(r.width),h:Math.round(r.height)};})())'));
  ok('手机：iframe fixed 铺满视口', ifr.p === 'fixed' && ifr.w >= 380 && ifr.h >= 800, JSON.stringify(ifr));
  ok('手机：body 锁滚动', (await ev('getComputedStyle(document.body).overflow')) === 'hidden');
  ok('手机：抽屉默认收起', await ev('!document.getElementById("immerseSheet").classList.contains("open")'));
  await ev('document.getElementById("immerseFab").click()'); await sleep(350);
  ok('手机：点按钮抽屉弹出', await ev('document.getElementById("immerseSheet").classList.contains("open")'));
  ok('手机：抽屉含相关推荐', (await ev('document.querySelectorAll("#immerseSheet .ish-rec").length')) > 0);
  await ev('goBack()'); await sleep(450);
  ok('手机：返回退出 immersive', !(await ev('document.body.classList.contains("immersive")')));
  await ev("goGame('468-yoyo/index.html')"); await sleep(700);
  const mp = await ev(`(()=>{const i=document.getElementById('gameFrame'),f=document.querySelector('#view.game .frame-wrap'),r=f&&f.getBoundingClientRect();return{
    cls:f&&f.className,ar:f&&getComputedStyle(f).aspectRatio,pos:i&&getComputedStyle(i).position,
    fw:r&&r.width,fh:r&&r.height,iw:innerWidth,ih:innerHeight,imm:document.body.classList.contains('immersive')};})()`);
  ok('手机：竖屏款仍沉浸铺满（PC 竖屏框规则不生效）',
    mp.imm && mp.pos === 'fixed' && mp.ar === 'auto' && Math.abs(mp.fw - mp.iw) < 2, JSON.stringify(mp));
  // 恢复桌面视口，避免影响后续
  await S('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await S('Emulation.setTouchEmulationEnabled', { enabled: false });

  /* ---------------- 8.8 V2 封面预览分支（?v2=1，默认关闭） ---------------- */
  ok('默认：卡片不引用 covers/v2/',
    (await ev(`[...document.querySelectorAll('.gcard .cov')].filter(e=>e.getAttribute('src').includes('covers/v2/')).length`)) === 0);
  await S('Page.navigate', { url: PAGE + '?v2=1#/' }); await sleep(1600);
  ok('?v2=1：location.search 保留', (await ev('location.search')) === '?v2=1');
  ok('?v2=1：v2Preview 打开', await ev('v2Preview()'));
  const v2s = JSON.parse(await ev(`JSON.stringify((()=>{
    const a=[...document.querySelectorAll('.gcard .cov')];
    return {total:a.length, v2:a.filter(e=>e.getAttribute('src').includes('covers/v2/')).length,
            withBack:a.filter(e=>e.getAttribute('onerror')).length,
            old:a.filter(e=>e.getAttribute('src')==='covers/001-karesansui.webp').length};})())`));
  ok('?v2=1：登记款改读 v2 且带回落', v2s.v2 > 0 && v2s.withBack === v2s.v2, JSON.stringify(v2s));
  ok('?v2=1：未登记款仍读 covers/', v2s.old === 1, JSON.stringify(v2s));
  ok('?v2=1：v2 封面可解码',
    await ev(`new Promise(res=>{const i=new Image();i.onload=()=>res(true);i.onerror=()=>res(false);i.src='covers/v2/477-traffic-pulse.webp';})`));
  ok('?v2=1：缺样张时 onerror 回落原封面',
    await ev(`(()=>{const e=document.querySelector('.gcard .cov[src*="covers/v2/"]');return !!e && /this\\.src='covers\\//.test(e.getAttribute('onerror')||'');})()`));
  await S('Page.navigate', { url: PAGE + '#/' }); await sleep(1200);
  ok('去掉 ?v2=1 后恢复默认路径',
    (await ev(`[...document.querySelectorAll('.gcard .cov')].filter(e=>e.getAttribute('src').includes('covers/v2/')).length`)) === 0);

  /* ---------------- 9. 零报错 ---------------- */
  const errs = cdp.events.filter(e =>
    e.method === 'Runtime.exceptionThrown' ||
    (e.method === 'Log.entryAdded' && e.params.entry.level === 'error'));
  ok('全程 0 个 JS 异常 / 控制台错误', errs.length === 0,
    errs.slice(0, 3).map(e => e.params.entry ? e.params.entry.text : e.params.exceptionDetails.text).join(' | '));

  console.log('横向翻页 + 封面体系 · 真浏览器测试');
  console.log(results.join('\n'));
  console.log(`\n${PASS} 通过 / ${FAIL} 失败`);
  ws.close(); proc.kill();
  setTimeout(() => process.exit(FAIL ? 1 : 0), 300);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
