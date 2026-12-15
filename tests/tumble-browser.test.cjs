// 472 叠不倒 · 真浏览器 CDP 专项（真实DOM开局 + 真拖放 + 真扶正 + 落袋 + 图鉴 + 移动触摸 + auto）
'use strict';
const {spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const ROOT=path.resolve(__dirname,'..'),PAGE='file:///'+path.join(ROOT,'games', '472-tumble-tower','index.html').replace(/\\/g,'/');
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
 const proc=spawn(exe,['--headless=new','--remote-debugging-port='+port,'--user-data-dir='+path.join(os.tmpdir(),'cdp-tumble-'+port),'--allow-file-access-from-files','--disable-gpu','--no-first-run','--window-size=720,1160'],{stdio:'ignore'});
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
 const waitAim=async(max=60)=>{for(let i=0;i<max;i++){if(await ev('__tumble.st.phase')==='aim')return true;await sleep(100);}return false;};
 await send('Runtime.enable');await send('Page.enable');await send('Log.enable');await send('Emulation.setDeviceMetricsOverride',{width:720,height:1160,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url:PAGE});await sleep(1500);
 ok('游戏钩子加载',await ev('!!window.__tumble'));
 ok('Canvas backing 正确',await ev('cv.width===720&&cv.height===1160'));
 ok('共享 BGM 加载',await ev('!!window.BGM'));
 ok('开局 ready',await ev('__tumble.st.phase==="ready"'));
 // 开局链路专项：真点开始按钮 → 遮罩消失 → 指针可达台面
 const b=await center('#btnStart');await click(b.x,b.y);await sleep(180);
 ok('真点开始遮罩消失',await ev('document.getElementById("ovStart").style.display==="none"'));
 ok('HUD 真显示',await ev('document.getElementById("hud").classList.contains("on")'));
 ok('进入待叠相位',await ev('__tumble.st.phase==="aim"'));
 const ctr=await ev('(()=>{const r=cv.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()');
 ok('台面指针可达(未被罩住)',await ev(`document.elementFromPoint(${ctr.x},${ctr.y}).id==="cv"`),await ev(`document.elementFromPoint(${ctr.x},${ctr.y}).id`));
 // 真实拖放第一只：在台面中心按下→微移→松开
 await mouse('mouseMoved',ctr.x,ctr.y);await mouse('mousePressed',ctr.x,ctr.y);
 await mouse('mouseMoved',ctr.x+4,ctr.y-40);await sleep(60);await mouse('mouseReleased',ctr.x+4,ctr.y-40);await sleep(120);
 ok('真拖放放下第一只',await ev('__tumble.st.dolls.length===1'));
 ok('放下后进入扶正相位',await ev('__tumble.st.phase==="wobble"'));
 ok('台面已画出翁(non-transparent)',await ev('cv.getContext("2d").getImageData(360,920,1,1).data[3]>0'));
 // 等待自然落袋（最多6秒）
 ok('第一只自然落袋',await waitAim(70),await ev('JSON.stringify(__tumble.stats())'));
 ok('落袋分>0',await ev('__tumble.stats().banked>0'));
 // 偏心放第二只 + 真扶正（反向拖）
 await mouse('mouseMoved',ctr.x+42,ctr.y);await mouse('mousePressed',ctr.x+42,ctr.y);await mouse('mouseReleased',ctr.x+42,ctr.y);await sleep(100);
 ok('第二只放下',await ev('__tumble.st.dolls.length===2'));
 const omBefore=await ev('__tumble.st.dolls[1].omega');
 await mouse('mouseMoved',ctr.x+40,ctr.y-30);await mouse('mousePressed',ctr.x+40,ctr.y-30);
 for(let i=1;i<=5;i++){await mouse('mouseMoved',ctr.x+40-i*8,ctr.y-30);await sleep(30);}
 await mouse('mouseReleased',ctr.x,ctr.y-30);await sleep(80);
 const omAfter=await ev('__tumble.st.dolls[1].omega');
 ok('真拖扶正改变角速度',Math.abs(omAfter-omBefore)>0.01,'before='+omBefore.toFixed(3)+' after='+omAfter.toFixed(3));
 ok('扶正计数已记录',await ev('__tumble.stats().nudges>0'));
 // 等扶正后的第二只落袋再收工
 ok('扶正后第二只落袋',await waitAim(75),await ev('JSON.stringify(__tumble.stats())'));
 // 静音 + 图鉴（结算遮罩前）
 const m=await center('#btnMute');await click(m.x,m.y);await sleep(80);
 ok('静音同步 BGM',await ev('BGM.state().muted===true'));
 await click(m.x,m.y);await sleep(80);
 ok('取消静音恢复 BGM',await ev('BGM.state().muted===false'));
 const k=await center('#btnBook');await click(k.x,k.y);await sleep(80);
 ok('翁谱弹层可开',await ev('document.getElementById("ovBook").style.display==="flex"'));
 ok('五款翁谱齐全',await ev('document.getElementById("tumblerGrid").children.length===5'));
 const back=await center('#btnBookBack');await click(back.x,back.y);await sleep(80);
 ok('翁谱弹层可关',await ev('document.getElementById("ovBook").style.display==="none"'));
 // 见好就收 → 结算
 const cash=await center('#btnCash');await click(cash.x,cash.y);await sleep(500);
 ok('收工进入结算',await ev('__tumble.st.phase==="result"'));
 ok('结算遮罩弹出',await ev('document.getElementById("ovResult").style.display==="flex"'));
 ok('结算有分数',await ev('parseInt(document.getElementById("rScore").textContent)>0'));
 // 移动端：重开 + 真触摸放置
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});await sleep(220);
 ok('移动端舞台缩放',await ev('parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sc"))<.6'));
 const retry=await center('#btnRetry');await click(retry.x,retry.y);await sleep(150);
 ok('移动端重开进入待叠',await ev('__tumble.st.phase==="aim"'));
 const pos=await ev('(()=>{const r=cv.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}})()');
 await mouse('mouseMoved',pos.x,pos.y);await mouse('mousePressed',pos.x,pos.y);await sleep(40);await mouse('mouseReleased',pos.x,pos.y);await sleep(100);
 ok('移动端真实触摸能放下',await ev('__tumble.st.dolls.length===1'));
 // 相机跟随方向回归：越叠越高镜头须上移（camY<0），塔顶留在视野内
 await send('Emulation.setDeviceMetricsOverride',{width:720,height:1160,deviceScaleFactor:1,mobile:false});await sleep(150);
 const camInfo=await ev('(()=>{const S=__tumble;S.resetSave();S.startRound();for(let k=0;k<9;k++){S.placeDoll(360);S.forceSettle();}for(let i=0;i<500;i++)S.step(S.C.DT);const n=S.st.dolls.length;return{camY:S.st.camY,topY:S.C.GROUND-(n-.5)*S.C.DH-S.st.camY,n:n};})()');
 ok('高塔镜头方向正确(camY<0)',camInfo.camY<0,'camY='+camInfo.camY.toFixed(1)+' n='+camInfo.n);
 ok('高塔塔顶留在视野内',camInfo.topY>0&&camInfo.topY<1160,'topY='+camInfo.topY.toFixed(1));
 // auto
 await send('Emulation.setDeviceMetricsOverride',{width:720,height:1160,deviceScaleFactor:1,mobile:false});await send('Page.navigate',{url:PAGE+'?auto=1'});await sleep(900);
 ok('auto 隐藏遮罩',await ev('getComputedStyle(document.getElementById("ovStart")).display==="none"'));
 ok('auto 冻结有塔',await ev('__tumble.st.autoFreeze&&__tumble.st.dolls.length>=4'));
 ok('auto 台面像素非透明',await ev('cv.getContext("2d").getImageData(360,920,1,1).data[3]>0'));
 const errs=events.filter(e=>e.method==='Runtime.exceptionThrown'||(e.method==='Log.entryAdded'&&e.params.entry.level==='error'));
 ok('桌面移动全程零异常',errs.length===0,'count='+errs.length+(errs.length?JSON.stringify(errs[0]).slice(0,180):''));
 console.log('\n========= 真浏览器：'+pass+' 通过 / '+fail+' 失败 =========');ws.close();proc.kill();process.exit(fail?1:0);
})().catch(e=>{console.error('FATAL',e);process.exit(3);});
