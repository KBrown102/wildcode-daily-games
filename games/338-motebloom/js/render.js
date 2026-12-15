/*
 * 338-motebloom · 拾光 · 一脉生 — 渲染层（Canvas 2D）
 * 暗场留白(HIROSTOPTIME) × 朱柿唯一暖点：空夜 + 青灰光尘，中央种子由青灰渐变为朱柿暖花。
 * 自带轻量粒子系统，由 game 的 fx 事件驱动（接取迸光、绽放撒花）。
 */
(function (global) {
  'use strict';
  var parts = [];
  var W = 820, H = 560;

  function rand(a, b) { return a + Math.random() * (b - a); }

  // #RRGGBB + alpha -> rgba()
  function withA(hex, a) {
    hex = hex.replace('#', '');
    var r = parseInt(hex.substr(0, 2), 16);
    var g = parseInt(hex.substr(2, 2), 16);
    var b = parseInt(hex.substr(4, 2), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }

  function spawnCatch(x, y, gold) {
    var n = gold ? 16 : 9;
    for (var i = 0; i < n; i++) {
      var a = rand(0, 6.2832), sp = rand(40, 160);
      parts.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0.6, max: 0.6, r: gold ? 3 : 2,
        c: gold ? '#E8C36B' : '#a9cfe8'
      });
    }
  }
  function spawnEvolve(cx, cy, stage) {
    for (var i = 0; i < 30; i++) {
      var a = rand(0, 6.2832), sp = rand(60, 190);
      parts.push({
        x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 1.0, max: 1.0, r: 3, c: stage >= 4 ? '#C4553B' : '#D9A441'
      });
    }
  }

  function consume(s) {
    for (var i = 0; i < s.fx.length; i++) {
      var f = s.fx[i];
      if (f.type === 'catch') spawnCatch(f.x, f.y, f.gold);
      else if (f.type === 'evolve') spawnEvolve(s.W / 2, s.H / 2, f.stage);
    }
    s.fx.length = 0;
  }

  function update(dt) {
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.94; p.vy *= 0.94;
      p.life -= dt;
    }
    parts = parts.filter(function (p) { return p.life > 0; });
  }

  function drawBloom(ctx, cx, cy, stage, t) {
    var breath = 1 + Math.sin(t * 1.4) * 0.04;
    var R = (14 + stage * 9) * breath;
    var warm = stage >= 3 ? '196,85,59' : '217,164,65';
    var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 2.6);
    g.addColorStop(0, 'rgba(' + warm + ',0.55)');
    g.addColorStop(1, 'rgba(' + warm + ',0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, R * 2.6, 0, 6.2832); ctx.fill();

    var petals = 5 + stage; // 越成长花瓣越多
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * 0.25);
    var col = stage >= 4 ? '#C4553B' : (stage >= 2 ? '#D9A441' : '#9fb6c9');
    for (var i = 0; i < petals; i++) {
      ctx.rotate(6.2832 / petals);
      ctx.beginPath();
      ctx.fillStyle = col;
      ctx.ellipse(0, -R * 0.82, R * 0.42, R * 0.95, 0, 0, 6.2832);
      ctx.fill();
    }
    ctx.restore();

    ctx.fillStyle = '#F0D79A';
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.34, 0, 6.2832); ctx.fill();
  }

  function draw(ctx, s) {
    W = s.W; H = s.H;
    var cx = W / 2, cy = H / 2;

    // 背景：暗场竖向渐变
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0c0e14');
    bg.addColorStop(1, '#14161f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 中央绽放
    drawBloom(ctx, cx, cy, s.stage, s.t);

    // 光尘
    for (var i = 0; i < s.motes.length; i++) {
      var m = s.motes[i];
      var a = Math.min(1, m.life / 1.8);
      var col = m.gold ? '#E8C36B' : '#9fc3e0';
      var halo = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 3);
      halo.addColorStop(0, withA(col, 0.9 * a));
      halo.addColorStop(1, withA(col, 0));
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r * 3, 0, 6.2832); ctx.fill();
      ctx.fillStyle = withA('#ffffff', 0.9 * a);
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r * 0.5, 0, 6.2832); ctx.fill();
    }

    // 光皿（软环 + 柔光）
    var v = s.vessel;
    var vg = ctx.createRadialGradient(v.x, v.y, 0, v.x, v.y, 40);
    vg.addColorStop(0, 'rgba(240,215,154,0.10)');
    vg.addColorStop(1, 'rgba(240,215,154,0)');
    ctx.fillStyle = vg;
    ctx.beginPath(); ctx.arc(v.x, v.y, 40, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = 'rgba(240,215,154,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(v.x, v.y, 40, 0, 6.2832); ctx.stroke();

    // 粒子
    for (var k = 0; k < parts.length; k++) {
      var p = parts[k];
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  global.Render338 = {
    consume: consume, update: update, draw: draw,
    reset: function () { parts = []; },
    count: function () { return parts.length; }
  };
})(typeof window !== 'undefined' ? window : this);
