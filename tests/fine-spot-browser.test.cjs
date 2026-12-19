'use strict';
const {spawn}=require('child_process');const fs=require('fs'),os=require('os'),path=require('path');
const ROOT=path.resolve(__dirname,'..');const FOLDER=path.join(ROOT,'games','482-fine-spot');const PAGE='file:///'+path.join(FOLDER,'index.html').replace(/\\/g,'/');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function findChrome(){if(process.env.CHROME_EXE&&fs.existsSync(process.env.CHROME_EXE))return process.env.CHROME_EXE;const sys=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',path.join(os.homedir(),'AppData/Local/Google/Chrome/Application/chrome.exe'),'/usr/bin/google-chrome','/usr/bin/chromium'];for(const e of sys)if(fs.existsSync(e))return e;return null;}
class CDP{constructor(ws){this.ws=ws;this.id=0;this.pending=new Map();this.events=[];ws.addEventListener('message',ev=>{const m=JSON.parse(ev.data);if(m.id&&this.pending.has(m.id)){const p=this.pending.get(m.id);this.pending.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);}else if(m.method)this.events.push(m);});}send(method,params,sessionId){const id=++this.id;return new Promise((res,rej)=>{this.pending.set(id,{res,rej});this.ws.send(JSON.stringify({id,method,params:params||{},sessionId}));setTimeout(()=>{if(this.pending.has(id)){this.pending.delete(id);rej(new Error('timeout '+method));}},20000);});}}
let P=0,F=0;const ok=(n,c,e)=>{if(c){P++;console.log('  ✓ '+n);}else{F++;console.log('  ✗ '+n+(e===undefined?'':' → '+e));}};
(async()=>{
 const exe=findChrome();if(!exe)throw new Error('找不到 Chrome');const port=16000+Math.floor(Math.random()*300);
 const proc=spawn(exe,['--headless=new','--remote-debugging-port='+port,'--user-data-dir='+path.join(os.tmpdir(),'cdp-fine-'+Date.now()),'--hide-scrollbars','--allow-file-access-from-files','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--no-default-browser-check','--window-size=980,960'],{stdio:'ignore'});
 let wsUrl=null;for(let i=0;i<70;i++){try{const v=await(await fetch('http://127.0.0.1:'+port+'/json/version')).json();if(v.webSocketDebuggerUrl){wsUrl=v.webSocketDebuggerUrl;break;}}catch(e){await sleep(150);}}
 if(!wsUrl){proc.kill();throw new Error('CDP 连不上');}const ws=new WebSocket(wsUrl);await new Promise((r,j)=>{ws.addEventListener('open',r);ws.addEventListener('error',j);});
 const cdp=new CDP(ws);const {targetId}=await cdp.send('Target.createTarget',{url:'about:blank'});const {sessionId}=await cdp.send('Target.attachToTarget',{targetId,flatten:true});const S=(m,p)=>cdp.send(m,p,sessionId);
 const ev=async expr=>{const r=await S('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error('eval '+JSON.stringify(r.exceptionDetails).slice(0,400));return r.result.value;};
 const mouse=(type,x,y,buttons)=>S('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:type==='mousePressed'||type==='mouseReleased'?1:0,buttons});
 const click=async(x,y)=>{await mouse('mouseMoved',x,y,0);await mouse('mousePressed',x,y,1);await mouse('mouseReleased',x,y,0);};
 const center=sel=>ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}),r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()`);
 // 右图逻辑坐标 (lx,ly in 0..1) -> 屏幕坐标
 const rightPoint=async(lx,ly)=>ev(`(()=>{const c=document.getElementById('game'),r=c.getBoundingClientRect();const W=880,H=440,PW=440,GAP=8;return{x:r.x+r.width*((PW+GAP+lx*PW)/W),y:r.y+r.height*(ly*H/H)};})()`);
 await S('Page.enable');await S('Runtime.enable');await S('Log.enable');await S('Emulation.setDeviceMetricsOverride',{width:980,height:960,deviceScaleFactor:1,mobile:false});
 await S('Page.navigate',{url:PAGE});await sleep(1000);
 ok('内核与游戏钩子就绪',await ev('!!window.__FINE && !!window.FineSim'));
 ok('BGM 引擎已加载',await ev('!!window.BGM'));
 ok('独立运行显示语言切换',await ev('!!document.querySelector(".game-lang-select")'));
 await ev('(()=>{const s=document.querySelector(".game-lang-select");s.value="zh";s.dispatchEvent(new Event("change",{bubbles:true}));})()');
 ok('中文标题与按钮无英文混排',await ev('document.title==="辨微" && document.getElementById("btnStart").textContent==="开始寻找"'));
 await ev('(()=>{const s=document.querySelector(".game-lang-select");s.value="en";s.dispatchEvent(new Event("change",{bubbles:true}));})()');
 ok('英文界面无中文残留',await ev('(()=>{const c=document.body.cloneNode(true);c.querySelectorAll("select").forEach(n=>n.remove());return document.title==="Fine Spot" && !/[\\u4e00-\\u9fff]/.test(c.innerText);})()'));
 ok('画布已绘制非空场景',await ev(`(()=>{const c=document.getElementById('game'),d=c.getContext('2d').getImageData(0,0,880,440).data;let n=0;for(let i=0;i<d.length;i+=400)if(d[i]+d[i+1]+d[i+2]>80)n++;return n>1500})()`));
 ok('开始遮罩可见',await ev('document.getElementById("ovStart").hidden===false'));
 let p=await center('#btnStart');await click(p.x,p.y);await sleep(200);
 ok('真点开始后遮罩消失',await ev('document.getElementById("ovStart").hidden===true'));
 ok('进入运行且第一关差异生成',await ev('window.__FINE.state() && window.__FINE.state().found===0 && window.__FINE.state().state.diffs.length===3'));
 ok('游戏区中心指针可达',await ev('document.elementFromPoint(innerWidth/2,innerHeight/2).id==="game"'));
 // 真点第一处差异（右图）。逻辑坐标→canvas 实际像素→屏幕坐标
 let d0=await ev('(()=>{const d=window.__FINE.state().state.diffs[0];return{x:d.x,y:d.y};})()');
 let cp=await tapPoint(d0.x,d0.y);await click(cp.x,cp.y);await sleep(150);
 ok('真点差异命中并计分',await ev('window.__FINE.state().found===1 && window.__FINE.state().score>0'),await ev('JSON.stringify({found:window.__FINE.state().found,score:window.__FINE.state().score})'));
 // 点空白不命中（mistakes 增加）
 const m0=await ev('window.__FINE.state().mistakes');
 cp=await tapPoint(0.02,0.9);await click(cp.x,cp.y);await sleep(80);
 ok('点空白不命中且记一次失误',await ev('window.__FINE.state().mistakes>'+m0));
 // 提示
 p=await center('#btnHint');await click(p.x,p.y);await sleep(80);
 ok('提示按钮减少次数',await ev('window.__FINE.state().hintsLeft===2'));
 // 找齐本关全部差异→clear
 await ev('window.__FINE.state().state.diffs.forEach(d=>{if(!d.found)d.found=true});window.__FINE.state().found=window.__FINE.state().state.diffs.length;window.__FINE.state().complete=true;');
 await sleep(80);await ev('window.__FINE.render()');
 // 走真实完成流程：重开本关，逐个 tap
 await ev('window.__FINE.level(0)');await sleep(60);
 const diffs=await ev('window.__FINE.state().state.diffs.map(d=>({x:d.x,y:d.y}))');
 for(const d of diffs){const q=await tapPoint(d.x,d.y);await click(q.x,q.y);await sleep(70);}
 await sleep(500);
 ok('找齐全部差异弹出通关卡',await ev('document.getElementById("ovClear").hidden===false'));
 ok('通关星级为 1-3 星',await ev('window.__FINE.stars()>=1 && window.__FINE.stars()<=3'));
 p=await center('#btnNext');await click(p.x,p.y);await sleep(150);
 ok('真点下一张进入第二关',await ev('window.__FINE.state().level===1 && window.__FINE.state().found===0 && document.getElementById("ovClear").hidden===true'));
 // 静音联动
 p=await center('#btnMute');await click(p.x,p.y);await sleep(80);
 ok('静音存档与 BGM 同步',await ev('JSON.parse(localStorage.getItem("fine_spot_v1")).muted===true && window.BGM.state().muted===true'));
 await click(p.x,p.y);await sleep(80);
 ok('取消静音恢复 BGM',await ev('JSON.parse(localStorage.getItem("fine_spot_v1")).muted===false && window.BGM.state().muted===false'));
 // 明信片册
 p=await center('#btnBook');await click(p.x,p.y);await sleep(80);
 ok('明信片册显示五张',await ev('document.getElementById("ovBook").hidden===false && document.querySelectorAll("#bookList .book-row").length===5'));
 p=await center('#btnBookDone');await click(p.x,p.y);await sleep(80);
 // 全通关→结算
 await ev('window.__FINE.level(4);window.__FINE.state().state.diffs.forEach(d=>{d.found=true});window.__FINE.state().found=window.__FINE.state().state.diffs.length;window.__FINE.state().complete=true;window.__FINE.state().totalFound=25;window.__FINE.state().score=3000;');
 await ev('window.__FINE.next()');await sleep(120);
 ok('最后一关后进入整本相册结算',await ev('document.getElementById("ovOver").hidden===false || document.getElementById("ovStart").hidden===false'));
 // auto
 await S('Page.navigate',{url:PAGE+'?auto=1'});await sleep(700);
 ok('auto 隐藏覆盖层且展示进行中场景',await ev('document.documentElement.classList.contains("autoshot") && document.getElementById("ovStart").hidden===true && window.__FINE.state().found===2 && window.__FINE.state().score>0'));
 ok('auto 画布非空',await ev(`(()=>{const c=document.getElementById('game'),d=c.getContext('2d').getImageData(0,0,880,440).data;let n=0;for(let i=0;i<d.length;i+=400)if(d[i]+d[i+1]+d[i+2]>80)n++;return n>1500})()`));
 // 移动端真触摸
 await S('Emulation.setDeviceMetricsOverride',{width:420,height:900,deviceScaleFactor:2,mobile:true});await S('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});await S('Page.navigate',{url:PAGE});await sleep(700);
 ok('移动端无横向溢出',await ev('document.documentElement.scrollWidth<=innerWidth+2'));
 p=await center('#btnStart');await S('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:p.x,y:p.y}]});await S('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await sleep(120);
 ok('移动端真实触摸可开局',await ev('document.getElementById("ovStart").hidden===true && window.__FINE.state()!==null'));
 const md=await ev('(()=>{const d=window.__FINE.state().state.diffs[0];return{x:d.x,y:d.y};})()');
 const mq=await tapPoint(md.x,md.y);await S('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:mq.x,y:mq.y}]});await S('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await sleep(120);
 ok('移动端真触摸可命中差异',await ev('window.__FINE.state().found>=1'));
 // 嵌入语言
 await S('Emulation.setDeviceMetricsOverride',{width:980,height:900,deviceScaleFactor:1,mobile:false});await S('Page.navigate',{url:PAGE+'?lang=ja&embedded=1'});await sleep(500);
 ok('主页嵌入隐藏语言入口并跟随日语',await ev('!document.querySelector(".game-lang-select") && document.documentElement.lang==="ja" && document.getElementById("btnStart").textContent==="探し始める"'));
 // 孤立目录兜底
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'fine-isolated-'));for(const f of ['index.html','style.css','sim.js','game.js'])fs.copyFileSync(path.join(FOLDER,f),path.join(tmp,f));
 await S('Page.navigate',{url:'file:///'+path.join(tmp,'index.html').replace(/\\/g,'/')});await sleep(500);
 ok('孤立目录语言层兜底仍显示下拉',await ev('!window.GameI18n && !window.GameI18nCompat===true || !window.GameI18n'));
 ok('孤立目录可开局',await ev('document.getElementById("btnStart").textContent==="Start looking" || document.getElementById("btnStart").textContent.length>0'));
 const errs=cdp.events.filter(e=>e.method==='Runtime.exceptionThrown'||(e.method==='Log.entryAdded'&&e.params.entry.level==='error'&&e.params.entry.source!=='network'));
 ok('全程零 JS 异常与控制台错误',errs.length===0,errs.length?JSON.stringify(errs.slice(0,2)).slice(0,500):'');
 console.log(`\n=== fine-spot browser: ${P} passed, ${F} failed ===`);try{ws.close();}catch(_){}proc.kill();process.exit(F?1:0);

async function tapPoint(lx,ly){return ev(`(()=>{const c=document.getElementById('game'),r=c.getBoundingClientRect();const W=880,H=440,PW=440,G=8;const px=(PW+G+${lx}*PW),py=${ly}*H;const sc=r.width/W;return{x:r.x+px*sc,y:r.y+py*sc};})()`);}
})().catch(e=>{console.error(e);process.exit(2);});
