/* 澄鸣 harness —— 纯 Node 逻辑验收（零 DOM） */
const assert = require('assert');
const G = require('./game.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; }
  catch (e) { fail++; console.error('  ✗ ' + name + '\n    ' + e.message); }
}
// 求解：按订单把每色 count=Σ2^(tier-1) 个 1 阶符投到第一个空座，自动合并到目标阶
function solve(st) {
  const need = {};
  st.order.forEach(o => { need[o.tone] = (need[o.tone] || 0) + Math.pow(2, o.tier - 1); });
  for (const tone in need) {
    for (let i = 0; i < need[tone]; i++) {
      const seat = st.seats.findIndex(s => s == null);
      assert.ok(seat >= 0, '求解时无空座 tone=' + tone);
      const r = G.drop(st, +tone, seat);
      assert.ok(r.ok, '投放失败');
    }
  }
  // 校验场上恰好覆盖订单
  assert.ok(G.canDeliver(st), '求解后不满足订单：' + JSON.stringify(st.seats) + ' need ' + JSON.stringify(st.order));
}

console.log('== 澄鸣 · Clear Chime harness ==');

t('noop 恒 0：不投放不得分/不涨能量/不满足订单', () => {
  const st = G.create();
  for (let i = 0; i < 100; i++) { /* 空转 */ }
  assert.strictEqual(G.stats(st).score, 0);
  assert.strictEqual(st.energy, 0);
  assert.strictEqual(G.canDeliver(st), false);
  assert.strictEqual(G.deliver(st).ok, false);
});

t('12 关全部可解且 par=Σ2^(tier-1) 自洽', () => {
  for (let lv = 0; lv < G.LEVELS.length; lv++) {
    const def = G.LEVELS[lv];
    const par = def.order.reduce((s, o) => s + Math.pow(2, o.tier - 1), 0);
    assert.strictEqual(def.par, par, 'L' + (lv + 1) + ' par 不符');
    const st = G.create({ level: lv });
    solve(st);
    assert.ok(st.drops <= par, 'L' + (lv + 1) + ' 求解步数超 par');
  }
});

t('三星阈值：par 步内交付得 3 星', () => {
  const st = G.create();
  solve(st);
  const r = G.deliver(st);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.stars, 3);
});

t('能量棘轮：合成涨能量、无衰减上限 3、清辉触发即清零', () => {
  const st = G.create({ level: 7 }); // L8 需 4 个宫1 → 宫3，多次合成
  solve(st);
  assert.ok(st.energy >= 1, '合成应攒能量');
  assert.ok(st.energy <= 3, '能量上限 3');
  const before = st.energy;
  for (let i = 0; i < 50; i++) { /* 不操作，能量必须不变 */ }
  assert.strictEqual(st.energy, before, '不操作能量不应变化');
  // 另起一局测清辉清零
  const st2 = G.create();
  G.drop(st2, 0, 0); G.drop(st2, 0, 1); G.drop(st2, 0, 2); G.drop(st2, 0, 3);
  // 4 个宫1 → 宫3（能量到顶），再投两色凑不满 3 阶也先清辉
  assert.strictEqual(st2.energy, 3, '4 连合应满能量');
  const cr = G.clearResonance(st2);
  assert.strictEqual(cr.ok, true);
  assert.strictEqual(st2.energy, 0, '清辉后能量必须清零');
});

t('清辉在能量不足时无效', () => {
  const st = G.create();
  assert.strictEqual(G.clearResonance(st).ok, false);
  G.drop(st, 0, 0); // 单次投放无合成，能量仍 0
  assert.strictEqual(st.energy, 0);
  assert.strictEqual(G.clearResonance(st).ok, false);
});

t('倾泻零收益：清空全场但不给分不涨能量', () => {
  const st = G.create();
  solve(st);
  const s0 = G.stats(st).score;
  const r = G.dump(st);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.cleared, 1, 'L1 场上应只有 1 个符');
  assert.strictEqual(G.stats(st).score, s0, '倾泻不应改变分数');
  assert.strictEqual(G.canDeliver(st), false, '倾泻后订单不满足');
});

t('结算冻结：末关交付后 settled，任何投放/倾泻均无效', () => {
  const st = G.create({ level: G.LEVELS.length - 1 });
  solve(st);
  const r = G.deliver(st);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(st.settled, true, '末关交付应 settled');
  const s0 = st.score;
  assert.strictEqual(G.drop(st, 0, 0).ok, false, 'settled 后不可投放');
  assert.strictEqual(G.dump(st).ok, false, 'settled 后不可倾泻');
  assert.strictEqual(st.score, s0, '结算后分数不得变化');
});

t('结算顺序：先交付算分→再冻结（分数含本关交付奖励）', () => {
  const st = G.create();
  solve(st);
  const before = st.score;
  const r = G.deliver(st);
  assert.ok(r.gain > 0);
  assert.strictEqual(st.score, before + r.gain, '交付奖励已计入且此后冻结');
});

t('跨关推进：nextLevel 重置 dropsLevel 并换订单', () => {
  const st = G.create();
  solve(st); G.deliver(st);
  assert.strictEqual(G.nextLevel(st), true);
  assert.strictEqual(st.level, 1);
  assert.strictEqual(st.dropsLevel, 0);
  assert.strictEqual(st.levelDone, false);
  assert.deepStrictEqual(st.order, G.LEVELS[1].order);
});

t('图鉴：交付的音色被收集', () => {
  const st = G.create(); // L1 宫
  solve(st); G.deliver(st);
  assert.strictEqual(st.collection[0], true);
  assert.strictEqual(G.stats(st).collection, 1);
});

t('全 12 关连续通关：总分累积、结算冻结、图鉴 Collected', () => {
  const st = G.create();
  for (let lv = 0; lv < G.LEVELS.length; lv++) {
    solve(st);
    const r = G.deliver(st);
    assert.strictEqual(r.ok, true, 'L' + (lv + 1) + ' 交付失败');
    if (lv < G.LEVELS.length - 1) assert.strictEqual(G.nextLevel(st), true);
  }
  assert.strictEqual(st.settled, true);
  assert.ok(G.stats(st).score > 1000);
  assert.ok(G.stats(st).stars >= 30);
});

t('投放非法座/非法音色被拒绝', () => {
  const st = G.create();
  assert.strictEqual(G.drop(st, 0, -1).ok, false);
  assert.strictEqual(G.drop(st, 0, 5).ok, false);
  assert.strictEqual(G.drop(st, 9, 0).ok, false);
  assert.ok(G.drop(st, 0, 0).ok);
  assert.strictEqual(G.drop(st, 1, 0).ok, false, '已占座不可重投');
});

console.log('\n结果：' + pass + ' 通过 / ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
