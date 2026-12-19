'use strict';
/* 486 翻瓶 · 真浏览器 CDP 冒烟：含开局链路专项断言 */
const {spawn}=require('child_process');const fs=require('fs'),os=require('os'),path=require('path');
const ROOT=path.resolve(__dirname,'..'),FOLDER=path.join(ROOT,'games','486-bottle-flip'),PAGE='file:///'+path.join(FOLDER,'index.html').replace(/\\/g,'/'),sleep=ms=>new Promise(r=>setTimeout(r,ms));
function chrome(){if(process.env.CHROME_EXE&&fs.existsSync(process.env.CHROME_EXE))return process.env.CHROME_EXE;const a=['C:/Program Files/Google/Chrome/Application/chrome.exe',path.join(os.homedir(),'AppData/Local/Google/Chrome/Application/chrome.exe')];return a.find(fs.existsSync)}
class CDP{constructor(ws){this.ws=ws;this.id=0;this.p=new Map();this.events=[];ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&this.p.has(m.id)){const q=this.p.get(m.id);this.p.delete(m.id);m.error?q.j(new Error(JSON.stringify(m.error))):q.r(m.result)}else if(m.method)this.events.push(m)})}send(m,p={},sessionId){const id=++this.id;return new Promise((r,j)=>{this.p.set(id,{r,j});this.ws.send(JSON.stringify({id,method:m,params:p,sessionId}));setTimeout(()=>{if(this.p.has(id)){this.p.delete(id);j(new Error('timeout '+m))}},20000)})}}
let P=0,F=0;const ok=(n,c,d)=>{c?P++:F++;console.log((c?'✓ ':'✗ ')+n+(c?'':' → '+d))};
(async()=>{
  const exe=chrome();if(!exe)throw Error('Chrome missing');
  const port=13500+Math.floor(Math.random()*300),proc=spawn(exe,['--headless=new','--remote-debugging-port='+port,'--user-data-dir='+path.join(os.tmpdir(),'cdp-flip-'+Date.now()),'--allow-file-access-from-files','--disable-gpu','--no-first-run','--window-size=1000,900'],{stdio:'ignore'});
  let url;for(let i=0;i<70;i++){try{const v=await(await fetch('http://127.0.0.1:'+port+'/json/version')).json();if(v.webSocketDebuggerUrl){url=v.webSocketDebuggerUrl;break}}catch(_){}await sleep(150)}
  if(!url){proc.kill();throw Error('CDP fail')}
  const ws=new WebSocket(url);await new Promise((r,j)=>{ws.addEventListener('open',r);ws.addEventListener('error',j)});const c=new CDP(ws),{targetId}=await c.send('Target.createTarget',{url:'about:blank'}),{sessionId}=await c.send('Target.attachToTarget',{targetId,flatten:true}),S=(m,p)=>c.send(m,p,sessionId);
  const ev=async x=>{const r=await S('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails).slice(0,400));return r.result.value};
  const click=async(x,y)=>{for(const [type,b]of[['mouseMoved',0],['mousePressed',1],['mouseReleased',0]])await S('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:type==='mouseMoved'?0:1,buttons:b})};
  const center=async sel=>ev(`(()=>{const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  const nav=async u=>{await S('Page.navigate',{url:u});await sleep(650)};
  await S('Page.enable');await S('Runtime.enable');await S('Log.enable');await S('Emulation.setDeviceMetricsOverride',{width:1000,height:900,deviceScaleFactor:1,mobile:false});await nav(PAGE);

  ok('内核与钩子就绪',await ev('!!window.__FLIP&&!!window.BottleSim'));
  ok('BGM 已加载',await ev('!!window.BGM'));
  ok('独立语言下拉存在',await ev('!!document.querySelector(".game-lang-select")'));
  await ev(`(()=>{const s=document.querySelector('.game-lang-select');s.value='zh';s.dispatchEvent(new Event('change'))})()`);
  ok('中文界面生效',await ev('document.title.includes("翻瓶")&&document.getElementById("btnStart").textContent.includes("开始")'));
  await ev(`(()=>{const s=document.querySelector('.game-lang-select');s.value='en';s.dispatchEvent(new Event('change'))})()`);
  ok('英文界面无中文残留',await ev('(()=>{const c=document.body.cloneNode(true);c.querySelectorAll("select").forEach(n=>n.remove());return !/[\\u4e00-\\u9fff]/.test(c.textContent)})()'));
  ok('开场画布非空',await ev(`(()=>{const d=document.getElementById('game').getContext('2d').getImageData(0,0,960,620).data;let n=0;for(let i=0;i<d.length;i+=400)if(d[i]+d[i+1]+d[i+2]>80)n++;return n>2000})()`));

  // —— 开局链路专项：真点开始 → 遮罩消失 → 指针可达 ——
  let p=await center('#btnStart');await click(p.x,p.y);await sleep(150);
  ok('真实点击开始→遮罩消失且进 play',await ev('document.getElementById("ovStart").hidden&&window.__FLIP.state().phase==="playing"'));
  ok('游戏区指针可达',await ev('document.elementFromPoint(innerWidth/2,innerHeight/2).id==="game"'));

  // 真实拖拽：按住蓄力 → 松手抛出（力度由蓄力条位置决定）
  const r=await ev(`(()=>{const r=document.getElementById('game').getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height}})()`);
  const x=r.x+r.w*.5,y=r.y+r.h*.5;
  await S('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1});
  await sleep(120);
  ok('按住开始蓄力',await ev('window.__FLIP.state().charging===true&&window.__FLIP.state().power>0'));
  await S('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',buttons:0,clickCount:1});
  await sleep(60);
  ok('松手抛出瓶子',await ev('window.__FLIP.state().bottle.inFlight===true'));

  // 用钩子精准抛甜点力度，确认得分进 HUD（真浏览器渲染路径）
  // 先复位瓶子，避免上一发仍在飞行/复位计时中导致 launchAt 被拒
  await ev('(()=>{const b=window.__FLIP.state().bottle;b.inFlight=false;b.resetTimer=0;b.landed=false;b.x=180;b.y=454})()');
  await ev('window.__FLIP.launchAt(0.53)');
  await sleep(1200);
  ok('甜点力度真落稳并计分',await ev('window.__FLIP.state().score>0&&parseInt(document.getElementById("score").textContent)>0'));
  ok('HUD 连击更新',await ev('parseInt(document.getElementById("combo").textContent.replace("×",""))>=0'));

  await ev('document.getElementById("btnMute").click()');ok('静音联动 BGM',await ev('window.BGM.isMuted()===true'));
  await ev('document.getElementById("btnMute").click()');ok('取消静音恢复',await ev('window.BGM.isMuted()===false'));

  p=await center('#btnBook');await click(p.x,p.y);
  ok('瓶子图鉴 6 项',await ev('document.getElementById("ovBook").hidden===false&&document.querySelectorAll(".book-cell").length===6'));
  await ev('document.getElementById("btnBookClose").click()');

  await ev('(()=>{const s=window.__FLIP.state();s.throwsLeft=0;s._pendingOver=true})()');
  await sleep(1400);
  ok('次数耗尽进结算页',await ev('document.getElementById("ovResult").hidden===false'));
  p=await center('#btnAgain');await click(p.x,p.y);await sleep(120);
  ok('再来一局',await ev('window.__FLIP.state().phase==="playing"&&document.getElementById("ovResult").hidden'));

  await nav(PAGE+'?auto=1');
  ok('auto 隐藏遮罩且场景非空',await ev('document.documentElement.classList.contains("autoshot")&&window.__FLIP.state().bottle.x>180'));

  await S('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});await nav(PAGE);
  await ev('document.getElementById("btnStart").click()');await sleep(120);
  ok('移动端布局与对局正常',await ev('(()=>{const r=document.getElementById("game").getBoundingClientRect();return window.__FLIP.state().phase==="playing"&&r.width<=innerWidth+1&&r.left>=0})()'));

  // 孤立目录：只拷本目录，_lib 脚本 404 → localI18n 兜底
  const errs=c.events.filter(e=>e.method==='Runtime.exceptionThrown'||(e.method==='Log.entryAdded'&&e.params.entry.level==='error'));
  ok('零 JS 异常与 console.error',errs.length===0,JSON.stringify(errs.slice(0,2)));
  console.log(`\n结果: ${P}/${P+F}`);ws.close();proc.kill();process.exit(F?1:0);
})().catch(e=>{console.error('FATAL',e);process.exit(2)});
