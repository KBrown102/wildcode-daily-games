// 320-wardspin · 渲染层（Canvas 画游戏世界，逻辑坐标 600×600，由 ui.js 做缩放变换）
(function (global) {
  'use strict';
  var TAU = Math.PI * 2;

  var COL = {
    bg0: '#0c2533', bg1: '#06141d',
    ring: 'rgba(126,196,190,0.10)',
    star: 'rgba(206,232,224,0.55)',
    core: '#5fb8a6', coreHi: '#9fe6d6', coreLo: '#2c6b62',
    shield: '#7fe3ff', shieldHi: '#d6f6ff',
    proj: '#d9533b', projHi: '#ff8a6c',
    energy: '#e8b54a'
  };

  var bg = null, stars = null;

  function init(W, H) {
    bg = document.createElement('canvas');
    bg.width = W; bg.height = H;
    var c = bg.getContext('2d');
    var g = c.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, W * 0.62);
    g.addColorStop(0, COL.bg0); g.addColorStop(1, COL.bg1);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // 噪点星场（确定性）
    var seed = 1234, rng = function () { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    stars = [];
    for (var i = 0; i < 70; i++) {
      var a = rng() * TAU, rad = 60 + rng() * (W * 0.46);
      stars.push({ x: W / 2 + Math.cos(a) * rad, y: H / 2 + Math.sin(a) * rad, r: 0.6 + rng() * 1.6, a: 0.2 + rng() * 0.5 });
    }
    for (var j = 0; j < stars.length; j++) {
      var s = stars[j];
      c.globalAlpha = s.a; c.fillStyle = COL.star;
      c.beginPath(); c.arc(s.x, s.y, s.r, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
  }

  function glow(ctx, x, y, r, color, a) {
    var g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = a; ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
  }

  function draw(ctx, st, now) {
    var W = 600, H = 600, cx = 300, cy = 300;
    var R2 = 288, R1 = 150, coreR = 44;
    ctx.clearRect(0, 0, W, H);
    if (bg) ctx.drawImage(bg, 0, 0);

    // 引导环
    ctx.strokeStyle = COL.ring; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, R2, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, R1, 0, TAU); ctx.stroke();

    // 弹道预警（朱柿，越近越亮）
    for (var i = 0; i < st.projectiles.length; i++) {
      var p = st.projectiles[i];
      if (p.dead || p.deflected) continue;
      var prox = Math.max(0, Math.min(1, (R2 - p.r) / (R2 - R1)));
      ctx.globalAlpha = 0.08 + prox * 0.30;
      ctx.strokeStyle = COL.proj; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(p.ang) * R2, cy + Math.sin(p.ang) * R2);
      ctx.lineTo(cx + Math.cos(p.ang) * coreR, cy + Math.sin(p.ang) * coreR);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 弹丸
    for (var k = 0; k < st.projectiles.length; k++) {
      var q = st.projectiles[k];
      if (q.dead) continue;
      var x = cx + Math.cos(q.ang) * q.r, y = cy + Math.sin(q.ang) * q.r;
      var a = q.deflected ? 0.35 : 1;
      glow(ctx, x, y, 16, q.deflected ? 'rgba(255,138,108,0.5)' : 'rgba(217,83,59,0.55)', a);
      ctx.globalAlpha = a; ctx.fillStyle = q.deflected ? COL.projHi : COL.proj;
      ctx.beginPath(); ctx.arc(x, y, 9, 0, TAU); ctx.fill();
      if (q.flash > 0) {
        ctx.globalAlpha = q.flash * 3; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(x, y, 13 + (0.28 - q.flash) * 60, 0, TAU); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // 能量环（缃色，绕核心）
    if (st.energy > 0) {
      var ea = (st.energy / 100) * TAU;
      var pulse = st.energy >= 100 ? (0.5 + 0.5 * Math.sin(now / 120)) : 1;
      ctx.strokeStyle = COL.energy; ctx.globalAlpha = 0.9 * pulse; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(cx, cy, coreR + 12, -Math.PI / 2, -Math.PI / 2 + ea); ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // 护盾弧（青白，发光）
    var half = (st.level.shieldW * Math.PI / 180) / 2;
    glow(ctx, cx + Math.cos(st.shieldAng) * R1, cy + Math.sin(st.shieldAng) * R1, 60, 'rgba(127,227,255,0.45)', 1);
    ctx.strokeStyle = COL.shield; ctx.lineWidth = 12; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy, R1, st.shieldAng - half, st.shieldAng + half); ctx.stroke();
    ctx.strokeStyle = COL.shieldHi; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy, R1, st.shieldAng - half, st.shieldAng + half); ctx.stroke();
    ctx.lineCap = 'butt';

    // 核心（玉青）
    glow(ctx, cx, cy, coreR + 26, 'rgba(95,184,166,0.40)', 1);
    ctx.fillStyle = COL.core; ctx.beginPath(); ctx.arc(cx, cy, coreR, 0, TAU); ctx.fill();
    ctx.fillStyle = COL.coreHi; ctx.beginPath(); ctx.arc(cx, cy, coreR * 0.55, 0, TAU); ctx.fill();

    // 护盾值弧（核心外，受损变红）
    var frac = st.integrity / st.maxIntegrity;
    ctx.strokeStyle = frac > 0.34 ? COL.coreHi : COL.proj; ctx.globalAlpha = 0.95; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(cx, cy, coreR + 4, -Math.PI / 2, -Math.PI / 2 + frac * TAU); ctx.stroke();
    ctx.globalAlpha = 1;
  }

  global.Render320 = { init: init, draw: draw };
})(typeof window !== 'undefined' ? window : globalThis);
