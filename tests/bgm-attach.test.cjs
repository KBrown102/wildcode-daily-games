// 背景音乐接入回归测试：跑遍所有引用了 ../_lib/bgm.js 的游戏。
//
// 这条测试验的不是「引擎能不能响」（那是 bgm.test.cjs 的事），
// 而是每一款接进来之后的三件具体事：
//   ① 引擎在这个页面里真的被加载、且第一次点击后真的开始放
//   ② 点这款游戏自己的静音按钮，背景音乐跟着静音（不是两套开关各管各的）
//   ③ 页面零 JS 异常——批量改十个文件最容易的坏法就是改崩了某一款
//
// 以后每接一款新的，这条测试自动把它带进来，不用改代码。
//
// 用法：node tests/bgm-attach.test.cjs      （退出码 0 = 全过）
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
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

/* 找出所有接了背景音乐的游戏：games + derivatives 都要覆盖（衍生作品同样接了 bgm.js），
   按 file 去重（manifest 里 256 等存在 id/文件夹重复，别把同一页测两遍）。 */
function attached() {
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  const out = [], seen = new Set();
  for (const g of [...m.games, ...(m.derivatives || [])]) {
    const f = path.join(ROOT, 'games', g.folder, 'index.html');
    if (seen.has(g.folder) || !fs.existsSync(f)) continue;
    seen.add(g.folder);
    const s = fs.readFileSync(f, 'utf8');
    if (s.includes('_lib/bgm.js')) out.push({ id: g.id, folder: g.folder, title: g.title, file: f });
  }
  return out;
}

(async () => {
  const games = attached();
  if (!games.length) { console.error('没有任何游戏接入 bgm.js'); process.exit(2); }

  const exe = findChrome();
  if (!exe) { console.error('找不到 chrome-headless-shell（可用 CHROME_EXE 指定）'); process.exit(2); }

  const port = 9960 + Math.floor(Math.random() * 15);
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port,
    '--user-data-dir=' + path.join(os.tmpdir(), 'cdp-bgmatt-' + port),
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
    if (r.exceptionDetails) return { __err: (r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text };
    return r.result.value;
  };
  const click = async (x, y) => {
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
      await S('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: type === 'mouseMoved' ? 0 : 1, buttons: type === 'mousePressed' ? 1 : 0 });
    }
    await sleep(90);
  };

  await S('Page.enable');
  await S('Runtime.enable');
  await S('Log.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: 420, height: 860, deviceScaleFactor: 1, mobile: false });

  console.log('\n背景音乐接入回归（' + games.length + ' 款）');

  for (const g of games) {
    cdp.events = [];
    await S('Page.navigate', { url: 'file:///' + g.file.replace(/\\/g, '/') });
    await sleep(1300);

    const errs = [];
    const grabErrs = () => {
      for (const e of cdp.events) {
        if (e.method === 'Runtime.exceptionThrown') {
          const d = e.params.exceptionDetails;
          errs.push((d.exception && d.exception.description) || d.text || 'exception');
        }
        if (e.method === 'Log.entryAdded' && e.params.entry.level === 'error') errs.push(e.params.entry.text);
      }
      cdp.events = [];
    };

    const has = await ev('typeof window.BGM');
    // 真实点击 = 用户手势；没有它浏览器不允许出声
    await click(6, 6);
    await sleep(550);
    const st = await ev('JSON.stringify(BGM.state ? BGM.state() : null)');
    const s1 = st && st.__err ? null : JSON.parse(st);

    ok(`[${g.id}] ${g.title} · 引擎已加载`, has === 'object', String(has));
    ok(`[${g.id}] 点击后开始播放（ctx=running, steps>0）`,
      !!s1 && s1.ctx === 'running' && s1.steps > 0, JSON.stringify(s1));

    // 点它自己的静音按钮，看背景音乐有没有跟着哑
    const clicked = await ev(`(function(){
      var b = document.querySelector('#muteBtn,#btnMute,#mute');
      if (!b) return 'no-button';
      b.click(); return 'ok';
    })()`);
    await sleep(320);
    const s2 = JSON.parse(await ev('JSON.stringify(BGM.state())'));
    ok(`[${g.id}] 游戏静音按钮能带动背景音乐`, clicked === 'ok' && s2.muted === true && s2.gain <= 0.03,
      clicked + ' muted=' + s2.muted + ' gain=' + s2.gain);

    await ev(`(function(){ var b=document.querySelector('#muteBtn,#btnMute,#mute'); if(b) b.click(); })()`);
    await sleep(320);
    const s3 = JSON.parse(await ev('JSON.stringify(BGM.state())'));
    ok(`[${g.id}] 取消静音后音量回来`, s3.muted === false && s3.gain > 0.25,
      'muted=' + s3.muted + ' gain=' + s3.gain);

    grabErrs();
    ok(`[${g.id}] 页面零 JS 异常`, errs.length === 0, errs.slice(0, 2).join(' | '));
  }

  console.log(results.join('\n'));
  console.log(`\n${PASS} 通过 ${FAIL} 失败`);

  ws.close();
  proc.kill();
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error('测试崩了:', e); process.exit(2); });
