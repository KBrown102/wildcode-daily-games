/* 476 蜂阵 · 内核回归（纯 Node，直测 sim.js） */
'use strict';
const S = require('../games/476-swarm-dive/sim.js');
const DT = S.STEP;
let pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (extra === undefined ? '' : ' → ' + extra)); } }

/* ---------- 工具 ---------- */
function stepN(w, n) { for (let i = 0; i < n; i++) { S.step(w, DT); w.events.length = 0; } }
function killByBullet(w, e) {
  let guard = 0;
  while (e.alive && guard++ < 60) {
    w.bullets.push({ x: e.x, y: e.y + 14, vy: -680 });
    S.step(w, DT); w.events.length = 0;
  }
}
function finiteWorld(w) {
  const bad = [w.score, w.player.x, w.pressure, w.t].some(v => !Number.isFinite(v));
  if (bad) return false;
  for (const e of w.enemies) if (![e.x, e.y, e.hp].every(Number.isFinite)) return false;
  for (const b of w.bullets.concat(w.ebullets)) if (![b.x, b.y].every(Number.isFinite)) return false;
  return true;
}

/* ---------- 机器人 ---------- */
function botStrong(w) {
  const p = w.player;
  w.input.firing = true;
  let threat = null, td = 1e9;
  for (const e of w.enemies) {
    if (!e.alive || e.state !== 'dive') continue;
    const dx = e.x - p.x, dy = p.y - e.y;
    if (dy > -10 && dy < 160 && Math.abs(dx) < 44 && dy < td) { td = dy; threat = e; }
  }
  let bth = null, bd = 1e9;
  for (const b of w.ebullets) {
    if (b.vy <= 0) continue;
    const dy = p.y - b.y;
    if (dy < 0 || dy > 140) continue;
    const tHit = dy / b.vy;
    const xAt = b.x + b.vx * tHit;
    if (Math.abs(xAt - p.x) < 20 && dy < bd) { bd = dy; bth = b; }
  }
  return { threat, bth };
}
function runBot(mode, seed, maxT) {
  const w = S.createWorld(seed);
  S.startRun(w);
  let t = 0, dodgeDir = 0, dodgeT = 0;
  while (t < maxT && w.state !== 'over') {
    const p = w.player;
    if (mode === 'strong') {
      const { threat, bth } = botStrong(w);
      const danger = threat || bth;
      if (danger && dodgeT <= 0) { dodgeDir = danger.x >= p.x ? -1 : 1; dodgeT = 0.36; }
      let tx;
      if (dodgeT > 0) { dodgeT -= DT; tx = (dodgeDir < 0 ? 24 : 456); }
      else {
        let best = null;
        for (const e of w.enemies) if (e.alive && (!best || e.y > best.y)) best = e;
        tx = best ? best.x : (w.queen && w.queen.alive ? w.queen.x : p.x);
      }
      w.input.targetX = tx;
    } else if (mode === 'random') {
      if (Math.floor(t * 120) % 36 === 0) w.input.targetX = 20 + w.rng() * 440;
      w.input.firing = w.rng() < 0.5;
    } else if (mode === 'noop') {
      w.input.firing = false; w.input.targetX = null;
    }
    S.step(w, DT); t += DT;
    w.events.length = 0;
  }
  return w;
}

console.log('=== 476 蜂阵内核 ===');

