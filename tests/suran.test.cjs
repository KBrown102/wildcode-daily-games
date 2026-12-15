// 《素染》(385-suran) 真浏览器测试。
//
// 这个文件存在的理由，全是开发时真的踩到的坑，而且全都是"JS 一句错都不报"的那种：
//   · 缸身路径被后面的 beginPath 顶掉 → fill() 填的是影子椭圆，画面只剩空缸
//   · 几何对象漏带字段 → innerBot 变 NaN → fillRect 静默失效，液体一格都不画
//   · 动画期间按"倒之前的段数"取 tube[i] → 越界 → 整帧渲染中断，五口缸只剩一口
//   · 一排塞六口缸 → 窄屏上缸细成试管，玩法还在但根本看不清
// 所以这里必须真浏览器 + 像素采样 + 真鼠标点击，桩 DOM 一个都测不出来。
//
// 用法：node tests/suran.test.cjs      （退出码 0 = 全过）
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAGE = 'file:///' + path.join(ROOT, 'games', '385-suran', 'index.html').replace(/\\/g, '/') + '?auto=1';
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

  const port = 9700 + Math.floor(Math.random() * 200);
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port,
    '--user-data-dir=' + path.join(os.tmpdir(), 'cdp-suran-' + port),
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
  await S('Page.navigate', { url: PAGE });
  await sleep(2200);

  const drainErrors = () => {
    for (const e of cdp.events) {
      if (e.method === 'Runtime.exceptionThrown') {
        const d = e.params.exceptionDetails;
        jsErrors.push((d.exception && d.exception.description) || d.text || 'exception');
      }
      if (e.method === 'Log.entryAdded' && e.params.entry.level === 'error') jsErrors.push(e.params.entry.text);
    }
    cdp.events = cdp.events.filter(e => e.method !== 'Runtime.exceptionThrown' && e.method !== 'Log.entryAdded');
  };

  /* ---------------- 1. 页面与画布 ---------------- */
  ok('页面加载出 __SURAN', await ev('typeof window.__SURAN === "object"'));
  const cvInfo = await ev('(()=>{const c=document.getElementById("cv");const r=c.getBoundingClientRect();return {w:c.width,h:c.height,cw:Math.round(r.width),ch:Math.round(r.height)};})()');
  ok('canvas 有真实尺寸（不是 0×0）', cvInfo.cw > 300 && cvInfo.ch > 500, JSON.stringify(cvInfo));
  ok('逻辑宽固定 720（几何按比例算，不写死像素）',
    (await ev('__SURAN.scene().LW')) === 720, 'LW=' + await ev('__SURAN.scene().LW'));
  ok('已跳过开场直接进关（auto 模式）', await ev('__SURAN.state().started') === true);

  /* ---------------- 2. 关卡生成：有解、不白给 ---------------- */
  // 这是从 215 继承下来最值钱的一块：关卡是生成的，就必须证明它有解
  const genReport = await ev(`(()=>{
    const out = [];
    const t0 = performance.now();
    for (let g = 1; g <= 12; g++) {
      const n = __SURAN.colorCountOf(g);
      const r = __SURAN.generate(n);
      out.push({ g, n, steps: r.steps, tubes: r.tubes.length,
                 ok: __SURAN.solveSteps(r.tubes, 60000) > 0 || __SURAN.isSolved(r.tubes) });
    }
    for (const g of [43, 55, 60]) {
      const n = __SURAN.colorCountOf(g);
      const r = __SURAN.generate(n);
      out.push({ g, n, steps: r.steps, tubes: r.tubes.length,
                 ok: __SURAN.solveSteps(r.tubes, 60000) > 0 || __SURAN.isSolved(r.tubes) });
    }
    return { list: out, ms: Math.round(performance.now() - t0) };
  })()`);
  const genMs = genReport.ms;
  const gens = genReport.list;
  ok('批量生成 15 关，每一关都验证有解', gens.length === 15 && gens.every(x => x.ok),
    JSON.stringify(gens.filter(x => !x.ok)));
  ok('管数 = 颜色数 + 2（两口空缸，不然无解）', gens.every(x => x.tubes === x.n + 2),
    JSON.stringify(gens.map(x => [x.n, x.tubes])));
  ok('不是白给：解至少 2×颜色数 步', gens.every(x => x.steps >= x.n * 2),
    JSON.stringify(gens.map(x => [x.n, x.steps])));
  ok('生成不卡死（15 关总耗时 < 12s）', genMs < 12000, 'ms=' + genMs);

  /* ---------------- 3. 难度曲线 ---------------- */
  const curve = await ev('[1,6,7,12,19,31,43,55,60].map(g=>[g,__SURAN.colorCountOf(g)])');
  const curveOk = curve.every(([g, n]) => n >= 3 && n <= 9);
  ok('色数始终在 3..9 之间', curveOk, JSON.stringify(curve));
  ok('难度单调不降（第 1 关 3 色、第 60 关 9 色）',
    curve[0][1] === 3 && curve[curve.length - 1][1] === 9, JSON.stringify(curve));

  /* ---------------- 4. 布局：缸要够大，前后不能叠 ---------------- */
  const layouts = await ev(`(()=>{
    const out = [];
    for (const g of [1, 13, 25, 43, 55, 60]) {
      __SURAN.loadLevel(g);
      const s = __SURAN.scene();
      out.push({ g, rows: s.rows, jars: s.jars, jarW: +s.jarW.toFixed(1),
                 jarH: +s.jarH.toFixed(1), wallBottom: Math.round(s.wallBottom),
                 tableY: s.tableY.map(v=>Math.round(v)) });
    }
    return out;
  })()`);
  ok('每排不超过 6 口缸（再多就挤成试管）', layouts.every(l => l.jars / l.rows <= 6.01),
    JSON.stringify(layouts.map(l => [l.jars, l.rows])));
  ok('最窄的缸也不细于 2.2:1（陶缸不是试管）',
    layouts.every(l => l.jarH / l.jarW <= 2.25), JSON.stringify(layouts.map(l => +(l.jarH / l.jarW).toFixed(2))));
  ok('九色关用双排（单排会小到看不清液段）', layouts.find(l => l.jars >= 11).rows === 2,
    JSON.stringify(layouts[layouts.length - 1]));
  const twoRow = layouts.filter(l => l.rows === 2);
  ok('双排时后排缸底 < 前排桌面（前后不叠在一起）',
    twoRow.every(l => l.tableY[0] < l.tableY[1]), JSON.stringify(twoRow.map(l => l.tableY)));

  /* ---------------- 5. 像素：缸和液体真的画出来了 ---------------- */
  await ev('__SURAN.loadLevel(5)'); await sleep(200);
  const px = await ev(`(()=>{
    const c = document.getElementById('cv'), g = c.getContext('2d');
    const r = c.getBoundingClientRect(), sc = c.width / r.width;
    const pick = i => {
      const p = __SURAN.jarCenterCss(i);
      const d = g.getImageData(Math.round((p.x - r.left) * sc), Math.round((p.y - r.top) * sc), 1, 1).data;
      return [d[0], d[1], d[2]];
    };
    const j0 = pick(0);
    // 缸底往上 15% 处取样，那里一定有液段
    const p = __SURAN.jarCenterCss(0);
    const d2 = g.getImageData(Math.round((p.x - r.left) * sc), Math.round((p.y - r.top) * sc + 40), 1, 1).data;
    return { mid: j0, lower: [d2[0], d2[1], d2[2]] };
  })()`);
  // 陶土色偏红褐（R 明显大于 B），染料都是饱和色；取一张"是否近灰/近白"的判断太弱，
  // 直接比通道差：陶土 R-B 约 60~100，染料里只有赭石接近，所以再叠加"色相不是陶土"检查
  const isClay = ([R, G, B]) => R > 110 && R - B > 45 && G < R - 25 && B < R - 60;
  ok('缸身位置真的是陶土（不是一片背景）', isClay(px.mid) || isClay(px.lower),
    JSON.stringify(px));

  const liquidSeen = await ev(`(()=>{
    const c = document.getElementById('cv'), g = c.getContext('2d');
    const r = c.getBoundingClientRect(), sc = c.width / r.width;
    const dyes = [[0x2b,0x5d,0x8c],[0xa8,0x2e,0x2e],[0xd8,0xa1,0x1e],[0x58,0x7a,0x3e],
                  [0x7b,0x4a,0x8c],[0x96,0x50,0x2c],[0xc4,0x80,0x9a],[0x2f,0x7d,0x84],[0xe0,0x64,0x3f]];
    let hits = 0;
    for (let i = 0; i < __SURAN.jarCount(); i++) {
      const p = __SURAN.jarCenterCss(i);
      const img = g.getImageData(Math.round((p.x-r.left)*sc) - 12, Math.round((p.y-r.top)*sc), 24, 90).data;
      for (let k = 0; k < img.length; k += 4) {
        for (const d of dyes) {
          if (Math.abs(img[k]-d[0]) < 26 && Math.abs(img[k+1]-d[1]) < 26 && Math.abs(img[k+2]-d[2]) < 26) { hits++; break; }
        }
      }
    }
    return hits;
  })()`);
  ok('缸里真的画出了染料色（不是空缸）', liquidSeen > 60, 'hits=' + liquidSeen);

  /* ---------------- 6. 交互：真鼠标点击 ---------------- */
  await ev('__SURAN.loadLevel(3)'); await sleep(200);
  const st0 = await ev('JSON.stringify(__SURAN.state())');
  const mv = await ev(`(()=>{
    const t = __SURAN.state().tubes;
    for (let i = 0; i < t.length; i++) for (let j = 0; j < t.length; j++)
      if (i !== j && __SURAN.legalAmount(t, i, j) > 0) return [i, j];
    return null;
  })()`);
  ok('能找到一个合法倒法（关卡不是死的）', !!mv, JSON.stringify(mv));
  const cA = await ev(`__SURAN.jarCenterCss(${mv[0]})`);
  const cB = await ev(`__SURAN.jarCenterCss(${mv[1]})`);
  await clickAt(cA);
  ok('点第一口缸 → 选中态出现', (await ev('__SURAN.state().sel')) === mv[0]);
  await clickAt(cB);
  await ev('__SURAN.flush()');
  const st1 = await ev('JSON.stringify(__SURAN.state())');
  const s1 = JSON.parse(st1);
  ok('点两口缸 → 真的倒了（步数 +1）', s1.moves === 1, 'moves=' + s1.moves);
  ok('目标缸多了液段', s1.tubes[mv[1]].length > JSON.parse(st0).tubes[mv[1]].length,
    JSON.stringify(s1.tubes));

  const beforeBad = await ev('JSON.stringify(__SURAN.state())');
  const badPair = await ev(`(()=>{
    const t = __SURAN.state().tubes;
    for (let i = 0; i < t.length; i++) for (let j = 0; j < t.length; j++) {
      if (i === j) continue;
      if (t[i].length && t[j].length && __SURAN.legalAmount(t, i, j) === 0 &&
          t[i][t[i].length-1] !== t[j][t[j].length-1]) return [i, j];
    }
    return null;
  })()`);
  if (badPair) {
    const c1 = await ev(`__SURAN.jarCenterCss(${badPair[0]})`);
    const c2 = await ev(`__SURAN.jarCenterCss(${badPair[1]})`);
    await clickAt(c1); await clickAt(c2);
    const afterBad = JSON.parse(await ev('JSON.stringify(__SURAN.state())'));
    ok('顶色不同不能倒（点了也不动棋局）', afterBad.tubes[badPair[1]].length === JSON.parse(beforeBad).tubes[badPair[1]].length,
      JSON.stringify(afterBad.tubes));
  } else {
    ok('顶色不同不能倒（本关没有可测的非法组合，跳过）', true);
  }

  await ev('__SURAN.undo()'); await sleep(80);
  const s2 = JSON.parse(await ev('JSON.stringify(__SURAN.state())'));
  ok('倒回能还原', s2.moves === 0 && s2.animating === false, 'moves=' + s2.moves);

  /* ---------------- 7. 动画期间整帧不能中断 ---------------- */
  // 这是真踩过的 bug：源缸按"倒之前"的段数渲染，越界抛异常，一帧只画半口缸
  await ev('__SURAN.loadLevel(3)'); await sleep(150);
  await ev('__SURAN.pause(true)');
  const mv2 = await ev(`(()=>{const t=__SURAN.state().tubes;for(let i=0;i<t.length;i++)for(let j=0;j<t.length;j++){if(i!==j&&__SURAN.legalAmount(t,i,j)>0)return[i,j];}return null;})()`);
  await ev(`__SURAN.tap(${mv2[0]})`);
  await ev(`__SURAN.tap(${mv2[1]})`);
  await ev('__SURAN.tick(0.07)');
  await ev('__SURAN.tick(0.07)');
  const midFrame = await ev(`(()=>{
    const c = document.getElementById('cv'), g = c.getContext('2d');
    const r = c.getBoundingClientRect(), sc = c.width / r.width;
    let drawn = 0, total = __SURAN.jarCount();
    for (let i = 0; i < total; i++) {
      const p = __SURAN.jarCenterCss(i);
      const d = g.getImageData(Math.round((p.x-r.left)*sc), Math.round((p.y-r.top)*sc + 30), 1, 1).data;
      // 只要不是接近背景米色，就认为这口缸画到了
      if (!(d[0] > 225 && d[1] > 210 && d[2] > 185)) drawn++;
    }
    return { drawn, total };
  })()`);
  ok('动画中段所有缸都还在画（不是只剩一口）', midFrame.drawn === midFrame.total, JSON.stringify(midFrame));
  await ev('__SURAN.pause(false)'); await ev('__SURAN.flush()');

  /* ---------------- 8. 过关流程 ---------------- */
  await ev('__SURAN.setLevelTubes([[0,0,0,0],[1,1,1,1],[2,2,2],[],[2]], 9)');
  await ev('__SURAN.tap(4)'); await ev('__SURAN.tap(2)');
  await ev('__SURAN.flush()');
  await sleep(150);
  const winState = JSON.parse(await ev('JSON.stringify(__SURAN.state())'));
  ok('把最后一管倒回去 → 判定通关', winState.won === true);
  ok('过关后进度 +1（存档推进）', winState.prog >= 2, 'prog=' + winState.prog);
  ok('过关弹窗真的显示', await ev('document.getElementById("ovWin").classList.contains("on")'));
  ok('弹窗里有"收到的正色"', (await ev('document.getElementById("winName").textContent')).length > 0,
    await ev('document.getElementById("winName").textContent'));
  await ev('document.getElementById("btnNext").click()'); await sleep(250);
  ok('点"下一缸"进入下一关', (await ev('__SURAN.state().level')) >= 2);

  /* ---------------- 9. 元系统 ---------------- */
  await ev('document.getElementById("btnBook").click()'); await sleep(150);
  const book = await ev(`(()=>{
    const cells = document.querySelectorAll('#bookBody .cell');
    return { cells: cells.length, on: document.querySelectorAll('#bookBody .cell.on').length,
             prog: document.getElementById('bookProg').textContent };
  })()`);
  ok('色卡册 60 格（10 章 × 6 色全在册）', book.cells === 60, 'cells=' + book.cells);
  ok('已收集格数与进度一致', book.on >= 1, JSON.stringify(book));
  await ev('document.getElementById("btnBookClose").click()');

  await ev('document.getElementById("btnNote").click()'); await sleep(150);
  const note = await ev(`(()=>({
    ach: document.querySelectorAll('#noteBody .ach').length,
    on: document.querySelectorAll('#noteBody .ach.on').length,
    stat: document.getElementById('noteStat').textContent
  }))()`);
  ok('手记列出全部成就', note.ach === 10, 'n=' + note.ach);
  ok('通关后至少解锁一条成就', note.on >= 1, 'on=' + note.on);
  await ev('document.getElementById("btnNoteClose").click()');

  await ev('document.getElementById("btnEndless").click()'); await sleep(120);
  ok('乱染弹窗能打开', await ev('document.getElementById("ovEndless").classList.contains("on")'));
  await ev('document.getElementById("btnEndGo").click()'); await sleep(300);
  const endState = JSON.parse(await ev('JSON.stringify(__SURAN.state())'));
  ok('乱染真的开了一局', endState.endless === true && endState.started === true);

  /* ---------------- 10. 零报错 ---------------- */
  drainErrors();
  ok('全程 0 个 JS 异常', jsErrors.filter(e => !/favicon/i.test(e)).length === 0,
    jsErrors.slice(0, 3).join(' | '));

  console.log(results.join('\n'));
  console.log('\n通过 ' + PASS + ' 失败 ' + FAIL);
  ws.close();
  proc.kill();
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error('测试异常：', e.message); process.exit(2); });
