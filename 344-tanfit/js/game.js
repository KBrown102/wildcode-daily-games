/*
 * 拼板 · 一形归  — 纯逻辑内核（UMD，可在 Node 直接 require 跑冒烟）
 * 玩法：把托盘里的几何板块拖到画布、旋转对齐，严丝合缝填满目标剪影即过关。
 * 剪影由若干多连块(polyomino)的并集构造而成，因此「原始放置」天然是一个合法解 → 保证可解。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TanfitGame = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------- 可复现随机 ----------
  function hashStr(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function makeRng(seed) {
    const s = (typeof seed === 'string') ? hashStr(seed) : (seed >>> 0);
    const r = mulberry32(s || 1);
    r.int = function (a, b) { return a + Math.floor(r() * (b - a + 1)); };
    r.pick = function (arr) { return arr[Math.floor(r() * arr.length)]; };
    return r;
  }

  // ---------- 形状库（已归一化到 min(0,0)）----------
  // sym = 旋转等价周期（1:任意旋转同形 / 2:180°同形 / 4:四向各异）
  const SHAPES = {
    mono: { cells: [[0, 0]], sym: 1 },
    domI: { cells: [[0, 0], [1, 0]], sym: 2 },
    triI: { cells: [[0, 0], [1, 0], [2, 0]], sym: 2 },
    triL: { cells: [[0, 0], [1, 0], [0, 1]], sym: 4 },
    tetO: { cells: [[0, 0], [1, 0], [0, 1], [1, 1]], sym: 1 },
    tetI: { cells: [[0, 0], [1, 0], [2, 0], [3, 0]], sym: 2 },
    tetL: { cells: [[0, 0], [1, 0], [2, 0], [2, 1]], sym: 4 },
    tetJ: { cells: [[0, 0], [1, 0], [2, 0], [0, 1]], sym: 4 },
    tetT: { cells: [[0, 0], [1, 0], [2, 0], [1, 1]], sym: 4 },
    tetS: { cells: [[1, 0], [2, 0], [0, 1], [1, 1]], sym: 2 },
    tetZ: { cells: [[0, 0], [1, 0], [1, 1], [2, 1]], sym: 2 },
  };

  function rotOnce(cells) {
    let minx = 1e9, miny = 1e9;
    const r = cells.map(function (c) { return [-c[1], c[0]]; });
    r.forEach(function (c) { if (c[0] < minx) minx = c[0]; if (c[1] < miny) miny = c[1]; });
    return r.map(function (c) { return [c[0] - minx, c[1] - miny]; });
  }
  function cellsAt(key, rot) {
    let c = SHAPES[key].cells.map(function (p) { return p.slice(); });
    rot = ((rot % 4) + 4) % 4;
    for (let i = 0; i < rot; i++) c = rotOnce(c);
    return c;
  }
  function bbox(cells) {
    let maxx = 0, maxy = 0;
    cells.forEach(function (c) { if (c[0] > maxx) maxx = c[0]; if (c[1] > maxy) maxy = c[1]; });
    return { w: maxx + 1, h: maxy + 1 };
  }
  // 从 from 旋转到与 solRot 等价所需的最少「正向旋转」步数（考虑对称）
  function minRotSteps(from, to, sym) {
    const targetMod = (((to % 4) + 4) % 4) % sym;
    let best = 4;
    for (let k = 0; k < 4; k++) {
      const r = (from + k) % 4;
      if (r % sym === targetMod) { best = Math.min(best, k); }
    }
    return best;
  }

  // ---------- 关卡配置 ----------
  function levelConfig(level) {
    const L = Math.max(1, Math.min(12, level));
    const W = 4 + Math.floor((L - 1) / 2);   // 4 .. 9
    const H = 4 + Math.floor((L - 1) / 3);   // 4 .. 7
    const pieces = Math.min(12, 2 + L);       // 3 .. 12
    let pool;
    if (L <= 2) pool = ['domI', 'triL', 'triI', 'tetO', 'tetT'];
    else if (L <= 5) pool = ['domI', 'triL', 'triI', 'tetO', 'tetT', 'tetL', 'tetJ', 'tetI', 'tetS', 'tetZ'];
    else pool = ['domI', 'triL', 'triI', 'tetO', 'tetT', 'tetL', 'tetJ', 'tetI', 'tetS', 'tetZ', 'mono'];
    return { W: W, H: H, pieces: pieces, pool: pool };
  }

  // ---------- 生成谜题（剪影 = 多连块并集，天然可解）----------
  function genPuzzle(level, seed) {
    const cfg = levelConfig(level);
    const rng = makeRng(seed != null ? seed : ((Date.now() >>> 0) ^ Math.imul(level, 2654435761)));
    const W = cfg.W, H = cfg.H;
    const filled = [];
    for (let y = 0; y < H; y++) { filled.push(new Array(W).fill(false)); }
    const placed = [];
    let attempts = 0, count = 0;
    const maxAttempts = 6000;
    while (count < cfg.pieces && attempts < maxAttempts) {
      attempts++;
      const key = rng.pick(cfg.pool);
      const rot = rng.int(0, 3);
      const cells = cellsAt(key, rot);
      const b = bbox(cells);
      const ax = rng.int(0, W - b.w);
      const ay = rng.int(0, H - b.h);
      const abs = cells.map(function (c) { return [c[0] + ax, c[1] + ay]; });
      if (abs.some(function (c) { return filled[c[1]][c[0]]; })) continue;
      if (count > 0) {
        const hasN = abs.some(function (c) {
          const x = c[0], y = c[1];
          return (x > 0 && filled[y][x - 1]) || (x < W - 1 && filled[y][x + 1]) ||
                 (y > 0 && filled[y - 1][x]) || (y < H - 1 && filled[y + 1][x]);
        });
        if (!hasN) continue;
      }
      abs.forEach(function (c) { filled[c[1]][c[0]] = true; });
      placed.push({ key: key, rot: rot, x: ax, y: ay, cells: abs });
      count++;
    }
    // 收紧到剪影包围盒
    let minx = W, miny = H, maxx = 0, maxy = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (filled[y][x]) {
      if (x < minx) minx = x; if (y < miny) miny = y;
      if (x > maxx) maxx = x; if (y > maxy) maxy = y;
    }
    const nW = maxx - minx + 1, nH = maxy - miny + 1;
    const silhouette = [];
    for (let y = miny; y <= maxy; y++) for (let x = minx; x <= maxx; x++) if (filled[y][x]) silhouette.push([x - minx, y - miny]);
    const silSet = new Set(silhouette.map(function (c) { return c[0] + ',' + c[1]; }));
    const solution = placed.map(function (p) {
      return {
        key: p.key, rot: p.rot, x: p.x - minx, y: p.y - miny,
        cells: p.cells.map(function (c) { return [c[0] - minx, c[1] - miny]; })
      };
    });
    // 托盘：打乱旋转 + 计算 par（最优动作数 = 落子数 + 各块所需最少旋转）
    let par = 0;
    const tray = solution.map(function (p, i) {
      const scr = rng.int(0, 3);
      const steps = minRotSteps(scr, p.rot, SHAPES[p.key].sym);
      par += 1 + steps;
      return { id: i, key: p.key, solRot: p.rot, solX: p.x, solY: p.y, scrRot: scr };
    });
    return {
      level: level, W: nW, H: nH, silhouette: silhouette, silSet: silSet,
      solution: solution, tray: tray, par: par, seed: (seed != null ? seed : null)
    };
  }

  // ---------- 游戏状态机 ----------
  function Game(puzzle) {
    this.puzzle = puzzle;
    this.W = puzzle.W; this.H = puzzle.H;
    this.silSet = puzzle.silSet;
    this.pieces = puzzle.tray.map(function (t) {
      return { id: t.id, key: t.key, rot: t.scrRot, placed: false, bx: 0, by: 0, solRot: t.solRot, solX: t.solX, solY: t.solY, settleT: 0 };
    });
    this.occupied = new Set();
    this.actions = 0;
    this.history = [];      // 仅记录落子，用于撤销
    this.hintsUsed = 0;
    this.hintLimit = 3;
    this.won = false;
    this.stars = 0;
  }
  Game.prototype.pieceCells = function (p) {
    const base = cellsAt(p.key, p.rot);
    if (!p.placed) return base;
    return base.map(function (c) { return [c[0] + p.bx, c[1] + p.by]; });
  };
  Game.prototype.canSettleAt = function (p, ax, ay, rot) {
    const cells = cellsAt(p.key, rot);
    for (let i = 0; i < cells.length; i++) {
      const x = cells[i][0] + ax, y = cells[i][1] + ay;
      if (!this.silSet.has(x + ',' + y)) return false;
      if (this.occupied.has(x + ',' + y)) return false;
    }
    return true;
  };
  Game.prototype.isWin = function () {
    if (this.occupied.size !== this.silSet.size) return false;
    const it = this.silSet.values();
    let n = it.next();
    while (!n.done) { if (!this.occupied.has(n.value)) return false; n = it.next(); }
    return true;
  };
  Game.prototype.place = function (id, ax, ay) {
    const self = this;
    const p = this.pieces.find(function (x) { return x.id === id; });
    if (!p || p.placed) return false;
    if (!this.canSettleAt(p, ax, ay, p.rot)) return false;
    const cells = cellsAt(p.key, p.rot);
    p.placed = true; p.bx = ax; p.by = ay; p.settleT = 1;
    cells.forEach(function (c) { self.occupied.add((c[0] + ax) + ',' + (c[1] + ay)); });
    this.actions++;
    this.history.push(id);
    if (this.isWin()) { this.won = true; this.stars = this.calcStars(); }
    return true;
  };
  Game.prototype.unplace = function (id) {
    const self = this;
    const p = this.pieces.find(function (x) { return x.id === id; });
    if (!p || !p.placed) return false;
    const cells = cellsAt(p.key, p.rot);
    cells.forEach(function (c) { self.occupied.delete((c[0] + p.bx) + ',' + (c[1] + p.by)); });
    p.placed = false; p.bx = 0; p.by = 0;
    const idx = this.history.lastIndexOf(id);
    if (idx >= 0) this.history.splice(idx, 1);
    return true;
  };
  Game.prototype.rotate = function (id) {
    const p = this.pieces.find(function (x) { return x.id === id; });
    if (!p) return false;
    p.rot = (p.rot + 1) % 4;
    this.actions++;
    if (p.placed && !this.canSettleAt(p, p.bx, p.by, p.rot)) this.unplace(id);
    return true;
  };
  Game.prototype.undo = function () {
    if (!this.history.length) return false;
    const id = this.history[this.history.length - 1];
    return this.unplace(id);
  };
  Game.prototype.calcStars = function () {
    const par = this.puzzle.par;
    if (this.actions <= par) return 3;
    if (this.actions <= Math.ceil(par * 1.7)) return 2;
    return 1;
  };
  Game.prototype.hint = function () {
    if (this.hintsUsed >= this.hintLimit) return null;
    const p = this.pieces.find(function (x) { return !x.placed; });
    if (!p) return null;
    this.hintsUsed++;
    p.rot = p.solRot; // 顺手转正，降低门槛（充电宝兜底）
    return { id: p.id, key: p.key, solRot: p.solRot, solX: p.solX, solY: p.solY };
  };
  Game.prototype.reset = function () {
    const self = this;
    this.pieces.forEach(function (p) { p.placed = false; p.bx = 0; p.by = 0; p.rot = p.scrRot = self.puzzle.tray[p.id].scrRot; p.settleT = 0; });
    this.occupied = new Set();
    this.actions = 0; this.history = []; this.hintsUsed = 0; this.won = false; this.stars = 0;
  };
  // 强 AI：直接把每块摆到解的位姿（用于验证）
  Game.prototype.solveStrong = function () {
    const self = this;
    for (let i = 0; i < this.pieces.length; i++) {
      const pc = this.pieces[i];
      pc.rot = pc.solRot;
      if (!this.canSettleAt(pc, pc.solX, pc.solY, pc.solRot)) return false;
      this.place(pc.id, pc.solX, pc.solY);
    }
    return this.won;
  };
  Game.prototype.silhouetteCount = function () { return this.silSet.size; };

  return {
    SHAPES: SHAPES, cellsAt: cellsAt, bbox: bbox, minRotSteps: minRotSteps,
    genPuzzle: genPuzzle, levelConfig: levelConfig, Game: Game, makeRng: makeRng
  };
});
