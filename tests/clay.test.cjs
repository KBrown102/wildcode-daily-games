// 《飞靶》(432-clay) 真浏览器测试。
//
// 这款的失败方式和 385 不同：它没有复杂几何，坏起来是"看着像那么回事但打不中"。
// 所以下面三类断言是主力：
//   · 投影几何的单调性（越高越靠上、越远越靠上、越远越小）——伪 3D 一旦搞反，
//     画面照样好看，但你永远打不中
//   · 命中判定的确定性（放一只静止碟，点它中心必中；点空地必不中）
//   · 回合/弹药的边界（8 发打完不能再打、最后一只碟落地或被打掉都要能收尾）
//
// 用法：node tests/clay.test.cjs      （退出码 0 = 全过）
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAGE = 'file:///' + path.join(ROOT, 'games', '432-clay', 'index.html').replace(/\\/g, '/') + '?auto=1';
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

  const port = 9900 + Math.floor(Math.random() * 90);
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port,
    '--user-data-dir=' + path.join(os.tmpdir(), 'cdp-clay-' + port),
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
  await sleep(2000);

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
  ok('页面加载出 __CLAY', await ev('typeof window.__CLAY === "object"'));
  const cvInfo = await ev('(()=>{const c=document.getElementById("cv");const r=c.getBoundingClientRect();return {w:c.width,h:c.height,cw:Math.round(r.width),ch:Math.round(r.height)};})()');
  ok('canvas 有真实尺寸（不是 0×0）', cvInfo.cw > 300 && cvInfo.ch > 500, JSON.stringify(cvInfo));
  ok('逻辑宽固定 720（几何按投影算，不写死像素）', (await ev('__CLAY.W')) === 720);
  ok('auto 模式直接进入射击（phase=playing）', (await ev('__CLAY.state.phase')) === 'playing');

  /* ---------------- 2. 投影：伪 3D 不是画上去的 ---------------- */
  // 这组断言是"打不中"的根因检查。投影搞反时画面照样好看，但准星永远对不上。
  const geo = JSON.parse(await ev(`JSON.stringify({
    ground14: __CLAY.proj(0,0,14),
    high14:   __CLAY.proj(0,6,14),
    ground30: __CLAY.proj(0,0,30),
    right:    __CLAY.proj(3,0,14),
    left:     __CLAY.proj(-3,0,14),
    hz: __CLAY.HORIZON, H: __CLAY.H
  })`));
  ok('地面在视平线下方（y > HORIZON）', geo.ground14.y > geo.hz, JSON.stringify(geo.ground14));
  ok('同距离下越高的东西越靠上', geo.high14.y < geo.ground14.y, geo.high14.y + ' vs ' + geo.ground14.y);
  ok('同高度下越远的越靠上（逼近视平线）',
    geo.ground30.y < geo.ground14.y && geo.ground30.y > geo.hz, geo.ground30.y + ' / ' + geo.ground14.y);
  ok('越远越小（比例系数 k 单调递减）', geo.ground30.k < geo.ground14.k, geo.ground30.k + ' vs ' + geo.ground14.k);
  ok('x 正负分居画面两侧', geo.right.x > 360 && geo.left.x < 360, geo.left.x + ' / ' + geo.right.x);
  ok('地面不会跑到画布外（14 米处仍在 1280 内）', geo.ground14.y < geo.H, String(geo.ground14.y));

  /* ---------------- 3. 飞碟真的在飞 ---------------- */
  await ev('__CLAY.pause(true)');
  await ev('__CLAY.clearDiscs(); __CLAY.spawn(false)');
  ok('抛靶后场上有 1 只碟', (await ev('__CLAY.discCount()')) === 1);
  const y0 = await ev('__CLAY.state.discs[0].y');
  await ev('for(let i=0;i<4;i++) __CLAY.step(0.1)');
  const y1 = await ev('__CLAY.state.discs[0].y');
  ok('开始是上升的（不是一抛就掉）', y1 > y0, y0.toFixed(2) + ' → ' + y1.toFixed(2));
  await ev('for(let i=0;i<40;i++) __CLAY.step(0.1)');
  ok('飞完一程自己离场（落地上限 / 超程）',
    await ev('(()=>{const d=__CLAY.state.discs[0];return !d||!d.alive;})()'));

  await ev('__CLAY.clearDiscs(); __CLAY.spawn(false)');
  const traj = JSON.parse(await ev(`(()=>{
    const out=[]; for(let i=0;i<30;i++){ __CLAY.step(0.1); const d=__CLAY.state.discs[0]; if(!d||!d.alive) break;
      const p=__CLAY.proj(d.x,d.y,d.z); out.push({x:Math.round(p.x),y:Math.round(p.y),z:+d.z.toFixed(1)}); }
    return JSON.stringify(out);
  })()`));
  const inScreen = traj.filter(p => p.x > -40 && p.x < 760 && p.y > 0 && p.y < 1280).length;
  ok('整条弹道基本留在画面内（不能被抛到看不见的地方）',
    inScreen >= Math.max(3, traj.length - 1), inScreen + '/' + traj.length + ' 个采样点在屏内');
  const peak = Math.min(...traj.map(p => p.y));
  ok('碟确实飞出地面高度（峰值高于地平线上方 100px）', peak < geo.hz - 100, '峰值 y=' + peak + ' 地平线=' + geo.hz);

  /* ---------------- 4. 命中判定 ---------------- */
  await ev('__CLAY.jump(0); __CLAY.pause(true); __CLAY.clearDiscs()');
  await ev('__CLAY.putDisc(0, 6, 20); __CLAY.flush()');
  const p1 = await ev('__CLAY.discScreenCss(0)');
  const before = JSON.parse(await ev('JSON.stringify(__CLAY.state)'));
  await clickAt(p1);
  const after = JSON.parse(await ev('JSON.stringify(__CLAY.state)'));
  ok('点中碟心 → 命中 +1', after.hits === before.hits + 1, before.hits + ' → ' + after.hits);
  ok('命中得分 > 0', after.score > before.score, before.score + ' → ' + after.score);
  ok('命中消耗一发弹', after.ammo === before.ammo - 1, before.ammo + ' → ' + after.ammo);
  ok('命中的碟离场（不会被打第二次）', (await ev('__CLAY.discCount()')) === 0);

  const missBefore = JSON.parse(await ev('JSON.stringify(__CLAY.state)'));
  await clickAt({ x: 60, y: 240 });
  const missAfter = JSON.parse(await ev('JSON.stringify(__CLAY.state)'));
  ok('打空地不算命中', missAfter.hits === missBefore.hits, missBefore.hits + ' → ' + missAfter.hits);
  ok('空枪照样耗弹', missAfter.ammo === missBefore.ammo - 1);
  ok('空枪把连击清零', missAfter.combo === 0, 'combo=' + missAfter.combo);

  /* 连击倍率：同一位置两枪，第二枪的分必须更高 */
  await ev('__CLAY.jump(0); __CLAY.pause(true); __CLAY.clearDiscs(); __CLAY.putDisc(0,6,20)');
  const a1 = JSON.parse(await ev('JSON.stringify(__CLAY.state)'));
  await clickAt(await ev('__CLAY.discScreenCss(0)'));
  const a2 = JSON.parse(await ev('JSON.stringify(__CLAY.state)'));
  await ev('__CLAY.putDisc(0,6,20); __CLAY.flush()');
  await clickAt(await ev('__CLAY.discScreenCss(0)'));
  const a3 = JSON.parse(await ev('JSON.stringify(__CLAY.state)'));
  ok('连中第二只的得分高于第一只（倍率生效）',
    (a3.score - a2.score) > (a2.score - a1.score),
    '第一枪 ' + (a2.score - a1.score) + '，第二枪 ' + (a3.score - a2.score));
  ok('连击数累计到 2', a3.combo === 2, 'combo=' + a3.combo);

  /* ---------------- 4.5 看见的碟必须打得到 ---------------- */
  // 伪 3D 最容易出的病是「画面上的位置」和「判定用的位置」各算一套，
  // 看着打中了却没反应。这条用"瞄碟心连打"直接验两者同源。
  await ev('__CLAY.jump(0); __CLAY.pause(true)');
  const auto = JSON.parse(await ev(`(()=>{
    const before = __CLAY.state.hits; let shots = 0;
    for (let t = 0; t < 120; t++) {
      __CLAY.step(0.05);
      if (t % 5 !== 0) continue;
      const st = __CLAY.state; let i = -1;
      for (let k = 0; k < st.discs.length; k++) if (st.discs[k].alive) { i = k; break; }
      if (i >= 0) { const p = __CLAY.discScreen(i); if (p && __CLAY.fireAt(p.x, p.y)) shots++; }
    }
    return JSON.stringify({ shots, hits: __CLAY.state.hits - before });
  })()`));
  ok('瞄着碟心打就真的能打中（渲染与判定同源）', auto.hits >= 3, JSON.stringify(auto));

  /* ---------------- 5. 弹药是硬上限 ---------------- */
  await ev('__CLAY.jump(0); __CLAY.pause(true); __CLAY.clearDiscs()');
  const s0 = JSON.parse(await ev('JSON.stringify(__CLAY.state)'));
  for (let i = 0; i < 10; i++) await ev('__CLAY.fireAt(30, 700)');
  const dry = JSON.parse(await ev('JSON.stringify(__CLAY.state)'));
  ok('8 发打光后弹药为 0', dry.ammo === 0, 'ammo=' + dry.ammo);
  ok('打光后再点不会凭空多出开火数（8 发就是 8 发）', dry.shots - s0.shots === 8,
    '本回合实际开火 ' + (dry.shots - s0.shots));
  ok('没弹时底部提示改成"等碟落地"',
    /等碟/.test(await ev('document.getElementById("foot").textContent')),
    await ev('document.getElementById("foot").textContent'));

  /* ---------------- 6. 落地算脱靶 ---------------- */
  await ev('__CLAY.jump(0); __CLAY.pause(true); __CLAY.clearDiscs(); __CLAY.spawn(false)');
  await ev('for(let i=0;i<45;i++) __CLAY.step(0.1)');
  const land = JSON.parse(await ev('JSON.stringify(__CLAY.state)'));
  ok('碟落地后自行消失（不留幽灵）', !land.discs[0] || land.discs[0].alive === false,
    JSON.stringify(land.discs[0]));
  ok('落地不消耗弹药（是碟掉了，不是开枪）', land.ammo === 8, 'ammo=' + land.ammo);

  /* ---------------- 7. 回合流转 ---------------- */
  await ev('__CLAY.jump(1)');
  ok('能跳到第 2 回合', (await ev('__CLAY.state.round')) === 1);
  const cfg2 = await ev('JSON.stringify(__CLAY.cfg()[1])');
  ok('第 2 回合真的带风（难度是加元素，不是改数值）', JSON.parse(cfg2).wind !== 0, cfg2);

  // 一整回合：6 只碟全部打掉 → 自动收尾
  await ev('__CLAY.jump(0); __CLAY.pause(true); __CLAY.clearDiscs(); for(let i=0;i<6;i++) __CLAY.launch()');
  const six = await ev('__CLAY.discCount()');
  ok('6 次抛靶给出 6 只碟', six === 6, 'n=' + six);
  for (let i = 0; i < 6; i++) {
    const pt = await ev('__CLAY.discScreenCss(' + i + ')');
    if (pt) await clickAt(pt);
  }
  await ev('__CLAY.step(0.05)');
  const settled = JSON.parse(await ev('JSON.stringify(__CLAY.state)'));
  ok('打光六只碟后本回合自动结算', settled.phase === 'settle', 'phase=' + settled.phase);
  ok('结算卡弹出', await ev('document.getElementById("endOv").classList.contains("show")'));
  const rm = JSON.parse(await ev(`JSON.stringify({
    hits: document.getElementById('edHits').textContent,
    shots: document.getElementById('edShots').textContent,
    btn: document.getElementById('edBtn').textContent
  })`));
  ok('结算卡上的命中数对得上（6）', rm.hits === '6', JSON.stringify(rm));
  ok('非最终回合有"下一回合"按钮', /下\s*一\s*回\s*合/.test(rm.btn), rm.btn);

  await ev('document.getElementById("edBtn").click()');
  await sleep(120);
  ok('点按钮真的进第 2 回合', (await ev('__CLAY.state.round')) === 1);

  /* ---------------- 8. 五回合收尾与评级 ---------------- */
  await ev('__CLAY.jump(4); __CLAY.forceEnd()');
  const fin = JSON.parse(await ev(`JSON.stringify({
    rankHidden: document.getElementById('edRank').classList.contains('hidden'),
    againHidden: document.getElementById('edAgain').classList.contains('hidden'),
    btnHidden: document.getElementById('edBtn').classList.contains('hidden'),
    rank: document.getElementById('edRank').textContent.trim()
  })`));
  ok('最后一回合出评级', !fin.rankHidden, JSON.stringify(fin));
  ok('评级是 S/A/B/C 之一', /^[SABC]/.test(fin.rank), fin.rank);
  ok('最后一回合隐藏"下一回合"', fin.btnHidden);
  ok('最后一回合给"再来一轮"', !fin.againHidden);

  await ev('document.getElementById("edAgain").click()');
  await sleep(120);
  const again = JSON.parse(await ev('JSON.stringify(__CLAY.state)'));
  ok('再来一轮真的从头开始（回合 0 / 分数清零）', again.round === 0 && again.score === 0, JSON.stringify({ r: again.round, s: again.score }));

  /* ---------------- 9. 像素取样：画的是靶场，不是纯色块 ---------------- */
  const px = JSON.parse(await ev(`(()=>{
    __CLAY.jump(0); __CLAY.pause(true); __CLAY.clearDiscs(); __CLAY.putDisc(0,6,20); __CLAY.flush();
    const c=document.getElementById('cv'), g=c.getContext('2d'), r=c.getBoundingClientRect();
    const sx=c.width/720;
    const at=(x,y)=>{const d=g.getImageData(Math.round(x*sx),Math.round(y*sx),1,1).data;return [d[0],d[1],d[2]];};
    const d=__CLAY.state.discs[0], p=__CLAY.proj(d.x,d.y,d.z);
    return JSON.stringify({ sky:at(360,260), ground:at(360,980), disc:at(p.x,p.y), hz:__CLAY.HORIZON });
  })()`));
  ok('地平线以上是冷色天空（B ≥ R）', px.sky[2] >= px.sky[0], JSON.stringify(px.sky));
  ok('地平线以下是草地绿（G 明显高于 B）', px.ground[1] > px.ground[2] + 12, JSON.stringify(px.ground));
  ok('碟心是橘红色（R 远高于 G）', px.disc[0] > px.disc[1] + 40 && px.disc[0] > 120, JSON.stringify(px.disc));
  ok('天空与地面颜色确实不同（不是一片纯色）',
    Math.abs(px.sky[1] - px.ground[1]) > 18 || Math.abs(px.sky[2] - px.ground[2]) > 18,
    JSON.stringify([px.sky, px.ground]));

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
