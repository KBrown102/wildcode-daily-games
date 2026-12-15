// 方块拼放 · 视图与交互层（Canvas，零外部依赖）
(function () {
  'use strict';
  var B = window.BLOCKFIT;
  var N = B.N, PALETTE = B.PALETTE, PIECE_DEFS = B.PIECE_DEFS;
  var makeGrid = B.makeGrid, canPlace = B.canPlace, place = B.place,
    fullLines = B.fullLines, clearLines = B.clearLines,
    hasAnyMove = B.hasAnyMove, weightedRandomPiece = B.weightedRandomPiece,
    scoreFor = B.scoreFor;

  var canvas = document.getElementById('c');
  var ctx = canvas.getContext('2d');

  var DPR = 1, W = 0, H = 0;
  var MARGIN = 12;

  // ---------- 状态 ----------
  var state = {
    grid: makeGrid(),
    tray: [null, null, null],
    score: 0,
    best: 0,
    combo: 0,
    over: false,
    drag: null, // {i, piece, x, y}
    particles: [],
    fx: [],      // 消行闪光 {axis, idx, age, dur}
    floats: [],  // 飘字 {x,y,text,age,dur,color}
    t: 0
  };

  try { state.best = parseInt(localStorage.getItem('blockfit_best') || '0', 10) || 0; } catch (e) { state.best = 0; }

  function rand() { return weightedRandomPiece(); }
  function refill() { state.tray = [rand(), rand(), rand()]; }

  function reset() {
    state.grid = makeGrid();
    state.score = 0;
    state.combo = 0;
    state.over = false;
    state.drag = null;
    state.particles.length = 0;
    state.fx.length = 0;
    state.floats.length = 0;
    refill();
  }
  refill();

  // ---------- 音频 ----------
  var actx = null, muted = false;
  function ensureAudio() {
    if (!actx) {
      try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; }
    }
    if (actx && actx.state === 'suspended') actx.resume();
  }
  function blip(freq, dur, type, vol) {
    if (muted || !actx) return;
    var o = actx.createOscillator(), g = actx.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    var t = actx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol || 0.14, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(actx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  var PENTA = [261.63, 293.66, 329.63, 392.0, 440.0]; // C D E G A
  function playPlace() { blip(330, 0.07, 'triangle', 0.10); }
  function playClear(combo) {
    var n = Math.min(combo + 1, 5);
    for (var i = 0; i < n; i++) {
      (function (k) {
        setTimeout(function () { blip(PENTA[k % PENTA.length] * (1 + Math.floor(k / PENTA.length) * 0.5), 0.16, 'sine', 0.13); }, k * 55);
      })(i);
    }
  }
  function playOver() {
    blip(196, 0.5, 'sine', 0.12);
    setTimeout(function () { blip(146.83, 0.6, 'sine', 0.12); }, 160);
  }

  // ---------- 几何 ----------
  function geom() {
    var topBarH = Math.max(48, Math.min(H * 0.1, 72));
    var availH = H - topBarH - MARGIN;
    var cellGuess = (W - MARGIN * 2) / N;
    var trayCell = Math.min(cellGuess * 0.66, W * 0.06);
    var trayH = trayCell * 3 + 14;
    var boardMaxW = W - MARGIN * 2;
    var boardMaxH = availH - trayH - MARGIN * 2;
    var cell = Math.floor(Math.min(boardMaxW, boardMaxH) / N);
    if (cell < 8) cell = 8;
    var boardSize = cell * N;
    var boardX = (W - boardSize) / 2;
    var boardY = topBarH + MARGIN + Math.max(0, (boardMaxH - boardSize) / 2);
    var trayY = boardY + boardSize + MARGIN * 2;
    return {
      topBarH: topBarH,
      cell: cell,
      boardX: boardX, boardY: boardY, boardSize: boardSize,
      trayCell: trayCell, trayY: trayY, trayH: trayH,
      traySlotW: W / 3
    };
  }

  function traySlotCenter(g, i) {
    return { x: g.traySlotW * (i + 0.5), y: g.trayY + g.trayH / 2 };
  }
  function trayPieceBBox(g, i, piece) {
    var c = traySlotCenter(g, i);
    var w = piece.w * g.trayCell, h = piece.h * g.trayCell;
    return { x: c.x - w / 2, y: c.y - h / 2, w: w, h: h };
  }

  // ---------- 绘制工具 ----------
  function rr(x, y, w, h, r) {
    if (w < 2 * r) r = w / 2;
    if (h < 2 * r) r = h / 2;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function shade(hex, amt) {
    var c = hex.replace('#', '');
    var r = parseInt(c.substr(0, 2), 16), g = parseInt(c.substr(2, 2), 16), b = parseInt(c.substr(4, 2), 16);
    r = Math.max(0, Math.min(255, Math.round(r + amt)));
    g = Math.max(0, Math.min(255, Math.round(g + amt)));
    b = Math.max(0, Math.min(255, Math.round(b + amt)));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function drawCellRect(px, py, size, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    var pad = Math.max(1, size * 0.06);
    var s = size - pad * 2;
    var grad = ctx.createLinearGradient(px + pad, py + pad, px + pad, py + pad + s);
    grad.addColorStop(0, shade(color, 22));
    grad.addColorStop(1, shade(color, -14));
    ctx.fillStyle = grad;
    rr(px + pad, py + pad, s, s, size * 0.18);
    ctx.fill();
    // 高光
    ctx.globalAlpha = (alpha == null ? 1 : alpha) * 0.25;
    ctx.fillStyle = '#ffffff';
    rr(px + pad + s * 0.12, py + pad + s * 0.12, s * 0.76, s * 0.28, size * 0.12);
    ctx.fill();
    ctx.restore();
  }

  function drawPiece(g, piece, originX, originY, cellSize, alpha, ghostColor) {
    for (var i = 0; i < piece.cells.length; i++) {
      var r = piece.cells[i][0], c = piece.cells[i][1];
      var px = originX + c * cellSize;
      var py = originY + r * cellSize;
      if (ghostColor) {
        ctx.save();
        ctx.globalAlpha = alpha == null ? 0.5 : alpha;
        ctx.fillStyle = ghostColor;
        rr(px + cellSize * 0.06, py + cellSize * 0.06, cellSize * 0.88, cellSize * 0.88, cellSize * 0.18);
        ctx.fill();
        ctx.restore();
      } else {
        drawCellRect(px, py, cellSize, PALETTE[piece.colorIdx], alpha);
      }
    }
  }

  // ---------- 落子流程 ----------
  function doPlace(i, piece, r0, c0, g) {
    place(state.grid, piece, r0, c0);
    playPlace();
    var fl = fullLines(state.grid);
    var cleared = fl.rows.length + fl.cols.length;
    if (cleared > 0) {
      state.combo++;
      // 收集被消除格的颜色用于粒子，再清空
      var cellsInfo = [];
      fl.rows.forEach(function (r) { for (var c = 0; c < N; c++) cellsInfo.push({ r: r, c: c, col: state.grid[r][c] }); });
      fl.cols.forEach(function (c) { for (var r = 0; r < N; r++) cellsInfo.push({ r: r, c: c, col: state.grid[r][c] }); });
      var gained = scoreFor(piece.cells.length, cleared, state.combo);
      state.score += gained;
      // 闪光
      fl.rows.forEach(function (r) { state.fx.push({ axis: 'row', idx: r, age: 0, dur: 0.4 }); });
      fl.cols.forEach(function (c) { state.fx.push({ axis: 'col', idx: c, age: 0, dur: 0.4 }); });
      // 粒子
      cellsInfo.forEach(function (ci) {
        var x = g.boardX + (ci.c + 0.5) * g.cell;
        var y = g.boardY + (ci.r + 0.5) * g.cell;
        spawnParticles(x, y, PALETTE[(ci.col || 1) - 1]);
      });
      clearLines(state.grid, fl.rows, fl.cols);
      playClear(state.combo);
      addFloat(g.boardX + g.boardSize / 2, g.boardY + g.boardSize / 2,
        (state.combo > 1 ? '连击 x' + state.combo + '  ' : '') + '+' + gained, '#fff');
    } else {
      state.combo = 0;
      state.score += piece.cells.length;
    }
    if (state.score > state.best) {
      state.best = state.score;
      try { localStorage.setItem('blockfit_best', String(state.best)); } catch (e) {}
    }
    state.tray[i] = null;
    if (state.tray.every(function (x) { return x === null; })) refill();
    if (!hasAnyMove(state.grid, state.tray)) {
      state.over = true;
      playOver();
    }
  }

  function spawnParticles(x, y, color) {
    for (var i = 0; i < 5; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = 40 + Math.random() * 120;
      state.particles.push({
        x: x, y: y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
        life: 0.5 + Math.random() * 0.4, max: 0.9,
        size: 3 + Math.random() * 4, color: color
      });
    }
  }
  function addFloat(x, y, text, color) {
    state.floats.push({ x: x, y: y, text: text, age: 0, dur: 1.1, color: color });
  }

  // ---------- 输入 ----------
  function pos(e) {
    var rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }
  function inRect(p, r) { return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }

  function soundRect(g) { return { x: W - g.topBarH - 4, y: (g.topBarH - (g.topBarH - 16)) / 2, w: g.topBarH - 8, h: g.topBarH - 16 }; }
  function restartRect(g) { return { x: 10, y: (g.topBarH - (g.topBarH - 20)) / 2, w: 56, h: g.topBarH - 20 }; }

  function onDown(e) {
    ensureAudio();
    e.preventDefault();
    var p = pos(e);
    var g = geom();
    // 重开
    if (inRect(p, restartRect(g))) { reset(); return; }
    // 静音
    if (inRect(p, soundRect(g))) { muted = !muted; return; }
    if (state.over) { reset(); return; }
    if (state.drag) return;
    // 托盘拾取
    for (var i = 0; i < 3; i++) {
      var piece = state.tray[i];
      if (!piece) continue;
      var b = trayPieceBBox(g, i, piece);
      if (inRect(p, b)) {
        state.drag = { i: i, piece: piece, x: p.x, y: p.y };
        if (canvas.setPointerCapture) { try { canvas.setPointerCapture(e.pointerId); } catch (er) {} }
        return;
      }
    }
  }
  function onMove(e) {
    if (!state.drag) return;
    e.preventDefault();
    var p = pos(e);
    state.drag.x = p.x; state.drag.y = p.y;
  }
  function onUp(e) {
    if (!state.drag) return;
    e.preventDefault();
    var d = state.drag;
    var g = geom();
    var cCenter = Math.floor((d.x - g.boardX) / g.cell);
    var rCenter = Math.floor((d.y - g.boardY) / g.cell);
    var originC = cCenter - Math.floor((d.piece.w - 1) / 2);
    var originR = rCenter - Math.floor((d.piece.h - 1) / 2);
    if (canPlace(state.grid, d.piece, originR, originC)) {
      doPlace(d.i, d.piece, originR, originC, g);
    }
    state.drag = null;
  }

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', function () { state.drag = null; });
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  window.addEventListener('keydown', function (e) {
    if (e.key === 'm' || e.key === 'M') muted = !muted;
    if (e.key === 'r' || e.key === 'R') reset();
  });

  // ---------- 渲染 ----------
  function render() {
    var g = geom();
    ctx.clearRect(0, 0, W, H);
    // 背景
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1b2030');
    bg.addColorStop(1, '#11151f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 顶栏
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '700 ' + Math.round(g.topBarH * 0.34) + 'px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText('方块拼放', 74, g.topBarH / 2);
    ctx.font = '600 ' + Math.round(g.topBarH * 0.3) + 'px system-ui, sans-serif';
    ctx.fillText('分数 ' + state.score, W / 2 - 60, g.topBarH / 2);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillText('最佳 ' + state.best, W - g.topBarH - 14, g.topBarH / 2);

    // 重开按钮
    var rr2 = restartRect(g);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    rr(rr2.x, rr2.y, rr2.w, rr2.h, 8); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '600 ' + Math.round(rr2.h * 0.5) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('重开', rr2.x + rr2.w / 2, rr2.y + rr2.h / 2);

    // 静音按钮
    var sr = soundRect(g);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    rr(sr.x, sr.y, sr.w, sr.h, 8); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '600 ' + Math.round(sr.h * 0.5) + 'px system-ui, sans-serif';
    ctx.fillText(muted ? '静' : '声', sr.x + sr.w / 2, sr.y + sr.h / 2);

    // 棋盘底
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.4)';
    ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    rr(g.boardX - 6, g.boardY - 6, g.boardSize + 12, g.boardSize + 12, 14); ctx.fill();
    ctx.restore();

    // 网格线
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (var k = 0; k <= N; k++) {
      ctx.beginPath();
      ctx.moveTo(g.boardX + k * g.cell, g.boardY);
      ctx.lineTo(g.boardX + k * g.cell, g.boardY + g.boardSize);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(g.boardX, g.boardY + k * g.cell);
      ctx.lineTo(g.boardX + g.boardSize, g.boardY + k * g.cell);
      ctx.stroke();
    }

    // 已落方块
    for (var r = 0; r < N; r++) {
      for (var c = 0; c < N; c++) {
        var v = state.grid[r][c];
        if (v !== 0) drawCellRect(g.boardX + c * g.cell, g.boardY + r * g.cell, g.cell, PALETTE[v - 1], 1);
      }
    }

    // 消行闪光
    for (var fi = 0; fi < state.fx.length; fi++) {
      var f = state.fx[fi];
      var a = Math.max(0, 1 - f.age / f.dur);
      ctx.save();
      ctx.globalAlpha = a * 0.6;
      ctx.fillStyle = '#ffffff';
      if (f.axis === 'row') ctx.fillRect(g.boardX, g.boardY + f.idx * g.cell, g.boardSize, g.cell);
      else ctx.fillRect(g.boardX + f.idx * g.cell, g.boardY, g.cell, g.boardSize);
      ctx.restore();
    }

    // 拖拽幽灵预览
    if (state.drag) {
      var d = state.drag;
      var cC = Math.floor((d.x - g.boardX) / g.cell);
      var rC = Math.floor((d.y - g.boardY) / g.cell);
      var oC = cC - Math.floor((d.piece.w - 1) / 2);
      var oR = rC - Math.floor((d.piece.h - 1) / 2);
      var overBoard = d.x >= g.boardX && d.x <= g.boardX + g.boardSize && d.y >= g.boardY && d.y <= g.boardY + g.boardSize;
      if (overBoard && canPlace(state.grid, d.piece, oR, oC)) {
        drawPiece(g, d.piece, g.boardX + oC * g.cell, g.boardY + oR * g.cell, g.cell, 0.5, 'rgba(255,255,255,0.85)');
      } else if (overBoard) {
        drawPiece(g, d.piece, g.boardX + oC * g.cell, g.boardY + oR * g.cell, g.cell, 0.4, 'rgba(239,111,108,0.9)');
      }
      // 浮动块跟随指针
      drawPiece(g, d.piece, d.x - d.piece.w * g.cell / 2, d.y - d.piece.h * g.cell / 2, g.cell, 0.92, null);
    }

    // 托盘
    for (var i2 = 0; i2 < 3; i2++) {
      var piece2 = state.tray[i2];
      if (!piece2) continue;
      if (state.drag && state.drag.i === i2) {
        // 拖拽中：托盘留灰位
        var bb = trayPieceBBox(g, i2, piece2);
        ctx.save(); ctx.globalAlpha = 0.18; ctx.fillStyle = '#ffffff';
        rr(bb.x, bb.y, bb.w, bb.h, 10); ctx.fill(); ctx.restore();
        continue;
      }
      var bc = traySlotCenter(g, i2);
      drawPiece(g, piece2, bc.x - piece2.w * g.trayCell / 2, bc.y - piece2.h * g.trayCell / 2, g.trayCell, 1, null);
    }

    // 粒子
    for (var pi = 0; pi < state.particles.length; pi++) {
      var pt = state.particles[pi];
      var pa = Math.max(0, pt.life / pt.max);
      ctx.save();
      ctx.globalAlpha = pa;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * pa + 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 飘字
    for (var fi2 = 0; fi2 < state.floats.length; fi2++) {
      var fl2 = state.floats[fi2];
      var fa = Math.max(0, 1 - fl2.age / fl2.dur);
      ctx.save();
      ctx.globalAlpha = fa;
      ctx.fillStyle = fl2.color;
      ctx.font = '700 ' + Math.round(g.cell * 0.6) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(fl2.text, fl2.x, fl2.y - (1 - fa) * 30);
      ctx.restore();
    }

    // 游戏结束
    if (state.over) {
      ctx.save();
      ctx.fillStyle = 'rgba(10,12,18,0.78)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.font = '700 ' + Math.round(Math.min(W, H) * 0.08) + 'px system-ui, sans-serif';
      ctx.fillText('游戏结束', W / 2, H * 0.4);
      ctx.font = '600 ' + Math.round(Math.min(W, H) * 0.045) + 'px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillText('本局分数 ' + state.score + '  ·  最佳 ' + state.best, W / 2, H * 0.4 + Math.min(W, H) * 0.09);
      ctx.fillStyle = '#f6c453';
      ctx.font = '600 ' + Math.round(Math.min(W, H) * 0.04) + 'px system-ui, sans-serif';
      ctx.fillText('点击任意处再来一局', W / 2, H * 0.4 + Math.min(W, H) * 0.18);
      ctx.restore();
    }
  }

  // ---------- 主循环 ----------
  var last = performance.now();
  function loop(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    state.t += dt;
    // 更新粒子
    for (var i = state.particles.length - 1; i >= 0; i--) {
      var p = state.particles[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 320 * dt;
      p.life -= dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    for (var j = state.fx.length - 1; j >= 0; j--) {
      state.fx[j].age += dt;
      if (state.fx[j].age >= state.fx[j].dur) state.fx.splice(j, 1);
    }
    for (var k = state.floats.length - 1; k >= 0; k--) {
      state.floats[k].age += dt;
      if (state.floats[k].age >= state.floats[k].dur) state.floats.splice(k, 1);
    }
    render();
    requestAnimationFrame(loop);
  }

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(loop);
})();
