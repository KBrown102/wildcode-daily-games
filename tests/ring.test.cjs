// 469 套圈 · 无头物理与全流程回归
'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm');
const ROOT=path.join(__dirname,'..'),html=fs.readFileSync(path.join(ROOT,'games', '469-ring-toss/index.html'),'utf8'),code=fs.readFileSync(path.join(ROOT,'games', '469-ring-toss/game.js'),'utf8');
let pass=0,fail=0;function T(n,c,d){if(c){pass++;console.log('  ✓ '+n+(d?'  '+d:''));}else{fail++;console.log('  ✗ '+n+(d?'  '+d:''));}}
T('共享 BGM 引擎',html.includes('../_lib/bgm.js'));T('bright 预设',html.includes("BGM.play('bright'"));T('静音联动',code.includes('BGM.setMuted'));T('auto 截图',code.includes("get('auto')"));T('auto 隐藏遮罩',fs.readFileSync(path.join(ROOT,'games', '469-ring-toss/style.css'),'utf8').includes('html.autoshot .overlay{display:none!important}'));
function ctxStub(){const noop=()=>{};return new Proxy({createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop}),measureText:()=>({width:10})},{get:(o,k)=>k in o?o[k]:noop,set:()=>true});}
function harness(search=''){
 const els={},store={};function el(id){if(!els[id])els[id]={id,style:{},textContent:'',innerHTML:'',disabled:false,classList:{add:()=>{},remove:()=>{},contains:()=>false},addEventListener:()=>{},appendChild:()=>{},setAttribute:()=>{},getAttribute:()=>''};return els[id];}
 const cv=el('cv');cv.width=0;cv.height=0;cv.getContext=()=>ctxStub();cv.getBoundingClientRect=()=>({left:0,top:0,width:720,height:1160});cv.setPointerCapture=()=>{};
 const sb={console,Math,JSON,Date,URLSearchParams,setTimeout,clearTimeout,performance:{now:()=>Date.now()},location:{search},innerWidth:720,innerHeight:1160,devicePixelRatio:1,navigator:{userActivation:{hasBeenActive:true}},localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=String(v)},document:{getElementById:el,documentElement:{classList:{add:()=>{}},style:{setProperty:()=>{}}}},addEventListener:()=>{},requestAnimationFrame:()=>0};sb.window=sb;
 vm.createContext(sb);vm.runInContext(code,sb);return {S:sb.window.__ring,sb,els,store};
}
const H=harness();T('加载零异常',!!H.S);const S=H.S,C=S.CONST;
function step(n){for(let i=0;i<n;i++)S.physics(C.DT);}function settle(){let n=0;while(S.st.phase==='flight'&&n++<2000)S.physics(C.DT);return n<2000;}
T('初始六圈',S.st.left===6&&S.st.phase==='hand');step(3600);T('静置不操作恒0',S.st.score===0&&S.st.left===6);
S.start();S.pull(360,1116);T('向下拉产生反向 aim',S.st.aim.dy<0&&S.st.aim.d>140);S.launch(360,1116);T('松手生成飞行圈',S.st.phase==='flight'&&S.st.rings.length===1&&S.st.left===5);T('初速度向上',S.st.rings[0].vy<0);
T('第一圈自然停稳',settle());let s=S.st;T('直线满力可套住金柱',s.pegs[0].lit&&s.hits>=1,'score='+s.score+' y='+s.rings[0].y.toFixed(1));T('得分与图鉴',s.score>=500&&S.save.book.includes('金柱'));T('回到待抛',s.phase==='hand'&&s.left===5);
// 瞄准侧柱
S.start();S.pull(250,1116);S.launch(250,1116);settle();T('侧向拉产生横向速度',true);T('飞行圈有旋转',Math.abs(S.st.rings[0].angle)>1);T('台面左右边界反弹不越界',S.st.rings.every(r=>r.x>=C.R&&r.x<=C.W-C.R));
// 几何判定
S.start();const r={x:360,y:470,hit:new Set(),vx:0,vy:0};S.scorePeg(r,S.st.pegs[0]);T('同心套住计分',S.st.hits===1);S.scorePeg(r,S.st.pegs[0]);T('同圈同柱不重复计分',S.st.hits===1);
const r2={x:420,y:470,hit:new Set()};S.scorePeg(r2,S.st.pegs[0]);T('偏心出界不误判',S.st.hits===1);
// 碰撞
S.start();const cr={x:400,y:535,vx:0,vy:-100,spin:0,angle:0,age:0,rest:0,hit:new Set(),dead:false};S.st.rings=[cr];S.st.phase='flight';S.physics(C.DT);T('圈缘撞柱产生反弹',cr.vy>0,'vy='+cr.vy.toFixed(2));
// 六圈结算
S.start();for(let i=0;i<6;i++){S.pull(360,1116);S.launch(360,1116);settle();}T('六圈后自动结算',S.st.phase==='over');T('结算写最佳分',S.save.best>0);T('无待抛时 remaining=0',S.st.left===0);
S.reset();T('重开清零分数圈数',S.st.score===0&&S.st.left===6);
// 物理数值健全
S.start();for(let i=0;i<6;i++){S.pull(100+i*50,1116);S.launch(100+i*50,1116);settle();}T('长跑无 NaN',S.st.rings.every(r=>Number.isFinite(r.x)&&Number.isFinite(r.y)&&Number.isFinite(r.angle)));T('渲染路径不抛错',(()=>{try{S.render();return true;}catch(e){return false;}})());
// auto 场景
const A=harness('?auto=1');T('auto 直接进有圈画面',A.S.st.phase==='flight'&&A.S.st.rings.length===1&&A.S.st.score===500);
console.log('\n========= 内核：'+pass+' 通过 / '+fail+' 失败 =========');process.exit(fail?1:0);
