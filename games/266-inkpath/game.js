(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.InkPathGame = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---- logical playfield (all coords in this space) ----
  var W = 720, H = 1080;
  var BALL_R = 14;
  var STAR_R = 18;
  var GOAL_R = 26;
  var GRAV = 0.42;          // per fixed step
  var REST = 0.30;          // normal restitution on ink
  var FRICT = 0.84;         // tangential friction on contact
  var WALL_REST = 0.45;
  var MAX_SPEED = 17;
  var LINE_HALF = 5;        // ink line half-thickness
  var WALL_HALF = 7;        // static wall half-thickness
  var SUBSTEPS = 4;
  var MIN_SEG = 6;          // min distance between recorded stroke points

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---- level definitions (coords in logical 720x1080) ----
  var LEVELS = [
    {
      name: '初笔',
      hint: '画一道斜坡，接住小球，送它去旗子。',
      ink: 1600,
      start: { x: 150, y: 150 },
      stars: [{ x: 380, y: 560 }],
      goal: { x: 600, y: 930 },
      walls: []
    },
    {
      name: '双星',
      hint: '两颗星都要收到，再奔向终点。',
      ink: 1750,
      start: { x: 150, y: 150 },
      stars: [{ x: 330, y: 430 }, { x: 545, y: 720 }],
      goal: { x: 560, y: 950 },
      walls: []
    },
    {
      name: '绕桩',
      hint: '中间的柱子能挡也能借力，绕过去。',
      ink: 1900,
      start: { x: 130, y: 150 },
      stars: [{ x: 525, y: 470 }, { x: 300, y: 760 }],
      goal: { x: 600, y: 950 },
      walls: [[360, 300, 360, 520]]
    },
    {
      name: '折线',
      hint: '三颗星散布，先想好路线再下笔。',
      ink: 2050,
      start: { x: 140, y: 140 },
      stars: [{ x: 600, y: 360 }, { x: 140, y: 640 }, { x: 560, y: 800 }],
      goal: { x: 380, y: 960 },
      walls: [[360, 700, 520, 700]]
    },
    {
      name: '聚碗',
      hint: '把星围在中心，再收口到旗子。',
      ink: 2100,
      start: { x: 360, y: 140 },
      stars: [{ x: 170, y: 560 }, { x: 560, y: 560 }, { x: 360, y: 840 }],
      goal: { x: 360, y: 965 },
      walls: []
    },
    {
      name: '精算',
      hint: '墨水不多，每一笔都要算准。',
      ink: 1550,
      start: { x: 120, y: 140 },
      stars: [{ x: 300, y: 300 }, { x: 600, y: 420 }, { x: 160, y: 640 }, { x: 560, y: 800 }],
      goal: { x: 380, y: 960 },
      walls: [[360, 520, 360, 700]]
    }
  ];

  function closestOnSeg(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1, dy = y2 - y1;
    var l2 = dx * dx + dy * dy;
    var t = l2 > 0 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0;
    if (t < 0) t = 0; else if (t > 1) t = 1;
    return { x: x1 + t * dx, y: y1 + t * dy };
  }

  function Game(opts) {
    opts = opts || {};
    this.rng = (opts.seed != null) ? mulberry32(opts.seed >>> 0) : Math.random;
    this.level = opts.level || 0;
    this.loadLevel(this.level);
  }

  Game.prototype.loadLevel = function (i) {
    if (i < 0) i = 0;
    if (i >= LEVELS.length) i = LEVELS.length - 1;
    this.level = i;
    var L = LEVELS[i];
    this.name = L.name;
    this.hint = L.hint;
    this.inkBudget = L.ink;
    this.startPos = { x: L.start.x, y: L.start.y };
    this.goal = { x: L.goal.x, y: L.goal.y };
    this.walls = L.walls.map(function (w) { return w.slice(); });
    this.stars = L.stars.map(function (s) { return { x: s.x, y: s.y, got: false }; });
    this.totalStars = this.stars.length;
    this.strokes = [];
    this.cur = null;
    this.usedInk = 0;
    this.collected = 0;
    this.frames = 0;
    this.restFrames = 0;
    this.phase = 'ready'; // ready | play | win | fail
    this.ball = { x: L.start.x, y: L.start.y, vx: 0, vy: 0, r: BALL_R };
    this.flash = 0;       // star-collect / event flash timer
    this.lastEvent = null; // 'star' | 'win' | 'fail'
  };

  Game.prototype.reset = function () { this.loadLevel(this.level); };

  Game.prototype.allStars = function () {
    return this.collected >= this.totalStars;
  };

  Game.prototype.inkLeft = function () {
    return Math.max(0, this.inkBudget - this.usedInk);
  };

  Game.prototype.canDraw = function () {
    return (this.phase === 'ready' || this.phase === 'play') && this.inkLeft() > 1;
  };

  Game.prototype.start = function () {
    if (this.phase === 'ready') this.phase = 'play';
  };

  Game.prototype.pointerDown = function (x, y) {
    if (!this.canDraw()) return;
    if (x < 0 || x > W || y < 0 || y > H) return;
    this.cur = { pts: [{ x: x, y: y }], len: 0 };
    this.strokes.push(this.cur);
  };

  Game.prototype.pointerMove = function (x, y) {
    if (!this.cur) return;
    if (!this.canDraw()) { this.cur = null; return; }
    var pts = this.cur.pts;
    var last = pts[pts.length - 1];
    var dx = x - last.x, dy = y - last.y;
    var d = Math.hypot(dx, dy);
    if (d < MIN_SEG) return;
    // clamp by remaining ink
    var left = this.inkLeft();
    if (d > left) {
      var k = left / d;
      x = last.x + dx * k;
      y = last.y + dy * k;
      d = left;
      this.cur.pts.push({ x: x, y: y });
      this.cur.len = this._strokeLen(this.cur);
      this.usedInk += d;
      this.cur = null; // out of ink, stop this stroke
      return;
    }
    this.cur.pts.push({ x: x, y: y });
    this.cur.len = this._strokeLen(this.cur);
    this.usedInk += d;
  };

  Game.prototype._strokeLen = function (s) {
    var p = s.pts, len = 0;
    for (var i = 1; i < p.length; i++) {
      len += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y);
    }
    return len;
  };

  Game.prototype.pointerUp = function () {
    if (this.cur && this.cur.pts.length < 2) {
      // a dot, drop it and refund
      var idx = this.strokes.indexOf(this.cur);
      if (idx >= 0) this.strokes.splice(idx, 1);
      this.usedInk = Math.max(0, this.usedInk - this.cur.len);
    }
    this.cur = null;
  };

  Game.prototype.undoStroke = function () {
    if (this.cur) { this.cur = null; return; }
    if (this.strokes.length === 0) return;
    var s = this.strokes.pop();
    this.usedInk = Math.max(0, this.usedInk - s.len);
  };

  Game.prototype.clearInk = function () {
    this.cur = null;
    this.strokes = [];
    this.usedInk = 0;
  };

  Game.prototype._collideSeg = function (x1, y1, x2, y2, half, rest, fric) {
    var b = this.ball;
    var c = closestOnSeg(b.x, b.y, x1, y1, x2, y2);
    var nx = b.x - c.x, ny = b.y - c.y;
    var d = Math.hypot(nx, ny);
    var minD = b.r + half;
    if (d >= minD) return;
    if (d < 1e-6) { nx = 0; ny = -1; d = 1e-6; }
    else { nx /= d; ny /= d; }
    var pen = minD - d;
    b.x += nx * pen; b.y += ny * pen;
    var vn = b.vx * nx + b.vy * ny;
    if (vn < 0) {
      var tx = b.vx - vn * nx, ty = b.vy - vn * ny; // tangential
      b.vx = tx * fric - rest * vn * nx;
      b.vy = ty * fric - rest * vn * ny;
    }
  };

  Game.prototype._physics = function () {
    var b = this.ball;
    var i, s, p, seg;
    // gather static walls
    for (var sub = 0; sub < SUBSTEPS; sub++) {
      b.vy += GRAV / SUBSTEPS;
      // clamp speed
      var sp = Math.hypot(b.vx, b.vy);
      if (sp > MAX_SPEED) { var k = MAX_SPEED / sp; b.vx *= k; b.vy *= k; }
      b.x += b.vx / SUBSTEPS;
      b.y += b.vy / SUBSTEPS;

      // static walls
      for (i = 0; i < this.walls.length; i++) {
        seg = this.walls[i];
        this._collideSeg(seg[0], seg[1], seg[2], seg[3], WALL_HALF, 0.4, 0.9);
      }
      // drawn ink
      for (i = 0; i < this.strokes.length; i++) {
        s = this.strokes[i];
        p = s.pts;
        for (var j = 1; j < p.length; j++) {
          this._collideSeg(p[j - 1].x, p[j - 1].y, p[j].x, p[j].y, LINE_HALF, REST, FRICT);
        }
      }
      // screen side walls
      if (b.x < b.r) { b.x = b.r; if (b.vx < 0) b.vx = -b.vx * WALL_REST; }
      if (b.x > W - b.r) { b.x = W - b.r; if (b.vx > 0) b.vx = -b.vx * WALL_REST; }
    }
  };

  Game.prototype.step = function () {
    if (this.phase !== 'play') return;
    this.frames++;
    if (this.flash > 0) this.flash--;
    this._physics();

    // collect stars
    var b = this.ball;
    for (var i = 0; i < this.stars.length; i++) {
      var st = this.stars[i];
      if (!st.got) {
        if (Math.hypot(b.x - st.x, b.y - st.y) < b.r + STAR_R) {
          st.got = true; this.collected++; this.flash = 12; this.lastEvent = 'star';
        }
      }
    }
    // win
    if (this.allStars() && Math.hypot(b.x - this.goal.x, b.y - this.goal.y) < b.r + GOAL_R) {
      this.phase = 'win'; this.lastEvent = 'win'; this.flash = 20; return;
    }
    // fail (fell off bottom)
    if (b.y - b.r > H) {
      this.phase = 'fail'; this.lastEvent = 'fail'; return;
    }
    // rest detection (not a fail by itself; player controls retry)
    var speed = Math.hypot(b.vx, b.vy);
    if (speed < 0.6) this.restFrames++; else this.restFrames = 0;
  };

  Game.prototype.nextLevel = function () {
    if (this.level < LEVELS.length - 1) this.loadLevel(this.level + 1);
    else this.phase = 'allclear';
  };

  Game.W = W; Game.H = H; Game.LEVELS = LEVELS; Game.BALL_R = BALL_R;
  Game.STAR_R = STAR_R; Game.GOAL_R = GOAL_R;

  return { Game: Game, W: W, H: H, LEVELS: LEVELS };
});
