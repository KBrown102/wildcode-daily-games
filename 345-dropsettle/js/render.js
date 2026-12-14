/*
 * render.js — Canvas 2D 渲染（世界层）。设计坐标 760×1120，由 main 负责 dpr 缩放。
 */
(function (root) {
  "use strict";
  const DS = root.DropSettle;
  const W = DS.W, H = DS.H;

  function Renderer(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.t = 0;
  }
  Renderer.prototype.poly = function (ctx, verts) {
    ctx.beginPath();
    ctx.moveTo(verts[0].x, verts[0].y);
    for (let i = 1; i < verts.length; i++) ctx.lineTo(verts[i].x, verts[i].y);
    ctx.closePath();
  };
  Renderer.prototype.drawBackground = function (ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#121826");
    g.addColorStop(0.55, "#0e131d");
    g.addColorStop(1, "#0a0d14");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // 顶部柔光
    const r = ctx.createRadialGradient(W / 2, -120, 60, W / 2, -120, 620);
    r.addColorStop(0, "rgba(120,150,180,.10)");
    r.addColorStop(1, "rgba(120,150,180,0)");
    ctx.fillStyle = r;
    ctx.fillRect(0, 0, W, H);
  };
  Renderer.prototype.drawVessel = function (ctx, v, won) {
    // 器身填充
    this.poly(ctx, v.verts);
    const gg = ctx.createLinearGradient(0, v.rim.y, 0, v.bottomY);
    gg.addColorStop(0, "rgba(150,180,205,.10)");
    gg.addColorStop(1, "rgba(110,140,170,.16)");
    ctx.fillStyle = gg;
    ctx.fill();
    // 内部已填充区淡色（按进度）
    ctx.save();
    this.poly(ctx, v.verts);
    ctx.clip();
    const fg = ctx.createLinearGradient(0, v.bottomY, 0, v.rim.y);
    fg.addColorStop(0, "rgba(150,190,200,.10)");
    fg.addColorStop(1, "rgba(150,190,200,0)");
    ctx.fillStyle = fg;
    ctx.fillRect(0, v.rim.y, W, v.bottomY - v.rim.y);
    ctx.restore();
    // 描边
    this.poly(ctx, v.verts);
    ctx.lineWidth = 3;
    ctx.strokeStyle = won ? "rgba(196,85,59,.9)" : "rgba(205,214,224,.5)";
    ctx.stroke();
    // 填充线（目标）
    ctx.save();
    ctx.setLineDash([10, 9]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = won ? "rgba(196,85,59,1)" : "rgba(196,85,59,.7)";
    ctx.beginPath();
    ctx.moveTo(v.xMin, v.fillY);
    ctx.lineTo(v.xMax, v.fillY);
    ctx.stroke();
    ctx.restore();
    // 线端标记
    ctx.fillStyle = won ? "#C4553B" : "rgba(196,85,59,.85)";
    ctx.beginPath();
    ctx.moveTo(v.xMax, v.fillY);
    ctx.lineTo(v.xMax + 14, v.fillY - 7);
    ctx.lineTo(v.xMax + 14, v.fillY + 7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(196,85,59,.7)";
    ctx.font = "13px -apple-system,sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("目标", v.xMax + 18, v.fillY + 4);
  };
  Renderer.prototype.drawPegs = function (ctx, v) {
    v.pegs.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(40,52,66,.95)";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(205,214,224,.45)";
      ctx.stroke();
    });
  };
  Renderer.prototype.drawBlobs = function (ctx, game) {
    const blobs = game.blobs;
    for (let i = 0; i < blobs.length; i++) {
      const b = blobs[i];
      const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
      const stretch = Math.min(0.16, sp / 4000); // 下落时竖向拉长
      const sy = 1 + stretch, sx = 1 - stretch * 0.6;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.scale(sx, sy);
      // 阴影
      ctx.shadowColor = "rgba(0,0,0,.35)";
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 7;
      const g = ctx.createRadialGradient(-b.r * 0.3, -b.r * 0.35, b.r * 0.2, 0, 0, b.r);
      g.addColorStop(0, this._lighten(b.color, 26));
      g.addColorStop(1, b.color);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowColor = "transparent";
      // 高光
      ctx.fillStyle = "rgba(255,255,255,.28)";
      ctx.beginPath();
      ctx.arc(-b.r * 0.32, -b.r * 0.36, b.r * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };
  Renderer.prototype._lighten = function (hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) + amt, g = ((n >> 8) & 255) + amt, b = (n & 255) + amt;
    r = Math.min(255, r); g = Math.min(255, g); b = Math.min(255, b);
    return "rgb(" + r + "," + g + "," + b + ")";
  };
  Renderer.prototype.drawDropper = function (ctx, game, hint) {
    const v = game.level.vessel;
    // 瞄准引导线
    ctx.save();
    ctx.setLineDash([4, 8]);
    ctx.strokeStyle = "rgba(205,214,224,.22)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(game.aimX, DS.SPAWN_Y);
    ctx.lineTo(game.aimX, v.rim.y);
    ctx.stroke();
    ctx.restore();
    // 待落珠子预览
    const r = game.level.r;
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = DS.PALETTE[0];
    ctx.beginPath();
    ctx.arc(game.aimX, DS.SPAWN_Y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // 建议落点
    if (hint) {
      const sx = game.suggestX();
      ctx.save();
      ctx.strokeStyle = "rgba(196,85,59,.85)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sx, DS.SPAWN_Y, r + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  };
  Renderer.prototype.draw = function (game, opts) {
    opts = opts || {};
    this.t += 0.016;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, W, H);
    this.drawBackground(ctx);
    const v = game.level.vessel;
    this.drawVessel(ctx, v, game.status === "won");
    this.drawPegs(ctx, v);
    this.drawBlobs(ctx, game);
    this.drawDropper(ctx, game, opts.hint);
    if (game.status === "won") this.drawWinGlow(ctx, v);
  };
  Renderer.prototype.drawWinGlow = function (ctx, v) {
    ctx.save();
    this.poly(ctx, v.verts);
    ctx.clip();
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 2.2);
    const g = ctx.createRadialGradient(W / 2, v.fillY, 20, W / 2, v.fillY, 380);
    g.addColorStop(0, "rgba(196,85,59," + (0.10 + 0.10 * pulse) + ")");
    g.addColorStop(1, "rgba(196,85,59,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, v.rim.y, W, v.bottomY - v.rim.y);
    ctx.restore();
  };
  root.GameRenderer = Renderer;
})(typeof window !== "undefined" ? window : globalThis);
