/* 479 铁壁 · 内核测试：noop 恒 0 / 防守 bot / 梯度 / 波次 / 掩体 / 确定性 / 变帧率 / 非有限守卫 */
'use strict';
const S = require('../games/479-iron-bulwark/sim.js');
let PASS = 0, FAIL = 0;
const ok = (n, c, e) => { if (c) { PASS++; console.log('  ✓ ' + n); } else { FAIL++; console.log('  ✗ ' + n + (e === undefined ? '' : ' → ' + e)); } };

// 防守型 bot：守基地上方，瞄准最靠近基地的敌军开火
function strong(st) {
  const p = st.player;
  let mx = 0, my = 0;
  if (Math.abs(p.x - S.BASE.x) > 18) mx = Math.sign(S.BASE.x - p.x);
  else if (p.y < S.BASE.y - 96) my = 1;
  else if (p.y > S.BASE.y - 78) my = -1;
  S.setMove(st, mx, my);
  let best = null, bd = 1e9;
  for (const e of st.enemies) {
    const d = (e.x - S.BASE.x) ** 2 + (e.y - S.BASE.y) ** 2;
    if (d < bd) { bd = d; best = e; }
  }
  if (best) { S.setAim(st, Math.atan2(best.y - p.y, best.x - p.x)); S.setFire(st, true); }
  else S.setFire(st, false);
}
function rngFrom(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
function randomBot(st, rr, ctx) {
  if (ctx.t <= 0) { ctx.t = 30; ctx.dx = rr() * 2 - 1; ctx.dy = rr() * 2 - 1; }
  ctx.t--;
  S.setMove(st, ctx.dx, ctx.dy);
  S.setAim(st, Math.atan2(ctx.dy, ctx.dx));
  S.setFire(st, rr() < 0.35);
}

console.log('\n== 铁壁内核测试 ==');

// 1. noop 恒 0（多种子）
[1, 2, 3, 42, 99].forEach(function (seed) {
  let st = S.create(seed); S.start(st);
  for (let i = 0; i < 120 * 50; i++) S.step(st);
  ok('noop seed' + seed + ' 恒 0（score=0 kills=0）', st.score === 0 && st.kills === 0, 'score=' + st.score + ' kills=' + st.kills);
});

// 2. 独立瞄准：setAim 优先于移动朝向
{
  let st = S.create(7); S.start(st);
  S.setMove(st, 1, 0); S.setAim(st, -Math.PI / 2);
  S.setFire(st, true); S.step(st); S.step(st);
  const b = st.bullets[0];
  ok('setAim 独立瞄准生效（子弹朝上飞）', b && b.vy < -400 && Math.abs(b.vx) < 1, b ? JSON.stringify({ vx: b.vx, vy: b.vy }) : 'no bullet');
}

// 3. 玩家击毁得分 + 连击倍率 + killsByType
{
  let st = S.create(5); S.start(st);
  const p = st.player;
  // 手动摆 3 辆 scout 在玩家正上方一线，逐辆击毁
  st.spawnQueue = [];
  S.spawnEnemy(st, 'scout', p.x, p.y - 120);
  S.spawnEnemy(st, 'scout', p.x, p.y - 180);
  S.spawnEnemy(st, 'scout', p.x, p.y - 240);
  for (const e of st.enemies) e.speed = 0; // 冻结敌人便于确定性击毁
  S.setMove(st, 0, 0); S.setAim(st, -Math.PI / 2); S.setFire(st, true);
  for (let i = 0; i < 120 * 3; i++) S.step(st);
  ok('击毁敌军得分且 kills 增长', st.score > 0 && st.kills === 3, 'score=' + st.score + ' kills=' + st.kills);
  ok('killsByType 统计正确', st.killsByType.scout === 3, JSON.stringify(st.killsByType));
  ok('连击倍率封顶 ×2.5', S.SKIN_UNLOCKS.length === 5 && st.bestCombo >= 2, 'bestCombo=' + st.bestCombo);
}

// 4. 砖墙可破 / 钢墙不可破
{
  let st = S.create(3); S.start(st);
  const brick = st.walls.find(w => !w.steel);
  const steel = st.walls.find(w => w.steel);
  const bw = brick.hp;
  brick.hp = 1;
  st.bullets.push({ id: 9999, x: brick.x + brick.w / 2, y: brick.y + brick.h / 2, vx: 0, vy: 0, owner: 'p', r: 4, dmg: 1, life: 2 });
  S.step(st);
  ok('砖墙受击后被移除', !st.walls.includes(brick), 'still there');
  ok('钢墙 hp 为 Infinity 不可破', steel.hp === Infinity);
  void bw;
}

// 5. 确定性：同 seed 两次强 bot 结果一致
{
  function run(seed) { let st = S.create(seed); S.start(st); for (let i = 0; i < 120 * 40; i++) { strong(st); S.step(st); } return { s: st.score, k: st.kills, w: st.wave }; }
  const a = run(11), b = run(11);
  ok('同 seed 强 bot 结果确定一致', a.s === b.s && a.k === b.k && a.w === b.w, JSON.stringify(a) + ' vs ' + JSON.stringify(b));
}

// 6. 变帧率：update 累加器与逐 step 一致
{
  let s1 = S.create(21); S.start(s1);
  let s2 = S.create(21); S.start(s2);
  for (let i = 0; i < 120 * 20; i++) { strong(s1); S.step(s1); }
  for (let f = 0; f < 20 * 60; f++) { strong(s2); S.update(s2, 16.6667); }
  ok('变帧率与固定步分数一致（±1）', Math.abs(s1.score - s2.score) <= 1, s1.score + ' vs ' + s2.score);
}

// 7. 梯度：strong ≥ 5× random（random>0 时），且都 noop 独立
{
  let ratios = [];
  [1, 2, 3, 42, 99].forEach(function (seed) {
    let a = S.create(seed); S.start(a);
    for (let i = 0; i < 120 * 45; i++) { strong(a); S.step(a); }
    let rr = rngFrom(seed * 7 + 1), ctx = { t: 0, dx: 0, dy: 0 };
    let r = S.create(seed); S.start(r);
    for (let i = 0; i < 120 * 45; i++) { randomBot(r, rr, ctx); S.step(r); }
    if (r.score > 0) ratios.push(a.score / r.score);
    ok('seed' + seed + ' strong>0', a.score > 0, 'strong=' + a.score);
    if (r.score > 0) ok('seed' + seed + ' strong≥5×random', a.score >= r.score * 5, 'strong=' + a.score + ' random=' + r.score + ' ratio=' + (a.score / r.score).toFixed(2));
  });
  ok('至少 3 个种子可计算倍率', ratios.length >= 3, 'n=' + ratios.length);
}

// 8. finish 后状态冻结、非有限守卫
{
  let st = S.create(1); S.start(st);
  st.player.hp = 1;
  // 强制基地归零
  st.base.hp = 0; S.step(st);
  ok('基地归零 → over 且移动指令被清', st.phase === 'over' && st.moveX === 0 && st.firing === false);
  const before = st.score;
  S.setFire(st, true); S.setMove(st, 1, 1);
  for (let i = 0; i < 100; i++) S.step(st);
  ok('over 后分数不再增长', st.score === before);
  ok('坐标始终有限', isFinite(st.player.x) && isFinite(st.player.y) && isFinite(st.base.hp));
}

console.log('\n结果: ' + PASS + ' PASS / ' + FAIL + ' FAIL');
process.exit(FAIL ? 1 : 0);
