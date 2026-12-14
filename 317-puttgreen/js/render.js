/* render.js — Canvas 绘制（明快果汁果岭）。不依赖 DOM 逻辑。 */
(function (global) {
  'use strict';
  var FIELD_W = 960, FIELD_H = 600;
  var COL = {
    grassA: '#6FCF78', grassB: '#64C76E', frame: '#3f8a4e', frameDk: '#2f6e3c',
    sand: '#E8C98A', sandLine: '#C9A765', water: '#6FB7E0', waterHi: '#A9D7F0',
    wall: '#5A4632', wallHi: '#7a5f44', wallEdge: '#3a2c1e',
    hole: '#1c2b33', holeRim: '#0f171c', flag: '#FF7A59', flagPole: '#d7dde0',
    ball: '#ffffff', ballShadow: 'rgba(0,0,0,.22)', accent: '#FF7A59'
  };
  var cv, ctx, dpr = 1, st = null;
  var sc = 1, ox = 0, oy = 0;
  var fieldBg = null, bgKey = '';
  var aim = null;            // {angle, power, points}
  var parts = [];            // 粒子/文字
  var last = 0;

  function setup(canvas) { cv = canvas; ctx = cv.getContext('2d'); }

  function layout() {
    if (!cv) return;
    var cw = cv.clientWidth, ch = cv.clientHeight;
    sc = Math.min(cw / FIELD_W, ch / FIELD_H);
    ox = (cw - FIELD_W * sc) / 2;
    oy = (ch - FIELD_H * sc) / 2;
  }

  function bakeField(cw, ch) {
    var key = Math.round(cw) + 'x' + Math.round(ch);
    if (fieldBg && bgKey === key) return;
    fieldBg = document.createElement('canvas');
    fieldBg.width = cw; fieldBg.height = ch;
    var b = fieldBg.getContext('2d');
    var g = b.createLinearGradient(0, 0, 0, ch);
    g.addColorStop(0, COL.frame); g.addColorStop(1, COL.frameDk);
    b.fillStyle = g; b.fillRect(0, 0, cw, ch);
    // 草条纹（沿 x 分带，模拟剪草）
    var bands = 10, bw = FIELD_W / bands;
    for (var i = 0; i < bands; i++) {
      b.fillStyle = (i % 2 === 0) ? COL.grassA : COL.grassB;
      b.fillRect(ox + i * bw * sc, oy, bw * sc + 1, FIELD_H * sc);
    }
    // 细颗粒
    for (var k = 0; k < 90; k++) {
      b.fillStyle = 'rgba(255,255,255,' + (Math.random() * 0.05) + ')';
      var rx = ox + Math.random() * FIELD_W * sc, ry = oy + Math.random() * FIELD_H * sc;
      b.fillRect(rx, ry, 1.4, 1.4);
    }
    bgKey = key;
  }

  function resize() {
    if (!cv) return;
    dpr = Math.min(global.devicePixelRatio || 1, 2.4);
    cv.width = Math.max(1, Math.floor(cv.clientWidth * dpr));
    cv.height = Math.max(1, Math.floor(cv.clientHeight * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    layout(); bakeField(cv.clientWidth, cv.clientHeight);
  }

  function setLevel(s) { st = s; layout(); bakeField(cv ? cv.clientWidth : 960, cv ? cv.clientHeight : 600); }
  function toWorld(px, py) { return { x: (px - ox) / sc, y: (py - oy) / sc }; }
  function setAim(a) { aim = a; }

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawRectWorld(r, fill, line, lw) {
    var x = ox + r.x * sc, y = oy + r.y * sc, w = r.w * sc, h = r.h * sc;
    rr(x, y, w, h, Math.min(10, Math.min(w, h) * 0.18));
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (line) { ctx.strokeStyle = line; ctx.lineWidth = lw || 2; ctx.stroke(); }
  }

  function burst(x, y, text, color) {
    parts.push({ x: ox + x * sc, y: oy + y * sc, vy: -0.05, life: 1, text: text, color: color || COL.accent, kind: 'text' });
    for (var i = 0; i < 8; i++) {
      parts.push({
        x: ox + x * sc, y: oy + y * sc,
        vx: (Math.random() - 0.5) * 0.16, vy: -0.05 - Math.random() * 0.10,
        life: 1, color: COL.accent, kind: 'dot', r: 2 + Math.random() * 2
      });
    }
  }

  function draw(now) {
    if (!st) return;
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    ctx.clearRect(0, 0, cv.clientWidth, cv.clientHeight);
    if (fieldBg) ctx.drawImage(fieldBg, 0, 0, cv.clientWidth, cv.clientHeight);

    // 沙坑
    for (var i = 0; i < st.sand.length; i++) {
      drawRectWorld(st.sand[i], COL.sand, COL.sandLine, 2);
      ctx.save(); ctx.setLineDash([6, 5]); ctx.strokeStyle = 'rgba(201,167,101,.7)';
      ctx.lineWidth = 1.5; var s = st.sand[i];
      rr(ox + s.x * sc + 4, oy + s.y * sc + 4, s.w * sc - 8, s.h * sc - 8, 8); ctx.stroke(); ctx.restore();
    }
    // 水池
    for (var j = 0; j < st.water.length; j++) {
      var w = st.water[j];
      var wx = ox + w.x * sc, wy = oy + w.y * sc, ww = w.w * sc, wh = w.h * sc;
      rr(wx, wy, ww, wh, 10); ctx.fillStyle = COL.water; ctx.fill();
      ctx.save(); ctx.beginPath(); rr(wx, wy, ww, wh, 10); ctx.clip();
      ctx.strokeStyle = COL.waterHi; ctx.lineWidth = 1.5; ctx.globalAlpha = 0.6;
      for (var r = 0; r < 4; r++) {
        var yy = wy + wh * (0.25 + r * 0.22) + Math.sin(now / 600 + r) * 3;
        ctx.beginPath(); ctx.moveTo(wx + 6, yy);
        for (var xx = 0; xx <= ww; xx += 14) ctx.lineTo(wx + 6 + xx, yy + Math.sin((xx + now / 12) / 22) * 2.2);
        ctx.stroke();
      }
      ctx.restore();
    }
    // 障碍
    for (var k = 0; k < st.obstacles.length; k++) {
      var o = st.obstacles[k];
      var x = ox + o.x * sc, y = oy + o.y * sc, ww2 = o.w * sc, hh = o.h * sc;
      ctx.fillStyle = 'rgba(0,0,0,.18)'; rr(x + 3, y + 4, ww2, hh, 8); ctx.fill();
      rr(x, y, ww2, hh, 8); ctx.fillStyle = COL.wall; ctx.fill();
      rr(x, y, ww2, hh, 8); ctx.strokeStyle = COL.wallEdge; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = COL.wallHi; rr(x + ww2 * 0.16, y + hh * 0.06, ww2 * 0.68, Math.max(3, hh * 0.08), 4); ctx.fill();
    }
    // 洞
    var hx = ox + st.hole.x * sc, hy = oy + st.hole.y * sc, hr = global.SC317_GAME.HOLE_R * sc;
    ctx.fillStyle = COL.holeRim; ctx.beginPath(); ctx.arc(hx, hy, hr + 3, 0, 7); ctx.fill();
    ctx.fillStyle = COL.hole; ctx.beginPath(); ctx.arc(hx, hy, hr, 0, 7); ctx.fill();
    // 旗
    ctx.strokeStyle = COL.flagPole; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx, hy - 46 * sc * (FIELD_W / 960 + 0.4)); ctx.stroke();
    ctx.fillStyle = COL.flag;
    var ftop = hy - 46 * sc * (FIELD_W / 960 + 0.4);
    ctx.beginPath(); ctx.moveTo(hx, ftop); ctx.lineTo(hx + 20 * sc, ftop + 7 * sc); ctx.lineTo(hx, ftop + 14 * sc); ctx.closePath(); ctx.fill();

    // 轨迹预览（揭示机制）
    if (aim && aim.points && aim.points.length > 1) {
      for (var p = 1; p < aim.points.length; p++) {
        var pp = aim.points[p];
        var a = 0.85 * (1 - p / aim.points.length) + 0.12;
        ctx.fillStyle = 'rgba(255,255,255,' + a + ')';
        ctx.beginPath(); ctx.arc(ox + pp.x * sc, oy + pp.y * sc, 3.2, 0, 7); ctx.fill();
      }
    }

    // 球
    var bx = ox + st.ball.x * sc, by = oy + st.ball.y * sc, br = global.SC317_GAME.BALL_R * sc;
    ctx.fillStyle = COL.ballShadow; ctx.beginPath(); ctx.ellipse(bx + 2, by + br * 0.7, br * 1.05, br * 0.7, 0, 0, 7); ctx.fill();
    ctx.fillStyle = COL.ball; ctx.beginPath(); ctx.arc(bx, by, br, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(bx - br * 0.3, by - br * 0.3, br * 0.34, 0, 7); ctx.fill();

    // 瞄准杆（力度环）
    if (aim && aim.active) {
      var pw = aim.power;
      var col = pw < 0.5 ? '#7BD88F' : (pw < 0.8 ? '#FFD45E' : COL.accent);
      ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.arc(bx, by, br + 7, -Math.PI / 2, -Math.PI / 2 + pw * Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // 粒子
    for (var q = parts.length - 1; q >= 0; q--) {
      var pt = parts[q];
      pt.life -= dt * (pt.kind === 'text' ? 0.9 : 1.5);
      if (pt.life <= 0) { parts.splice(q, 1); continue; }
      if (pt.kind === 'text') {
        pt.y += pt.vy * dt * 60 * 8;
        ctx.globalAlpha = Math.max(0, pt.life); ctx.fillStyle = pt.color;
        ctx.font = '800 ' + Math.floor(22 * (FIELD_W / 960)) + 'px system-ui,sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(pt.text, pt.x, pt.y); ctx.globalAlpha = 1;
      } else {
        pt.x += pt.vx * dt * 60; pt.y += pt.vy * dt * 60; pt.vy += 0.004;
        ctx.globalAlpha = Math.max(0, pt.life); ctx.fillStyle = pt.color;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
      }
    }
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = {
    setup: setup, resize: resize, setLevel: setLevel, toWorld: toWorld, draw: draw, setAim: setAim, burst: burst
  };
  global.SC317_RENDER = {
    setup: setup, resize: resize, setLevel: setLevel, toWorld: toWorld, draw: draw, setAim: setAim, burst: burst
  };
})(typeof window !== 'undefined' ? window : this);
