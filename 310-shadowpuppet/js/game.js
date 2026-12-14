/* game.js — 皮影·一窗戏 纯逻辑层（零 DOM / 零 Canvas，可在 Node 直接 require 跑冒烟） */
(function (root) {
  "use strict";

  // —— 画布与窗纸逻辑尺寸 ——
  const CW = 960, CH = 660;
  const OX = 120, OY = 80, PW = 720, PH = 500;   // 窗纸(paper)区域（逻辑像素，原点在纸左上、y 向下）

  // —— 评分常量 ——
  const STEP = 12;                       // 覆盖率栅格步长
  const SNAP_DIST = 30;                 // 磁吸距离
  const SNAP_ANG = 0.22;                // 磁吸角度容差(rad)
  const CLEAR_COV = 0.90, CLEAR_SPILL = 0.13;
  const STAR2_COV = 0.955, STAR2_SPILL = 0.06;
  const STAR3_COV = 0.985, STAR3_SPILL = 0.025;

  // —— 形状生成器（返回自然尺寸多边形，y 向下，中心在原点）——
  function arcPts(n, fn) { const a = []; for (let i = 0; i <= n; i++) a.push(fn(i / n)); return a; }
  const GEN = {
    circle(r) { return arcPts(30, t => { const a = t * Math.PI * 2; return { x: r * Math.cos(a), y: r * Math.sin(a) }; }); },
    hill(w, h) {
      const a = [{ x: -w / 2, y: 0 }];
      for (let i = 0; i <= 24; i++) { const t = Math.PI * (1 - i / 24); a.push({ x: (w / 2) * Math.cos(t), y: -h * Math.sin(t) }); }
      return a;
    },
    boat(L, H) {
      const a = []; const N = 16;
      for (let i = 0; i <= N; i++) { const x = -L + 2 * L * (i / N); a.push({ x, y: -H * 0.35 * (1 - (x / L) * (x / L)) }); }
      for (let i = N; i >= 0; i--) { const x = -L + 2 * L * (i / N); a.push({ x, y: H * 0.62 * (1 - (x / L) * (x / L)) }); }
      return a;
    },
    pine(w, h) { return [{ x: 0, y: -h / 2 }, { x: -w / 2, y: h / 2 }, { x: w / 2, y: h / 2 }]; },
    person(bw, H, rh) {
      const hc = -H / 2 + rh, a = [{ x: -bw / 2, y: H / 2 }, { x: -bw / 2, y: hc }];
      for (let i = 0; i <= 18; i++) { const t = Math.PI * (1 - i / 18); a.push({ x: rh * Math.cos(t), y: hc - rh * Math.sin(t) }); }
      a.push({ x: bw / 2, y: hc }, { x: bw / 2, y: H / 2 });
      return a;
    },
    bird(w, h) {
      const top = [{ x: -w / 2, y: -h * 0.30 }, { x: -w / 6, y: 0 }, { x: 0, y: h * 0.22 }, { x: w / 6, y: 0 }, { x: w / 2, y: -h * 0.30 }];
      const bot = [{ x: w / 3, y: -h * 0.02 }, { x: 0, y: h * 0.42 }, { x: -w / 3, y: -h * 0.02 }];
      return top.concat(bot);
    },
    pavilion(w, h) {
      return [{ x: 0, y: -h }, { x: -w / 2, y: -h * 0.15 }, { x: -w * 0.36, y: h * 0.5 }, { x: w * 0.36, y: h * 0.5 }, { x: w / 2, y: -h * 0.15 }];
    },
    fish(L, H) {
      const top = [], bot = [], N = 18;
      for (let i = 0; i <= N; i++) { const t = Math.PI * (i / N); top.push({ x: L * Math.cos(t), y: -H / 2 * Math.sin(t) }); }
      for (let i = 1; i < N; i++) { const t = Math.PI * (i / N); bot.push({ x: L * Math.cos(t), y: H / 2 * Math.sin(t) }); }
      return top.concat(bot);
    },
    cloud(w, h) {
      return [{ x: -w / 2, y: 0 }, { x: -w / 4, y: -h * 0.5 }, { x: 0, y: -h }, { x: w / 4, y: -h * 0.6 }, { x: w / 2, y: 0 }];
    },
    wave(w, H, amp) {
      const a = [], N = 24, k = 2 * Math.PI * 2 / w;
      for (let i = 0; i <= N; i++) { const x = -w / 2 + w * (i / N); a.push({ x, y: -H / 2 + amp * Math.sin(k * x) }); }
      for (let i = N; i >= 0; i--) { const x = -w / 2 + w * (i / N); a.push({ x, y: H / 2 + amp * Math.sin(k * x) }); }
      return a;
    }
  };

  // —— 关卡数据（solution 姿态 = 目标轮廓由这些部件的影子并集构成）——
  // 坐标在纸局部空间：x∈[0,720], y∈[0,500], y 向下。
  const LEVELS = [
    { name: "孤月", scene: "窗外一轮月", pieces: [
      { type: "circle", args: [62], x: 360, y: 150, rot: 0 } ] },
    { name: "远山", scene: "两重山影叠", pieces: [
      { type: "hill", args: [300, 150], x: 240, y: 330, rot: 0 },
      { type: "hill", args: [340, 185], x: 480, y: 330, rot: 0 } ] },
    { name: "舟月", scene: "一舟邀月", pieces: [
      { type: "circle", args: [56], x: 560, y: 135, rot: 0 },
      { type: "boat", args: [300, 70], x: 300, y: 372, rot: 0 } ] },
    { name: "寒林", scene: "雪夜三松", pieces: [
      { type: "pine", args: [120, 180], x: 200, y: 330, rot: 0 },
      { type: "pine", args: [150, 210], x: 370, y: 330, rot: 0 },
      { type: "pine", args: [120, 180], x: 540, y: 330, rot: 0 } ] },
    { name: "归人", scene: "人立山前月当头", pieces: [
      { type: "hill", args: [440, 150], x: 360, y: 352, rot: 0 },
      { type: "person", args: [44, 150, 20], x: 300, y: 300, rot: 0 },
      { type: "circle", args: [50], x: 600, y: 125, rot: 0 } ] },
    { name: "飞鸟", scene: "一鸟掠波", pieces: [
      { type: "bird", args: [260, 120], x: 300, y: 150, rot: 0 },
      { type: "wave", args: [640, 70, 22], x: 360, y: 400, rot: 0 } ] },
    { name: "亭影", scene: "小亭枕山月", pieces: [
      { type: "hill", args: [360, 150], x: 360, y: 360, rot: 0 },
      { type: "pavilion", args: [200, 230], x: 340, y: 300, rot: 0 },
      { type: "circle", args: [52], x: 610, y: 130, rot: 0 } ] },
    { name: "渔火", scene: "渔火点点月胧明", pieces: [
      { type: "hill", args: [300, 120], x: 170, y: 360, rot: 0 },
      { type: "boat", args: [320, 72], x: 320, y: 382, rot: 0 },
      { type: "person", args: [40, 130, 18], x: 320, y: 300, rot: 0 },
      { type: "circle", args: [46], x: 590, y: 125, rot: 0 },
      { type: "fish", args: [120, 46], x: 480, y: 432, rot: 0 } ] }
  ];

  // —— 几何工具 ——
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function transformPt(p, x, y, rot) { const c = Math.cos(rot), s = Math.sin(rot); return { x: x + p.x * c - p.y * s, y: y + p.x * s + p.y * c }; }
  function worldPoly(piece) { const r = new Array(piece.pts.length); for (let i = 0; i < piece.pts.length; i++) r[i] = transformPt(piece.pts[i], piece.pos.x, piece.pos.y, piece.pos.rot); return r; }
  function bbox(poly) { let mnx = 1e9, mny = 1e9, mxx = -1e9, mxy = -1e9; for (const p of poly) { if (p.x < mnx) mnx = p.x; if (p.y < mny) mny = p.y; if (p.x > mxx) mxx = p.x; if (p.y > mxy) mxy = p.y; } return { mnx, mny, mxx, mxy }; }
  function pointInPoly(px, py, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x, yi = poly[i].y, xj = poly[j].x, yj = poly[j].y;
      if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }
  function angDiff(a, b) { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return Math.abs(d); }

  // —— 状态 ——
  function makeState() {
    return {
      lv: 0, pieces: [], grid: null, targetPolys: [],
      score: 0, stars: 0, cleared: false, performed: false,
      selected: -1, shadowDirty: false,
      stats: { coverage: 0, spill: 0, score: 0, clear: false, targetPts: 0, coveredPts: 0, shadowPts: 0 },
      best: 0
    };
  }

  // 散落起点：沿窗框上下两条「道具带」铺开，远离解位（保证不操作≠已解），互不重叠
  function scatterPoses(def, rng) {
    const res = [];
    for (let i = 0; i < def.pieces.length; i++) {
      const sol = def.pieces[i];
      let best = null;
      for (let t = 0; t < 200 && !best; t++) {
        const top = rng() < 0.42;
        const y = top ? 74 + rng() * 62 : PH - 74 - rng() * 62;
        const x = 54 + rng() * (PW - 108);
        const rot = rng() * Math.PI * 2;
        if (Math.hypot(x - sol.x, y - sol.y) < 150) continue;
        let okd = true;
        for (const r of res) if (Math.hypot(x - r.x, y - r.y) < 112) { okd = false; break; }
        if (!okd) continue;
        best = { x, y, rot };
      }
      if (!best) {
        for (let t = 0; t < 200 && !best; t++) {
          const x = 54 + rng() * (PW - 108), y = PH - 80 - rng() * 40, rot = rng() * Math.PI * 2;
          if (Math.hypot(x - sol.x, y - sol.y) < 150) continue;
          let okd = true; for (const r of res) if (Math.hypot(x - r.x, y - r.y) < 100) { okd = false; break; }
          if (okd) best = { x, y, rot };
        }
      }
      if (!best) best = { x: 60 + rng() * (PW - 120), y: 90, rot: rng() * Math.PI * 2 };
      res.push(best);
    }
    return res;
  }

  function genLevel(st, lv) {
    lv = Math.max(0, Math.min(LEVELS.length - 1, lv | 0));
    const def = LEVELS[lv];
    const rng = mulberry32(0x9e37 + lv * 7919);
    st.lv = lv;
    const starts = scatterPoses(def, rng);
    st.pieces = def.pieces.map((pd, i) => {
      const pts = GEN[pd.type].apply(null, pd.args);
      const sol = { x: pd.x, y: pd.y, rot: pd.rot || 0 };
      const s = starts[i];
      return { type: pd.type, pts, sol, pos: { x: s.x, y: s.y, rot: s.rot }, start: { x: s.x, y: s.y, rot: s.rot }, snapped: false };
    });
    buildGrid(st);
    st.score = 0; st.stars = 0; st.cleared = false; st.performed = false; st.selected = -1; st.shadowDirty = true;
    try { const b = parseInt(localStorage.getItem("sp310_best_" + lv) || "0", 10); st.best = isNaN(b) ? 0 : b; } catch (e) { st.best = 0; }
    recompute(st);
    return def;
  }

  function buildGrid(st) {
    const cols = Math.floor(PW / STEP), rows = Math.floor(PH / STEP);
    st.grid = { cols, rows, step: STEP, inTarget: new Uint8Array(cols * rows), targetPts: 0 };
    st.targetPolys = st.pieces.map(p => {
      const poly = []; for (const pt of p.pts) poly.push(transformPt(pt, p.sol.x, p.sol.y, p.sol.rot)); return poly;
    });
    const g = st.grid; let tp = 0;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = (i + 0.5) * STEP, y = (j + 0.5) * STEP; let inside = false;
      for (const poly of st.targetPolys) if (pointInPoly(x, y, poly)) { inside = true; break; }
      if (inside) { g.inTarget[j * cols + i] = 1; tp++; }
    }
    g.targetPts = tp;
  }

  function recompute(st) {
    const g = st.grid; if (!g) return;
    const polys = st.pieces.map(worldPoly);
    const bbs = polys.map(bbox);
    let covered = 0, shadow = 0;
    for (let j = 0; j < g.rows; j++) for (let i = 0; i < g.cols; i++) {
      const idx = j * g.cols + i; if (!g.inTarget[idx]) continue;
      const x = (i + 0.5) * g.step, y = (j + 0.5) * g.step;
      let inSh = false;
      for (let k = 0; k < polys.length; k++) {
        const bb = bbs[k]; if (x < bb.mnx || x > bb.mxx || y < bb.mny || y > bb.mxy) continue;
        if (pointInPoly(x, y, polys[k])) { inSh = true; break; }
      }
      if (inSh) { covered++; shadow++; }
    }
    // 影子溢出点：不在目标内、但在某影子内
    let spill = 0;
    for (let j = 0; j < g.rows; j++) for (let i = 0; i < g.cols; i++) {
      const idx = j * g.cols + i; if (g.inTarget[idx]) continue;
      const x = (i + 0.5) * g.step, y = (j + 0.5) * g.step;
      for (let k = 0; k < polys.length; k++) {
        const bb = bbs[k]; if (x < bb.mnx || x > bb.mxx || y < bb.mny || y > bb.mxy) continue;
        if (pointInPoly(x, y, polys[k])) { spill++; break; }
      }
    }
    shadow = covered + spill;
    const cov = g.targetPts ? covered / g.targetPts : 0;
    const spillR = shadow ? spill / shadow : 0;
    const score = Math.max(0, Math.min(1000, Math.round(1000 * cov - 500 * spillR)));
    const clear = cov >= CLEAR_COV && spillR <= CLEAR_SPILL;
    let stars = 0;
    if (clear) { stars = 1; if (cov >= STAR2_COV && spillR <= STAR2_SPILL) stars = 2; if (cov >= STAR3_COV && spillR <= STAR3_SPILL) stars = 3; }
    st.stats = { coverage: cov, spill: spillR, score, clear, targetPts: g.targetPts, coveredPts: covered, shadowPts: shadow };
    st.shadowDirty = false;
  }

  function pieceAt(st, x, y) {
    for (let k = st.pieces.length - 1; k >= 0; k--) {
      if (pointInPoly(x, y, worldPoly(st.pieces[k]))) return k;
    }
    return -1;
  }
  function rotateHandle(st, idx) {
    // 选中部件外侧旋转把手位置（纸局部坐标）
    const p = st.pieces[idx]; const R = handleRadius(p) + 20;
    return { x: p.pos.x + Math.cos(p.pos.rot) * R, y: p.pos.y + Math.sin(p.pos.rot) * R, R };
  }
  function handleRadius(p) { let m = 0; for (const pt of p.pts) m = Math.max(m, Math.hypot(pt.x, pt.y)); return m; }

  function trySnap(st, idx) {
    const p = st.pieces[idx];
    const d = Math.hypot(p.pos.x - p.sol.x, p.pos.y - p.sol.y);
    if (d < SNAP_DIST && angDiff(p.pos.rot, p.sol.rot) < SNAP_ANG) {
      p.pos.x = p.sol.x; p.pos.y = p.sol.y; p.pos.rot = p.sol.rot; p.snapped = true; st.shadowDirty = true;
      return true;
    }
    return false;
  }

  function perform(st) {
    recompute(st);
    st.score = st.stats.score; st.cleared = st.stats.clear; st.stars = st.stats.clear ? (st.stars || 0) : 0;
    if (st.stats.clear) st.stars = st.stats.score >= 0 ? starOf(st.stats) : 0;
    st.performed = true;
    if (st.score > st.best) { st.best = st.score; try { localStorage.setItem("sp310_best_" + st.lv, String(st.best)); } catch (e) {} }
    return st.stats;
  }
  function starOf(s) {
    if (s.coverage >= STAR3_COV && s.spill <= STAR3_SPILL) return 3;
    if (s.coverage >= STAR2_COV && s.spill <= STAR2_SPILL) return 2;
    if (s.clear) return 1;
    return 0;
  }

  function placeSolution(st) { for (const p of st.pieces) { p.pos.x = p.sol.x; p.pos.y = p.sol.y; p.pos.rot = p.sol.rot; p.snapped = true; } st.shadowDirty = true; recompute(st); }
  function resetScatter(st) { for (const p of st.pieces) { p.pos.x = p.start.x; p.pos.y = p.start.y; p.pos.rot = p.start.rot; p.snapped = false; } st.shadowDirty = true; recompute(st); st.score = 0; st.stars = 0; st.cleared = false; st.performed = false; }

  function clampPos(st, idx) {
    const p = st.pieces[idx]; const m = 24;
    p.pos.x = Math.max(m, Math.min(PW - m, p.pos.x));
    p.pos.y = Math.max(m, Math.min(PH - m, p.pos.y));
  }

  const G = {
    CW, CH, OX, OY, PW, PH, LEVELS,
    makeState, genLevel, recompute, pieceAt, rotateHandle, handleRadius, trySnap, perform,
    placeSolution, resetScatter, clampPos, worldPoly, pointInPoly, transformPt,
    starOf, SNAP_DIST, SNAP_ANG,
    constants: { STEP, CLEAR_COV, CLEAR_SPILL, STAR2_COV, STAR2_SPILL, STAR3_COV, STAR3_SPILL }
  };

  if (typeof module !== "undefined" && module.exports) module.exports = G;
  if (typeof window !== "undefined") window.G = G;
  if (root) root.G = G;
})(typeof globalThis !== "undefined" ? globalThis : this);
