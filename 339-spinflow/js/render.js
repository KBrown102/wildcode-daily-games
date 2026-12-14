/*
 * render.js — Canvas2D 渲染（世界层）。DOM 只做 HUD。
 * 视觉：蓝绿空间留白 · 朱柿唯一暖点。玻璃格 + 流动光脉 + 黑洞星汇点。
 */
(function (global) {
  'use strict';
  var SM = global.SM;

  // 4x4 有序抖动矩阵（抗低饱和渐变色带，strength≈2）
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function ditherStamp(ctx, x, y, w, h, strength) {
    var s = strength || 2;
    for (var j = 0; j < h; j += 4) {
      for (var i = 0; i < w; i += 4) {
        var t = (BAYER[((j % 4) * 4 + (i % 4))] / 16 - 0.5) * s;
        ctx.fillStyle = 'rgba(255,255,255,' + (t > 0 ? t * 0.04 : 0) + ')';
        ctx.fillRect(x + i, y + j, 4, 4);
        if (t < 0) { ctx.fillStyle = 'rgba(0,0,0,' + (-t * 0.04) + ')'; ctx.fillRect(x + i, y + j, 4, 4); }
      }
    }
  }

  function Renderer(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.W = 0; this.H = 0; this.dpr = 1;
    this.bg = document.createElement('canvas');
    this.level = null;
    this.geo = null;
    this.va = []; this.vaTarget = [];
    this.winPulse = 0;
  }

  Renderer.prototype.resize = function (W, H, dpr) {
    this.W = W; this.H = H; this.dpr = dpr;
    this.canvas.width = Math.round(W * dpr);
    this.canvas.height = Math.round(H * dpr);
    this.canvas.style.width = W + 'px';
    this.canvas.style.height = H + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this._buildBg();
    if (this.level) this.layout();
  };

  Renderer.prototype._buildBg = function () {
    var w = this.canvas.width, h = this.canvas.height;
    this.bg.width = w; this.bg.height = h;
    var b = this.bg.getContext('2d');
    var g = b.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0e2f34');
    g.addColorStop(0.5, '#0a2228');
    g.addColorStop(1, '#08191e');
    b.fillStyle = g; b.fillRect(0, 0, w, h);
    // 顶部一抹冷光（蓝绿空间效应）
    var rg = b.createRadialGradient(w * 0.5, h * 0.18, 0, w * 0.5, h * 0.18, Math.max(w, h) * 0.7);
    rg.addColorStop(0, 'rgba(80,180,170,0.16)');
    rg.addColorStop(1, 'rgba(80,180,170,0)');
    b.fillStyle = rg; b.fillRect(0, 0, w, h);
    // 暗角
    var vg = b.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.3, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.45)');
    b.fillStyle = vg; b.fillRect(0, 0, w, h);
    ditherStamp(b, 0, 0, w, h, 2);
  };

  Renderer.prototype.setGame = function (game) {
    this.level = game.level;
    this.layout();
    // 初始化视觉角度
    this.va = []; this.vaTarget = [];
    for (var r = 0; r < this.level.R; r++) {
      this.va.push([]); this.vaTarget.push([]);
      for (var c = 0; c < this.level.C; c++) {
        var a = this.level.tiles[r][c].rot * 90;
        this.va[r].push(a); this.vaTarget[r].push(a);
      }
    }
    this.winPulse = 0;
  };

  Renderer.prototype.layout = function () {
    var lv = this.level, W = this.W, H = this.H;
    var padTop = H * 0.10, padBottom = H * 0.10, padX = W * 0.06;
    var availW = W - padX * 2, availH = H - padTop - padBottom;
    var size = Math.floor(Math.min(availW / lv.C, availH / lv.R));
    size = Math.min(size, 120);
    var bw = size * lv.C, bh = size * lv.R;
    var ox = (W - bw) / 2, oy = padTop + (availH - bh) / 2;
    var geo = { size: size, ox: ox, oy: oy };
    geo.x = function (c) { return ox + c * size; };
    geo.y = function (r) { return oy + r * size; };
    this.geo = geo;
  };

  Renderer.prototype.onRotate = function (r, c) { if (this.vaTarget[r]) this.vaTarget[r][c] += 90; };

  Renderer.prototype.update = function (dt, game) {
    for (var r = 0; r < this.level.R; r++) {
      for (var c = 0; c < this.level.C; c++) {
        if (this.level.tiles[r][c].isSource || this.level.tiles[r][c].isSink) continue;
        this.va[r][c] = SM.approachAngle(this.va[r][c] * Math.PI / 180, this.vaTarget[r][c] * Math.PI / 180, 16, dt) * 180 / Math.PI;
      }
    }
    var target = game && game.won ? 1 : 0;
    this.winPulse = SM.approach(this.winPulse, target, 4, dt);
  };

  // 画一格
  Renderer.prototype._drawTile = function (game, r, c, time, powered) {
    var ctx = this.ctx, geo = this.geo, lv = this.level, t = lv.tiles[r][c];
    var x = geo.x(c), y = geo.y(r), s = geo.size;
    var cx = x + s / 2, cy = y + s / 2;
    var ins = s * 0.10;
    var rad = s * 0.16;
    // 玻璃底板
    var grd = ctx.createLinearGradient(x, y, x, y + s);
    grd.addColorStop(0, 'rgba(150,225,215,0.10)');
    grd.addColorStop(1, 'rgba(120,190,190,0.04)');
    this._roundRect(x + ins, y + ins, s - ins * 2, s - ins * 2, rad);
    ctx.fillStyle = grd; ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(170,230,225,0.16)'; ctx.stroke();

    var isSrc = t.isSource, isSnk = t.isSink;
    var glow = powered ? 1 : 0;
    var ang = (isSrc || isSnk) ? 0 : this.va[r][c] * Math.PI / 180;

    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(ang);
    // 以 sol 朝向画接口（旋转由视觉角度承担 → 平滑自旋）
    var half = s / 2 - ins;
    for (var d = 0; d < 4; d++) {
      if (!t.sol[d]) continue;
      var dx = (d === 1 ? 1 : d === 3 ? -1 : 0) * half;
      var dy = (d === 2 ? 1 : d === 0 ? -1 : 0) * half;
      // 接口主干
      var baseCol = isSrc ? 'rgba(196,85,59,0.9)' : (powered ? 'rgba(174,243,236,0.95)' : 'rgba(70,120,120,0.55)');
      ctx.lineCap = 'round'; ctx.lineWidth = s * 0.13;
      ctx.strokeStyle = baseCol;
      if (powered && !isSrc) { ctx.shadowColor = 'rgba(150,240,230,0.9)'; ctx.shadowBlur = s * 0.25; }
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(dx, dy); ctx.stroke();
      ctx.shadowBlur = 0;
      // 流光脉冲（仅点亮且非源头）
      if (powered && !isSrc) {
        var ph = (time * 0.6 + (r * 7 + c * 3) * 0.13) % 1;
        var px = dx * ph, py = dy * ph;
        ctx.beginPath(); ctx.arc(px, py, s * 0.055, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(220,255,250,0.9)'; ctx.fill();
      }
    }
    ctx.restore();

    // 端点装饰
    if (isSrc) {
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.18, 0, Math.PI * 2);
      ctx.fillStyle = '#C4553B'; ctx.fill();
      ctx.shadowColor = 'rgba(196,85,59,0.8)'; ctx.shadowBlur = s * 0.4;
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.20, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(231,138,59,0.8)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.shadowBlur = 0;
    } else if (isSnk) {
      var bloom = this.winPulse;
      var rad2 = s * (0.16 + bloom * 0.06);
      ctx.beginPath(); ctx.arc(cx, cy, rad2, 0, Math.PI * 2);
      ctx.fillStyle = powered ? '#C4553B' : '#0c2026';
      ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = powered ? 'rgba(231,138,59,0.9)' : 'rgba(120,160,160,0.5)';
      ctx.stroke();
      if (powered) {
        ctx.shadowColor = 'rgba(196,85,59,0.9)'; ctx.shadowBlur = s * (0.3 + bloom * 0.4);
        ctx.beginPath(); ctx.arc(cx, cy, rad2, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(196,85,59,0.6)'; ctx.lineWidth = 2; ctx.stroke();
        ctx.shadowBlur = 0;
        // 射线
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(time * 0.4);
        for (var k = 0; k < 6; k++) {
          ctx.rotate(Math.PI / 3);
          ctx.beginPath(); ctx.moveTo(rad2 + 2, 0); ctx.lineTo(rad2 + 2 + s * 0.10 * bloom, 0);
          ctx.strokeStyle = 'rgba(231,138,59,0.45)'; ctx.lineWidth = 1.5; ctx.stroke();
        }
        ctx.restore();
      }
    }
  };

  Renderer.prototype._roundRect = function (x, y, w, h, r) {
    var ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  Renderer.prototype.draw = function (game, time) {
    var ctx = this.ctx;
    ctx.clearRect(0, 0, this.W, this.H);
    ctx.drawImage(this.bg, 0, 0, this.W, this.H);
    if (!this.level) return;
    var p = game.powered();
    for (var r = 0; r < this.level.R; r++) {
      for (var c = 0; c < this.level.C; c++) {
        this._drawTile(game, r, c, time, p.powered[r][c]);
      }
    }
    // 通关暖光罩
    if (this.winPulse > 0.01) {
      ctx.fillStyle = 'rgba(196,85,59,' + (0.05 * this.winPulse) + ')';
      ctx.fillRect(0, 0, this.W, this.H);
    }
  };

  global.SpinflowRenderer = Renderer;
})(typeof self !== 'undefined' ? self : this);