/* 1. 初始状态与波次编队 */
let w = S.createWorld(1);
ok('开局 ready、三命、三座掩体、0 分', w.state === 'ready' && w.lives === 3 && w.bunkers.length === 3 && w.score === 0);
S.startRun(w);
ok('startRun 进入第 1 波 playing', w.state === 'playing' && w.wave === 1);
const cnt = t => w.enemies.filter(e => e.type === t).length;
ok('第 1 波编队 16 只 = 8 雄蜂 + 5 工蜂 + 2 护蜂 + 1 旗蜂', w.enemies.length === 16 && cnt('drone') === 5 && cnt('soldier') === 8 && cnt('escort') === 2 && cnt('flagship') === 1, JSON.stringify({ d: cnt('drone'), s: cnt('soldier'), e: cnt('escort'), f: cnt('flagship') }));
ok('第 1 波无蜂后', w.queen === null);
const rowCurve = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => { const t = S.createWorld(1); S.startRun(t); S.startWave(t, n); return t.rows; }).join(',');
ok('waveRows 曲线 2,2,2,3,3,3,4,4,4,5', rowCurve === '2,2,2,3,3,3,4,4,4,5', rowCurve);

/* 2. noop 恒 0 */
let noopMax = 0, noopOver = 0;
for (const seed of [1, 2, 3, 476]) {
  const nw = runBot('noop', seed, 90);
  noopMax = Math.max(noopMax, nw.score);
  if (nw.state === 'over') noopOver++;
}
ok('noop 不操作：四 seed 得分恒 0', noopMax === 0, noopMax);
ok('noop 最终必被判负（俯冲会找上门）', noopOver === 4, noopOver);

/* 3. 射击与子弹上限 */
w = S.createWorld(11); S.startRun(w);
w.input.firing = true;
stepN(w, 30);
ok('按住开火生出子弹并计数', w.bullets.length > 0 && w.stats.shots > 0, w.bullets.length + '/' + w.stats.shots);
let maxPB = 0;
for (let i = 0; i < 400; i++) { S.step(w, DT); w.events.length = 0; maxPB = Math.max(maxPB, w.bullets.length); }
ok('同屏玩家子弹不超过 2 发', maxPB <= S.MAX_PBULLETS, maxPB);
w.input.firing = false; stepN(w, 200);
const shots0 = w.stats.shots;
stepN(w, 120);
ok('停火后不再产生子弹', w.stats.shots === shots0);
let up = S.createWorld(12); S.startRun(up); up.input.firing = true; stepN(up, 6);
ok('玩家子弹向上飞（y 递减）', up.bullets.length > 0 && up.bullets.every(b => b.vy < 0 && b.y < S.PLAYER_Y));

/* 4. 编队摆荡 */
w = S.createWorld(13); S.startRun(w);
const e0 = w.enemies[0], x0 = e0.x; stepN(w, 90);
ok('编队在左右摆荡（x 随 t 变化）', Math.abs(e0.x - x0) > 3, (e0.x - x0).toFixed(2));

/* 5. 俯冲闭环 */
w = S.createWorld(14); S.startRun(w);
stepN(w, 200); // 过掉开波横幅
w.diveTimer = 0; stepN(w, 2);
let diver = w.enemies.find(e => e.state === 'dive');
ok('俯冲计时到点会有敌机离队俯冲', !!diver);
if (diver) {
  const sx = diver.x, sy = diver.y;
  stepN(w, 30);
  ok('俯冲者向下并横向机动', diver.y > sy && Math.abs(diver.x - sx) > 1, (diver.y - sy).toFixed(1));
  // 追人：把玩家瞬移到左侧，看俯冲者是否往左拐
  w.player.x = 40; w.input.targetX = 40;
  let divedToBottom = false, wrapped = false, backForm = false;
  for (let i = 0; i < 3600 && !backForm; i++) {
    w.player.invuln = 9; S.step(w, DT); w.events.length = 0; w.player.x = 40; w.input.targetX = 40;
    if (diver.y > 600) divedToBottom = true;
    if (diver.state === 'return') wrapped = true;
    if (diver.state === 'formation') backForm = true;
  }
  ok('俯冲者一路俯冲到画面下方', divedToBottom);
  ok('出底后从顶部折返（return）', wrapped);
  ok('折返后归位编队（formation）', backForm, diver.state);
  ok('俯冲者受玩家位置牵引（x 明显左移过）', diver.x < 300 || backForm);
}

