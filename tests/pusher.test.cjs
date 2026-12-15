// 《星屑推台》(450-stardust-pusher) 真浏览器测试（伪 3D 专项）
//
// 这款是伪 3D 推币机：失败方式是"看着像但推不动/点不准"。
// 断言分四类：
//   · 伪 3D 投影单调性（越靠近前沿越靠下、越大、越宽）——投影搞反照样好看但点不准
//   · 画面上的东西点得到（unproject 反解 + 真鼠标点击落点）
//   · 推币核心循环（noop 恒 0 / 投币即落 / 连击 / 清台 / 币库边界）
//   · 零 JS 异常 + 静音联动
//
// 用法：node tests/pusher.test.cjs
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const PAGE = 'file:///' + path.join(ROOT, 'games', '450-stardust-pusher', 'index.html').replace(/\\/g, '/') + '?auto=1';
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
  constructor(ws) { this.ws=ws; this.id=0; this.pending=new Map(); this.events=[];
    ws.addEventListener('message',ev=>{const m=JSON.parse(ev.data);
      if(m.id&&this.pending.has(m.id)){const{res,rej}=this.pending.get(m.id);this.pending.delete(m.id);m.error?rej(new Error(JSON.stringify(m.error))):res(m.result);}
      else if(m.method)this.events.push(m);}); }
  send(method,params,sessionId){const id=++this.id;return new Promise((res,rej)=>{this.pending.set(id,{res,rej});
    this.ws.send(JSON.stringify({id,method,params:params||{},sessionId}));
    setTimeout(()=>{if(this.pending.has(id)){this.pending.delete(id);rej(new Error('timeout '+method));}},30000);});}
}
let PASS=0,FAIL=0;const results=[];
function ok(name,cond,detail){if(cond){PASS++;results.push('  ✓ '+name);}else{FAIL++;results.push('  ✗ '+name+(detail?'  →  '+detail:''));}}

