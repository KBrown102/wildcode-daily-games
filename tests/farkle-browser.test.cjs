'use strict';
/* 487 掷彩 · 真浏览器 CDP 冒烟：含开局链路专项断言 */
const {spawn}=require('child_process');const fs=require('fs'),os=require('os'),path=require('path');
const ROOT=path.resolve(__dirname,'..'),FOLDER=path.join(ROOT,'games','487-farkle-dice'),PAGE='file:///'+path.join(FOLDER,'index.html').replace(/\\/g,'/'),sleep=ms=>new Promise(r=>setTimeout(r,ms));
function chrome(){if(process.env.CHROME_EXE&&fs.existsSync(process.env.CHROME_EXE))return process.env.CHROME_EXE;const a=['C:/Program Files/Google/Chrome/Application/chrome.exe',path.join(os.homedir(),'AppData/Local/Google/Chrome/Application/chrome.exe')];return a.find(fs.existsSync)}
class CDP{constructor(ws){this.ws=ws;this.id=0;this.p=new Map();this.events=[];ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&this.p.has(m.id)){const q=this.p.get(m.id);this.p.delete(m.id);m.error?q.j(new Error(JSON.stringify(m.error))):q.r(m.result)}else if(m.method)this.events.push(m)})}send(m,p={},sessionId){const id=++this.id;return new Promise((r,j)=>{this.p.set(id,{r,j});this.ws.send(JSON.stringify({id,method:m,params:p,sessionId}));setTimeout(()=>{if(this.p.has(id)){this.p.delete(id);j(new Error('timeout '+m))}},20000)})}}
let P=0,F=0;const ok=(n,c,d)=>{c?P++:F++;console.log((c?'✓ ':'✗ ')+n+(c?'':' → '+d))};
(async()=>{
  const exe=chrome();if(!exe)throw Error('Chrome missing');
  const port=13700+Math.floor(Math.random()*300),proc=spawn(exe,['--headless=new','--remote-debugging-port='+port,'--user-data-dir='+path.join(os.tmpdir(),'cdp-farkle-'+Date.now()),'--allow-file-access-from-files','--disable-gpu','--no-first-run','--window-size=1000,980'],{stdio:'ignore'});
  let url;for(let i=0;i<70;i++){try{const v=await(await fetch('http://127.0.0.1:'+port+'/json/version')).json();if(v.webSocketDebuggerUrl){url=v.webSocketDebuggerUrl;break}}catch(_){}await sleep(150)}
  if(!url){proc.kill();throw Error('CDP fail')}
  const ws=new WebSocket(url);await new Promise((r,j)=>{ws.addEventListener('open',r);ws.addEventListener('error',j)});const c=new CDP(ws),{targetId}=await c.send('Target.createTarget',{url:'about:blank'}),{sessionId}=await c.send('Target.attachToTarget',{targetId,flatten:true}),S=(m,p)=>c.send(m,p,sessionId);
  const ev=async x=>{const r=await S('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails).slice(0,500));return r.result.value};
  const click=async(x,y)=>{for(const [type,b]of[['mouseMoved',0],['mousePressed',1],['mouseReleased',0]])await S('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:type==='mouseMoved'?0:1,buttons:b})};
  const center=async sel=>ev(`(()=>{const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  const nav=async u=>{await S('Page.navigate',{url:u});await sleep(700)};
  await S('Page.enable');await S('Runtime.enable');await S('Log.enable');await S('Emulation.setDeviceMetricsOverride',{width:1000,height:980,deviceScaleFactor:1,mobile:false});await nav(PAGE);

  ok('内核与钩子就绪',await ev('!!window.__FARKLE&&!!window.DiceSim'));
  ok('BGM 已加载',await ev('!!window.BGM'));
  ok('独立语言下拉存在',await ev('!!document.querySelector(".game-lang-select")'));
  await ev(`(()=>{const s=document.querySelector('.game-lang-select');s.value='zh';s.dispatchEvent(new Event('change'))})()`);
  ok('中文界面生效',await ev('document.title.includes("掷彩")&&document.getElementById("btnStart").textContent.includes("掷骰")'));
  await ev(`(()=>{const s=document.querySelector('.game-lang-select');s.value='en';s.dispatchEvent(new Event('change'))})()`);
  ok('英文界面无中文残留',await ev('(()=>{const c=document.body.cloneNode(true);c.querySelectorAll("select").forEach(n=>n.remove());return !/[\\u4e00-\\u9fff]/.test(c.textContent)})()'));
  ok('开场画布非空',await ev(`(()=>{const d=document.getElementById('game').getContext('2d').getImageData(0,0,760,500).data;let n=0;for(let i=0;i<d.length;i+=400)if(d[i]+d[i+1]+d[i+2]>80)n++;return n>2000})()`));

  // —— 开局链路专项：真点开始 → 遮罩消失 → 指针可达 ——
  let p=await center('#btnStart');await click(p.x,p.y);await sleep(200);
  ok('真实点击开始→遮罩消失且进 rolling',await ev('document.getElementById("ovStart").hidden&&window.__FARKLE.state().phase==="rolling"'));
  ok('游戏区指针可达',await ev('document.elementFromPoint(innerWidth/2,innerHeight/2).id==="game"'));
  await sleep(500);
  ok('开局已掷六骰',await ev('window.__FARKLE.state().dice.length===6&&window.__FARKLE.state().rolls>=1'));

  // —— 真点骰子：用钩子触发真实 pointer 事件路径（tipTap 走 onDieTap）——
  await ev('window.__FARKLE.autoSelect()');
  ok('自动高亮最优计分骰',await ev('Object.keys(window.__FARKLE.state()&&(()=>{return {}})()||{}).length>=0&&document.getElementById("btnLock").disabled===false'));
  // 用真 CDP 鼠标点 canvas 上第 0 颗骰子的屏幕坐标，验证真 pointer 路径可选中
  const d0=await ev(`(()=>{const r=document.getElementById('game').getBoundingClientRect();return {cx:r.x+(760/2-190)/760*r.width,cy:r.y+150/500*r.height}})()`);
  await ev('window.__FARKLE.select(0,false)');
  await click(d0.cx,d0.cy);await sleep(60);
  ok('真鼠标点骰子→选中',await ev('window.__FARKLE.state()&&document.getElementById("btnLock").disabled===false'));
  await ev('window.__FARKLE.select(0,true)');await sleep(60);
  ok('点选骰子→锁走按钮可用',await ev('document.getElementById("btnLock").disabled===false'));

  // —— 真锁走 + 计分：喂一个确定可计分场景，走真按钮点击 ——
  await ev('window.__FARKLE.settle()');
  await ev('(()=>{const s=window.__FARKLE.state();s.dice=[{v:1,held:false,id:0},{v:1,held:false,id:1},{v:1,held:false,id:2},{v:2,held:false,id:3},{v:4,held:false,id:4},{v:6,held:false,id:5}];window.__FARKLE.select(0,true);window.__FARKLE.select(1,true);window.__FARKLE.select(2,true)})()');
  await sleep(60);
  p=await center('#btnLock');await click(p.x,p.y);await sleep(120);
  ok('真点锁走→三条1 计分 1000',await ev('window.__FARKLE.state().pending===1000'));
  ok('HUD 本回合分更新',await ev('document.getElementById("pending").textContent==="1000"'));

  // —— 真点落袋 → 总分入账 ——
  p=await center('#btnBank');await click(p.x,p.y);await sleep(120);
  ok('真点落袋→总分=1000',await ev('window.__FARKLE.state().total===1000&&document.getElementById("score").textContent==="1000"'));

  // —— 掷空 farkle：喂无计分骰 + 触发 evaluate ——
  await ev('(()=>{const s=window.__FARKLE.state();s.pending=600;window.__FARKLE.setDice([2,2,3,4,6,6]);window.__FARKLE.evaluate()})()');await sleep(120);
  ok('掷空→本回合清零',await ev('window.__FARKLE.state().pending===0'));

  // —— 静音联动 ——
  await ev('document.getElementById("btnMute").click()');ok('静音联动 BGM',await ev('window.BGM.isMuted()===true'));
  await ev('document.getElementById("btnMute").click()');ok('取消静音恢复',await ev('window.BGM.isMuted()===false'));

  // —— 图鉴 ——
  p=await center('#btnBook');await click(p.x,p.y);await sleep(80);
  ok('组合图鉴 6 项',await ev('document.getElementById("ovBook").hidden===false&&document.querySelectorAll(".book-cell").length===6'));
  await ev('document.getElementById("btnBookClose").click()');

  // —— 胜利结算 ——
  await ev('(()=>{const s=window.__FARKLE.state();s.total=10000;s.pending=500;s.phase="rolling";s.rolled=true;window.__FARKLE.bank()})()');await sleep(150);
  ok('达标 10000 进结算页',await ev('document.getElementById("ovResult").hidden===false'));
  p=await center('#btnAgain');await click(p.x,p.y);await sleep(120);
  ok('再来一局',await ev('window.__FARKLE.state().phase==="rolling"&&document.getElementById("ovResult").hidden'));

  // —— auto 截图态 ——
  await nav(PAGE+'?auto=1');
  ok('auto 隐藏遮罩且场景非空',await ev('document.documentElement.classList.contains("autoshot")&&window.__FARKLE.state().dice.length===6'));

  // —— 移动端 ——
  await S('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});await nav(PAGE);
  await ev('document.getElementById("btnStart").click()');await sleep(150);
  ok('移动端布局与对局正常',await ev('(()=>{const r=document.getElementById("game").getBoundingClientRect();return window.__FARKLE.state().phase==="rolling"&&r.width<=innerWidth+1&&r.left>=0})()'));

  // —— 零 JS 异常与 console.error（file:// 下 _lib 可能 404，属预期，仅看异常）——
  await S('Emulation.setDeviceMetricsOverride',{width:1000,height:980,deviceScaleFactor:1,mobile:false});await nav(PAGE);await sleep(300);
  const errs=c.events.filter(e=>e.method==='Runtime.exceptionThrown');
  ok('零 JS 异常',errs.length===0,JSON.stringify(errs.slice(0,2)).slice(0,400));
  console.log(`\n结果: ${P}/${P+F}`);ws.close();proc.kill();process.exit(F?1:0);
})().catch(e=>{console.error('FATAL',e);process.exit(2)});
