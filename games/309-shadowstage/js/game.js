// 灯影 · 一台戏 —— 核心逻辑（与渲染同源：shadowAt / occOf / evalEye 只有这一份实现）
// 你演不了影，你只能挪灯。而灯往右挪，影子往左跑。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SC309 = Object.assign(root.SC309 || {}, { G: factory() });
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ── 世界几何 ────────────────────────────────────────────
  const W = 900, H = 640;
  const WALL_Y = 152;      // 墙脚 = 台面北边界；幕布带在 y ∈ [CURTAIN_TOP, WALL_Y]
  const CURTAIN_TOP = 8;
  const FLOOR = { x0: 48, x1: 852, y0: WALL_Y + 28, y1: 618 }; // 灯可动区

  // ── 手感常量 ────────────────────────────────────────────
  const SPD = 172;          // 灯移动速度 px/s
  const ACC = 9.0;          // 速度趋近系数
  const R_EYE_BASE = 52;    // 戏位位置容差半径（每关收窄）
  const TOL_T_BASE = 0.48;  // 尺度容差（|t/t0-1| 允许范围）
  const Q_MIN = 0.55;       // 低于此不充能
  const OCC_MAX = 0.45;     // 遮挡超过此不充能
  const Q_RATE = 2.2;       // 满 q 满 grow 时 0.45s 点亮
  const DECAY = 1.55;       // 指数衰减回 0（防下鞅棘轮）
  const VS_LO = 46, VS_HI = 168, VS_FLOOR = 0.16; // 影子速度斜坡：慢=全额，快=只涨底
  const BURN_BASE = 1.0;    // 芯：基础燃烧 /s
  const MOVE_COST = 1.15;   // 芯：满速移动额外 /s
  const WICK_GAIN = 7.0;    // 点亮一个戏位回芯（充电宝）
  const LAMP_R = 13;

  const KINDS = ['生', '旦', '净', '末', '丑'];

  // ── 工具 ────────────────────────────────────────────────
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

  // ── 投影：光源 L 把偶 p 投到北墙上 ─────────────────────
  // t = aL/(aL-aP)，aL/aP 是到墙的距离。aL<=aP 时灯在偶北边，墙上无影。
  function shadowAt(p, L) {
    const aL = L.y - WALL_Y, aP = p.y - WALL_Y;
    if (aL <= aP + 8) return null;           // 灯不够靠南 → 投不上墙
    const t = aL / (aL - aP);
    if (!isFinite(t) || t > 6) return null;
    return { sx: L.x + t * (p.x - L.x), t: t };
  }

  // ── 遮挡：B 挡住 A 多少（0 不挡 → 1 全挡）───────────────
  function occOf(A, B, L) {
    const dx = B.x - L.x, dy = B.y - L.y;
    const dB = Math.hypot(dx, dy);
    if (dB < 1) return 0;
    const ux = dx / dB, uy = dy / dB;
    const ax = A.x - L.x, ay = A.y - L.y;
    const dA = Math.hypot(ax, ay);
    if (dA <= dB) return 0;                  // A 在 B 前面，挡不着
    const s = ax * ux + ay * uy;             // A 沿光轴的投影距离
    if (s <= 0) return 0;
    const h = Math.abs(ax * uy - ay * ux);   // A 到光轴的垂距
    const w = B.r * s / dB;                  // 影锥在 s 处半宽
    return clamp((w + A.r - h) / (2 * A.r), 0, 1);
  }
  function occTotal(pups, idx, L) {
    let keep = 1;
    for (let j = 0; j < pups.length; j++) {
      if (j === idx) continue;
      const o = occOf(pups[idx], pups[j], L);
      if (o > 0) keep *= (1 - o);
    }
    return clamp(1 - keep, 0, 1);
  }

  // ── 戏位评估：位置 × 尺度 × 通透 ────────────────────────
  function evalEye(lv, eye, L, prevSx, dt) {
    const p = lv.pups[eye.p];
    const sh = shadowAt(p, L);
    if (!sh) return { q: 0, sx: 0, t: 0, occ: 1, vs: 0 };
    const dx = Math.abs(sh.sx - eye.x);
    let posQ = clamp(1 - dx / eye.rEye, 0, 1);
    let scQ = clamp(1 - Math.abs(sh.t / eye.t0 - 1) / eye.tolT, 0, 1);
    const occ = occTotal(lv.pups, eye.p, L);
    const q = posQ * scQ * (1 - occ);
    let vs = 0;
    if (prevSx !== undefined && prevSx !== null && dt > 0) vs = Math.abs(sh.sx - prevSx) / dt;
    return { q: q, sx: sh.sx, t: sh.t, occ: occ, vs: vs, posQ: posQ, scQ: scQ };
  }
  // 速度斜坡：慢下来才长得实，一扫而过只涨一点底
  function growMul(vs) {
    if (vs <= VS_LO) return 1;
    if (vs >= VS_HI) return VS_FLOOR;
    return 1 + (VS_FLOOR - 1) * (vs - VS_LO) / (VS_HI - VS_LO);
  }

  // ── 关卡表 ──────────────────────────────────────────────
  const LEVELS = [
    { n: 2, wick: 72,  rEye: 58, tolT: 0.56, occProb: 0.00 },
    { n: 3, wick: 86,  rEye: 56, tolT: 0.54, occProb: 0.30 },
    { n: 3, wick: 94,  rEye: 53, tolT: 0.51, occProb: 0.36 },
    { n: 4, wick: 106, rEye: 51, tolT: 0.48, occProb: 0.42 },
    { n: 4, wick: 116, rEye: 49, tolT: 0.45, occProb: 0.46 },
    { n: 5, wick: 130, rEye: 47, tolT: 0.43, occProb: 0.50 },
    { n: 5, wick: 140, rEye: 45, tolT: 0.41, occProb: 0.52 },
    { n: 6, wick: 156, rEye: 44, tolT: 0.39, occProb: 0.55 }
  ];

  // ── 关卡生成（逆推：先有解灯位，才有戏位）────────────────
  function genLevel(idx, seed) {
    const cfg = LEVELS[clamp(idx, 0, LEVELS.length - 1)];
    const n = cfg.n;
    for (let attempt = 0; attempt < 400; attempt++) {
      const rng = mulberry32((seed >>> 0) * 7919 + idx * 104729 + attempt * 31 + 17);
      const lv = tryBuild(cfg, n, rng);
      if (lv) { lv.idx = idx; lv.seed = seed; return lv; }
    }
    // 兜底：放宽约束再来一轮
    for (let attempt = 0; attempt < 800; attempt++) {
      const rng = mulberry32((seed >>> 0) * 6151 + idx * 7717 + attempt * 13 + 5);
      const lv = tryBuild(cfg, n, rng, true);
      if (lv) { lv.idx = idx; lv.seed = seed; return lv; }
    }
    return null;
  }

  function tryBuild(cfg, n, rng, relax) {
    const minGap = relax ? 108 : 132;
    const sep = relax ? 132 : 168;   // 两个戏位的解灯位至少隔这么远
    // ① 放偶：x 分区，y（离墙距离 aP）打散，保证不同偶尺度需求冲突
    const pups = [];
    const zoneW = (FLOOR.x1 - FLOOR.x0 - 120) / n;
    for (let i = 0; i < n; i++) {
      let ok = false;
      for (let k = 0; k < 400 && !ok; k++) {
        const x = FLOOR.x0 + 60 + zoneW * i + rng() * zoneW;
        const aP = 76 + rng() * 132;
        const y = WALL_Y + aP;
        if (x < FLOOR.x0 + 52 || x > FLOOR.x1 - 52) continue;
        let bad = false;
        for (const q of pups) if (dist(x, y, q.x, q.y) < minGap) { bad = true; break; }
        if (bad) continue;
        pups.push({ x: x, y: y, r: 17 + rng() * 6, h: 42 + rng() * 16, kind: KINDS[(pups.length) % 5] });
        ok = true;
      }
      if (!ok) return null;
    }
    // 打散后重排 id（纪律：数组顺序即 id）
    for (let i = 0; i < pups.length; i++) pups[i].id = i;

    // ② 逐个采样解灯位 → 反推戏位
    const eyes = [], sols = [];
    const occQuota = Math.round(n * (cfg.occProb || 0));  // 本关要几个「挡戏位」
    let occDone = 0;
    for (let i = 0; i < n; i++) {
      // 本戏位是否要做成「挡戏」：正解处被邻偶挡住，得在容差内另找通透处
      // 挡戏位的可行挡路偶：必须比目标偶更靠南（否则灯会被推到目标偶北边，投不上墙）
      let blockers = [];
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        if (pups[j].y > pups[i].y + 24) blockers.push(j);
      }
      const tryOcc = blockers.length > 0 && occDone < occQuota;

      // 接受检查：位置/尺度/间距/可解性 全过才收
      function accept(lx, ly, needOcc) {
        if (lx < FLOOR.x0 + 14 || lx > FLOOR.x1 - 14) return null;
        if (ly < FLOOR.y0 + 8 || ly > FLOOR.y1 - 8) return null;
        for (const p of pups) if (dist(lx, ly, p.x, p.y) < 44) return null;
        const L = { x: lx, y: ly };
        const sh = shadowAt(pups[i], L);
        if (!sh) return null;
        if (sh.t < 1.28 || sh.t > 2.55) return null;
        if (sh.sx < 50 || sh.sx > W - 50) return null;
        const occ = occTotal(pups, i, L);
        if (needOcc) { if (occ < 0.42 || occ > 0.97) return null; }
        else if (occ > 0.10) return null;
        for (const s of sols) if (dist(lx, ly, s.x, s.y) < sep) return null;
        for (const e of eyes) if (Math.abs(sh.sx - e.x) < 86) return null;
        // 可解性：挡戏位必须存在绕行解（通透且仍落在容差内）
        if (needOcc) {
          const tmpEye = { p: i, x: sh.sx, t0: sh.t, rEye: cfg.rEye, tolT: cfg.tolT };
          let alt = null;
          for (let m = 0; m < 1200 && !alt; m++) {
            const a = rng() * 6.2832, rr = 40 + rng() * 190;
            const ax2 = clamp(lx + Math.cos(a) * rr, FLOOR.x0 + 14, FLOOR.x1 - 14);
            const ay2 = clamp(ly + Math.sin(a) * rr, FLOOR.y0 + 10, FLOOR.y1 - 10);
            let hitP = false;
            for (const p of pups) if (dist(ax2, ay2, p.x, p.y) < LAMP_R + p.r + 3) { hitP = true; break; }
            if (hitP) continue;
            const r2 = evalEye({ pups: pups }, tmpEye, { x: ax2, y: ay2 });
            if (r2.q < Q_MIN * 1.08 || r2.occ >= 0.28) continue;
            // 绕行解必须是「一片」而不是孤点，否则玩家与 AI 都摸不到
            let nb = 0;
            for (const d of [[20, 0], [-20, 0], [0, 20], [0, -20]]) {
              const nx2 = clamp(ax2 + d[0], FLOOR.x0 + 14, FLOOR.x1 - 14);
              const ny2 = clamp(ay2 + d[1], FLOOR.y0 + 10, FLOOR.y1 - 10);
              let hitP = false;
              for (const p of pups) if (dist(nx2, ny2, p.x, p.y) < LAMP_R + p.r + 3) { hitP = true; break; }
              if (hitP) continue;
              const r3 = evalEye({ pups: pups }, tmpEye, { x: nx2, y: ny2 });
              if (r3.q >= Q_MIN * 1.00 && r3.occ < 0.38) nb++;
            }
            if (nb >= 2) alt = { x: ax2, y: ay2 };
          }
          if (!alt) return null;
        }
        return { L: L, sx: sh.sx, t: sh.t, needOcc: needOcc };
      }

      let found = null;
      if (tryOcc) {
        // 沿「挡路偶 — 目标偶」共线轴确定性扫描：遍历挡路偶 × 纵深 × 横向偏移
        const pi = pups[i];
        const order = blockers.slice();
        for (let a = order.length - 1; a > 0; a--) {
          const b = (rng() * (a + 1)) | 0; const t2 = order[a]; order[a] = order[b]; order[b] = t2;
        }
        for (let bi = 0; bi < order.length && !found; bi++) {
          const pj = pups[order[bi]];
          let dx = pj.x - pi.x, dy = pj.y - pi.y;
          const dd = Math.hypot(dx, dy) || 1; dx /= dd; dy /= dd;
          for (let back = 38; back <= 340 && !found; back += 6) {
            for (let off = -140; off <= 140 && !found; off += 8) {
              const r = accept(pj.x + dx * back - dy * off, pj.y + dy * back + dx * off, true);
              if (r) found = r;
            }
          }
        }
      }
      for (let k = 0; k < 2600 && !found; k++) {
        const lx = FLOOR.x0 + 18 + rng() * (FLOOR.x1 - FLOOR.x0 - 36);
        const ly = FLOOR.y0 + 10 + rng() * (FLOOR.y1 - FLOOR.y0 - 20);
        found = accept(lx, ly, false);
      }
      if (!found) return null;
      if (found.needOcc) occDone++;
      sols.push(found.L);
      eyes.push({
        p: i, x: found.sx, t0: found.t, needOcc: !!found.needOcc,
        rEye: cfg.rEye, tolT: cfg.tolT,
        h0: pups[i].h * found.t, w0: pups[i].r * 2 * found.t
      });
    }

    // ③ 灯起点：离所有解灯位都远，且不操作时任何戏位都充不上（noopSafe）
    let lamp0 = null;
    for (let k = 0; k < 3000; k++) {
      const lx = FLOOR.x0 + 30 + rng() * (FLOOR.x1 - FLOOR.x0 - 60);
      const ly = FLOOR.y0 + 16 + rng() * (FLOOR.y1 - FLOOR.y0 - 32);
      const L = { x: lx, y: ly };
      let bad = false;
      for (const p of pups) if (dist(lx, ly, p.x, p.y) < 46) { bad = true; break; }
      if (bad) continue;
      for (const s of sols) if (dist(lx, ly, s.x, s.y) < 210) { bad = true; break; }
      if (bad) continue;
      for (const e of eyes) { if (evalEye({ pups: pups }, e, L).q > 0.30) { bad = true; break; } }
      if (bad) continue;
      lamp0 = L; break;
    }
    if (!lamp0) return null;

    // ④ 反向校验：不存在「一个灯位同时点亮两个戏位」
    for (let gx = 0; gx < 15; gx++) {
      for (let gy = 0; gy < 11; gy++) {
        const L = {
          x: FLOOR.x0 + 20 + (FLOOR.x1 - FLOOR.x0 - 40) * gx / 14,
          y: FLOOR.y0 + 10 + (FLOOR.y1 - FLOOR.y0 - 20) * gy / 10
        };
        let hit = 0;
        for (const e of eyes) if (evalEye({ pups: pups }, e, L).q >= Q_MIN) hit++;
        if (hit >= 2) return null;
      }
    }

    // ⑤ par：从 lamp0 出发的贪心路径长度
    const pool = sols.map(function (s) { return { x: s.x, y: s.y }; });
    let cur = lamp0, par = 0;
    while (pool.length) {
      let bi = 0, bd = Infinity;
      for (let i = 0; i < pool.length; i++) {
        const d = dist(cur.x, cur.y, pool[i].x, pool[i].y);
        if (d < bd) { bd = d; bi = i; }
      }
      par += bd; cur = pool[bi]; pool.splice(bi, 1);
    }

    return {
      pups: pups, eyes: eyes, sols: sols, lamp0: lamp0,
      wick0: cfg.wick, par: par, n: n
    };
  }

  // ── 状态 ────────────────────────────────────────────────
  function createState(lv) {
    const st = {
      lv: lv,
      lamp: { x: lv.lamp0.x, y: lv.lamp0.y, vx: 0, vy: 0 },
      e: lv.eyes.map(function () { return 0; }),
      lit: lv.eyes.map(function () { return false; }),
      order: [],
      wick: lv.wick0,
      dist: 0,
      t: 0,
      win: false, over: false, finalScore: 0,
      litCount: 0,
      shx: lv.eyes.map(function () { return null; }),
      events: []
    };
    return st;
  }

  function pushEv(st, type, data) {
    if (st.events.length > 60) st.events.splice(0, st.events.length - 60);
    st.events.push(Object.assign({ type: type }, data || {}));
  }

  // input: {ax, ay} 方向（-1..1）
  function update(st, dt, input) {
    if (!(dt > 0)) dt = 0.0001;
    if (dt > 0.05) dt = 0.05;
    if (st.over) return st;
    st.t += dt;

    const L = st.lamp;
    let ax = 0, ay = 0;
    if (input) { ax = clamp(input.ax || 0, -1, 1); ay = clamp(input.ay || 0, -1, 1); }
    const m = Math.hypot(ax, ay);
    if (m > 1) { ax /= m; ay /= m; }

    const tvx = ax * SPD, tvy = ay * SPD;
    const k = 1 - Math.exp(-ACC * dt);
    L.vx += (tvx - L.vx) * k;
    L.vy += (tvy - L.vy) * k;
    const nx = L.x + L.vx * dt, ny = L.y + L.vy * dt;
    L.x = clamp(nx, FLOOR.x0, FLOOR.x1);
    L.y = clamp(ny, FLOOR.y0, FLOOR.y1);
    // 撞到偶：被挡住（不弹开，避免抖动）
    for (const p of st.lv.pups) {
      const d = dist(L.x, L.y, p.x, p.y);
      const rr = LAMP_R + p.r;
      if (d < rr && d > 0.001) {
        L.x = p.x + (L.x - p.x) / d * rr;
        L.y = p.y + (L.y - p.y) / d * rr;
        L.vx *= 0.3; L.vy *= 0.3;
      }
    }
    const step = Math.hypot(L.vx, L.vy) * dt;
    st.dist += step;

    // 芯：静止只基础燃烧，移动额外耗
    st.wick -= (BURN_BASE + MOVE_COST * Math.min(1, Math.hypot(L.vx, L.vy) / SPD)) * dt;
    if (st.wick <= 0) { st.wick = 0; }

    // 戏位充能
    const lv = st.lv;
    for (let i = 0; i < lv.eyes.length; i++) {
      if (st.lit[i]) continue;
      const eye = lv.eyes[i];
      const r = evalEye(lv, eye, L, st.shx[i], dt);
      st.shx[i] = r.sx;
      const good = r.q >= Q_MIN && r.occ < OCC_MAX;
      if (good) {
        const g = growMul(r.vs);
        st.e[i] += Q_RATE * r.q * g * dt;
        if (st.e[i] >= 1) {
          st.e[i] = 1;
          st.lit[i] = true;
          st.litCount++;
          st.order.push(i);
          st.wick = Math.min(lv.wick0 * 1.35, st.wick + WICK_GAIN);
          pushEv(st, 'lit', { eye: i, kind: lv.pups[eye.p].kind });
        }
      } else {
        st.e[i] -= st.e[i] * DECAY * dt;
        if (st.e[i] < 0.0005) st.e[i] = 0;
      }
    }

    if (st.litCount >= lv.eyes.length) st.win = true;
    if (st.win || st.wick <= 0) {
      st.finalScore = score(st);
      st.over = true;
      pushEv(st, 'over', { win: st.win });
    }
    return st;
  }

  // ── 计分（铁律：一切溢价型分挂 win；noop 恒 0）──────────
  function score(st) {
    const lv = st.lv;
    const base = st.litCount * 120;                       // 点亮即得（不操作拿不到）
    if (!st.win) return base;
    let s = base + 220;                                    // 通关地板分
    s += Math.round(120 * clamp(st.wick / lv.wick0, 0, 1)); // 余芯（挂 win）
    s += Math.round(300 * clamp(lv.par / Math.max(st.dist, 1), 0, 1)); // 效率（挂 win）
    return s;
  }
  function starOf(lv, sc) {
    const floor = lv.eyes.length * 120 + 220;
    const varMax = 420;
    const t1 = floor + varMax * 0.08, t2 = floor + varMax * 0.30, t3 = floor + varMax * 0.48;
    if (sc >= t3) return 3; if (sc >= t2) return 2; if (sc >= t1) return 1; return 0;
  }

  return {
    W: W, H: H, WALL_Y: WALL_Y, CURTAIN_TOP: CURTAIN_TOP, FLOOR: FLOOR,
    SPD: SPD, Q_MIN: Q_MIN, OCC_MAX: OCC_MAX, Q_RATE: Q_RATE, DECAY: DECAY,
    BURN_BASE: BURN_BASE, MOVE_COST: MOVE_COST, WICK_GAIN: WICK_GAIN, LAMP_R: LAMP_R,
    LEVELS: LEVELS, KINDS: KINDS,
    clamp: clamp, mulberry32: mulberry32, dist: dist,
    shadowAt: shadowAt, occOf: occOf, occTotal: occTotal,
    evalEye: evalEye, growMul: growMul,
    genLevel: genLevel, createState: createState, update: update,
    score: score, starOf: starOf
  };
});
