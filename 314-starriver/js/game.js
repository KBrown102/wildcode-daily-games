// 星河·一灯引 —— 纯逻辑层（浏览器与 Node 通用，可 require）
// 机制：点一下放一盏星灯（消耗灯量）→ 灯顺星河向左漂 → 你用指针/手指带它上下穿行 → 飘过星屑诗眼即点亮 → 灯出界即这一趟结束
(function (global) {
  'use strict';

  const SC314 = {};
  SC314.W = 900;
  SC314.H = 620;

  SC314.FLOW = 40;        // 星屑左流速度 px/s
  SC314.LVX = -150;       // 星灯左行速度 px/s（比星屑快，一趟能扫过整条河）
  SC314.R_GRAZE = 46;     // 点亮半径
  SC314.LIFE = 7.0;       // 星灯寿命 s（一趟的时长）
  SC314.LANTERN_VY = 360; // 星灯竖向跟随指针的最大速度 px/s（带一点惯性）
  SC314.BAND_TOP = 0.22;  // 星河带（星屑流动的竖直区域）
  SC314.BAND_BOT = 0.78;

  const VERSE_POOL = ['山月', '风雪', '归舟', '远星', '静夜', '云松', '泉鸣', '梅影',
    '鹤梦', '琴心', '流光', '清辉', '星河', '晚渡', '空山', '松涛', '渔火', '听涛'];

  // B ≈ 0.8·M：必须靠「一趟灯串起多颗」才够用，好操作可达全亮
  SC314.LEVELS = [
    { M: 14, B: 12, interval: 2.60 },
    { M: 16, B: 13, interval: 2.44 },
    { M: 18, B: 15, interval: 2.28 },
    { M: 20, B: 16, interval: 2.12 },
    { M: 22, B: 18, interval: 1.96 },
    { M: 25, B: 20, interval: 1.80 },
    { M: 28, B: 23, interval: 1.64 },
    { M: 30, B: 24, interval: 1.48 }
  ];
  SC314.NAMES = ['初灯', '引星', '穿河', '连辉', '乱芒', '回澜', '满天', '一河'];

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  SC314.mulberry32 = mulberry32;
  SC314.pickVerse = function (rng) { return VERSE_POOL[Math.floor(rng() * VERSE_POOL.length)]; };

  SC314.genLevel = function (seed, level) {
    const cfg = SC314.LEVELS[level];
    const rng = mulberry32((seed >>> 0) * 100003 + level * 7919 + 13);
    const motes = [];
    let t = 1.2;
    for (let i = 0; i < cfg.M; i++) {
      const y = SC314.H * SC314.BAND_TOP + rng() * (SC314.H * (SC314.BAND_BOT - SC314.BAND_TOP));
      motes.push({
        id: i, y: y, t0: t, x: SC314.W + 40,
        spawned: false, exited: false, lit: false, litBy: -1,
        verse: SC314.pickVerse(rng), note: i % 5
      });
      t += cfg.interval * (0.82 + rng() * 0.36);
    }
    return { level: level, M: cfg.M, B: cfg.B, motes: motes, spawnEnd: t };
  };

  SC314.createState = function (seed, level) {
    const lv = SC314.genLevel(seed, level);
    return {
      seed: seed, level: level,
      time: 0, motes: lv.motes, M: lv.M, B: lv.B,
      budget: lv.B, lantern: null, aimY: SC314.H * 0.5,
      litCount: 0, score: 0, bestChain: 0,
      over: false, win: false, stars: 0,
      _rng: mulberry32((seed >>> 0) ^ (level * 2654435761)), _ai: 'none'
    };
  };

  SC314.releaseAt = function (st, x, y) {
    if (st.over || st.budget <= 0 || st.lantern) return false;
    y = Math.max(40, Math.min(SC314.H - 40, y || st.aimY));
    st.budget--;
    st.lantern = { x: SC314.W - 40, y: y, age: 0, hit: 0 };
    st.aimY = y;
    return true;
  };

  function allResolved(st) {
    for (let i = 0; i < st.motes.length; i++) {
      const m = st.motes[i];
      if (!m.lit && !m.exited) return false;
    }
    return true;
  }

  SC314.update = function (st, dt) {
    if (st.over) return;
    if (dt !== dt || dt < 0) dt = 0;
    if (dt > 0.05) dt = 0.05;
    st.time += dt;

    for (let i = 0; i < st.motes.length; i++) {
      const m = st.motes[i];
      if (!m.spawned && m.t0 <= st.time) { m.spawned = true; m.x = SC314.W + 40; }
    }
    for (let i = 0; i < st.motes.length; i++) {
      const m = st.motes[i];
      if (m.spawned && !m.exited) { m.x -= SC314.FLOW * dt; if (m.x < -40) m.exited = true; }
    }
    if (st.lantern) {
      const L = st.lantern;
      L.age += dt;
      L.x += SC314.LVX * dt;
      const dy = st.aimY - L.y;
      const step = Math.max(-SC314.LANTERN_VY * dt, Math.min(SC314.LANTERN_VY * dt, dy));
      L.y += step;
      for (let j = 0; j < st.motes.length; j++) {
        const m = st.motes[j];
        if (!m.spawned || m.exited || m.lit) continue;
        const dx = L.x - m.x, dy2 = L.y - m.y;
        if (dx * dx + dy2 * dy2 <= SC314.R_GRAZE * SC314.R_GRAZE) {
          m.lit = true; m.litBy = 1; L.hit++; st.litCount++;
          st.score += 100;
          if (L.hit > 1) st.score += 60 * (L.hit - 1);
          if (L.hit > st.bestChain) st.bestChain = L.hit;
        }
      }
      if (L.x < -30 || L.age > SC314.LIFE) st.lantern = null;
    }

    if (allResolved(st) && !st.lantern) {
      st.over = true;
      st.win = st.litCount >= Math.ceil(st.M * 0.6);
      if (st.win) { // 收尾奖励全挂 win ⇒ noop（未通关）恒 0
        st.score += (st.litCount === st.M ? 300 : 0);
        st.score += st.budget * 120;
      }
      st.stars = st.litCount >= st.M ? 3
        : (st.litCount >= Math.ceil(st.M * 0.85) ? 2
          : (st.litCount >= Math.ceil(st.M * 0.6) ? 1 : 0));
    }
  };

  function hasSpawnedUnlit(st) {
    for (let i = 0; i < st.motes.length; i++) {
      const m = st.motes[i];
      if (m.spawned && !m.exited && !m.lit) return true;
    }
    return false;
  }

  function nearestUnlitY(st) {
    let best = -1, bestx = 1e9;
    for (let i = 0; i < st.motes.length; i++) {
      const m = st.motes[i];
      if (m.lit || m.exited) continue;
      const cx = st.lantern ? Math.abs(m.x - st.lantern.x) : (SC314.W - m.x);
      if (cx < bestx) { bestx = cx; best = m.y; }
    }
    return best < 0 ? (SC314.H * 0.5) : best;
  }

  SC314.aiStep = function (st, dt, mode) {
    if (st.over) return;
    if (mode === 'none') return;
    if (mode === 'random') {
      if (!st.lantern && st.budget > 0 && st._rng() < 0.05) {
        SC314.releaseAt(st, SC314.W - 40, 90 + st._rng() * (SC314.H - 180));
      }
      if (st.lantern) st.aimY = 90 + st._rng() * (SC314.H - 180);
      return;
    }
    // greedy：没灯就放（但别在河面还空着时白白浪费一盏），有灯就瞄准最近的未点亮星屑
    if (!st.lantern && st.budget > 0 && hasSpawnedUnlit(st)) {
      SC314.releaseAt(st, SC314.W - 40, nearestUnlitY(st));
    }
    if (st.lantern) st.aimY = nearestUnlitY(st);
  };

  SC314.simulateLevel = function (seed, level, mode, maxFrames) {
    const st = SC314.createState(seed, level);
    st._ai = mode || 'none';
    let frames = 0; const dt = 1 / 60;
    const cap = maxFrames || 60 * 300;
    while (!st.over && frames < cap) {
      SC314.aiStep(st, dt, mode);
      SC314.update(st, dt);
      frames++;
    }
    return { litCount: st.litCount, M: st.M, score: st.score, stars: st.stars, over: st.over, win: st.win, budgetLeft: st.budget, frames: frames };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = SC314;
  else global.SC314 = SC314;
})(typeof window !== 'undefined' ? window : globalThis);
