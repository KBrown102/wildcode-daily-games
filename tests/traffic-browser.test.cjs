/* 477 红绿灯调度 · 真浏览器 CDP 冒烟 */
'use strict';
const {spawn}=require('child_process');const fs=require('fs'),os=require('os'),path=require('path');
const ROOT=path.resolve(__dirname,'..');const PAGE='file:///'+path.join(ROOT,'games', '477-traffic-pulse','index.html').replace(/\\/g,'/');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function findChrome(){if(process.env.CHROME_EXE&&fs.existsSync(process.env.CHROME_EXE))return process.env.CHROME_EXE;/* 系统 Chrome 优先：headless-shell 在某些 Windows 上 Page.enable 会卡死（CDP 扁平会话不响应） */const sys=['C:////Program Files\\Google\\Chrome\\Application\\chrome.exe','C:////Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',path.join(os.homedir(),'AppData','Local','Google','Chrome','Application','chrome.exe'),'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'];for(const exe of sys)if(fs.existsSync(exe))return exe;const base=path.join(os.homedir(),'AppData','Local','ms-playwright');if(!fs.existsSync(base))return null;for(const d of fs.readdirSync(base).filter(x=>x.startsWith('chromium_headless_shell-')).sort().reverse())for(const sub of fs.readdirSync(path.join(base,d))){const exe=path.join(base,d,sub,'chrome-headless-shell.exe');if(fs.existsSync(exe))return exe;}return null;}
class CDP{constructor(ws){this.ws=ws;this.id=0;this.pending=new Map();this.events=[];ws.addEventListener('message',ev=>{const m=JSON.parse(ev.data);if(m.id&&this.pending.has(m.id)){const p=this.pending.get(m.id);this.pending.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);}else if(m.method)this.events.push(m);});}send(method,params,sessionId){const id=++this.id;return new Promise((res,rej)=>{this.pending.set(id,{res,rej});this.ws.send(JSON.stringify({id,method,params:params||{},sessionId}));setTimeout(()=>{if(this.pending.has(id)){this.pending.delete(id);rej(new Error('timeout '+method));}},20000);});}}
let PASS=0,FAIL=0;const ok=(n,c,e)=>{if(c){PASS++;console.log('  ✓ '+n);}else{FAIL++;console.log('  ✗ '+n+(e===undefined?'':' → '+e));}};
(async()=>{
 const exe=findChrome();if(!exe)throw new Error('找不到 chrome-headless-shell');const port=10700+Math.floor(Math.random()*300);
 const proc=spawn(exe,['--headless=new','--remote-debugging-port='+port,'--user-data-dir='+path.join(os.tmpdir(),'cdp-traffic-'+port),'--hide-scrollbars','--allow-file-access-from-files','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--no-default-browser-check','--window-size=640,960'],{stdio:'ignore'});
 let wsUrl=null;for(let i=0;i<70;i++){try{const v=await(await fetch('http://127.0.0.1:'+port+'/json/version')).json();if(v.webSocketDebuggerUrl){wsUrl=v.webSocketDebuggerUrl;break;}}catch(e){await sleep(150);}}
 if(!wsUrl){proc.kill();throw new Error('CDP 连不上');}const ws=new WebSocket(wsUrl);await new Promise((r,j)=>{ws.addEventListener('open',r);ws.addEventListener('error',j);});
 const cdp=new CDP(ws);const {targetId}=await cdp.send('Target.createTarget',{url:'about:blank'});const {sessionId}=await cdp.send('Target.attachToTarget',{targetId,flatten:true});const S=(m,p)=>cdp.send(m,p,sessionId);
 const ev=async expr=>{const r=await S('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error('eval '+JSON.stringify(r.exceptionDetails).slice(0,300));return r.result.value;};
 const mouse=(type,x,y,buttons)=>S('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:type==='mousePressed'||type==='mouseReleased'?1:0,buttons});
 const click=async(x,y)=>{await mouse('mouseMoved',x,y,0);await mouse('mousePressed',x,y,1);await mouse('mouseReleased',x,y,0);};
 const center=id=>ev(`(()=>{const e=document.getElementById(${JSON.stringify(id)}),r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
 await S('Page.enable');await S('Runtime.enable');await S('Log.enable');await S('Emulation.setDeviceMetricsOverride',{width:640,height:960,deviceScaleFactor:1,mobile:false});
 await S('Page.navigate',{url:PAGE});await sleep(1200);
 ok('钩子与内核就绪',await ev('!!window.__TRAFFIC && !!window.TrafficSim && window.__TRAFFIC.world.state==="ready"'));
 ok('BGM 引擎已加载',await ev('!!window.BGM'));
 ok('独立运行显示语言切换',await ev('!!document.querySelector(".game-lang-select")'));
 await ev('(()=>{const s=document.querySelector(".game-lang-select");s.value="zh";s.dispatchEvent(new Event("change",{bubbles:true}));})()');
 ok('切中文后标题与界面纯中文',await ev('document.title==="绿灯调度" && !document.body.innerText.includes("Traffic Pulse") && document.getElementById("btnStart").textContent==="开始值班"'));
 await ev('(()=>{const s=document.querySelector(".game-lang-select");s.value="en";s.dispatchEvent(new Event("change",{bubbles:true}));})()');
 ok('切英文后界面无中文混排',await ev('(()=>{const c=document.body.cloneNode(true);c.querySelectorAll("select").forEach(n=>n.remove());return document.title==="Traffic Pulse" && !/[\\u4e00-\\u9fff]/.test(c.innerText);})()'));
 ok('开场遮罩可见',await ev('document.getElementById("ovStart").hidden===false'));
 ok('初始信号全红',await ev('window.__TRAFFIC.world.signal==="clear"'));
 ok('画布已绘制非空场景',await ev(`(()=>{const c=document.getElementById('cv'),d=c.getContext('2d').getImageData(0,0,720,720).data;let n=0;for(let i=0;i<d.length;i+=400)if(d[i]+d[i+1]+d[i+2]>80)n++;return n>1000})()`));
 // 像素级朝向验收：隔离每种入口的车，量车身外接框，防止“逻辑对了但画横了”。
 for(const [lane,expect] of [['E','wide'],['W','wide'],['S','tall'],['N','tall']]){
   const box=await ev(`(async()=>{const A=window.__TRAFFIC,w=A.world;w.cars=[];A.sim.spawnCar(w,${JSON.stringify(lane)},'taxi');const L=A.sim.LANES[${JSON.stringify(lane)}],car=w.cars[0];car.s=500;car.x=L.vertical?L.x:440;car.y=L.vertical?440:L.y;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const c=w.cars[0],ctx=document.getElementById('cv').getContext('2d');const d=ctx.getImageData(c.x-46,c.y-46,92,92).data;let x0=999,y0=999,x1=-1,y1=-1;for(let y=0;y<92;y++)for(let x=0;x<92;x++){const i=(y*92+x)*4;if(d[i]>195&&d[i+1]>135&&d[i+1]<215&&d[i+2]<115){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}}return{w:x1-x0+1,h:y1-y0+1};})()`);
   ok(lane+' 向车辆按行驶方向绘制（'+expect+'）',expect==='wide'?box.w>box.h*1.35:box.h>box.w*1.35,JSON.stringify(box));
 }
 await ev('window.__TRAFFIC.world.cars=[]');
 // 真实 DOM 点击开始
 let p=await center('btnStart');await click(p.x,p.y);await sleep(250);
 ok('真点开始后遮罩消失',await ev('document.getElementById("ovStart").hidden===true'));
 ok('进入 playing 且倒计时开始',await ev('window.__TRAFFIC.world.state==="playing" && window.__TRAFFIC.world.t>0'));
 ok('画布中心指针可达',await ev('document.elementFromPoint(innerWidth/2,innerHeight/2).id==="cv"'));
 // 真实按钮切灯
 p=await center('btnEW');await click(p.x,p.y);await sleep(100);
 ok('真点东西向进入清空态',await ev('window.__TRAFFIC.world.pending==="ew" && window.__TRAFFIC.world.signal==="clear"'));
 await sleep(1250);
 ok('清空完成东西向绿灯',await ev('window.__TRAFFIC.world.signal==="ew" && window.__TRAFFIC.world.pending===null'));
 ok('HUD 信号灯与内部一致',await ev('document.getElementById("lightEW").classList.contains("green") && document.getElementById("lightNS").classList.contains("red")'));
 // 键盘切灯
 await S('Input.dispatchKeyEvent',{type:'keyDown',key:'e',code:'KeyE',windowsVirtualKeyCode:69});await S('Input.dispatchKeyEvent',{type:'keyUp',key:'e',code:'KeyE',windowsVirtualKeyCode:69});await sleep(100);
 ok('E 键请求南北向',await ev('window.__TRAFFIC.world.pending==="ns"'));
 await sleep(1250);ok('南北向绿灯生效',await ev('window.__TRAFFIC.world.signal==="ns"'));
 // 车辆真实生成并通过内核推进
 await ev('window.__TRAFFIC.step(120*8)');
 ok('车辆生成且位置有效',await ev('window.__TRAFFIC.world.cars.length>0 && window.__TRAFFIC.world.cars.every(c=>Number.isFinite(c.x)&&Number.isFinite(c.y))'));
 ok('HUD 分数与内部一致',await ev('String(window.__TRAFFIC.world.score)===document.getElementById("score").textContent'));
 // 静音联动
 p=await center('btnMute');await click(p.x,p.y);await sleep(100);
 ok('静音存档与 BGM 同步',await ev('window.__TRAFFIC.save.muted===true && window.BGM.state().muted===true'));
 await click(p.x,p.y);await sleep(100);ok('取消静音恢复 BGM',await ev('window.__TRAFFIC.save.muted===false && window.BGM.state().muted===false'));
 // 图鉴
 p=await center('btnBook');await click(p.x,p.y);await sleep(120);
 ok('图鉴打开且有三城区',await ev('document.getElementById("ovBook").hidden===false && document.querySelectorAll("#bookList .book-item").length===3'));
 p=await center('btnBookBack');await click(p.x,p.y);await sleep(100);ok('图鉴可关闭',await ev('document.getElementById("ovBook").hidden===true'));
 // 真实结算：先让一辆已上路车驶出计分区，再验证成绩入档。
 await ev('(()=>{const A=window.__TRAFFIC;if(A.world.cars[0])A.world.cars[0].s=A.sim.EXIT_S+1;A.step(1);})()');
 await ev('window.__TRAFFIC.finish()');await sleep(100);
 ok('结算遮罩可见且成绩写入',await ev('document.getElementById("ovResult").hidden===false && window.__TRAFFIC.save.total>0'));
 p=await center('btnAgain');await click(p.x,p.y);await sleep(150);
 ok('再值一班重置分数与信号',await ev('window.__TRAFFIC.world.state==="playing" && window.__TRAFFIC.world.score===0 && window.__TRAFFIC.world.signal==="clear"'));
 // auto
 await S('Page.navigate',{url:PAGE+'?auto=1'});await sleep(900);
 ok('auto 隐藏覆盖层并进入游戏',await ev('document.documentElement.classList.contains("autoshot") && document.getElementById("ovStart").hidden===true && window.__TRAFFIC.world.state==="playing"'));
 ok('auto 有车且有真实交通流',await ev('window.__TRAFFIC.world.cars.length>0 && window.__TRAFFIC.world.t>8'));
 // 移动端
 await S('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});await S('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});await S('Page.navigate',{url:PAGE});await sleep(1000);
 ok('移动端无横向溢出',await ev('document.documentElement.scrollWidth<=innerWidth+2'));
 p=await center('btnStart');await S('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:p.x,y:p.y}]});await S('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await sleep(180);
 ok('移动端点开始可进入',await ev('window.__TRAFFIC.world.state==="playing" && document.getElementById("ovStart").hidden===true'));
 p=await center('btnNS');await S('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:p.x,y:p.y}]});await S('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await sleep(100);
 ok('移动端按钮可切灯',await ev('window.__TRAFFIC.world.pending==="ns"'));
 // 主页嵌入：隐藏游戏内语言入口，并接收主页语言。
 await S('Emulation.setDeviceMetricsOverride',{width:640,height:960,deviceScaleFactor:1,mobile:false});
 await S('Page.navigate',{url:PAGE+'?lang=zh&embedded=1'});await sleep(900);
 ok('嵌入运行隐藏语言切换',await ev('!document.querySelector(".game-lang-select")'));
 ok('嵌入运行跟随主页中文',await ev('document.documentElement.lang==="zh-CN" && document.getElementById("btnStart").textContent==="开始值班"'));
 await S('Page.navigate',{url:'file:///'+path.join(ROOT,'index.html').replace(/\\/g,'/')+'#/game/477-traffic-pulse/index.html'});await sleep(1400);
 ok('主页 iframe 传递语言与嵌入标记',await ev('(()=>{const f=document.getElementById("gameFrame");if(!f)return false;const u=new URL(f.src);return u.searchParams.get("lang")===(localStorage.getItem("dg:lang")||"en")&&u.searchParams.get("embedded")==="1";})()'));
 const errs=cdp.events.filter(e=>e.method==='Runtime.exceptionThrown'||(e.method==='Log.entryAdded'&&e.params.entry.level==='error'));
 ok('全程零 JS 异常/控制台错误',errs.length===0,errs.length?JSON.stringify(errs.slice(0,2)).slice(0,400):'');
 console.log('\n=== traffic-browser: '+PASS+' passed, '+FAIL+' failed ===');try{ws.close();}catch(_){}proc.kill();process.exit(FAIL?1:0);
})().catch(e=>{console.error(e);process.exit(2);});
