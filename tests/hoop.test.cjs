// 470 滚铁环 · Hoop Roll · 无头 harness（真物理内核）
// 用法: node tests/hoop.test.cjs
'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm');
const ROOT=path.join(__dirname,'..');
const FILE=path.join(ROOT,'games', '470-hoop-roll','index.html');
const html=fs.readFileSync(FILE,'utf8');
let pass=0,fail=0;
function T(n,c,e){ if(c){pass++;console.log('  ✓ '+n+(e?'  '+e:''));}else{fail++;console.log('  ✗ '+n+(e?'  '+e:''));} }

/* 主脚本 */
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const mainCode=scripts.find(s=>s.indexOf('window.__hoop')!==-1);
T('主脚本可提取',!!mainCode);
T('接共享 BGM',html.indexOf('../_lib/bgm.js')!==-1);
T('静音联动 BGM.setMuted',html.indexOf('BGM.setMuted')!==-1);
T('BGM 用 heal',html.indexOf("BGM.play('heal'")!==-1);
T('支持 auto=1',html.indexOf('auto=1')!==-1);
T('autoshot 隐藏遮罩',/html\.autoshot \.overlay\{display:none!important;?\}/.test(html));

function makeCtxStub(){
  const noop=()=>{};
  return new Proxy({canvas:{},createLinearGradient:()=>({addColorStop:noop}),
    createRadialGradient:()=>({addColorStop:noop}),measureText:()=>({width:10})},
    {get(t,k){if(k in t)return t[k];return noop;},set(){return true;}});
}
function newHarness(search){
  const elements={};
  function el(id){
    if(id==='cv')return elements.cv||(elements.cv={width:0,height:0,style:{},getContext:()=>makeCtxStub(),
      addEventListener:()=>{},setPointerCapture:()=>{},releasePointerCapture:()=>{},
      getBoundingClientRect:()=>({left:0,top:0,width:720,height:1160})});
    if(!elements[id])elements[id]={id,style:{},textContent:'',innerHTML:'',disabled:false,
      classList:{add:()=>{},remove:()=>{},contains:()=>false},addEventListener:()=>{},
      appendChild:()=>{},setAttribute:()=>{},getAttribute:()=>''};
    return elements[id];
  }
  const store={};
  const sb={console,Math,JSON,Date,performance:{now:()=>Date.now()},setTimeout,clearTimeout,
    location:{search:search||''},localStorage:{getItem:k=>store[k]!==undefined?store[k]:null,
      setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}},
    document:{getElementById:el,createElement:()=>({style:{},classList:{add:()=>{}},innerHTML:''}),
      querySelectorAll:()=>[],documentElement:{classList:{add:()=>{}},style:{setProperty:()=>{}}},addEventListener:()=>{}},
    window:null,addEventListener:()=>{},requestAnimationFrame:()=>0,devicePixelRatio:1,
    innerWidth:720,innerHeight:1160,navigator:{userActivation:{hasBeenActive:true}}};
  sb.window=sb; sb.AudioContext=undefined; sb.webkitAudioContext=undefined;
  let err=null; try{new vm.Script(mainCode,{filename:'470-main.js'});}catch(e){err=e;}
  if(err)return{error:err};
  try{vm.createContext(sb);vm.runInContext(mainCode,sb,{filename:'470-main.js'});}catch(e){return{error:e};}
  return{S:sb.window.__hoop,sb:sb};
}
const H=newHarness('');
T('语法 + 桩环境加载零异常',!H.error,H.error?H.error.message:'');
if(H.error){console.log('FAILED',fail,'PASSED',pass);process.exit(1);}
const S=H.S,C=S.CONST;
function step(n){for(let i=0;i<n;i++)S.stepPhysics(C.DT);}
function fresh(){S.resetSave();S.startRound();}

/* ========== 组1：noop 恒 0 ========== */
console.log('\n[组1] noop 恒 0 / 不推不动');
fresh();step(120*30);
let s=S.stats();
T('开局不推→phase仍ready',s.phase==='ready','phase='+s.phase);
T('不推位移恒0',s.x===0&&s.meters===0,'x='+s.x);
T('不推分数恒0',s.score===0);
T('不推铜钱恒0',s.coin===0);
// 推几步后松手不操作：环因阻力会滑行但会慢下来最终倒——但松手前的位移是玩家操作的 legit 结果
T('critSpeed 竹篾环合理',C.critSpeed(0.82)>150&&C.critSpeed(0.82)<400,'crit='+C.critSpeed(0.82).toFixed(0));
T('critSpeed 玄铁环更低(更稳)',C.critSpeed(1.55)<C.critSpeed(0.82),'fei='+C.critSpeed(1.55).toFixed(0)+' zhu='+C.critSpeed(0.82).toFixed(0));

