// render.js — Canvas 2D 世界层绘制（藤线/花苞/露珠）。纯绘制，不碰游戏逻辑。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VineRender = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SEASON = {
    spring: ['#e7efe0', '#f5f0e3'],
    summer: ['#dce9da', '#eef3e6'],
    autumn: ['#f0e7d4', '#f6efe0'],
    winter: ['#e3e9ec', '#eef1f1'],
    all:    ['#e6ecdd', '#f3efe4']
  };
  var VERMILION = '#C4553B'; // 唯一暖点：绽放花光

  function lerp(a, b, t) { return a + (b - a) * t; }

  function smoothPath(ctx, pts) {
    if (pts.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length - 1; i++) {
      var xc = (pts[i].x + pts[i + 1].x) / 2, yc = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
    }
    ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
  }

  function createRender() {
    var anim = {}; // bud 绽放进度

    function drawBg(ctx, g, W, H) {
      var pal = SEASON[(g.levels[g.levelIndex] || {}).season] || SEASON.all;
      var grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, pal[0]); grad.addColorStop(1, pal[1]);
      ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
      // 柔和光晕（顶部）
      var rg = ctx.createRadialGradient(W * 0.5, -H * 0.2, 40, W * 0.5, -H * 0.2, H * 0.9);
      rg.addColorStop(0, 'rgba(255,255,255,0.35)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    }

    function drawWalls(ctx, g) {
      ctx.save();
      ctx.strokeStyle = 'rgba(120,110,90,0.5)';
      ctx.lineWidth = 8; ctx.lineCap = 'round';
      for (var i = 0; i < g.walls.length; i++) {
        var w = g.walls[i];
        ctx.beginPath(); ctx.moveTo(w.x1, w.y1); ctx.lineTo(w.x2, w.y2); ctx.stroke();
      }
      ctx.restore();
    }

    function drawVines(ctx, g, drawing) {
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      // 阴影描边（手绘感）
      ctx.strokeStyle = 'rgba(70,96,60,0.35)'; ctx.lineWidth = 11;
      for (var s = 0; s < g.strokes.length; s++) smoothPath(ctx, g.strokes[s].pts), ctx.stroke();
      // 主藤
      ctx.strokeStyle = '#6f9a5e'; ctx.lineWidth = 7;
      for (var k = 0; k < g.strokes.length; k++) { smoothPath(ctx, g.strokes[k].pts); ctx.stroke(); }
      // 高光
      ctx.strokeStyle = 'rgba(170,205,150,0.55)'; ctx.lineWidth = 2.5;
      for (var m = 0; m < g.strokes.length; m++) { smoothPath(ctx, g.strokes[m].pts); ctx.stroke(); }
      if (drawing && drawing.length > 1) {
        ctx.strokeStyle = 'rgba(90,130,75,0.85)'; ctx.lineWidth = 6; ctx.setLineDash([2, 8]);
        smoothPath(ctx, drawing); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.restore();
    }

    function drawBuds(ctx, g, t) {
      for (var i = 0; i < g.buds.length; i++) {
        var b = g.buds[i];
        if (!b.bloomed) {
          // 闭合花苞：青绿小点 + 嫩叶
          ctx.save();
          ctx.fillStyle = '#7fa06a';
          ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.7, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#5d8050'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(b.x, b.y - b.r * 0.5); ctx.quadraticCurveTo(b.x + 8, b.y - b.r * 1.4, b.x + 2, b.y - b.r * 1.8); ctx.stroke();
          ctx.restore();
        } else {
          if (anim[i] === undefined) anim[i] = 0;
          anim[i] = Math.min(1, anim[i] + 0.06);
          var a = anim[i];
          var R = b.r * (0.7 + 0.5 * a);
          // 暖光晕（唯一暖点）
          var rg = ctx.createRadialGradient(b.x, b.y, 2, b.x, b.y, R * 2.6);
          rg.addColorStop(0, 'rgba(196,85,59,' + (0.5 * a) + ')');
          rg.addColorStop(1, 'rgba(196,85,59,0)');
          ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(b.x, b.y, R * 2.6, 0, Math.PI * 2); ctx.fill();
          // 花瓣
          ctx.save();
          ctx.translate(b.x, b.y); ctx.rotate(t * 0.4);
          ctx.fillStyle = VERMILION;
          for (var p = 0; p < 5; p++) {
            ctx.rotate(Math.PI * 2 / 5);
            ctx.beginPath(); ctx.ellipse(0, -R * 0.85, R * 0.5, R * 0.9, 0, 0, Math.PI * 2); ctx.fill();
          }
          ctx.restore();
          // 花心
          ctx.fillStyle = '#f4d58a';
          ctx.beginPath(); ctx.arc(b.x, b.y, R * 0.45 * a + 1, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    function drawStart(ctx, g) {
      ctx.save();
      ctx.fillStyle = 'rgba(110,90,60,0.55)';
      ctx.beginPath(); ctx.arc(g.start.x, g.start.y, 13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#caa86a';
      ctx.beginPath(); ctx.arc(g.start.x, g.start.y, 7, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    function drawBall(ctx, g, t) {
      if (!g.ball) return;
      var b = g.ball;
      // 拖影
      ctx.save();
      ctx.fillStyle = 'rgba(120,170,200,0.18)';
      ctx.beginPath(); ctx.arc(b.x - b.vx * 0.01, b.y - b.vy * 0.01, b.r, 0, Math.PI * 2); ctx.fill();
      // 露珠
      var rg = ctx.createRadialGradient(b.x - b.r * 0.35, b.y - b.r * 0.4, 1, b.x, b.y, b.r);
      rg.addColorStop(0, '#ffffff'); rg.addColorStop(0.5, '#cfe6f2'); rg.addColorStop(1, '#8fb9d4');
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.arc(b.x - b.r * 0.3, b.y - b.r * 0.35, b.r * 0.32, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    function draw(g, ctx, W, H, t, drawing) {
      drawBg(ctx, g, W, H);
      drawWalls(ctx, g);
      drawVines(ctx, g, drawing);
      drawBuds(ctx, g, t);
      drawStart(ctx, g);
      drawBall(ctx, g, t);
    }

    return { draw: draw, reset: function () { anim = {}; } };
  }

  return { createRender: createRender, VERMILION: VERMILION };
});
