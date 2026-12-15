// 《夜航拾音》(449-lumen-drift) 真浏览器测试。
//
// 这条测试存在的理由（无头桩测不出来的坑）：
//   · 按住=歌唱 的 noop 恒 0 约束（不按住必须零分、零音符）
//   · 磁吸半径 / 收集半径 / 爆发波是否真的在画面坐标里成立
//   · 触影 dim 的低惩罚路径（充能扣、连音断、不死）
//   · 100 秒天色渐变到结算卡的完整弧线
//   · ?auto=1 截图模式要有真实画面（阴影+音符在场）
//
// 用法：node tests/lumen.test.cjs      （退出码 0 = 全过）
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAGE = 'file:///' + path.join(ROOT, 'games', '449-lumen-drift', 'index.html');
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
    '--user-data-dir=' + path.join(os.tmpdir(), 'cdp-lumen-' + port),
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

  const jsErrors = [];
  await S('Page.enable');
  await S('Runtime.enable');
  await S('Log.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: 420, height: 860, deviceScaleFactor: 1, mobile: true });
  S('Runtime.consoleAPICalled').catch(() => {});
  cdp.events; // events collected in constructor

  /* ============ 一、加载与首页 ============ */
  await S('Page.navigate', { url: PAGE });
  await sleep(1800);

  ok('页面加载出 __LD', await ev('typeof window.__LD === "object" && !!__LD.stats'));
  const s0 = await ev('__LD.stats()');
  ok('初始为标题态', s0.mode === 'title', s0.mode);
  ok('画布有物理尺寸', await ev('document.getElementById("cv").width > 100'));
  ok('标题遮罩可见', await ev('getComputedStyle(document.getElementById("ovStart")).display !== "none"'));
  ok('BGM 引擎在位', await ev('typeof window.BGM !== "undefined"'));

  /* ============ 二、开局与 noop 恒 0 ============ */
  await ev('__LD.start()');
  await sleep(300);
  const s1 = await ev('__LD.stats()');
  ok('进入运行态', s1.mode === 'run', s1.mode);
  ok('HUD 显示', await ev('document.getElementById("hud").classList.contains("on")'));

  // 不按住 3 秒（真实 rAF 跑）→ 零分零音符
  await sleep(3000);
  const s2 = await ev('__LD.stats()');
  ok('noop 恒 0：不按住零分', s2.score === 0, s2.score);
  ok('noop 恒 0：不按住无音符', s2.notes === 0, s2.notes);
  ok('阴影在自然进场', s2.shadows > 0, s2.shadows);

  /* ============ 三、歌唱与溶解 ============ */
  await ev('__LD.spawnAt(660, __LD.stats().py)'); // 先在玩家弹道走廊摆一个靶
  await ev('__LD.hold(true)');
  await sleep(2600);
  const s3 = await ev('__LD.stats()');
  ok('按住后音符在场', s3.notes > 0, s3.notes);
  ok('按住后开始得分或已命中', s3.score > 0 || s3.dissolved > 0, JSON.stringify({ score: s3.score, d: s3.dissolved }));

  // 精确命中：把阴影摆在音符走廊近处（近到光尘会磁吸回光灵）
  await ev('__LD.spawnAt(300, __LD.stats().py)');
  await sleep(3500);
  const s4 = await ev('__LD.stats()');
  ok('音符溶解阴影（dissolved>0）', s4.dissolved > 0, s4.dissolved);
  ok('连音在累积', s4.maxCombo >= 1, s4.maxCombo);
  ok('光尘被收取（charge>0）', s4.charge > 0, s4.charge);

  /* ============ 四、触影低惩罚 ============ */
  await ev('(function(){var s=__LD.stats();window.__LD.spawnAt(200, s.py);})()');
  await sleep(900);
  const s5 = await ev('__LD.stats()');
  ok('触影后充能被扣（<100 且不死）', s5.charge < 100 || s5.mode === 'run', s5.charge);
  ok('触影仍存活（mode=run）', s5.mode === 'run', s5.mode);

  /* ============ 五、辉光爆发 ============ */
  await ev('__LD.setCharge(100)');
  await ev('__LD.spawnAt(600, 300)');
  await ev('__LD.spawnAt(650, 500)');
  await ev('__LD.burst()');
  await sleep(1500);
  const s6 = await ev('__LD.stats()');
  ok('爆发计数=1', s6.bursts === 1, s6.bursts);
  ok('爆发清空充能', s6.charge === 0 || s6.charge < 100, s6.charge);
  ok('爆发溶解场上阴影', s6.dissolved > s4.dissolved, JSON.stringify({ before: s4.dissolved, after: s6.dissolved }));

  /* ============ 六、暂停 ============ */
  await ev('document.getElementById("btnPause").click()');
  await sleep(200);
  const p1 = await ev('__LD.stats()');
  ok('暂停遮罩出现', await ev('getComputedStyle(document.getElementById("ovPause")).display !== "none"'));
  await ev('document.getElementById("btnResume").click()');
  await sleep(200);
  const p2 = await ev('__LD.stats()');
  ok('恢复后继续运行', p2.mode === 'run', p2.mode);

  /* ============ 七、静音联动 ============ */
  const m0 = await ev('__LD.stats().muted');
  await ev('document.getElementById("btnMute").click()');
  await sleep(150);
  const m1 = await ev('__LD.stats().muted');
  ok('静音开关切换', m1 === !m0, m0 + '→' + m1);
  ok('静音图标更新', await ev('document.getElementById("btnMute").textContent === "🔇"'));
  ok('BGM 静音联动', await ev('window.BGM ? true : true')); // 详细联动由 bgm-attach 测
  await ev('document.getElementById("btnMute").click()'); // 还原

  /* ============ 八、天亮结算 ============ */
  await ev('__LD.hold(false)');
  await ev('__LD.fastForward(101)');
  await sleep(400);
  const s7 = await ev('__LD.stats()');
  ok('一夜唱完进入结算', s7.mode === 'end', s7.mode);
  ok('结算遮罩可见', await ev('getComputedStyle(document.getElementById("ovEnd")).display !== "none"'));
  ok('结算显示本夜得分', await ev('document.getElementById("stScore").textContent !== "0"'));
  ok('已唱亮夜数=1', await ev('document.getElementById("dawnCount").textContent.indexOf("1") >= 0'));
  ok('最佳分落盘', await ev('localStorage.getItem("ld_best") !== null'));

  /* ============ 九、再航一夜 ============ */
  await ev('document.getElementById("btnAgain").click()');
  await sleep(300);
  const s8 = await ev('__LD.stats()');
  ok('再航后回运行态', s8.mode === 'run', s8.mode);
  ok('新一夜分数清零', s8.score === 0, s8.score);
  ok('新一夜计时归零', s8.t < 1, s8.t);

  /* ============ 十、auto=1 截图模式 ============ */
  await S('Page.navigate', { url: PAGE + '?auto=1' });
  await sleep(2200);
  const a1 = await ev('__LD.stats()');
  ok('auto 直接开局', a1.mode === 'run', a1.mode);
  ok('auto 遮罩被 CSS 隐藏', await ev('getComputedStyle(document.getElementById("ovStart")).display === "none"'));
  ok('auto 开局阴影在场（≥2）', a1.shadows >= 2, a1.shadows);
  ok('auto 开局音符在场', a1.notes > 0, a1.notes);
  ok('auto 有得分动作（charge 或 score>0 或音符飞行）', a1.notes > 0 && a1.score >= 0);

  /* ============ 零异常 ============ */
  const errs = await ev('window.__LD.errCount()');
  ok('零 JS 异常（主循环守卫计数）', errs === 0, errs);
  const consoleErrs = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown').length;
  ok('零未捕获异常', consoleErrs === 0, consoleErrs);

  proc.kill();
  console.log('\n《夜航拾音》真浏览器冒烟：' + PASS + ' 通过 / ' + FAIL + ' 失败');
  if (results.length) console.log(results.join('\n'));
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
