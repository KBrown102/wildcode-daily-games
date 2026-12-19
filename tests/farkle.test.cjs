/* 掷彩内核测试：判型计分 / noop 恒 0 / 存钱罐张力 / hot dice / 护符 / 确定性 */
'use strict';
const S = require('../games/487-farkle-dice/sim.js');
let pass = 0, fail = 0;
function ok(cond, name) { if (cond) { pass++; } else { fail++; console.log('  FAIL: ' + name); } }
function eq(a, b, name) { ok(a === b, name + ' (got ' + a + ', want ' + b + ')'); }

// ---------- 判型 classify ----------
function score(vals) { return S.classify(vals.slice()).score; }
eq(score([1]), 100, '单1=100');
eq(score([5]), 50, '单5=50');
eq(score([2]), 0, '单2=0');
eq(score([1, 5]), 150, '单1+单5=150');
eq(score([3, 3, 3]), 300, '三条3=300');
eq(score([1, 1, 1]), 1000, '三条1=1000');
eq(score([6, 6, 6]), 600, '三条6=600');
eq(score([4, 4, 4, 4]), 800, '四条4=三条400×2=800');
eq(score([5, 5, 5, 5, 5]), 1500, '五条5=500×3=1500');
eq(score([2, 2, 2, 2, 2, 2]), 800, '六条2=200×4=800');
eq(score([1, 2, 3, 4, 5, 6]), 1500, '顺子=1500');
eq(score([2, 2, 3, 3, 4, 4]), 1500, '三对=1500');
eq(score([2, 3, 4, 6]), 0, '无计分骰=0（farkle）');
eq(score([1, 1, 1, 1, 1, 1]), 4000, '六条1=1000×4=4000');
// 判型选最优：混合场景应取更高组合
ok(score([1, 2, 3, 4, 5, 6]) >= 1500, '顺子优先于零散单1单5');
// used 索引必须精确覆盖所选骰
var r = S.classify([1, 5, 3, 3]);
eq(r.score, 150, '混合 1+5+两3(非三条)=150');

// ---------- noop 恒 0 ----------
{
  const st = S.create(42); S.start(st);
  // 不锁骰、不落袋，推 1000 步
  for (let i = 0; i < 1000; i++) S.step(st, S.STEP);
  eq(st.total, 0, 'noop: 不操作总分恒 0');
  eq(st.score, 0, 'noop: 展示分恒 0');
  ok(st.pending === 0, 'noop: 暂存分恒 0');
}

// ---------- 锁骰 / 落袋 ----------
{
  const st = S.create(7); S.start(st);
  st.dice = [{v:1,held:false,id:0},{v:5,held:false,id:1},{v:2,held:false,id:2},{v:3,held:false,id:3},{v:4,held:false,id:4},{v:6,held:false,id:5}];
  S.lockDice(st, [0]);       // 锁单1
  eq(st.pending, 100, '锁单1 pending=100');
  S.lockDice(st, [1]);       // 锁单5
  eq(st.pending, 150, '累加单5 pending=150');
  var b = S.bank(st);
  eq(b, false, '首落袋 <500 被拒');
  ok(st.total === 0, '被拒后总分仍 0');
}
{
  const st = S.create(8); S.start(st);
  st.dice = [{v:1,held:false,id:0},{v:1,held:false,id:1},{v:1,held:false,id:2},{v:2,held:false,id:3},{v:3,held:false,id:4},{v:4,held:false,id:5}];
  S.lockDice(st, [0,1,2]);   // 三条1=1000
  eq(st.pending, 1000, '三条1 pending=1000');
  eq(S.bank(st), true, '≥500 落袋成功');
  eq(st.total, 1000, '总分=1000');
  eq(st.score, 1000, '展示分=1000');
  eq(st.streak, 1, '连续落袋 streak=1');
}

// ---------- lockDice 拒绝非法 ----------
{
  const st = S.create(9); S.start(st);
  st.dice = [{v:2,held:false,id:0},{v:3,held:false,id:1},{v:4,held:false,id:2},{v:6,held:false,id:3},{v:2,held:false,id:4},{v:6,held:false,id:5}];
  eq(S.lockDice(st, [0]), false, '锁不计分骰被拒');
  eq(S.lockDice(st, [0,1]), false, '锁非组合被拒');
  eq(st.pending, 0, '非法锁骰不改 pending');
}

// ---------- hot dice ----------
{
  const st = S.create(10); S.start(st);
  st.dice = [{v:1,held:false,id:0},{v:5,held:false,id:1},{v:2,held:false,id:2},{v:3,held:false,id:3},{v:4,held:false,id:4},{v:6,held:false,id:5}];
  // 全六骰计分：1,5,顺子需要 1-6 但这里 1,5,2,3,4,6 恰是 1-6 顺子
  S.lockDice(st, [0,1,2,3,4,5]);
  eq(st.hotDice, 1, '全六骰计分触发 hot dice');
  ok(st.pending >= 1500, 'hot dice pending 保留');
  ok(st.dice.every(d => !d.held), 'hot dice 后全部解锁重掷');
}

// ---------- farkle / 护符 ----------
{
  const st = S.create(11); S.start(st);
  st.pending = 800;
  S.setUnheldDice(st, [2, 2, 3, 4, 6, 6]);   // 无 1/5/三条/三对/顺子 → 不计分
  S.evaluateRoll(st);
  ok(st.events.some(e => e.type === 'farkle'), '无计分骰 → farkle 事件');
  eq(st.pending, 0, 'farkle 清空 pending');
  eq(st.farkleStreak, 1, 'farkleStreak=1');
}
{
  const st = S.create(12); S.start(st);
  st.pending = 800; S.setUnheldDice(st, [2, 2, 3, 4, 6, 6]); S.evaluateRoll(st); // 第一次
  st.pending = 700; S.setUnheldDice(st, [3, 3, 4, 4, 6, 2]); S.evaluateRoll(st); // 第二次
  eq(st.charms, 1, '连续两次 farkle 得 1 护符');
  eq(st.farkleStreak, 0, '得护符后 streak 归零');
  eq(st.lastFarkle, true, 'lastFarkle 标记');
  var saved = S.useCharm(st);
  eq(saved, true, '护符可用');
  eq(st.pending, 700, '护符救回最近一次损失 700');
  eq(st.charms, 0, '护符消耗');
}

// ---------- 确定性 ----------
{
  const a = S.create(123), b = S.create(123);
  S.start(a); S.start(b);
  for (let i = 0; i < 50; i++) { S.roll(a); S.roll(b); }
  eq(JSON.stringify(a.dice), JSON.stringify(b.dice), '同种子同骰序');
}

// ---------- 恒不越界 ----------
{
  const st = S.create(99); S.start(st);
  for (let i = 0; i < 500; i++) {
    const active = st.dice.map((d, idx) => !d.held ? idx : -1).filter(x => x >= 0);
    if (st.phase === 'rolling' && active.length) {
      const p = S.peek(st);
      if (p.used.length && p.used.length === active.length) S.lockDice(st, p.used);
      else if (p.used.length) S.lockDice(st, p.used);
      else S.roll(st);
      if (st.pending >= S.START_BANK) S.bank(st);
    }
    S.step(st, S.STEP);
    if (st.phase === 'over') break;
    ok(st.dice.every(d => d.v >= 1 && d.v <= 6), '骰面恒在 1..6');
    ok(isFinite(st.total) && isFinite(st.pending), '分数恒有限');
  }
  ok(st.total >= 0, '长跑总分非负');
}

console.log('farkle.test.cjs: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
