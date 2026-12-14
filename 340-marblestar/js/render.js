/*
 * 340-marblestar · 渲染层（Canvas 2D）
 * 逻辑空间 720×960 → 屏幕自适应（letterbox）。蓝绿夜空留白 × 朱柿唯一暖点。
 * 负责：背景星河 / 发射台 / 星尘 / 光珠拖尾 / 轨迹预览 / 收集粒子 / 连击浮字 / 三星星座彩蛋。
 */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) module.exports = factory();
  else (typeof self !== "undefined" ? self : this).Render = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var LW = 720, LH = 960;

  function Render(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.scale = 1; this.offX = 0; this.offY = 0; this.dpr = 1;
    this.particles = [];
    this.floats = [];
    this.stars = [];
    var r = 99173;
    for (var i = 0; i < 80; i++) {
      r = (r * 1103515245 + 12345) & 0x7fffffff;
      this.stars.push({
        x: (r / 0x7fffffff) * LW,
        y: (r / 0x7fffffff) * LH,
        r: 0.6 + (r % 100) / 100 * 1.6,
        a: 0.15 + (r % 100) / 100 * 0.4,
        ph: (r % 1000) / 1000 * 6.28
      });
    }
  }

  Render.prototype.resize = function () {
    var c = this.canvas;
    var rect = c.getBoundingClientRect();
    var cw = Math.max(1, rect.width), ch = Math.max(1, rect.height);
    this.dpr = Math.min(2.6, window.devicePixelRatio || 1);
    c.width = Math.round(cw * this.dpr);
    c.height = Math.round(ch * this.dpr);
    this.scale = Math.min(cw / LW, ch / LH);
    this.offX = (cw - LW * this.scale) / 2;
    this.offY = (ch - LH * this.scale) / 2;
  };

  Render.prototype.toLogical = function (clientX, clientY) {
    var rect = this.canvas.getBoundingClientRect();
    var px = clientX - rect.left, py = clientY - rect.top;
    return { x: (px - this.offX) / this.scale, y: (py - this.offY) / this.scale };
  };

  Render.prototype.spawnCollect = function (x, y, combo) {
    var n = 9 + Math.min(8, combo * 2);
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      var sp = 60 + Math.random() * 150;
      this.particles.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0, max: 0.5 + Math.random() * 0.4,
        size: 1.5 + Math.random() * 2.5,
        col: combo >= 3 ? "255,180,140" : "200,240,240"
      });
    }
    this.floats.push({ x: x, y: y - 10, text: combo >= 2 ? ("连击 ×" + combo) : "收集", life: 0, max: 0.9, vy: -42 });
  };

  Render.prototype._step = function (dt) {
    for (var i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i];
      p.life += dt;
      if (p.life >= p.max) { this.particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.94; p.vy *= 0.94;
    }
    for (var j = this.floats.length - 1; j >= 0; j--) {
      var f = this.floats[j];
      f.life += dt; f.y += f.vy * dt;
      if (f.life >= f.max) this.floats.splice(j, 1);
    }
  };

  Render.prototype.draw = function (game, aim, time, dt) {
    this._step(dt || 0.016);
    var ctx = this.ctx, s = this.scale * this.dpr, ox = this.offX * this.dpr, oy = this.offY * this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    // 背景
    var bg = ctx.createLinearGradient(0, 0, 0, this.canvas.height);
    bg.addColorStop(0, "#0c2329");
    bg.addColorStop(1, "#071519");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    ctx.setTransform(s, 0, 0, s, ox, oy);
    // 裁剪到竞技场
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, LW, LH);
    ctx.clip();

    // 星河（背景微光）
    for (var i = 0; i < this.stars.length; i++) {
      var st = this.stars[i];
      var tw = st.a * (0.6 + 0.4 * Math.sin(time * 1.2 + st.ph));
      ctx.globalAlpha = tw;
      ctx.fillStyle = "#bfe9ea";
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, 6.2832);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 竞技场边框
    ctx.strokeStyle = "rgba(150,210,210,0.10)";
    ctx.lineWidth = 2;
    ctx.strokeRect(6, 6, LW - 12, LH - 12);

    // 三星星座彩蛋（过关且 3 星时，把收集顺序连成线）
    if (game.status === "won" && game.stars >= 3 && game.collectOrder.length >= 2) {
      ctx.strokeStyle = "rgba(255,176,140,0.30)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(game.collectOrder[0].x, game.collectOrder[0].y);
      for (var c = 1; c < game.collectOrder.length; c++) ctx.lineTo(game.collectOrder[c].x, game.collectOrder[c].y);
      ctx.stroke();
    }

    // 星尘
    for (var m = 0; m < game.motes.length; m++) {
      var mo = game.motes[m];
      if (mo.got) continue;
      var pulse = 0.7 + 0.3 * Math.sin(time * 2.4 + mo.id);
      ctx.save();
      ctx.shadowColor = "rgba(150,230,230,0.8)";
      ctx.shadowBlur = 16 * pulse;
      ctx.fillStyle = "#cdeef0";
      ctx.beginPath(); ctx.arc(mo.x, mo.y, 7, 0, 6.2832); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#eafffb";
      ctx.beginPath(); ctx.arc(mo.x, mo.y, 3, 0, 6.2832); ctx.fill();
      ctx.restore();
    }

    // 发射台（朱柿暖点）
    var L = game.constructor.LAUNCHER;
    ctx.save();
    ctx.shadowColor = "rgba(196,85,59,0.9)";
    ctx.shadowBlur = 14;
    ctx.fillStyle = "#C4553B";
    ctx.beginPath(); ctx.arc(L.x, L.y, 13, 0, 6.2832); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = "rgba(255,176,140,0.5)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(L.x, L.y, 20, 0, 6.2832); ctx.stroke();

    // 轨迹预览
    if (aim && aim.active && aim.preview) {
      var pts = aim.preview.points;
      ctx.fillStyle = "rgba(255,180,150,0.55)";
      for (var p = 0; p < pts.length; p += 3) {
        ctx.beginPath(); ctx.arc(pts[p].x, pts[p].y, 2.2, 0, 6.2832); ctx.fill();
      }
      // 预测落点的小环
      if (pts.length) {
        var last = pts[pts.length - 1];
        ctx.strokeStyle = "rgba(255,200,170,0.6)";
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(last.x, last.y, 10, 0, 6.2832); ctx.stroke();
      }
    }

    // 光珠拖尾（朱柿）
    if (game.orb.active) {
      for (var t = 0; t < game.trail.length; t++) {
        var tp = game.trail[t];
        var al = (t / game.trail.length) * 0.5;
        ctx.globalAlpha = al;
        ctx.fillStyle = "#ff8a63";
        ctx.beginPath(); ctx.arc(tp.x, tp.y, 3 + (t / game.trail.length) * 6, 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // 光珠
    if (game.orb.active || game.status === "aim") {
      ctx.save();
      ctx.shadowColor = "rgba(255,122,85,0.95)";
      ctx.shadowBlur = 20;
      ctx.fillStyle = "#ff7a55";
      ctx.beginPath(); ctx.arc(game.orb.x, game.orb.y, 13, 0, 6.2832); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#ffd9c4";
      ctx.beginPath(); ctx.arc(game.orb.x - 3, game.orb.y - 3, 4, 0, 6.2832); ctx.fill();
      ctx.restore();
    }

    // 收集粒子
    for (var pi = 0; pi < this.particles.length; pi++) {
      var pp = this.particles[pi];
      var a2 = 1 - pp.life / pp.max;
      ctx.globalAlpha = a2;
      ctx.fillStyle = "rgba(" + pp.col + ",1)";
      ctx.beginPath(); ctx.arc(pp.x, pp.y, pp.size, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 连击浮字
    for (var fi = 0; fi < this.floats.length; fi++) {
      var fl = this.floats[fi];
      var af = 1 - fl.life / fl.max;
      ctx.globalAlpha = af;
      ctx.fillStyle = "#ffe3d2";
      ctx.font = "600 20px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(fl.text, fl.x, fl.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();
  };

  return Render;
});
