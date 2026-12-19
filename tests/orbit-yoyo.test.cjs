'use strict';
const S=require('../games/485-orbit-yoyo/sim.js');
let P=0,F=0;const ok=(n,c)=>{c?P++:F++;console.log((c?'✓ ':'✗ ')+n)};
let s=S.create(7);S.start(s);for(let i=0;i<7200;i++)S.step(s,S.STEP);ok('noop 恒 0',s.score===0&&s.orbits===0);ok('60 秒结束',s.phase==='over');
s=S.create(7);S.start(s);ok('首次接绳起旋',S.bind(s)&&s.bound);for(let i=0;i<240;i++)S.step(s,S.STEP);ok('完成一圈等待接绳',s.loop>=Math.PI*2&&!s.bound);s.theta=0;s.omega=5;ok('回环接绳得分',S.bind(s)&&s.score>0&&s.combo===1);ok('连环重置新轨道',s.bound&&s.loop===0);
const scores=[];for(const seed of [1,7,19]){s=S.create(seed);S.start(s);for(let i=0;i<7200;i++){S.hand(s,480+Math.sin(i/90)*180);if(Math.abs(Math.atan2(Math.sin(s.theta),Math.cos(s.theta)))<.3&&Math.abs(s.omega)>1)S.bind(s);S.step(s,S.STEP)}scores.push(s.score);ok('有限状态 seed '+seed,Number.isFinite(s.score)&&Number.isFinite(s.theta)&&s.score>1000)}
ok('强策略多种子梯度',Math.min(...scores)>5000);s=S.create(2);S.start(s);S.bind(s);for(let i=0;i<120;i++)S.step(s,S.STEP);const p=S.point(s);ok('投影位置有限且在舞台',Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>0&&p.x<960&&p.y>0&&p.y<620);
console.log(`\n结果: ${P}/${P+F}`);process.exit(F?1:0);