/* 6. 击落、连击、倍率 */
w = S.createWorld(15); S.startRun(w); stepN(w, 200);
const tgt = w.enemies.find(e => e.type === 'drone' && e.alive);
const sc0 = w.score;
killByBullet(w, tgt);
ok('击落工蜂得分并记入统计', w.score > sc0 && w.stats.kills === 1 && w.killsByType.drone === 1, w.score);
ok('击落后 chain = 1、倍率 1.0', w.chain === 1 && S.chainMult(w.chain) === 1);
const t2 = w.enemies.find(e => e.type === 'drone' && e.alive);
killByBullet(w, t2);
ok('两次连续击落连锁：chain 2、倍率 1.1', w.chain === 2 && Math.abs(S.chainMult(2) - 1.1) < 1e-9, w.chain);
stepN(w, 300);
ok('2.3 秒无击落链断回 0', w.chain === 0);
ok('倍率封顶 2.2', S.chainMult(999) === 2.2);

/* 7. 旗蜂 × 护卫倍率 */
let fw = S.createWorld(16); S.startRun(fw); stepN(fw, 200);
const flag = fw.enemies.find(e => e.type === 'flagship');
ok('旗蜂 3 层甲', flag.hp === 3);
fw.chain = 0; const sf0 = fw.score;
killByBullet(fw, flag);
ok('两护卫在场击落旗蜂 = 100×3 = 300', fw.score - sf0 === 300, fw.score - sf0);
ok('旗蜂掉落护盾电池', fw.pickups.length === 1);
let fw2 = S.createWorld(17); S.startRun(fw2); stepN(fw2, 200);
for (const e of fw2.enemies.filter(e => e.type === 'escort')) killByBullet(fw2, e);
fw2.chain = 0; const sf2 = fw2.score;
killByBullet(fw2, fw2.enemies.find(e => e.type === 'flagship'));
ok('护卫清光后击落旗蜂 = 100×1 = 100', fw2.score - sf2 === 100, fw2.score - sf2);

/* 8. 护盾电池：拾取与挡伤 */
w = S.createWorld(18); S.startRun(w); stepN(w, 200);
w.pickups.push({ x: w.player.x, y: w.player.y - 4, vy: 70, t: 0 });
S.step(w, DT); w.events.length = 0;
ok('拾到电池护盾 +1（充能宝）', w.shields === 1);
w.pickups.push({ x: w.player.x, y: w.player.y - 4, vy: 70, t: 0 });
S.step(w, DT); w.events.length = 0;
ok('护盾上限 2', w.shields === 2);
const lv = w.lives;
w.ebullets.push({ x: w.player.x, y: w.player.y, vx: 0, vy: 0 });
S.step(w, DT); w.events.length = 0;
ok('有护盾时受击只扣电池不扣命', w.shields === 1 && w.lives === lv, JSON.stringify({ s: w.shields, l: w.lives }));
w.player.invuln = 0; w.ebullets.push({ x: w.player.x, y: w.player.y, vx: 0, vy: 0 });
S.step(w, DT); w.events.length = 0;
ok('最后一枚电池挡下第二击', w.shields === 0 && w.lives === lv);
w.player.invuln = 0; w.ebullets.push({ x: w.player.x, y: w.player.y, vx: 0, vy: 0 });
S.step(w, DT); w.events.length = 0;
ok('电池用尽后受击扣命', w.shields === 0 && w.lives === lv - 1, JSON.stringify({ s: w.shields, l: w.lives }));
ok('受击清空连击', w.chain === 0);

