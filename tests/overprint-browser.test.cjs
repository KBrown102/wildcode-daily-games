// 473 套印 · 真浏览器 CDP 专项（真实DOM开局 + 真刷墨/对位/拓印 + 揭纸）
'use strict';
const {spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
const ROOT=path.resolve(__dirname,'..'),PAGE='file:///'+path.join(ROOT,'games', '473-overprint','index.html').replace(/\\/g,'/');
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
 const exe=chrome();if(!exe)throw Error('无 Chrome');const port=9910+Math.floor(Math.random()*120);
 const proc=spawn(exe,['--headless=new','--remote-debugging-port='+port,'--user-data-dir='+path.join(os.tmpdir(),'cdp-print-'+port),'--allow-file-access-from-files','--disable-gpu','--no-first-run','--window-size=720,1160'],{stdio:'ignore'});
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
 // 宣纸归一化坐标 → 屏幕坐标（画布 720×1160；纸 PX112 PY322 PW496 PH496）
 const paper=async()=>ev(`(()=>{const r=cv.getBoundingClientRect(),sx=r.width/720,sy=r.height/1160;return{l:r.left,t:r.top,sx,sy}})()`);
 const pxy=async(p,q)=>{const b=await paper();return{x:b.l+(112+p*496)*b.sx,y:b.t+(322+q*496)*b.sy};};
 const dragRect=async(cells)=>{ // cells: [[nx,ny],...] 逐点按住拖过
   const pts=[];for(const c of cells)pts.push(await pxy(c[0],c[1]));
   await mouse('mouseMoved',pts[0].x,pts[0].y);await mouse('mousePressed',pts[0].x,pts[0].y);
   for(const q of pts.slice(1)){await mouse('mouseMoved',q.x,q.y);await sleep(6);}
   await mouse('mouseReleased',pts[pts.length-1].x,pts[pts.length-1].y);
 };
 const sweepCells=()=>{const a=[];for(let y=0;y<16;y++)for(let x=0;x<16;x++){const row=x; a.push([ (x+0.5)/16, (y+0.5)/16 ]);}return a;};
 await send('Runtime.enable');await send('Page.enable');await send('Log.enable');await send('Emulation.setDeviceMetricsOverride',{width:720,height:1160,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url:PAGE});await sleep(1500);
 ok('游戏钩子加载',await ev('!!window.__print'));
 ok('Canvas backing 正确',await ev('cv.width===720&&cv.height===1160'));
 ok('共享 BGM 加载',await ev('!!window.BGM'));
 ok('开局 ready',await ev('__print.st.phase==="ready"'));
 // 真点开始
 const b=await center('#btnStart');await click(b.x,b.y);await sleep(180);
 ok('真点开始遮罩消失',await ev('document.getElementById("ovStart").style.display==="none"'));
 ok('HUD 真显示',await ev('document.getElementById("hud").classList.contains("on")'));
 const cvp=await pxy(0.5,0.5);
 ok('宣纸指针可达',await ev(`document.elementFromPoint(${cvp.x},${cvp.y}).id==="cv"`),await ev(`document.elementFromPoint(${cvp.x},${cvp.y}).id`));
 ok('点击后进入刷墨',await ev('__print.st.phase==="ink"'));
 // 真实刷墨：横向蛇形扫过整张宣纸
 for(let y=0;y<16;y++){const row=[];for(let x=0;x<16;x++)row.push([(x+0.5)/16,(y+0.5)/16]);if(y%2)row.reverse();await dragRect(row);}
 const ink=await ev('__print.inkCov()');
 ok('真刷墨覆盖可控',ink>0.5,'ink='+ink.toFixed(3));
 const main=await center('#btnMain');await click(main.x,main.y);await sleep(140);
 ok('真按钮覆纸进入对位',await ev('__print.st.phase==="align"'));
 // 真实拖拽对位：先把十字拖偏，再拖回中心附近
 const c0=await pxy(0.5,0.5),c1=await pxy(0.62,0.58);
 await mouse('mouseMoved',c0.x,c0.y);await mouse('mousePressed',c0.x,c0.y);
 await mouse('mouseMoved',c1.x,c1.y);await sleep(40);await mouse('mouseReleased',c1.x,c1.y);
 ok('真拖拽建立对位',await ev('__print.st.cur.aligned===true'));
 // 读当前偏移，反向拖回中心（模拟玩家看着十字对齐）
 const off=await ev('({x:__print.st.cur.off.x,y:__print.st.cur.off.y})');
 const c2=await pxy(0.5,0.5),c3=await pxy(0.5-off.x,0.5-off.y);
 await mouse('mouseMoved',c2.x,c2.y);await mouse('mousePressed',c2.x,c2.y);
 await mouse('mouseMoved',c3.x,c3.y);await sleep(40);await mouse('mouseReleased',c3.x,c3.y);
 ok('对位可得较高分',await ev('__print.alignScore()>0.5'),'align='+await ev('__print.alignScore().toFixed(2)')+' off='+JSON.stringify(off));
 await click(main.x,main.y);await sleep(140);
 ok('真按钮落刷进入拓印',await ev('__print.st.phase==="rub"'));
 for(let y=0;y<16;y++){const row=[];for(let x=0;x<16;x++)row.push([(x+0.5)/16,(y+0.5)/16]);if(y%2)row.reverse();await dragRect(row);}
 ok('真拓印覆盖可控',await ev('__print.rubCov()>0.5'));
 const pl=await ev('__print.st.pl');
 await click(main.x,main.y);await sleep(200);
 ok('真揭纸进入下一版',await ev('__print.st.pl==='+(pl+1)));
 ok('揭纸后可见已印层',await ev('__print.st.printed.length>=1'));
 // 静音联动（结算前验证）
 const m=await center('#btnMute');await click(m.x,m.y);await sleep(80);
 ok('静音同步 BGM',await ev('BGM.state().muted===true'));
 await click(m.x,m.y);await sleep(80);
 ok('取消静音恢复 BGM',await ev('BGM.state().muted===false'));
 // 画谱弹层
 const k=await center('#btnBook');await click(k.x,k.y);await sleep(80);
 ok('画谱弹层可开',await ev('document.getElementById("ovBook").style.display==="flex"'));
 ok('五幅画谱齐全',await ev('document.getElementById("designGrid").children.length===5'));
 await click((await center('#btnBookBack')).x,(await center('#btnBookBack')).y);await sleep(80);
 ok('画谱弹层可关',await ev('document.getElementById("ovBook").style.display==="none"'));
 // 完成剩余版触发结算（用内部钩子加速，但开局链路已真机验证）
 await ev(`(function(){for(let guard=0;guard<10&&__print.st.phase!=='result';guard++){if(__print.st.phase==='ink'){for(let y=0;y<24;y++)for(let x=0;x<24;x++)__print.brushAt((x+.5)/24,(y+.5)/24);__print.advance();}else if(__print.st.phase==='align'){__print.moveAlign(.01,0);__print.setOffset(0,0);__print.advance();}else if(__print.st.phase==='rub'){for(let y=0;y<24;y++)for(let x=0;x<24;x++)__print.brushAt((x+.5)/24,(y+.5)/24);__print.advance();}}})()`);await sleep(400);
 ok('结算自动弹出',await ev('document.getElementById("ovResult").style.display==="flex"'));
 ok('结算有总分',await ev('parseInt(document.getElementById("rScore").textContent)>0'));
 // 移动端
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});await sleep(220);
 ok('移动端舞台缩放',await ev('parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sc"))<.6'));
 const r=await center('#btnNext');await click(r.x,r.y);await sleep(150);
 ok('移动端重开进入刷墨',await ev('__print.st.phase==="ink"'));
 const mp=await pxy(0.3,0.3),mq=await pxy(0.7,0.5);
 await mouse('mouseMoved',mp.x,mp.y);await mouse('mousePressed',mp.x,mp.y);
 await mouse('mouseMoved',mq.x,mq.y);await sleep(40);await mouse('mouseReleased',mq.x,mq.y);
 ok('移动端真实触摸能刷墨',await ev('__print.inkCov()>0'));
 // auto
 await send('Emulation.setDeviceMetricsOverride',{width:720,height:1160,deviceScaleFactor:1,mobile:false});await send('Page.navigate',{url:PAGE+'?auto=1'});await sleep(900);
 ok('auto 隐藏遮罩',await ev('getComputedStyle(document.getElementById("ovStart")).display==="none"'));
 ok('auto 冻结有效画面',await ev('__print.st.autoFreeze&&__print.st.printed.length===5'));
 ok('auto 台面像素非透明',await ev('cv.getContext("2d").getImageData(360,500,1,1).data[3]>0'));
 const errs=events.filter(e=>e.method==='Runtime.exceptionThrown'||(e.method==='Log.entryAdded'&&e.params.entry.level==='error'));
 ok('桌面移动全程零异常',errs.length===0,'count='+errs.length+(errs.length?JSON.stringify(errs[0]).slice(0,180):''));
 console.log('\n========= 真浏览器：'+pass+' 通过 / '+fail+' 失败 =========');ws.close();proc.kill();process.exit(fail?1:0);
})().catch(e=>{console.error('FATAL',e);process.exit(3);});
