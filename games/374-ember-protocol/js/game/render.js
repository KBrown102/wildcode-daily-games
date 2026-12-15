/**
 * game/render.js —— 世界绘制（预渲染辉光精灵；v2 相机/世界/小地图）
 * 命名空间：EK.render
 *
 * 绘制分层：
 *   屏幕：底渐变 → 漂浮余烬 →（屏抖）
 *   世界（相机平移）：网格 → 边界 → 区域环 → 地火/冲击环/哨戒炮/灼环 → 经验珠 → 掉落
 *        → 敌人 → 敌弹 → 我弹 → 链雷 → 玩家 → 伙伴 → 粒子 → 飘字
 *   屏幕叠加：受击闪 / 大招闪 / 倒地压暗 / 超载边缘 → 暗角 → Boss 血条 → 小地图 → 摇杆
 */
(function (g) {
  'use strict';
  var EK = g.EK = g.EK || {};
  var U = EK.util, cfg = EK.cfg;

  var glowCache = {};
  var W = 0, H = 0, DPR = 1;
  var bgGrad = null, vigGrad = null;
  var embers = [];
  var PI2 = Math.PI * 2;

  function hexToRgb(hex) {
    if (hex.charAt(0) !== '#') return { r: 255, g: 180, b: 120 };
    var h = hex.slice(1);
    if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
  }
  function rgba(hex, a) { var c = hexToRgb(hex); return 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + a + ')'; }

  function glow(color, r) {
    var key = color + '|' + Math.round(r);
    if (glowCache[key]) return glowCache[key];
    var s = Math.max(8, Math.ceil(r * 2));
    var c = g.document.createElement('canvas');
    c.width = s; c.height = s;
    var cc = c.getContext('2d');
    var rgb = hexToRgb(color);
    var grd = cc.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grd.addColorStop(0, 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',1)');
    grd.addColorStop(0.32, 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',0.45)');
    grd.addColorStop(1, 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',0)');
    cc.fillStyle = grd;
    cc.fillRect(0, 0, s, s);
    glowCache[key] = c;
    return c;
  }

  function resize(w, h, dpr) {
    W = w; H = h; DPR = dpr || 1;
    bgGrad = null; vigGrad = null; glowCache = {};
    embers = [];
    for (var i = 0; i < 46; i++) {
      embers.push({
        x: U.rand(0, W), y: U.rand(0, H),
        vx: U.rand(-5, 5), vy: U.rand(-16, -5),
        s: U.rand(0.7, 1.8), a: U.rand(0.10, 0.36)
      });
    }
  }

  function ensureGrads(ctx, V) {
    if (!bgGrad) {
      bgGrad = ctx.createRadialGradient(W / 2, H * 0.42, 0, W / 2, H * 0.42, Math.max(W, H) * 0.78);
      bgGrad.addColorStop(0, V.bg1);
      bgGrad.addColorStop(1, V.bg0);
    }
    if (!vigGrad) {
      vigGrad = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.34, W / 2, H / 2, Math.max(W, H) * 0.72);
      vigGrad.addColorStop(0, 'rgba(0,0,0,0)');
      vigGrad.addColorStop(1, 'rgba(0,0,0,0.62)');
    }
  }

  function drawEmbers(ctx, dt) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < embers.length; i++) {
      var em = embers[i];
      em.x += em.vx * dt; em.y += em.vy * dt;
      if (em.y < -6) { em.y = H + 6; em.x = U.rand(0, W); }
      if (em.x < -6) em.x = W + 6; if (em.x > W + 6) em.x = -6;
      var sp = glow('#FF7A3C', 5);
      ctx.globalAlpha = em.a;
      ctx.drawImage(sp, em.x - 5 * em.s, em.y - 5 * em.s, 10 * em.s, 10 * em.s);
    }
    ctx.restore();
  }

  function drawGrid(ctx, S, V) {
    ctx.save();
    ctx.strokeStyle = V.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var x = 0; x <= cfg.WORLD.w; x += 64) { ctx.moveTo(x, 0); ctx.lineTo(x, cfg.WORLD.h); }
    for (var y = 0; y <= cfg.WORLD.h; y += 64) { ctx.moveTo(0, y); ctx.lineTo(cfg.WORLD.w, y); }
    ctx.stroke();
    ctx.restore();
  }

  function drawBoundary(ctx, V) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(V.tint, 0.5);
    ctx.lineWidth = 4;
    ctx.strokeRect(0, 0, cfg.WORLD.w, cfg.WORLD.h);
    ctx.restore();
  }

  function drawZoneRing(ctx, S, V, tSec) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(255,255,255,0.03)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(S.player.x, S.player.y, 150 + Math.sin(tSec * 0.7) * 6, 0, PI2);
    ctx.stroke();
    ctx.restore();
  }

  function shapePath(ctx, shape, x, y, r, rot) {
    ctx.beginPath();
    if (shape === 'diamond') {
      ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.8, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.8, y);
      ctx.closePath();
    } else if (shape === 'hex') {
      for (var i = 0; i < 6; i++) {
        var a = Math.PI / 6 + i * Math.PI / 3 + (rot || 0);
        var px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else if (shape === 'tri') {
      for (var j = 0; j < 3; j++) {
        var a2 = -Math.PI / 2 + j * Math.PI * 2 / 3 + (rot || 0);
        var qx = x + Math.cos(a2) * r, qy = y + Math.sin(a2) * r;
        if (j === 0) ctx.moveTo(qx, qy); else ctx.lineTo(qx, qy);
      }
      ctx.closePath();
    } else if (shape === 'ring') {
      ctx.arc(x, y, r, 0, PI2);
    } else if (shape === 'star') {
      var spikes = 6;
      for (var k = 0; k < spikes * 2; k++) {
        var rr = (k % 2 === 0) ? r : r * 0.48;
        var aa = -Math.PI / 2 + k * Math.PI / spikes + (rot || 0);
        var sx = x + Math.cos(aa) * rr, sy = y + Math.sin(aa) * rr;
        if (k === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
    } else {
      ctx.arc(x, y, r, 0, PI2);
    }
  }

  /* ---------------- 路径 / 着色辅助（怪物造型） ---------------- */
  function shade(hex, f) {
    var c = hexToRgb(hex);
    function cl(v) { return Math.max(0, Math.min(255, Math.round(v))); }
    if (f < 1) return 'rgb(' + cl(c.r * f) + ',' + cl(c.g * f) + ',' + cl(c.b * f) + ')';
    var g = f - 1;
    return 'rgb(' + cl(c.r + (255 - c.r) * g) + ',' + cl(c.g + (255 - c.g) * g) + ',' + cl(c.b + (255 - c.b) * g) + ')';
  }
  function polyPath(ctx, x, y, r, n, off) {
    ctx.beginPath();
    for (var i = 0; i < n; i++) {
      var a = off + i * Math.PI * 2 / n;
      var px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }
  function hexPath(ctx, x, y, r) { polyPath(ctx, x, y, r, 6, Math.PI / 6); }
  function octPath(ctx, x, y, r) { polyPath(ctx, x, y, r, 8, Math.PI / 8); }
  function starPath(ctx, x, y, R, r, n) {
    ctx.beginPath();
    for (var i = 0; i < n * 2; i++) {
      var rr = (i % 2 === 0) ? R : r;
      var a = -Math.PI / 2 + i * Math.PI / n;
      var px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }
  function triPath(ctx, r) { /* 顶点朝 +x */
    ctx.beginPath();
    ctx.moveTo(r, 0); ctx.lineTo(-r * 0.8, r * 0.8); ctx.lineTo(-r * 0.8, -r * 0.8);
    ctx.closePath();
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* 掉落物专属图标（按 def.art 分流） */
  function drawItemIcon(ctx, art, tSec) {
    switch (art) {
      case 'heal': {
        ctx.fillStyle = '#F4F8FF'; roundRect(ctx, -7, -7, 14, 14, 4); ctx.fill();
        ctx.fillStyle = '#FF5A6E';
        ctx.fillRect(-2.2, -5.5, 4.4, 11);
        ctx.fillRect(-5.5, -2.2, 11, 4.4);
        break;
      }
      case 'candy': {
        ctx.fillStyle = '#FFC46B';
        ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(7, 0); ctx.lineTo(0, 9); ctx.lineTo(-7, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(3.2, 0); ctx.lineTo(0, 9); ctx.lineTo(-3.2, 0); ctx.closePath(); ctx.fill();
        break;
      }
      case 'magnet': {
        ctx.strokeStyle = '#8FD0FF'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(0, -1, 6, 0, Math.PI); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-6, -1); ctx.lineTo(-6, -7); ctx.moveTo(6, -1); ctx.lineTo(6, -7); ctx.stroke();
        ctx.fillStyle = '#FF6B6B';
        ctx.beginPath(); ctx.arc(-6, -7, 2, 0, PI2); ctx.fill();
        ctx.beginPath(); ctx.arc(6, -7, 2, 0, PI2); ctx.fill();
        break;
      }
      case 'hourglass': {
        ctx.fillStyle = '#8FD0FF';
        ctx.beginPath(); ctx.moveTo(-6, -7); ctx.lineTo(6, -7); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-6, 7); ctx.lineTo(6, 7); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
        break;
      }
      case 'cache': {
        ctx.fillStyle = '#FFB267'; roundRect(ctx, -8, -2, 16, 9, 2); ctx.fill();
        ctx.fillStyle = '#C98A3A'; roundRect(ctx, -8, -7, 16, 5, 2); ctx.fill();
        ctx.fillStyle = '#3a2410'; ctx.fillRect(-1.6, -2, 3.2, 5);
        break;
      }
      case 'pactstone': {
        ctx.fillStyle = '#FFD08A';
        ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, -1); ctx.lineTo(0, 9); ctx.lineTo(-6, -1); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(0, 9); ctx.moveTo(-6, -1); ctx.lineTo(6, -1); ctx.stroke();
        break;
      }
      default: {
        ctx.fillStyle = '#E6ECFF'; ctx.beginPath(); ctx.arc(0, 0, 7, 0, PI2); ctx.fill();
      }
    }
  }

  /* 单只怪物造型（按 e.art 分流；保留命中闪与朝向） */
  function drawMonster(ctx, e, x, y, r, ang, tSec) {
    var art = e.art || e.shape;
    ctx.save();
    ctx.translate(x, y);
    switch (art) {
      case 'mote': {
        var wob = 1 + Math.sin(tSec * 3 + e.id * 0.7) * 0.08;
        ctx.scale(1 / Math.sqrt(wob), wob);
        ctx.fillStyle = e.color; ctx.globalAlpha = 0.95;
        ctx.beginPath(); ctx.arc(0, 0, r, 0, PI2); ctx.fill();
        ctx.globalAlpha = 0.45; ctx.fillStyle = shade(e.color, 0.55);
        ctx.beginPath(); ctx.arc(0, 0, r * 0.6, 0, PI2); ctx.fill();
        ctx.globalAlpha = 1;
        var ex = Math.cos(ang) * r * 0.26, ey = Math.sin(ang) * r * 0.26;
        ctx.fillStyle = '#0b1020';
        ctx.beginPath(); ctx.arc(ex - r * 0.2, ey - r * 0.04, r * 0.17, 0, PI2); ctx.fill();
        ctx.beginPath(); ctx.arc(ex + r * 0.2, ey - r * 0.04, r * 0.17, 0, PI2); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(ex - r * 0.15, ey - r * 0.09, r * 0.06, 0, PI2); ctx.fill();
        ctx.beginPath(); ctx.arc(ex + r * 0.25, ey - r * 0.09, r * 0.06, 0, PI2); ctx.fill();
        break;
      }
      case 'swift': {
        ctx.rotate(ang);
        ctx.fillStyle = e.color; triPath(ctx, r); ctx.fill();
        ctx.strokeStyle = shade(e.color, 1.4); ctx.lineWidth = 1.2; ctx.stroke();
        ctx.strokeStyle = rgba(e.color, 0.5); ctx.lineWidth = 1.4;
        for (var s = -1; s <= 1; s++) {
          ctx.beginPath(); ctx.moveTo(-r * 0.8, s * r * 0.42); ctx.lineTo(-r * 1.9, s * r * 0.5); ctx.stroke();
        }
        ctx.restore(); return;
      }
      case 'brute': {
        ctx.fillStyle = shade(e.color, 0.55); hexPath(ctx, 0, 0, r); ctx.fill();
        ctx.strokeStyle = e.color; ctx.lineWidth = 3; ctx.stroke();
        ctx.strokeStyle = shade(e.color, 1.3); ctx.lineWidth = 1.4;
        for (var bi = 0; bi < 6; bi++) { var ba = bi * Math.PI / 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(ba) * r, Math.sin(ba) * r); ctx.stroke(); }
        ctx.save(); ctx.rotate(ang);
        ctx.fillStyle = '#0b1020'; ctx.fillRect(-r * 0.5, -r * 0.3, r, r * 0.2);
        ctx.fillStyle = shade(e.color, 1.6);
        ctx.beginPath(); ctx.arc(-r * 0.24, r * 0.06, r * 0.13, 0, PI2); ctx.fill();
        ctx.beginPath(); ctx.arc(r * 0.24, r * 0.06, r * 0.13, 0, PI2); ctx.fill();
        ctx.restore();
        break;
      }
      case 'spitter': {
        ctx.rotate(ang);
        ctx.fillStyle = shade(e.color, 0.6); triPath(ctx, r); ctx.fill();
        ctx.strokeStyle = shade(e.color, 1.4); ctx.lineWidth = 2; ctx.stroke();
        var ch = U.clamp(1 - (e.shootT / 2.2), 0, 1);
        ctx.fillStyle = rgba('#FFE0F0', 0.55 + 0.4 * ch);
        ctx.beginPath(); ctx.arc(r * 0.2, 0, r * 0.32 * (0.85 + 0.15 * Math.sin(tSec * 7)), 0, PI2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(r * 0.55, 0, r * 0.1, 0, PI2); ctx.fill();
        break;
      }
      case 'splitter': {
        ctx.strokeStyle = e.color; ctx.lineWidth = Math.max(3, r * 0.34);
        ctx.beginPath(); ctx.arc(0, 0, r, 0, PI2); ctx.stroke();
        ctx.strokeStyle = rgba(e.color, 0.4); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(0, 0, r * 0.55, 0, PI2); ctx.stroke();
        for (var sj = 0; sj < 2; sj++) {
          var sa2 = tSec * 2 + sj * Math.PI;
          ctx.fillStyle = shade(e.color, 1.3);
          ctx.beginPath(); ctx.arc(Math.cos(sa2) * r * 0.72, Math.sin(sa2) * r * 0.72, r * 0.18, 0, PI2); ctx.fill();
        }
        break;
      }
      case 'shard': {
        ctx.rotate(tSec * 3);
        ctx.fillStyle = e.color; starPath(ctx, 0, 0, r, r * 0.4, 4); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.85;
        ctx.beginPath(); ctx.arc(0, 0, r * 0.3, 0, PI2); ctx.fill(); ctx.globalAlpha = 1;
        break;
      }
      case 'elite': {
        ctx.strokeStyle = rgba(e.color, 0.4); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, r * 1.28, 0, PI2); ctx.stroke();
        ctx.rotate(tSec * 0.8);
        ctx.fillStyle = e.color; starPath(ctx, 0, 0, r, r * 0.5, 5); ctx.fill();
        ctx.strokeStyle = shade(e.color, 1.4); ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#0b1020'; ctx.beginPath(); ctx.arc(0, 0, r * 0.44, 0, PI2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, r * 0.18, 0, PI2); ctx.fill();
        break;
      }
      case 'reaver': {
        ctx.rotate(ang);
        ctx.strokeStyle = shade(e.color, 0.7); ctx.lineWidth = r * 0.22; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(-r * 0.85, 0, r * 0.42, -Math.PI / 2, Math.PI / 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(r * 0.85, 0, r * 0.42, Math.PI / 2, -Math.PI / 2); ctx.stroke();
        ctx.fillStyle = shade(e.color, 0.5); octPath(ctx, 0, 0, r); ctx.fill();
        ctx.strokeStyle = e.color; ctx.lineWidth = 4; ctx.stroke();
        ctx.strokeStyle = shade(e.color, 1.3); ctx.lineWidth = 2;
        for (var rk = 0; rk < 8; rk++) { var rak = rk * Math.PI / 4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(rak) * r, Math.sin(rak) * r); ctx.stroke(); }
        ctx.fillStyle = shade(e.color, 1.2);
        for (var rm = 0; rm < 8; rm++) {
          var ram = rm * Math.PI / 4;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ram) * r, Math.sin(ram) * r);
          ctx.lineTo(Math.cos(ram + 0.14) * r * 1.2, Math.sin(ram + 0.14) * r * 1.2);
          ctx.lineTo(Math.cos(ram - 0.14) * r * 1.2, Math.sin(ram - 0.14) * r * 1.2);
          ctx.closePath(); ctx.fill();
        }
        var rpulse = 0.7 + 0.3 * Math.sin(tSec * 4);
        ctx.fillStyle = shade(e.color, 1.5); ctx.beginPath(); ctx.arc(0, 0, r * 0.3 * rpulse, 0, PI2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, r * 0.12 * rpulse, 0, PI2); ctx.fill();
        break;
      }
      case 'twin': {
        ctx.rotate(tSec * 1.2);
        ctx.fillStyle = shade(e.color, 0.45); ctx.beginPath(); ctx.arc(0, 0, r, 0, PI2); ctx.fill();
        ctx.strokeStyle = e.color; ctx.lineWidth = 3; ctx.stroke();
        ctx.strokeStyle = shade(e.color, 1.4); ctx.lineWidth = Math.max(2, r * 0.12);
        for (var tp = 0; tp < 3; tp++) { var tap = tp * Math.PI * 2 / 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(tap) * r * 1.3, Math.sin(tap) * r * 1.3); ctx.stroke(); }
        ctx.rotate(-tSec * 1.2);
        ctx.fillStyle = shade(e.color, 1.5); ctx.beginPath(); ctx.arc(0, 0, r * 0.4, 0, PI2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, r * 0.16, 0, PI2); ctx.fill();
        break;
      }
      case 'mother': {
        var mrot = tSec * (e.enraged ? 2.4 : 0.9);
        ctx.rotate(mrot);
        for (var pe = 0; pe < 6; pe++) {
          var pa = pe * Math.PI / 3; ctx.save(); ctx.rotate(pa);
          ctx.fillStyle = shade(e.color, 0.6); ctx.globalAlpha = 0.92;
          ctx.beginPath(); ctx.ellipse(0, -r * 0.7, r * 0.26, r * 0.5, 0, 0, PI2); ctx.fill();
          ctx.restore();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = shade(e.color, 0.45); ctx.beginPath(); ctx.arc(0, 0, r * 0.6, 0, PI2); ctx.fill();
        ctx.strokeStyle = e.color; ctx.lineWidth = 3; ctx.stroke();
        var mpulse = 0.7 + 0.3 * Math.sin(tSec * 4);
        ctx.fillStyle = e.enraged ? '#FF3B5C' : shade(e.color, 1.5);
        ctx.beginPath(); ctx.arc(0, 0, r * 0.3 * mpulse, 0, PI2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, r * 0.12 * mpulse, 0, PI2); ctx.fill();
        break;
      }
      default: {
        ctx.fillStyle = e.color; ctx.beginPath(); ctx.arc(0, 0, r, 0, PI2); ctx.fill();
        ctx.strokeStyle = shade(e.color, 1.4); ctx.lineWidth = 1.2; ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawEnemy(ctx, S, e, tSec) {
    var bob = Math.sin(tSec * 3 + e.id * 0.7) * 1.6;
    var x = e.x, y = e.y + (e.isBoss ? 0 : bob);
    var r = e.r;
    var ang = S ? Math.atan2(S.player.y - y, S.player.x - x) : 0;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var gp = glow(e.color, r + 8);
    ctx.globalAlpha = e.flash > 0 ? 0.95 : 0.5;
    ctx.drawImage(gp, x - (r + 8), y - (r + 8), (r + 8) * 2, (r + 8) * 2);
    ctx.restore();

    ctx.save();
    if (e.flash > 0) ctx.globalCompositeOperation = 'lighter';
    drawMonster(ctx, e, x, y, r, ang, tSec);
    if (e.flash > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, e.flash * 5);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.arc(x, y, r * 0.95, 0, PI2); ctx.fill();
    }
    if (e.stunT > 0) {
      ctx.strokeStyle = 'rgba(180,220,255,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, r + 4, 0, Math.PI * 1.4); ctx.stroke();
    }
    ctx.restore();

    if (e.hp < e.maxhp) {
      var bw = Math.max(18, r * 1.9);
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(x - bw / 2, y - r - 9, bw, 3);
      ctx.fillStyle = e.isBoss ? '#FF7A3C' : rgba('#FF785A', 0.95);
      ctx.fillRect(x - bw / 2, y - r - 9, bw * U.clamp(e.hp / e.maxhp, 0, 1), 3);
      ctx.restore();
    }
    if (e.burn > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.5;
      var bp = glow('#FF7A3C', r + 2);
      ctx.drawImage(bp, x - r - 2, y - r - 2, (r + 2) * 2, (r + 2) * 2);
      ctx.restore();
    }
  }

  function drawPlayer(ctx, S, V, tSec) {
    var P = S.player;
    var x = P.x, y = P.y;

    if (P.dashT > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 1; i <= 4; i++) {
        var a = 0.22 - i * 0.04;
        ctx.globalAlpha = Math.max(0, a);
        var p = glow(V.warm2, 16);
        ctx.drawImage(p, x - P.dashDX * i * 16 - 16, y - P.dashDY * i * 16 - 16, 32, 32);
      }
      ctx.restore();
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var gp = glow(V.warm, 34 + Math.sin(tSec * 2.4) * 2);
    ctx.globalAlpha = 0.42;
    ctx.drawImage(gp, x - 34, y - 34, 68, 68);
    ctx.restore();

    ctx.save();
    ctx.fillStyle = S.ult.active ? '#FFF3D6' : '#FFE9D2';
    ctx.beginPath(); ctx.arc(x, y, P.r, 0, PI2); ctx.fill();
    ctx.strokeStyle = V.warm; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, P.r + 2, 0, PI2); ctx.stroke();
    ctx.restore();

    if (P.shield > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(127,212,255,0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, P.r + 7, 0, PI2); ctx.stroke();
      ctx.restore();
    }
    if (P.inv > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,' + U.clamp(P.inv * 1.4, 0, 0.85) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, P.r + 11, 0, PI2); ctx.stroke();
      ctx.restore();
    }
    if (P.dashCD > 0) {
      var k = 1 - P.dashCD / cfg.DASH.cd;
      ctx.save();
      ctx.strokeStyle = rgba(V.warm2, 0.55);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, P.r + 15, -Math.PI / 2, -Math.PI / 2 + PI2 * k); ctx.stroke();
      ctx.restore();
    }
  }

  function drawPartner(ctx, S, tSec) {
    var P = S.partner, def = P.def;
    if (def.id === 'shell' && P.bladePos) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < P.bladePos.length; i++) {
        var b = P.bladePos[i];
        var gp = glow(def.color, 13);
        ctx.drawImage(gp, b.x - 13, b.y - 13, 26, 26);
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#EAF6FF';
        ctx.beginPath(); ctx.arc(b.x, b.y, 5, 0, PI2); ctx.fill();
        ctx.globalCompositeOperation = 'lighter';
      }
      ctx.restore();
      return;
    }
    var px = S.player.x - Math.cos(S.player.facing) * 26 - 8;
    var py = S.player.y - Math.sin(S.player.facing) * 26 - 10;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var gp2 = glow(def.color, 12);
    ctx.globalAlpha = 0.9;
    ctx.drawImage(gp2, px - 12, py - 12, 24, 24);
    ctx.restore();
    ctx.save();
    ctx.fillStyle = def.color;
    ctx.beginPath(); ctx.arc(px, py, 4.2, 0, PI2); ctx.fill();
    ctx.restore();
  }

  function drawBossBar(ctx, S, V) {
    var boss = null;
    for (var i = 0; i < S.enemies.length; i++) if (S.enemies[i].isBoss) { boss = S.enemies[i]; break; }
    if (!boss) return;
    var w = Math.min(420, W * 0.6), x = (W - w) / 2, y = 54;
    ctx.save();
    ctx.fillStyle = 'rgba(10,12,20,0.65)';
    ctx.fillRect(x - 2, y - 2, w + 4, 10);
    ctx.fillStyle = V.boss;
    ctx.fillRect(x, y, w * U.clamp(boss.hp / boss.maxhp, 0, 1), 6);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '600 12px "PingFang SC","Microsoft YaHei",system-ui,sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText((boss.def ? boss.def.name : 'BOSS') + '  ' + Math.ceil(boss.hp) + ' / ' + Math.ceil(boss.maxhp), W / 2, y - 8);
    ctx.restore();
  }

  function drawJoystick(ctx) {
    var joy = EK.input.joystick();
    if (!joy.active) return;
    var m = Math.sqrt(joy.dx * joy.dx + joy.dy * joy.dy);
    var cm = Math.min(m, 42);
    var a = Math.atan2(joy.dy, joy.dx);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.20)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(joy.ox, joy.oy, 42, 0, PI2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,150,80,0.45)';
    ctx.beginPath();
    ctx.arc(joy.ox + Math.cos(a) * cm, joy.oy + Math.sin(a) * cm, 16, 0, PI2); ctx.fill();
    ctx.restore();
  }

  /* 小地图（屏幕空间，右下角；窄屏隐藏以免与移动按钮重叠） */
  function drawMinimap(ctx, S, V) {
    if (W < 560) return;
    var mw = 168, mh = 116, pad = 14;
    var px = W - mw - pad, py = H - mh - pad;
    var sx = mw / cfg.WORLD.w, sy = mh / cfg.WORLD.h;
    ctx.save();
    ctx.fillStyle = 'rgba(8,10,16,0.62)';
    ctx.fillRect(px, py, mw, mh);
    ctx.strokeStyle = rgba(V.tint, 0.55);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(px + 0.5, py + 0.5, mw - 1, mh - 1);

    function mp(wx, wy) { return [px + wx * sx, py + wy * sy]; }

    /* 相机视口框 */
    if (S.cam) {
      var vx0 = S.cam.x - W / 2, vy0 = S.cam.y - H / 2;
      var c = mp(U.clamp(vx0, 0, cfg.WORLD.w), U.clamp(vy0, 0, cfg.WORLD.h));
      var cw = W * sx, ch = H * sy;
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(c[0], c[1], cw, ch);
    }

    /* 敌人：Boss/精英全画，普通采样 */
    var drawn = 0, stepN = Math.max(1, Math.floor(S.enemies.length / 90));
    for (var i = 0; i < S.enemies.length; i++) {
      var e = S.enemies[i];
      if (e.dead) continue;
      var isB = e.isBoss, isElite = (e.type === 'elite');
      if (!isB && !isElite && (i % stepN !== 0)) continue;
      var p = mp(e.x, e.y);
      ctx.fillStyle = isB ? '#FF4D4D' : (isElite ? '#C06BFF' : rgba(V.tint, 0.7));
      var sz = isB ? 4 : (isElite ? 2.6 : 1.6);
      ctx.fillRect(p[0] - sz / 2, p[1] - sz / 2, sz, sz);
    }

    /* 玩家 */
    var pp = mp(S.player.x, S.player.y);
    ctx.fillStyle = V.warm;
    ctx.beginPath(); ctx.arc(pp[0], pp[1], 3.2, 0, PI2); ctx.fill();
    ctx.restore();
  }

  /* 世界实体（在相机平移内绘制） */
  function drawWorld(ctx, S, V, tSec, dt) {
    drawGrid(ctx, S, V);
    drawBoundary(ctx, V);
    drawZoneRing(ctx, S, V, tSec);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var f = 0; f < S.fires.length; f++) {
      var fi = S.fires[f];
      var fa = 0.10 + 0.10 * (fi.life / fi.max);
      var fp = glow(V.warm, fi.r);
      ctx.globalAlpha = fa;
      ctx.drawImage(fp, fi.x - fi.r, fi.y - fi.r, fi.r * 2, fi.r * 2);
    }
    ctx.restore();

    ctx.save();
    for (var n = 0; n < S.novas.length; n++) {
      var nv = S.novas[n];
      if (nv.delay > 0) continue;
      var alpha = U.clamp(nv.life / 0.5, 0, 1);
      var col = nv.color || V.warm;
      ctx.strokeStyle = (typeof col === 'string' && col.charAt(0) === '#') ? rgba(col, alpha) : 'rgba(201,160,255,' + alpha.toFixed(3) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(nv.x, nv.y, nv.r, 0, PI2); ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    for (var t = 0; t < S.turrets.length; t++) {
      var tu = S.turrets[t];
      ctx.globalCompositeOperation = 'lighter';
      var tp = glow('#B9C6FF', 15);
      ctx.globalAlpha = 0.7;
      ctx.drawImage(tp, tu.x - 15, tu.y - 15, 30, 30);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#D8E0FF';
      ctx.beginPath(); ctx.arc(tu.x, tu.y, 6, 0, PI2); ctx.fill();
    }
    ctx.restore();

    for (var wq = 0; wq < S.weapons.length; wq++) {
      var Wd = S.weapons[wq];
      if (Wd.def.id !== 'aura') continue;
      var L = EK.data.weaponStats(Wd);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var ap = glow(V.warm, L.radius);
      ctx.globalAlpha = 0.13;
      ctx.drawImage(ap, S.player.x - L.radius, S.player.y - L.radius, L.radius * 2, L.radius * 2);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.strokeStyle = rgba(V.warm, 0.32);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(S.player.x, S.player.y, L.radius, 0, PI2); ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var o = 0; o < S.orbs.length; o++) {
      var or = S.orbs[o];
      var op = glow('#FFC46B', 7);
      ctx.globalAlpha = 0.95;
      ctx.drawImage(op, or.x - 7, or.y - 7, 14, 14);
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#FFE3A8';
      ctx.beginPath();
      ctx.moveTo(or.x, or.y - 3.6); ctx.lineTo(or.x + 2.6, or.y);
      ctx.lineTo(or.x, or.y + 3.6); ctx.lineTo(or.x - 2.6, or.y);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    for (var it = 0; it < S.items.length; it++) {
      var item = S.items[it];
      var rar = EK.data.rarity[item.def.rarity] || EK.data.rarity.common;
      var bob = Math.sin(item.ph) * 3;
      var blink = item.life < 5 && Math.floor(item.life * 6) % 2 === 0;
      var ix = item.x, iy = item.y + bob;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (blink ? 0.35 : 1) * 0.55;
      var ip = glow(rar.color, 16);
      ctx.drawImage(ip, ix - 16, iy - 16, 32, 32);
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = blink ? 0.35 : 1;
      ctx.translate(ix, iy);
      drawItemIcon(ctx, item.def.art, tSec);
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = blink ? 0.35 : 1;
      ctx.strokeStyle = rar.ring;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(ix, iy, 12, 0, PI2); ctx.stroke();
      ctx.restore();
    }

    for (var e = 0; e < S.enemies.length; e++) drawEnemy(ctx, S, S.enemies[e], tSec);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var b = 0; b < S.bullets.length; b++) {
      var bu = S.bullets[b];
      var bp = glow(bu.color || '#C0A8FF', 9);
      ctx.globalAlpha = 0.9;
      ctx.drawImage(bp, bu.x - 9, bu.y - 9, 18, 18);
    }
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var p = 0; p < S.projs.length; p++) {
      var pr = S.projs[p];
      var pp2 = glow(pr.color || V.warm2, 9);
      ctx.globalAlpha = 0.95;
      ctx.drawImage(pp2, pr.x - 9, pr.y - 9, 18, 18);
    }
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var z = 0; z < S.zaps.length; z++) {
      var zp = S.zaps[z];
      var za = U.clamp(zp.life / zp.max, 0, 1);
      ctx.strokeStyle = 'rgba(154,220,255,' + (0.8 * za).toFixed(3) + ')';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(zp.x1, zp.y1);
      var segs = 3;
      for (var s = 1; s <= segs; s++) {
        var tt = s / segs;
        var mx = U.lerp(zp.x1, zp.x2, tt) + (s < segs ? U.rand(-7, 7) : 0);
        var my = U.lerp(zp.y1, zp.y2, tt) + (s < segs ? U.rand(-7, 7) : 0);
        ctx.lineTo(mx, my);
      }
      ctx.stroke();
    }
    ctx.restore();

    drawPlayer(ctx, S, V, tSec);
    drawPartner(ctx, S, tSec);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var q = 0; q < S.parts.length; q++) {
      var pa = S.parts[q];
      var pg = glow(pa.c, 5);
      ctx.globalAlpha = U.clamp(pa.life / pa.max, 0, 1) * 0.9;
      ctx.drawImage(pg, pa.x - 5, pa.y - 5, 10, 10);
    }
    ctx.restore();

    ctx.save();
    ctx.textAlign = 'center';
    for (var fl = 0; fl < S.floats.length; fl++) {
      var f2 = S.floats[fl];
      var a2 = U.clamp(f2.life / f2.max, 0, 1);
      ctx.globalAlpha = a2;
      ctx.fillStyle = f2.color;
      ctx.font = (f2.crit ? '700 19px ' : (f2.big ? '700 17px ' : '600 14px ')) + '"PingFang SC","Microsoft YaHei",system-ui,sans-serif';
      ctx.fillText(f2.text, f2.x, f2.y);
    }
    ctx.restore();
  }

  function draw(ctx, S, tSec, dt) {
    var V = (S && S.theme) || cfg.VIS;
    ensureGrads(ctx, V);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    drawEmbers(ctx, dt);

    if (S && S.shake) { ctx.save(); S.shake.apply(ctx); }

    var world = S && S.state !== 'menu' && S.cam;
    if (world) {
      ctx.save();
      ctx.translate(Math.round(W / 2 - S.cam.x), Math.round(H / 2 - S.cam.y));
      drawWorld(ctx, S, V, tSec, dt);
      ctx.restore();
    }

    if (S && S.shake) ctx.restore();

    if (S && S.state !== 'menu') {
      if (S.hitFlash > 0) {
        ctx.save();
        ctx.fillStyle = 'rgba(255,60,40,' + (S.hitFlash * 0.42).toFixed(3) + ')';
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
      if (S.flash > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = rgba(V.warm, S.flash * 0.16);
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
      if (S.downedT > 0) {
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,' + (S.downedT * 0.5).toFixed(3) + ')';
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
      if (S.ult.active) {
        ctx.save();
        var pulse = 0.10 + 0.06 * Math.sin(tSec * 8);
        var ug = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.max(W, H) * 0.72);
        ug.addColorStop(0, rgba(V.warm, 0));
        ug.addColorStop(1, rgba(V.warm, pulse));
        ctx.fillStyle = ug;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
      ctx.fillStyle = vigGrad;
      ctx.fillRect(0, 0, W, H);
      drawBossBar(ctx, S, V);
      drawMinimap(ctx, S, V);
      drawJoystick(ctx);
    } else {
      ctx.fillStyle = vigGrad;
      ctx.fillRect(0, 0, W, H);
    }
  }

  EK.render = { draw: draw, resize: resize, glow: glow, drawMonster: drawMonster, drawItemIcon: drawItemIcon };
})(typeof window !== 'undefined' ? window : this);
