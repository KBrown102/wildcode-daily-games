/* 312 《织锦 · 一经一纬》—— Canvas 渲染层 */
(function (root, factory) {
  var G = (typeof module === 'object' && module.exports) ? require('./game.js') : root.SC312;
  if (typeof module === 'object' && module.exports) module.exports = factory(G);
  else root.SC312R = factory(G);
})(typeof self !== 'undefined' ? self : this, function (G) {
  'use strict';

  var W = G.W, H = G.H;
  var PAL = G.PAL;
  var SHAFT_COL = ['#C4553B', '#D9A441', '#6E8B5B', '#7E9C9B', '#8E6E9B', '#B8794A'];
  var INK = '#33302C', PAPER = '#EFE7D6', GOLD = '#D9A441', RED = '#C4553B';

  var LOOM_X = 34, LOOM_W = 442;
  var TOP_Y = 74;            // 综片区
  var CLOTH_Y = 214;         // 布面顶
  var SHEET_X = 512, SHEET_W = 354, SHEET_Y = 74;

  var bg = null, bgKey = '';
  var cellSprite = {};

  function layout(st) {
    var cw = Math.min(LOOM_W / st.cols, 290 / st.rows);
    var bw = cw * st.cols, bh = cw * st.rows;
    var bx = LOOM_X + (LOOM_W - bw) / 2, by = CLOTH_Y;
    // 290/275 是给画布下方那条 DOM 操作带（#pad）留的余量：
    // 画布可见内容最低到 y≈509，按钮顶边在 y≥513，互不遮挡。
    var s2 = Math.min(SHEET_W / st.cols, 275 / st.rows);
    return { cw: cw, bw: bw, bh: bh, bx: bx, by: by, s2: s2, sw: s2 * st.cols, sh: s2 * st.rows };
  }

  function bakeBG(w, h, rnd) {
    var c = (typeof document !== 'undefined' && document.createElement)
      ? document.createElement('canvas') : null;
    if (!c) return null;
    c.width = w; c.height = h;
    var x = c.getContext('2d');
    if (!x) return null;
    var g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#F3ECDC'); g.addColorStop(0.55, '#EADFC6'); g.addColorStop(1, '#DFD2B6');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.globalAlpha = 0.05; x.strokeStyle = '#6B5942'; x.lineWidth = 1;
    for (var i = 0; i < h; i += 7) { x.beginPath(); x.moveTo(0, i + 0.5); x.lineTo(w, i + 0.5); x.stroke(); }
    x.globalAlpha = 1;
    var rg = x.createRadialGradient(w / 2, h / 2, h * 0.28, w / 2, h / 2, h * 0.92);
    rg.addColorStop(0, 'rgba(0,0,0,0)'); rg.addColorStop(1, 'rgba(60,44,26,0.28)');
    x.fillStyle = rg; x.fillRect(0, 0, w, h);
    var r = rnd || G.mulberry32(7);
    x.globalAlpha = 0.05;
    for (var k = 0; k < 2600; k++) {
      x.fillStyle = r() < 0.5 ? '#000' : '#fff';
      x.fillRect(r() * w, r() * h, 1, 1);
    }
    x.globalAlpha = 1;
    return c;
  }

  function sprite(color, size) {
    var key = color + '|' + Math.round(size);
    if (cellSprite[key]) return cellSprite[key];
    var c = document.createElement('canvas');
    var s = Math.max(4, Math.round(size));
    c.width = s; c.height = s;
    var x = c.getContext('2d');
    if (!x) return c;
    x.fillStyle = color; x.fillRect(0, 0, s, s);
    x.globalAlpha = 0.16; x.strokeStyle = '#000'; x.lineWidth = 1;
    if (color === PAL[0]) {
      for (var i = 1; i < s; i += 3) { x.beginPath(); x.moveTo(i + 0.5, 0); x.lineTo(i + 0.5, s); x.stroke(); }
    } else {
      for (var j = 1; j < s; j += 3) { x.beginPath(); x.moveTo(0, j + 0.5); x.lineTo(s, j + 0.5); x.stroke(); }
    }
    x.globalAlpha = 0.14; x.strokeStyle = '#fff'; x.lineWidth = 1;
    x.beginPath(); x.moveTo(0.5, 0.5); x.lineTo(s - 0.5, 0.5); x.stroke();
    x.globalAlpha = 1;
    cellSprite[key] = c;
    return c;
  }

  function rr(x, a, b, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    x.beginPath();
    x.moveTo(a + r, b); x.lineTo(a + w - r, b); x.quadraticCurveTo(a + w, b, a + w, b + r);
    x.lineTo(a + w, b + h - r); x.quadraticCurveTo(a + w, b + h, a + w - r, b + h);
    x.lineTo(a + r, b + h); x.quadraticCurveTo(a, b + h, a, b + h - r);
    x.lineTo(a, b + r); x.quadraticCurveTo(a, b, a + r, b); x.closePath();
  }

  function label(x, t, px, py, col, size, align) {
    x.save();
    x.fillStyle = col; x.font = size + 'px "Songti SC","SimSun",serif';
    x.textAlign = align || 'left'; x.textBaseline = 'middle';
    x.fillText(t, px, py);
    x.restore();
  }

  function drawShafts(x, st, L) {
    var k, gap = 8;
    var w = (L.bw - gap * (st.K - 1)) / st.K;
    for (k = 0; k < st.K; k++) {
      var a = L.bx + k * (w + gap);
      var lift = st.upAnim[k] * 16;
      var b = TOP_Y - lift;
      x.save();
      x.globalAlpha = 0.92;
      x.fillStyle = st.up[k] ? SHAFT_COL[k] : '#B9AC93';
      rr(x, a, b, w, 34, 4); x.fill();
      x.strokeStyle = st.up[k] ? INK : '#8C7F68'; x.lineWidth = st.up[k] ? 2 : 1;
      rr(x, a, b, w, 34, 4); x.stroke();
      x.globalAlpha = 0.5; x.strokeStyle = st.up[k] ? '#FFF3D8' : '#8C7F68'; x.lineWidth = 1;
      for (var i = 1; i < 5; i++) {
        var sx = a + w * i / 5;
        x.beginPath(); x.moveTo(sx, b + 4); x.lineTo(sx, b + 30); x.stroke();
      }
      x.globalAlpha = 1;
      label(x, String(k + 1), a + w / 2, b + 17, st.up[k] ? '#FFF6E2' : '#5A5040', 15, 'center');
      x.restore();
    }
    label(x, '综  片', L.bx - 6, TOP_Y + 17, '#6B5C45', 13, 'right');
  }

  function drawWarp(x, st, L) {
    var c, y0 = TOP_Y + 40, y1 = L.by - 6;
    for (c = 0; c < st.cols; c++) {
      var cx = L.bx + c * L.cw + L.cw / 2;
      var up = st.up[st.shaft[c]];
      var k = st.known[c];
      x.save();
      x.strokeStyle = up ? PAL[0] : '#8B7F6B';
      x.lineWidth = up ? Math.max(2, L.cw * 0.22) : 1.2;
      x.globalAlpha = up ? 0.95 : 0.5;
      x.beginPath();
      x.moveTo(cx, y0);
      if (up) { x.lineTo(cx, y0 + 6); x.quadraticCurveTo(cx, (y0 + y1) / 2, cx, y1); }
      else { x.lineTo(cx, y1); }
      x.stroke();
      x.globalAlpha = 1;
      if (k >= 0) {
        x.fillStyle = SHAFT_COL[k % SHAFT_COL.length];
        x.beginPath(); x.arc(cx, y0 - 4, Math.max(2.2, L.cw * 0.16), 0, 6.2832); x.fill();
      } else {
        x.globalAlpha = 0.55; x.fillStyle = '#A99A80';
        x.beginPath(); x.arc(cx, y0 - 4, 2, 0, 6.2832); x.fill();
      }
      x.restore();
    }
  }

  function drawCloth(x, st, L) {
    var r, c;
    x.save();
    x.strokeStyle = 'rgba(90,74,50,0.22)'; x.lineWidth = 1; x.setLineDash([3, 3]);
    for (r = st.woven.length; r < st.rows; r++) {
      for (c = 0; c < st.cols; c++) {
        x.strokeRect(L.bx + c * L.cw + 0.5, L.by + r * L.cw + 0.5, L.cw - 1, L.cw - 1);
      }
    }
    x.setLineDash([]);
    x.restore();
    for (r = 0; r < st.woven.length; r++) {
      var w = st.woven[r];
      for (c = 0; c < st.cols; c++) {
        var col = PAL[w.cells[c]] || PAPER;
        x.drawImage(sprite(col, L.cw), L.bx + c * L.cw, L.by + r * L.cw, L.cw + 0.5, L.cw + 0.5);
      }
      if (!w.ok) {
        x.save();
        x.strokeStyle = RED; x.lineWidth = 2; x.globalAlpha = 0.85;
        x.strokeRect(L.bx + 1, L.by + r * L.cw + 1, L.bw - 2, L.cw - 2);
        x.restore();
      }
      if (w.dens < 0.55) {
        x.save();
        x.globalAlpha = 0.30 * (1 - w.dens / 0.55);
        x.strokeStyle = '#7A6A50'; x.lineWidth = 1;
        x.beginPath();
        for (var px = 0; px <= L.bw; px += 6) {
          var py = L.by + r * L.cw + L.cw / 2 + Math.sin(px * 0.22 + r) * 2.2;
          if (px === 0) x.moveTo(L.bx + px, py); else x.lineTo(L.bx + px, py);
        }
        x.stroke(); x.restore();
      }
    }
    // 待织行预览：半透明显示「照当前综片投下去会织成什么样」
    if (st.woven.length < st.rows && !st.over) {
      var pr = st.woven.length;
      x.save();
      for (c = 0; c < st.cols; c++) {
        var lifted = st.up[st.shaft[c]];
        x.globalAlpha = 0.42;
        x.fillStyle = lifted ? PAL[0] : PAL[st.weftSel];
        x.fillRect(L.bx + c * L.cw + 0.5, L.by + pr * L.cw + 0.5, L.cw - 1, L.cw - 1);
      }
      x.globalAlpha = 0.9;
      x.strokeStyle = st.beat >= 1 ? GOLD : 'rgba(120,104,76,0.7)';
      x.lineWidth = 2; x.setLineDash([5, 4]);
      x.strokeRect(L.bx + 1, L.by + pr * L.cw + 1, L.bw - 2, L.cw - 2);
      x.setLineDash([]);
      x.restore();
    }
  }

  function drawBeater(x, st, L) {
    var b = 1 - Math.pow(1 - Math.min(1, st.beat), 2.2);
    var y = L.by - 14 + (1 - b) * 10;
    x.save();
    x.strokeStyle = '#6B5942'; x.lineWidth = 6; x.lineCap = 'round';
    x.beginPath(); x.moveTo(L.bx - 12, y); x.lineTo(L.bx + L.bw + 12, y); x.stroke();
    x.strokeStyle = '#8C7A5E'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(L.bx - 12, y - 2); x.lineTo(L.bx + L.bw + 12, y - 2); x.stroke();
    x.strokeStyle = 'rgba(70,58,40,0.55)'; x.lineWidth = 1;
    for (var i = 0; i <= st.cols; i++) {
      var cx = L.bx + i * L.cw;
      x.beginPath(); x.moveTo(cx, y - 6); x.lineTo(cx, y + 5); x.stroke();
    }
    x.restore();
    label(x, '织口', L.bx - 16, y, '#6B5C45', 13, 'right');
  }

  function drawShuttle(x, st, L) {
    if (st.shuttle < 0) return;
    var p = Math.min(1, st.shuttle);
    var e = 1 - Math.pow(1 - p, 3);
    var y = L.by + st.woven.length * L.cw + L.cw / 2;
    var px = L.bx - 26 + (L.bw + 52) * e;
    x.save();
    x.globalAlpha = 0.35; x.strokeStyle = GOLD; x.lineWidth = 3;
    x.beginPath(); x.moveTo(Math.max(L.bx - 20, px - 46), y); x.lineTo(px - 6, y); x.stroke();
    x.globalAlpha = 1;
    x.fillStyle = PAL[st.weftSel] || GOLD;
    x.beginPath();
    x.ellipse(px, y, 16, 5.5, 0, 0, 6.2832); x.fill();
    x.strokeStyle = INK; x.lineWidth = 1.2; x.stroke();
    x.restore();
  }

  function drawSheet(x, st, L) {
    var sx = SHEET_X + (SHEET_W - L.sw) / 2, sy = SHEET_Y;
    x.save();
    x.fillStyle = 'rgba(255,252,242,0.72)';
    rr(x, sx - 10, sy - 26, L.sw + 20, L.sh + 46, 6); x.fill();
    x.strokeStyle = '#B9AC93'; x.lineWidth = 1;
    rr(x, sx - 10, sy - 26, L.sw + 20, L.sh + 46, 6); x.stroke();
    x.restore();
    label(x, '纹  样', sx, sy - 14, '#6B5C45', 14, 'left');
    var r = st.woven.length;
    for (var i = 0; i < st.rows; i++) {
      for (var c = 0; c < st.cols; c++) {
        var up = st.target[i * st.cols + c] === 1;
        x.save();
        x.fillStyle = up ? PAL[0] : PAL[st.weft[i]];
        x.globalAlpha = i < r ? 0.32 : 1;
        x.fillRect(sx + c * L.s2, sy + i * L.s2, L.s2 - 0.6, L.s2 - 0.6);
        x.restore();
      }
      if (i === r && !st.over) {
        x.save();
        x.strokeStyle = RED; x.lineWidth = 2.2;
        x.strokeRect(sx - 2, sy + i * L.s2 - 2, L.sw + 4, L.s2 + 4);
        x.restore();
      }
    }
  }

  function drawKnown(x, st, L) {
    var y = SHEET_Y + L.sh + 46;
    label(x, '综  谱', SHEET_X, y, '#6B5C45', 14, 'left');
    var s = Math.min(20, (SHEET_W - 40) / st.cols);
    for (var c = 0; c < st.cols; c++) {
      var k = st.known[c];
      var px = SHEET_X + c * s, py = y + 14;
      x.save();
      if (k >= 0) {
        x.fillStyle = SHAFT_COL[k % SHAFT_COL.length];
        rr(x, px, py, s - 2, s - 2, 2); x.fill();
      } else {
        x.strokeStyle = '#B0A288'; x.setLineDash([2, 2]);
        rr(x, px, py, s - 2, s - 2, 2); x.stroke(); x.setLineDash([]);
      }
      x.restore();
    }
    var done = 0;
    for (var i = 0; i < st.cols; i++) if (st.known[i] >= 0) done++;
    label(x, done === st.cols ? '已认全' : (done + '/' + st.cols + ' 认得'),
      SHEET_X + st.cols * s + 10, y + 14 + s / 2, done === st.cols ? '#6E8B5B' : '#8C7F68', 12, 'left');
  }

  function drawSpools(x, st, L) {
    var y = SHEET_Y + L.sh + 46 + 60;
    label(x, '纬  线', SHEET_X, y, '#6B5C45', 14, 'left');
    var w = 74, gap = 8;
    for (var k = 1; k <= st.weftN; k++) {
      var px = SHEET_X + (k - 1) * (w + gap), py = y + 14;
      var sel = st.weftSel === k;
      x.save();
      x.fillStyle = 'rgba(255,252,242,0.8)';
      rr(x, px, py, w, 40, 5); x.fill();
      x.strokeStyle = sel ? INK : '#B9AC93'; x.lineWidth = sel ? 2.4 : 1;
      rr(x, px, py, w, 40, 5); x.stroke();
      x.fillStyle = PAL[k];
      rr(x, px + 7, py + 8, 22, 22, 3); x.fill();
      label(x, String(Math.max(0, Math.floor(st.quota[k]))), px + 40, py + 20, sel ? INK : '#7A6C55', 15, 'left');
      if (sel) label(x, '▸', px - 12, py + 20, RED, 14, 'left');
      x.restore();
    }
  }

  function draw(x, st, t) {
    if (!bg || bgKey !== W + 'x' + H) { bg = bakeBG(W, H, G.mulberry32(7)); bgKey = W + 'x' + H; }
    x.save();
    x.clearRect(0, 0, W, H);
    if (bg) x.drawImage(bg, 0, 0);
    else { x.fillStyle = PAPER; x.fillRect(0, 0, W, H); }
    var L = layout(st);

    x.save();
    x.fillStyle = 'rgba(120,96,64,0.10)';
    rr(x, LOOM_X - 14, TOP_Y - 40, LOOM_W + 28, L.bh + CLOTH_Y - TOP_Y + 66, 8); x.fill();
    x.restore();

    drawShafts(x, st, L);
    drawWarp(x, st, L);
    drawCloth(x, st, L);
    drawBeater(x, st, L);
    drawShuttle(x, st, L);
    drawSheet(x, st, L);
    drawKnown(x, st, L);
    drawSpools(x, st, L);

    if (st.flash > 0) {
      x.save();
      x.globalAlpha = st.flash * 0.18; x.fillStyle = '#FFF6E2';
      x.fillRect(L.bx, L.by + Math.max(0, st.woven.length - 1) * L.cw, L.bw, L.cw);
      x.restore();
    }
    x.restore();
  }

  function hit(st, px, py) {
    var L = layout(st), k, gap = 8;
    var w = (L.bw - gap * (st.K - 1)) / st.K;
    for (k = 0; k < st.K; k++) {
      var a = L.bx + k * (w + gap);
      var b = TOP_Y - st.upAnim[k] * 16;
      if (px >= a - 2 && px <= a + w + 2 && py >= b - 6 && py <= b + 40) return { t: 'shaft', k: k };
    }
    var sy = SHEET_Y + L.sh + 46 + 60;
    for (k = 1; k <= st.weftN; k++) {
      var sx = SHEET_X + (k - 1) * (74 + 8);
      if (px >= sx && px <= sx + 74 && py >= sy + 14 && py <= sy + 54) return { t: 'spool', k: k };
    }
    if (px >= L.bx - 20 && px <= L.bx + L.bw + 20 && py >= TOP_Y + 30 && py <= L.by + L.bh + 8) return { t: 'weave' };
    return null;
  }

  return { draw: draw, layout: layout, bakeBG: bakeBG, hit: hit, SHAFT_COL: SHAFT_COL, LOOM_X: LOOM_X, LOOM_W: LOOM_W };
});