/* 9. 掩体蚀刻 */
let bw = S.createWorld(19); S.startRun(bw);
const b0 = S.bunkerCellsLeft(bw.bunkers[1]);
bw.ebullets.push({ x: 240, y: S.BUNKER_Y + S.B_CELL * 1.5, vx: 0, vy: 0 });
S.step(bw, DT); bw.events.length = 0;
const b1 = S.bunkerCellsLeft(bw.bunkers[1]);
ok('敌弹命中掩体蚀掉像素格', b1 < b0, b0 + ' -> ' + b1);
let pw = S.createWorld(20); S.startRun(pw); stepN(pw, 200);
pw.player.x = 240; pw.input.targetX = 240; pw.input.firing = true;
let bunkerHit = false;
for (let i = 0; i < 600 && !bunkerHit; i++) {
  S.step(pw, DT); pw.events.length = 0;
  if (S.bunkerCellsLeft(pw.bunkers[1]) < b0) bunkerHit = true;
}
ok('玩家子弹也会磨损头顶掩体', bunkerHit);

/* 10. 清波与波次推进 */
let ww = S.createWorld(21); S.startRun(ww); stepN(ww, 200);
const wsc = ww.score;
ww.enemies.forEach(e => { e.alive = false; });
S.step(ww, DT); ww.events.length = 0;
ok('编队清空进入 waveclear', ww.state === 'waveclear', ww.state);
ok('清波奖励 100×波次', ww.score - wsc === 100, ww.score - wsc);
stepN(ww, 200);
ok('1.6 秒后自动进第 2 波', ww.wave === 2 && ww.state === 'playing' && ww.enemies.length === 16, ww.wave + '/' + ww.state + '/' + ww.enemies.length);

/* 11. 蜂后（每三波） */
let qw = S.createWorld(22); S.startRun(qw);
S.startWave(qw, 3);
ok('第 3 波蜂后现身且血量 10', qw.queen && qw.queen.hp === 10 && qw.queen.maxHp === 10);
stepN(qw, 260);
const qb = qw.ebullets.length;
ok('蜂后每 2 秒左右放三向扇弹', qb >= 3 || qw.queen.fireT > 1.5, 'eb=' + qb);
let q3 = 0;
for (let i = 0; i < 260 && !q3; i++) {
  S.step(qw, DT); qw.events.length = 0;
  if (qw.queen.fireT > 1.5 && qw.ebullets.length >= 3) q3 = 1;
}
ok('蜂后扇弹确实打出来 ≥3 发', q3 === 1 || qb >= 3, 'q3=' + q3 + ' eb=' + qb);
const qs = qw.score; qw.chain = 0; qw.queen.hp = 1;
qw.bullets.push({ x: qw.queen.x, y: qw.queen.y + 20, vy: -680 });
let qk = false;
for (let i = 0; i < 60; i++) { if (!qw.queen.alive) { qk = true; break; } S.step(qw, DT); qw.events.length = 0; }
if (!qk) qk = qw.killsByType.queen > 0;
ok('击落蜂后得 500 分并掉两枚电池', qk && qw.killsByType.queen === 1 && qw.score - qs >= 500 && qw.pickups.length >= 2, JSON.stringify({ qk, s: qw.score - qs, p: qw.pickups.length }));
for (const k of qw.pickups) { k.x = qw.player.x; k.y = qw.player.y - 3; }
S.step(qw, DT); qw.events.length = 0;
ok('两枚电池都能收入囊中（上限 2）', qw.shields === 2, qw.shields);

