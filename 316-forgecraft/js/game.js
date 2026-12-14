/*
 * game.js — 《匠坊 · 一炉百器》纯逻辑层（浏览器 + Node 双用）
 * 不依赖 DOM / Canvas，可被 Node require 跑冒烟与 AI 对照。
 *
 * 核心循环（合成经营 + 充电宝）：
 *   挖矿(mine, 耗 1 燃料) → 同阶合成(merge, 耗 1 燃料, 价值 3^(t-1) 凸增长) → 交件(deliver, 免费, 得币)
 *   台面格数有限 + 燃料有限 = 真空间/资源优化：合成越深币越多，但占格且耗燃料。
 */
(function (global) {
  'use strict';

  var MAX_TIER = 8;
  function VALUE(t) { return Math.pow(3, t - 1); } // 1,3,9,27,81,243,729,2187

  // 关卡配置（递进：台面变大、燃料变多）。target 由冒烟实测回填。
  var LEVELS = [
    { cols: 4, rows: 3, fuel: 18, target: 21,  target2: 24,  target3: 29  },
    { cols: 4, rows: 4, fuel: 24, target: 28,  target2: 31,  target3: 36  },
    { cols: 5, rows: 4, fuel: 30, target: 35,  target2: 42,  target3: 51  },
    { cols: 5, rows: 4, fuel: 38, target: 44,  target2: 64,  target3: 86  },
    { cols: 5, rows: 5, fuel: 46, target: 53,  target2: 77,  target3: 103 },
    { cols: 6, rows: 5, fuel: 56, target: 64,  target2: 88,  target3: 114 },
    { cols: 6, rows: 5, fuel: 66, target: 76,  target2: 156, target3: 234 },
    { cols: 6, rows: 6, fuel: 80, target: 92,  target2: 176, target3: 258 }
  ];

  function makeLevel(i) {
    var c = LEVELS[i] || LEVELS[LEVELS.length - 1];
    var n = c.cols * c.rows;
    // 炉台放在中心偏上，避免边角
    var forge = Math.floor(n / 2) - Math.floor(c.cols / 2);
    if (forge < 0) forge = 0;
    if (forge >= n) forge = n - 1;
    return {
      cols: c.cols, rows: c.rows, n: n, forge: forge,
      fuelMax: c.fuel, target: c.target, target2: c.target2, target3: c.target3
    };
  }

  function createState(levelIdx, opt) {
    opt = opt || {};
    var L = makeLevel(levelIdx);
    var st = {
      level: levelIdx,
      cols: L.cols, rows: L.rows, n: L.n, forge: L.forge,
      fuelMax: L.fuelMax, fuel: L.fuelMax,
      target: L.target, target2: L.target2, target3: L.target3,
      grid: new Array(L.n).fill(null),
      score: 0, sel: -1, over: false, win: false, stars: 0,
      combo: 0, lastTier: 0,
      seed: opt.seed != null ? opt.seed : 1,
      _rng: opt.seed != null ? opt.seed : 1,
      moves: 0
    };
    st.grid[L.forge] = { forge: true }; // 炉台格：不可放料
    return st;
  }

  // 确定性 RNG（冒烟可复现）
  function rng(st) {
    st._rng = (st._rng * 1103515245 + 12345) & 0x7fffffff;
    return st._rng / 0x7fffffff;
  }

  function emptyCells(st) {
    var r = [];
    for (var i = 0; i < st.n; i++) {
      if (i !== st.forge && st.grid[i] === null) r.push(i);
    }
    return r;
  }

  function mine(st) {
    if (st.over) return { ok: false, why: 'over' };
    if (st.fuel <= 0) return { ok: false, why: 'nofuel' };
    var ec = emptyCells(st);
    if (!ec.length) return { ok: false, why: 'full' };
    var idx = ec[Math.floor(rng(st) * ec.length)];
    st.grid[idx] = { tier: 1 };
    st.fuel--;
    st.moves++;
    st.sel = -1;
    return { ok: true, idx: idx };
  }

  function merge(st, a, b) {
    if (st.over) return { ok: false, why: 'over' };
    if (a == null || b == null || a === b) return { ok: false, why: 'args' };
    if (a === st.forge || b === st.forge) return { ok: false, why: 'forge' };
    var A = st.grid[a], B = st.grid[b];
    if (!A || !B || A.forge || B.forge) return { ok: false, why: 'empty' };
    if (A.tier !== B.tier) return { ok: false, why: 'tier' };
    if (A.tier >= MAX_TIER) return { ok: false, why: 'maxtier' };
    if (st.fuel <= 0) return { ok: false, why: 'nofuel' };
    B.tier = A.tier + 1;
    st.grid[a] = null;
    st.fuel--;
    st.moves++;
    return { ok: true, a: a, b: b, tier: B.tier };
  }

  function deliver(st, i) {
    if (st.over) return { ok: false, why: 'over' };
    if (i === st.forge) return { ok: false, why: 'forge' };
    var it = st.grid[i];
    if (!it || it.forge) return { ok: false, why: 'empty' };
    var v = VALUE(it.tier);
    st.score += v;
    st.grid[i] = null;
    st.moves++;
    if (it.tier >= st.lastTier) st.combo++; else st.combo = 0;
    st.lastTier = it.tier;
    return { ok: true, idx: i, tier: it.tier, value: v };
  }

  function finish(st) {
    if (st.over) return st;
    for (var i = 0; i < st.n; i++) {
      if (i !== st.forge && st.grid[i] && !st.grid[i].forge) deliver(st, i);
    }
    st.over = true;
    st.win = st.score >= st.target;
    st.stars = st.win
      ? (st.score >= st.target3 ? 3 : st.score >= st.target2 ? 2 : 1)
      : 0;
    return st;
  }

  // —— AI 对照 ——
  function findPair(st) {
    var byTier = {};
    for (var i = 0; i < st.n; i++) {
      var it = st.grid[i];
      if (it && !it.forge) {
        if (!byTier[it.tier]) byTier[it.tier] = [];
        byTier[it.tier].push(i);
        if (byTier[it.tier].length >= 2) return [byTier[it.tier][0], byTier[it.tier][1]];
      }
    }
    return null;
  }
  function findTier(st, t) {
    for (var i = 0; i < st.n; i++) {
      var it = st.grid[i];
      if (it && !it.forge && it.tier === t) return i;
    }
    return -1;
  }
  function lowestItem(st) {
    var best = -1, bt = 99;
    for (var i = 0; i < st.n; i++) {
      var it = st.grid[i];
      if (it && !it.forge && it.tier < bt) { bt = it.tier; best = i; }
    }
    return best;
  }

  function aiStep(st, kind) {
    if (st.over) return { type: 'finish' };
    if (kind === 'noop') return { type: 'noop' };
    if (kind === 'greedy') {
      // 只挖矿、挖到就交 t1，绝不合成
      if (st.fuel > 0 && emptyCells(st).length) return { type: 'mine' };
      var t1 = findTier(st, 1);
      if (t1 >= 0) return { type: 'deliver', i: t1 };
      return { type: 'finish' };
    }
    if (kind === 'random') {
      if (st.fuel > 0 && rng(st) < 0.5) return { type: 'mine' };
      var pr = findPair(st);
      if (pr && rng(st) < 0.6) return { type: 'merge', a: pr[0], b: pr[1] };
      var li = lowestItem(st);
      if (li >= 0) return { type: 'deliver', i: li };
      if (st.fuel > 0) return { type: 'mine' };
      return { type: 'finish' };
    }
    if (kind === 'smart') {
      // 平衡二叉树式合成：有对就合、有空就挖、卡住就交最低阶腾格
      var pr2 = findPair(st);
      if (pr2 && st.fuel > 0) return { type: 'merge', a: pr2[0], b: pr2[1] };
      if (st.fuel > 0 && emptyCells(st).length) return { type: 'mine' };
      var li2 = lowestItem(st);
      if (li2 >= 0) return { type: 'deliver', i: li2 };
      return { type: 'finish' };
    }
    return { type: 'noop' };
  }

  function runAI(st, kind, maxSteps) {
    var s = 0;
    while (!st.over && s < (maxSteps || 4000)) {
      var act = aiStep(st, kind);
      if (act.type === 'mine') mine(st);
      else if (act.type === 'merge') merge(st, act.a, act.b);
      else if (act.type === 'deliver') deliver(st, act.i);
      else if (act.type === 'finish') { finish(st); break; }
      else if (act.type === 'noop') break;
      s++;
    }
    if (!st.over) finish(st);
    return st;
  }

  var API = {
    MAX_TIER: MAX_TIER, VALUE: VALUE, LEVELS: LEVELS,
    makeLevel: makeLevel, createState: createState, rng: rng,
    emptyCells: emptyCells, mine: mine, merge: merge, deliver: deliver, finish: finish,
    findPair: findPair, findTier: findTier, lowestItem: lowestItem,
    aiStep: aiStep, runAI: runAI
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (global) global.SC316_GAME = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
