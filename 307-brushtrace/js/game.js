/* SC307 — 临帖 · 一笔
 * 纯逻辑层：零 DOM、零 Canvas，可在 Node 里直接 require 做冒烟。
 * 核心：唯一的主动词 = 一支笔（指针拖拽 = 位移）。
 *       你顺着朱柿引导笔迹，从第一笔到最后一笔、每一笔从起笔到收笔，
 *       把笔停在落点上「含住」一会儿，墨才落得实 —— 一扫而过不算。
 *       所有字临完，帖底显出一句诗。
 */
(function (root) {
  'use strict';

  // ── 舞台 ────────────────────────────────────────────────────────────
  var W = 900, H = 600;
  var PAPER_TOP = 70, PAPER_BOT = 520;     // 帖面竖向范围

  // ── 判定 ────────────────────────────────────────────────────────────
  var R_COVER = 30;                        // 落点容差（基准，关内再缩）
  var Q_THR = 0.62;                        // 这一笔算「落实」的墨量门槛
  var DWELL_T = 0.34;
  var GROW = 1 / DWELL_T;                  // ≈2.94/s
  var DECAY = 1.10;                        // 笔离开了，墨就慢慢洇回去 —— 一扫而过不算
  // 含住而非刮过：涨速按笔速线性衰减（同 306 的教训：硬门槛会误伤稳手，用斜坡）。
  // 慢下来全额涨，快掠过净亏；random 乱划速度高 → 几乎落不实任何一笔。
  var V_SLOW = 40, V_FAST = 180, GROW_FLOOR = 0.20;
  function growMul(spd) {
    return clamp(1 - (num(spd, 0) - V_SLOW) / (V_FAST - V_SLOW), GROW_FLOOR, 1);
  }

  // ── 8 关递进 ────────────────────────────────────────────────────────
  // glyphs：每关要临的「字」（模板组合，见下 GLYPH）。poem：临完显出的那句。
  var LEVELS = [
    { glyphs: ['一'],                nCells: 1, R: 42, tmax: 40,  jitter: 0.020, poem: '尘埃之光' },
    { glyphs: ['十'],                nCells: 1, R: 40, tmax: 52,  jitter: 0.024, poem: '墙根也开花' },
    { glyphs: ['人', '小'],          nCells: 2, R: 38, tmax: 70,  jitter: 0.028, poem: '慢下来的锦囊' },
    { glyphs: ['川', '木'],          nCells: 2, R: 36, tmax: 86,  jitter: 0.032, poem: '星辰宇宙温柔' },
    { glyphs: ['水', '山'],          nCells: 2, R: 34, tmax: 120, jitter: 0.036, poem: '先讨好自己' },
    { glyphs: ['心', '月'],          nCells: 2, R: 32, tmax: 138, jitter: 0.040, poem: '小物有微光' },
    { glyphs: ['木', '水', '田'],    nCells: 3, R: 30, tmax: 160, jitter: 0.044, poem: '在场即是答案' },
    { glyphs: ['山', '心', '月', '小'], nCells: 4, R: 28, tmax: 200, jitter: 0.048, poem: '把日子临成帖' }
  ];

  // ── 笔迹模板（归一化单元格 0..1，y 向下）────────────────────────────
  var T = {
    h:  [[0.06, 0.52], [0.30, 0.48], [0.54, 0.50], [0.78, 0.52], [0.94, 0.50]],
    v:  [[0.50, 0.06], [0.48, 0.30], [0.50, 0.54], [0.52, 0.78], [0.50, 0.94]],
    pie:[[0.84, 0.10], [0.58, 0.34], [0.34, 0.60], [0.12, 0.90]],
    na: [[0.16, 0.10], [0.42, 0.36], [0.66, 0.62], [0.90, 0.90]],
    dot:[[0.50, 0.28], [0.53, 0.46], [0.50, 0.62]],
    hook:[[0.50, 0.08], [0.50, 0.40], [0.50, 0.70], [0.64, 0.86], [0.74, 0.80]],
    arcL:[[0.22, 0.16], [0.40, 0.46], [0.22, 0.80]],
    arcR:[[0.78, 0.16], [0.60, 0.46], [0.78, 0.80]],
    wave:[[0.10, 0.30], [0.34, 0.56], [0.58, 0.34], [0.82, 0.56], [0.92, 0.40]],
    s:  [[0.24, 0.18], [0.52, 0.30], [0.46, 0.54], [0.70, 0.66], [0.80, 0.86]]
  };
  // 字 = 若干笔，每笔 [模板键, 单元格内偏移 dx, dy]
  var GLYPH = {
    '一': [['h', 0, 0]],
    '十': [['h', 0, 0], ['v', 0, 0]],
    '人': [['pie', 0, 0], ['na', 0, 0]],
    '小': [['v', 0, 0], ['pie', -0.12, 0], ['na', 0.12, 0]],
    '川': [['v', -0.28, 0], ['v', 0, 0], ['v', 0.28, 0]],
    '木': [['h', 0, 0], ['v', 0, 0], ['pie', -0.04, 0], ['na', 0.04, 0]],
    '水': [['v', 0, 0], ['pie', -0.10, 0.02], ['na', 0.10, 0.02], ['hook', 0.02, 0]],
    '山': [['v', 0, 0], ['pie', -0.18, -0.04], ['na', 0.18, -0.04]],
    '心': [['wave', 0, 0], ['dot', -0.10, 0.04], ['dot', 0.12, 0.0], ['na', 0.0, 0.06]],
    '月': [['arcR', 0, 0], ['h', 0, -0.18], ['h', 0, 0.02]],
    '田': [['arcL', -0.10, 0], ['arcR', 0.10, 0], ['h', 0, 0], ['v', 0, 0]]
  };

  // ── 工具 ────────────────────────────────────────────────────────────
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function push(st, ev) { if (st.events.length < 64) st.events.push(ev); }

  // Catmull-Rom 穿过控制点，采出平滑曲线
  function catmull(pts, perSeg) {
    if (pts.length < 2) return pts.slice();
    var P = [pts[0]].concat(pts, [pts[pts.length - 1]]);
    var out = [];
    for (var i = 1; i < P.length - 2; i++) {
      var p0 = P[i - 1], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2];
      for (var j = 0; j < perSeg; j++) {
        var t = j / perSeg, t2 = t * t, t3 = t2 * t;
        out.push({
          x: 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
          y: 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3)
        });
      }
    }
    out.push({ x: pts[pts.length - 1].x, y: pts[pts.length - 1].y });
    return out;
  }
  // 把折线按 ~step 像素重采样为均匀点
  function resample(poly, step) {
    var out = [], acc = 0;
    out.push({ x: poly[0].x, y: poly[0].y });
    for (var i = 1; i < poly.length; i++) {
      var dx = poly[i].x - poly[i - 1].x, dy = poly[i].y - poly[i - 1].y;
      var d = Math.hypot(dx, dy);
      if (d < 1e-6) continue;
      var nx = dx / d, ny = dy / d, rem = step - acc;
      while (rem <= d) {
        var px = poly[i - 1].x + nx * rem, py = poly[i - 1].y + ny * rem;
        out.push({ x: px, y: py });
        d -= rem; poly[i - 1] = { x: px, y: py };
        dx = poly[i].x - poly[i - 1].x; dy = poly[i].y - poly[i - 1].y; d = Math.hypot(dx, dy);
        if (d < 1e-6) break;
        nx = dx / d; ny = dy / d; rem = step;
      }
      acc = rem;
    }
    var last = poly[poly.length - 1];
    out.push({ x: last.x, y: last.y });
    return out;
  }

  // ── 关卡生成 ────────────────────────────────────────────────────────
  function genStrokes(li, seed, rnd) {
    var lv = LEVELS[li];
    var cellW = 132, cellH = 170, gap = 34;
    var totalW = lv.nCells * cellW + (lv.nCells - 1) * gap;
    var x0 = (W - totalW) / 2;
    var topY = (PAPER_TOP + PAPER_BOT) / 2 - cellH / 2;
    var strokes = [], allPts = 0;
    for (var c = 0; c < lv.glyphs.length; c++) {
      var glyph = GLYPH[lv.glyphs[c]] || GLYPH['一'];
      var cLeft = x0 + c * (cellW + gap), cTop = topY;
      for (var s = 0; s < glyph.length; s++) {
        var spec = glyph[s];
        var base = T[spec[0]];
        if (!base) continue;
        // 确定性有机抖动：每笔控制点加一点种子扰动
        var ctrl = base.map(function (p, k) {
          var jx = (rnd() - 0.5) * 2 * lv.jitter;
          var jy = (rnd() - 0.5) * 2 * lv.jitter;
          return [clamp(p[0] + spec[1] + jx, 0.02, 0.98), clamp(p[1] + spec[2] + jy, 0.02, 0.98)];
        });
        // 模板坐标 → 单元格逻辑坐标
        var cellPts = ctrl.map(function (p) {
          return { x: cLeft + p[0] * cellW, y: cTop + p[1] * cellH };
        });
        var smooth = catmull(cellPts, 7);
        var pts = resample(smooth, 15).map(function (p) { return { x: p.x, y: p.y, q: 0, qm: 0 }; });
        if (pts.length < 2) continue;
        strokes.push({ pts: pts, f: 0, done: false, ch: c, si: s });
        allPts += pts.length;
      }
    }
    if (!strokes.length) return null;
    return { strokes: strokes, nPts: allPts };
  }

  function makeState(li, seed, gen) {
    var lv = LEVELS[li];
    return {
      li: li, seed: seed, lv: lv,
      strokes: gen.strokes, nPts: gen.nPts,
      t: 0, tLeft: lv.tmax, over: false, win: false, score: 0,
      brush: { x: W / 2, y: H / 2, px: W / 2, py: H / 2, down: false, spd: 0 },
      _ai: { t: 0, tx: W / 2, ty: H / 2 },
      events: [], doneCount: 0
    };
  }

  function activeStroke(st) {
    for (var i = 0; i < st.strokes.length; i++) if (!st.strokes[i].done) return st.strokes[i];
    return null;
  }

  function update(st, dt) {
    if (!st || st.over) return st;
    dt = num(dt, 0);
    if (!(dt > 0)) return st;
    if (dt > 0.05) dt = 0.05;

    var b = st.brush;
    var dxm = (b.x - b.px), dym = (b.y - b.py);
    b.spd = Math.hypot(dxm, dym) / dt;
    b.px = b.x; b.py = b.y;

    var s = activeStroke(st);
    if (b.down && s) {
      var p = s.pts[s.f];
      var d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d < lv_R(st)) {
        var prox = clamp(1 - d / lv_R(st), 0, 1);
        p.q += GROW * prox * growMul(b.spd) * dt;
        if (p.q > p.qm) p.qm = p.q;
        if (p.q >= Q_THR) {
          if (s.f + 1 < s.pts.length) {
            // 笔已扫过该点、更靠近下一笔时才推进 —— 过渡期当前点继续被洇实
            var pf = s.pts[s.f + 1];
            var dn = Math.hypot(b.x - pf.x, b.y - pf.y);
            if (dn < d) s.f++;
          } else {
            s.f++;
            s.done = true; st.doneCount++;
            push(st, { k: 'stroke', ch: s.ch, si: s.si, x: p.x, y: p.y });
          }
        }
      } else if (p.q > 0) {
        p.q -= DECAY * dt; if (p.q < 0) p.q = 0;   // 笔离开了，墨洇回去
      }
    }

    st.t += dt;
    st.tLeft = st.lv.tmax - st.t;

    var all = true;
    for (var j = 0; j < st.strokes.length; j++) if (!st.strokes[j].done) { all = false; break; }
    if (all) {
      st.win = true; st.score = finalScore(st); st.over = true;
      push(st, { k: 'win' });
    } else if (st.tLeft <= 0) {
      st.tLeft = 0; st.win = false; st.score = finalScore(st); st.over = true;
      push(st, { k: 'end' });
    }
    return st;
  }
  function lv_R(st) { return st.lv.R; }

  function avgQ(st) {
    if (!st.nPts) return 0;
    var sum = 0;
    for (var i = 0; i < st.strokes.length; i++) {
      var pts = st.strokes[i].pts;
      for (var j = 0; j < pts.length; j++) sum += Math.min(1, pts[j].qm);
    }
    return sum / st.nPts;
  }
  function score(st) {
    if (st.over) return st.score;
    var lv = st.lv;
    var base = Math.round(1000 * avgQ(st));
    return base;
  }
  function finalScore(st) {
    var lv = st.lv;
    var s = Math.round(1000 * avgQ(st));
    if (st.win) s += Math.round(500 * clamp(st.tLeft / lv.tmax, 0, 1));
    return s;
  }

  function thresholds(li) {
    // 1★ = 临完（门槛墨量） / 2★ = 临完且干净或较快 / 3★ = 又快又实
    return [Math.round(1000 * Q_THR), Math.round(1000 * Q_THR) + 200, Math.round(1000 * Q_THR) + 380];
  }
  function starsOf(li, sc) {
    var th = thresholds(li);
    if (sc >= th[2]) return 3; if (sc >= th[1]) return 2; if (sc >= th[0]) return 1; return 0;
  }

  // 不操作自检：笔永不落下 → 全程 0 墨、不临完
  function noopRun(li, seed) {
    var st = start(li, seed); if (!st) return null;
    var dt = 1 / 60, T = LEVELS[li].tmax + 1;
    for (var t = 0; t < T; t += dt) { st.brush.down = false; update(st, dt); }
    return { score: st.score, win: st.win };
  }

  // ── AI 驱动（验证用）：把笔移向当前落点；速度 + 含住深度决定墨量梯度 ──
  // settleQ：在当前点「含住到多满」才移向下一点 —— 对应人类的精细度：
  //   稳手（strong）会多洇一会儿 → 墨更实 → 分更高；急手（naive）刚过线就走。
  var SP = { random: 300, naive: 170, mid: 118, strong: 70 };
  var SETTLE = { naive: 0.66, mid: 0.82, strong: 0.96 };
  function aiStep(st, dt, mode) {
    var sp = SP[mode] || 120;
    var bx = st.brush.x, by = st.brush.y, tx, ty;
    if (mode === 'random') {
      if (!st._ai || st._ai.t <= 0) {
        st._ai = { t: 5 + Math.floor(Math.random() * 12), tx: 60 + Math.random() * 780, ty: 60 + Math.random() * 460 };
      }
      st._ai.t--;
      tx = st._ai.tx; ty = st._ai.ty;
    } else {
      var s = activeStroke(st);
      if (!s) { st.brush.down = false; return; }
      // 目标点：本档「含住深度」未到就停在 f，到了才移向 f+1（扫向下一段）
      var want = SETTLE[mode] || 0.7;
      var ti = (s.pts[s.f].q >= want) ? Math.min(s.f + 1, s.pts.length - 1) : s.f;
      tx = s.pts[ti].x; ty = s.pts[ti].y;
    }
    var dx = tx - bx, dy = ty - by, d = Math.hypot(dx, dy);
    var step = Math.min(sp * dt, d);
    if (d > 0.001) { bx += dx / d * step; by += dy / d * step; }
    st.brush.x = bx; st.brush.y = by; st.brush.down = true;
  }

  function start(li, seed) {
    li = clamp(li | 0, 0, LEVELS.length - 1);
    seed = (seed | 0) || 1;
    for (var a = 0; a < 200; a++) {
      var rnd = mulberry32(seed * 7919 + a * 104729 + li * 37);
      var gen = genStrokes(li, seed, rnd);
      if (gen && gen.strokes.length >= (LEVELS[li].glyphs.join('').length ? 1 : 1)) {
        var st = makeState(li, seed, gen);
        return st;
      }
    }
    return null;
  }

  var API = {
    W: W, H: H, PAPER_TOP: PAPER_TOP, PAPER_BOT: PAPER_BOT,
    R_COVER: R_COVER, Q_THR: Q_THR, DWELL_T: DWELL_T, GROW: GROW, DECAY: DECAY,
    V_SLOW: V_SLOW, V_FAST: V_FAST, GROW_FLOOR: GROW_FLOOR, growMul: growMul,
    LEVELS: LEVELS, T: T, GLYPH: GLYPH,
    clamp: clamp, mulberry32: mulberry32, catmull: catmull, resample: resample,
    genStrokes: genStrokes, makeState: makeState, activeStroke: activeStroke,
    start: start, update: update, score: score, finalScore: finalScore,
    avgQ: avgQ, thresholds: thresholds, starsOf: starsOf,
    noopRun: noopRun, aiStep: aiStep, SP: SP
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.SC307 = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
