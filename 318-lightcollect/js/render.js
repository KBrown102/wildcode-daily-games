/* render.js — Canvas 绘制（夜空观测台）。不依赖 DOM 逻辑。 */
(function (global) {
  'use strict';
  var FIELD_W = 960, FIELD_H = 600;
  var COL = {
    skyTop: '#0a0f2e', skyBot: '#070a1c',
    star: 'rgba(220,230,255,', starTint: 'rgba(180,200,255,',
    obstacle: '#1a2147', obstacleHi: '#283165', obstacleEdge: '#0c1130',
    peg: '#5fb0e6', pegGlow: 'rgba(95,176,230,',
    mote: '#FFC56B', moteCore: '#FFF1CF', moteGlow: 'rgba(255,197,107,',
    launcher: '#FFB24D', launcherGlow: 'rgba(255,178,77,',
    ball: '#FFF1CF', ballGlow: 'rgba(255,197,107,',
    trail: 'rgba(255,197,107,', preview: 'rgba(180,200,255,', accent: '#FFC56B'
  };
  var cv, ctx, dpr = 1, st = null;
  var sc = 1, ox = 0, oy = 0;
  var fieldBg = null, bgKey = '';
  var aim = null;
  var parts = [];
  var last = 0;
  var flyMap = {};   // mote index -> {t0} 收集后的飞向收集器动画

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
    g.addColorStop(0, COL.skyTop); g.addColorStop(1, COL.skyBot);
    b.fillStyle = g; b.fillRect(0, 0, cw, ch);
    // 星点（一次烘焙）
    var n = Math.floor((FIELD_W * FIELD_H) / 2200);
    for (var i = 0; i < n; i++) {
      var rx = ox + Math.random() * FIELD_W * sc, ry = oy + Math.random() * FIELD_H * sc;
      var r = Math.random() * 1.3 + 0.3, a = Math.random() * 0.5 + 0.15;
      b.fillStyle = (Math.random() < 0.2 ? COL.starTint : COL.star) + a + ')';
      b.beginPath(); b.arc(rx, ry, r, 0, 7); b.fill();
    }
    // 几颗亮星带柔光
    for (var k = 0; k < 6; k++) {
      var lx = ox + (0.1 + Math.random() * 0.8) * FIELD_W * sc, ly = oy + (0.1 + Math.random() * 0.7) * FIELD_H * sc;
      var rg = b.createRadialGradient(lx, ly, 0, lx, ly, 9 * (sc > 0 ? sc : 1));
      rg.addColorStop(0, 'rgba(220,230,255,.5)'); rg.addColorStop(1, 'rgba(220,230,255,0)');
      b.fillStyle = rg; b.fillRect(lx - 12, ly - 12, 24, 24);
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

  function setLevel(s) { st = s; flyMap = {}; layout(); bakeField(cv ? cv.clientWidth : 960, cv ? cv.clientHeight : 600); }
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

  function easeOut(p) { return 1 - Math.pow(1 - p, 3); }

  function draw(now) {
    if (!st) return;
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    ctx.clearRect(0, 0, cv.clientWidth, cv.clientHeight);
    if (fieldBg) ctx.drawImage(fieldBg, 0, 0, cv.clientWidth, cv.clientHeight);

    // 障碍（暗岩剪影）
    for (var k = 0; k < st.obstacles.length; k++) {
      var o = st.obstacles[k];
      var x = ox + o.x * sc, y = oy + o.y * sc, ww = o.w * sc, hh = o.h * sc;
      ctx.fillStyle = 'rgba(0,0,0,.30)'; rr(x + 3, y + 5, ww, hh, 9); ctx.fill();
      rr(x, y, ww, hh, 9); ctx.fillStyle = COL.obstacle; ctx.fill();
      rr(x, y, ww, hh, 9); ctx.strokeStyle = COL.obstacleEdge; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = COL.obstacleHi; rr(x + ww * 0.14, y + hh * 0.08, ww * 0.7, Math.max(3, hh * 0.08), 4); ctx.fill();
    }

    // 反射柱（发光环）
    for (var j = 0; j < st.pegs.length; j++) {
      var p = st.pegs[j], px = ox + p.x * sc, py = oy + p.y * sc, pr = p.r * sc;
      var rg = ctx.createRadialGradient(px, py, pr * 0.2, px, py, pr * 1.7);
      rg.addColorStop(0, COL.pegGlow + '0.30)'); rg.addColorStop(1, COL.pegGlow + '0)');
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(px, py, pr * 1.7, 0, 7); ctx.fill();
      ctx.strokeStyle = COL.peg; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(px, py, pr, 0, 7); ctx.stroke();
      ctx.fillStyle = COL.pegGlow + '0.18)'; ctx.beginPath(); ctx.arc(px, py, pr, 0, 7); ctx.fill();
    }

    // 收集器（发射源）：暖琥珀环
    var lx = ox + st.launcher.x * sc, ly = oy + st.launcher.y * sc;
    var lp = 16 * sc;
    var lg = ctx.createRadialGradient(lx, ly, 1, lx, ly, lp * 2.2);
    lg.addColorStop(0, COL.launcherGlow + '0.55)'); lg.addColorStop(1, COL.launcherGlow + '0)');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lx, ly, lp * 2.2, 0, 7); ctx.fill();
    ctx.strokeStyle = COL.launcher; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(lx, ly, lp, 0, 7); ctx.stroke();
    ctx.fillStyle = COL.launcherGlow + '0.22)'; ctx.beginPath(); ctx.arc(lx, ly, lp, 0, 7); ctx.fill();

    // 光点（脉动宝石）+ 收集后飞向收集器
    var tsec = now / 1000;
    for (var mi = 0; mi < st.motes.length; mi++) {
      var m = st.motes[mi];
      var mx = ox + m.x * sc, my = oy + m.y * sc;
      if (m.collected) {
        if (!flyMap[mi]) flyMap[mi] = now;
        var prog = easeOut(Math.min(1, (now - flyMap[mi]) / 450));
        mx = ox + (m.x + (st.launcher.x - m.x) * prog) * sc;
        my = oy + (m.y + (st.launcher.y - m.y) * prog) * sc;
        if (prog < 1) {
          // 飞行残影
          var fr = 5 * sc * (1 - prog) + 1;
          ctx.fillStyle = COL.moteGlow + (0.55 * (1 - prog)) + ')';
          ctx.beginPath(); ctx.arc(mx, my, fr, 0, 7); ctx.fill();
        } else {
          // 已汇入收集器：小亮核
          ctx.fillStyle = COL.moteGlow + '0.9)';
          ctx.beginPath(); ctx.arc(mx, my, 3 * sc, 0, 7); ctx.fill();
        }
        continue;
      }
      var pulse = 0.5 + 0.5 * Math.sin(tsec * 2.2 + mi * 1.7);
      var baseR = (13) * sc;
      var g2 = ctx.createRadialGradient(mx, my, 1, mx, my, baseR * 2.0);
      g2.addColorStop(0, COL.moteGlow + (0.45 + 0.25 * pulse) + ')');
      g2.addColorStop(1, COL.moteGlow + '0)');
      ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(mx, my, baseR * 2.0, 0, 7); ctx.fill();
      // 玻璃质外圈
      ctx.strokeStyle = COL.mote; ctx.lineWidth = 1.6; ctx.globalAlpha = 0.65 + 0.35 * pulse;
      ctx.beginPath(); ctx.arc(mx, my, baseR * (0.62 + 0.10 * pulse), 0, 7); ctx.stroke();
      ctx.globalAlpha = 1;
      // 亮核
      ctx.fillStyle = COL.moteCore; ctx.beginPath(); ctx.arc(mx, my, baseR * 0.34, 0, 7); ctx.fill();
    }

    // 轨迹预览（揭示）
    if (aim && aim.points && aim.points.length > 1) {
      for (var p = 1; p < aim.points.length; p++) {
        var pp = aim.points[p];
        var a = 0.8 * (1 - p / aim.points.length) + 0.12;
        ctx.fillStyle = COL.preview + a + ')';
        ctx.beginPath(); ctx.arc(ox + pp.x * sc, oy + pp.y * sc, 2.6, 0, 7); ctx.fill();
      }
    }

    // 弹体（彗星 + 暖尾）
    var bx = ox + st.ball.x * sc, by = oy + st.ball.y * sc, br = 9 * sc;
    if (st.status === 'rolling') {
      var sp = Math.hypot(st.ball.vx, st.ball.vy);
      if (sp > 1) {
        var tl = Math.min(46, sp * 0.05) * sc;
        var tx = bx - st.ball.vx / sp * tl, ty = by - st.ball.vy / sp * tl;
        var tg = ctx.createLinearGradient(tx, ty, bx, by);
        tg.addColorStop(0, COL.trail + '0)'); tg.addColorStop(1, COL.trail + '0.6)');
        ctx.strokeStyle = tg; ctx.lineWidth = br * 1.1; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(bx, by); ctx.stroke();
      }
    }
    var bg = ctx.createRadialGradient(bx, by, 1, bx, by, br * 2.2);
    bg.addColorStop(0, COL.ballGlow + '0.6)'); bg.addColorStop(1, COL.ballGlow + '0)');
    ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(bx, by, br * 2.2, 0, 7); ctx.fill();
    ctx.fillStyle = COL.ball; ctx.beginPath(); ctx.arc(bx, by, br, 0, 7); ctx.fill();

    // 瞄准力度环
    if (aim && aim.active) {
      var pw = aim.power;
      var col = pw < 0.5 ? '#9fd0ff' : (pw < 0.8 ? '#FFD45E' : COL.accent);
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
  global.SC318_RENDER = {
    setup: setup, resize: resize, setLevel: setLevel, toWorld: toWorld, draw: draw, setAim: setAim, burst: burst
  };
})(typeof window !== 'undefined' ? window : this);
