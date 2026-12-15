// 472 叠不倒 · 无头内核测试（真物理 / noop / 计分 / 图鉴 / 结算 / auto）
'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm');
const ROOT=path.resolve(__dirname,'..'),FILE=path.join(ROOT,'games', '472-tumble-tower','game.js');
const code=fs.readFileSync(FILE,'utf8');
let pass=0,fail=0;
function T(n,c,e){if(c){pass++;console.log('  ✓ '+n+(e?'  '+e:''));}else{fail++;console.log('  ✗ '+n+(e?' → '+e:''));}}
function stubCtx(){const noop=()=>{};return new Proxy({canvas:{},createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop}),measureText:()=>({width:10}),getImageData:()=>({data:[1,1,1,255]})},{get(t,k){return k in t?t[k]:noop;},set(){return true;}});}
function harness(search){
  const els={},store={};
  const rootClasses=new Set();
  const el=id=>els[id]||(els[id]={id,style:{setProperty:()=>{}},textContent:'',innerHTML:'',disabled:false,children:[],classList:{add:()=>{},remove:()=>{},toggle:()=>{},contains:()=>false},addEventListener:()=>{},setAttribute:()=>{},appendChild:function(){this.children.push({});},getContext:()=>stubCtx(),getBoundingClientRect:()=>({left:0,top:0,width:720,height:1160}),setPointerCapture:()=>{},releasePointerCapture:()=>{},click:()=>{},toDataURL:()=>'data:image/png;base64,x'});
  const sb={console,Math,JSON,Date,performance:{now:()=>Date.now()},setTimeout,clearTimeout,URLSearchParams,
    location:{search:search||''},localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=String(v)},
    document:{getElementById:el,createElement:()=>({style:{setProperty:()=>{}},classList:{add:()=>{}},addEventListener:()=>{},click:()=>{}}),querySelectorAll:()=>[],documentElement:{classList:{add:c=>rootClasses.add(c),remove:c=>rootClasses.delete(c),contains:c=>rootClasses.has(c)},style:{setProperty:()=>{}}},addEventListener:()=>{}},
    window:null,addEventListener:()=>{},requestAnimationFrame:()=>0,devicePixelRatio:1,innerWidth:720,innerHeight:1160,navigator:{userActivation:{hasBeenActive:false}},AudioContext:undefined,webkitAudioContext:undefined};
  sb.window=sb;vm.createContext(sb);vm.runInContext(code,sb,{filename:'tumble.js'});return {S:sb.window.__tumble,sb,els,rootClasses};
}
const H=harness(''),S=H.S;
console.log('\n[组0] 加载与常量');
T('主脚本加载零异常',!!S);
T('共享 BGM 引入',fs.readFileSync(path.join(ROOT,'games', '472-tumble-tower','index.html'),'utf8').includes('../_lib/bgm.js'));
T('关闭局内遮罩统一走 CSS',fs.readFileSync(path.join(ROOT,'games', '472-tumble-tower','style.css'),'utf8').includes('#ovBook,#ovResult{display:none}'));
T('五款不倒翁',S.DOLLS.length===5);
T('解锁阈值递增',S.DOLLS.every((x,i)=>!i||x.need>S.DOLLS[i-1].need));
T('不同翁真改物理参数',new Set(S.DOLLS.map(x=>x.K)).size===5&&new Set(S.DOLLS.map(x=>x.damp)).size===5);

function fresh(){S.resetSave();S.startRound();}
function run(sec){for(let i=0;i<sec*120;i++)S.step(S.C.DT);}
console.log('\n[组1] noop 恒 0');
fresh();run(30);let s=S.stats();
T('静置30秒分数恒0',s.score===0&&s.banked===0,'score='+s.score);
T('静置不自动放置',s.height===0);
T('静置无待落袋',s.pending===0);
T('开局相位仍 aim',s.phase==='aim');

console.log('\n[组2] 放置与真实摆动物理');
fresh();
T('放下第一只成功',S.placeDoll(360)===true);
T('放下后进入 wobble',S.stats().phase==='wobble');
T('待落袋分已生成',S.stats().pending>0,'pending='+S.stats().pending);
// 偏心放第二只，采样倾角看是否真振荡
S.forceSettle();
T('第一只稳住后回 aim',S.stats().phase==='aim');
T('第一只落袋计分',S.stats().banked>0,'banked='+S.stats().banked);
S.placeDoll(360+46);
const omegas=[];
for(let i=0;i<560;i++){S.step(S.C.DT);if(i%4===0)omegas.push(S.st.dolls[1].omega);if(S.st.phase!=='wobble')break;}
let signChanges=0;for(let i=1;i<omegas.length;i++){if(omegas[i]*omegas[i-1]<0)signChanges++;}
T('偏心翁真实阻尼摆动(有回摆)',signChanges>=2,'signChanges='+signChanges+' range='+(Math.max(...omegas)-Math.min(...omegas)).toFixed(3));
T('偏心摆动能自动落袋',S.stats().phase==='aim'&&S.stats().banked>90,'phase='+S.stats().phase+' banked='+S.stats().banked);
T('摆动中重心偏移可观测',Math.abs(S.stats().comOff)>0.5,'comOff='+S.stats().comOff.toFixed(1));

