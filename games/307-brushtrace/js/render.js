/* SC307R — 临帖 · 一笔  渲染层（Canvas2D）
 * 宣纸册页 × 留白：朱柿引导笔迹淡淡铺底，墨色随你落笔一笔笔显出来；
 * 当前落点用缃色暖环标出 + 虚线容差圈，把「下一笔该停哪」画给你看。
 */
(function (root) {
  'use strict';
  var G = root.SC307;

  var C = {
    paper: '#EFE7D6', paper2: '#E6DCC6', paper3: '#F4EEE1',
    ink: '#3B4350', ink2: '#59616E', ink3: '#8A8F98',
    frame: '#B7AD97', grid: 'rgba(150,140,116,0.18)',
    vermilion: '#C4553B', vermilionLt: '#D9705A',
    gold: '#E0B04B', goldLt: '#F2CC62'
  };

  var W = G.W, H = G.H;
  var bg = null, bgOK = false;
  var motes = [], parts = [];

  function rnd(a, b) { return a + Math.random() * (b - a); }

  // ── 背景一次烘焙：宣纸渐变 + 册页框 + 竖向界格 + 颗粒 + 暗角 ────────
  function bake() {
    bg = document.createElement('canvas');
    bg.width = W; bg.height = H;
    var c = bg.getContext('2d');

    var g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, C.paper3); g.addColorStop(0.55, C.paper); g.addColorStop(1, C.paper2);
    c.fillStyle = g; c.fillRect(0, 0, W, H);

    // 册页外框（双线，像临帖的纸边）
    c.strokeStyle = C.frame; c.lineWidth = 2.2;
    c.strokeRect(40, 44, W - 80, H - 88);
    c.strokeStyle = 'rgba(150,140,116,0.5)'; c.lineWidth = 1;
    c.strokeRect(47, 51, W - 94, H - 102);

    // 竖向界格（淡淡几道，提示字的位置）
    c.strokeStyle = C.grid; c.lineWidth = 1;
    for (var x = 200; x < W - 60; x += 160) {
      c.beginPath(); c.moveTo(x, 60); c.lineTo(x, H - 60); c.stroke();
    }

    // 颗粒
    c.globalAlpha = 0.05;
    for (var p = 0; p < 2600; p++) {
      c.fillStyle = (p & 3) === 0 ? '#8A7F66' : '#4A4635';
      c.fillRect(Math.random() * W, Math.random() * H, 1, 1);
    }
    c.globalAlpha = 1;

    // 四边软暗角
    var vg = c.createRadialGradient(W * 0.5, H * 0.47, H * 0.34, W * 0.5, H * 0.47, H * 0.95);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(60,52,36,0.18)');
    c.fillStyle = vg; c.fillRect(0, 0, W, H);

    bgOK = true;
  }

  function initFx() {
    motes.length = 0;
    for (var i = 0; i < 26; i++) motes.push({ x: Math.random() * W, y: Math.random() * H, r: rnd(0.6, 1.8), a: rnd(0.05, 0.16), ph: Math.random() * 6.28, s: rnd(0.3, 0.8) });
  }
  function resetFx() { parts.length = 0; }

  function burst(x, y) {
    for (var i = 0; i < 16; i++) parts.push({ x: x, y: y, vx: rnd(-50, 50), vy: rnd(-90, -20), a: 1, r: rnd(1.2, 2.6), c: (i & 1) ? C.goldLt : C.vermilionLt, t: 0 });
  }

  // ── 笔迹 ────────────────────────────────────────────────────────────
  function drawStroke(c, s, active, R) {
    var pts = s.pts, i;
    // 引导（朱柿淡线，永远在底下）
    c.strokeStyle = 'rgba(196,85,59,0.15)'; c.lineWidth = 3.4;
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(pts[0].x, pts[0].y);
    for (i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
    c.stroke();
    // 墨（按每点 q 显出来）
    for (i = 0; i < pts.length - 1; i++) {
      var a = Math.min(1, pts[i].q);
      if (a > 0.02) {
        c.strokeStyle = 'rgba(59,67,80,' + (0.16 + 0.74 * a).toFixed(3) + ')';
        c.lineWidth = 3.0; c.lineCap = 'round';
        c.beginPath(); c.moveTo(pts[i].x, pts[i].y); c.lineTo(pts[i + 1].x, pts[i + 1].y); c.stroke();
      }
    }
    // 落点小墨点（让接头更连贯）
    for (i = 0; i < pts.length; i++) {
      var a2 = Math.min(1, pts[i].q);
      if (a2 > 0.02) {
        c.fillStyle = 'rgba(59,67,80,' + (0.2 + 0.7 * a2).toFixed(3) + ')';
        c.beginPath(); c.arc(pts[i].x, pts[i].y, 1.7, 0, 6.2832); c.fill();
      }
    }
    // 当前落点：缃色暖环 + 进度
    if (active && s.f < pts.length) {
      var p = pts[s.f];
      c.setLineDash([4, 5]); c.strokeStyle = 'rgba(196,85,59,0.32)'; c.lineWidth = 1.4;
      c.beginPath(); c.arc(p.x, p.y, R, 0, 6.2832); c.stroke();
      c.setLineDash([]);
      c.strokeStyle = 'rgba(224,176,75,0.9)'; c.lineWidth = 2;
      c.beginPath(); c.arc(p.x, p.y, 6, 0, 6.2832); c.stroke();
      c.strokeStyle = 'rgba(196,85,59,0.92)'; c.lineWidth = 2.4;
      c.beginPath(); c.arc(p.x, p.y, 12, -1.5708, -1.5708 + 6.2832 * Math.min(1, p.q)); c.stroke();
      // 下一个落点：淡淡提示
      if (s.f + 1 < pts.length) {
        var q = pts[s.f + 1];
        c.fillStyle = 'rgba(90,96,108,0.30)';
        c.beginPath(); c.arc(q.x, q.y, 2.4, 0, 6.2832); c.fill();
      }
    }
  }

  function drawBrush(c, st) {
    var b = st.brush, x = b.x, y = b.y;
    if (!b.down) {
      // 悬笔：一个淡圈提示可落
      c.strokeStyle = 'rgba(90,96,108,0.28)'; c.lineWidth = 1.3;
      c.beginPath(); c.arc(x, y, 7, 0, 6.2832); c.stroke();
      return;
    }
    var gl = c.createRadialGradient(x, y, 1, x, y, 13);
    gl.addColorStop(0, 'rgba(59,67,80,0.55)'); gl.addColorStop(1, 'rgba(59,67,80,0)');
    c.fillStyle = gl; c.beginPath(); c.arc(x, y, 13, 0, 6.2832); c.fill();
    c.fillStyle = C.ink;
    c.beginPath(); c.arc(x, y, 3.4, 0, 6.2832); c.fill();
  }

  function drawParts(c, dt) {
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i]; p.t += dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 60 * dt; p.a -= dt * 1.05;
      if (p.a <= 0) { parts.splice(i, 1); continue; }
      c.globalAlpha = Math.max(0, p.a);
      c.fillStyle = p.c;
      c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.2832); c.fill();
    }
    c.globalAlpha = 1;
  }

  function draw(c, st, dt) {
    if (!bgOK) { bake(); initFx(); }
    dt = (typeof dt === 'number' && isFinite(dt) && dt > 0) ? Math.min(dt, 0.05) : 1 / 60;

    c.drawImage(bg, 0, 0);
    // 浮尘
    for (var i = 0; i < motes.length; i++) {
      var m = motes[i]; m.ph += dt * m.s;
      c.fillStyle = 'rgba(140,132,116,' + (m.a * (0.6 + 0.4 * Math.sin(m.ph))).toFixed(3) + ')';
      c.beginPath(); c.arc(m.x, m.y + Math.sin(m.ph) * 4, m.r, 0, 6.2832); c.fill();
    }
    var act = G.activeStroke(st);
    for (var k = 0; k < st.strokes.length; k++) drawStroke(c, st.strokes[k], st.strokes[k] === act, st.lv.R);
    drawBrush(c, st);
    drawParts(c, dt);
  }

  function consume(st) {
    if (!st.events.length) return;
    for (var i = 0; i < st.events.length; i++) {
      if (st.events[i].k === 'stroke') burst(st.events[i].x, st.events[i].y);
    }
    st.events.length = 0;
  }

  root.SC307R = { draw: draw, consume: consume, resetFx: resetFx, initFx: initFx, C: C };
})(typeof globalThis !== 'undefined' ? globalThis : this);
