// 471 研墨 · 真浏览器 CDP 专项（真实DOM开局 + 真转腕 + 真落笔）
'use strict';
const {spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const ROOT=path.resolve(__dirname,'..'),PAGE='file:///'+path.join(ROOT,'games', '471-ink-mill','index.html').replace(/\\/g,'/');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function chrome(){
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
let pass=0,fail=0;function ok(n,c,d){if(c){pass++;console.log('  ✓ '+n);}else{fail++;console.log('  ✗ '+n+(d?' → '+d:''));}}
(async()=>{
 const exe=chrome();if(!exe)throw Error('无 Chrome');const port=9870+Math.floor(Math.random()*120);
 const proc=spawn(exe,['--headless=new','--remote-debugging-port='+port,'--user-data-dir='+path.join(os.tmpdir(),'cdp-ink-'+port),'--allow-file-access-from-files','--disable-gpu','--no-first-run','--window-size=720,1160'],{stdio:'ignore'});
 let wsUrl;for(let i=0;i<60;i++){try{const j=await(await fetch('http://127.0.0.1:'+port+'/json/version')).json();if(j.webSocketDebuggerUrl){wsUrl=j.webSocketDebuggerUrl;break;}}catch(e){}await sleep(150);}if(!wsUrl)throw Error('CDP 连接失败');
 const ws=new WebSocket(wsUrl);await new Promise((r,j)=>{ws.addEventListener('open',r);ws.addEventListener('error',j);});
 let id=0;const pend=new Map(),events=[];ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id);}else if(m.method)events.push(m);});
 const raw=(method,params={},session)=>new Promise((res,rej)=>{const n=++id;pend.set(n,m=>m.error?rej(Error(JSON.stringify(m.error))):res(m.result));ws.send(JSON.stringify({id:n,method,params,...(session?{sessionId:session}:{})}));setTimeout(()=>{if(pend.has(n)){pend.delete(n);rej(Error('timeout '+method));}},20000);});
 const {targetId}=await raw('Target.createTarget',{url:'about:blank'});const {sessionId}=await raw('Target.attachToTarget',{targetId,flatten:true});
 const send=(method,params={})=>raw(method,params,sessionId);
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;};
 const mouse=(type,x,y)=>send('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:type==='mouseMoved'?0:1,buttons:type==='mousePressed'?1:0});
 const click=async(x,y)=>{await mouse('mouseMoved',x,y);await mouse('mousePressed',x,y);await mouse('mouseReleased',x,y);};
 const center=async sel=>ev(`(()=>{const e=document.querySelector('${sel}'),r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
 await send('Runtime.enable');await send('Page.enable');await send('Log.enable');await send('Emulation.setDeviceMetricsOverride',{width:720,height:1160,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url:PAGE});await sleep(1500);
 ok('游戏钩子加载',await ev('!!window.__ink'));
 ok('Canvas backing 正确',await ev('cv.width===720&&cv.height===1160'));
 ok('共享 BGM 加载',await ev('!!window.BGM'));
 ok('开局 ready',await ev('__ink.st.phase==="ready"'));
 // 真实DOM开局链路
 const b=await center('#btnStart');await click(b.x,b.y);await sleep(180);
 ok('真点开始遮罩消失',await ev('document.getElementById("ovStart").style.display==="none"'));
 ok('HUD 真显示',await ev('document.getElementById("hud").classList.contains("on")'));
 ok('砚面指针可达',await ev('document.elementFromPoint(360,700).id==="cv"'),await ev('document.elementFromPoint(360,700).id||document.elementFromPoint(360,700).tagName'));
 ok('点击后进入研墨',await ev('__ink.st.phase==="grind"'));
 // 真实转腕一圈：24段，每段40ms → 速度落在有效区间
 await mouse('mouseMoved',482,700);await mouse('mousePressed',482,700);
 for(let i=1;i<=24;i++){const a=i*Math.PI*2/24;await mouse('mouseMoved',360+Math.cos(a)*122,700+Math.sin(a)*92);await sleep(40);}
 await mouse('mouseReleased',482,700);await sleep(100);
 const ink=await ev('__ink.st.ink');
 ok('真转腕产出墨量',ink>20,'ink='+ink.toFixed(1));
 ok('真转腕建立手感',await ev('__ink.st.feel>.25'));
 // 真实点击落笔
 const main=await center('#btnMain');await click(main.x,main.y);await sleep(180);
 ok('真按钮进入落笔',await ev('__ink.st.phase==="paint"'));
 // 静音与墨谱必须在结算遮罩前验证
 const m=await center('#btnMute');await click(m.x,m.y);await sleep(80);
 ok('静音同步 BGM',await ev('BGM.state().muted===true'));
 const m2=await center('#btnMute');await click(m2.x,m2.y);await sleep(80);
 ok('取消静音恢复 BGM',await ev('BGM.state().muted===false'));
 const k=await center('#btnBook');await click(k.x,k.y);await sleep(80);
 ok('墨谱弹层可开',await ev('document.getElementById("ovBook").style.display==="flex"'));
 ok('五方墨谱齐全',await ev('document.getElementById("inkGrid").children.length===5'));
 const back=await center('#btnBookBack');await click(back.x,back.y);await sleep(80);
 ok('墨谱弹层可关',await ev('document.getElementById("ovBook").style.display==="none"'));
 // 三笔真实指针轨迹
 const guides=await ev('__ink.GUIDES');
 for(const g of guides){await mouse('mouseMoved',g.a.x,g.a.y);await mouse('mousePressed',g.a.x,g.a.y);for(let i=1;i<=12;i++){await mouse('mouseMoved',g.a.x+(g.b.x-g.a.x)*i/12,g.a.y+(g.b.y-g.a.y)*i/12);await sleep(12);}await mouse('mouseReleased',g.b.x,g.b.y);await sleep(80);}
 ok('三笔全部计分',await ev('__ink.st.strokes.length===3'),await ev('JSON.stringify(__ink.stats())'));
 ok('笔意分大于零',await ev('__ink.st.paintScore>400'));
 await sleep(1400);
 ok('结算自动弹出',await ev('document.getElementById("ovResult").style.display==="flex"'));
 ok('结算有总分',await ev('parseInt(document.getElementById("rScore").textContent)>500'));
 // 移动端重开与触摸
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});await sleep(220);
 ok('移动端舞台缩放',await ev('parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sc"))<.6'));
 const r=await center('#btnRetry');await click(r.x,r.y);await sleep(150);
 ok('移动端重开进入研墨',await ev('__ink.st.phase==="grind"'));
 const pos=await ev('(()=>{const r=cv.getBoundingClientRect();return{x:r.left+360/720*r.width,y:r.top+700/1160*r.height,scale:r.width/720}})()');
 await mouse('mouseMoved',pos.x+122*pos.scale,pos.y);await mouse('mousePressed',pos.x+122*pos.scale,pos.y);
 for(let i=1;i<=12;i++){const a=i*Math.PI*2/12;await mouse('mouseMoved',pos.x+Math.cos(a)*122*pos.scale,pos.y+Math.sin(a)*92*pos.scale);await sleep(40);}
 await mouse('mouseReleased',pos.x,pos.y-92*pos.scale);
 ok('移动端真实触摸能研墨',await ev('__ink.st.ink>10'),'ink='+await ev('__ink.st.ink.toFixed(1)'));
 // auto
 await send('Emulation.setDeviceMetricsOverride',{width:720,height:1160,deviceScaleFactor:1,mobile:false});await send('Page.navigate',{url:PAGE+'?auto=1'});await sleep(900);
 ok('auto 隐藏遮罩',await ev('getComputedStyle(document.getElementById("ovStart")).display==="none"'));
 ok('auto 冻结有效画面',await ev('__ink.st.autoFreeze&&__ink.st.ink>40'));
 ok('auto 台面像素非透明',await ev('cv.getContext("2d").getImageData(360,700,1,1).data[3]>0'));
 const errs=events.filter(e=>e.method==='Runtime.exceptionThrown'||(e.method==='Log.entryAdded'&&e.params.entry.level==='error'));
 ok('桌面移动全程零异常',errs.length===0,'count='+errs.length+(errs.length?JSON.stringify(errs[0]).slice(0,180):''));
 console.log('\n========= 真浏览器：'+pass+' 通过 / '+fail+' 失败 =========');ws.close();proc.kill();process.exit(fail?1:0);
})().catch(e=>{console.error('FATAL',e);process.exit(3);});
