/* render.js — Canvas 绘制（暖色锻造坊 · 像素风）。不依赖 DOM 逻辑。 */
(function (global) {
  'use strict';

  var TIER = [
    null,
    { name: '生矿', c: '#8d8378', hi: '#b3a99c' },
    { name: '铜锭', c: '#c07a3e', hi: '#e3a064' },
    { name: '银锭', c: '#cfd4da', hi: '#eef2f6' },
    { name: '金锭', c: '#e9b949', hi: '#ffe08a' },
    { name: '翡翠', c: '#5fbf7a', hi: '#8fe6a4' },
    { name: '秘蓝', c: '#4aa3d6', hi: '#86cdf0' },
    { name: '紫晶', c: '#a86fd0', hi: '#cda3ec' },
    { name: '炽金', c: '#ff7a3c', hi: '#ffb486' }
  ];

  var cv, ctx, dpr = 1;
  var st = null;
  var rects = [];      // 每格 {x,y,s}
  var ox = 0, oy = 0, cell = 0, gw = 0, gh = 0;
  var bg = null, bgKey = '';
  var parts = [];      // 漂浮粒子/文字
  var pops = {};       // 格索引 -> 弹跳动画起始时间
  var last = 0;

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function setup(canvas) { cv = canvas; ctx = cv.getContext('2d'); }

  function layout() {
    if (!st) return;
    var cw = cv.clientWidth, ch = cv.clientHeight;
    var pad = Math.max(10, Math.min(cw, ch) * 0.04);
    var availW = cw - pad * 2;
    var availH = ch - pad * 2;
    cell = Math.floor(Math.min(availW / st.cols, availH / st.rows));
    gw = cell * st.cols; gh = cell * st.rows;
    ox = Math.floor((cw - gw) / 2);
    oy = Math.floor((ch - gh) / 2);
    rects = [];
    for (var i = 0; i < st.n; i++) {
      var c = i % st.cols, r = Math.floor(i / st.cols);
      rects.push({ x: ox + c * cell, y: oy + r * cell, s: cell });
    }
    bakeBg(cw, ch);
  }

  function bakeBg(cw, ch) {
    var key = cw + 'x' + ch;
    if (bg && bgKey === key) return;
    bg = document.createElement('canvas');
    bg.width = cw; bg.height = ch;
    var b = bg.getContext('2d');
    // 暖色炉室渐变
    var g = b.createLinearGradient(0, 0, 0, ch);
    g.addColorStop(0, '#241812'); g.addColorStop(1, '#140d09');
    b.fillStyle = g; b.fillRect(0, 0, cw, ch);
    // 砖纹（低对比）
    b.strokeStyle = 'rgba(90,67,52,.18)'; b.lineWidth = 1;
    var step = Math.max(28, cell * 0.9);
    for (var y = (oy % step); y < ch; y += step) {
      b.beginPath(); b.moveTo(0, y); b.lineTo(cw, y); b.stroke();
      var off = ((y / step) % 2) * step / 2;
      for (var x = off; x < cw; x += step) { b.beginPath(); b.moveTo(x, y); b.lineTo(x, y + step); b.stroke(); }
    }
    // 余烬斑点
    for (var i = 0; i < 26; i++) {
      var ex = Math.random() * cw, ey = Math.random() * ch, er = Math.random() * 1.6 + 0.6;
      b.fillStyle = 'rgba(255,122,60,' + (Math.random() * 0.10 + 0.03) + ')';
      b.beginPath(); b.arc(ex, ey, er, 0, 7); b.fill();
    }
    bgKey = key;
  }

  function setLevel(s) { st = s; layout(); }

  function resize() {
    if (!cv) return;
    dpr = Math.min(global.devicePixelRatio || 1, 2.2);
    cv.width = Math.max(1, Math.floor(cv.clientWidth * dpr));
    cv.height = Math.max(1, Math.floor(cv.clientHeight * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    layout();
  }

  function cellAt(px, py) {
    for (var i = 0; i < rects.length; i++) {
      var r = rects[i];
      if (px >= r.x && px <= r.x + r.s && py >= r.y && py <= r.y + r.s) return i;
    }
    return -1;
  }
  function cellCenter(i) { var r = rects[i]; return { x: r.x + r.s / 2, y: r.y + r.s / 2 }; }

  function popCell(i) { pops[i] = performance.now(); }

  function burst(x, y, text, color) {
    parts.push({ x: x, y: y, vy: -0.04, life: 1, text: text, color: color || '#e9b949', kind: 'text' });
    for (var i = 0; i < 7; i++) {
      parts.push({
        x: x, y: y, vx: (Math.random() - 0.5) * 0.12, vy: -0.06 - Math.random() * 0.08,
        life: 1, color: '#ffd27a', kind: 'coin', r: 2 + Math.random() * 2
      });
    }
  }

  function drawItem(it, idx, x, y, s, now) {
    var t = it.tier;
    var col = TIER[t] || TIER[1];
    var pad = s * 0.14;
    var ix = x + pad, iy = y + pad, iw = s - pad * 2, ih = s - pad * 2;
    // 弹跳（合成后）
    var sc = 1;
    var pp = pops[idx];
    if (pp != null) {
      var dt = (now - pp) / 1000;
      if (dt < 0.32) sc = 1 + Math.sin(dt / 0.32 * Math.PI) * 0.16; else delete pops[idx];
    }
    var cx = x + s / 2, cy = y + s / 2;
    ctx.save();
    ctx.translate(cx, cy); ctx.scale(sc, sc); ctx.translate(-cx, -cy);
    // 投影
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    rr(ix, iy + ih * 0.12, iw, ih, s * 0.16); ctx.fill();
    // 锭体
    var g = ctx.createLinearGradient(ix, iy, ix, iy + ih);
    g.addColorStop(0, col.hi); g.addColorStop(0.5, col.c); g.addColorStop(1, shade(col.c, -0.25));
    ctx.fillStyle = g;
    rr(ix, iy, iw, ih, s * 0.16); ctx.fill();
    // 高光
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    rr(ix + iw * 0.14, iy + ih * 0.12, iw * 0.72, ih * 0.16, s * 0.06); ctx.fill();
    // 阶级数字
    ctx.fillStyle = 'rgba(20,13,9,.82)';
    ctx.font = '700 ' + Math.floor(s * 0.34) + 'px system-ui,sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(t), cx, cy + 1);
    ctx.restore();
  }

  function shade(hex, amt) {
    var n = parseInt(hex.slice(1), 16);
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = Math.max(0, Math.min(255, Math.round(r + r * amt)));
    g = Math.max(0, Math.min(255, Math.round(g + g * amt)));
    b = Math.max(0, Math.min(255, Math.round(b + b * amt)));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function drawForge(r, now) {
    var x = r.x, y = r.y, s = r.s;
    // 石炉座
    ctx.fillStyle = '#2a201a';
    rr(x + s * 0.08, y + s * 0.1, s * 0.84, s * 0.82, s * 0.12); ctx.fill();
    ctx.strokeStyle = '#4a382c'; ctx.lineWidth = 2; ctx.stroke();
    // 炉口
    var fx = x + s * 0.26, fy = y + s * 0.3, fw = s * 0.48, fh = s * 0.42;
    var fg = ctx.createRadialGradient(x + s / 2, y + s * 0.52, 2, x + s / 2, y + s * 0.52, fw);
    fg.addColorStop(0, '#fff1c2'); fg.addColorStop(0.4, '#ff9a3c'); fg.addColorStop(1, '#7a2a10');
    ctx.fillStyle = fg;
    rr(fx, fy, fw, fh, s * 0.1); ctx.fill();
    // 火苗（闪烁）
    var fl = 0.5 + 0.5 * Math.sin(now / 120) + 0.3 * Math.sin(now / 47);
    ctx.fillStyle = 'rgba(255,200,90,' + (0.5 + fl * 0.4) + ')';
    for (var k = 0; k < 3; k++) {
      var fx2 = x + s * (0.4 + k * 0.1), base = y + s * 0.66;
      var h = s * (0.18 + fl * 0.16 + k * 0.02);
      ctx.beginPath();
      ctx.moveTo(fx2 - s * 0.05, base);
      ctx.quadraticCurveTo(fx2, base - h, fx2 + s * 0.05, base);
      ctx.fill();
    }
    // 标注
    ctx.fillStyle = 'rgba(243,230,210,.85)';
    ctx.font = '700 ' + Math.floor(s * 0.16) + 'px system-ui,sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('炉', x + s / 2, y + s * 0.86);
  }

  function draw(now) {
    if (!st) return;
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    ctx.clearRect(0, 0, cv.clientWidth, cv.clientHeight);
    if (bg) ctx.drawImage(bg, 0, 0, cv.clientWidth, cv.clientHeight);
    else { ctx.fillStyle = '#140d09'; ctx.fillRect(0, 0, cv.clientWidth, cv.clientHeight); }

    // 木台底板
    var bp = cell * 0.1;
    ctx.fillStyle = 'rgba(58,42,32,.55)';
    rr(ox - bp, oy - bp, gw + bp * 2, gh + bp * 2, cell * 0.18); ctx.fill();

    // 选中高亮
    var selRect = st.sel >= 0 ? rects[st.sel] : null;

    for (var i = 0; i < st.n; i++) {
      var r = rects[i];
      if (i === st.forge) { drawForge(r, now); continue; }
      var it = st.grid[i];
      // 空格凹槽
      ctx.fillStyle = 'rgba(20,13,9,.5)';
      rr(r.x + cell * 0.1, r.y + cell * 0.1, cell * 0.8, cell * 0.8, cell * 0.14); ctx.fill();
      ctx.strokeStyle = 'rgba(120,92,70,.55)'; ctx.lineWidth = 1.5;
      rr(r.x + cell * 0.1, r.y + cell * 0.1, cell * 0.8, cell * 0.8, cell * 0.14); ctx.stroke();
      if (it) drawItem(it, i, r.x, r.y, r.s, now);
    }

    // 选中描边（呼吸）；有选中时炉台同时亮起 = 可交货
    if (selRect) {
      var pulse = 0.5 + 0.5 * Math.sin(now / 220);
      ctx.strokeStyle = 'rgba(233,185,73,' + (0.55 + pulse * 0.4) + ')';
      ctx.lineWidth = 3;
      rr(selRect.x + cell * 0.06, selRect.y + cell * 0.06, cell * 0.88, cell * 0.88, cell * 0.16);
      ctx.stroke();
      var fr = rects[st.forge];
      ctx.strokeStyle = 'rgba(255,122,60,' + (0.45 + pulse * 0.45) + ')';
      ctx.lineWidth = 3;
      rr(fr.x + cell * 0.06, fr.y + cell * 0.06, cell * 0.88, cell * 0.88, cell * 0.16);
      ctx.stroke();
    }

    // 粒子
    for (var p = parts.length - 1; p >= 0; p--) {
      var q = parts[p];
      q.life -= dt * (q.kind === 'text' ? 0.9 : 1.4);
      if (q.life <= 0) { parts.splice(p, 1); continue; }
      if (q.kind === 'text') {
        q.y += q.vy * dt * 60 * 8;
        ctx.globalAlpha = Math.max(0, q.life);
        ctx.fillStyle = q.color;
        ctx.font = '800 ' + Math.floor(cell * 0.34) + 'px system-ui,sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(q.text, q.x, q.y);
        ctx.globalAlpha = 1;
      } else {
        q.x += q.vx * dt * 60; q.y += q.vy * dt * 60; q.vy += 0.004;
        ctx.globalAlpha = Math.max(0, q.life);
        ctx.fillStyle = q.color;
        ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 7); ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = {
    setup: setup, setLevel: setLevel, resize: resize, draw: draw,
    cellAt: cellAt, cellCenter: cellCenter, popCell: popCell, burst: burst,
    TIER: TIER
  };
  global.SC316_RENDER = {
    setup: setup, setLevel: setLevel, resize: resize, draw: draw,
    cellAt: cellAt, cellCenter: cellCenter, popCell: popCell, burst: burst,
    TIER: TIER
  };
})(typeof window !== 'undefined' ? window : this);
