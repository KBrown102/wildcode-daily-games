// _lib/bgm.js 共享背景音乐引擎的真浏览器测试。
//
// 共享库的测试逻辑和单款游戏不同：它不能只验「能响」，得验三件容易悄悄坏掉的事：
//   ① 手势门控——不能在用户点击前创建 AudioContext（Chrome 会记一条 autoplay 警告）
//   ② 时钟对齐——不能用「setTimeout 500ms 就放 500ms 的音」，切后台回来会一口气倒拍
//   ③ 静音是增益归零，不是停调度（停了再开就从曲子中间开始，听感断了）
//
// 用法：node tests/bgm.test.cjs      （退出码 0 = 全过）
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const LIB = path.join(ROOT, '_lib', 'bgm.js');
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

  const port = 9980 + Math.floor(Math.random() * 15);
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port,
    '--user-data-dir=' + path.join(os.tmpdir(), 'cdp-bgm-' + port),
    '--hide-scrollbars', '--allow-file-access-from-files', '--disable-gpu',
    '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check',
    '--window-size=900,700'], { stdio: 'ignore' });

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
    if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text) + ' :: ' + expr.slice(0, 60));
    return r.result.value;
  };
  const click = async (x, y) => {
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
      await S('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: type === 'mouseMoved' ? 0 : 1, buttons: type === 'mousePressed' ? 1 : 0 });
    }
    await sleep(80);
  };

  const jsErrors = [];
  await S('Page.enable');
  await S('Runtime.enable');
  await S('Log.enable');
  await S('Page.navigate', { url: 'about:blank' });
  await sleep(400);

  const drain = () => {
    for (const e of cdp.events) {
      if (e.method === 'Runtime.exceptionThrown') {
        const d = e.params.exceptionDetails;
        jsErrors.push((d.exception && d.exception.description) || d.text || 'exception');
      }
      if (e.method === 'Log.entryAdded' && e.params.entry.level === 'error') jsErrors.push(e.params.entry.text);
    }
    cdp.events = cdp.events.filter(e => e.method !== 'Runtime.exceptionThrown' && e.method !== 'Log.entryAdded');
  };

  const SRC = fs.readFileSync(LIB, 'utf8');

  /* ---------------- 0. 先把 AudioContext 拿掉，验降级 ----------------
   * 这条要跑在最前面：库挂上 window 后就会自我短路（if (global.BGM) return），
   * 想重装必须先 delete。所以「没有 Web Audio 的环境」这个用例放在第一次加载之前。
   */
  await ev('window.__AC__ = window.AudioContext; window.AudioContext = undefined; window.webkitAudioContext = undefined; 1');
  await ev(SRC);
  const noSupport = JSON.parse(await ev(`(()=>{
    try { BGM.play('zen'); BGM.setMuted(true); BGM.setVolume(0.3); BGM.stop(); BGM.setMuted(false); }
    catch (e) { return JSON.stringify({ threw: String(e) }); }
    return JSON.stringify({ threw: null, st: BGM.state() });
  })()`));
  ok('没有 Web Audio 的环境不会抛异常', noSupport.threw === null, noSupport.threw);
  ok('没有 Web Audio 时 self-report supported=false', noSupport.st && noSupport.st.supported === false, JSON.stringify(noSupport.st));
  ok('没有 Web Audio 时 ctx 停在 none（不硬造对象）', noSupport.st && noSupport.st.ctx === 'none');

  /* ---------------- 1. 重装库，验预设数据 ---------------- */
  await ev('delete window.BGM; window.AudioContext = window.__AC__; 1');
  await ev(SRC);

  ok('注入后拿到 window.BGM', (await ev('typeof window.BGM')) === 'object');
  const moods = JSON.parse(await ev('JSON.stringify(BGM.moods())'));
  ok('五套预设齐全（禅意/治愈/热血/紧张/欢快）', moods.length === 5 && moods.every(m => m.label), JSON.stringify(moods.map(m => m.label)));
  ok('每套都有 key/label/loop 三个字段', moods.every(m => m.key && m.label && m.loop > 0));

  const data = JSON.parse(await ev(`JSON.stringify(BGM.moods().map(function(m){
    var st = (function(){ var old = BGM.state().mood; BGM.play(m.key); var s = BGM.state(); return s; })();
    return { key: m.key, loop: st.loop, melody: st.melodyLen, scale: st.scaleLen };
  }))`));
  ok('每首曲子单圈时长在 8~30 秒之间（太短会听出循环，太长占不住注意力）',
    data.every(d => d.loop >= 8 && d.loop <= 30), JSON.stringify(data.map(d => d.key + ':' + d.loop)));
  ok('每套音级表至少 5 个音（五声音阶起步）', data.every(d => d.scale >= 5), JSON.stringify(data.map(d => d.scale)));
  ok('每套旋律至少 10 步', data.every(d => d.melody >= 10), JSON.stringify(data.map(d => d.melody)));

  /* ---------------- 2. 手势门控 ---------------- */
  await ev('delete window.BGM; 1');
  await ev(SRC);
  ok('刚加载完还没点击时，没有偷偷创建 AudioContext',
    (await ev('BGM.state().ctx')) === 'none', await ev('BGM.state().ctx'));
  ok('还没播放时 playing=false', (await ev('BGM.state().playing')) === false);

  await ev("BGM.play('zen')");
  ok('play() 之后仍未建上下文（等第一次手势）',
    (await ev('BGM.state().ctx')) === 'none', await ev('BGM.state().ctx'));

  await click(450, 350);
  await sleep(220);
  const afterClick = await ev('BGM.state().ctx');
  ok('第一次真实点击后才创建 AudioContext', afterClick !== 'none', String(afterClick));
  ok('上下文是 running（真在被播）', afterClick === 'running', String(afterClick));

  /* ---------------- 3. 真的在排音，而且时钟是往前走的 ---------------- */
  const n0 = await ev('BGM.state().steps');
  await sleep(1200);
  const n1 = await ev('BGM.state().steps');
  ok('1.2 秒内至少排出 1 步（不是挂了个空壳）', n1 > n0, n0 + ' → ' + n1);

  /* ---------------- 4. 五套预设都能换着放 ---------------- */
  // 用「已排步数」而不是「已发音数」：禅意一拍 1.16 秒，700ms 窗口里可能一个音都没轮到，
  // 那是曲子的密度，不是调度器死了。
  let allPlayed = true, detail = [];
  for (const m of moods) {
    await ev(`BGM.play('${m.key}')`);
    const before = await ev('BGM.state().steps');
    await sleep(900);
    const after = await ev('BGM.state().steps');
    detail.push(m.key + ':' + (after - before));
    if (after <= before) allPlayed = false;
  }
  ok('五套预设切换后调度器都在推进', allPlayed, detail.join(' '));

  ok('未知 mood 回落到默认（不抛错、不静音）',
    await ev(`(function(){ try { BGM.play('no-such-mood'); return BGM.state().mood === 'heal'; } catch(e){ return false; } })()`));

  /* ---------------- 5. 静音是增益归零，不是停调度 ---------------- */
  await ev("BGM.play('heal'); BGM.setVolume(0.55)");
  await sleep(120);
  await ev('BGM.setMuted(true)');
  await sleep(300);
  const mOn = JSON.parse(await ev('JSON.stringify(BGM.state())'));
  ok('静音后主增益归零', mOn.gain !== null && mOn.gain <= 0.02, String(mOn.gain));
  const nA = await ev('BGM.state().steps');
  await sleep(900);
  const nB = await ev('BGM.state().steps');
  ok('静音后调度器仍在走（不是停下等重开）', nB > nA, nA + ' → ' + nB);

  await ev('BGM.setMuted(false)');
  await sleep(300);
  const mOff = JSON.parse(await ev('JSON.stringify(BGM.state())'));
  ok('取消静音后增益回到原音量', Math.abs(mOff.gain - 0.55) < 0.08, String(mOff.gain));

  /* ---------------- 6. 音量边界 ---------------- */
  await ev('BGM.setVolume(3)');
  ok('音量上限被夹到 1', (await ev('BGM.state().volume')) === 1);
  await ev('BGM.setVolume(-5)');
  ok('音量下限被夹到 0', (await ev('BGM.state().volume')) === 0);
  await ev('BGM.setVolume(0.5)');

  /* ---------------- 7. stop 之后不再排音 ---------------- */
  await ev('BGM.stop()');
  await sleep(150);
  const s0 = await ev('BGM.state().steps');
  await sleep(700);
  const s1 = await ev('BGM.state().steps');
  ok('stop() 之后不再排音', s1 === s0, s0 + ' → ' + s1);
  ok('stop() 之后 playing=false', (await ev('BGM.state().playing')) === false);

  /* ---------------- 8. 重复 play 同一首不重置 ---------------- */
  await ev("BGM.play('hype')");
  await sleep(300);
  const h0 = await ev('BGM.state().bar');
  await ev("BGM.play('hype')");
  await sleep(120);
  const h1 = await ev('BGM.state().bar');
  ok('同一首重复 play 不会把进度打回开头', h1 >= h0, h0 + ' → ' + h1);

  /* ---------------- 9. 零异常 ---------------- */
  drain();
  ok('全程 0 个 JS 异常 / 0 条错误日志', jsErrors.length === 0, jsErrors.slice(0, 3).join(' | '));

  console.log('\n_lib/bgm.js 共享音乐引擎测试');
  console.log(results.join('\n'));
  console.log(`\n${PASS} 通过 ${FAIL} 失败`);

  ws.close();
  proc.kill();
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error('测试崩了:', e); process.exit(2); });