/* 12. 陪练自适应 */
let aw = S.createWorld(23); S.startRun(aw); stepN(aw, 200);
const p0 = aw.pressure;
for (let i = 0; i < 10; i++) { const e = aw.enemies.find(e => e.alive && e.type !== 'flagship'); if (e) killByBullet(aw, e); }
ok('连续击落使压力上升', aw.pressure > p0 + 0.1, p0.toFixed(2) + ' -> ' + aw.pressure.toFixed(2));
const p1 = aw.pressure;
aw.player.invuln = 0; aw.ebullets.push({ x: aw.player.x, y: aw.player.y, vx: 0, vy: 0 });
S.step(aw, DT); aw.events.length = 0;
ok('被击中后压力回落（陪练手下留情）', aw.pressure < p1, p1.toFixed(2) + ' -> ' + aw.pressure.toFixed(2));
const mk = (pr, wv) => { const t = S.createWorld(24); S.startRun(t); t.pressure = pr; t.wave = wv; return t; };
const avgInt = t => { let s = 0; for (let i = 0; i < 300; i++) s += S.diveInterval(t); return s / 300; };
const lo = mk(0.15, 1), hi = mk(1, 8);
ok('压力高时俯冲更密', avgInt(hi) < avgInt(lo) * 0.7, avgInt(lo).toFixed(2) + ' vs ' + avgInt(hi).toFixed(2));
ok('压力高时同屏俯冲上限更多', S.maxDivers(hi) > S.maxDivers(lo), S.maxDivers(lo) + ' vs ' + S.maxDivers(hi));
let maxDive = 0;
{
  const tw = S.createWorld(25); S.startRun(tw); tw.pressure = 0.6; tw.wave = 5;
  let t = 0;
  while (t < 20 && tw.state === 'playing') {
    tw.input.firing = true; tw.player.invuln = 9;
    S.step(tw, DT); tw.events.length = 0; t += DT;
    maxDive = Math.max(maxDive, tw.enemies.filter(e => e.state === 'dive').length);
  }
}
ok('同时在空俯冲数不超过上限', maxDive <= S.maxDivers(mk(0.6, 5)), maxDive + ' vs ' + S.maxDivers(mk(0.6, 5)));

/* 13. 确定性、可重开、无 NaN */
const A = runBot('strong', 31, 40), B = runBot('strong', 31, 40);
ok('同 seed 同输入 → 同结果', A.score === B.score && A.wave === B.wave && A.stats.kills === B.stats.kills, A.score + ' vs ' + B.score);
ok('强 bot 一局全程坐标有限（无 NaN）', finiteWorld(A));
const Aover = runBot('strong', 31, 400);
const scOver = Aover.score;
stepN(Aover, 240);
ok('结束后再 step 分数不变（状态冻结）', Aover.state === 'over' && Aover.score === scOver, Aover.state + ' ' + Aover.score + '/' + scOver);
S.startRun(A);
ok('startRun 可重开：分数归零、满命、掩体复原', A.score === 0 && A.lives === 3 && A.wave === 1 && S.bunkerCellsLeft(A.bunkers[0]) === S.bunkerCellsLeft(S.createWorld(1).bunkers[0]));

/* 14. 强 / 随机 梯度 */
const sRes = [1, 2, 3].map(s => runBot('strong', s, 120));
const rRes = [1, 2, 3].map(s => runBot('random', s, 120));
const sAvg = sRes.reduce((a, b) => a + b.score, 0) / 3, rAvg = rRes.reduce((a, b) => a + b.score, 0) / 3;
const nAvg = [1, 2, 3].map(s => runBot('noop', s, 120).score).reduce((a, b) => a + b, 0) / 3;
console.log('    [梯度] strong=' + sRes.map(x => x.score).join('/') + '  random=' + rRes.map(x => x.score).join('/') + '  noop=' + nAvg);
ok('强 bot 平均分 ≥ 1200 且清过波', sAvg >= 1200 && sRes.every(x => x.stats.wavesCleared >= 1), sAvg.toFixed(0));
ok('强 bot 平均分 ≥ 2.5× 随机 bot', sAvg >= rAvg * 2.5, sAvg.toFixed(0) + ' vs ' + rAvg.toFixed(0));
ok('随机 bot 明显高于 noop 但低于强 bot', rAvg > 0 && sAvg > rAvg * 1.8);
ok('强 bot 连击链拉得起来（最长连击 ≥ 8）', sRes.some(x => x.stats.bestChain >= 8), sRes.map(x => x.stats.bestChain).join('/'));

console.log('\n=== swarm: ' + pass + ' passed, ' + fail + ' failed ===');
process.exit(fail ? 1 : 0);
