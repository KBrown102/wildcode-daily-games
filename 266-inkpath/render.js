(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.InkPathRender = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawStar(ctx, cx, cy, R, rot) {
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var ang = rot + i * Math.PI / 5;
      var rad = (i % 2 === 0) ? R : R * 0.45;
      var x = cx + Math.cos(ang) * rad;
      var y = cy + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function render(ctx, g, t) {
    var W = g.W || 720, H = g.H || 1080;

    // ---- flowing liquid-glass background ----
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#2a2350');
    bg.addColorStop(0.5, '#243a5e');
    bg.addColorStop(1, '#1c2e44');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // soft moving blobs (refraction source)
    function blob(cx, cy, r, col) {
      var rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      rg.addColorStop(0, col);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, W, H);
    }
    var b1x = W * (0.3 + 0.18 * Math.sin(t * 0.00031));
    var b1y = H * (0.28 + 0.14 * Math.cos(t * 0.00027));
    blob(b1x, b1y, 360, 'rgba(120,170,255,0.30)');
    var b2x = W * (0.72 + 0.16 * Math.cos(t * 0.00023));
    var b2y = H * (0.66 + 0.12 * Math.sin(t * 0.00029));
    blob(b2x, b2y, 380, 'rgba(255,150,200,0.22)');
    blob(W * 0.5, H * (0.9 + 0.05 * Math.sin(t * 0.0004)), 300, 'rgba(150,255,220,0.16)');

    // ---- static walls (glass beams) ----
    if (g.walls) {
      for (var wi = 0; wi < g.walls.length; wi++) {
        var w = g.walls[wi];
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(220,230,255,0.30)';
        ctx.lineWidth = 14;
        ctx.beginPath(); ctx.moveTo(w[0], w[1]); ctx.lineTo(w[2], w[3]); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(w[0], w[1]); ctx.lineTo(w[2], w[3]); ctx.stroke();
        ctx.restore();
      }
    }

    // ---- goal (flag ring) ----
    var all = g.allStars();
    var gp = 1 + 0.08 * Math.sin(t * 0.005);
    ctx.save();
    ctx.translate(g.goal.x, g.goal.y);
    ctx.scale(gp, gp);
    ctx.shadowColor = all ? 'rgba(120,255,200,0.9)' : 'rgba(180,190,220,0.4)';
    ctx.shadowBlur = all ? 26 : 10;
    ctx.lineWidth = 5;
    ctx.strokeStyle = all ? 'rgba(140,255,210,0.95)' : 'rgba(200,210,240,0.55)';
    ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.stroke();
    // little flag
    ctx.shadowBlur = 0;
    ctx.fillStyle = all ? 'rgba(140,255,210,0.95)' : 'rgba(200,210,240,0.5)';
    ctx.fillRect(-2, -34, 3, 30);
    ctx.beginPath();
    ctx.moveTo(1, -34); ctx.lineTo(20, -27); ctx.lineTo(1, -20); ctx.closePath();
    ctx.fill();
    ctx.restore();

    // ---- stars ----
    for (var si = 0; si < g.stars.length; si++) {
      var s = g.stars[si];
      ctx.save();
      ctx.translate(s.x, s.y);
      if (s.got) {
        ctx.globalAlpha = 0.28;
        ctx.fillStyle = 'rgba(255,235,150,0.5)';
        drawStar(ctx, 0, 0, 16, t * 0.002);
        ctx.fill();
      } else {
        var sg = ctx.createRadialGradient(0, 0, 0, 0, 0, 26);
        sg.addColorStop(0, 'rgba(255,240,170,0.95)');
        sg.addColorStop(1, 'rgba(255,200,90,0)');
        ctx.fillStyle = sg;
        ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.fill();
        ctx.shadowColor = 'rgba(255,225,120,0.9)';
        ctx.shadowBlur = 16;
        ctx.fillStyle = '#fff0a8';
        drawStar(ctx, 0, 0, 15, t * 0.002);
        ctx.fill();
      }
      ctx.restore();
    }

    // ---- ink strokes (glass lines with highlight) ----
    for (var i = 0; i < g.strokes.length; i++) {
      var st = g.strokes[i];
      if (st.pts.length < 2) continue;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = 'rgba(120,200,255,0.5)';
      ctx.shadowBlur = 12;
      ctx.strokeStyle = 'rgba(130,210,255,0.85)';
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(st.pts[0].x, st.pts[0].y);
      for (var j = 1; j < st.pts.length; j++) ctx.lineTo(st.pts[j].x, st.pts[j].y);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(st.pts[0].x, st.pts[0].y);
      for (var k = 1; k < st.pts.length; k++) ctx.lineTo(st.pts[k].x, st.pts[k].y);
      ctx.stroke();
      ctx.restore();
    }

    // ---- ball (glassy sphere) ----
    var b = g.ball;
    var bx = b.x, by = b.y;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 14; ctx.shadowOffsetY = 6;
    var br = ctx.createRadialGradient(bx - 5, by - 6, 2, bx, by, b.r);
    br.addColorStop(0, '#ffffff');
    br.addColorStop(0.4, '#bfe6ff');
    br.addColorStop(1, '#5aa0e0');
    ctx.fillStyle = br;
    ctx.beginPath(); ctx.arc(bx, by, b.r, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    // specular
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(bx - 4, by - 5, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // ---- ready prompt: dashed drop hint from start ----
    if (g.phase === 'ready') {
      ctx.save();
      ctx.setLineDash([6, 9]);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(g.startPos.x, g.startPos.y + b.r);
      ctx.lineTo(g.startPos.x, g.startPos.y + 60);
      ctx.stroke();
      ctx.restore();
    }

    // ---- flash ring on events ----
    if (g.flash > 0 && (g.lastEvent === 'star' || g.lastEvent === 'win')) {
      ctx.save();
      var a = g.flash / 20;
      ctx.globalAlpha = a;
      ctx.strokeStyle = 'rgba(255,240,170,0.9)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 20 + (20 - g.flash) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  return { render: render, rr: rr };
});
