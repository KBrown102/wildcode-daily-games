/* 477 红绿灯调度 · 纯内核回归 */
'use strict';
const S = require('../games/477-traffic-pulse/sim.js');
let pass=0,fail=0;
const ok=(n,c,e)=>{if(c){pass++;console.log('  ✓ '+n);}else{fail++;console.log('  ✗ '+n+(e===undefined?'':' → '+e));}};
const stepN=(w,n)=>{for(let i=0;i<n;i++){S.step(w,S.STEP);w.events.length=0;}};
const q=(w,a)=>w.cars.filter(c=>S.LANES[c.lane].axis===a).length;
function bot(mode,seed){
  const w=S.createWorld(seed);S.startRun(w,0);let n=0,rs=(seed*2654435761)>>>0;
  const rand=()=>{rs=(Math.imul(rs,1664525)+1013904223)>>>0;return rs/4294967296;};
  while(w.state==='playing'&&n++<120*100){
    if(mode==='strong'&&n%60===0&&!w.pending){const a=q(w,'ew'),b=q(w,'ns');if(Math.abs(a-b)>=2)S.requestAxis(w,a>b?'ew':'ns');}
    if(mode==='random'&&n%60===0)S.requestAxis(w,rand()<.5?'ew':'ns');
    S.step(w,S.STEP);w.events.length=0;
  }return w;
}
console.log('=== 477 红绿灯调度内核 ===');
let w=S.createWorld(1);
ok('开局 ready、0 分、全红',w.state==='ready'&&w.score===0&&w.signal==='clear');
S.startRun(w,0);
ok('开局 playing、90 秒、无车',w.state==='playing'&&w.t===0&&w.cars.length===0);
ok('初始请求东西向进入清空态',S.requestAxis(w,'ew')&&w.pending==='ew'&&w.signal==='clear');
stepN(w,60);ok('清空期间尚未放行',w.pending==='ew'&&w.signal==='clear');
stepN(w,90);ok('1.25 秒后东西向绿灯',w.signal==='ew'&&w.pending===null);
ok('同方向重复请求不切灯',S.requestAxis(w,'ew')===false&&w.switches===1);
ok('反向请求重新计算清空时间',S.requestAxis(w,'ns')&&w.pending==='ns'&&w.clear>S.CLEAR_TIME-.02);
ok('非法方向请求被拒绝',S.requestAxis(w,'xx')===false);
stepN(w,150);ok('清空后切到南北向',w.signal==='ns');

// 车辆生成与排队
w=S.createWorld(2);S.startRun(w);stepN(w,240);
ok('车辆持续生成且位置有限',w.cars.length>0&&w.cars.every(c=>Number.isFinite(c.x)&&Number.isFinite(c.y)));
ok('生成车辆类型来自三类',w.cars.every(c=>!!S.TYPES[c.type]));
ok('四向入口均会生成车辆',(()=>{const x=S.createWorld(88);S.startRun(x);const seen=new Set();for(let i=0;i<120*40;i++){if(i%720===0)S.requestAxis(x,i%1440===0?'ew':'ns');S.step(x,S.STEP);x.cars.forEach(c=>seen.add(c.lane));x.events.length=0;}return ['E','W','S','N'].every(k=>seen.has(k));})());
ok('四车道符合靠右行驶',S.LANES.E.y===395&&S.LANES.W.y===325&&S.LANES.S.x===325&&S.LANES.N.x===395);
ok('南北向朝向与车道一致',S.LANES.S.angle===Math.PI/2&&S.LANES.N.angle===-Math.PI/2&&S.LANES.E.angle===0&&S.LANES.W.angle===Math.PI);
ok('四向入口与实际运动方向一致',(()=>{const x=S.createWorld(91);S.startRun(x);const out={};for(const lane of ['E','W','S','N']){x.cars=[];S.spawnCar(x,lane,'taxi');const c=x.cars[0],x0=c.x,y0=c.y;for(let i=0;i<30;i++)S.step(x,S.STEP);out[lane]={dx:c.x-x0,dy:c.y-y0};x.events.length=0;}return out.E.dx>0&&out.W.dx<0&&out.S.dy>0&&out.N.dy<0;})());
ok('四向车辆均从场景边缘外生成',(()=>{const x=S.createWorld(92);S.startRun(x);const out={};for(const lane of ['E','W','S','N']){x.cars=[];S.spawnCar(x,lane,'taxi');const c=x.cars[0];out[lane]=c.lane==='E'?c.x+c.len/2<0:c.lane==='W'?c.x-c.len/2>720:c.lane==='S'?c.y+c.len/2<0:c.y-c.len/2>720;}return Object.values(out).every(Boolean);})());
const lane='E';w.cars=[];S.spawnCar(w,lane,'taxi');S.spawnCar(w,lane,'taxi');stepN(w,120);
const lc=S.laneCars(w,lane);
ok('同车道车辆保持前后间距',lc.length<2||lc[0].s-lc[1].s>45,JSON.stringify(lc.map(c=>c.s)));

