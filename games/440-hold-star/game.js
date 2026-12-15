/* Hold Star · 捂星 —— 纯逻辑内核（无 DOM，可在 node 里跑 harness）
 * 一颗冰巨星正在降温。掌心是这层冰壳上唯一还剩热的东西。
 * 按住一格 → 冰化开 → 它变成地热泉，替你烘软它的六个邻居。
 */
(function (root, factory) {
  var M = factory();
  if (typeof module === 'object' && module.exports) module.exports = M;
  else root.HoldStar = M;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var W = 720, H = 1120;
  var CX = 360, CY = 578;

  /* 六边形邻居（轴向坐标） */
  var NEI = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

  var CAP = 0.55;        // 余温上限：不被掌心按着的格子最高只烘到这里
  var PUMP = 0.42;       // 地热泉（已捂活格）向邻居输热的强度
  var COND = 0.35;       // 未捂活格之间的导热
  var HEAT = 0.85;       // 掌心基础加热速率 /s
  var THICK_MUL = 0.75;  // 厚冰被搓开后的加热效率
  var DRAIN = 16;        // 按住时掌心热量消耗 /s
  var RUB_DRAIN = 10;    // 搓（快速划动）额外消耗 /s
  var REGEN_IDLE = 9;    // 停在冷冰上回温 /s
  var REGEN_WARM = 27;   // 停在地热泉上回温 /s
  var REFREEZE = 1.6;    // 松手后，超过余温上限的部分回落速度 /s
  var CHAIN_WINDOW = 1.7; // 连锁窗口（秒）
  var THICK_NEED = 1.40;

  var LEVELS = [
    { name: '表层', en: 'SKIN', R: 1, leak: 0.20, qmax: 50, pump: 0.42, thick: 0,
      hint: '按住星核余温最足那一格，把第一口热气按下去' },
    { name: '冰壳', en: 'CRUST', R: 2, leak: 0.24, qmax: 94, pump: 0.40, thick: 0,
      hint: '挨着暖格子的冰自己就软了 —— 顺着邻居往外铺' },
    { name: '冻海', en: 'SEA', R: 2, leak: 0.26, qmax: 90, pump: 0.36, thick: 4,
      hint: '带斜纹的是万年厚冰：按住别松，一松就冻回去' },
    { name: '星核', en: 'CORE', R: 2, leak: 0.30, qmax: 84, pump: 0.32, thick: 7,
      hint: '最后一层，掌心是最紧的资源 —— 用最少的按次换最多的暖' }
  ];

  /* ---------- 几何 ---------- */
  function hexDist(q, r) { return (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2; }

  function fitSize(R) {
    var w = 548 / (Math.sqrt(3) * (2 * R + 1));
    var h = 548 / (1.5 * (2 * R + 1) + 0.9);
    return Math.min(w, h);
  }

  function cellsFor(R) {
    var out = [], q, r, lo, hi;
    for (q = -R; q <= R; q++) {
      lo = Math.max(-R, -q - R); hi = Math.min(R, -q + R);
      for (r = lo; r <= hi; r++) out.push({ q: q, r: r, d: hexDist(q, r), i: out.length });
    }
    return out;
  }

  /* 厚冰位置：按角度均匀撒在非中心格上（可复现，不用随机数） */
  function pickThick(cells, count, level) {
    if (!count) return [];
    var cand = cells.filter(function (c) { return c.d > 0; })
      .sort(function (a, b) {
        var aa = Math.atan2(a.r, a.q), bb = Math.atan2(b.r, b.q);
        if (aa !== bb) return aa - bb;
        return b.d - a.d;
      });
    var out = [], step = cand.length / count, off = (level * 0.37) % 1;
    for (var k = 0; k < count; k++) {
      var idx = Math.floor((k + off) * step) % cand.length;
      var c = cand[idx];
      if (out.indexOf(c) === -1) out.push(c);
    }
    // 去重导致不足时，顺延补满
    for (var j = 0; out.length < count && j < cand.length; j++) {
      if (out.indexOf(cand[j]) === -1) out.push(cand[j]);
    }
    return out;
  }

  /* ---------- 建局 ---------- */
  function create(level) {
    var lv = Math.max(1, Math.min(LEVELS.length, parseInt(level, 10) || 1));
    var cfg = LEVELS[lv - 1];
    var cells = cellsFor(cfg.R);
    var size = fitSize(cfg.R);
    var thick = pickThick(cells, cfg.thick, lv);
    var grid = {};

    cells.forEach(function (c) {
      var p = hexXY(c.q, c.r, size);
      c.x = CX + p.x; c.y = CY + p.y;
      c.T = 0; c.locked = false; c.lockT = -99; c.flash = 0;
      c.thick = thick.indexOf(c) !== -1;
      c.touched = false;
      c.need = c.thick ? THICK_NEED : 1;
      grid[c.q + ',' + c.r] = c;
    });
    /* 星核还留着一口余温：中心格半暖，是天然的起点（但不算捂活） */
    var core = grid['0,0'];
    if (core) core.T = 0.55;

    return {
      level: lv, cfg: cfg, cells: cells, grid: grid, size: size, cx: CX, cy: CY, R: cfg.R,
      Q: cfg.qmax, Qmax: cfg.qmax, leak: cfg.leak, pump: cfg.pump,
      t: 0, locks: 0, total: cells.length,
      chain: 0, maxChain: 0, lastLockT: -99, mult: 1, score: 0,
      pressIdx: -1, rub: 0, heat: 0, cold: false, phase: 'play',
      ev: [], stars: 0, emptyT: -99, doneT: 0
    };
  }

  function hexXY(q, r, size) {
    return { x: size * Math.sqrt(3) * (q + r / 2), y: size * 1.5 * r };
  }

  function cellAt(st, x, y) {
    var best = -1, bd = st.size * 1.02, i, c, d;
    for (i = 0; i < st.cells.length; i++) {
      c = st.cells[i];
      d = Math.sqrt((c.x - x) * (c.x - x) + (c.y - y) * (c.y - y));
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  /* ---------- 每帧推进 ---------- */
  function step(st, dt) {
    if (!(dt > 0)) dt = 1 / 60;
    if (dt > 0.05) dt = 0.05;
    st.t += dt;

    if (st.phase !== 'play') { st.doneT += dt; return; }

    var i, c, n, o;
    var pi = st.pressIdx;
    var held = (pi >= 0 && pi < st.cells.length) ? st.cells[pi] : null;
    var rub = Math.max(0, Math.min(1, st.rub || 0));
    var open = !!(held && (!held.thick || rub >= 0.4));   // 厚冰：不搓就化不开
    /* 掌心凉透要重新攒一口热气才能再传热（滞后带，避免在 0 附近发抖） */
    if (st.Q <= 0.01) st.cold = true;
    else if (st.Q >= 12) st.cold = false;
    var active = !!held && !held.locked && !st.cold;

    if (active) {
      var rate = HEAT * (1 + 1.0 * rub) * (held.thick ? THICK_MUL : 1) * (open ? 1 : 0.25);
      held.T += rate * dt;
      if (open) held.touched = true;
      st.Q = Math.max(0, st.Q - (DRAIN + RUB_DRAIN * rub) * dt);
      st.heat = Math.min(1, st.heat + dt * 2.2);
      st.openOK = open;
    } else {
      st.heat = Math.max(0, st.heat - dt * 1.6);
      var regen = (held && held.locked) ? REGEN_WARM : REGEN_IDLE;
      st.Q = Math.min(st.Qmax, st.Q + regen * dt);
      if (held && !held.locked && st.Q <= 0.001) {
        if (st.t - st.emptyT > 2.4) { st.emptyT = st.t; st.ev.push({ t: 'empty' }); }
      }
    }

    /* 传热：地热泉向外泵，未捂活格之间互相导 */
    for (i = 0; i < st.cells.length; i++) {
      c = st.cells[i];
      if (c.locked) { c.dT = 0; continue; }
      var dT = 0;
      for (n = 0; n < 6; n++) {
        o = st.grid[(c.q + NEI[n][0]) + ',' + (c.r + NEI[n][1])];
        if (!o) continue;
        if (o.locked) dT += st.pump * Math.max(0, 1 - c.T) * dt;
        else dT += (o.T - c.T) * ((c.thick || o.thick) ? COND * 0.4 : COND) * dt * 0.18;
      }
      c.dT = dT;
    }

    for (i = 0; i < st.cells.length; i++) {
      c = st.cells[i];
      if (c.locked) { if (c.flash > 0) c.flash = Math.max(0, c.flash - dt * 1.8); continue; }
      c.T += c.dT;
      c.T -= st.leak * c.T * dt;
      if (c.T < 0) c.T = 0;
      /* 越过余温上限的两条路：掌心正按着（厚冰还得搓开），或这块冰你亲手捂过 */
      var keep = (active && c === held && open) || c.touched;
      if (c.T > CAP && !keep) c.T = Math.max(CAP, c.T - REFREEZE * dt);
      if (c.T >= c.need) lockCell(st, c);
    }

    if (st.locks >= st.total && st.phase === 'play') finish(st);
  }

  function lockCell(st, c) {
    c.locked = true;
    c.T = c.need;
    c.lockT = st.t;
    c.flash = 1;
    st.locks++;
    if (st.t - st.lastLockT <= CHAIN_WINDOW) st.chain++; else st.chain = 1;
    st.lastLockT = st.t;
    if (st.chain > st.maxChain) st.maxChain = st.chain;
    st.mult = 1 + 0.35 * Math.min(st.chain - 1, 7);
    var gain = Math.round(100 * st.mult);
    st.score += gain;
    st.ev.push({ t: 'lock', idx: c.i, chain: st.chain, mult: st.mult, gain: gain, x: c.x, y: c.y });
  }

  function finish(st) {
    st.phase = 'done';
    st.doneT = 0;
    var s = 1;
    if (st.maxChain >= Math.max(3, Math.round(st.total * 0.55))) s++;
    if (st.Q >= st.Qmax * 0.35) s++;
    st.stars = s;
    st.score += Math.round(60 * s) + Math.round(st.Q) * 2;
    st.ev.push({ t: 'done', stars: s });
  }

  function stats(st) {
    if (!st) return null;
    return {
      level: st.level, name: st.cfg.name, phase: st.phase,
      locks: st.locks, total: st.total, score: st.score,
      chain: st.chain, maxChain: st.maxChain, mult: st.mult,
      Q: st.Q, Qmax: st.Qmax, stars: st.stars,
      pct: st.total ? st.locks / st.total : 0
    };
  }

  function drain(st) { var e = st.ev.slice(); st.ev.length = 0; return e; }

  return {
    W: W, H: H, CX: CX, CY: CY, LEVELS: LEVELS, CAP: CAP, THICK_NEED: THICK_NEED,
    create: create, step: step, cellAt: cellAt, stats: stats, drain: drain,
    hexXY: hexXY, cellsFor: cellsFor, fitSize: fitSize
  };
});
