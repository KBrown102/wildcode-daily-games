'use strict';
const {spawn}=require('child_process');const fs=require('fs'),os=require('os'),path=require('path');
const ROOT=path.resolve(__dirname,'..');const FOLDER=path.join(ROOT,'games','481-shift-pour');const PAGE='file:///'+path.join(FOLDER,'index.html').replace(/\\/g,'/');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function findChrome(){if(process.env.CHROME_EXE&&fs.existsSync(process.env.CHROME_EXE))return process.env.CHROME_EXE;const sys=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',path.join(os.homedir(),'AppData/Local/Google/Chrome/Application/chrome.exe'),'/usr/bin/google-chrome','/usr/bin/chromium'];for(const e of sys)if(fs.existsSync(e))return e;return null;}
class CDP{constructor(ws){this.ws=ws;this.id=0;this.pending=new Map();this.events=[];ws.addEventListener('message',ev=>{const m=JSON.parse(ev.data);if(m.id&&this.pending.has(m.id)){const p=this.pending.get(m.id);this.pending.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);}else if(m.method)this.events.push(m);});}send(method,params,sessionId){const id=++this.id;return new Promise((res,rej)=>{this.pending.set(id,{res,rej});this.ws.send(JSON.stringify({id,method,params:params||{},sessionId}));setTimeout(()=>{if(this.pending.has(id)){this.pending.delete(id);rej(new Error('timeout '+method));}},20000);});}}
let P=0,F=0;const ok=(n,c,e)=>{if(c){P++;console.log('  ✓ '+n);}else{F++;console.log('  ✗ '+n+(e===undefined?'':' → '+e));}};
(async()=>{
 const exe=findChrome();if(!exe)throw new Error('找不到 Chrome');const port=11000+Math.floor(Math.random()*300);
 const proc=spawn(exe,['--headless=new','--remote-debugging-port='+port,'--user-data-dir='+path.join(os.tmpdir(),'cdp-pour-'+Date.now()),'--hide-scrollbars','--allow-file-access-from-files','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--no-default-browser-check','--window-size=640,960'],{stdio:'ignore'});
 let wsUrl=null;for(let i=0;i<70;i++){try{const v=await(await fetch('http://127.0.0.1:'+port+'/json/version')).json();if(v.webSocketDebuggerUrl){wsUrl=v.webSocketDebuggerUrl;break;}}catch(e){await sleep(150);}}
 if(!wsUrl){proc.kill();throw new Error('CDP 连不上');}const ws=new WebSocket(wsUrl);await new Promise((r,j)=>{ws.addEventListener('open',r);ws.addEventListener('error',j);});
 const cdp=new CDP(ws);const {targetId}=await cdp.send('Target.createTarget',{url:'about:blank'});const {sessionId}=await cdp.send('Target.attachToTarget',{targetId,flatten:true});const S=(m,p)=>cdp.send(m,p,sessionId);
 const ev=async expr=>{const r=await S('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error('eval '+JSON.stringify(r.exceptionDetails).slice(0,400));return r.result.value;};
 const mouse=(type,x,y,buttons)=>S('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:type==='mousePressed'||type==='mouseReleased'?1:0,buttons});
 const click=async(x,y)=>{await mouse('mouseMoved',x,y,0);await mouse('mousePressed',x,y,1);await mouse('mouseReleased',x,y,0);};
 const center=sel=>ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}),r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()`);
 await S('Page.enable');await S('Runtime.enable');await S('Log.enable');await S('Emulation.setDeviceMetricsOverride',{width:640,height:960,deviceScaleFactor:1,mobile:false});
 await S('Page.navigate',{url:PAGE});await sleep(1000);
 ok('内核与游戏钩子就绪',await ev('!!window.__POUR && !!window.ShiftSim && window.__POUR.state===null'));
 ok('BGM 引擎已加载',await ev('!!window.BGM'));
 ok('独立运行显示语言切换',await ev('!!document.querySelector(".game-lang-select")'));
 await ev('(()=>{const s=document.querySelector(".game-lang-select");s.value="zh";s.dispatchEvent(new Event("change",{bubbles:true}));})()');
 ok('中文标题与按钮无英文混排',await ev('document.title==="夜班调酒" && document.getElementById("btnStart").textContent==="开门营业"'));
 await ev('(()=>{const s=document.querySelector(".game-lang-select");s.value="en";s.dispatchEvent(new Event("change",{bubbles:true}));})()');
 ok('英文界面无中文残留',await ev('(()=>{const c=document.body.cloneNode(true);c.querySelectorAll("select").forEach(n=>n.remove());return document.title==="Shift Pour" && !/[\\u4e00-\\u9fff]/.test(c.innerText);})()'),await ev('(()=>{const c=document.body.cloneNode(true);c.querySelectorAll("select").forEach(n=>n.remove());return (c.innerText.match(/[\\u4e00-\\u9fff]/g)||[]).join("");})()'));
 ok('八个原料按钮与四个冰量档',await ev('document.querySelectorAll(".bottle").length===8 && document.querySelectorAll(".chip").length===4'));
 ok('画布已绘制非空吧台',await ev(`(()=>{const c=document.getElementById('game'),d=c.getContext('2d').getImageData(0,0,720,650).data;let n=0;for(let i=0;i<d.length;i+=400)if(d[i]+d[i+1]+d[i+2]>80)n++;return n>2000})()`));
 ok('开始遮罩可见',await ev('document.getElementById("ovStart").hidden===false'));
 let p=await center('#btnStart');await click(p.x,p.y);await sleep(200);
 ok('真点开始后遮罩消失',await ev('document.getElementById("ovStart").hidden===true'));
 ok('班次进入运行且订单生成',await ev('window.__POUR.state.time<90 && !!window.__POUR.state.order'));
 ok('游戏区中心指针可达',await ev('document.elementFromPoint(innerWidth/2,innerHeight/2).id==="game"'));
 // 真按住原料瓶，倒到第一项配方的目标量。
 const pour=await ev('(()=>{const s=window.__POUR.state,k=Object.keys(s.order.parts)[0];return{k,ml:s.order.parts[k],sel:`.bottle[data-key="${k}"]`};})()');
 p=await center(pour.sel);await mouse('mouseMoved',p.x,p.y,0);await mouse('mousePressed',p.x,p.y,1);await sleep(pour.ml/92*1000+25);await mouse('mouseReleased',p.x,p.y,0);await sleep(80);
 ok('真按住酒瓶倒出目标毫升',await ev(`Math.abs((window.__POUR.state.glass.ml[${JSON.stringify(pour.k)}]||0)-${pour.ml})<12`),pour.ml+' ml');
 ok('倒酒进度同步到配方与原料按钮',await ev(`document.querySelector('[data-rkey="${pour.k}"] b').textContent.includes("${pour.ml}") && document.querySelector('[data-bml="${pour.k}"]').textContent!=='0 ml'`));
 const ice=await ev('window.__POUR.state.order.ice');p=await center(`.chip[data-ice="${ice}"]`);await click(p.x,p.y);await sleep(80);
 ok('真点冰量匹配订单',await ev(`window.__POUR.state.glass.ice===${ice} && document.querySelector('.chip[data-ice="${ice}"]').classList.contains('on')`));
 p=await center('#btnShake');await mouse('mouseMoved',p.x,p.y,0);await mouse('mousePressed',p.x,p.y,1);await sleep(655);await mouse('mouseReleased',p.x,p.y,0);await sleep(100);
 ok('真按住摇合并光圈松手',await ev('window.__POUR.state.glass.shaken && window.__POUR.state.glass.mix>.9'));
 ok('摇合完成才允许出杯',await ev('document.getElementById("btnServe").disabled===false'));
 p=await center('#btnServe');await click(p.x,p.y);await sleep(100);
 ok('真点出杯计分并进入下一单',await ev('window.__POUR.state.served===1 && window.__POUR.state.score>0 && window.__POUR.state.lastResult===null'));
 ok('上一杯品质与小费可见',await ev('document.getElementById("lastQuality").textContent.endsWith("%") && document.getElementById("lastTip").textContent.startsWith("+")'));
 p=await center('#btnReset');await click(p.x,p.y);await sleep(80);ok('倒掉恢复空杯',await ev('Object.keys(window.__POUR.state.glass.ml).length===0 && window.__POUR.state.glass.ice===0'));
 p=await center('#btnMute');await click(p.x,p.y);await sleep(80);ok('静音存档与 BGM 同步',await ev('window.__POUR.save.muted===true && window.BGM.state().muted===true'));
 await click(p.x,p.y);await sleep(80);ok('取消静音恢复 BGM',await ev('window.__POUR.save.muted===false && window.BGM.state().muted===false'));
 p=await center('#btnBook');await click(p.x,p.y);await sleep(80);ok('配方册显示八款饮品',await ev('document.getElementById("ovBook").hidden===false && document.querySelectorAll("#bookList .book-row").length===8'));
 p=await center('#btnBookDone');await click(p.x,p.y);await sleep(80);ok('配方册可关闭并恢复班次',await ev('document.getElementById("ovBook").hidden===true'));
 await ev('window.__POUR.finish()');await sleep(80);ok('结算遮罩与成绩可见',await ev('document.getElementById("ovOver").hidden===false && +document.getElementById("rServed").textContent===1'));
 p=await center('#btnAgain');await click(p.x,p.y);await sleep(120);ok('再开一班完整复位',await ev('window.__POUR.state.score===0 && window.__POUR.state.served===0 && window.__POUR.state.time>89'));
 await S('Page.navigate',{url:PAGE+'?auto=1'});await sleep(700);
 ok('auto 隐藏覆盖层并展示成品酒',await ev('document.documentElement.classList.contains("autoshot") && document.getElementById("ovStart").hidden===true && window.__POUR.state.glass.shaken && Object.keys(window.__POUR.state.glass.ml).length>0'));
 ok('auto 有真实成绩与液面',await ev('window.__POUR.state.score>0 && window.ShiftSim.totalGlass(window.__POUR.state)>100'));
 // 移动端真实触摸开局。
 await S('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});await S('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});await S('Page.navigate',{url:PAGE});await sleep(700);
 ok('移动端无横向溢出',await ev('document.documentElement.scrollWidth<=innerWidth+2'));
 p=await center('#btnStart');await S('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:p.x,y:p.y}]});await S('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await sleep(120);
 ok('移动端真实触摸可开局',await ev('document.getElementById("ovStart").hidden===true && window.__POUR.state.time<90'));
 // 主页嵌入语言跟随。
 await S('Emulation.setDeviceMetricsOverride',{width:640,height:960,deviceScaleFactor:1,mobile:false});await S('Page.navigate',{url:PAGE+'?lang=ja&embedded=1'});await sleep(500);
 ok('主页嵌入隐藏语言入口并跟随日语',await ev('!document.querySelector(".game-lang-select") && document.documentElement.lang==="ja" && document.getElementById("btnStart").textContent==="営業開始"'));
 // 只拷游戏目录时共享语言库 404，仍须有本地兜底下拉。
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pour-isolated-'));for(const f of ['index.html','style.css','sim.js','game.js'])fs.copyFileSync(path.join(FOLDER,f),path.join(tmp,f));
 await S('Page.navigate',{url:'file:///'+path.join(tmp,'index.html').replace(/\\/g,'/')});await sleep(500);
 ok('孤立目录语言层兜底仍显示下拉',await ev('!window.GameI18n && !!document.querySelector(".game-lang-select")'));
 await ev('(()=>{const s=document.querySelector(".game-lang-select");s.value="es";s.dispatchEvent(new Event("change",{bubbles:true}));})()');
 ok('孤立目录可切西班牙语并开局',await ev('document.getElementById("btnStart").textContent==="Abrir el bar"'));
 const errs=cdp.events.filter(e=>e.method==='Runtime.exceptionThrown'||(e.method==='Log.entryAdded'&&e.params.entry.level==='error'&&e.params.entry.source!=='network'));
 ok('全程零 JS 异常与控制台错误',errs.length===0,errs.length?JSON.stringify(errs.slice(0,2)).slice(0,400):'');
 console.log(`\n=== pour browser: ${P} passed, ${F} failed ===`);try{ws.close();}catch(_){}proc.kill();process.exit(F?1:0);
})().catch(e=>{console.error(e);process.exit(2);});
