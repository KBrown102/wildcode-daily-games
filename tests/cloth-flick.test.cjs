/* 483 拂布 · Cloth Flick — pure physics kernel regression */
'use strict';
const S = require('../games/483-cloth-flick/sim.js');
let pass = 0, fail = 0;
const ok = (n, c, e) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (e === undefined ? '' : ' → ' + e)); } };
function rnd(seed) { let x = seed >>> 0; return () => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 4294967296; }; }
function settleOut(w) { for (let i = 0; i < 120 * 8; i++) { S.step(w, S.STEP); w.events.length = 0; if (w.phase === 'cleared' || w.phase === 'over') break; } return w; }
function flickTable(w, power, angle) { S.flick(w, power, angle); return settleOut(w); }

console.log('=== 483 拂布内核 ===');
let w = S.start(S.create(1));
ok('开局 playing、3 套餐具、2 护符、0 分', w.phase === 'playing' && w.dishes.length >= 3 && w.charms === 2 && w.score === 0);
ok('餐具初始全站立、有限位置', w.dishes.every(d => d.state === 'ok' && Number.isFinite(d.x) && Number.isFinite(d.y)));

// noop
w = S.start(S.create(7));
for (let i = 0; i < 120 * 20; i++) { S.step(w, S.STEP); w.events.length = 0; }
ok('noop 恒 0：不抽 20 秒仍 0 分、0 倾倒、不结算', w.score === 0 && w.phase === 'playing' && S.standingCount(w) === w.dishes.length && w.dishes.every(d => d.peakV === 0));

// physics gradient: fast safe flick preserves, slow flick wipes
w = S.start(S.create(11));
flickTable(w, 1.0, w.blockerAngle + Math.PI);
ok('满力 + 避镇纸：全部餐具留存并得 perfect 奖', S.standingCount(w) === w.dishes.length && w.lastResult.perfect && w.score >= 300 && w.phase === 'cleared', JSON.stringify(w.lastResult));
w = S.start(S.create(11));
flickTable(w, 0.2, w.blockerAngle + Math.PI);
ok('慢抽：餐具被拖倒、全灭收局', S.standingCount(w) === 0 && w.phase === 'over', JSON.stringify(w.lastResult));

// paperweight snag collapses speed -> wipe
w = S.start(S.create(3));
let sawSnag = false;
S.flick(w, 1.0, w.blockerAngle);
for (let i = 0; i < 600; i++) { S.step(w, S.STEP); if (w.events.some(e => e.type === 'snag')) sawSnag = true; w.events.length = 0; if (w.phase === 'cleared' || w.phase === 'over') break; }
ok('朝镇纸方向抽：触发 snag、速度骤降、全灭', sawSnag && S.standingCount(w) === 0 && w.phase === 'over');
ok('全灭不消耗护符', w.charms === 2, w.charms);

// charm rescue on a deterministic partial spill (seed 5, medium power, safe angle)
w = S.start(S.create(5));
flickTable(w, 0.66, w.blockerAngle + Math.PI);
ok('部分倾倒时护符救援：留 1 套餐具、消耗 1 护符、继续游戏', w.lastResult.rescued === true && S.standingCount(w) === 1 && w.charms === 1 && w.phase === 'cleared', JSON.stringify(w.lastResult) + ' charms=' + w.charms);
ok('护符不会被消耗到负数', w.charms >= 0);

// determinism
function session(seed, mode) {
  const x = S.start(S.create(seed)); const R = rnd(seed * 7 + 13); let t = 0;
  while (x.phase !== 'over' && t < 30) {
    let p, a;
    if (mode === 'strong') { p = 0.9 + R() * 0.1; a = x.blockerAngle + Math.PI + (R() - 0.5) * 0.3; }
    else { p = 0.1 + R() * 0.9; a = R() * Math.PI * 2; }
    flickTable(x, p, a);
    if (x.phase === 'cleared') { S.advance(x); t++; }
  }
  return { score: x.score, tables: t };
}
const d1 = session(42, 'strong'), d2 = session(42, 'strong');
ok('确定性：同种子同策略完全一致', d1.score === d2.score && d1.tables === d2.tables, JSON.stringify(d1) + ' vs ' + JSON.stringify(d2));

// strong vs random >=5x across seeds
let ss = 0, rr = 0, ratios = [];
for (let s = 1; s <= 6; s++) {
  const a = session(s, 'strong'), b = session(s, 'random');
  ss += a.score; rr += b.score; ratios.push(a.score / Math.max(1, b.score));
}
ok('强策略 6 seed 均分显著 > 0', ss / 6 > 2000, Math.round(ss / 6));
ok('强/随机 5× 以上（多 seed 平均）', (ss / 6) / Math.max(1, rr / 6) >= 5, ((ss / 6) / Math.max(1, rr / 6)).toFixed(1) + 'x');

// table progression / scoring math
w = S.start(S.create(9));
flickTable(w, 1, w.blockerAngle + Math.PI);
const before = w.score; S.advance(w);
ok('清桌推进：table+1、新桌餐具 fully reset、分数保留', w.table === 1 && w.score === before && w.phase === 'playing' && w.dishes.every(d => d.state === 'ok' && d.peakV === 0));

// finite guards: no NaN under random flicks
w = S.start(S.create(99)); let g2 = 0;
while (w.phase !== 'over' && g2++ < 40) { flickTable(w, rnd(g2)(), rnd(g2 + 500)() * Math.PI * 2); if (w.phase === 'cleared') S.advance(w); }
ok('随机乱抽全程无 NaN、无异常', w.dishes.every(d => Number.isFinite(d.x) && Number.isFinite(d.y) && Number.isFinite(d.vx)) && Number.isFinite(w.score));

console.log('\n结果: ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
