// 319-carslide · 渲染层（纯绘制，无状态修改）
(function (global) {
  'use strict';
  var N = 6;

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // 计算车的像素矩形（支持分数 dragPos）
  function carRect(S, car, dragPos) {
    var cell = S / N;
    var c = (car.o === 'h') ? (dragPos == null ? car.c : dragPos) : car.c;
    var r = (car.o === 'v') ? (dragPos == null ? car.r : dragPos) : car.r;
    var x = c * cell, y = r * cell;
    var w = (car.o === 'h') ? car.len * cell : cell;
    var h = (car.o === 'v') ? car.len * cell : cell;
    return { x: x, y: y, w: w, h: h };
  }

  function draw(ctx, S, st, drag, t) {
    var cell = S / N;
    ctx.clearRect(0, 0, S, S);

    // 底板
    ctx.fillStyle = '#F3EEE4';
    roundRect(ctx, 0, 0, S, S, cell * 0.5); ctx.fill();

    // 出口（右侧 exitRow 缺口 + 箭头）
    var er = st.exitRow;
    var exY = er * cell, exH = cell;
    var grd = ctx.createLinearGradient(S - cell * 1.4, 0, S, 0);
    grd.addColorStop(0, 'rgba(196,82,59,0.0)');
    grd.addColorStop(1, 'rgba(196,82,59,0.22)');
    ctx.fillStyle = grd;
    ctx.fillRect(S - cell * 1.4, exY, cell * 1.4, exH);
    ctx.strokeStyle = 'rgba(196,82,59,0.85)';
    ctx.lineWidth = Math.max(3, cell * 0.10);
    ctx.lineCap = 'round';
    var ax = S - cell * 0.55, am = exY + exH / 2;
    ctx.beginPath();
    ctx.moveTo(ax - cell * 0.28, am - cell * 0.22);
    ctx.lineTo(ax + cell * 0.02, am);
    ctx.lineTo(ax - cell * 0.28, am + cell * 0.22);
    ctx.stroke();

    // 网格线
    ctx.strokeStyle = 'rgba(60,50,40,0.08)';
    ctx.lineWidth = 1;
    for (var i = 1; i < N; i++) {
      ctx.beginPath(); ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, S); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * cell); ctx.lineTo(S, i * cell); ctx.stroke();
    }

    // 车
    for (var k = 0; k < st.cars.length; k++) {
      var car = st.cars[k];
      var isDrag = drag && drag.idx === k;
      var dp = isDrag ? drag.pos : null;
      var rc = carRect(S, car, dp);
      var pad = cell * 0.10;
      var x = rc.x + pad, y = rc.y + pad, w = rc.w - pad * 2, h = rc.h - pad * 2;
      ctx.save();
      if (isDrag) { ctx.shadowColor = 'rgba(40,30,20,0.28)'; ctx.shadowBlur = cell * 0.35; ctx.shadowOffsetY = cell * 0.10; }
      var grad = ctx.createLinearGradient(x, y, x, y + h);
      grad.addColorStop(0, lighten(car.col, 22));
      grad.addColorStop(1, car.col);
      ctx.fillStyle = grad;
      roundRect(ctx, x, y, w, h, Math.min(w, h) * 0.22); ctx.fill();
      ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
      // 内描边
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = Math.max(1.5, cell * 0.04);
      roundRect(ctx, x + 1, y + 1, w - 2, h - 2, Math.min(w, h) * 0.20); ctx.stroke();
      // 方向提示小凹点
      ctx.fillStyle = 'rgba(255,255,255,0.30)';
      var cxp = x + w / 2, cyp = y + h / 2;
      var dx = car.o === 'h' ? w * 0.16 : 0, dy = car.o === 'v' ? h * 0.16 : 0;
      ctx.beginPath(); ctx.arc(cxp - dx, cyp - dy, Math.max(2, cell * 0.05), 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(cxp + dx, cyp + dy, Math.max(2, cell * 0.05), 0, 7); ctx.fill();
      ctx.restore();
    }
  }

  function lighten(hex, amt) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var r = parseInt(h.substr(0, 2), 16), g = parseInt(h.substr(2, 2), 16), b = parseInt(h.substr(4, 2), 16);
    r = Math.min(255, r + amt); g = Math.min(255, g + amt); b = Math.min(255, b + amt);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  var API = { draw: draw, carRect: carRect, roundRect: roundRect, N: N };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  global.Render319 = API;
})(typeof window !== 'undefined' ? window : globalThis);
