// 真实浏览器截图/交互工具（CDP 直连，不依赖 playwright 模块）。
//
// 用法：
//   node tools/shot.cjs --url "file:///E:/.../index.html" --out shot.png
//   node tools/shot.cjs --url "..." --out h.png --w 1440 --h 900 --hover ".gcard"
//   node tools/shot.cjs --url "..." --out b.png --js "goBrowse('cat','解谜')" --wait 1200
//   node tools/shot.cjs --url "..." --out m.png --w 390 --h 844 --mobile
//
// 参数：
//   --url    页面地址（必填）
//   --out    输出 PNG 路径（必填）
//   --w/--h  视口尺寸，默认 1440x900
//   --wait   页面就绪后额外等待毫秒，默认 2200
//   --js     截图前在页面里执行的表达式（可用来切视图/切语言）
//   --hover  把鼠标移到匹配选择器的元素中心（触发 CSS :hover，dispatchEvent 做不到）
//   --lang   Accept-Language / navigator.language 覆盖（en/es/pt/ja）
//   --mobile 390x844 + 移动端 UA + touch
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  if (i < 0) return def;
  const v = process.argv[i + 1];
  return (v && !v.startsWith('--')) ? v : true;
}
const URL_ = arg('url');
const OUT = arg('out');
if (!URL_ || !OUT) { console.error('需要 --url 与 --out'); process.exit(2); }
const W = +(arg('w', 0) || (process.argv.includes('--mobile') ? 390 : 1440));
const H = +(arg('h', 0) || (process.argv.includes('--mobile') ? 844 : 900));
const WAIT = +(arg('wait', 2200));
const JSEXPR = arg('js', null);
const HOVER = arg('hover', null);
const LANG = arg('lang', 'zh-CN');
const MOBILE = process.argv.includes('--mobile');

function findChrome() {
  if (process.env.CHROME_EXE && fs.existsSync(process.env.CHROME_EXE)) return process.env.CHROME_EXE;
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

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function httpJson(url) {
  const res = await fetch(url);
  return res.json();
}

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.events = []; this.ready = false;
    ws.addEventListener('message', ev => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) {
        const { res, rej } = this.pending.get(m.id);
        this.pending.delete(m.id);
        m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
      } else if (m.method) this.events.push(m);
    });
    this.ready = true;
  }
  send(method, params) {
    return this._raw({ method, params: params || {} });
  }
  /* flatten 模式下 sessionId 是消息顶层字段，不能塞进 params */
  sendTo(sessionId, method, params) {
    return this._raw({ method, params: params || {}, sessionId });
  }
  _raw(msg) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify(Object.assign({ id }, msg)));
      setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); rej(new Error('timeout ' + msg.method)); } }, 20000);
    });
  }
}

(async () => {
  const exe = findChrome();
  if (!exe) { console.error('找不到 chrome-headless-shell'); process.exit(2); }
  const port = 9300 + Math.floor(Math.random() * 500);
  const userDir = path.join(os.tmpdir(), 'cdp-shot-' + port);
  const args = ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + userDir,
    '--hide-scrollbars', '--allow-file-access-from-files', '--disable-gpu',
    // 3D 游戏要 WebGL：headless 下没有真 GPU，必须显式允许 SwiftShader 软渲染，
    // 否则 canvas 全黑、截图看不出任何东西（Chrome 120+ 默认禁用不安全软渲染）
    '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader',
    '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check',
    '--window-size=' + W + ',' + H];
  if (MOBILE) args.push('--user-agent=Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1');
  const proc = spawn(exe, args, { stdio: 'ignore' });

  let wsUrl = null;
  for (let i = 0; i < 60; i++) {
    try {
      const v = await httpJson('http://127.0.0.1:' + port + '/json/version');
      wsUrl = v.webSocketDebuggerUrl; if (wsUrl) break;
    } catch (e) { await sleep(150); }
  }
  if (!wsUrl) { console.error('无法连接 CDP'); proc.kill(); process.exit(2); }

  const ws = new WebSocket(wsUrl);
  await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
  const cdp = new CDP(ws);

  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const S = (method, params) => cdp.sendTo(sessionId, method, params);

  await S('Page.enable');
  await S('Runtime.enable');
  await S('Log.enable');
  const errors = [];
  cdp.events.forEach(e => {
    if (e.method === 'Runtime.exceptionThrown') errors.push('EXC ' + (e.params.exceptionDetails.text || ''));
    if (e.method === 'Log.entryAdded' && e.params.entry.level === 'error') errors.push('ERR ' + e.params.entry.text);
  });

  await S('Emulation.setDeviceMetricsOverride', {
    width: W, height: H, deviceScaleFactor: 1, mobile: MOBILE,
  });
  await S('Emulation.setLocaleOverride', { locale: LANG }).catch(() => {});
  if (MOBILE) await S('Emulation.setTouchEmulationEnabled', { enabled: true });

  await S('Page.navigate', { url: URL_ });
  await sleep(WAIT);

  if (JSEXPR) {
    const r = await S('Runtime.evaluate', { expression: JSEXPR, returnByValue: true, awaitPromise: true });
    await sleep(700);
    if (r.exceptionDetails) errors.push('JS ' + (r.exceptionDetails.text || ''));
  }

  if (HOVER) {
    const q = await S('Runtime.evaluate', {
      expression: '(()=>{const e=document.querySelector(' + JSON.stringify(HOVER) + ');' +
        'if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()',
      returnByValue: true,
    });
    const pt = q.result && q.result.value;
    if (pt) {
      await S('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pt.x, y: pt.y, buttons: 0 });
      await sleep(700);
    } else errors.push('hover 目标未找到: ' + HOVER);
  }

  const shot = await S('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(OUT, Buffer.from(shot.data, 'base64'));

  // 汇总页面内报错
  cdp.events.forEach(e => {
    if (e.method === 'Runtime.exceptionThrown') {
      const t = e.params.exceptionDetails;
      errors.push('EXC ' + (t.exception ? (t.exception.description || t.exception.value) : t.text));
    }
  });

  if (errors.length) { console.log('page errors:'); errors.slice(0, 8).forEach(e => console.log('  ' + e)); }
  else console.log('no page errors');
  console.log('wrote ' + OUT + ' (' + W + 'x' + H + ')');

  ws.close(); proc.kill();
  setTimeout(() => process.exit(0), 300);
})().catch(e => { console.error(e); process.exit(1); });
