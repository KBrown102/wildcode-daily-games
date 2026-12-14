/*
 * 溪畔合成 · Streamside Merge — 纯逻辑层（零 DOM 依赖，UMD 双跑）
 * 只负责状态与规则：生成/放置/合并/揭示/解锁。渲染与输入在 render.js / index.html。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.STREAMMERGE = root.STREAMMERGE || {}; root.STREAMMERGE.Game = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const COLS = 6;
  const ROWS = 6;
  const MAXTIER = 7;

  const NAMES = {
    1: '苔石', 2: '溪灯', 3: '石阶', 4: '拱桥',
    5: '荷塘', 6: '听溪亭', 7: '月川'
  };
  // 拾得诗：首次合成出该阶即浮出一句（tier1 起始即给）
  const POETRY = {
    1: '溪水落下第一块石头，路就开始了。',
    2: '点一盏灯在溪边，夜路就有了方向。',
    3: '一级一级，不必一次登顶。',
    4: '弯下身，才把两岸接住。',
    5: '水静了，花自己就开了。',
    6: '坐下听一会儿，比赶路重要。',
    7: '溪水不急着到海，它把每段都走成了风景。'
  };

  function createState() {
    return {
      cols: COLS, rows: ROWS, maxTier: MAXTIER,
      grid: new Array(COLS * ROWS).fill(0),
      score: 0,
      discovered: new Array(MAXTIER + 1).fill(false),
      reveal: null,          // {tier, line, t}
      autoAccum: 0,
      bornStones: 0          // 已生成的 tier1 数量（统计/彩蛋用）
    };
  }

  function idx(r, c) { return r * COLS + c; }
  function rc(i) { return { r: Math.floor(i / COLS), c: i % COLS }; }

  function emptySlots(s) {
    const a = [];
    for (let i = 0; i < s.grid.length; i++) if (s.grid[i] === 0) a.push(i);
    return a;
  }
  function isFull(s) { return emptySlots(s).length === 0; }

  function value(t) { return t * t * 5; }

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
  }

  function start(s) {
    s.grid.fill(0);
    s.score = 0;
    s.discovered.fill(false);
    s.reveal = null;
    s.autoAccum = 0;
    s.bornStones = 0;
    const slots = emptySlots(s);
    shuffle(slots);
    const n = Math.min(5, slots.length);
    for (let i = 0; i < n; i++) { s.grid[slots[i]] = 1; s.bornStones++; }
    s.discovered[1] = true;
    s.reveal = { tier: 1, line: POETRY[1], t: Date.now() };
    return s;
  }

  // 在随机空格放一颗 tier 级石头；满盘返回 -1
  function spawn(s, tier) {
    const slots = emptySlots(s);
    if (!slots.length) return -1;
    const k = slots[Math.floor(Math.random() * slots.length)];
    s.grid[k] = tier;
    if (tier === 1) s.bornStones++;
    return k;
  }

  // 玩家手动滴落：多给一点 tier2 的甜头（小概率），其余 tier1
  function manualSpawn(s) {
    if (isFull(s)) return -1;
    const t = Math.random() < 0.18 ? 2 : 1;
    return spawn(s, t);
  }

  // 把 from 拖到 to：空位=移动；同类且未满级=合并升阶；否则回弹
  function doMerge(s, from, to) {
    if (from === to) return { merged: false, reason: 'same' };
    const a = s.grid[from], b = s.grid[to];
    if (b === 0) {
      s.grid[to] = a; s.grid[from] = 0;
      return { merged: false, moved: true };
    }
    if (a === b && a > 0 && a < s.maxTier) {
      const nt = a + 1;
      s.grid[to] = nt;
      s.grid[from] = 0;
      s.score += value(nt);
      let first = false;
      if (!s.discovered[nt]) {
        s.discovered[nt] = true;
        first = true;
        s.reveal = { tier: nt, line: POETRY[nt], t: Date.now() };
      }
      return { merged: true, newTier: nt, firstDiscover: first, line: first ? POETRY[nt] : null };
    }
    return { merged: false, reason: 'mismatch' };
  }

  // 放流：把一颗石头送回溪里（移除，零惩罚）
  function release(s, i) {
    if (s.grid[i] > 0) { s.grid[i] = 0; return true; }
    return false;
  }

  // 自动滴落（由 index 的 rAF 以 dt 毫秒驱动）
  function tick(s, dt) {
    s.autoAccum += dt;
    const interval = 3200;
    if (s.autoAccum >= interval) {
      s.autoAccum = 0;
      if (!isFull(s)) {
        const t = Math.random() < 0.12 ? 2 : 1;
        return spawn(s, t);
      }
    }
    return -1;
  }

  function poemCount(s) {
    let n = 0;
    for (let t = 1; t <= s.maxTier; t++) if (s.discovered[t]) n++;
    return n;
  }
  function allDiscovered(s) {
    for (let t = 1; t <= s.maxTier; t++) if (!s.discovered[t]) return false;
    return true;
  }
  // 是否还存在可合并对（用于软锁提示，非阻塞）
  function hasMerge(s) {
    const seen = {};
    for (let i = 0; i < s.grid.length; i++) {
      const v = s.grid[i];
      if (v > 0 && v < s.maxTier) {
        if (seen[v]) return true;
        seen[v] = true;
      }
    }
    return false;
  }

  return {
    COLS, ROWS, MAXTIER, NAMES, POETRY,
    createState, start, spawn, manualSpawn, doMerge, release, tick,
    isFull, emptySlots, value, poemCount, allDiscovered, hasMerge, rc, idx
  };
});
