/* SC306R — 纸鸢 · 一线  渲染层（Canvas2D）
 * 极简冷峻白话诗 × 中国传统色：宣纸留白 + 淡墨远山 + 屋檐剪影，
 * 唯独纸鸢是朱柿、点亮的字条是缃色金 —— 满屏素纸上只有两个暖点。
 */
(function (root) {
  'use strict';
  var G = root.SC306;

  var C = {
    paper: '#EFE7D6', paper2: '#E6DCC6',
    ink: '#3B4350', ink2: '#59616E', ink3: '#8A8F98',
    mtFar: '#DAD6C8', mtNear: '#C7C3B4',
    eave: '#B0A695', eaveDark: '#948A79',
    ground: '#DCD3BE', groundLine: '#C3B9A2',
    vermilion: '#C4553B', vermilionLt: '#D9705A',
    gold: '#E0B04B', goldLt: '#F2CC62',
    indigo: '#2C3A57'
  };

  var W = G.W, H = G.H;
  var bg = null, bgCtx = null, bgOK = false;
  var streaks = [], motes = [], parts = [], ripples = [];
  var lastLit = 0;

  function rnd(a, b) { return a + Math.random() * (b - a); }

  // ── 背景一次烘焙（宣纸 + 颗粒 + 远山 + 屋檐 + 街面 + 暗角）──────────
  function bake() {
    bg = document.createElement('canvas');
    bg.width = W; bg.height = H;
    bgCtx = bg.getContext('2d');
    var c = bgCtx;

    var g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#F4EEE1'); g.addColorStop(0.55, C.paper); g.addColorStop(1, C.paper2);
    c.fillStyle = g; c.fillRect(0, 0, W, H);

    // 远山（两道淡墨）
    function ridge(yBase, amp, col, seed) {
      c.fillStyle = col; c.beginPath(); c.moveTo(-10, H);
      var s = seed;
      for (var x = -10; x <= W + 10; x += 14) {
        s = (s * 9301 + 49297) % 233280;
        var r = s / 233280;
        var y = yBase - Math.sin(x * 0.0062 + seed) * amp - r * amp * 0.55;
        c.lineTo(x, y);
      }
      c.lineTo(W + 10, H); c.closePath(); c.fill();
    }
    ridge(456, 26, C.mtFar, 7);
    ridge(492, 20, C.mtNear, 31);

    // 右侧屋檐剪影（几道斜檐 + 竹帘），淡一点，别抢纸鸢
    function eave(x, y, w, h) {
      c.fillStyle = C.eave;
      c.beginPath();
      c.moveTo(x, y + h); c.lineTo(x + w * 0.16, y); c.lineTo(x + w, y + h * 0.22);
      c.lineTo(x + w, y + h * 0.52); c.lineTo(x, y + h * 0.52); c.closePath(); c.fill();
      c.fillStyle = C.eaveDark;
      c.fillRect(x + w * 0.16, y + h * 0.02, w * 0.84, h * 0.10);
      c.fillRect(x, y + h * 0.52, w, h * 0.10);
    }
    eave(636, 70, 264, 62);
    eave(716, 132, 184, 52);
    eave(618, 190, 148, 46);
    // 檐下悬着的竹帘
    c.globalAlpha = 0.18; c.fillStyle = C.eaveDark;
    for (var i = 0; i < 22; i++) c.fillRect(644 + i * 11, 136, 2, rnd(14, 26));
    c.globalAlpha = 1;

    // 街面
    c.fillStyle = C.ground; c.fillRect(0, G.GROUND_Y, W, H - G.GROUND_Y);
    c.strokeStyle = C.groundLine; c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(0, G.GROUND_Y + 0.5); c.lineTo(W, G.GROUND_Y + 0.5); c.stroke();
    c.globalAlpha = 0.5;
    for (var k = 0; k < 16; k++) {
      var sx = k * 58 + 14;
      c.beginPath(); c.moveTo(sx, G.GROUND_Y + 4); c.lineTo(sx + 26, H); c.stroke();
    }
    c.globalAlpha = 1;

    // 颗粒
    c.globalAlpha = 0.055;
    for (var p = 0; p < 2600; p++) {
      c.fillStyle = (p & 3) === 0 ? '#8A7F66' : '#4A4635';
      c.fillRect(Math.random() * W, Math.random() * H, 1, 1);
    }
    c.globalAlpha = 1;

    // 四边软暗角
    var vg = c.createRadialGradient(W * 0.46, H * 0.44, H * 0.30, W * 0.46, H * 0.44, H * 0.92);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(60,52,36,0.20)');
    c.fillStyle = vg; c.fillRect(0, 0, W, H);

    bgOK = true;
  }

  function initFx() {
    streaks.length = 0; motes.length = 0;
    for (var i = 0; i < 30; i++) streaks.push({ x: Math.random() * W, y: Math.random() * (G.GROUND_Y - 40) + 20, l: rnd(18, 62), a: rnd(0.05, 0.16), s: rnd(0.5, 1.4) });
    for (var j = 0; j < 34; j++) motes.push({ x: Math.random() * W, y: Math.random() * (G.GROUND_Y - 30) + 12, r: rnd(0.8, 2.1), a: rnd(0.10, 0.30), ph: Math.random() * 6.28 });
  }

  function resetFx() { parts.length = 0; ripples.length = 0; lastLit = 0; }

  function burstLit(x, y) {
    for (var i = 0; i < 18; i++) parts.push({ x: x, y: y, vx: rnd(-48, 48), vy: rnd(-96, -22), a: 1, r: rnd(1.2, 2.8), c: (i & 1) ? C.goldLt : C.vermilionLt, t: 0 });
  }
  function burstTug(x, y) {
    for (var i = 0; i < 8; i++) parts.push({ x: x, y: y, vx: rnd(-30, 30), vy: rnd(-40, 20), a: 0.8, r: rnd(0.9, 1.8), c: C.ink2, t: 0 });
  }

  // ── 元件 ────────────────────────────────────────────────────────────
  function drawWind(c, st, dt) {
    var w = st.wind || 4, lv = st.lv;
    var vx = 20 + w * 26;
    c.lineCap = 'round';
    for (var i = 0; i < streaks.length; i++) {
      var s = streaks[i];
      s.x += vx * s.s * dt;
      if (s.x > W + 70) { s.x = -70; s.y = Math.random() * (G.GROUND_Y - 40) + 20; }
      var fade = 0.35 + 0.65 * Math.abs(Math.sin(st.t * 0.7 + s.y * 0.02));
      c.strokeStyle = 'rgba(120,128,140,' + (s.a * fade).toFixed(3) + ')';
      c.lineWidth = 1.1;
      c.beginPath(); c.moveTo(s.x, s.y); c.lineTo(s.x + s.l, s.y + 2); c.stroke();
    }
    // 纸屑：随风飘，一眼看出风大不大
    for (var j = 0; j < motes.length; j++) {
      var m = motes[j];
      m.x += vx * 0.55 * dt; m.ph += dt * 1.6;
      if (m.x > W + 12) { m.x = -12; m.y = Math.random() * (G.GROUND_Y - 30) + 12; }
      c.fillStyle = 'rgba(140,132,116,' + (m.a * (0.6 + 0.4 * Math.sin(m.ph))).toFixed(3) + ')';
      c.beginPath(); c.arc(m.x, m.y + Math.sin(m.ph) * 5, m.r, 0, 6.2832); c.fill();
    }
    void lv;
  }

  // 风轨弧 ——「这根线放这么长，风会把鸢扫过哪一段天空」
  // 这是本作最重要的可读性武器：把「还没发生的事」直接画在天空里
  function drawArc(c, st) {
    var lv = st.lv;
    var a0 = G.thFixed(st.L, lv.w0 - lv.gust, lv);
    var a1 = G.thFixed(st.L, lv.w0 + lv.gust, lv);
    if (a1 < a0) { var t = a0; a0 = a1; a1 = t; }
    c.save();
    // 扇形淡暖底：一眼看出「这根线能扫过哪一片」
    var gr = c.createRadialGradient(st.ax, G.A_Y, st.L * 0.62, st.ax, G.A_Y, st.L * 1.10);
    gr.addColorStop(0, 'rgba(224,176,75,0)');
    gr.addColorStop(0.72, 'rgba(224,176,75,0.055)');
    gr.addColorStop(1, 'rgba(224,176,75,0)');
    c.fillStyle = gr;
    c.beginPath(); c.moveTo(st.ax, G.A_Y);
    c.arc(st.ax, G.A_Y, st.L * 1.10, -a1, -a0); c.closePath(); c.fill();
    // 主弧
    c.setLineDash([7, 6]);
    c.strokeStyle = 'rgba(196,85,59,0.34)'; c.lineWidth = 1.6;
    c.beginPath(); c.arc(st.ax, G.A_Y, st.L, -a1, -a0); c.stroke();
    c.setLineDash([]);
    // 两端：风最弱 / 风最强时鸢会停在哪
    [a0, a1].forEach(function (ang, k) {
      var x = st.ax + st.L * Math.cos(ang), y = G.A_Y - st.L * Math.sin(ang);
      c.strokeStyle = 'rgba(196,85,59,0.42)'; c.lineWidth = 1.2;
      c.beginPath(); c.arc(x, y, 4.4, 0, 6.2832); c.stroke();
      c.fillStyle = 'rgba(120,112,96,0.55)';
      c.font = '10px system-ui,"PingFang SC",sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(k === 0 ? '风弱' : '风强', x + (k === 0 ? 16 : -20), y - 8);
    });
    // 当前风把鸢放在弧上的哪一点（空心十字）
    var ang = st.thEq;
    var nx = st.ax + st.L * Math.cos(ang), ny = G.A_Y - st.L * Math.sin(ang);
    c.strokeStyle = 'rgba(59,67,80,0.30)'; c.lineWidth = 1.1;
    c.beginPath(); c.moveTo(nx - 5, ny); c.lineTo(nx + 5, ny);
    c.moveTo(nx, ny - 5); c.lineTo(nx, ny + 5); c.stroke();
    c.restore();
  }

  function drawLamp(c, st, lp, char) {
    var lit = lp.lit;
    var dx = lp.x - st.ax, dy = G.A_Y - lp.y;
    var Lneed = Math.hypot(dx, dy);
    var canReach = Math.abs(Lneed - st.L) < 30 && Math.abs(lp.ax - st.ax) < 30;
    var x = lp.x, y = lp.y;

    // 从屋檐/空中垂下的细挂线
    c.strokeStyle = 'rgba(90,96,108,0.20)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(x, 0); c.lineTo(x, y - 11); c.stroke();

    if (lit) {
      var gl = c.createRadialGradient(x, y, 2, x, y, 34);
      gl.addColorStop(0, 'rgba(224,176,75,0.45)'); gl.addColorStop(1, 'rgba(224,176,75,0)');
      c.fillStyle = gl; c.beginPath(); c.arc(x, y, 34, 0, 6.2832); c.fill();
    }
    // 纸条本体
    var h = 22, w = 15;
    c.save();
    c.translate(x, y);
    c.rotate(Math.sin(st.t * 1.6 + lp.i) * 0.06);
    c.fillStyle = lit ? C.gold : (canReach ? '#4C5464' : C.ink);
    c.fillRect(-w / 2, -h / 2, w, h);
    c.fillStyle = lit ? C.goldLt : C.vermilion;
    c.fillRect(-w / 2, -h / 2, w, 3.2);
    c.fillStyle = lit ? '#6B5518' : 'rgba(239,231,214,0.82)';
    c.font = '600 11px "Songti SC","SimSun",serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(char || '', 0, 2);
    c.restore();

    // 含住进度环
    if (!lit && lp.e > 0.001) {
      c.strokeStyle = 'rgba(196,85,59,0.85)'; c.lineWidth = 2.6;
      c.beginPath(); c.arc(x, y, 21, -1.5708, -1.5708 + 6.2832 * lp.e); c.stroke();
    }
    if (!lit && canReach) {
      c.strokeStyle = 'rgba(196,85,59,0.30)'; c.lineWidth = 1.2;
      c.setLineDash([3, 4]);
      c.beginPath(); c.arc(x, y, 21, 0, 6.2832); c.stroke();
      c.setLineDash([]);
    }
    // 地面脚印刻度：这盏字条要站在哪儿放
    if (!lit) {
      var onSpot = Math.abs(st.ax - lp.ax) < 12;
      c.strokeStyle = onSpot ? 'rgba(196,85,59,0.55)' : 'rgba(90,96,108,0.22)';
      c.lineWidth = onSpot ? 2 : 1.2;
      c.beginPath(); c.moveTo(lp.ax - 7, G.GROUND_Y + 5); c.lineTo(lp.ax + 7, G.GROUND_Y + 5); c.stroke();
    }
  }

  function drawLine(c, st) {
    var x0 = st.ax, y0 = G.A_Y - 22;
    var x1 = st.kx, y1 = st.ky;
    var mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    var slack = Math.min(26, st.L * 0.055);
    c.strokeStyle = 'rgba(70,76,88,0.55)'; c.lineWidth = 1.15;
    c.beginPath(); c.moveTo(x0, y0);
    c.quadraticCurveTo(mx, my + slack, x1, y1); c.stroke();
    // 抖线的波：沿绳跑上去
    for (var i = ripples.length - 1; i >= 0; i--) {
      var rp = ripples[i]; rp.t += 0.045;
      if (rp.t > 1) { ripples.splice(i, 1); continue; }
      var tt = rp.t, it = 1 - tt;
      var px = it * it * x0 + 2 * it * tt * mx + tt * tt * x1;
      var py = it * it * y0 + 2 * it * tt * (my + slack) + tt * tt * y1;
      c.fillStyle = 'rgba(196,85,59,' + (0.85 * (1 - tt)).toFixed(3) + ')';
      c.beginPath(); c.arc(px, py, 2.6, 0, 6.2832); c.fill();
    }
  }

  function drawKite(c, st) {
    var x = st.kx, y = st.ky;
    // 朝向：沿线的切向略微倾斜
    var ang = -st.th * 0.55 + 0.25 + Math.sin(st.t * 3.1) * 0.05;
    c.save();
    c.translate(x, y); c.rotate(ang);
    // 菱形纸鸢（朱柿）
    c.fillStyle = C.vermilion;
    c.beginPath();
    c.moveTo(0, -15); c.lineTo(11, 0); c.lineTo(0, 16); c.lineTo(-11, 0); c.closePath();
    c.fill();
    c.strokeStyle = 'rgba(60,40,30,0.35)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(0, -15); c.lineTo(0, 16); c.stroke();
    c.beginPath(); c.moveTo(-11, 0); c.lineTo(11, 0); c.stroke();
    // 尾巴：两片小纸
    c.fillStyle = C.vermilionLt;
    c.fillRect(-2, 16, 4, 9); c.fillRect(-2.5, 27, 5, 7);
    c.restore();
    // 光晕
    var gl = c.createRadialGradient(x, y, 3, x, y, 30);
    gl.addColorStop(0, 'rgba(196,85,59,0.24)'); gl.addColorStop(1, 'rgba(196,85,59,0)');
    c.fillStyle = gl; c.beginPath(); c.arc(x, y, 30, 0, 6.2832); c.fill();
  }

  function drawAnchor(c, st) {
    var x = st.ax, y = G.A_Y;
    // 落影
    c.fillStyle = 'rgba(70,64,50,0.16)';
    c.beginPath(); c.ellipse(x, y + 3, 15, 4.6, 0, 0, 6.2832); c.fill();
    c.fillStyle = C.ink;
    // 人：剪影，仰头
    c.beginPath(); c.arc(x, y - 47, 7.4, 0, 6.2832); c.fill();
    c.beginPath();
    c.moveTo(x - 6.4, y - 39); c.lineTo(x + 6.4, y - 39); c.lineTo(x + 5.4, y - 16); c.lineTo(x - 5.4, y - 16);
    c.closePath(); c.fill();
    c.beginPath(); c.moveTo(x - 7, y - 16); c.lineTo(x - 2.4, y); c.lineTo(x + 2.4, y); c.lineTo(x + 7, y - 16); c.closePath(); c.fill();
    // 仰起的臂（随仰角抬）
    c.strokeStyle = C.ink; c.lineWidth = 4.2; c.lineCap = 'round';
    var a = -st.th * 0.8 - 0.42;
    c.beginPath(); c.moveTo(x + 4, y - 33);
    c.lineTo(x + 4 + Math.cos(a) * 21, y - 33 + Math.sin(a) * 21); c.stroke();
    // 力竭：脚下画一圈虚线
    if (st.exh) {
      c.strokeStyle = 'rgba(196,85,59,0.72)'; c.lineWidth = 1.8; c.setLineDash([3, 3]);
      c.beginPath(); c.ellipse(x, y + 4, 20, 6.5, 0, 0, 6.2832); c.stroke(); c.setLineDash([]);
    }
  }

  // 风势预告：底部一条未来 6 秒的风曲线 + 当前游标（把「还没发生的事」画出来）
  function drawWindGauge(c, st) {
    var x0 = W - 268, x1 = W - 62, y0 = H - 42, hgt = 28;
    var lv = st.lv, span = 6;
    c.strokeStyle = 'rgba(90,96,108,0.28)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(x0, y0 - hgt); c.lineTo(x0, y0); c.lineTo(x1, y0); c.stroke();
    c.beginPath();
    for (var k = 0; k <= 60; k++) {
      var t = st.t + (k / 60) * span;
      var w = lv.w0 + lv.gust * Math.sin(2 * Math.PI * t / lv.tg) + lv.shear * (st.L * Math.sin(st.th)) / G.SHEAR_H;
      var px = x0 + (k / 60) * (x1 - x0);
      var py = y0 - G.clamp((w - (lv.w0 - lv.gust)) / (2 * lv.gust + 0.001), 0, 1) * hgt;
      if (k === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.strokeStyle = 'rgba(196,85,59,0.65)'; c.lineWidth = 1.7; c.stroke();
    // 当前游标
    var wNow = st.wind;
    var cy = y0 - G.clamp((wNow - (lv.w0 - lv.gust)) / (2 * lv.gust + 0.001), 0, 1) * hgt;
    c.fillStyle = C.vermilion;
    c.beginPath(); c.arc(x0, cy, 3.6, 0, 6.2832); c.fill();
    c.fillStyle = 'rgba(59,67,80,0.60)';
    c.font = '11px system-ui,"PingFang SC",sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle';
    c.fillText('风势 · 未来 ' + span + ' 秒', x0, y0 - hgt - 9);
    c.textAlign = 'right';
    c.fillStyle = 'rgba(196,85,59,0.85)';
    c.fillText(wNow.toFixed(1) + ' 级', x1, y0 - hgt - 9);
  }

  function drawParts(c, dt) {
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i]; p.t += dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 62 * dt; p.a -= dt * 1.1;
      if (p.a <= 0) { parts.splice(i, 1); continue; }
      c.globalAlpha = Math.max(0, p.a);
      c.fillStyle = p.c;
      c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.2832); c.fill();
    }
    c.globalAlpha = 1;
  }

  // ── 主入口 ──────────────────────────────────────────────────────────
  function draw(c, st, dt) {
    if (!bgOK) { bake(); initFx(); }
    dt = (typeof dt === 'number' && isFinite(dt) && dt > 0) ? Math.min(dt, 0.05) : 1 / 60;

    c.drawImage(bg, 0, 0);
    drawWind(c, st, dt);
    drawArc(c, st);

    var poem = st.lv.poem || '';
    for (var i = 0; i < st.lamps.length; i++) drawLamp(c, st, st.lamps[i], poem[i] || '');

    drawWindGauge(c, st);
    drawLine(c, st);
    drawAnchor(c, st);
    drawKite(c, st);
    drawParts(c, dt);
  }

  function consume(st) {
    if (!st.events.length) return;
    for (var i = 0; i < st.events.length; i++) {
      var e = st.events[i];
      if (e.k === 'lit') burstLit(e.x, e.y);
      else if (e.k === 'tug') { burstTug(e.x, e.y); ripples.push({ t: 0 }); }
    }
    st.events.length = 0;
  }

  root.SC306R = { draw: draw, consume: consume, resetFx: resetFx, initFx: initFx, C: C };
})(typeof globalThis !== 'undefined' ? globalThis : this);