/* ========== 组2：推起来越滚越稳（核心现象） ========== */
console.log('\n[组2] 越滚越稳：高速能压住倾斜');
fresh();S.push(true);step(120*3);
s=S.stats();
T('推3秒速度显著上升',s.v>300,'v='+s.v.toFixed(0));
T('达到 run 阶段',s.phase==='run');
// 高速时给一个压弯输入，看 lean 是否被稳住（不会瞬间发散）
const vHigh=s.v; S.setInput(1); step(120*0.8); S.setInput(0);
s=S.stats();
T('高速压弯不立刻倒',s.phase==='run','lean='+s.lean.toFixed(3));
T('压弯产生横移',Math.abs(s.lane)>5,'lane='+s.lane.toFixed(1));
T('高速 lean 被稳在阈值内',Math.abs(s.lean)<C.LEAN_FALL,'lean='+s.lean.toFixed(3));

/* ========== 组3：慢下来会倒（核心现象） ========== */
console.log('\n[组3] 慢了会倒：低速时陀螺压不住微扰');
fresh();S.push(true);step(120*2);S.push(false);
// 松手后阻力让速度衰减，最终应倒下
let fellAt=-1;
for(let i=0;i<120*40;i++){ step(1); if(S.st.phase==='fallen'){fellAt=i/120;break;} }
s=S.stats();
T('松手后最终倒下',s.phase==='fallen','t='+fellAt.toFixed(1)+'s');
T('倒下后不再前进',(()=>{const x0=S.st.x;step(120);return S.st.x===x0;})());

/* ========== 组4：好环更稳（图鉴真改物理） ========== */
console.log('\n[组4] 五款环真改手感');
T('共五款环',S.HOOPS.length===5);
T('解锁阈值递增',S.HOOPS.every((h,i)=>i===0||h.need>S.HOOPS[i-1].need));
T('好环 stab 递增',S.HOOPS[4].stab>S.HOOPS[0].stab);
T('好环 push 递减(更费劲)',S.HOOPS[4].push<S.HOOPS[0].push);
// 同操作时间，竹篾加速快于玄铁
S.resetSave();S.setHoop(0);S.startRound();S.push(true);step(120*1.5);const vBamboo=S.st.v;
S.resetSave();S.setHoop(4);S.startRound();S.push(true);step(120*1.5);const vIron=S.st.v;
T('竹篾比玄铁加速快',vBamboo>vIron,'bamboo='+vBamboo.toFixed(0)+' iron='+vIron.toFixed(0));

/* ========== 组5：碰撞与计分 ========== */
console.log('\n[组5] 碰撞 / 铜钱 / 计分');
fresh();
S.st.v=420;S.st.phase='run';S.st.pushing=true;
// 把第一个 coin 事件放到近处、对准 lane
S.st.events=[{x:60,lane:0,type:'coin',done:false}];
step(120);
s=S.stats();
T('吃到铜钱',s.coin===1,'coin='+s.coin);
T('铜钱加分(+25)',s.score>=25,'score='+s.score);
T('事件标记 done 防重复',S.st.events[0].done===true);
const coinAfter=S.st.coin;step(120*2);
T('同一铜钱不重复计',S.st.coin===coinAfter);
// 石头碰撞掉速
S.st.events=[{x:S.st.x+40,lane:0,type:'rock',done:false}];S.st.lane=0;S.st.lean=0;S.st.leanV=0;
const vBefore=S.st.v;step(120);
T('撞石头掉速',S.st.v<vBefore,'before='+vBefore.toFixed(0)+' after='+S.st.v.toFixed(0));

/* ========== 组6：边界 / 结算 / 存档 ========== */
console.log('\n[组6] 边界 / 结算 / 图鉴解锁');
fresh();S.push(true);step(120*2);
const laneBefore=S.st.lane;S.setInput(1);step(120*8);
T('横移不超路面边界',Math.abs(S.st.lane)<=C.LANE_MAX+0.01,'lane='+S.st.lane.toFixed(1));
S.finishRound();
T('主动结算→over',S.st.phase==='over');
T('结算累计 total>0',S.save.total>0,'total='+S.save.total);
// 累计米数解锁图鉴
S.resetSave();S.setTotal(2100);
T('累计2100解锁铁环(need900)',S.save.book[2]===true);
T('未达玄铁环仍锁',S.save.book[4]===false);

/* ========== 组7：物理不变量 ========== */
console.log('\n[组7] 物理不变量（有限值）');
fresh();S.push(true);
for(let i=0;i<6000;i++){
  S.stepPhysics(C.DT);
  if(!isFinite(S.st.v)||!isFinite(S.st.lean)||!isFinite(S.st.lane)||!isFinite(S.st.x))break;
}
T('长跑后 v 有限',isFinite(S.st.v),'v='+S.st.v.toFixed(1));
T('长跑后 lean 有限',isFinite(S.st.lean));
T('长跑后 x 有限',isFinite(S.st.x));
T('速度非负',S.st.v>=0);

/* ========== 组8：auto 截图模式 ========== */
console.log('\n[组8] auto 截图模式');
const A=newHarness('?auto=1');
T('auto 加载零异常',!A.error,A.error?A.error.message:'');
if(!A.error){
  const AS=A.S;
  T('auto 已冻结',AS.st.autoFreeze===true);
  T('auto 滚出了距离(非空场)',AS.st.x>300,'x='+AS.st.x.toFixed(0));
  T('auto 有速度',AS.st.v>0,'v='+AS.st.v.toFixed(0));
}

console.log('\n========= 结果：'+pass+' 通过 / '+fail+' 失败 =========');
process.exit(fail===0?0:1);
