// 349-strata · 渲染（Canvas 画世界：地质岩层 / 化石揭示 / 朱柿暖点 / 留白 / 笔刷光反馈）
(function (global) {
  'use strict';
  var PAPER = '#ECE5D6';         // 留白纸底
  var PIT = '#D8CCB2';           // 坑底
  var BANDS = ['#B89A6E', '#A8865C', '#C9B488', '#9E8056', '#D2C19A', '#957A55']; // 中国传统色·土
  var BARE = '#E7DCC5';          // 露出的裸岩
  var ZHU = '#C4553B';           // 朱柿·唯一暖点
  var ZHU_D = '#8E3F2C';         // 裂伤朱柿
  var CS = 34, PAD = 20;

  function hash2(c, r) { var h = (c * 374761393 + r * 668265263) ^ 0x9E3779B9; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) >>> 0) / 4294967296; }

  function Render(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.dpr = Math.min(2.6, (global.devicePixelRatio || 1));
    this.particles = []; this.cursor = null; this.t = 0;
  }
  Render.prototype.setGame = function (game) {
    this.game = game; this.LW = game.cols * CS + PAD * 2; this.LH = game.rows * CS + PAD * 2;
    this.canvas.width = Math.round(this.LW * this.dpr); this.canvas.height = Math.round(this.LH * this.dpr);
    this.canvas.style.width = this.LW + 'px'; this.canvas.style.height = this.LH + 'px';
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  };
  Render.prototype.clientToCell = function (clientX, clientY) {
    var rect = this.canvas.getBoundingClientRect(); if (!rect.width) return null;
    var lx = (clientX - rect.left) / rect.width * this.LW;
    var ly = (clientY - rect.top) / rect.height * this.LH;
    var c = Math.floor((lx - PAD) / CS), r = Math.floor((ly - PAD) / CS);
    if (!this.game.inB(c, r)) return null;
    return { c: c, r: r, lx: lx, ly: ly };
  };
  Render.prototype.addBrushFx = function (lx, ly) { this.particles.push({ x: lx, y: ly, t: 0, life: 0.5 }); };
  Render.prototype.setCursor = function (lx, ly) { this.cursor = lx == null ? null : { x: lx, y: ly }; };

  function neighborReveal(game) {
    var N = game.N, g = game, exposed = new Uint8Array(N), fully = new Uint8Array(N), warm = new Float32Array(N);
    for (var i = 0; i < N; i++) {
      if (g.base[i] === g.FOSSIL) {
        var nb = g.neighbors4(i), clearedN = 0, sedN = 0, rev = 0;
        for (var k = 0; k < nb.length; k++) {
          var j = nb[k];
          if (g.base[j] === g.SED) { sedN++; if (g.state[j] === g.CLEARED) { clearedN++; rev = 1; } }
        }
        if (rev) exposed[i] = 1;
        if (sedN > 0 && clearedN === sedN) fully[i] = 1;
      }
    }
    for (var s = 0; s < N; s++) {
      if (g.base[s] === g.SED && g.state[s] === g.COVERED) {
        var n2 = g.neighbors4(s), cnt = 0;
        for (var m = 0; m < n2.length; m++) if (exposed[n2[m]]) cnt++;
        if (cnt > 0) warm[s] = Math.min(1, cnt / 2);
      }
    }
    return { exposed: exposed, fully: fully, warm: warm };
  }

  Render.prototype.draw = function (t) {
    this.t = t; var g = this.game, ctx = this.ctx; if (!g) return;
    var inf = neighborReveal(g);
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, this.LW, this.LH);
    // 坑
    roundRect(ctx, PAD - 6, PAD - 6, g.cols * CS + 12, g.rows * CS + 12, 14);
    ctx.fillStyle = PIT; ctx.fill();
    var bandH = Math.max(1, Math.floor(g.rows / BANDS.length));
    for (var r = 0; r < g.rows; r++) {
      for (var c = 0; c < g.cols; c++) {
        var i = g.idx(c, r), x = PAD + c * CS, y = PAD + r * CS;
        var band = BANDS[Math.floor(r / bandH) % BANDS.length];
        var covered = (g.base[i] === g.SED && g.state[i] === g.COVERED) || (g.base[i] === g.FOSSIL && g.state[i] === g.COVERED && !inf.exposed[i]);
        if (covered) {
          ctx.fillStyle = band; fillCell(ctx, x, y, CS);
          // 砂砾微噪
          var n = hash2(c, r); ctx.fillStyle = 'rgba(0,0,0,' + (0.05 + n * 0.06) + ')';
          ctx.fillRect(x + 3 + n * (CS - 8), y + 3 + hash2(r, c) * (CS - 8), 3, 3);
          if (inf.warm[i] > 0) { ctx.fillStyle = 'rgba(196,85,59,' + (0.10 + inf.warm[i] * 0.32) + ')'; fillCell(ctx, x, y, CS); }
        } else if (g.base[i] === g.SED && g.state[i] === g.CLEARED) {
          ctx.fillStyle = BARE; fillCell(ctx, x, y, CS);
          ctx.fillStyle = 'rgba(120,100,70,' + (0.05 + hash2(c, r) * 0.05) + ')';
          ctx.fillRect(x + 4, y + 4, 2, 2);
        }
      }
    }
    // 化石（揭示层）
    for (var r2 = 0; r2 < g.rows; r2++) for (var c2 = 0; c2 < g.cols; c2++) {
      var i2 = g.idx(c2, r2), x2 = PAD + c2 * CS, y2 = PAD + r2 * CS;
      if (g.base[i2] === g.FOSSIL && (inf.exposed[i2] || g.state[i2] === g.CRACKED)) {
        var broken = g.state[i2] === g.CRACKED;
        var glow = inf.fully[i2] ? (0.55 + 0.25 * Math.sin(t * 2 + i2)) : 0.35;
        ctx.save();
        var cx = x2 + CS / 2, cy = y2 + CS / 2;
        var grd = ctx.createRadialGradient(cx, cy, 1, cx, cy, CS * 0.9);
        grd.addColorStop(0, broken ? 'rgba(142,63,44,0.95)' : 'rgba(196,85,59,' + glow + ')');
        grd.addColorStop(1, 'rgba(196,85,59,0)');
        ctx.fillStyle = grd; ctx.fillRect(x2 - CS * 0.4, y2 - CS * 0.4, CS * 1.8, CS * 1.8);
        ctx.fillStyle = broken ? ZHU_D : ZHU; fillCell(ctx, x2, y2, CS);
        if (broken) { ctx.strokeStyle = 'rgba(40,20,15,0.7)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x2 + 6, y2 + CS - 6); ctx.lineTo(x2 + CS / 2, y2 + CS / 2); ctx.lineTo(x2 + CS - 7, y2 + 8); ctx.stroke(); }
        ctx.restore();
      }
    }
    // 笔刷光反馈
    for (var p = this.particles.length - 1; p >= 0; p--) {
      var pa = this.particles[p]; pa.t += 0.016; var k = pa.t / pa.life;
      if (k >= 1) { this.particles.splice(p, 1); continue; }
      ctx.strokeStyle = 'rgba(196,85,59,' + (0.5 * (1 - k)) + ')'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(pa.x, pa.y, 6 + k * g.brush * CS, 0, Math.PI * 2); ctx.stroke();
    }
    // 笔刷光标
    if (this.cursor) {
      ctx.save(); ctx.strokeStyle = 'rgba(196,85,59,0.55)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(this.cursor.x, this.cursor.y, g.brush * CS, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    // 坑边描线
    roundRect(ctx, PAD - 6, PAD - 6, g.cols * CS + 12, g.rows * CS + 12, 14);
    ctx.strokeStyle = 'rgba(120,95,60,0.4)'; ctx.lineWidth = 2; ctx.stroke();
  };

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function fillCell(ctx, x, y, s) { ctx.fillRect(x + 0.5, y + 0.5, s - 1, s - 1); }

  global.STRATARender = Render;
})(typeof window !== 'undefined' ? window : globalThis);
