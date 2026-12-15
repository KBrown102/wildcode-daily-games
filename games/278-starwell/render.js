/*
 * 278-starwell · render.js — Canvas 2D 渲染层
 * 世界是「画」出来的用 Canvas：夜空、星井(黑洞星)、五音星点、光晕粒子。
 * 界面是「排」出来的用 DOM（见 index.html 毛玻璃 HUD）。
 */
(function (g) {
  'use strict';

  var canvas = null, ctx = null, W = 0, H = 0, dpr = 1;
  var bgStars = [];           // 背景星点（归一化坐标）
  var ripples = [];           // 命中波纹（星井处）
  var sparks = [];            // 命中星爆
  var drift = [];             // 漏接星点飘散
  var wellGlow = 0;           // 星井受击辉光（衰减）
  var ringPulse = 0;          // 共鸣环脉冲
  var rot = 0;                // 星井旋转角
  var TONES = g.STARWELL_TONES || [];
  var _gradW = -1, _gradH = -1, _gradBg = null, _gradCore = null; // 静态渐变缓存（随尺寸失效）

  function init(cv) {
    canvas = cv; ctx = cv.getContext('2d');
    genBg();
  }

  function genBg() {
    bgStars = [];
    var n = 90;
    for (var i = 0; i < n; i++) {
      bgStars.push({
        x: Math.random(), y: Math.random(),
        r: Math.random() * 1.3 + 0.3,
        tw: Math.random() * Math.PI * 2,
        sp: Math.random() * 1.5 + 0.4
      });
    }
  }

  function resize(w, h, ratio) {
    W = w; H = h; dpr = ratio || 1;
    _gradW = -1; _gradH = -1; // 尺寸变化，失效静态渐变缓存
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function geom() {
    var cx = W / 2, cy = H * 0.44;
    var m = Math.min(W, H);
    return { cx: cx, cy: cy, spawnR: m * 0.46, ringR: m * 0.165, wellR: m * 0.10, m: m };
  }

  function posAt(angle, prog, G) {
    var p = Math.max(0, Math.min(1.4, prog));
    var r;
    if (p <= 1) r = G.spawnR + (G.ringR - G.spawnR) * p;
    else r = G.ringR - (p - 1) * (G.spawnR - G.ringR) * 0.55;
    return { x: G.cx + Math.cos(angle) * r, y: G.cy + Math.sin(angle) * r };
  }

  // —— 事件 → 粒子 ——
  function onEvent(ev) {
    var G = geom();
    if (ev.type === 'hit') {
      var t = TONES[ev.tone] || { color: '#fff', rgb: [255, 255, 255] };
      wellGlow = Math.min(1.4, wellGlow + 0.5);
      ringPulse = 1;
      ripples.push({ x: G.cx, y: G.cy, r: G.wellR * 0.6, maxR: G.m * 0.5, a: 0.9, col: t.rgb });
      // 星爆在共鸣环处（该星当时位置≈环上）
      var sp = posAt(ev.angle, 1, G);
      var cnt = ev.quality === 'PERFECT' ? 14 : 9;
      for (var i = 0; i < cnt; i++) {
        var a = Math.random() * Math.PI * 2, sp2 = Math.random() * 2.4 + 1.2;
        sparks.push({ x: sp.x, y: sp.y, vx: Math.cos(a) * sp2, vy: Math.sin(a) * sp2,
          life: 1, col: t.rgb });
      }
    } else if (ev.type === 'miss') {
      var G2 = G, t2 = TONES[ev.tone] || { rgb: [200, 200, 220] };
      var sp2pos = posAt(ev.angle, 1.05, G2);
      drift.push({ x: sp2pos.x, y: sp2pos.y, vx: Math.cos(ev.angle) * 0.4,
        vy: Math.sin(ev.angle) * 0.4 - 0.3, life: 1, col: t2.rgb });
    } else if (ev.type === 'tap-empty') {
      ringPulse = Math.max(ringPulse, 0.4);
    }
  }

  function draw(state, dt) {
    if (!ctx) return;
    rot += dt * 0.25;
    wellGlow = Math.max(0, wellGlow - dt * 1.6);
    ringPulse = Math.max(0, ringPulse - dt * 2.4);
    var G = geom();

    // 背景：深靛留白夜空（静态渐变缓存）
    if (_gradW !== W || _gradH !== H) {
      _gradBg = ctx.createRadialGradient(G.cx, G.cy, G.m * 0.05, G.cx, G.cy, Math.max(W, H) * 0.75);
      _gradBg.addColorStop(0, '#1b2540');
      _gradBg.addColorStop(0.5, '#141a2e');
      _gradBg.addColorStop(1, '#0c1020');
      _gradCore = ctx.createRadialGradient(G.cx, G.cy, 0, G.cx, G.cy, G.wellR * 1.7);
      _gradCore.addColorStop(0, '#05060c');
      _gradCore.addColorStop(0.55, 'rgba(8,10,20,0.92)');
      _gradCore.addColorStop(1, 'rgba(8,10,20,0)');
      _gradW = W; _gradH = H;
    }
    ctx.fillStyle = _gradBg;
    ctx.fillRect(0, 0, W, H);

    // 背景星点呼吸
    for (var i = 0; i < bgStars.length; i++) {
      var b = bgStars[i];
      var tw = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(state.time * b.sp + b.tw));
      ctx.globalAlpha = tw * 0.7;
      ctx.fillStyle = '#cdd8f0';
      ctx.beginPath();
      ctx.arc(b.x * W, b.y * H, b.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    drawWell(state, G);
    drawRing(G);

    // 星点
    var playing = state.status === 'playing' || state.status === 'over';
    for (var s = 0; s < state.stars.length; s++) {
      var st = state.stars[s];
      var t = TONES[st.tone] || { color: '#fff', rgb: [255, 255, 255] };
      if (st.hit) {
        // 命中后快速吸入星井
        var hp = Math.max(0, 1 - (state.time - st.beatTime) / 0.5);
        var pp = posAt(st.angle, 1 + (1 - hp) * 0.9, G);
        glowDot(pp.x, pp.y, G.m * 0.018 * hp, t.rgb, hp);
      } else if (st.missed) {
        // 漏接：轻化飘散（不刺眼）
        glowDot(posAt(st.angle, 1.05, G).x, posAt(st.angle, 1.05, G).y, G.m * 0.012, t.rgb, 0.35);
      } else {
        var pos = posAt(st.angle, st.prog, G);
        // 拖尾
        for (var k = 1; k <= 3; k++) {
          var tp = posAt(st.angle, st.prog - k * 0.05, G);
          glowDot(tp.x, tp.y, G.m * 0.013 * (1 - k * 0.22), t.rgb, 0.28 * (1 - k * 0.25));
        }
        // 本体
        var near = Math.abs(state.time - st.beatTime) <= 0.19;
        glowDot(pos.x, pos.y, G.m * 0.02, t.rgb, near ? 1 : 0.85);
      }
    }

    // 漏接飘散粒子
    for (var d = drift.length - 1; d >= 0; d--) {
      var dr = drift[d];
      dr.x += dr.vx; dr.y += dr.vy; dr.life -= dt * 0.8;
      glowDot(dr.x, dr.y, G.m * 0.011, dr.col, Math.max(0, dr.life) * 0.5);
      if (dr.life <= 0) drift.splice(d, 1);
    }

    // 命中星爆
    for (var p = sparks.length - 1; p >= 0; p--) {
      var sp = sparks[p];
      sp.x += sp.vx; sp.y += sp.vy; sp.vx *= 0.94; sp.vy *= 0.94; sp.life -= dt * 1.8;
      glowDot(sp.x, sp.y, G.m * 0.009, sp.col, Math.max(0, sp.life));
      if (sp.life <= 0) sparks.splice(p, 1);
    }

    // 命中波纹
    for (var r = ripples.length - 1; r >= 0; r--) {
      var rp = ripples[r];
      rp.r += (rp.maxR - rp.r) * dt * 2.2; rp.a -= dt * 1.3;
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(' + rp.col[0] + ',' + rp.col[1] + ',' + rp.col[2] + ',' +
        Math.max(0, rp.a) + ')';
      ctx.lineWidth = 2;
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.stroke();
      if (rp.a <= 0) ripples.splice(r, 1);
    }
  }

  function glowDot(x, y, r, rgb, a) {
    if (r <= 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var grd = ctx.createRadialGradient(x, y, 0, x, y, r * 2.6);
    grd.addColorStop(0, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + (0.95 * a) + ')');
    grd.addColorStop(0.4, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + (0.5 * a) + ')');
    grd.addColorStop(1, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0)');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(x, y, r * 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawWell(state, G) {
    var res = state.resonance || 0;
    var bright = 0.32 + res * 0.5 + wellGlow * 0.25;
    // 暗核（静态渐变缓存）
    ctx.fillStyle = _gradCore;
    ctx.beginPath();
    ctx.arc(G.cx, G.cy, G.wellR * 1.7, 0, Math.PI * 2);
    ctx.fill();

    // 吸积光环（旋转，亮度随共鸣）
    ctx.save();
    ctx.translate(G.cx, G.cy);
    ctx.rotate(rot);
    ctx.globalCompositeOperation = 'lighter';
    var arcs = 3;
    for (var i = 0; i < arcs; i++) {
      var rr = G.wellR * (1.0 + i * 0.12);
      var a0 = (i / arcs) * Math.PI * 2;
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(' + (180 + i * 20) + ',' + (200) + ',' + (255) + ',' +
        (bright * (0.5 - i * 0.1)) + ')';
      ctx.lineWidth = 2.2 - i * 0.4;
      ctx.arc(0, 0, rr, a0, a0 + Math.PI * 1.3);
      ctx.stroke();
    }
    ctx.restore();

    // 受击辉光
    if (wellGlow > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var gg = ctx.createRadialGradient(G.cx, G.cy, 0, G.cx, G.cy, G.wellR * (1.6 + wellGlow));
      gg.addColorStop(0, 'rgba(220,230,255,' + (0.5 * wellGlow) + ')');
      gg.addColorStop(1, 'rgba(220,230,255,0)');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(G.cx, G.cy, G.wellR * (1.6 + wellGlow), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawRing(G) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var pulse = ringPulse;
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(200,215,255,' + (0.16 + pulse * 0.3) + ')';
    ctx.lineWidth = 1.5 + pulse * 2;
    ctx.arc(G.cx, G.cy, G.ringR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  g.StarwellRender = { init: init, resize: resize, draw: draw, onEvent: onEvent, geom: geom };
})(typeof globalThis !== 'undefined' ? globalThis : this);