// 红灯停线、绿灯通过
w=S.createWorld(3);S.startRun(w);w.cars=[];S.spawnCar(w,'E','taxi');const car=w.cars[0];car.s=S.STOP_S-car.len/2-25;car.speed=0;stepN(w,180);
ok('全红时车辆停在停止线前',car.s+car.len/2<=S.STOP_S-5&&car.wait>0,car.s);
S.requestAxis(w,'ew');let sawDeliver=false;for(let i=0;i<900;i++){S.step(w,S.STEP);if(w.events.some(e=>e.type==='deliver'&&e.timingMult>0))sawDeliver=true;}
ok('绿灯放行后车辆驶离并计分',w.delivered>=1&&w.score>0,JSON.stringify({d:w.delivered,s:w.score}));
ok('通过事件携带车型与配时倍率',sawDeliver);

// noop / strong / random 梯度
const noop=bot('noop',4),strong=[1,2,3,4,5].map(s=>bot('strong',s)),random=[1,2,3,4,5].map(s=>bot('random',s));
const avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
ok('noop 90 秒得分恒 0',noop.score===0&&noop.delivered===0,noop.score);
ok('noop 会积累排队但不送分',noop.cars.length>0&&noop.stats.maxQueue>0);
ok('强控制器能完成一局并有高吞吐',strong.every(x=>x.state==='over'&&x.delivered>=35));
const ratio=avg(strong.map(x=>x.score))/avg(random.map(x=>x.score));
ok('强 / 随机得分 ≥5×',ratio>=5,ratio.toFixed(2));
ok('配时效率抑制乱切灯',avg(strong.map(x=>x.switches))<avg(random.map(x=>x.switches))/5);
ok('随机调度也有正收益但显著更低',avg(random.map(x=>x.score))>0&&avg(random.map(x=>x.score))<avg(strong.map(x=>x.score)));

// 时长、有限值、事件
w=bot('strong',9);
ok('90 秒准时 over',w.state==='over'&&Math.abs(w.t-S.ROUND_TIME)<.001);
ok('一局所有状态有限',[w.score,w.t,w.delivered,w.combo,w.switches].every(Number.isFinite)&&w.cars.every(c=>[c.x,c.y,c.s,c.speed].every(Number.isFinite)));
ok('结局事件只触发一次',(()=>{const x=S.createWorld(5);S.startRun(x);let n=0;while(x.state==='playing'&&n++<12000)S.step(x,S.STEP);return x.events.filter(e=>e.type==='over').length===1;})());
ok('车型统计总和等于通过数',Object.values(w.stats.deliveredByType).reduce((a,b)=>a+b,0)===w.delivered);
ok('最高连流不小于 0',w.bestCombo>=0&&w.bestCombo<=w.delivered);
ok('三城区阈值递增',S.DISTRICTS[0].threshold<S.DISTRICTS[1].threshold&&S.DISTRICTS[1].threshold<S.DISTRICTS[2].threshold);
ok('高城区生成间隔更短',S.DISTRICTS[0].interval>S.DISTRICTS[1].interval&&S.DISTRICTS[1].interval>S.DISTRICTS[2].interval);
ok('startRun 可指定城区',(()=>{const x=S.createWorld(1);S.startRun(x,2);return x.district===2;})());
ok('越界城区被钳制',(()=>{const x=S.createWorld(1);S.startRun(x,99);return x.district===2;})());
ok('通行率在 0~100',S.efficiency(w)>=0&&S.efficiency(w)<=100);
ok('固定种子产生相同车流',(()=>{const a=S.createWorld(77),b=S.createWorld(77);S.startRun(a);S.startRun(b);stepN(a,1200);stepN(b,1200);return JSON.stringify(a.cars)===JSON.stringify(b.cars);})());
console.log('\n=== traffic: '+pass+' passed, '+fail+' failed ===');
process.exit(fail?1:0);
