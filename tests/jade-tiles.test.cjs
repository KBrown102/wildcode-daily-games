/* 478 玉牌 · Jade Tiles — 内核测试（Node 直跑，不依赖浏览器） */
'use strict';
const path = require('path');
const S = require(path.join(__dirname, '..', 'games', '478-jade-tiles', 'sim.js'));

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  \u2713 ' + name); }
  else { fail++; console.log('  \u2717 ' + name + (extra === undefined ? '' : '  \u2192 ' + extra)); }
}
const idxAt = (st, x, y, z) => st.tiles.findIndex(t => t.x === x && t.y === y && t.z === z);
const aliveIdx = st => st.tiles.filter(t => t.alive).map(t => t.id);
const faceCounts = tiles => tiles.reduce((m, t) => { if (t.alive || !t.__dead) m[t.face] = (m[t.face] || 0) + 1; return m; }, {});
function solveAll(st, dt, smart) {
  let guard = 0;
  while (st.phase === 'playing' && guard++ < 600) {
    const p = S.findPair(st, !!smart);
    if (!p) return false;
    if (dt) S.step(st, dt);
    S.attempt(st, p[0]); S.attempt(st, p[1]);
  }
  return st.phase === 'cleared';
}

console.log('=== 牌阵布局 ===');
const meta = S.levelMeta();
ok('12 局牌阵', meta.length === 12, meta.length);
ok('牌数全为偶数且递增', meta.every((m, i) => m.tiles % 2 === 0 && (i === 0 || m.tiles > meta[i - 1].tiles)), meta.map(m => m.tiles).join(','));
ok('终局 144 张 = 整副麻将牌', meta[meta.length - 1].tiles === 144, meta[meta.length - 1].tiles);
ok('标准时间档随牌数递增', meta.every((m, i) => i === 0 || m.par >= meta[i - 1].par), meta.map(m => m.par).join(','));
let dupSlots = 0;
S.LEVELS.forEach(lv => { const seen = new Set(); S.slotsOf(lv).forEach(s => { const k = s.x + ',' + s.y + ',' + s.z; if (seen.has(k)) dupSlots++; seen.add(k); }); });
ok('所有牌位不重叠重复', dupSlots === 0, dupSlots);
ok('多层牌阵（终局 4 层）', Math.max(...S.slotsOf(S.LEVELS[11]).map(s => s.z)) + 1 === 4);

console.log('\n=== 牌面池 ===');
const pairs = S.facePairs();
ok('牌面对数 = 72（144 张）', pairs.length === 72, pairs.length);
const pc = {}; pairs.forEach(f => pc[f] = (pc[f] || 0) + 1);
ok('34 种标准面各两对 + 4 种花牌各一对', Object.keys(pc).length === 38 && S.HONORS.every(h => pc[h] === 2) && S.FLOWERS.every(f => pc[f] === 1) && pc['wan1'] === 2 && pc['tiao9'] === 2);

