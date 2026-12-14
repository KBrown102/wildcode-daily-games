'use strict';
const LS = (typeof localStorage !== 'undefined') ? localStorage : null;

class PoolGame {
  constructor() {
    this.VW = 900; this.VH = 500;
    this.R = 12; this.PR = 26; this.GP = 30;
    this.playLeft = 110; this.playRight = 790; this.playTop = 90; this.playBottom = 410;
    this.outerLeft = 68; this.outerRight = 832; this.outerTop = 48; this.outerBottom = 452;
    this.pockets = [[110,90],[790,90],[450,90],[110,410],[790,410],[450,410]];
    this.MAXSPEED = 1320;
    this.FR = 0.978;
    this.REST_CUSHION = 0.9;
    this.REST_BALL = 0.95;
    this.colors = ['#f4c20d','#1f6feb','#e5484d','#7b2fbf','#e8551b','#15925a','#8b1e2d','#3a3a3a'];
    this.bestScore = LS ? Number(LS.getItem('pool_best') || 0) : 0;
    this.bestLevel = LS ? Number(LS.getItem('pool_level') || 1) : 1;
    this.aimAngle = 0; this.aimPower = 0.5;
    this.events = [];
    this.reset();
  }
  _save(k, v) { if (LS) LS.setItem('pool_' + k, String(v)); }
  reset() {
    this.score = 0;
    this.setupLevel(1);
    this.status = 'start';
  }
  begin() { if (this.status === 'start') this.status = 'aim'; }
  restart() { this.score = 0; this.setupLevel(1); this.status = 'aim'; }
  setupLevel(level) {
    this.level = level;
    this.strokes = 0;
    this.combo = 0;
    this.scratch = false;
    this.shotPotted = 0;
    this.status = 'aim';
    this.events = [];
    this.cue = { x: this.playLeft + (this.playRight - this.playLeft) * 0.25, y: 250, vx: 0, vy: 0, potted: false, cue: true };
    this.objectBalls = [];
    const num = Math.min(3 + level - 1, 10);
    const dx = this.R * 2 * 0.92, dy = this.R * 2 * 1.06;
    const rows = Math.ceil((Math.sqrt(8 * num + 1) - 1) / 2);
    const apexX = this.playRight - (rows - 1) * dx - this.R - 24;
    let placed = 0, row = 0;
    while (placed < num) {
      const count = row + 1;
      const x = apexX + row * dx;
      const startY = 250 - (count - 1) / 2 * dy;
      for (let i = 0; i < count && placed < num; i++) {
        const y = startY + i * dy;
        this.objectBalls.push({ x, y, vx: 0, vy: 0, potted: false, idx: placed % 8 });
        placed++;
      }
      row++;
    }
  }
  nextLevel() { this.setupLevel(this.level + 1); }
  activeBalls() {
    const a = [];
    if (this.cue && !this.cue.potted) a.push(this.cue);
    for (const b of this.objectBalls) if (!b.potted) a.push(b);
    return a;
  }
  shoot(angle, power) {
    if (this.status !== 'aim') return false;
    if (power < 0.04) return false;
    this.aimAngle = angle; this.aimPower = power;
    const sp = power * this.MAXSPEED;
    this.cue.vx = Math.cos(angle) * sp;
    this.cue.vy = Math.sin(angle) * sp;
    this.strokes++;
    this.combo = 0; this.shotPotted = 0; this.scratch = false;
    this.status = 'rolling';
    return true;
  }
  step(dt) {
    if (this.status !== 'rolling') return;
    dt = Math.min(dt, 1 / 30);
    const sub = 8, h = dt / sub;
    for (let s = 0; s < sub; s++) {
      for (const b of this.activeBalls()) { b.x += b.vx * h; b.y += b.vy * h; }
      for (const b of this.activeBalls()) this._cushion(b);
      this._collide();
      this._pockets();
    }
    for (const b of this.activeBalls()) {
      b.vx *= this.FR; b.vy *= this.FR;
      if (Math.hypot(b.vx, b.vy) < 6) { b.vx = 0; b.vy = 0; }
    }
    if (this._allStopped()) this._finalize();
  }
  _allStopped() {
    const a = this.activeBalls();
    if (a.length === 0) return true;
    for (const b of a) if (b.vx !== 0 || b.vy !== 0) return false;
    return true;
  }
  _mouthY(y) { return Math.abs(y - 90) < this.GP || Math.abs(y - 410) < this.GP; }
  _mouthX(x) { return Math.abs(x - 110) < this.GP || Math.abs(x - 790) < this.GP || Math.abs(x - 450) < this.GP; }
  _cushion(b) {
    const mv = this._mouthY(b.y), mh = this._mouthX(b.x);
    if (b.x < this.playLeft + this.R && !mv) { b.x = this.playLeft + this.R; b.vx = -b.vx * this.REST_CUSHION; this.events.push({ type: 'cushion', speed: Math.abs(b.vx) }); }
    else if (b.x > this.playRight - this.R && !mv) { b.x = this.playRight - this.R; b.vx = -b.vx * this.REST_CUSHION; this.events.push({ type: 'cushion', speed: Math.abs(b.vx) }); }
    if (b.y < this.playTop + this.R && !mh) { b.y = this.playTop + this.R; b.vy = -b.vy * this.REST_CUSHION; this.events.push({ type: 'cushion', speed: Math.abs(b.vy) }); }
    else if (b.y > this.playBottom - this.R && !mh) { b.y = this.playBottom - this.R; b.vy = -b.vy * this.REST_CUSHION; this.events.push({ type: 'cushion', speed: Math.abs(b.vy) }); }
    if (b.x < this.outerLeft + this.R) { b.x = this.outerLeft + this.R; b.vx = -b.vx * this.REST_CUSHION; }
    if (b.x > this.outerRight - this.R) { b.x = this.outerRight - this.R; b.vx = -b.vx * this.REST_CUSHION; }
    if (b.y < this.outerTop + this.R) { b.y = this.outerTop + this.R; b.vy = -b.vy * this.REST_CUSHION; }
    if (b.y > this.outerBottom - this.R) { b.y = this.outerBottom - this.R; b.vy = -b.vy * this.REST_CUSHION; }
  }
  _collide() {
    const a = this.activeBalls();
    for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) {
      const A = a[i], B = a[j];
      let dx = B.x - A.x, dy = B.y - A.y; const d = Math.hypot(dx, dy);
      if (d > 0 && d < 2 * this.R) {
        const nx = dx / d, ny = dy / d, overlap = 2 * this.R - d;
        A.x -= nx * overlap / 2; A.y -= ny * overlap / 2;
        B.x += nx * overlap / 2; B.y += ny * overlap / 2;
        const dvx = B.vx - A.vx, dvy = B.vy - A.vy, vn = dvx * nx + dvy * ny;
        if (vn < 0) {
          const jn = -(1 + this.REST_BALL) * vn / 2;
          A.vx -= jn * nx; A.vy -= jn * ny;
          B.vx += jn * nx; B.vy += jn * ny;
          this.events.push({ type: 'hit', speed: Math.abs(vn) });
        }
      }
    }
  }
  _pockets() {
    const check = (b, isCue) => {
      for (const p of this.pockets) {
        if (Math.hypot(b.x - p[0], b.y - p[1]) < this.PR) {
          if (isCue) {
            this.scratch = true; b.potted = true; b.vx = 0; b.vy = 0;
            this.events.push({ type: 'scratch' });
          } else {
            this.combo++; const pts = 100 * this.combo; this.score += pts;
            b.potted = true; this.shotPotted++;
            this.events.push({ type: 'pot', combo: this.combo, pts, color: b.idx, x: b.x, y: b.y });
            if (this.score > this.bestScore) { this.bestScore = this.score; this._save('best', this.bestScore); }
          }
          return true;
        }
      }
      return false;
    };
    if (this.cue && !this.cue.potted) check(this.cue, true);
    for (const b of this.objectBalls) if (!b.potted) check(b, false);
  }
  _respawnCue() {
    const cand = [[280,250],[280,160],[280,340],[360,250],[200,250],[440,250]];
    for (const c of cand) {
      let ok = true;
      for (const b of this.objectBalls) if (!b.potted && Math.hypot(b.x - c[0], b.y - c[1]) < 3 * this.R) { ok = false; break; }
      if (ok) { this.cue.x = c[0]; this.cue.y = c[1]; this.cue.potted = false; this.cue.vx = 0; this.cue.vy = 0; return; }
    }
    this.cue.x = 280; this.cue.y = 250; this.cue.potted = false; this.cue.vx = 0; this.cue.vy = 0;
  }
  _finalize() {
    this.combo = 0;
    if (this.objectBalls.every(b => b.potted)) {
      if (this.scratch) { this.score = Math.max(0, this.score - 50); }
      this.status = 'levelclear';
      this.events.push({ type: 'levelclear', level: this.level });
      if (this.level >= this.bestLevel) { this.bestLevel = this.level; this._save('level', this.bestLevel); }
      return;
    }
    if (this.scratch) {
      this.score = Math.max(0, this.score - 50);
      this.strokes += 1;
      this._respawnCue();
      this.events.push({ type: 'scratchdone' });
    }
    this.status = 'aim';
  }
}
if (typeof module !== 'undefined' && module.exports) module.exports = PoolGame;
