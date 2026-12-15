/* 478 玉牌 · Jade Tiles — 纯逻辑内核（UMD，可在 Node 直接测）
 * 麻将纸牌（Mahjong Solitaire）：点选两张「同面且通透」的牌成对消去，清空整座牌阵。
 * 铁律：牌面用「逆推解法」分配 —— 先模拟一条合法的拆牌顺序，再给每一步的两个位置配同一张面，
 *       因此每一局生成出来必有解；无牌可消时自动重排同样走逆推，永远给得出下一步。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.JadeSim = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VERSION = '1.0.0';
  var COMBO_WINDOW = 3.0;      // 秒：连击窗口（两次成对间隔超过它就断连）
  var BASE = 100;              // 每对基础分
  var UNBLOCK_BONUS = 40;      // 每「解围」一张被压住的牌
  var CLEAR_BONUS = [0, 200, 400, 700]; // 按星级结算的过关奖励
  var HINTS_START = 3, SHUFFLES_START = 2, HINTS_MAX = 5, SHUFFLES_MAX = 4;
  var GIFT_EVERY = 5;          // 每 5 连击送一个锦囊（+1 提示，提示满了转 +1 重排）

  // ---- 确定性随机（mulberry32），保证同种子同牌局，测试可复现 ----
  function makeRng(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* 牌阵布局：每层 [z, x0, y0, cols, rows]
   * x / y 为「半格」坐标（一张牌占 2×2 半格），错开 1 个半格即砖缝式叠放；
   * 列间距 / 行间距为 2 个半格（相邻牌紧贴）。 */
  var LEVELS = [
    { par: 18, layers: [[0, 0, 0, 6, 3], [1, 2, 1, 4, 2], [2, 4, 2, 2, 1]] },                 // 28
    { par: 21, layers: [[0, 0, 0, 3, 3], [0, 8, 0, 3, 3], [1, 2, 1, 5, 2], [2, 4, 1, 3, 2]] }, // 34
    { par: 24, layers: [[0, 0, 0, 8, 4], [1, 2, 2, 4, 2]] },                                   // 40
    { par: 28, layers: [[0, 0, 0, 8, 5], [1, 3, 2, 4, 2], [2, 5, 3, 2, 1]] },                  // 50
    { par: 31, layers: [[0, 0, 0, 8, 5], [1, 2, 1, 6, 2], [2, 4, 2, 2, 2]] },                  // 56
    { par: 34, layers: [[0, 0, 0, 10, 5], [1, 3, 1, 4, 3], [2, 5, 2, 2, 1]] },                 // 64
    { par: 38, layers: [[0, 0, 0, 10, 5], [1, 3, 1, 6, 3], [2, 5, 2, 2, 2]] },                 // 72
    { par: 44, layers: [[0, 0, 0, 12, 5], [1, 3, 1, 6, 3], [2, 5, 2, 4, 2]] },                 // 86
    { par: 48, layers: [[0, 0, 0, 12, 5], [1, 2, 1, 8, 3], [2, 4, 1, 4, 3]] },                 // 96
    { par: 52, layers: [[0, 0, 0, 12, 6], [1, 2, 1, 8, 3], [2, 4, 2, 4, 2], [3, 6, 3, 2, 1]] },// 106
    { par: 60, layers: [[0, 0, 0, 14, 6], [1, 2, 1, 10, 3], [2, 4, 2, 6, 2]] },                // 126
    { par: 68, layers: [[0, 0, 0, 14, 6], [1, 2, 1, 10, 4], [2, 4, 2, 6, 3], [3, 6, 3, 2, 1]] }// 144
  ];

  function slotsOf(level) {
    var out = [];
    for (var i = 0; i < level.layers.length; i++) {
      var L = level.layers[i], z = L[0], x0 = L[1], y0 = L[2], c = L[3], r = L[4];
      for (var rr = 0; rr < r; rr++) for (var cc = 0; cc < c; cc++) out.push({ x: x0 + cc * 2, y: y0 + rr * 2, z: z });
    }
    return out;
  }

  function tileCount(level) {
    var n = 0;
    for (var i = 0; i < level.layers.length; i++) n += level.layers[i][3] * level.layers[i][4];
    return n;
  }

  // 34 张标准牌面 + 4 张花牌：每种牌最多两对（4 张），花牌每种一对 —— 共 72 对 = 144 张
  var SUITS = ['wan', 'tong', 'tiao'];
  var HONORS = ['east', 'south', 'west', 'north', 'zhong', 'fa', 'bai'];
  var FLOWERS = ['spring', 'summer', 'autumn', 'winter'];
  function facePairs() {
    var pairs = [], s, n, i;
    for (s = 0; s < 3; s++) for (n = 1; n <= 9; n++) { pairs.push(SUITS[s] + n); pairs.push(SUITS[s] + n); }
    for (i = 0; i < HONORS.length; i++) { pairs.push(HONORS[i]); pairs.push(HONORS[i]); }
    for (i = 0; i < FLOWERS.length; i++) pairs.push(FLOWERS[i]);
    return pairs;
  }

  function shuffleInPlace(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  /* 通透判定：
   *  ① 顶面：没有更高层的牌压在自己身上（矩形有正面积重叠：|dx|<2 且 |dy|<2）→ 否则被压
   *  ② 两侧：同层里左侧紧邻（-2 ≤ dx < 0 且 |dy|<2）与右侧紧邻（0 < dx ≤ 2 且 |dy|<2）都有人 → 夹死
   *  左右至少一侧空 = 可抽出 = 通透 */
  function freeMask(slots, alive) {
    var n = slots.length, free = new Array(n), i, j, k;
    for (i = 0; i < n; i++) {
      if (!alive[i]) { free[i] = false; continue; }
      var a = slots[i], ok = true;
      for (j = 0; j < n; j++) {
        if (j === i || !alive[j]) continue;
        var b = slots[j];
        if (b.z > a.z && Math.abs(b.x - a.x) < 2 && Math.abs(b.y - a.y) < 2) { ok = false; break; }
      }
      if (!ok) { free[i] = false; continue; }
      var left = false, right = false;
      for (k = 0; k < n; k++) {
        if (k === i || !alive[k]) continue;
        var c = slots[k];
        if (c.z !== a.z) continue;
        var dx = c.x - a.x, dy = c.y - a.y;
        if (dy <= -2 || dy >= 2) continue;
        if (dx < 0 && dx >= -2) left = true;
        else if (dx > 0 && dx <= 2) right = true;
        if (left && right) break;
      }
      free[i] = !(left && right);
    }
    return free;
  }

  /* 逆推分配：在「还活着的槽位」上模拟一条合法的拆牌顺序，
   * 每一步从「此刻同时通透」的牌里挑两张配成同一面再一起拿掉 —— 反过来就是一步解。
   * 注意必须「同时通透」：先拿一张再挑第二张会让第二张只是因为第一张走了才通透，
   * 而玩家出牌时两张牌在拿之前都得是通透的，那样的配对接不上。
   * 只剩 1 张通透牌时这一步走不通（典型是最后剩一摞叠牌），返回 null 换随机重试。 */
  function assignPairs(slots, aliveIdx, pairFaces, rng) {
    var n = slots.length, alive = new Array(n), i, a;
    for (i = 0; i < n; i++) alive[i] = false;
    for (a = 0; a < aliveIdx.length; a++) alive[aliveIdx[a]] = true;
    var faces = new Array(n), p = 0, remain = aliveIdx.length, guard = 0;
    while (remain > 0) {
      if (++guard > n + 8) return null;
      var free = freeMask(slots, alive), cand = [];
      for (i = 0; i < n; i++) if (alive[i] && free[i]) cand.push(i);
      if (cand.length < 2) return null;
      var k1 = Math.floor(rng() * cand.length);
      var i1 = cand[k1]; cand.splice(k1, 1);
      var i2 = cand[Math.floor(rng() * cand.length)];
      alive[i1] = false; alive[i2] = false; remain -= 2;
      var f = pairFaces[p++];
      faces[i1] = f; faces[i2] = f;
    }
    if (remain !== 0) return null;
    return faces;
  }

  function generate(levelIndex, seed) {
    var level = LEVELS[levelIndex % LEVELS.length];
    var slots = slotsOf(level), n = slots.length;
    var rng = makeRng(seed);
    var pairs = shuffleInPlace(facePairs(), rng).slice(0, n / 2);
    var idx = [];
    for (var k = 0; k < n; k++) idx.push(k);
    for (var attempt = 0; attempt < 30; attempt++) {
      var faces = assignPairs(slots, idx, pairs, rng);
      if (!faces) continue;
      var tiles = [];
      for (var m = 0; m < n; m++) tiles.push({ id: m, face: faces[m], alive: true, x: slots[m].x, y: slots[m].y, z: slots[m].z });
      return tiles;
    }
    return null;
  }

  function comboMult(combo) {
    if (combo <= 1) return 1;
    return Math.min(4, 1 + 0.15 * (combo - 1));
  }

  function freeOf(st) {
    var alive = new Array(st.tiles.length);
    for (var i = 0; i < st.tiles.length; i++) alive[i] = st.tiles[i].alive;
    return freeMask(st.slots, alive);
  }

  function createGame(levelIndex, seed) {
    var lvl = levelIndex % LEVELS.length;
    var s = (seed == null ? (Date.now() & 0x7fffffff) : seed) >>> 0 || 1;
    var tiles = generate(lvl, s);
    if (!tiles) tiles = generate(lvl, s + 7919) || [];
    var st = {
      levelIndex: lvl, level: LEVELS[lvl], slots: slotsOf(LEVELS[lvl]),
      tiles: tiles, aliveCount: tiles.length, total: tiles.length,
      phase: 'playing', selected: null, hint: null,
      score: 0, matches: 0, combo: 0, maxCombo: 0, comboTimer: 0, elapsed: 0,
      hints: HINTS_START, shuffles: SHUFFLES_START, gifts: 0,
      stars: 0, clearBonus: 0, autoShuffles: 0, sweeps: 0, unblocks: 0,
      seed: s, rng: makeRng((s ^ 0x9e3779b9) >>> 0), last: null, events: []
    };
    return st;
  }

  function step(st, dt) {
    if (st.phase !== 'playing' || !(dt > 0)) return;
    st.elapsed += dt;
    if (st.comboTimer > 0) {
      st.comboTimer -= dt;
      if (st.comboTimer <= 0) { st.comboTimer = 0; st.combo = 0; }
    }
  }

  function aliveOf(st) {
    var a = new Array(st.tiles.length);
    for (var i = 0; i < st.tiles.length; i++) a[i] = st.tiles[i].alive;
    return a;
  }

  /* 找一对可消的牌：从通透牌里按同面分组；
   * smart=true 时优先挑「消掉后能解围最多牌」的那一对（提示用，更像人找的牌）。 */
  function findPair(st, smart) {
    var free = freeOf(st), byFace = {}, i;
    for (i = 0; i < st.tiles.length; i++) {
      var t = st.tiles[i];
      if (!t.alive || !free[i]) continue;
      if (byFace[t.face] === undefined) byFace[t.face] = [];
      byFace[t.face].push(i);
    }
    var best = null, bestScore = -1;
    for (var f in byFace) {
      var list = byFace[f];
      if (list.length < 2) continue;
      if (!smart) return [list[0], list[1]];
      for (var a = 0; a < list.length; a++) for (var b = a + 1; b < list.length; b++) {
        var alive = aliveOf(st);
        alive[list[a]] = false; alive[list[b]] = false;
        var after = freeMask(st.slots, alive), sc = 0;
        for (i = 0; i < st.tiles.length; i++) if (alive[i] && after[i] && !free[i]) sc++;
        if (sc > bestScore) { bestScore = sc; best = [list[a], list[b]]; }
      }
    }
    return best;
  }

  function reshuffle(st) {
    var aliveIdx = [], i;
    for (i = 0; i < st.tiles.length; i++) if (st.tiles[i].alive) aliveIdx.push(i);
    if (!aliveIdx.length) return true;
    if (aliveIdx.length % 2) return false;
    var counts = {}, pool = [], f;
    for (i = 0; i < aliveIdx.length; i++) { f = st.tiles[aliveIdx[i]].face; counts[f] = (counts[f] || 0) + 1; }
    for (f in counts) {
      if (counts[f] % 2) return false;
      for (var p = 0; p < counts[f] / 2; p++) pool.push(f);
    }
    var snapshot = pool.slice(), tries;
    for (tries = 0; tries < 48; tries++) {
      var faces = assignPairs(st.slots, aliveIdx, shuffleInPlace(snapshot.slice(), st.rng), st.rng);
      if (!faces) continue;
      for (i = 0; i < aliveIdx.length; i++) st.tiles[aliveIdx[i]].face = faces[aliveIdx[i]];
      st.selected = null; st.hint = null;
      return true;
    }
    return false;
  }

  function finishClear(st) {
    st.phase = 'cleared';
    var par = st.level.par;
    st.stars = st.elapsed <= par ? 3 : st.elapsed <= par * 1.6 ? 2 : 1;
    st.clearBonus = CLEAR_BONUS[st.stars];
    st.score += st.clearBonus;
  }

  /* 余牌归匣：若剩下的形状本身已无解（典型是只余一摞叠牌，怎么换牌面都抽不出来），
   * 剩余牌直接收走、不再另计分 —— 零惩罚兜底，玩家不会卡死在一盘死局里。 */
  function sweep(st) {
    var cnt = 0, i;
    for (i = 0; i < st.tiles.length; i++) if (st.tiles[i].alive) { st.tiles[i].alive = false; cnt++; }
    st.aliveCount = 0; st.selected = null; st.hint = null; st.sweeps++;
    finishClear(st);
    return cnt;
  }

  /* 无牌可消时：先重排牌面（逆推保证新局有解）；形状本身无解才归匣。 */
  function breakDeadEnd(st) {
    if (reshuffle(st)) return 'shuffled';
    sweep(st);
    return 'swept';
  }

  function attempt(st, id) {
    st.events.length = 0;
    if (st.phase !== 'playing') return (st.last = { type: 'ignore' });
    var t = st.tiles[id];
    if (!t || !t.alive) return (st.last = { type: 'ignore' });
    var free = freeOf(st);
    if (!free[id]) {
      var blocked = { type: 'blocked', id: id };
      st.events.push(blocked); return (st.last = blocked);
    }
    if (st.selected === id) { st.selected = null; st.hint = null; return (st.last = { type: 'deselect', id: id }); }
    if (st.selected == null || !st.tiles[st.selected].alive) {
      st.selected = id; st.hint = null; return (st.last = { type: 'select', id: id });
    }
    var a = st.tiles[st.selected];
    if (a.face !== t.face) {
      st.combo = 0; st.comboTimer = 0; st.selected = id; st.hint = null;
      return (st.last = { type: 'mismatch', a: a.id, b: id });
    }
    // —— 成对消去 ——
    a.alive = false; t.alive = false;
    var after = freeOf(st), unblocked = [], i;
    for (i = 0; i < st.tiles.length; i++) if (st.tiles[i].alive && after[i] && !free[i]) unblocked.push(i);
    st.aliveCount -= 2; st.matches++;
    st.combo = st.comboTimer > 0 ? st.combo + 1 : 1;
    if (st.combo > st.maxCombo) st.maxCombo = st.combo;
    st.comboTimer = COMBO_WINDOW;
    var mult = comboMult(st.combo);
    var gained = Math.round(BASE * mult), bonus = unblocked.length * UNBLOCK_BONUS;
    st.unblocks += unblocked.length;
    st.score += gained + bonus;
    var gift = null;
    if (st.combo % GIFT_EVERY === 0) {
      if (st.hints < HINTS_MAX) { st.hints++; gift = 'hint'; st.gifts++; }
      else if (st.shuffles < SHUFFLES_MAX) { st.shuffles++; gift = 'shuffle'; st.gifts++; }
    }
    st.selected = null; st.hint = null;
    var res = {
      type: 'match', a: a.id, b: t.id, face: st.tiles[t.id].face, gained: gained, bonus: bonus,
      unblocked: unblocked, mult: mult, combo: st.combo, gift: gift, cleared: false, stars: 0, clearBonus: 0
    };
    if (st.aliveCount === 0) {
      finishClear(st);
      res.cleared = true; res.stars = st.stars; res.clearBonus = st.clearBonus;
    } else if (!findPair(st)) {
      var how = breakDeadEnd(st);
      st.autoShuffles++;
      res.autoShuffle = how === 'shuffled';
      res.shuffled = how === 'shuffled';
      res.swept = how === 'swept';
      if (res.swept) {
        res.cleared = true; res.stars = st.stars; res.clearBonus = st.clearBonus;
        st.events.push({ type: 'sweep' });
      } else {
        st.events.push({ type: 'autoShuffle', ok: true });
      }
    }
    return (st.last = res);
  }

  function hint(st) {
    if (st.phase !== 'playing') return { type: 'ignore' };
    var pair = findPair(st, true);
    if (!pair) {
      var how = breakDeadEnd(st); st.autoShuffles++;
      return {
        type: how === 'swept' ? 'sweep' : 'reshuffled', ok: how === 'shuffled',
        pair: findPair(st, true), cleared: st.phase === 'cleared', stars: st.stars, clearBonus: st.clearBonus
      };
    }
    if (st.hints <= 0) return { type: 'noHint', pair: pair };
    st.hints--; st.selected = null; st.hint = pair;
    return { type: 'hint', pair: pair, hints: st.hints };
  }

  function shuffle(st) {
    if (st.phase !== 'playing') return (st.last = { type: 'ignore' });
    if (st.shuffles <= 0) return (st.last = { type: 'noShuffle', shuffles: 0 });
    st.shuffles--;
    var ok = reshuffle(st);
    return (st.last = { type: 'shuffle', ok: ok, shuffles: st.shuffles });
  }

  function levelMeta() {
    var out = [];
    for (var i = 0; i < LEVELS.length; i++) out.push({ index: i, tiles: tileCount(LEVELS[i]), par: LEVELS[i].par });
    return out;
  }

  return {
    VERSION: VERSION, COMBO_WINDOW: COMBO_WINDOW, BASE: BASE, UNBLOCK_BONUS: UNBLOCK_BONUS,
    CLEAR_BONUS: CLEAR_BONUS, HINTS_START: HINTS_START, SHUFFLES_START: SHUFFLES_START,
    HINTS_MAX: HINTS_MAX, SHUFFLES_MAX: SHUFFLES_MAX, GIFT_EVERY: GIFT_EVERY,
    LEVELS: LEVELS, SUITS: SUITS, HONORS: HONORS, FLOWERS: FLOWERS,
    makeRng: makeRng, slotsOf: slotsOf, tileCount: tileCount, facePairs: facePairs,
    freeMask: freeMask, freeOf: freeOf, generate: generate, createGame: createGame,
    comboMult: comboMult, step: step, findPair: findPair, attempt: attempt, hint: hint,
    shuffle: shuffle, reshuffle: reshuffle, levelMeta: levelMeta
  };
});
