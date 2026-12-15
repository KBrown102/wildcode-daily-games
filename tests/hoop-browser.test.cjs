// 470 滚铁环 · 真浏览器 CDP 冒烟（含开局链路专项）
// 用法: node tests/hoop-browser.test.cjs
'use strict';
const {spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const ROOT=path.resolve(__dirname,'..'),PAGE='file:///'+path.join(ROOT,'games', '470-hoop-roll/index.html').replace(/\\/g,'/');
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
 const exe=chrome();if(!exe)throw Error('无 Chrome');
 const port=9850+Math.floor(Math.random()*120);
 const proc=spawn(exe,['--headless=new','--remote-debugging-port='+port,'--user-data-dir='+path.join(os.tmpdir(),'cdp-hoop-'+port),'--allow-file-access-from-files','--disable-gpu','--no-first-run','--window-size=720,1160'],{stdio:'ignore'});
 let wsUrl;for(let i=0;i<60;i++){try{const j=await(await fetch('http://127.0.0.1:'+port+'/json/version')).json();if(j.webSocketDebuggerUrl){wsUrl=j.webSocketDebuggerUrl;break;}}catch(e){}await sleep(150);}if(!wsUrl)throw Error('CDP 连接失败');
 const ws=new WebSocket(wsUrl);await new Promise((r,j)=>{ws.addEventListener('open',r);ws.addEventListener('error',j);});
 let id=0;const pend=new Map(),events=[];
 ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id);}else if(m.method)events.push(m);});
 let sessionId;
 const raw=(method,params={},session)=>new Promise((res,rej)=>{const n=++id;pend.set(n,m=>m.error?rej(Error(JSON.stringify(m.error))):res(m.result));ws.send(JSON.stringify({id:n,method,params,...(session?{sessionId:session}:{})}));setTimeout(()=>{if(pend.has(n)){pend.delete(n);rej(Error('timeout '+method));}},20000);});
 const {targetId}=await raw('Target.createTarget',{url:'about:blank'});({sessionId}=await raw('Target.attachToTarget',{targetId,flatten:true}));
 const send=(method,params={})=>raw(method,params,sessionId);
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;};
 const mouse=(type,x,y)=>send('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:type==='mouseMoved'?0:1,buttons:type==='mousePressed'?1:0});
 const click=async(x,y)=>{await mouse('mouseMoved',x,y);await mouse('mousePressed',x,y);await mouse('mouseReleased',x,y);};
 const center=async sel=>ev(`(()=>{const e=document.querySelector('${sel}'),r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
 await send('Runtime.enable');await send('Page.enable');await send('Log.enable');
 await send('Emulation.setDeviceMetricsOverride',{width:720,height:1160,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url:PAGE});await sleep(1800);

 ok('页面与钩子加载',await ev('!!window.__hoop'));
 ok('canvas backing 正确',await ev('cv.width===720&&cv.height===1160'));
 ok('BGM 已加载',await ev('!!window.BGM'));
 ok('开局 ready',await ev('__hoop.st.phase==="ready"'));

 // ===== 开局链路专项：真点开始 → 遮罩消失 → 指针可达 → 真拖拽推环 → 得分 =====
 const b=await center('#btnStart');await click(b.x,b.y);await sleep(200);
 ok('真点开始遮罩消失',await ev('document.getElementById("ovStart").style.display==="none"'));
 ok('HUD 显示',await ev('document.getElementById("hud").classList.contains("on")'));
 ok('台面指针可达',await ev(`document.elementFromPoint(360,760).id==='cv'`),await ev(`(()=>{const e=document.elementFromPoint(360,760);return e&&e.id||e&&e.tagName})()`));
 // 真按住台面推环
 await mouse('mouseMoved',360,760);await mouse('mousePressed',360,760);
 await sleep(120);
 ok('真按住激活 run',await ev('__hoop.st.phase==="run"'));
 // 持续推 + 轻微压弯躲障碍
 await mouse('mouseMoved',400,760);await sleep(1400);
 await mouse('mouseMoved',320,760);await sleep(600);
 await mouse('mouseMoved',360,760);await sleep(800);
 let moved=await ev('__hoop.st.x>150');
 ok('真推动环前进',moved,'x='+await ev('__hoop.st.x.toFixed(0)'));
 ok('速度建立',await ev('__hoop.st.v>200'));
 await mouse('mouseReleased',360,760);
 // 等待吃到铜钱（第一个事件 i<3 都是 coin，lane 可能是 ±118，玩家 lane 需在附近）
 // 直接用一个必定命中的注入事件验证真浏览器计分链路
 await ev('__hoop.st.events.unshift({x:__hoop.st.x+30,lane:__hoop.st.lane,type:"coin",done:false})');
 await sleep(150);
 ok('真浏览器碰撞计分',await ev('__hoop.st.coin>0'),'coin='+await ev('__hoop.st.coin'));
 ok('分数写进 HUD',await ev('parseInt(document.getElementById("dist").textContent)>=0'));

 // 静音联动
 const m=await center('#btnMute');await click(m.x,m.y);await sleep(100);
 ok('静音联动 BGM',await ev('__hoop.save.mute&&BGM.state().muted===true'));
 const m2=await center('#btnMute');await click(m2.x,m2.y);await sleep(100);
 ok('取消静音恢复',await ev('!__hoop.save.mute&&!BGM.state().muted'));

 // 图鉴
 const k=await center('#btnBook');await click(k.x,k.y);await sleep(100);
 ok('图鉴弹层可开',await ev('document.getElementById("ovBook").style.display==="flex"'));
 ok('图鉴五款环',await ev('document.getElementById("hoopGrid").children.length===5'));
 const back=await center('#btnBookBack');await click(back.x,back.y);await sleep(100);

 // 松手后环会倒 → 结算自动弹出；或主动结算
 for(let i=0;i<80;i++){if(await ev('__hoop.st.phase==="fallen"'))break;await sleep(80);}
 const fallen=await ev('__hoop.st.phase==="fallen"');
 if(!fallen){const f=await center('#btnRetry');/*not retry*/await ev('__hoop.finishRound()');}
 await sleep(150);
 ok('结算弹出',await ev('document.getElementById("ovResult").style.display==="flex"'));
 ok('结算有米数',await ev('parseInt(document.getElementById("rDist").textContent)>=0'));

 // 移动端重开
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});await sleep(250);
 ok('移动端缩放生效',await ev('parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sc"))<0.6'));
 const r=await center('#btnRetry');await click(r.x,r.y);await sleep(200);
 ok('移动端重开 ready',await ev('__hoop.st.phase==="ready"'));
 // 移动端真触摸推环
 await mouse('mouseMoved',195,560);await mouse('mousePressed',195,560);await sleep(600);
 ok('移动端真触摸推动',await ev('__hoop.st.phase==="run"'));
 await mouse('mouseReleased',195,560);

 const errs=events.filter(e=>e.method==='Runtime.exceptionThrown'||(e.method==='Log.entryAdded'&&e.params.entry.level==='error'));
 ok('桌面移动全程零异常',errs.length===0,'count='+errs.length+(errs.length?JSON.stringify(errs[0]).slice(0,200):''));

 // auto 截图
 await send('Emulation.setDeviceMetricsOverride',{width:720,height:1160,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url:PAGE+'?auto=1'});await sleep(1500);
 ok('auto 隐藏遮罩',await ev('getComputedStyle(document.getElementById("ovStart")).display==="none"'));
ok('auto 冻结',await ev('__hoop.st.autoFreeze===true'));
ok('auto 滚出非空场',await ev('__hoop.st.x>300'));
 ok('auto 台面像素非透明',await ev(`(()=>{const d=cv.getContext('2d').getImageData(360,700,1,1).data;return d[3]>0})()`));

 console.log('\n========= 真浏览器：'+pass+' 通过 / '+fail+' 失败 =========');ws.close();proc.kill();process.exit(fail?1:0);
})().catch(e=>{console.error('FATAL',e);process.exit(3);});
