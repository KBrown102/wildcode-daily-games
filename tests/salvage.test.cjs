'use strict';
const S=require('../games/480-deep-salvage/sim.js');let P=0,F=0;const ok=(n,c,e)=>{c?P++:F++;console.log((c?'  ✓ ':'  ✗ ')+n+(c?'':' → '+e));};
for(let seed=1;seed<=4;seed++){const s=S.create(seed);for(let i=0;i<120*20;i++)S.update(s,{},S.STEP);ok('noop seed '+seed+' 恒 0 分',s.score===0&&s.grabs===0);}
let a=S.create(8);a.shipX=360;a.targetX=360;a.length=100;a.angle=.6;a.omega=0;for(let i=0;i<240;i++)S.update(a,{move:360,reel:false},S.STEP);ok('钢缆按重力摆回且角度有限',Math.abs(a.angle)<Math.abs(.6)&&Number.isFinite(a.angle));
let b=S.create(9);b.shipX=360;b.targetX=360;b.length=590;b.angle=0;b.items.forEach((it,i)=>{it.x=40;it.y=850;it.held=false;});b.items[0].type='statue';b.items[0].r=25;b.items[0].x=360;for(let i=0;i<360;i++)S.update(b,{move:360,reel:false},S.STEP);ok('磁铁靠近才吸附，古像占 3 重量',b.items[0].held&&b.cargoWeight>=3);
const score0=b.score;for(let i=0;i<800;i++)S.update(b,{move:360,reel:'up'},S.STEP);ok('收回水面自动卸货、计分、入图鉴',b.score>score0&&b.cargo.length===0&&b.delivered>0&&b.codexCounts.statue>0);
ok('货舱不超过容量',b.cargoWeight<=b.capacity);
let c=S.create(10);for(let i=0;i<120*90+1;i++)S.update(c,{},S.STEP);ok('90 秒班次结束冻结',c.over&&c.time===0);const frozen=c.score;for(let i=0;i<100;i++)S.update(c,{move:400,reel:true},S.STEP);ok('结束后状态冻结',c.score===frozen&&c.shipX===360);
let d=S.create(11);for(let i=0;i<120*90;i++){let target=360,best=1e9;for(const it of d.items){if(it.held)continue;const v=Math.abs(it.x-d.magnet.x)+Math.abs(it.y-d.magnet.y)*.25;if(v<best){best=v;target=it.x;}}S.update(d,{move:target,reel:d.cargoWeight>=5||d.length>=640?'up':true},S.STEP);}ok('自动策略能完成多轮打捞',d.score>0&&d.delivered>=2,'score='+d.score+' delivered='+d.delivered);
console.log(`\n结果：${P} 通过 / ${F} 失败`);process.exit(F?1:0);