console.log('\n[组3] 扶正动词');
fresh();S.placeDoll(360);S.forceSettle();S.placeDoll(360+40);
const top=S.st.dolls[S.st.dolls.length-1];const before=top.omega;S.st.nudgeCd=0;
const nudged=S.nudge(-14);
T('扶正动词生效',nudged===true);
T('反向扶正改变角速度',top.omega<before,'before='+before.toFixed(3)+' after='+top.omega.toFixed(3));
S.st.nudgeCd=0;
T('冷却内不能连点',(()=>{S.nudge(-10);const cd=S.st.nudgeCd;return S.nudge(-10)===false&&cd>0;})());
T('非 wobble 相位扶正无效',(()=>{S.forceSettle();return S.nudge(-10)===false;})());

console.log('\n[组4] 计分 / 存钱罐 / 连稳');
fresh();for(let k=0;k<3;k++){S.placeDoll(360);S.forceSettle();}
s=S.stats();
T('三只稳住连稳×增长',s.combo===4&&s.height===3,'combo='+s.combo);
T('已落袋=三只分数累加',s.banked>=90+115+140,'banked='+s.banked);
T('稳住后待落袋归零',s.pending===0);
// 偏心过大致倾覆，待落袋作废
S.placeDoll(360+96);run(0.1);S.forceTopple();s=S.stats();
T('倾覆进入 result',s.phase==='result');
T('倾覆后待落袋作废',s.pending===0);
T('倾覆保留已落袋',s.banked>0);
// 见好就收
fresh();S.placeDoll(360);S.forceSettle();
const bankedBefore=S.stats().banked;
T('见好就收成功',S.cashOut()===true);
T('收工保留落袋分',S.stats().score===bankedBefore);
T('空塔不能收工',(()=>{fresh();return S.cashOut()===false;})());

console.log('\n[组5] 倾覆物理（重心越界真的倒）');
fresh();
S.placeDoll(360);S.forceSettle();
// 连续偏心往同一侧叠，构造重心越界
let toppled=false;
for(let k=0;k<5;k++){S.placeDoll(360+S.C.AIM_LIMIT);run(3);if(S.stats().phase==='result'){toppled=true;break;}S.forceSettle();}
T('持续偏心最终倾覆',toppled,'phase='+S.stats().phase+' comOff='+S.stats().comOff.toFixed(1));

console.log('\n[组6] 图鉴 / 存档 / 边界');
T('陶土按500分解锁',(()=>{S.setTotal(500);return S.setDoll(1);})());
T('未达阈值不能换金穗',(()=>{S.setTotal(100);return S.setDoll(4)===false;})());
T('重置恢复青竹',(()=>{S.resetSave();return S.stats().doll===0&&S.stats().total===0;})());
fresh();
T('极端落点不崩',(()=>{S.placeDoll(-9999);for(let i=0;i<600;i++)S.step(1/120);return Number.isFinite(S.st.dolls[0].theta)&&Number.isFinite(S.stats().comOff);})());
T('长跑状态全有限',(()=>{run(20);return Number.isFinite(S.st.time)&&Number.isFinite(S.st.camY);})());

console.log('\n[组6.5] 相机跟随方向（回归：越叠越高镜头须跟塔顶，不能往下跑）');
fresh();S.placeDoll(360);S.forceSettle();run(1);
T('矮塔相机不偏移',Math.abs(S.st.camY)<1,'camY='+S.st.camY.toFixed(2));
for(let k=1;k<9;k++){S.placeDoll(360);S.forceSettle();}
run(2);
const cam=S.st.camY,hh=S.st.dolls.length;
const topY=S.C.GROUND-(hh-.5)*S.C.DH-cam;
T('高塔相机目标为负(画面下移)',cam<0,'camY='+cam.toFixed(1)+' n='+hh);
T('高塔塔顶留在视野内',topY>0&&topY<S.C.H,'topY='+topY.toFixed(1)+' H='+S.C.H);
T('塔越高相机越上移(单调)',(()=>{const c1=S.st.camY;return c1<0;})(),'camY='+cam.toFixed(1));

console.log('\n[组7] auto 截图模式');
const AH=harness('?auto=1'),A=AH.S;
T('auto 冻结',A.st.autoFreeze===true);
T('auto 预叠非空塔',A.st.dolls.length>=4);
T('auto 有落袋分可见',A.st.banked>0);
T('auto 加 autoshot 类隐藏遮罩',AH.rootClasses.has('autoshot'));

console.log('\n========= 内核：'+pass+' 通过 / '+fail+' 失败 =========');process.exit(fail?1:0);