(async()=>{
  const exe=findChrome(); if(!exe){console.error('找不到 chrome-headless-shell');process.exit(2);}
  const port=9600+Math.floor(Math.random()*90);
  const proc=spawn(exe,['--headless=new','--remote-debugging-port='+port,'--user-data-dir='+path.join(os.tmpdir(),'pusher450-'+port),
    '--allow-file-access-from-files','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--window-size=420,860'],{stdio:'ignore'});
  let wsUrl=null;
  for(let i=0;i<80;i++){try{const v=await(await fetch('http://127.0.0.1:'+port+'/json/version')).json();if(v.webSocketDebuggerUrl){wsUrl=v.webSocketDebuggerUrl;break;}}catch(e){await sleep(150);}}
  if(!wsUrl){console.error('无法连接 CDP');proc.kill();process.exit(2);}
  const ws=new WebSocket(wsUrl);await new Promise((r,j)=>{ws.addEventListener('open',r);ws.addEventListener('error',j);});
  const cdp=new CDP(ws);
  const {targetId}=await cdp.send('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await cdp.send('Target.attachToTarget',{targetId,flatten:true});
  const S=(m,p)=>cdp.send(m,p,sessionId);
  const ev=async e=>{const r=await S('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true});
    if(r.exceptionDetails)throw new Error('eval: '+(r.exceptionDetails.exception&&r.exceptionDetails.exception.description||r.exceptionDetails.text));return r.result.value;};
  const mouse=async(t,x,y)=>S('Input.dispatchMouseEvent',{type:t,x,y,button:'left',clickCount:t==='mouseMoved'?0:1,buttons:t==='mousePressed'?1:0});
  const clickAt=async p=>{await mouse('mouseMoved',p.x,p.y);await mouse('mousePressed',p.x,p.y);await mouse('mouseReleased',p.x,p.y);await sleep(60);};
  const jsErrors=[];
  await S('Page.enable');await S('Runtime.enable');await S('Log.enable');
  await S('Emulation.setDeviceMetricsOverride',{width:420,height:860,deviceScaleFactor:1,mobile:true});
  await S('Page.navigate',{url:PAGE});await sleep(2000);
  const drainErrors=()=>{for(const e of cdp.events){
    if(e.method==='Runtime.exceptionThrown'){const d=e.params.exceptionDetails;jsErrors.push((d.exception&&d.exception.description)||d.text||'exception');}
    if(e.method==='Log.entryAdded'&&e.params.entry.level==='error')jsErrors.push(e.params.entry.text);}
    cdp.events=cdp.events.filter(e=>e.method!=='Runtime.exceptionThrown'&&e.method!=='Log.entryAdded');};

  /* ---- 1. 页面与画布 ---- */
  ok('页面加载出 __SP',await ev('typeof window.__SP==="object"'));
  const cv=JSON.parse(await ev('(()=>{const c=document.getElementById("cv");const r=c.getBoundingClientRect();return JSON.stringify({w:c.width,h:c.height,cw:Math.round(r.width),ch:Math.round(r.height)});})()'));
  ok('canvas 有真实尺寸',cv.cw>300&&cv.ch>500,JSON.stringify(cv));
  ok('auto 模式直接进入 play',(await ev('__SP.stats().mode'))==='play');

  /* ---- 2. 伪 3D 投影单调性 ---- */
  const g=JSON.parse(await ev(`JSON.stringify((()=>{
    const a=__SP.project(0,0.1), b=__SP.project(0,0.9);
    const L=__SP.project(-0.5,0.5), R=__SP.project(0.5,0.5);
    return {a:{sy:a.sy,r:a.r,half:a.half},b:{sy:b.sy,r:b.r,half:b.half},L:L.sx,R:R.sx,cw:innerWidth};
  })())`));
  ok('越靠近前沿越靠下（y 增大 sy 增大）',g.b.sy>g.a.sy,g.a.sy+' → '+g.b.sy);
  ok('越靠近前沿币越大（透视缩放）',g.b.r>g.a.r,g.a.r+' → '+g.b.r);
  ok('越靠近前沿台面越宽（梯形透视）',g.b.half>g.a.half,g.a.half+' → '+g.b.half);
  ok('x 正负分居画面两侧',g.L<g.cw/2&&g.R>g.cw/2,g.L+' / '+g.R);

  /* ---- 3. 画面上的落点真的点得到（unproject 反解） ---- */
  const hit=JSON.parse(await ev(`JSON.stringify((()=>{
    const tests=[[-0.6,0.3],[0,0.5],[0.7,0.8],[0.3,0.15]];
    return tests.map(([x,y])=>{const p=__SP.project(x,y);const u=__SP.unproject(p.sx,p.sy);return {x,y,ux:u.x,uy:u.y};});
  })())`));
  const hitOk=hit.every(h=>Math.abs(h.x-h.ux)<0.02&&Math.abs(h.y-h.uy)<0.02);
  ok('project→unproject 往返一致（渲染与判定同源）',hitOk,JSON.stringify(hit));

  /* ---- 4. noop 恒 0 ---- */
  const noop=JSON.parse(await ev('JSON.stringify(__SP.noop())'));
  ok('不投币推进 5 秒：收集 0',noop.collected===0,JSON.stringify(noop));
  ok('不投币推进 5 秒：得分 0',noop.score===0);
  ok('不投币推板不动作（pf 保持后位）',Math.abs(noop.pf-0.05)<0.02,String(noop.pf));

  /* ---- 5. 单次投币即时反馈 ---- */
  const one=JSON.parse(await ev(`JSON.stringify((()=>{__SP.start(0);
    __SP.drop(0); __SP.advance(0.7); __SP.advance(2);
    return __SP.stats();})())`));
  ok('投 1 枚即触发掉落（即时反馈）',one.collected>=1,JSON.stringify(one));
  ok('掉落后得分 > 0',one.score>0,String(one.score));
  ok('投币数正确消耗',one.shots===1,String(one.shots));

  /* ---- 6. 连击 / 清台 / 星级 ---- */
  const full=JSON.parse(await ev(`JSON.stringify((()=>{__SP.start(0);
    for(let k=0;k<14;k++){__SP.drop((k%5-2)*0.28); __SP.advance(0.65);} __SP.advance(6);
    return __SP.stats();})())`));
  ok('连续投币能清台（collected≥target 6）',full.collected>=6,JSON.stringify(full));
  ok('清台后 levelCleared=true',full.cleared===true);
  ok('产生连击（maxCombo≥2）',full.maxCombo>=2,String(full.maxCombo));

  /* ---- 7. 币库边界：投满 shots 后不能再投 ---- */
  const bound=JSON.parse(await ev(`JSON.stringify((()=>{__SP.start(0);
    let accepted=0; for(let k=0;k<30;k++){if(__SP.drop(0))accepted++;} return {accepted,shots:__SP.stats().shots};})())`));
  ok('投币上限=14（多余投币被拒）',bound.accepted===14&&bound.shots===14,JSON.stringify(bound));

  /* ---- 8. 真鼠标点击落点能投币 ---- */
  await ev('__SP.start(0)');
  const beforeClick=await ev('__SP.stats().shots');
  const clickPt=await ev('(()=>{const p=__SP.project(0.2,0.5);return {x:p.sx,y:p.sy};})()');
  await clickAt(clickPt);
  const afterClick=await ev('__SP.stats().shots');
  ok('真鼠标点击台面投币成功',afterClick===beforeClick+1,beforeClick+' → '+afterClick);

  /* ---- 8b. 回归：DOM 点击「开始今晚」后开始遮罩必须消失（2026-12-01 事故） ---- */
  await S('Page.navigate',{url:PAGE.replace('?auto=1','')});await sleep(2000);
  const startState=JSON.parse(await ev(`JSON.stringify((()=>{
    document.getElementById('btnStart').click();
    const ov=document.getElementById('ovStart');
    return {hidden:ov.style.display==='none',
            hudOn:document.getElementById('hud').classList.contains('on'),
            mode:__SP.stats().mode};})())`));
  ok('DOM 点击「开始今晚」后遮罩消失',startState.hidden===true,JSON.stringify(startState));
  ok('点击后 HUD 出现且进入 play 模式',startState.hudOn===true&&startState.mode==='play',JSON.stringify(startState));
  const pt2=await ev('(()=>{const p=__SP.project(0,0.55);return {x:p.sx,y:p.sy};})()');
  const s0=await ev('__SP.stats().shots');
  await clickAt(pt2);
  ok('开局后真点击台面能投币（遮罩不再挡指针）',(await ev('__SP.stats().shots'))===s0+1);

  /* ---- 9. 静音与 BGM 联动 ---- */
  const mute=JSON.parse(await ev(`JSON.stringify((()=>{__SP.start(0);
    const b=document.getElementById('btnMute');b.click();const m1=__SP.stats().muted;
    b.click();const m2=__SP.stats().muted;return {m1,m2};})())`));
  ok('静音按钮切换生效',mute.m1===true&&mute.m2===false,JSON.stringify(mute));
  ok('BGM 引擎已加载',await ev('typeof window.BGM==="object"'));

  /* ---- 10. 零 JS 异常 ---- */
  await sleep(400);drainErrors();
  ok('无控制台 JS 异常',jsErrors.length===0,jsErrors.slice(0,2).join(' | '));
  ok('__SP.errCount() 为 0',(await ev('__SP.errCount()'))===0,String(await ev('__SP.errCount()')));

  console.log('\n===== 450 星屑推台 · pusher.test =====');
  console.log(results.join('\n'));
  console.log(`\n通过 ${PASS} / 失败 ${FAIL}`);
  ws.close();proc.kill();
  process.exit(FAIL?1:0);
})().catch(e=>{console.error('ERR',e.stack||e);process.exit(1);});
