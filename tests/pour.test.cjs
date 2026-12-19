'use strict';
const S=require('../games/481-shift-pour/sim.js');
let P=0,F=0;const ok=(n,c,e)=>{if(c){P++;console.log('  ✓ '+n);}else{F++;console.log('  ✗ '+n+(e?' → '+e:''));}};
function pour(st,k,ml){ok('开始倒 '+k,S.beginPour(st,k));let left=ml;while(left>1e-7){const d=Math.min(.1,left/S.POUR_RATE);S.addPour(st,d);left-=d*S.POUR_RATE;}S.stopPour(st);}
function make(seed){const st=S.create(seed);for(const k in st.order.parts)pour(st,k,st.order.parts[k]);S.setIce(st,st.order.ice);S.startShake(st);for(let i=0;i<14;i++)S.updateShake(st,.05);S.releaseShake(st);return st;}
ok('八款配方总量均低于杯容量',S.RECIPES.every(r=>S.recipeTotal(r)<S.CAPACITY));
ok('空局不得分且时间递减',(()=>{const s=S.create(1);for(let i=0;i<1200;i++)S.update(s,S.STEP);return s.score===0&&s.time<90;})());
ok('不操作不能出杯',S.serve(S.create(2))===null);
let st=make(3);let q=S.quality(st);
ok('精准配方+冰+光圈摇合达到完美',q>=.95,'q='+q);
let r=S.serve(st);
ok('出杯返回成绩并计分',r&&r.perfect&&r.points>=100&&st.score===r.points&&st.served===1);
ok('图鉴记录最佳品质',st.codex[r.id]>=.95);
ok('出杯后生成新订单并清空杯子',st.order&&S.totalGlass(st)===0&&!st.glass.shaken);
st=make(4);st.glass.ice=(st.glass.ice+1)%4;q=S.quality(st);ok('冰块错误会明显扣品质',q<.85,'q='+q);
st=make(5);st.glass.ml.gin=(st.glass.ml.gin||0)+60;q=S.quality(st);ok('多加酒会按过量惩罚',q<.85,'q='+q);
st=make(6);st.glass.ml={};q=S.quality(st);ok('缺料无法获得高品质',q<.45,'q='+q);
st=S.create(7);ok('空杯不能摇',S.startShake(st)===false);
st=S.create(8);S.beginPour(st,'gin');for(let i=0;i<800;i++)S.addPour(st,.05);ok('超量被杯容量钳制',S.totalGlass(st)<=S.CAPACITY+.001&&st.glass.overflow===1);
st=make(9);S.resetGlass(st);ok('倒掉完全复位',S.totalGlass(st)===0&&st.glass.ice===0&&!st.glass.shaken);
st=S.create(10);S.beginPour(st,'lime');S.addPour(st,.1);S.startShake(st);ok('摇合自动停止倒酒',st.pouring===null);
st=S.create(11);S.beginPour(st,'gin');S.addPour(st,.1);S.startShake(st);for(let i=0;i<100;i++)S.updateShake(st,.05);ok('摇合超时自动落定',!st.shake&&st.glass.shaken);
st=S.create(12);for(let i=0;i<10810;i++)S.update(st,S.STEP);ok('90 秒到点冻结结算',st.over&&st.time===0&&st.phase==='over');
st=make(13);const score=st.score;S.update(st,.05);ok('结束后更新不改变成绩',!st.over||score===st.score);
const a=S.create(99),b=S.create(99);ok('相同种子订单确定',a.order.id===b.order.id&&a.seed===b.seed);
let high=0,low=0;for(let s=1;s<=20;s++){let x=make(s);high+=S.serve(x).points;let y=S.create(s);y.glass.ml.gin=40;S.setIce(y,1);S.startShake(y);S.updateShake(y,1.9);S.releaseShake(y);low+=S.serve(y).points;}
ok('精准操作显著优于随意配方',high>low*3,high+' vs '+low);
let finite=true;for(let s=0;s<100;s++){let x=S.create(s);for(let i=0;i<100;i++){S.beginPour(x,Object.keys(S.INGREDIENTS)[i%8]);S.addPour(x,.05);S.stopPour(x);}S.setIce(x,s%4);S.startShake(x);S.updateShake(x,.2);S.releaseShake(x);S.serve(x);if(!Number.isFinite(x.score)||!Number.isFinite(x.time)){finite=false;break;}}
ok('百局随机操作无 NaN',finite);
console.log(`\n=== pour kernel: ${P} passed, ${F} failed ===`);process.exit(F?1:0);
