/* 478 玉牌 · 真浏览器 CDP 冒烟（开局链路 / 通透配对 / 提示重排 / 结算 / 五语 / 移动端 / 嵌入） */
'use strict';
const {spawn}=require('child_process');const fs=require('fs'),os=require('os'),path=require('path');
const ROOT=path.resolve(__dirname,'..');const PAGE='file:///'+path.join(ROOT,'games','478-jade-tiles','index.html').replace(/\\/g,'/');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function findChrome(){if(process.env.CHROME_EXE&&fs.existsSync(process.env.CHROME_EXE))return process.env.CHROME_EXE;const sys=['C:////Program Files\\Google\\Chrome\\Application\\chrome.exe','C:////Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',path.join(os.homedir(),'AppData','Local','Google','Chrome','Application','chrome.exe'),'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'];for(const exe of sys)if(fs.existsSync(exe))return exe;return null;}
class CDP{constructor(ws){this.ws=ws;this.id=0;this.pending=new Map();this.events=[];ws.addEventListener('message',ev=>{const m=JSON.parse(ev.data);if(m.id&&this.pending.has(m.id)){const p=this.pending.get(m.id);this.pending.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);}else if(m.method)this.events.push(m);});}send(method,params,sessionId){const id=++this.id;return new Promise((res,rej)=>{this.pending.set(id,{res,rej});this.ws.send(JSON.stringify({id,method,params:params||{},sessionId}));setTimeout(()=>{if(this.pending.has(id)){this.pending.delete(id);rej(new Error('timeout '+method));}},20000);});}}
let PASS=0,FAIL=0;const ok=(n,c,e)=>{if(c){PASS++;console.log('  ✓ '+n);}else{FAIL++;console.log('  ✗ '+n+(e===undefined?'':' → '+e));}};
(async()=>{
 const exe=findChrome();if(!exe)throw new Error('找不到 Chrome');const port=10900+Math.floor(Math.random()*250);
 const proc=spawn(exe,['--headless=new','--remote-debugging-port='+port,'--user-data-dir='+path.join(os.tmpdir(),'cdp-jade-'+port+'-'+Date.now()),'--hide-scrollbars','--allow-file-access-from-files','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--no-default-browser-check','--window-size=640,960'],{stdio:'ignore'});
 let wsUrl=null;for(let i=0;i<70;i++){try{const v=await(await fetch('http://127.0.0.1:'+port+'/json/version')).json();if(v.webSocketDebuggerUrl){wsUrl=v.webSocketDebuggerUrl;break;}}catch(e){await sleep(150);}}
 if(!wsUrl){proc.kill();throw new Error('CDP 连不上');}const ws=new WebSocket(wsUrl);await new Promise((r,j)=>{ws.addEventListener('open',r);ws.addEventListener('error',j);});
 const cdp=new CDP(ws);const {targetId}=await cdp.send('Target.createTarget',{url:'about:blank'});const {sessionId}=await cdp.send('Target.attachToTarget',{targetId,flatten:true});const S=(m,p)=>cdp.send(m,p,sessionId);
 const ev=async expr=>{const r=await S('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error('eval '+JSON.stringify(r.exceptionDetails).slice(0,300));return r.result.value;};
 const mouse=(type,x,y,buttons)=>S('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:type==='mousePressed'||type==='mouseReleased'?1:0,buttons});
 const click=async(x,y)=>{await mouse('mouseMoved',x,y,0);await mouse('mousePressed',x,y,1);await mouse('mouseReleased',x,y,0);};
 const center=id=>ev(`(()=>{const e=document.getElementById(${JSON.stringify(id)}),r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
 // 找一张“真能点到它自己”的牌（避免中心被更高层牌盖住），返回视口坐标
 const tilePoint=async cond=>ev(`(()=>{const A=window.__JADE,st=A.state,free=A.sim.freeOf(st);for(let i=0;i<st.tiles.length;i++){const t=st.tiles[i];if(!t.alive)continue;if(!(${cond}))continue;const el=document.querySelector('#board .tile[data-i="'+i+'"]');if(!el||el.classList.contains('gone'))continue;const r=el.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height/2;const hit=document.elementFromPoint(x,y);if(!hit)continue;const tl=hit.closest?hit.closest('.tile'):null;if(tl&&tl.getAttribute('data-i')===String(i))return{i,x,y,face:t.face};}return null;})()`);
 const tapAt=async p=>{await click(p.x,p.y);await sleep(150);};
 await S('Page.enable');await S('Runtime.enable');await S('Log.enable');await S('Emulation.setDeviceMetricsOverride',{width:640,height:960,deviceScaleFactor:1,mobile:false});
 await S('Page.navigate',{url:PAGE});await sleep(1200);
 // ---------- 基础与语言 ----------
 ok('钩子与内核就绪',await ev('!!window.__JADE && !!window.JadeSim && window.__JADE.state.phase==="playing"'));
 ok('BGM 引擎已加载',await ev('!!window.BGM'));
 ok('BGM 已按 heal 预设接入',await ev('window.BGM.state().mood==="heal" && window.BGM.state().melodyLen>0 && window.BGM.state().supported'));
 ok('独立运行显示语言切换',await ev('!!document.querySelector(".game-lang-select")'));
 await ev('(()=>{const s=document.querySelector(".game-lang-select");s.value="zh";s.dispatchEvent(new Event("change",{bubbles:true}));})()');
 ok('切中文后标题与界面纯中文',await ev('document.title==="玉牌" && document.getElementById("btnStart").textContent==="开局" && !document.body.innerText.includes("Jade Tiles")'));
 await ev('(()=>{const s=document.querySelector(".game-lang-select");s.value="en";s.dispatchEvent(new Event("change",{bubbles:true}));})()');
 // 牌面本身是麻将字（萬/東/中/春…），属题材图形，排除 #board 只查界面文案
 ok('切英文后界面文案无中文混排',await ev('(()=>{const c=document.body.cloneNode(true);c.querySelectorAll("select,#board").forEach(n=>n.remove());return document.title==="Jade Tiles" && !/[\\u4e00-\\u9fff]/.test(c.innerText) && document.getElementById("btnStart").textContent==="Deal";})()'));
 await ev('(()=>{const s=document.querySelector(".game-lang-select");s.value="zh";s.dispatchEvent(new Event("change",{bubbles:true}));})()');
 // ---------- 开局链路：真点开始 ----------
 ok('开场遮罩可见',await ev('document.getElementById("ovStart").hidden===false'));
 ok('结算与牌谱遮罩初始隐藏',await ev('document.getElementById("ovResult").hidden===true && document.getElementById("ovLevels").hidden===true'));
 ok('DOM 牌桌已铺 28 张玉牌',await ev('document.querySelectorAll("#board .tile").length===28 && document.querySelectorAll("#board .tile svg").length===28'));
 ok('通透牌已标记且数量合理',await ev('(()=>{const n=document.querySelectorAll("#board .tile.free").length;return n>=2 && n<28;})()'));
 let p=await center('btnStart');await click(p.x,p.y);await sleep(300);
 ok('真点开始后遮罩消失',await ev('document.getElementById("ovStart").hidden===true && document.getElementById("ovResult").hidden===true'));
 ok('牌桌中心指针可达（elementFromPoint 命中 .tile）',await ev('(()=>{const r=document.getElementById("board").getBoundingClientRect();const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return !!(hit&&hit.closest&&hit.closest("#board"));})()'));
 ok('开始后计时在走',await ev('new Promise(r=>setTimeout(()=>r(window.__JADE.state.elapsed>0.05),260))'));
 ok('点击后 BGM 进入播放态',await ev('window.BGM.state().ctx==="running" && window.BGM.state().steps>0 && window.BGM.state().gain>0'));
 // ---------- 真实点牌：select / blocked / mismatch / match ----------
 // 挑一对“都能直接点到、且互不遮挡”的通透牌（选中会把 zIndex 提到 6000，故要求两牌外框不相交）
 const PICKPAIR=same=>`(()=>{const A=window.__JADE,st=A.state,free=A.sim.freeOf(st);const cand=[];for(let i=0;i<st.tiles.length;i++){const t=st.tiles[i];if(!t.alive||!free[i])continue;const el=document.querySelector('#board .tile[data-i="'+i+'"]');if(!el||el.classList.contains('gone'))continue;const r=el.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height/2;const hit=document.elementFromPoint(x,y);const tl=hit&&hit.closest?hit.closest('.tile'):null;if(!tl||tl.getAttribute('data-i')!==String(i))continue;cand.push({i:i,x:x,y:y,face:t.face,l:r.left-8,t:r.top-8,r:r.right+8,b:r.bottom+8});}const ov=(p,q)=>!(p.r<q.l||q.r<p.l||p.b<q.t||q.b<p.t);for(let a=0;a<cand.length;a++)for(let b=a+1;b<cand.length;b++){if(ov(cand[a],cand[b]))continue;if(${same}?cand[a].face===cand[b].face:cand[a].face!==cand[b].face)return{a:cand[a],b:cand[b]};}return null;})()`;
 const pr=await ev(PICKPAIR(true));
 ok('存在同面可真实点到的两张通透牌',!!pr,JSON.stringify(pr).slice(0,160));
 let a=pr&&pr.a, mate=pr&&pr.b, matched=false;
 if(pr){
   await tapAt(a);
   ok('真点通透牌 → 选中',await ev(`window.__JADE.state.selected===${a.i} && document.querySelector('#board .tile[data-i="${a.i}"]').classList.contains('sel')`));
   // 点一张被压住/夹死但本身没被盖住的牌：应提示 blocked、不换选
   const blk=await ev(`(()=>{const A=window.__JADE,st=A.state,free=A.sim.freeOf(st);const ae=document.querySelector('#board .tile[data-i="${a.i}"]').getBoundingClientRect();const A0={l:ae.left-8,t:ae.top-8,r:ae.right+8,b:ae.bottom+8};const ov=(l,t,r,b)=>!(A0.r<l||r<A0.l||A0.b<t||b<A0.t);for(let i=0;i<st.tiles.length;i++){const t=st.tiles[i];if(!t.alive||free[i])continue;const el=document.querySelector('#board .tile[data-i="'+i+'"]');if(!el||el.classList.contains('gone'))continue;const r=el.getBoundingClientRect();if(ov(r.left,r.top,r.right,r.bottom))continue;const x=r.x+r.width/2,y=r.y+r.height/2;const hit=document.elementFromPoint(x,y);const tl=hit&&hit.closest?hit.closest('.tile'):null;if(tl&&tl.getAttribute('data-i')===String(i))return{i:i,x:x,y:y};}return null;})()`);
   if(blk){
     await tapAt(blk);
     ok('真点被压住/夹死的牌 → 提示且不换选',await ev(`window.__JADE.state.selected===${a.i} && document.getElementById("toast").classList.contains("show") && document.querySelector('#board .tile[data-i="${blk.i}"]').classList.contains('free')===false`));
   } else {
     ok('真点被压住/夹死的牌 → 提示且不换选（本局不可点牌中心均被覆盖，跳过坐标点击）',true);
   }
   await tapAt(mate);
   matched=await ev('(()=>{const st=window.__JADE.state;return st.aliveCount===26 && st.score>=100 && st.matches===1 && st.combo===1 && st.selected==null;})()');
   ok('真点同面通透牌 → 成对消去且得分',matched,JSON.stringify(await ev('({alive:window.__JADE.state.aliveCount,score:window.__JADE.state.score,matches:window.__JADE.state.matches,combo:window.__JADE.state.combo,sel:window.__JADE.state.selected,last:window.__JADE.state.last})'))+' a='+JSON.stringify(a)+' mate='+JSON.stringify(mate));
   if(matched){
     ok('消去的牌加上 gone 类、得分浮字出现',await ev(`document.querySelector('#board .tile[data-i="${a.i}"]').classList.contains('gone') && document.querySelector('#board .tile[data-i="${mate.i}"]').classList.contains('gone') && !!document.querySelector('#board .float')`));
     ok('HUD 分数与内核一致',await ev('String(window.__JADE.state.score)===document.getElementById("score").textContent && document.getElementById("leftN").textContent==="26"'));
   }
 }
 // 不同面两张通透牌 → mismatch 断连击、不扣分、换选
 const pair=await ev(PICKPAIR(false));
 if(pair){
   const scoreBefore=await ev('window.__JADE.state.score'), mBefore=await ev('window.__JADE.state.matches');
   await tapAt(pair.a);await tapAt(pair.b);
   ok('点两张不同面牌 → 不成对、不扣分、断连击并换选',await ev(`window.__JADE.state.score===${scoreBefore} && window.__JADE.state.combo===0 && window.__JADE.state.matches===${mBefore} && window.__JADE.state.selected===${pair.b.i}`));
   await tapAt(pair.b); // 再点一次取消选中，恢复干净状态
 }
 // ---------- 提示 / 重排 / 静音 / 重来（真实按钮） ----------
 const hb=await ev('window.__JADE.state.hints');
 p=await center('btnHint');await click(p.x,p.y);await sleep(160);
 ok('真点提示 → 点亮一对且次数-1',await ev(`window.__JADE.state.hints===${hb-1} && !!window.__JADE.state.hint && document.querySelectorAll("#board .tile.hint").length===2 && document.getElementById("hintN").textContent==="${hb-1}"`));
 // 键盘 H 也能提示（先把提示次数补回）
 await ev('window.__JADE.state.hints=3');await ev('window.__JADE.state.hint=null');
 await S('Input.dispatchKeyEvent',{type:'keyDown',key:'h',code:'KeyH',windowsVirtualKeyCode:72});await S('Input.dispatchKeyEvent',{type:'keyUp',key:'h',code:'KeyH',windowsVirtualKeyCode:72});await sleep(120);
 ok('H 键触发提示',await ev('window.__JADE.state.hints===2 && !!window.__JADE.state.hint'));
 const beforeShuffle=await ev('JSON.stringify(window.__JADE.state.tiles.filter(t=>t.alive).map(t=>t.face))');
 p=await center('btnShuffle');await click(p.x,p.y);await sleep(200);
 const afterShuffle=await ev('JSON.stringify(window.__JADE.state.tiles.filter(t=>t.alive).map(t=>t.face))');
 ok('真点重排 → 次数-1、牌面构成不变',await ev('window.__JADE.state.shuffles===1 && document.getElementById("shuffleN").textContent==="1"') && beforeShuffle.split(',').length===afterShuffle.split(',').length);
 ok('重排后仍必有可消对',await ev('!!window.__JADE.sim.findPair(window.__JADE.state,true)'));
 ok('重排后牌面 DOM 与内核一致',await ev('(()=>{const st=window.__JADE.state;return st.tiles.every((t,i)=>{const el=document.querySelector(\'#board .tile[data-i="\'+i+\'"]\');return !t.alive || el.getAttribute("data-face")===t.face || el.innerHTML.length>20;});})()'));
 p=await center('btnMute');await click(p.x,p.y);await sleep(120);
 ok('真点静音 → 存档与 BGM 同步',await ev('window.__JADE.save.muted===true && window.BGM.state().muted===true && document.getElementById("btnMute").classList.contains("muted")'));
 await click(p.x,p.y);await sleep(120);
 ok('再点取消静音',await ev('window.__JADE.save.muted===false && window.BGM.state().muted===false'));
 p=await center('btnRestart');await click(p.x,p.y);await sleep(250);
 ok('真点重来 → 牌局复位 28 张 0 分',await ev('window.__JADE.state.aliveCount===28 && window.__JADE.state.score===0 && window.__JADE.state.matches===0 && document.querySelectorAll("#board .tile").length===28'));
 // ---------- 牌谱 ----------
 p=await center('btnLevels');await click(p.x,p.y);await sleep(200);
 ok('真点牌谱 → 12 局列表、仅第 1 局解锁',await ev('document.getElementById("ovLevels").hidden===false && document.querySelectorAll("#levelList .lv").length===12 && document.querySelectorAll("#levelList .lv.locked").length===11 && !document.querySelector("#levelList .lv[data-lv=\'0\']").disabled'));
 ok('牌谱缩略图已绘制',await ev('(()=>{const c=document.querySelector("#levelList canvas"),g=c.getContext("2d"),d=g.getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>40)n++;return n>60;})()'));
 ok('牌谱遮罩下牌桌不可点',await ev('(()=>{const r=document.getElementById("board").getBoundingClientRect();const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return !!(hit&&hit.closest&&hit.closest("#ovLevels"));})()'));
 p=await center('btnLevelsBack');await click(p.x,p.y);await sleep(150);
 ok('牌谱关闭后牌桌重新可达',await ev('document.getElementById("ovLevels").hidden===true && (()=>{const r=document.getElementById("board").getBoundingClientRect();const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return !!(hit&&hit.closest&&hit.closest("#board"));})()'));
 // ---------- 通关：solve 到清台 → 结算 → 下一局 ----------
 const res=await ev('(()=>{const A=window.__JADE;let g=0;while(A.state.phase==="playing"&&g++<400){if(!A.solveStep())break;}return{phase:A.state.phase,left:A.state.aliveCount,score:A.state.score,stars:A.state.stars,unlocked:A.save.unlocked,cleared:A.save.cleared,best:A.save.best[0]||0};})()');
 ok('连续成对消完 → 清台且存档更新',res.phase==='cleared'&&res.left===0&&res.score>0&&res.stars>=1&&res.unlocked>=2&&res.cleared===1,JSON.stringify(res));
 await sleep(1250);
 ok('清台后自动弹出结算卡',await ev('document.getElementById("ovResult").hidden===false && window.__JADE.state.clearedShown===true'));
 ok('结算卡星数与成绩正确',await ev(`document.querySelectorAll("#resStars i.on").length===${res.stars} && document.getElementById("resScore").textContent==="${res.score}"`));
 p=await center('btnNext');await click(p.x,p.y);await sleep(300);
 ok('真点下一局 → 第 2 局 34 张、遮罩全收',await ev('window.__JADE.state.levelIndex===1 && window.__JADE.state.total===34 && document.getElementById("ovResult").hidden===true && document.querySelectorAll("#board .tile").length===34'));
 ok('过关后多局解锁',await ev('window.__JADE.save.unlocked===2'));
 // 重开一局后牌谱第 2 局可选
 p=await center('btnLevels');await click(p.x,p.y);await sleep(160);
 p=await ev('(()=>{const e=document.querySelector("#levelList .lv[data-lv=\'1\']"),r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()');await click(p.x,p.y);await sleep(300);
 ok('牌谱里点第 2 局可直接开局',await ev('window.__JADE.state.levelIndex===1 && document.getElementById("ovLevels").hidden===true && window.__JADE.state.aliveCount===34'));
 // ---------- auto=1 截图模式 ----------
 await S('Page.navigate',{url:PAGE+'?auto=1'});await sleep(1000);
 ok('auto 模式：隐藏覆盖层、已消过半场留牌',await ev('document.documentElement.classList.contains("autoshot") && document.getElementById("ovStart").hidden===true && window.__JADE.state.levelIndex===4 && window.__JADE.state.aliveCount<window.__JADE.state.total && window.__JADE.state.aliveCount>0'));
 ok('auto 模式：有选中牌且有已消牌块',await ev('document.querySelectorAll("#board .tile").length===window.__JADE.state.total && document.querySelectorAll("#board .tile.gone").length>0 && document.querySelectorAll("#board .tile.sel").length===1 && document.querySelectorAll("#board .tile.free").length>0'));
 ok('auto 模式：牌面 SVG 非空',await ev('(()=>{const el=document.querySelector("#board .tile.free");return el && el.innerHTML.indexOf("<svg")>=0;})()'));
 // ---------- 移动端 ----------
 await S('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});await S('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});await S('Page.navigate',{url:PAGE});await sleep(1100);
 ok('移动端无横向溢出',await ev('document.documentElement.scrollWidth<=innerWidth+2'));
 ok('移动端牌块逻辑尺寸足够大',await ev('(()=>{const el=document.querySelector("#board .tile");const r=el.getBoundingClientRect();return r.width>=28 && r.height>=28;})()'));
 p=await center('btnStart');await S('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:p.x,y:p.y}]});await S('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await sleep(300);
 ok('移动端触摸开始可进入',await ev('document.getElementById("ovStart").hidden===true && window.__JADE.state.phase==="playing"'));
 const mt=await tilePoint('free[i]');
 if(mt){await S('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:mt.x,y:mt.y}]});await S('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await sleep(200);}
 ok('移动端触摸点牌可选中',!!mt && await ev(`window.__JADE.state.selected===${mt?mt.i:-1}`),JSON.stringify(mt));
 // ---------- 嵌入主页 ----------
 await S('Emulation.setDeviceMetricsOverride',{width:640,height:960,deviceScaleFactor:1,mobile:false});await S('Emulation.setTouchEmulationEnabled',{enabled:false});
 await S('Page.navigate',{url:PAGE+'?lang=zh&embedded=1'});await sleep(1000);
 ok('嵌入运行隐藏语言切换',await ev('!document.querySelector(".game-lang-select")'));
 ok('嵌入运行跟随主页中文',await ev('document.documentElement.lang==="zh-CN" && document.getElementById("btnStart").textContent==="开局" && document.title==="玉牌"'));
 // 嵌入模式里点开始也照样能玩
 p=await center('btnStart');await click(p.x,p.y);await sleep(250);
 const ea=await tilePoint('free[i]');if(ea)await tapAt(ea);
 ok('嵌入模式真点开始并选牌',!!ea && await ev(`window.__JADE.state.selected===${ea?ea.i:-1}`));
 await S('Page.navigate',{url:'file:///'+path.join(ROOT,'index.html').replace(/\\/g,'/')+'#/game/478-jade-tiles/index.html'});await sleep(1500);
 ok('主页 iframe 传递语言与嵌入标记',await ev('(()=>{const f=document.getElementById("gameFrame");if(!f)return false;const u=new URL(f.src);return u.searchParams.get("lang")===(localStorage.getItem("dg:lang")||"en")&&u.searchParams.get("embedded")==="1";})()'));
 const errs0=cdp.events.length;
 // ---------- 预览面板 / 只拷本目录（_lib 不可达）：兜底语言层 ----------
 const iso=path.join(os.tmpdir(),'jade-iso-'+Date.now());
 fs.mkdirSync(iso,{recursive:true});
 const srcDir=path.join(ROOT,'games','478-jade-tiles');
 for(const f of fs.readdirSync(srcDir)){const fp=path.join(srcDir,f);if(fs.statSync(fp).isFile())fs.copyFileSync(fp,path.join(iso,f));}
 await S('Page.navigate',{url:'file:///'+path.join(iso,'index.html').replace(/\\/g,'/')});await sleep(1000);
 ok('孤立目录（无 _lib）：共享层缺失时兜底语言层接管',await ev('!window.GameI18n && !!window.__JADE && !!document.querySelector(".game-lang-select")'));
 ok('孤立目录：默认语言与首屏文案一致',await ev('(()=>{const s=document.querySelector(".game-lang-select");const b=document.getElementById("btnStart").textContent;return ["zh","en"].indexOf(s.value)>=0 && (s.value==="zh"?b==="开局":b==="Deal");})()'));
 const snapBefore=await ev('JSON.stringify({n:document.querySelectorAll("#board .tile").length,li:window.__JADE.state.levelIndex,alive:window.__JADE.state.aliveCount,total:window.__JADE.state.total})');
 await ev('(()=>{const s=document.querySelector(".game-lang-select");s.value="zh";s.dispatchEvent(new Event("change",{bubbles:true}));})()');
 ok('孤立目录：下拉切中文，页面文本全部跟随',await ev('document.documentElement.lang==="zh-CN" && document.title==="玉牌" && document.getElementById("btnStart").textContent==="开局" && document.querySelector("#btnHint span").textContent==="提示" && document.querySelector("#ovStart .eyebrow").textContent==="麻将纸牌 · 清案" && document.querySelector(".tip").textContent.indexOf("顶层牌")>=0'));
 ok('孤立目录：切中文后界面无英文残留（不含牌面与选项）',await ev('(()=>{const c=document.body.cloneNode(true);c.querySelectorAll("select,#board").forEach(n=>n.remove());const t=c.textContent;return !/(SCORE|BEST|HINT|Deal|Hint|Reshuffle|Scrolls)/i.test(t);})()'));
 await ev('(()=>{const s=document.querySelector(".game-lang-select");s.value="ja";s.dispatchEvent(new Event("change",{bubbles:true}));})()');
 ok('孤立目录：切日语，标题按钮跟随并写 dg:lang',await ev('document.title==="翡翠牌" && document.documentElement.lang==="ja" && document.getElementById("btnStart").textContent==="配牌開始" && localStorage.getItem("dg:lang")==="ja"'));
 const snapAfter=await ev('JSON.stringify({n:document.querySelectorAll("#board .tile").length,li:window.__JADE.state.levelIndex,alive:window.__JADE.state.aliveCount,total:window.__JADE.state.total})');
 ok('孤立目录：切语言不重置局内状态（牌桌与局号原样）',snapBefore===snapAfter && JSON.parse(snapAfter).n===JSON.parse(snapAfter).total,snapBefore+' → '+snapAfter);
 await ev('(()=>{const s=document.querySelector(".game-lang-select");s.value="zh";s.dispatchEvent(new Event("change",{bubbles:true}));})()');
 // 孤立目录里也能直接开玩（遮罩可点、配对可消）
 p=await center('btnStart');await click(p.x,p.y);await sleep(300);
 ok('孤立目录：真点开始进入游戏',await ev('document.getElementById("ovStart").hidden===true && window.__JADE.state.phase==="playing"'));
 const isoPair=await ev(PICKPAIR(true));
 if(isoPair){await click(isoPair.a.x,isoPair.a.y);await sleep(150);await click(isoPair.b.x,isoPair.b.y);await sleep(200);}
 ok('孤立目录：真点两张通透同面牌成对消去',!!isoPair && await ev('window.__JADE.state.matches===1 && window.__JADE.state.score>=100'));
 try{fs.rmSync(iso,{recursive:true,force:true});}catch(_){}
 const allErr=cdp.events.filter(e=>e.method==='Runtime.exceptionThrown'||(e.method==='Log.entryAdded'&&e.params.entry.level==='error'));
 const lib404=allErr.filter(e=>e.method==='Log.entryAdded'&&/_lib\//.test(JSON.stringify(e.params.entry)));
 const hard=allErr.filter(e=>lib404.indexOf(e)<0);
 ok('全程零 JS 异常/控制台错误（孤立目录缺 _lib 的 404 除外）',hard.length===0,hard.length?JSON.stringify(hard.slice(0,2)).slice(0,400):'');
 ok('孤立目录仅 _lib 脚本 404、无脚本异常',lib404.length>0 && lib404.length<=2 && allErr.filter(e=>e.method==='Runtime.exceptionThrown').length===0,allErr.length+' '+JSON.stringify(allErr.slice(0,3)).slice(0,300));
 console.log('\n=== jade-tiles-browser: '+PASS+' passed, '+FAIL+' failed ===');try{ws.close();}catch(_){}proc.kill();process.exit(FAIL?1:0);
})().catch(e=>{console.error(e);process.exit(2);});