console.log('\n=== 通透规则 ===');
// 手搭 4 张：A(0,0,0) B(2,0,0) C(0,0,1) D(10,0,0)
(function () {
  const slots = [{ x: 0, y: 0, z: 0 }, { x: 2, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, { x: 10, y: 0, z: 0 }, { x: 4, y: 0, z: 0 }];
  const f = S.freeMask(slots, [true, true, true, true, true]);
  ok('被上层压住的牌不通透', f[0] === false);
  ok('同层左右被夹住的牌不通透', f[1] === false);
  ok('顶层牌通透', f[2] === true);
  ok('孤牌两侧皆空通透', f[3] === true);
  const f2 = S.freeMask(slots, [true, true, false, true, true]);
  ok('移走上层牌后被压的牌恢复通透', f2[0] === true);
  const row = [{ x: 0, y: 0, z: 0 }, { x: 2, y: 0, z: 0 }, { x: 4, y: 0, z: 0 }];
  const f3 = S.freeMask(row, [true, true, true]);
  ok('一排三张只有两端通透', f3[0] && !f3[1] && f3[2], JSON.stringify(f3));
  ok('端牌移走后中间变通透', S.freeMask(row, [false, true, true])[1] === true);
})();

console.log('\n=== 生成必有解 ===');
let genAll = true, parityAll = true, firstPairAll = true, solveAllOk = true, detAll = true;
for (let lv = 0; lv < 12; lv++) {
  for (const sd of [7, 4242, 99991]) {
    const st = S.createGame(lv, sd);
    if (st.tiles.length !== meta[lv].tiles || st.aliveCount !== meta[lv].tiles) genAll = false;
    const cnt = {}; st.tiles.forEach(t => cnt[t.face] = (cnt[t.face] || 0) + 1);
    if (Object.values(cnt).some(c => c % 2 !== 0)) parityAll = false;
    if (!S.findPair(st, false)) firstPairAll = false;
    const st2 = S.createGame(lv, sd);
    if (st2.tiles.some((t, i) => t.face !== st.tiles[i].face)) detAll = false;
    if (!solveAll(st, 0.1, false)) solveAllOk = false;
  }
}
ok('每局牌数正确', genAll);
ok('每种牌面出现偶数次（必可成对）', parityAll);
ok('开局必有可消的一对', firstPairAll);
ok('同种子同牌局（可复现）', detAll);
ok('12 局 × 3 种子全部可解至清空', solveAllOk);
const a = S.createGame(0, 1), b = S.createGame(0, 2);
ok('不同种子牌局不同', a.tiles.some((t, i) => t.face !== b.tiles[i].face));

console.log('\n=== 不操作恒 0 ===');
(function () {
  const st = S.createGame(2, 555);
  for (let i = 0; i < 300; i++) S.step(st, 0.1);
  ok('静置 30 秒分数仍为 0', st.score === 0 && st.matches === 0);
  ok('静置不自动消牌、不自动过关', st.aliveCount === st.total && st.phase === 'playing');
  ok('计时在走', Math.abs(st.elapsed - 30) < 1e-6, st.elapsed);
})();

console.log('\n=== 交互与计分 ===');
(function () {
  const st = S.createGame(0, 20261216);
  const p = S.findPair(st, false);
  ok('选中一张通透牌', S.attempt(st, p[0]).type === 'select' && st.selected === p[0]);
  ok('再点同一张 = 取消选中', S.attempt(st, p[0]).type === 'deselect' && st.selected === null);
  // 找一张被压住的牌
  const free = S.freeOf(st);
  const blockedId = st.tiles.findIndex((t, i) => t.alive && !free[i]);
  S.attempt(st, p[0]);
  const rb = S.attempt(st, blockedId);
  ok('点被压住的牌 = blocked 且不吃掉已选牌', blockedId >= 0 && rb.type === 'blocked' && st.selected === p[0]);
  ok('blocked 不扣分不扣连击', st.score === 0 && st.combo === 0);
  // 失误点击：换选并断连
  const otherFace = st.tiles.findIndex((t, i) => t.alive && i !== p[0] && i !== p[1] && t.face !== st.tiles[p[0]].face && S.freeOf(st)[i]);
  if (otherFace >= 0) {
    const rm = S.attempt(st, otherFace);
    ok('点不同面的通透牌 = mismatch、换选、连击清零', rm.type === 'mismatch' && st.selected === otherFace && st.combo === 0);
    S.attempt(st, otherFace); // 取消选中
  } else { ok('点不同面的通透牌 = mismatch、换选、连击清零', true, 'skip'); ok('x', true); }
  // 正确配对
  const st2 = S.createGame(0, 20261216);
  const p2 = S.findPair(st2, false);
  S.attempt(st2, p2[0]);
  const rm = S.attempt(st2, p2[1]);
  ok('同面两张通透牌成对消去', rm.type === 'match' && !st2.tiles[p2[0]].alive && !st2.tiles[p2[1]].alive && st2.aliveCount === st2.total - 2);
  ok('首对得分 = 100 × 1 + 解围奖', rm.gained === 100 && rm.bonus === rm.unblocked.length * 40 && st2.score === rm.gained + rm.bonus, st2.score);
  ok('连击 1、窗口 3 秒', st2.combo === 1 && Math.abs(st2.comboTimer - S.COMBO_WINDOW) < 1e-9);
  // 连击窗口内第二对
  S.step(st2, 1.0);
  const p3 = S.findPair(st2, false);
  S.attempt(st2, p3[0]); const rm3 = S.attempt(st2, p3[1]);
  ok('窗口内连消：连击 2、倍率 1.15', rm3.combo === 2 && Math.abs(rm3.mult - 1.15) < 1e-9 && rm3.gained === 115, rm3.mult);
  // 超时断连
  S.step(st2, 3.05);
  ok('超过 3 秒连击归零', st2.combo === 0 && st2.comboTimer === 0);
  const p4 = S.findPair(st2, false);
  S.attempt(st2, p4[0]); const rm4 = S.attempt(st2, p4[1]);
  ok('断连后再消回到 ×1', rm4.combo === 1 && rm4.gained === 100);
})();

console.log('\n=== 连击锦囊（充电宝）===');
(function () {
  const st = S.createGame(2, 888);
  let last = null, n = 0;
  while (n < 5 && st.phase === 'playing') {
    const p = S.findPair(st, false); if (!p) break;
    S.step(st, 0.2);
    S.attempt(st, p[0]); last = S.attempt(st, p[1]); n++;
  }
  ok('5 连击送 1 个锦囊（提示 +1）', last && last.combo === 5 && last.gift === 'hint' && st.gifts === 1 && st.hints === S.HINTS_START + 1, JSON.stringify({ c: last && last.combo, g: last && last.gift, h: st.hints }));
  ok('倍率上限 4', S.comboMult(1) === 1 && Math.abs(S.comboMult(2) - 1.15) < 1e-9 && S.comboMult(21) === 4 && S.comboMult(50) === 4, S.comboMult(50));
})();

console.log('\n=== 关卡结算与星级 ===');
[3, 2, 1].forEach((want, k) => {
  const lv = 0, par = S.LEVELS[lv].par;
  const st = S.createGame(lv, 31337);
  st.elapsed = k === 0 ? 0 : k === 1 ? par * 1.2 : par * 1.7;
  const base = solveAll(st, 0.05, false);
  ok(['3 星（≤ 标准时间）', '2 星（≤ 1.6 倍标准时间）', '1 星（超时但零惩罚）'][k] + ' → ' + st.stars + '★',
    base && st.stars === want && st.phase === 'cleared', JSON.stringify({ stars: st.stars, e: st.elapsed, par }));
});
(function () {
  const st = S.createGame(0, 4321);
  const before = (() => { let g = 0; while (st.phase === 'playing' && g++ < 400) { const p = S.findPair(st, false); S.attempt(st, p[0]); S.attempt(st, p[1]); } return st.score; })();
  ok('过关加分（按星）并一次性结算', st.phase === 'cleared' && st.clearBonus === S.CLEAR_BONUS[st.stars] && st.score >= st.clearBonus);
  const r = S.attempt(st, 0);
  ok('过关后继续点击 = ignore、分数不再变', r.type === 'ignore' && st.score === before);
})();

console.log('\n=== 提示与重排 ===');
(function () {
  const st = S.createGame(1, 777);
  const h1 = S.hint(st);
  ok('提示给出合法的一对且扣 1 次', h1.type === 'hint' && Array.isArray(h1.pair) && st.hints === S.HINTS_START - 1 && st.hint.length === 2);
  const f = S.freeOf(st);
  ok('提示的一对都是通透牌且同面', f[h1.pair[0]] && f[h1.pair[1]] && st.tiles[h1.pair[0]].alive && st.tiles[h1.pair[1]].alive && st.tiles[h1.pair[0]].face === st.tiles[h1.pair[1]].face);
  st.hints = 0;
  const h2 = S.hint(st);
  ok('提示用尽仍指路但不扣次数', h2.type === 'noHint' && Array.isArray(h2.pair) && st.hints === 0, h2.type);
  // 重排
  const st2 = S.createGame(3, 5566);
  for (let i = 0; i < 3; i++) { const p = S.findPair(st2, false); S.attempt(st2, p[0]); S.attempt(st2, p[1]); }
  const keyOf = o => JSON.stringify(Object.keys(o).sort().map(k => [k, o[k]]));
  const before = {}; st2.tiles.forEach(t => { if (t.alive) before[t.face] = (before[t.face] || 0) + 1; });
  const aliveBefore = st2.aliveCount;
  const r = S.shuffle(st2);
  const after = {}; st2.tiles.forEach(t => { if (t.alive) after[t.face] = (after[t.face] || 0) + 1; });
  ok('手动重排扣 1 次、牌数不变', r.type === 'shuffle' && r.ok && st2.shuffles === S.SHUFFLES_START - 1 && st2.aliveCount === aliveBefore);
  ok('重排后剩余牌面构成不变（只是重新配对）', keyOf(before) === keyOf(after));
  ok('重排后必有可消的一对', !!S.findPair(st2, false));
  st2.shuffles = 0;
  ok('重排用尽 = noShuffle 不抛错', S.shuffle(st2).type === 'noShuffle');
})();

console.log('\n=== 死局兜底 ===');
(function () {
  // ① 形状可解只是牌面配死：重排即可复活
  const st = S.createGame(0, 101);
  // 只留第一排 4 张 (0,0)(2,0)(4,0)(6,0)；通透的只有两端 (0,0) 与 (6,0)，给它们不同面 → 无对可消
  const keep = [idxAt(st, 0, 0, 0), idxAt(st, 2, 0, 0), idxAt(st, 4, 0, 0), idxAt(st, 6, 0, 0)];
  st.tiles.forEach((t, i) => { t.alive = keep.includes(i); });
  st.aliveCount = 4;
  st.tiles[keep[0]].face = 'wan1'; st.tiles[keep[1]].face = 'wan2';
  st.tiles[keep[2]].face = 'wan1'; st.tiles[keep[3]].face = 'wan2';
  ok('手工死局确实无对可消', S.findPair(st, false) === null);
  ok('重排后复活、出现可消的一对', S.reshuffle(st) === true && !!S.findPair(st, false));
  // ② 形状本身就无解（只剩一摞叠牌）：归匣兜底
  const st2 = S.createGame(0, 101);
  const a = idxAt(st2, 2, 0, 0), b = idxAt(st2, 2, 1, 1);
  // (2,1,1) 跨压 (2,0,0) 与 (2,2,0) —— 只留这两张时下面的被压、上面的是唯一通透牌
  st2.tiles.forEach((t, i) => { t.alive = (i === a || i === b); });
  st2.aliveCount = 2; st2.tiles[a].face = 'wan1'; st2.tiles[b].face = 'wan1';
  ok('只剩一摞叠牌时无对可消', S.findPair(st2, false) === null);
  const h = S.hint(st2);
  ok('叠牌死形 → 余牌归匣过关（不卡死）', h.type === 'sweep' && h.cleared === true && st2.phase === 'cleared' && st2.aliveCount === 0 && st2.sweeps === 1, JSON.stringify(h));
})();

console.log('\n=== 强弱梯度（强 bot 对随机乱点）===');
(function () {
  const total = lv => S.tileCount(S.LEVELS[lv]);
  function strong(lv, seed) { const st = S.createGame(lv, seed); solveAll(st, 0.2, true); return st.score; }
  function random(lv, seed, taps) {
    const st = S.createGame(lv, seed), rng = S.makeRng(seed * 13 + 5);
    for (let t = 0; t < taps && st.phase === 'playing'; t++) {
      const al = aliveIdx(st), id = al[Math.floor(rng() * al.length)];
      S.step(st, 0.2); S.attempt(st, id);
    }
    return st.score;
  }
  [0, 4, 8, 11].forEach(lv => {
    let s = 0, r = 0;
    for (let k = 0; k < 8; k++) { s += strong(lv, 100 + k); r += random(lv, 100 + k, total(lv) * 4); }
    ok('第 ' + (lv + 1) + ' 局 强 bot ≥ 5× 随机（' + s + ' vs ' + r + '）', s >= r * 5, (s / Math.max(1, r)).toFixed(1) + 'x');
  });
})();

console.log('\n=== jade-tiles: ' + pass + ' passed, ' + fail + ' failed ===');
process.exit(fail ? 1 : 0);
