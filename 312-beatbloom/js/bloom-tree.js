/*
 * bloom-tree.js — 可复用「夜间开花树」Canvas 绘制模块
 * 来源：daily-games/051-ownwind/index.html（开 · 各自的风）
 * 风格：治愈系夜间开花树；暖度 warmth(0..1) 越高，花色越暖、光晕越亮。
 * 用法：
 *   const tree = new BloomTree({ budDefs: [...] });
 *   tree.resize(W, H);
 *   tree.update(dt);                         // 每帧推进绽放/脉动衰减
 *   tree.draw(ctx, timeSec, warmth);        // 绘制；warmth 可选，默认 0
 *   tree.bloomAt(x, y, 44);                 // 点中最近未开花苞则开花
 *   tree.bloomIndex(i);                     // 直接开第 i 朵
 *   tree.pulse(b) / tree.sway(b);           // 外部（如风）触发的反馈
 * 零依赖，UMD（浏览器 <script> 或 Node require 均可）。
 */
(function (global) {
  'use strict';
  var TAU = Math.PI * 2;
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rgba(r, g, b, a) {
    a = +(+a).toFixed(3); if (!isFinite(a)) a = 0; a = clamp(a, 0, 1);
    return 'rgba(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ',' + a + ')';
  }

  var DEFAULT_BUDDEFS = [
    { p: 'fL', ox: -0.82, hy: 0.80 }, { p: 'fL', ox: -0.52, hy: 0.93 }, { p: 'fL', ox: -0.66, hy: 0.63 }, { p: 'fL', ox: -0.30, hy: 0.72 },
    { p: 'fR', ox: 0.82, hy: 0.77 }, { p: 'fR', ox: 0.50, hy: 0.93 }, { p: 'fR', ox: 0.66, hy: 0.61 }, { p: 'fR', ox: 0.30, hy: 0.74 },
    { p: 'f1', ox: -0.12, hy: 0.98 }, { p: 'f1', ox: 0.16, hy: 0.90 }, { p: 'f1', ox: 0.02, hy: 0.70 }
  ];

  function BloomTree(cfg) {
    cfg = cfg || {};
    this.budDefs = cfg.budDefs || DEFAULT_BUDDEFS;
    this.petalColor = cfg.petalColor || [255, 214, 222];
    this.centerColor = cfg.centerColor || [255, 232, 180];
    this.buds = [];
    this.bloomed = 0;
    this.W = 0; this.H = 0;
    this.cx = 0; this.groundY = 0; this.th = 0; this.tw = 0;
    this.forks = {};
    this._initBuds();
  }
  BloomTree.prototype._initBuds = function () {
    this.buds = [];
    for (var i = 0; i < this.budDefs.length; i++) {
      var d = this.budDefs[i];
      this.buds.push({ parent: d.p, ox: d.ox, hy: d.hy, x: 0, y: 0, open: false, bloom: 0, pulse: 0, sway: 0, ph: Math.random() * TAU });
    }
  };
  BloomTree.prototype.resize = function (W, H) {
    this.W = W; this.H = H;
    this.cx = W * 0.5; this.groundY = H * 0.95; this.th = H * 0.62; this.tw = Math.min(W * 0.40, 340);
    this.forks = {
      base: { x: this.cx, y: this.groundY },
      f1: { x: this.cx - this.tw * 0.04, y: this.groundY - this.th * 0.30 },
      fL: { x: this.cx - this.tw * 0.34, y: this.groundY - this.th * 0.54 },
      fR: { x: this.cx + this.tw * 0.36, y: this.groundY - this.th * 0.50 }
    };
    for (var j = 0; j < this.buds.length; j++) {
      var b = this.buds[j];
      b.x = this.cx + b.ox * this.tw; b.y = this.groundY - b.hy * this.th;
      var f = this.forks[b.parent]; b.px = f.x; b.py = f.y;
    }
  };
  BloomTree.prototype.bloomIndex = function (i) {
    var b = this.buds[i]; if (!b || b.open) return null;
    b.open = true; b.bloom = 0.001; this.bloomed++; return b;
  };
  BloomTree.prototype.bloomAt = function (x, y, pad) {
    pad = pad || 44; var best = null, bd = pad;
    for (var i = 0; i < this.buds.length; i++) {
      var b = this.buds[i]; if (b.open) continue;
      var d = Math.hypot(b.x - x, b.y - y); if (d < bd) { bd = d; best = b; }
    }
    if (best) { best.open = true; best.bloom = 0.001; this.bloomed++; }
    return best;
  };
  BloomTree.prototype.update = function (dt) {
    for (var i = 0; i < this.buds.length; i++) {
      var b = this.buds[i];
      if (b.open && b.bloom < 1) b.bloom = Math.min(1, b.bloom + dt * 0.55);
      b.pulse = Math.max(0, b.pulse - dt * 1.6);
      b.sway = Math.max(0, b.sway - dt * 1.2);
    }
  };
  BloomTree.prototype.pulse = function (b) { if (b) b.pulse = 1; };
  BloomTree.prototype.sway = function (b) { if (b) b.sway = 1; };
  BloomTree.prototype._branch = function (ctx, a, b) {
    var mx = (a.x + b.x) / 2 + (b.x - this.cx) * 0.14, my = (a.y + b.y) / 2 - this.th * 0.05;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(mx, my, b.x, b.y); ctx.stroke();
  };
  BloomTree.prototype._blossom = function (ctx, b, t, warmth) {
    var s = b.bloom; if (s <= 0) return;
    var r = (6 + 8 * s) * (1 + b.pulse * 0.18);
    var tilt = b.sway * 0.25 * Math.sin(t * 10 + b.ph);
    var w = warmth || 0;
    var ga = (0.14 + 0.3 * s) * (0.5 + w * 0.5) + b.pulse * 0.25;
    var gl = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, r * 3.2);
    gl.addColorStop(0, rgba(255, 214, 224, ga));
    gl.addColorStop(1, rgba(255, 214, 224, 0));
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(b.x, b.y, r * 3.2, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(tilt);
    for (var i = 0; i < 5; i++) {
      var ang = i / 5 * TAU - Math.PI / 2;
      var px = Math.cos(ang) * r * 0.62, py = Math.sin(ang) * r * 0.62;
      var pr = r * 0.56 * s;
      var pg = ctx.createRadialGradient(px, py, 0, px, py, pr);
      pg.addColorStop(0, rgba(lerp(250, 255, w), lerp(228, 208, w), lerp(238, 214, w), 0.9));
      pg.addColorStop(1, rgba(lerp(238, 255, w), lerp(196, 176, w), lerp(214, 190, w), 0.5));
      ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(px, py, pr, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = rgba(this.centerColor[0], this.centerColor[1], this.centerColor[2], 0.85 * s);
    ctx.beginPath(); ctx.arc(0, 0, r * 0.26 * s, 0, TAU); ctx.fill();
    ctx.restore();
  };
  BloomTree.prototype.draw = function (ctx, t, warmth) {
    var w = warmth || 0, tw = this.tw;
    ctx.strokeStyle = rgba(lerp(40, 64, w), lerp(32, 44, w), lerp(38, 44, w), 0.92); ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(6, tw * 0.05); this._branch(ctx, this.forks.base, this.forks.f1);
    ctx.lineWidth = Math.max(4, tw * 0.035); this._branch(ctx, this.forks.f1, this.forks.fL); this._branch(ctx, this.forks.f1, this.forks.fR);
    ctx.lineWidth = Math.max(2, tw * 0.02);
    for (var i = 0; i < this.buds.length; i++) { var B = this.buds[i]; this._branch(ctx, this.forks[B.parent], B); }
    // 未开放花苞：微微呼吸，温柔邀约
    for (var j = 0; j < this.buds.length; j++) {
      var Bu = this.buds[j]; if (Bu.open) continue;
      var pulse = 0.5 + 0.5 * Math.sin(t * 1.6 + Bu.ph);
      ctx.fillStyle = rgba(196, 150, 168, 0.5 + 0.3 * pulse);
      ctx.beginPath(); ctx.arc(Bu.x, Bu.y, 2.4 + pulse * 0.8, 0, TAU); ctx.fill();
    }
    // 绽放的花
    for (var k = 0; k < this.buds.length; k++) this._blossom(ctx, this.buds[k], t, w);
  };

  global.BloomTree = BloomTree;
  if (typeof module !== 'undefined' && module.exports) module.exports = BloomTree;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
