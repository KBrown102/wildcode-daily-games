// 469 套圈 · 真浏览器 CDP 冒烟
'use strict';
const {spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const ROOT=path.resolve(__dirname,'..'),PAGE='file:///'+path.join(ROOT,'games', '469-ring-toss/index.html').replace(/\\/g,'/'),sleep=ms=>new Promise(r=>setTimeout(r,ms));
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
 const exe=chrome();if(!exe)throw Error('无 Chrome');const port=9800+Math.floor(Math.random()*150),proc=spawn(exe,['--headless=new','--remote-debugging-port='+port,'--user-data-dir='+path.join(os.tmpdir(),'cdp-ring-'+port),'--allow-file-access-from-files','--disable-gpu','--no-first-run','--window-size=720,1160'],{stdio:'ignore'});
 let wsUrl;for(let i=0;i<60;i++){try{const j=await(await fetch('http://127.0.0.1:'+port+'/json/version')).json();if(j.webSocketDebuggerUrl){wsUrl=j.webSocketDebuggerUrl;break;}}catch(e){}await sleep(150);}if(!wsUrl)throw Error('CDP 连接失败');
 const ws=new WebSocket(wsUrl);await new Promise((r,j)=>{ws.addEventListener('open',r);ws.addEventListener('error',j);});let id=0;const pend=new Map(),events=[];ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id);}else if(m.method)events.push(m);});
 let sessionId;const raw=(method,params={},session)=>new Promise((res,rej)=>{const n=++id;pend.set(n,m=>m.error?rej(Error(JSON.stringify(m.error))):res(m.result));ws.send(JSON.stringify({id:n,method,params,...(session?{sessionId:session}:{})}));setTimeout(()=>{if(pend.has(n)){pend.delete(n);rej(Error('timeout '+method));}},20000);});
 const {targetId}=await raw('Target.createTarget',{url:'about:blank'});({sessionId}=await raw('Target.attachToTarget',{targetId,flatten:true}));const send=(method,params={})=>raw(method,params,sessionId);
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;};
 const mouse=(type,x,y)=>send('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:type==='mouseMoved'?0:1,buttons:type==='mousePressed'?1:0});
 const click=async(x,y)=>{await mouse('mouseMoved',x,y);await mouse('mousePressed',x,y);await mouse('mouseReleased',x,y);};
 const center=async sel=>ev(`(()=>{const e=document.querySelector('${sel}'),r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
 await send('Runtime.enable');await send('Page.enable');await send('Log.enable');await send('Emulation.setDeviceMetricsOverride',{width:720,height:1160,deviceScaleFactor:1,mobile:false});await send('Page.navigate',{url:PAGE});await sleep(1800);
 ok('页面与钩子加载',await ev('!!window.__ring'));ok('canvas backing 正确',await ev('cv.width===720&&cv.height===1160'));ok('BGM 已加载',await ev('!!window.BGM'));ok('开局 hand',await ev('__ring.st.phase==="hand"'));
 const b=await center('#btnStart');await click(b.x,b.y);await sleep(250);ok('真点开始遮罩消失',await ev('document.getElementById("ovStart").style.display==="none"'));ok('HUD 显示',await ev('document.getElementById("hud").classList.contains("on")'));ok('台面指针可达',await ev(`document.elementFromPoint(360,580).id==='cv'`),await ev(`(()=>{const e=document.elementFromPoint(360,580);return e.tagName+'.'+e.className})()`));
 await mouse('mouseMoved',360,966);await mouse('mousePressed',360,966);await mouse('mouseMoved',360,1116);await sleep(80);ok('真拖拽形成瞄准',await ev('__ring.st.aim.d>140'));await mouse('mouseReleased',360,1116);await sleep(120);ok('真松手抛出',await ev('__ring.st.phase==="flight"&&__ring.st.left===5'));
 let scored=false;for(let i=0;i<90;i++){if(await ev('__ring.st.score>0')){scored=true;break;}await sleep(60);}ok('真浏览器物理套柱得分',scored,await ev('__ring.st.score'));ok('分数写进 HUD',await ev('document.getElementById("score").textContent!=="0"'));ok('图鉴记录点亮',await ev('__ring.save.book.length>0'));
 const m=await center('#btnMute');await click(m.x,m.y);await sleep(100);ok('静音联动 BGM',await ev('__ring.save.mute&&BGM.state().muted===true'));const m2=await center('#btnMute');await click(m2.x,m2.y);ok('取消静音恢复',await ev('!__ring.save.mute&&!BGM.state().muted'));
 const k=await center('#btnBook');await click(k.x,k.y);ok('图鉴弹层可开',await ev('document.getElementById("ovBook").style.display==="flex"'));ok('图鉴五柱',await ev('document.getElementById("pegGrid").children.length===5'));const back=await center('#btnBookBack');await click(back.x,back.y);
 for(let i=0;i<80;i++){if(await ev('__ring.st.phase!=="flight"'))break;await sleep(60);}const f=await center('#btnFinish');await click(f.x,f.y);ok('收工结算',await ev('__ring.st.phase==="over"&&document.getElementById("ovResult").style.display==="flex"'));ok('结算有分数',await ev('parseInt(document.getElementById("resultScore").textContent)>0'));
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});await sleep(250);ok('移动端缩放生效',await ev('parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sc"))<0.6'));const r=await center('#btnRetry');await click(r.x,r.y);await sleep(200);ok('移动端重开',await ev('__ring.st.phase==="hand"&&__ring.st.left===6'));
 const errs=events.filter(e=>e.method==='Runtime.exceptionThrown'||e.method==='Log.entryAdded'&&e.params.entry.level==='error');ok('桌面移动全程零异常',errs.length===0,'count='+errs.length);
 await send('Emulation.setDeviceMetricsOverride',{width:720,height:1160,deviceScaleFactor:1,mobile:false});await send('Page.navigate',{url:PAGE+'?auto=1'});await sleep(1500);ok('auto 隐藏遮罩',await ev('getComputedStyle(document.getElementById("ovStart")).display==="none"'));ok('auto 有飞行圈',await ev('__ring.st.phase==="flight"&&__ring.st.rings.length===1'));ok('auto 台面像素非透明',await ev(`(()=>{const d=cv.getContext('2d').getImageData(360,580,1,1).data;return d[3]>0})()`));
 console.log('\n========= 真浏览器：'+pass+' 通过 / '+fail+' 失败 =========');ws.close();proc.kill();process.exit(fail?1:0);
})().catch(e=>{console.error('FATAL',e);process.exit(3);});
