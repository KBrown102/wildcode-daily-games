/* 479 铁壁 · 真浏览器 CDP 冒烟：开局真点击→遮罩消失→指针可达→真拖拽击毁→静音联动→图鉴→auto→移动端→零异常 */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const PAGE = 'file:///' + path.join(ROOT, 'games', '479-iron-bulwark', 'index.html').replace(/\\/g, '/');
const sleep = ms => new Promise(r => setTimeout(r, ms));
function findChrome() {
  if (process.env.CHROME_EXE && fs.existsSync(process.env.CHROME_EXE)) return process.env.CHROME_EXE;
  const local = path.join(os.homedir(), 'AppData', 'Local', 'ms-playwright');
  const cands = ['C://Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C://Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe', path.join(os.homedir(), 'AppData', 'Local', 'Google', 'Chrome', 'Application', 'chrome.exe'), '/usr/bin/google-chrome'];
  try { fs.readdirSync(local).filter(d => d.startsWith('chromium')).forEach(d => { ['chrome-win64', 'chrome-win', 'chrome-headless-shell-win64'].forEach(sub => { const exe2 = path.join(local, d, sub, fs.existsSync(path.join(local, d, sub, 'chrome.exe')) ? 'chrome.exe' : 'chrome-headless-shell.exe'); if (fs.existsSync(exe2)) cands.unshift(exe2); }); const p2 = path.join(local, d, 'chrome-linux', 'chrome'); if (fs.existsSync(p2)) cands.unshift(p2); }); } catch (e) {}
  for (const exe of cands) if (fs.existsSync(exe)) return exe;
  return null;
}
class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.events = []; ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && this.pending.has(m.id)) { const p = this.pending.get(m.id); this.pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); } else if (m.method) this.events.push(m); }); }
  send(method, params, sessionId) { const id = ++this.id; return new Promise((res, rej) => { this.pending.set(id, { res, rej }); this.ws.send(JSON.stringify({ id, method, params: params || {}, sessionId })); setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); rej(new Error('timeout ' + method)); } }, 20000); }); }
}
let PASS = 0, FAIL = 0;
const ok = (n, c, e) => { if (c) { PASS++; console.log('  ✓ ' + n); } else { FAIL++; console.log('  ✗ ' + n + (e === undefined ? '' : ' → ' + e)); } };
(async () => {
  const exe = findChrome(); if (!exe) throw new Error('找不到 Chrome');
  const port = 12100 + Math.floor(Math.random() * 200);
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + path.join(os.tmpdir(), 'cdp-iron-' + port + '-' + Date.now()), '--hide-scrollbars', '--allow-file-access-from-files', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check', '--window-size=520,900'], { stdio: 'ignore' });
  let wsUrl = null;
  for (let i = 0; i < 70; i++) { try { const v = await (await fetch('http://127.0.0.1:' + port + '/json/version')).json(); if (v.webSocketDebuggerUrl) { wsUrl = v.webSocketDebuggerUrl; break; } } catch (e) { await sleep(150); } }
  if (!wsUrl) { proc.kill(); throw new Error('CDP 连不上'); }
  const ws = new WebSocket(wsUrl); await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
  const cdp = new CDP(ws);
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => cdp.send(m, p, sessionId);
  const ev = async expr => { const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error('eval ' + JSON.stringify(r.exceptionDetails).slice(0, 400)); return r.result.value; };
  const mouse = (type, x, y, buttons) => S('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: type === 'mousePressed' || type === 'mouseReleased' ? 1 : 0, buttons });
  const click = async (x, y) => { await mouse('mouseMoved', x, y, 0); await mouse('mousePressed', x, y, 1); await mouse('mouseReleased', x, y, 0); };
  const center = id => ev(`(()=>{const e=document.getElementById(${JSON.stringify(id)}),r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable'); await S('Emulation.setDeviceMetricsOverride', { width: 520, height: 900, deviceScaleFactor: 1, mobile: false });
  await S('Page.navigate', { url: PAGE }); await sleep(1200);

  // ---- 基础 ----
  ok('钩子与内核就绪', await ev('!!window.__IRON && !!window.IronSim'));
  ok('BGM 引擎已加载', await ev('!!window.BGM'));
  ok('BGM 按 hype 预设接入', await ev('window.BGM.state().mood==="hype" && window.BGM.state().melodyLen>0'));
  ok('开场遮罩可见', await ev('document.getElementById("ovStart").hidden===false'));
  ok('结算与图鉴遮罩初始隐藏', await ev('document.getElementById("ovOver").hidden===true && document.getElementById("ovBook").hidden===true'));
  ok('Canvas backing 为 720×960', await ev('document.getElementById("game").width===720 && document.getElementById("game").height===960'));

  // ---- 语言：独立运行有语言入口，切中文纯中文 ----
  ok('独立运行显示语言入口', await ev('(()=>{const s=document.querySelector("select[data-i18n-locals],select.game-lang-select,select[aria-label*=lang i]");return !!s;})()'));
  const langSet = await ev(`(()=>{const s=[...document.querySelectorAll('select')].find(x=>[...x.options].some(o=>o.value==='zh'));if(!s)return false;s.value='zh';s.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
  ok('切中文后标题为中文', langSet && await ev('document.title==="铁壁"'));
  await ev(`(()=>{const s=[...document.querySelectorAll('select')].find(x=>[...x.options].some(o=>o.value==='en'));if(s){s.value='en';s.dispatchEvent(new Event('change',{bubbles:true}));}})()`);

  // ---- 开局链路：真点开始 ----
  let p = await center('btnStart'); await click(p.x, p.y); await sleep(300);
  ok('真点开始后开场遮罩消失', await ev('document.getElementById("ovStart").hidden===true'));
  ok('进入 play 且波次≥1', await ev('window.__IRON.phase()==="play" && window.__IRON.state().wave>=1'));
  ok('HUD 中心指针可达游戏区', await ev('(()=>{const c=document.getElementById("game");const r=c.getBoundingClientRect();const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return hit===c;})()'));
  ok('点击后 BGM 进入播放态', await ev('window.BGM.state().ctx==="running" && window.BGM.state().steps>0'));

  // ---- 真拖拽： steering + 开火（真实指针事件） ----
  const cvBox = await ev('(()=>{const r=document.getElementById("game").getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height};})()');
  const cx = cvBox.x + cvBox.w / 2, cy = cvBox.y + cvBox.h * 0.82;
  await S('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx, y: cy, buttons: 0 });
  await S('Input.dispatchMouseEvent', { type: 'mousePressed', x: cx, y: cy, button: 'left', clickCount: 1, buttons: 1 });
  await S('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx + 2, y: cy - 60, buttons: 1 });
  await sleep(120);
  ok('真拖拽后玩家开火（子弹出现）', await ev('window.__IRON.state().bullets.some(b=>b.owner==="p") || window.__IRON.state().kills>0'));
  await S('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cx + 2, y: cy - 60, button: 'left', clickCount: 1, buttons: 0 });

  // ---- 静止开火专项（用户核心反馈：不移动也能射击，只受 fireCd 限制）----
  await ev('window.__IRON.state().bullets.length=0');
  const sx = cvBox.x + cvBox.w / 2, sy = cvBox.y + cvBox.h * 0.82;
  await S('Input.dispatchMouseEvent', { type: 'mouseMoved', x: sx, y: sy, buttons: 0 });
  await S('Input.dispatchMouseEvent', { type: 'mousePressed', x: sx, y: sy, button: 'left', clickCount: 1, buttons: 1 });
  await sleep(60); // 按住但完全不拖动，位移=0
  const fireCdBefore = await ev('window.__IRON.state().player.fireCd');
  await sleep(220); // 等过至少一个 fireCd 周期
  ok('静止按住（位移0）照样开火', await ev('window.__IRON.state().bullets.some(b=>b.owner==="p")'), 'fireCd@' + fireCdBefore);
  await S('Input.dispatchMouseEvent', { type: 'mouseReleased', x: sx, y: sy, button: 'left', clickCount: 1, buttons: 0 });

  // ---- 内核驱动真实击毁 + 图鉴（钩子推进，验证结算/存档链路） ----
  const killRes = await ev(`(()=>{try{const Sim=window.IronSim,st=window.__IRON.state();st.spawnQueue=[];const px=st.player.x,py=st.player.y;for(let i=0;i<3;i++){const e=Sim.spawnEnemy(st,'scout',px,py-120-i*60);e.speed=0;}Sim.setMove(st,0,0);Sim.setAim(st,-Math.PI/2);Sim.setFire(st,true);for(let k=0;k<360;k++)Sim.step(st);Sim.setFire(st,false);return{score:st.score,kills:st.kills,byType:st.killsByType};}catch(err){return{ERR:err.stack};}})()`);
  if (killRes.ERR) { console.log('  [killRes ERR]', killRes.ERR); }
  ok('钩子系统击毁得分且按类型统计', killRes.score > 0 && killRes.kills >= 3 && killRes.byType.scout >= 3, JSON.stringify(killRes));
  await ev('window.__IRON.step(0)'); // 触发一次 HUD 刷新
  ok('HUD 分数与内核一致', await ev('String(window.__IRON.state().score)===document.getElementById("score").textContent'));

  // ---- 图鉴面板 ----
  p = await center('btnBook'); await click(p.x, p.y); await sleep(200);
  ok('图鉴面板打开', await ev('document.getElementById("ovBook").hidden===false && document.querySelectorAll("#bookList .book-row").length===3'));
  ok('已击毁类型在图鉴中解锁（非锁态）', await ev('!!document.querySelector("#bookList .book-row:not(.locked)")'));
  ok('五种涂装格子齐全', await ev('document.querySelectorAll("#skinList .skin").length===5'));
  p = await center('btnBookDone'); await click(p.x, p.y); await sleep(160);
  ok('关闭图鉴回到游戏', await ev('document.getElementById("ovBook").hidden===true'));

  // ---- 静音联动 ----
  const mutedBefore = await ev('window.__IRON.getSave().muted');
  p = await center('btnMute'); await click(p.x, p.y); await sleep(150);
  ok('点静音 → 存档 m 翻转 + BGM 联动', await ev(`window.__IRON.getSave().muted===${!mutedBefore} && window.BGM.state().muted===${!mutedBefore}`));
  p = await center('btnMute'); await click(p.x, p.y); await sleep(150);
  ok('再点取消静音 → 恢复', await ev(`window.__IRON.getSave().muted===${mutedBefore} && window.BGM.state().muted===${mutedBefore}`));

  // ---- 结算链路（钩子强制 over） ----
  await ev('(()=>{const st=window.__IRON.state();st.base.hp=0;window.__IRON.step(2);})()');
  await sleep(200);
  ok('基地归零 → 结算遮罩出现', await ev('document.getElementById("ovOver").hidden===false'));
  ok('结算分数与内核一致', await ev('String(window.__IRON.state().score)===document.getElementById("rScore").textContent'));
  p = await center('btnAgain'); await click(p.x, p.y); await sleep(250);
  ok('再来一局 → 结算消失、重新开局', await ev('document.getElementById("ovOver").hidden===true && window.__IRON.phase()==="play" && window.__IRON.state().score===0'));

  // ---- 零 JS 异常 ----
  const errs = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown' || e.method === 'Log.entryAdded' && e.params.entry.level === 'error');
  ok('全程零 JS 异常/控制台错误', errs.length === 0, JSON.stringify(errs.slice(0, 2)).slice(0, 300));

  // ---- auto 模式：非空场 + 自动开局 + autoshot ----
  await S('Emulation.setDeviceMetricsOverride', { width: 520, height: 900, deviceScaleFactor: 1, mobile: false });
  await S('Page.navigate', { url: PAGE + '?auto=1' }); await sleep(1200);
  ok('auto 进 play 且 autoshot 类已加', await ev('window.__IRON.phase()==="play" && document.documentElement.classList.contains("autoshot")'));
  ok('auto 战场非空（有敌军或击毁）', await ev('window.__IRON.state().enemies.length>0 || window.__IRON.state().kills>0'));
  const px = await ev(`(()=>{const c=document.getElementById('game'),x=c.getContext('2d');const d=x.getImageData(0,0,c.width,c.height).data;let nz=0;for(let i=0;i<d.length;i+=400)if(d[i]+d[i+1]+d[i+2]>40)nz++;return nz;})()`);
  ok('auto 画布已绘制（非全黑）', px > 100, 'nz=' + px);
  ok('autoshot 隐藏遮罩', await ev('getComputedStyle(document.getElementById("ovStart")).display==="none"'));

  // ---- 移动端：真触摸 + 无溢出 + 可控 ----
  await S('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await S('Page.navigate', { url: PAGE }); await sleep(1000);
  const mob = await ev('({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth,startVisible:document.getElementById("btnStart").getBoundingClientRect().width>=40})');
  ok('移动端无横向溢出', mob.sw <= mob.cw + 2, JSON.stringify(mob));
  ok('移动端开始按钮≥40px 可点', mob.startVisible);
  const mp = await center('btnStart'); await click(mp.x, mp.y); await sleep(250);
  ok('移动端真点开局成功', await ev('window.__IRON.phase()==="play" && document.getElementById("ovStart").hidden===true'));
  // 触摸拖拽
  const tb = await ev('(()=>{const r=document.getElementById("game").getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height};})()');
  const tx = tb.x + tb.w / 2, ty = tb.y + tb.h * 0.8;
  await S('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: tx, y: ty, id: 1 }] });
  await S('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: tx + 4, y: ty - 50, id: 1 }] });
  await sleep(120);
  ok('移动端真触摸拖拽触发开火/移动', await ev('window.__IRON.state().bullets.some(b=>b.owner==="p") || Math.abs(window.__IRON.state().moveY)>0 || window.__IRON.state().kills>0'));
  await S('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const mobErr = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown');
  ok('移动端零 JS 异常', mobErr.length === 0, JSON.stringify(mobErr.slice(0, 1)).slice(0, 200));

  // ---- 孤立目录（只拷本目录，无 _lib）：语言兜底必须接管 ----
  const isolated = path.join(os.tmpdir(), 'iron479-isolated-' + Date.now());
  fs.mkdirSync(isolated, { recursive: true });
  ['index.html', 'style.css', 'sim.js', 'game.js'].forEach(f => fs.copyFileSync(path.join(ROOT, 'games', '479-iron-bulwark', f), path.join(isolated, f)));
  const isoPage = 'file:///' + isolated.replace(/\\/g, '/') + '/index.html';
  await S('Emulation.setDeviceMetricsOverride', { width: 520, height: 900, deviceScaleFactor: 1, mobile: false });
  await S('Page.navigate', { url: isoPage }); await sleep(1000);
  ok('孤立目录：共享 GameI18n/BGM 确实缺席', await ev('!window.GameI18n && !window.BGM'));
  ok('孤立目录：兜底语言下拉仍出现', await ev('!!document.querySelector("select.game-lang-select")'));
  ok('孤立目录：默认中文、切 en 生效', await ev(`(()=>{const s=document.querySelector('select.game-lang-select');if(s.value==='en'){s.value='zh';s.dispatchEvent(new Event('change',{bubbles:true}));}const zh=document.title==='铁壁';s.value='en';s.dispatchEvent(new Event('change',{bubbles:true}));return zh && document.title==='Iron Bulwark';})()`));
  ok('孤立目录：切语言不重置局内状态', await ev(`(()=>{window.__IRON.start(7);window.__IRON.step(120);const before=window.__IRON.state().t;const s=document.querySelector('select.game-lang-select');s.value='zh';s.dispatchEvent(new Event('change',{bubbles:true}));return window.__IRON.state().t>=before;})()`));
  const isoErrCount = cdp.events.filter(e => e.method === 'Runtime.exceptionThrown').length;
  ok('孤立目录：钩子可开局且零异常', await ev('window.__IRON.phase()==="play"') && isoErrCount === 0, 'errs=' + isoErrCount);
  try { fs.rmSync(isolated, { recursive: true, force: true }); } catch (e) {}

  console.log('\n结果: ' + PASS + ' PASS / ' + FAIL + ' FAIL');
  proc.kill(); ws.close();
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(2); });
