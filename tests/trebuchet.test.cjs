/* 475 投石机 · 物理内核回归 */
'use strict';
const T = require('../games/475-trebuchet/physics.js');
let pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (extra === undefined ? '' : ' → ' + extra)); } }
function runShot(w, angle = T.RELEASE_DEFAULT, power = .86, ammo = 'stone', max = 1200) { T.launch(w, angle, power, ammo); for (let i = 0; i < max; i++) T.step(w, 1 / 120); }
function finiteWorld(w) {
  return [w.theta, w.omega, w.score, w.shotsLeft].every(Number.isFinite) && w.boxes.every(b => b.pts.every(p => Number.isFinite(p.x) && Number.isFinite(p.y))) && (!w.projectile || [w.projectile.x, w.projectile.y, w.projectile.vx, w.projectile.vy].every(Number.isFinite));
}
console.log('=== 475 投石机内核 ===');
let w = T.createWorld();
ok('开局 5 发、12 根木梁、3 只金铃', w.shotsLeft === 5 && w.boxes.length === 12 && w.bells.length === 3);
for (let i = 0; i < 3600; i++) T.step(w, 1 / 120);
ok('noop 静置 30 秒恒 0 分', T.stats(w).score === 0 && w.boxes.every(b => !b.scored));
ok('noop 不消耗弹药', w.shotsLeft === 5 && w.phase === 'ready');
const rel = T.simulateRelease(Object.assign(T.createWorld(), { releaseAngle: T.RELEASE_DEFAULT, power: .86 }));
const pouch = T.pouchAt(rel.theta, T.RELEASE_DEFAULT);
ok('配重臂产生真实负角速度与切线初速', rel.omega < -4 && rel.vx > 400 && rel.vy < -200, JSON.stringify(rel));
ok('释放点与画面投石索一致且离地', Math.hypot(rel.x - pouch.x, rel.y - pouch.y) < .001 && rel.y < T.GROUND - T.AMMO.stone.r - 8, JSON.stringify(rel));
ok('弹道预测点有限且向右', T.trajectory(Object.assign(T.createWorld(), { releaseAngle: T.RELEASE_DEFAULT, power: .86 })).every(p => Number.isFinite(p.x) && Number.isFinite(p.y)));
w = T.createWorld(); runShot(w);
ok('真实命中可撞倒木梁并敲铃', T.stats(w).fallen >= 5 && T.stats(w).bells >= 1, JSON.stringify(T.stats(w)));
ok('每次发射只消耗一发', w.shotsLeft === 4);
ok('命中后世界坐标全部有限', finiteWorld(w));
let miss = T.createWorld(); runShot(miss, .64, 1, 'stone');
ok('高抛失误不会刷分', T.stats(miss).score === 0, JSON.stringify(T.stats(miss)));
let iron = T.createWorld(); runShot(iron, T.RELEASE_DEFAULT, .86, 'iron');
ok('铁核比青石更重且可撞倒更多木梁', iron.boxes.filter(b => b.scored).length >= w.boxes.filter(b => b.scored).length, T.stats(iron).fallen + ' vs ' + T.stats(w).fallen);
let fire = T.createWorld(); T.launch(fire, T.RELEASE_DEFAULT, .86, 'fire'); let sawBlast = false;
for (let i = 0; i < 1200; i++) { T.step(fire, 1 / 120); if (fire.blast) sawBlast = true; }
ok('火罐触发范围爆炸', sawBlast);
let full = T.createWorld();
for (let i = 0; i < 5; i++) { runShot(full, T.RELEASE_DEFAULT, .86, 'stone'); if (full.phase === 'ready') full.phase = 'ready'; }
for (let i = 0; i < 600; i++) T.step(full, 1 / 120);
ok('五发后进入 over', full.phase === 'over', JSON.stringify(T.stats(full)));
ok('结束后不再发射', T.launch(full, 1, .8, 'stone') === false);
ok('完整一局无 NaN', finiteWorld(full));
ok('刚体碰撞无能量爆炸', full.boxes.every(b => Math.hypot(b.vx, b.vy) < 2500 && Math.abs(b.omega) < 40), JSON.stringify(full.boxes.map(b => [Math.hypot(b.vx, b.vy).toFixed(1), b.omega.toFixed(1)])));
console.log('\n=== trebuchet: ' + pass + ' passed, ' + fail + ' failed ===');
process.exit(fail ? 1 : 0);
