// 349-strata · 核心逻辑 + 化石几何生成（零 DOM / 零 Canvas，可 Node 冒烟）
// UMD：浏览器挂 window.STRATA；Node 下 module.exports。
(function (global, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else global.STRATA = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  // —— 决定论随机 ——
  function makeRng(seed) {
    var s = (seed >>> 0) || 1;
    return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }

  // —— 几何图元 ——
  function Gen(cols, rows) {
    this.cols = cols; this.rows = rows;
    this.cx = (cols - 1) / 2; this.cy = (rows - 1) / 2;
    this.set = {};
    var self = this, C = cols;
    this.idx = function (c, r) { return r * C + c; };
    this.disc = function (x, y, rad) {
      var r2 = rad * rad, x0 = Math.max(0, Math.floor(x - rad)), x1 = Math.min(cols - 1, Math.ceil(x + rad));
      var y0 = Math.max(0, Math.floor(y - rad)), y1 = Math.min(rows - 1, Math.ceil(y + rad));
      for (var r = y0; r <= y1; r++) for (var c = x0; c <= x1; c++) {
        var dx = c - x, dy = r - y; if (dx * dx + dy * dy <= r2) self.set[self.idx(c, r)] = 1;
      }
    };
    this.line = function (x0, y0, x1, y1, w) {
      var d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d)), i, t;
      for (i = 0; i <= n; i++) { t = i / n; self.disc(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, w); }
    };
    this.ellipseFill = function (x, y, ax, ay) {
      for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
        var dx = (c - x) / ax, dy = (r - y) / ay; if (dx * dx + dy * dy <= 1) self.set[self.idx(c, r)] = 1;
      }
    };
    this.arcBand = function (x, y, R, w, a0, a1) {
      var step = 0.08, a;
      for (a = a0; a <= a1; a += step) { self.disc(x + Math.cos(a) * R, y + Math.sin(a) * R, w); }
    };
    this.tri = function (ax, ay, bx, by, dx, dy) {
      function sign(px, py, qx, qy, rx, ry) { return (px - rx) * (qy - ry) - (qx - rx) * (py - ry); }
      var minx = Math.max(0, Math.floor(Math.min(ax, bx, dx))), maxx = Math.min(cols - 1, Math.ceil(Math.max(ax, bx, dx)));
      var miny = Math.max(0, Math.floor(Math.min(ay, by, dy))), maxy = Math.min(rows - 1, Math.ceil(Math.max(ay, by, dy)));
      for (var r = miny; r <= maxy; r++) for (var c = minx; c <= maxx; c++) {
        var d1 = sign(c, r, ax, ay, bx, by), d2 = sign(c, r, bx, by, dx, dy), d3 = sign(c, r, dx, dy, ax, ay);
        var neg = (d1 < 0) || (d2 < 0) || (d3 < 0), pos = (d1 > 0) || (d2 > 0) || (d3 > 0);
        if (!(neg && pos)) self.set[self.idx(c, r)] = 1;
      }
    };
  }

  // 造型生成：返回化石单元格的 Set
  function genFossil(cfg) {
    var cols = cfg.cols, rows = cfg.rows, rng = makeRng(cfg.seed || 1);
    var G = new Gen(cols, rows);
    var m = Math.min(cols, rows);
    var S = (cfg.scale || 1);
    var R = m * 0.42 * S;
    switch (cfg.shape) {
      case 'spiral': {
        var turns = 1.7 + m * 0.045 * S;
        var a = R / (turns * Math.PI * 2);
        var w = Math.max(0.7, 0.85 * S);
        var steps = 200, ang, rr;
        for (var i = 0; i <= steps; i++) {
          ang = (i / steps) * turns * Math.PI * 2;
          rr = a * ang; if (rr > R) break;
          G.disc(G.cx + Math.cos(ang) * rr, G.cy + Math.sin(ang) * rr, w);
        }
        break;
      }
      case 'star': {
        var arms = 5, w2 = Math.max(0.7, 0.9 * S);
        for (var k = 0; k < arms; k++) {
          var aa = -Math.PI / 2 + k * Math.PI * 2 / arms;
          G.line(G.cx, G.cy, G.cx + Math.cos(aa) * R, G.cy + Math.sin(aa) * R, w2);
        }
        G.disc(G.cx, G.cy, w2 * 1.6);
        break;
      }
      case 'ring': { // 开口弧（C 形壳），不封闭 => 不会困住内部沉积
        var w3 = Math.max(0.75, 0.95 * S);
        G.arcBand(G.cx, G.cy, R * 0.92, w3, Math.PI * 0.12, Math.PI * 1.88);
        break;
      }
      case 'fish': {
        var ax = m * 0.30 * S, ay = m * 0.18 * S;
        G.ellipseFill(G.cx + ax * 0.25, G.cy, ax, ay);
        G.tri(G.cx - ax * 0.75, G.cy - ay * 0.55, G.cx - ax * 1.55, G.cy, G.cx - ax * 0.75, G.cy + ay * 0.55);
        G.line(G.cx - ax * 0.6, G.cy, G.cx + ax * 1.0, G.cy, 0.7 * S);
        break;
      }
      case 'fern': {
        var w4 = Math.max(0.6, 0.75 * S);
        G.line(G.cx, rows - 1, G.cx, 1, w4);
        var step = Math.max(2, Math.round(rows * 0.18));
        var dir = 1, L, r;
        for (r = rows - 2; r > 2; r -= step) {
          L = 2 + (r / rows) * (m * 0.32) * S;
          G.line(G.cx, r, G.cx + dir * L, r - step * 0.7, w4 * 0.85);
          dir = -dir;
        }
        break;
      }
      case 'coral': {
        var w5 = Math.max(0.6, 0.8 * S), base = rows - 1, n = 5, L2, ang2, ba = -Math.PI / 2;
        for (var b = 0; b < n; b++) {
          ang2 = ba + (b - (n - 1) / 2) * (Math.PI * 0.42 / Math.max(1, n - 1));
          L2 = R * (0.7 + rng() * 0.25);
          var tx = G.cx + Math.cos(ang2) * L2, ty = base + Math.sin(ang2) * L2;
          G.line(G.cx, base, tx, ty, w5);
          G.line(tx, ty, tx + Math.cos(ang2 - 0.5) * L2 * 0.4, ty + Math.sin(ang2 - 0.5) * L2 * 0.4, w5 * 0.7);
          G.line(tx, ty, tx + Math.cos(ang2 + 0.5) * L2 * 0.4, ty + Math.sin(ang2 + 0.5) * L2 * 0.4, w5 * 0.7);
        }
        G.disc(G.cx, base, w5 * 1.4);
        break;
      }
      case 'blob': {
        var axb = m * 0.33 * S, ayb = m * 0.24 * S;
        G.ellipseFill(G.cx, G.cy, axb, ayb);
        break;
      }
      case 'sun': {
        var armsS = 7, wS = Math.max(0.65, 0.8 * S);
        for (var s = 0; s < armsS; s++) {
          var as = -Math.PI / 2 + s * Math.PI * 2 / armsS;
          G.line(G.cx, G.cy, G.cx + Math.cos(as) * R, G.cy + Math.sin(as) * R, wS);
        }
        G.disc(G.cx, G.cy, wS * 1.8);
        break;
      }
      case 'chain': {
        var w6 = Math.max(0.7, 0.85 * S), amp = m * 0.20 * S, ph = rng() * 6.28, prevx = 1, prevy = G.cy + Math.sin(ph) * amp;
        for (var cc = 2; cc < cols - 1; cc++) {
          var yy = G.cy + Math.sin(cc * 0.7 + ph) * amp;
          G.line(prevx, prevy, cc, yy, w6); prevx = cc; prevy = yy;
        }
        break;
      }
      case 'geode': {
        var w7 = Math.max(0.8, 1.0 * S), n7 = 6;
        var pts = [];
        for (var g = 0; g < n7; g++) {
          var xg = G.cx + (rng() * 2 - 1) * R * 0.6, yg = G.cy + (rng() * 2 - 1) * R * 0.6;
          G.disc(xg, yg, w7 * (0.8 + rng() * 0.7)); pts.push([xg, yg]);
        }
        for (var p = 0; p < pts.length; p++) G.line(G.cx, G.cy, pts[p][0], pts[p][1], w7 * 0.6);
        break;
      }
      case 'fernBig': {
        var w8 = Math.max(0.65, 0.8 * S);
        G.line(G.cx, rows - 1, G.cx, 1, w8);
        var stepB = Math.max(2, Math.round(rows * 0.14)), dirB = 1, LB, rb;
        for (rb = rows - 2; rb > 2; rb -= stepB) {
          LB = 2 + (rb / rows) * (m * 0.40) * S;
          G.line(G.cx, rb, G.cx + dirB * LB, rb - stepB * 0.6, w8 * 0.85);
          G.line(G.cx + dirB * LB * 0.6, rb - stepB * 0.3, G.cx + dirB * LB * 1.05, rb - stepB * 0.9, w8 * 0.7);
          dirB = -dirB;
        }
        break;
      }
      case 'finale': {
        var wf = Math.max(0.6, 0.75 * S), turnsF = 1.5, aF = R / (turnsF * Math.PI * 2);
        for (var fi = 0; fi <= 160; fi++) {
          var af = (fi / 160) * turnsF * Math.PI * 2, rf = aF * af; if (rf > R * 0.8) break;
          G.disc(G.cx + Math.cos(af) * rf, G.cy + Math.sin(af) * rf, wf);
        }
        var armF = 6;
        for (var sf = 0; sf < armF; sf++) {
          var aaf = -Math.PI / 2 + sf * Math.PI * 2 / armF;
          G.line(G.cx, G.cy, G.cx + Math.cos(aaf) * R * 0.85, G.cy + Math.sin(aaf) * R * 0.85, wf);
        }
        G.disc(G.cx, G.cy, wf * 1.6);
        break;
      }
      default:
        G.disc(G.cx, G.cy, m * 0.2);
    }
    // 保解后处理：从边界洪泛沉积格；不可达的沉积格并入化石（硬保证「零损伤可通关」）
    var reach = {}, queue = [], colsG = cols, rowsG = rows;
    function pushSeed(c, r) { var i = r * colsG + c; if (!G.set[i] && !reach[i]) { reach[i] = 1; queue.push(i); } }
    for (var c0 = 0; c0 < colsG; c0++) { pushSeed(c0, 0); pushSeed(c0, rowsG - 1); }
    for (var r0 = 0; r0 < rowsG; r0++) { pushSeed(0, r0); pushSeed(colsG - 1, r0); }
    var DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (queue.length) {
      var cur = queue.pop(), cc2 = cur % colsG, rr2 = (cur / colsG) | 0;
      for (var d = 0; d < 4; d++) {
        var nc = cc2 + DIRS[d][0], nr = rr2 + DIRS[d][1];
        if (nc < 0 || nr < 0 || nc >= colsG || nr >= rowsG) continue;
        var ni = nr * colsG + nc;
        if (!G.set[ni] && !reach[ni]) { reach[ni] = 1; queue.push(ni); }
      }
    }
    for (var iAll = 0; iAll < colsG * rowsG; iAll++) if (!G.set[iAll] && !reach[iAll]) G.set[iAll] = 1;
    return G.set;
  }

  // —— 游戏状态机 ——
  var SED = 0, FOSSIL = 1;      // base
  var COVERED = 0, CLEARED = 1; // sediment cleared flag
  var CRACKED = 2;              // fossil cracked flag

  function Game(cfg) {
    this.cfg = cfg;
    this.cols = cfg.cols; this.rows = cfg.rows; this.brush = cfg.brush;
    this.fossilSet = genFossil(cfg);
    this.N = this.cols * this.rows;
    this.base = new Uint8Array(this.N);
    this.state = new Uint8Array(this.N); // 0 covered sed / 1 cleared / fossil:0 covered,2 cracked
    this.fossilCount = 0;
    for (var i = 0; i < this.N; i++) {
      if (this.fossilSet[i]) { this.base[i] = FOSSIL; this.fossilCount++; }
      else { this.base[i] = SED; }
    }
    this.totalSediment = this.N - this.fossilCount;
    this.clearedCount = 0; this.cracks = 0; this.score = 0;
    this.strokes = []; this.cur = null;
    // 常量挂实例（render 等外部模块通过 g.SED / g.FOSSIL 访问）
    this.SED = SED; this.FOSSIL = FOSSIL; this.COVERED = COVERED; this.CLEARED = CLEARED; this.CRACKED = CRACKED;
  }

  Game.prototype.idx = function (c, r) { return r * this.cols + c; };
  Game.prototype.inB = function (c, r) { return c >= 0 && r >= 0 && c < this.cols && r < this.rows; };
  Game.prototype.isFossil = function (i) { return this.base[i] === FOSSIL; };

  Game.prototype.beginStroke = function () { this.cur = []; };
  Game.prototype.brushAt = function (c, r) {
    if (!this.cur) this.cur = [];
    var R = this.brush, x0 = Math.max(0, Math.floor(c - R)), x1 = Math.min(this.cols - 1, Math.ceil(c + R));
    var y0 = Math.max(0, Math.floor(r - R)), y1 = Math.min(this.rows - 1, Math.ceil(r + R)), i, cc, rr;
    var R2 = R * R;
    for (rr = y0; rr <= y1; rr++) for (cc = x0; cc <= x1; cc++) {
      var dx = cc - c, dy = rr - r; if (dx * dx + dy * dy > R2) continue;
      i = this.idx(cc, rr);
      var b = this.base[i], st = this.state[i];
      if (b === SED && st === COVERED) {
        this.state[i] = CLEARED; this.clearedCount++; this.score += 10;
        this.cur.push(i);
      } else if (b === FOSSIL && cc === c && rr === r && st !== CRACKED) {
        // 化石只被「笔刷中心直接命中」才裂；圆盘溅射扫过边缘不裂（零裂通关由此保证）
        this.state[i] = CRACKED; this.cracks++; this.score -= 30;
        this.cur.push(i);
      }
    }
  };
  Game.prototype.endStroke = function () {
    if (this.cur && this.cur.length) this.strokes.push(this.cur);
    this.cur = null;
  };
  Game.prototype.undo = function () {
    var s = this.strokes.pop(); if (!s) return false;
    for (var k = 0; k < s.length; k++) {
      var i = s[k];
      if (this.base[i] === SED) { this.state[i] = COVERED; this.clearedCount--; this.score -= 10; }
      else { this.state[i] = 0; this.cracks--; this.score += 30; }
    }
    return true;
  };
  Game.prototype.reset = function () {
    for (var i = 0; i < this.N; i++) this.state[i] = 0;
    this.clearedCount = 0; this.cracks = 0; this.score = 0; this.strokes = []; this.cur = null;
  };
  Game.prototype.isWon = function () { return this.clearedCount >= this.totalSediment; };
  Game.prototype.tol = function () { return Math.max(2, Math.round(this.fossilCount * 0.12)); };
  Game.prototype.stars = function () {
    if (this.cracks === 0) return 3;
    if (this.cracks <= this.tol()) return 2;
    return 1;
  };
  Game.prototype.snapshot = function () {
    return {
      cleared: this.clearedCount, total: this.totalSediment, cracks: this.cracks,
      score: this.score, won: this.isWon(), fossilCount: this.fossilCount,
      stars: this.isWon() ? this.stars() : 0, progress: this.totalSediment ? this.clearedCount / this.totalSediment : 0
    };
  };
  // 验证用：模拟「强策略」——只刷沉积格，零损伤通关
  Game.prototype.solveStrong = function () {
    for (var i = 0; i < this.N; i++) if (this.base[i] === SED && this.state[i] === COVERED) { this.state[i] = CLEARED; this.clearedCount++; this.score += 10; }
    return this.isWon();
  };
  // 验证用：模拟「随机刷」——随机点格，直到全清（会裂很多）
  Game.prototype.solveRandom = function (rng, maxSteps) {
    var steps = 0, guard = (maxSteps || 4000);
    while (!this.isWon() && steps < guard) {
      var c = Math.floor(rng() * this.cols), r = Math.floor(rng() * this.rows);
      this.brushAt(c, r); steps++;
    }
    return { won: this.isWon(), cracks: this.cracks, steps: steps };
  };
  // 验证用：合法笔刷贪心求解——中心只落沉积格（溅射不伤化石）→ 恒零裂可达
  Game.prototype.legalCenters = function () {
    var out = [];
    for (var i = 0; i < this.N; i++) if (this.base[i] === SED) out.push(i);
    return out;
  };
  Game.prototype.solveLegal = function () {
    var centers = this.legalCenters(), guard = 5000;
    while (!this.isWon() && guard-- > 0) {
      var best = -1, bestCov = null, bestN = 0;
      for (var k = 0; k < centers.length; k++) {
        var i = centers[k], cov = [], c = i % this.cols, r = (i / this.cols) | 0;
        if (this.base[i] === SED && this.state[i] === COVERED) cov.push(i);
        var nb = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (var d = 0; d < 4; d++) {
          var nc = c + nb[d][0], nr = r + nb[d][1];
          if (nc < 0 || nr < 0 || nc >= this.cols || nr >= this.rows) continue;
          var j = this.idx(nc, nr);
          if (this.base[j] === SED && this.state[j] === COVERED) cov.push(j);
        }
        if (cov.length > bestN) { bestN = cov.length; best = i; bestCov = cov; }
      }
      if (bestN === 0) return { won: this.isWon(), cracks: this.cracks, stuck: true };
      this.beginStroke();
      for (var q = 0; q < bestCov.length; q++) {
        var cell = bestCov[q];
        this.brushAt(cell % this.cols, (cell / this.cols) | 0);
      }
      this.endStroke();
    }
    return { won: this.isWon(), cracks: this.cracks, stuck: false };
  };

  // 邻接辅助（供 render 计算「揭示/暖意」）
  Game.prototype.neighbors4 = function (i) {
    var c = i % this.cols, r = (i / this.cols) | 0, out = [];
    if (c > 0) out.push(i - 1); if (c < this.cols - 1) out.push(i + 1);
    if (r > 0) out.push(i - this.cols); if (r < this.rows - 1) out.push(i + this.cols);
    return out;
  };

  return { Game: Game, genFossil: genFossil, makeRng: makeRng, SED: SED, FOSSIL: FOSSIL, COVERED: COVERED, CLEARED: CLEARED, CRACKED: CRACKED, VERSION: '349' };
});
