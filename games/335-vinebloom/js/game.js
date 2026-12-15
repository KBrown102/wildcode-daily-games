// game.js — 抽藤·一线春 纯逻辑层（UMD：浏览器挂 window.VineGame，Node 可 require 跑冒烟）
// 物理：重力 + 圆-线段双向碰撞（藤线为静态导轨），露珠沿线滚落收集花苞。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VineGame = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var W = 900, H = 600;
  var G = 1500;            // 重力 px/s^2
  var BALL_R = 9;
  var REST_E = 0.16;       // 法向回弹
  var TAN_FRICTION = 0.994;
  var CAPTURE_PAD = 15;    // 绽放判定 = bud.r + BALL_R + pad
  var REST_SPEED = 16;     // 低于此且贴地/贴平轨 → 停
  var FLOOR_Y = H - 36;
  var SUBSTEPS = 4;

  // —— 关卡（x、y 严格递增，保证下行右向单坡，露珠恒加速不滞）——
  var LEVELS = [
    { name: '春芽', season: 'spring',
      start: { x: 140, y: 90 },
      buds: [ { x: 330, y: 230 }, { x: 540, y: 360 }, { x: 740, y: 480 } ], walls: [] },
    { name: '春风', season: 'spring',
      start: { x: 120, y: 80 },
      buds: [ { x: 270, y: 180 }, { x: 450, y: 290 }, { x: 630, y: 400 }, { x: 800, y: 500 } ], walls: [] },
    { name: '夏蔓', season: 'summer',
      start: { x: 150, y: 80 },
      buds: [ { x: 220, y: 170 }, { x: 400, y: 260 }, { x: 560, y: 360 }, { x: 740, y: 470 } ], walls: [] },
    { name: '夏荫', season: 'summer',
      start: { x: 130, y: 80 },
      buds: [ { x: 300, y: 200 }, { x: 520, y: 300 }, { x: 720, y: 430 } ],
      walls: [ { x1: 0, y1: 372, x2: 432, y2: 372 } ] },
    { name: '秋实', season: 'autumn',
      start: { x: 140, y: 80 },
      buds: [ { x: 250, y: 160 }, { x: 420, y: 240 }, { x: 580, y: 330 }, { x: 720, y: 420 }, { x: 840, y: 500 } ], walls: [] },
    { name: '秋野', season: 'autumn',
      start: { x: 120, y: 80 },
      buds: [ { x: 220, y: 150 }, { x: 380, y: 220 }, { x: 520, y: 300 }, { x: 660, y: 380 }, { x: 780, y: 460 }, { x: 860, y: 540 } ], walls: [] },
    { name: '冬藏', season: 'winter',
      start: { x: 150, y: 80 },
      buds: [ { x: 200, y: 140 }, { x: 340, y: 200 }, { x: 470, y: 270 }, { x: 600, y: 340 }, { x: 710, y: 410 }, { x: 810, y: 480 }, { x: 880, y: 540 } ], walls: [] },
    { name: '四季归', season: 'all',
      start: { x: 140, y: 80 },
      buds: [ { x: 180, y: 130 }, { x: 300, y: 190 }, { x: 420, y: 250 }, { x: 540, y: 310 }, { x: 650, y: 370 }, { x: 750, y: 430 }, { x: 840, y: 490 }, { x: 880, y: 555 } ], walls: [] }
  ];

  function segLen(a, b) { return Math.hypot(b.x - a.x, b.y - a.y); }
  function polyLen(pts) { var s = 0; for (var i = 1; i < pts.length; i++) s += segLen(pts[i - 1], pts[i]); return s; }

  // Catmull-Rom 平滑穿过控制点，采样成密集折线（避免拐点弹飞）
  function catmullRom(pts, perSeg) {
    perSeg = perSeg || 10;
    if (pts.length < 3) return pts.map(function (p) { return { x: p.x, y: p.y }; });
    var out = [];
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[i - 1] || pts[i];
      var p1 = pts[i];
      var p2 = pts[i + 1];
      var p3 = pts[i + 2] || p2;
      for (var j = 0; j < perSeg; j++) {
        var t = j / perSeg, t2 = t * t, t3 = t2 * t;
        var x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
        var y = 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
        out.push({ x: x, y: y });
      }
    }
    out.push({ x: pts[pts.length - 1].x, y: pts[pts.length - 1].y });
    return out;
  }

  // 每关的「最优解」平滑折线（start + 所有 bud 按序）
  function solutionSmooth(level) {
    var ctrl = [level.start].concat(level.buds);
    return catmullRom(ctrl, 12);
  }

  function closestOnSeg(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
    var t = l2 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0;
    if (t < 0) t = 0; else if (t > 1) t = 1;
    return { x: x1 + t * dx, y: y1 + t * dy };
  }

  function createGame() {
    var g = {
      W: W, H: H, levels: LEVELS, levelIndex: 0,
      strokes: [], inkMax: 0, inkUsed: 0, inkPar: 0,
      ball: null, buds: [], walls: [], start: null,
      phase: 'draw', restTimer: 0, combo: 0, blooms: 0,
      bloomTotal: 0, events: []
    };

    function cur() { return LEVELS[g.levelIndex]; }

    g.loadLevel = function (i) {
      g.levelIndex = Math.max(0, Math.min(LEVELS.length - 1, i | 0));
      var L = cur();
      g.strokes = []; g.inkUsed = 0; g.ball = null;
      g.phase = 'draw'; g.restTimer = 0; g.combo = 0; g.blooms = 0;
      g.buds = L.buds.map(function (b) { return { x: b.x, y: b.y, r: b.r || 14, bloomed: false }; });
      g.walls = (L.walls || []).map(function (w) { return { x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2 }; });
      g.start = { x: L.start.x, y: L.start.y };
      g.bloomTotal = g.buds.length;
      var solLen = polyLen(solutionSmooth(L));
      g.inkPar = solLen * 1.18;
      g.inkMax = solLen * 1.9;
      g.events = [];
    };

    g.addStroke = function (pts) {
      if (g.phase !== 'draw') return false;
      if (!pts || pts.length < 2) return false;
      var len = polyLen(pts);
      if (len < 4) return false;
      if (g.inkUsed + len > g.inkMax + 0.5) return false;
      g.strokes.push({ pts: pts.map(function (p) { return { x: p.x, y: p.y }; }), len: len });
      g.inkUsed += len;
      return true;
    };

    g.clearStrokes = function () {
      if (g.phase === 'fly') return;
      g.strokes = []; g.inkUsed = 0;
      g.buds.forEach(function (b) { b.bloomed = false; });
      g.blooms = 0; g.combo = 0;
    };

    g.launch = function () {
      if (g.phase !== 'draw') return false;
      g.ball = { x: g.start.x, y: g.start.y, vx: 0, vy: 0, r: BALL_R, alive: true };
      g.phase = 'fly'; g.restTimer = 0; g.combo = 0;
      g.events.push({ type: 'launch' });
      return true;
    };

    // 重试：露珠回起点，保留已绽放与已画藤
    g.reset = function () {
      if (g.phase === 'fly' || g.phase === 'win') {
        g.ball = null; g.phase = 'draw'; g.restTimer = 0; g.combo = 0;
      }
    };

    function resolveSeg(b, x1, y1, x2, y2) {
      var cp = closestOnSeg(b.x, b.y, x1, y1, x2, y2);
      var nx = b.x - cp.x, ny = b.y - cp.y, d = Math.hypot(nx, ny);
      if (d >= b.r) return;
      if (d < 1e-6) { nx = 0; ny = -1; d = 1e-6; } else { nx /= d; ny /= d; }
      var pen = b.r - d;
      b.x += nx * pen; b.y += ny * pen;
      var vn = b.vx * nx + b.vy * ny;
      if (vn < 0) { b.vx -= (1 + REST_E) * vn * nx; b.vy -= (1 + REST_E) * vn * ny; }
      var tx = -ny, ty = nx, vt = b.vx * tx + b.vy * ty, nvt = vt * TAN_FRICTION;
      b.vx += (nvt - vt) * tx; b.vy += (nvt - vt) * ty;
    }

    // 藤蔓 = 导轨：露珠贴近时吸附并沿切线滑行（保证「画线即路径」）
    function railCapture(b) {
      var bestD = 1e9, bx = 0, by = 0, bdx = 0, bdy = 0;
      for (var s = 0; s < g.strokes.length; s++) {
        var p = g.strokes[s].pts;
        for (var i = 1; i < p.length; i++) {
          var cp = closestOnSeg(b.x, b.y, p[i - 1].x, p[i - 1].y, p[i].x, p[i].y);
          var d = Math.hypot(b.x - cp.x, b.y - cp.y);
          if (d < bestD) {
            bestD = d; bx = cp.x; by = cp.y;
            var L = Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y) || 1;
            bdx = (p[i].x - p[i - 1].x) / L; bdy = (p[i].y - p[i - 1].y) / L;
          }
        }
      }
      if (bestD <= b.r + 14) {
        b.x = bx; b.y = by;
        var vt = b.vx * bdx + b.vy * bdy;
        b.vx = vt * bdx; b.vy = vt * bdy;
        b.onRail = true; return true;
      }
      b.onRail = false; return false;
    }

    function capture(b) {
      for (var i = 0; i < g.buds.length; i++) {
        var bud = g.buds[i];
        if (bud.bloomed) continue;
        if (Math.hypot(b.x - bud.x, b.y - bud.y) < bud.r + b.r + CAPTURE_PAD) {
          bud.bloomed = true; g.blooms++; g.combo++;
          g.events.push({ type: 'bloom', x: bud.x, y: bud.y, combo: g.combo });
        }
      }
    }

    g.update = function (dt) {
      if (g.phase !== 'fly' || !g.ball || !g.ball.alive) return;
      if (dt > 1 / 30) dt = 1 / 30;
      var h = dt / SUBSTEPS, b = g.ball, maxV = 1700;
      for (var s = 0; s < SUBSTEPS; s++) {
        b.vy += G * h; b.x += b.vx * h; b.y += b.vy * h;
        railCapture(b);
        for (var w = 0; w < g.walls.length; w++) {
          var wl = g.walls[w]; resolveSeg(b, wl.x1, wl.y1, wl.x2, wl.y2);
        }
        if (b.y > FLOOR_Y - b.r) { b.y = FLOOR_Y - b.r; if (b.vy > 0) b.vy = -b.vy * REST_E; b.vx *= 0.9; }
        if (b.x < b.r) { b.x = b.r; if (b.vx < 0) b.vx = -b.vx * REST_E; }
        if (b.x > W - b.r) { b.x = W - b.r; if (b.vx > 0) b.vx = -b.vx * REST_E; }
        var sp = Math.hypot(b.vx, b.vy);
        if (sp > maxV) { b.vx *= maxV / sp; b.vy *= maxV / sp; }
        capture(b);
      }
      var sp2 = Math.hypot(b.vx, b.vy);
      if (!b.onRail && sp2 < REST_SPEED && b.y >= FLOOR_Y - b.r - 3) {
        g.restTimer += dt;
        if (g.restTimer > 0.5) { b.alive = false; g.phase = 'draw'; }
      } else g.restTimer = 0;
      if (g.blooms >= g.bloomTotal) {
        g.phase = 'win'; g.events.push({ type: 'win', stars: g.stars() });
      }
    };

    g.stars = function () {
      if (g.inkUsed <= g.inkPar * 1.001) return 3;
      if (g.inkUsed <= g.inkPar * 1.5) return 2;
      return 1;
    };
    g.inkLeft = function () { return Math.max(0, g.inkMax - g.inkUsed); };
    g.bloomCount = function () { return g.blooms; };

    return g;
  }

  return {
    createGame: createGame, LEVELS: LEVELS, catmullRom: catmullRom,
    solutionSmooth: solutionSmooth, polyLen: polyLen,
    consts: { W: W, H: H, BALL_R: BALL_R, FLOOR_Y: FLOOR_Y }
  };
});
