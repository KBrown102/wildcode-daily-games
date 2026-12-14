/* 拼板 · 一形归 — 渲染 / 交互 / 关卡 / 存档 / 浮层（浏览器端） */
(function () {
  'use strict';
  var G = window.TanfitGame, A = window.TanfitAudio;
  var COL = {
    bg: '#121419', silFill: 'rgba(150,165,190,0.05)', silLine: 'rgba(150,170,200,0.30)',
    pieceFill: '#2c3645', pieceLine: '#3c4a60', pieceHi: 'rgba(255,255,255,0.06)',
    trayFill: '#262e3c', trayLine: '#36435a', heldFill: '#36465f', heldLine: '#54688a',
    ghostOk: 'rgba(120,200,160,0.30)', ghostBad: 'rgba(200,95,80,0.16)',
    warm: '#C4553B', warmSoft: 'rgba(196,85,59,0.55)', txt: '#cdd3df', txtDim: '#7c8696'
  };
  var TAP_DIST = 9, TAP_MS = 350;

  var stage = document.getElementById('stage');
  var canvas = document.getElementById('cv');
  var ctx = canvas.getContext('2d');
  var dpr = Math.min(2.6, window.devicePixelRatio || 1);

  var audio = new A();
  var game = null, level = 1, seed = 0;
  var held = null;            // {id, from, offX, offY, px, py, sx, sy, st, moved}
  var L = null;               // 布局
  var hintState = null;       // {id, until}
  var wonTime = 0, winShown = false, lastT = 0;

  // ---------- 存档 ----------
  function loadBest() { try { return JSON.parse(localStorage.getItem('tanfit_best') || '{}'); } catch (e) { return {}; } }
  function saveBest(b) { try { localStorage.setItem('tanfit_best', JSON.stringify(b)); } catch (e) {} }
  function bestStars(id) { var b = loadBest(); return b[id] || 0; }
  function unlocked(id) { return id === 1 || bestStars(id - 1) >= 1; }

  // ---------- 关卡 ----------
  function loadLevel(lv) {
    level = lv; seed = lv * 100003 + 17;
    var pz = G.genPuzzle(lv, seed);
    game = new G.Game(pz);
    held = null; hintState = null; wonTime = 0; winShown = false;
    document.getElementById('lvl').textContent = '第 ' + lv + ' 关';
    updateHud();
    hideOverlays();
  }
  function updateHud() {
    if (!game) return;
    document.getElementById('stat').textContent = '动作 ' + game.actions + ' / 最优 ' + game.puzzle.par;
    document.getElementById('hintBtn').textContent = '提示 ' + (game.hintLimit - game.hintsUsed) + '/' + game.hintLimit;
  }

  // ---------- 布局 ----------
  function computeLayout(cw, ch) {
    var W = game.W, H = game.H;
    var pad = 14;
    var trayH = Math.max(120, Math.min(260, ch * 0.34));
    var boardH = ch - trayH;
    var cell = Math.floor(Math.min((cw - pad * 2) / W, (boardH - pad * 2) / H));
    cell = Math.max(22, Math.min(64, cell));
    var bw = cell * W, bh = cell * H;
    var boardOx = Math.round((cw - bw) / 2);
    var boardOy = Math.round((boardH - bh) / 2);
    var trayCell = Math.max(16, Math.min(cell * 0.82, 40));
    // 托盘流式布局（排除正在拖拽的块）
    var slots = {};
    var x = pad, y = boardH + pad, rowH = 0, gap = 14;
    game.pieces.forEach(function (p) {
      if (p.placed) return;
      if (held && p.id === held.id) return;
      var b = G.bbox(G.cellsAt(p.key, p.rot));
      var w = b.w * trayCell, h = b.h * trayCell;
      if (x + w > cw - pad) { x = pad; y += rowH + gap; rowH = 0; }
      slots[p.id] = { ox: x, oy: y, w: w, h: h, cell: trayCell };
      x += w + gap; rowH = Math.max(rowH, h);
    });
    L = { cw: cw, ch: ch, W: W, H: H, cell: cell, boardOx: boardOx, boardOy: boardOy,
          bw: bw, bh: bh, boardH: boardH, trayCell: trayCell, slots: slots,
          trayTop: boardH };
  }

  // ---------- 绘制 ----------
  function rr(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function drawCells(cells, ox, oy, cell, fill, line, alpha, scale) {
    ctx.save();
    if (alpha != null) ctx.globalAlpha = alpha;
    // 整体缩放围绕中心
    if (scale && scale !== 1) {
      var cx = ox + cell * 0.5, cy = oy + cell * 0.5;
      ctx.translate(cx, cy); ctx.scale(scale, scale); ctx.translate(-cx, -cy);
    }
    var rad = Math.max(3, cell * 0.18);
    for (var i = 0; i < cells.length; i++) {
      var x = ox + cells[i][0] * cell, y = oy + cells[i][1] * cell;
      rr(x + 1, y + 1, cell - 2, cell - 2, rad);
      ctx.fillStyle = fill; ctx.fill();
      if (line) { ctx.lineWidth = 1.5; ctx.strokeStyle = line; ctx.stroke(); }
      if (fill === COL.pieceFill || fill === COL.trayFill || fill === COL.heldFill) {
        rr(x + 3, y + 3, cell - 6, cell * 0.42, rad * 0.7);
        ctx.fillStyle = COL.pieceHi; ctx.fill();
      }
    }
    ctx.restore();
  }
  function drawBoard() {
    // 剪影目标
    var cells = game.puzzle.silhouette;
    for (var i = 0; i < cells.length; i++) {
      var x = L.boardOx + cells[i][0] * L.cell, y = L.boardOy + cells[i][1] * L.cell;
      rr(x + 1, y + 1, L.cell - 2, L.cell - 2, Math.max(3, L.cell * 0.18));
      ctx.fillStyle = COL.silFill; ctx.fill();
      ctx.lineWidth = 1.2; ctx.strokeStyle = COL.silLine; ctx.stroke();
    }
  }
  function drawPlaced() {
    game.pieces.forEach(function (p) {
      if (!p.placed) return;
      var cells = G.cellsAt(p.key, p.rot);
      var sc = 1;
      if (p.settleT > 0) { sc = 1 + 0.10 * p.settleT; p.settleT *= 0.86; if (p.settleT < 0.02) p.settleT = 0; }
      drawCells(cells, L.boardOx + p.bx * L.cell, L.boardOy + p.by * L.cell, L.cell, COL.pieceFill, COL.pieceLine, null, sc);
    });
  }
  function drawTray() {
    Object.keys(L.slots).forEach(function (id) {
      var s = L.slots[id]; var p = pieceById(+id);
      var cells = G.cellsAt(p.key, p.rot);
      drawCells(cells, s.ox, s.oy, s.cell, COL.trayFill, COL.trayLine);
    });
  }
  function drawHint() {
    if (!hintState) return;
    if (performance.now() > hintState.until) { hintState = null; return; }
    var p = pieceById(hintState.id);
    var cells = G.cellsAt(p.key, p.solRot);
    ctx.save(); ctx.globalAlpha = 0.55 + 0.25 * Math.sin(performance.now() / 180);
    drawCells(cells, L.boardOx + p.solX * L.cell, L.boardOy + p.solY * L.cell, L.cell, 'rgba(196,85,59,0.18)', COL.warm);
    ctx.restore();
  }
  function drawHeld() {
    if (!held) return;
    var p = pieceById(held.id);
    var cells = G.cellsAt(p.key, p.rot);
    var ox = held.px - held.offX, oy = held.py - held.offY;
    // 落点预览
    var ax = Math.round((ox - L.boardOx) / L.cell), ay = Math.round((oy - L.boardOy) / L.cell);
    var overBoard = ox >= L.boardOx - L.cell && ox <= L.boardOx + L.bw && oy >= L.boardOy - L.cell && oy <= L.boardOy + L.bh;
    if (overBoard) {
      var ok = game.canSettleAt(p, ax, ay, p.rot);
      ctx.save(); ctx.globalAlpha = 0.8;
      drawCells(cells, L.boardOx + ax * L.cell, L.boardOy + ay * L.cell, L.cell, ok ? COL.ghostOk : COL.ghostBad, null);
      ctx.restore();
    }
    drawCells(cells, ox, oy, L.cell, COL.heldFill, COL.heldLine);
  }
  function drawWinBloom() {
    var t = Math.min(1, (performance.now() - wonTime) / 700);
    ctx.save();
    ctx.globalAlpha = 0.12 + 0.5 * t;
    var cells = game.puzzle.silhouette;
    for (var i = 0; i < cells.length; i++) {
      var x = L.boardOx + cells[i][0] * L.cell, y = L.boardOy + cells[i][1] * L.cell;
      rr(x + 1, y + 1, L.cell - 2, L.cell - 2, Math.max(3, L.cell * 0.18));
      ctx.fillStyle = COL.warm; ctx.fill();
    }
    ctx.restore();
  }
  function pieceById(id) { for (var i = 0; i < game.pieces.length; i++) if (game.pieces[i].id === id) return game.pieces[i]; return null; }

  // ---------- 主循环 ----------
  function frame() {
    var cw = stage.clientWidth, ch = stage.clientHeight;
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
      canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
      canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    if (game) {
      computeLayout(cw, ch);
      drawBoard(); drawPlaced(); drawTray(); drawHint(); drawHeld();
      if (game.won) { drawWinBloom(); if (!winShown && performance.now() - wonTime > 720) showWin(); }
    }
    requestAnimationFrame(frame);
  }

  // ---------- 交互 ----------
  function evPos(e) {
    var r = canvas.getBoundingClientRect();
    var t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || e;
    return { x: t.clientX - r.left, y: t.clientY - r.top };
  }
  function hitPiece(px, py) {
    // 已放置
    for (var i = 0; i < game.pieces.length; i++) {
      var p = game.pieces[i]; if (!p.placed) continue;
      var cells = G.cellsAt(p.key, p.rot);
      for (var j = 0; j < cells.length; j++) {
        var x = L.boardOx + (p.bx + cells[j][0]) * L.cell, y = L.boardOy + (p.by + cells[j][1]) * L.cell;
        if (px >= x && px <= x + L.cell && py >= y && py <= y + L.cell) return { id: p.id, from: 'board' };
      }
    }
    // 托盘
    var ids = Object.keys(L.slots);
    for (var k = 0; k < ids.length; k++) {
      var s = L.slots[ids[k]];
      if (px >= s.ox && px <= s.ox + s.w && py >= s.oy && py <= s.oy + s.h) return { id: +ids[k], from: 'tray' };
    }
    return null;
  }
  function pieceOrigin(id, from) {
    var p = pieceById(id);
    if (from === 'board') return { x: L.boardOx + p.bx * L.cell, y: L.boardOy + p.by * L.cell };
    var s = L.slots[id]; return { x: s.ox, y: s.oy };
  }
  function onDown(e) {
    if (!game || game.won) return;
    e.preventDefault();
    audio.ensure();
    var pos = evPos(e);
    var hit = hitPiece(pos.x, pos.y);
    if (!hit) return;
    var o = pieceOrigin(hit.id, hit.from);
    held = { id: hit.id, from: hit.from, offX: pos.x - o.x, offY: pos.y - o.y,
             px: pos.x, py: pos.y, sx: pos.x, sy: pos.y, st: performance.now(), moved: false };
  }
  function onMove(e) {
    if (!held) return;
    e.preventDefault();
    var pos = evPos(e);
    held.px = pos.x; held.py = pos.y;
    var d = Math.hypot(pos.x - held.sx, pos.y - held.sy);
    if (!held.moved && d > TAP_DIST) {
      held.moved = true;
      if (held.from === 'board') game.unplace(held.id); // 提起：离开棋盘
    }
  }
  function onUp(e) {
    if (!held) return;
    e.preventDefault();
    var pos = evPos(e);
    var p = pieceById(held.id);
    if (!held.moved && (performance.now() - held.st) < TAP_MS) {
      // 轻点 = 旋转
      game.rotate(held.id); audio.rotate();
    } else {
      // 拖放
      var ox = pos.x - held.offX, oy = pos.y - held.offY;
      var ax = Math.round((ox - L.boardOx) / L.cell), ay = Math.round((oy - L.boardOy) / L.cell);
      var overBoard = ox >= L.boardOx - L.cell && ox <= L.boardOx + L.bw && oy >= L.boardOy - L.cell && oy <= L.boardOy + L.bh;
      if (overBoard && game.canSettleAt(p, ax, ay, p.rot)) {
        game.place(held.id, ax, ay); audio.place(game.actions);
        updateHud();
        if (game.won) { wonTime = performance.now(); audio.win(); }
      } else if (held.from === 'board' && !overBoard) {
        // 拖出棋盘外 = 放回托盘（已 unplace）
        audio.bad();
      } else if (overBoard) {
        audio.bad();
      }
    }
    held = null; updateHud();
  }
  canvas.addEventListener('mousedown', onDown);
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
  canvas.addEventListener('touchstart', onDown, { passive: false });
  canvas.addEventListener('touchmove', onMove, { passive: false });
  canvas.addEventListener('touchend', onUp, { passive: false });
  canvas.addEventListener('contextmenu', function (e) {
    e.preventDefault();
    var pos = evPos(e); var hit = hitPiece(pos.x, pos.y);
    if (hit) { game.rotate(hit.id); audio.rotate(); updateHud(); }
  });
  window.addEventListener('keydown', function (e) {
    if (e.key === 'r' || e.key === 'R') { if (held) { game.rotate(held.id); audio.rotate(); } }
    if (e.key === 'z' || e.key === 'Z') { doUndo(); }
    if (e.key === 'h' || e.key === 'H') { doHint(); }
  });

  // ---------- 按钮 ----------
  function doUndo() { if (game && !game.won && game.undo()) { audio.rotate(); updateHud(); } }
  function doHint() {
    if (!game || game.won) return;
    var h = game.hint();
    if (!h) { document.getElementById('hintBtn').textContent = '提示 0/' + game.hintLimit; return; }
    hintState = { id: h.id, until: performance.now() + 2600 };
    updateHud();
  }
  function doRestart() { if (game) { game.reset(); held = null; hintState = null; updateHud(); } }
  function doMenu() { buildLevelSelect(); show('levelsel'); }

  document.getElementById('undoBtn').onclick = doUndo;
  document.getElementById('hintBtn').onclick = doHint;
  document.getElementById('restartBtn').onclick = doRestart;
  document.getElementById('menuBtn').onclick = doMenu;
  document.getElementById('muteBtn').onclick = function () {
    audio.setMuted(!audio.muted);
    this.textContent = audio.muted ? '🔇' : '🔊';
  };
  document.getElementById('muteBtn').textContent = audio.muted ? '🔇' : '🔊';

  // ---------- 浮层 ----------
  function show(id) { ['start', 'win', 'levelsel'].forEach(function (k) { document.getElementById(k).classList.toggle('show', k === id); }); }
  function hideOverlays() { ['start', 'win', 'levelsel'].forEach(function (k) { document.getElementById(k).classList.remove('show'); }); }
  function buildLevelSelect() {
    var grid = document.getElementById('lvlGrid');
    grid.innerHTML = '';
    for (var i = 1; i <= 12; i++) {
      (function (i) {
        var open = unlocked(i);
        var el = document.createElement('button');
        el.className = 'lvlCell' + (open ? '' : ' locked');
        var st = bestStars(i);
        var stars = '';
        for (var s = 0; s < 3; s++) stars += (s < st ? '★' : '☆');
        el.innerHTML = '<div class="n">' + i + '</div><div class="s">' + (open ? stars : '🔒') + '</div>';
        if (open) el.onclick = function () { loadLevel(i); };
        grid.appendChild(el);
      })(i);
    }
  }
  function showWin() {
    winShown = true;
    var st = game.stars;
    var b = loadBest(); if (st > (b[level] || 0)) { b[level] = st; saveBest(b); }
    var starEl = document.getElementById('winStars');
    starEl.innerHTML = '';
    for (var s = 0; s < 3; s++) {
      var sp = document.createElement('span');
      sp.textContent = (s < st ? '★' : '☆');
      sp.className = (s < st ? 'on' : '');
      starEl.appendChild(sp);
    }
    document.getElementById('winTitle').textContent = '第 ' + level + ' 关 · 拼合完成';
    document.getElementById('winSub').textContent = '动作 ' + game.actions + ' / 最优 ' + game.puzzle.par + (st === 3 ? ' · 严丝合缝' : '');
    var next = document.getElementById('nextBtn');
    next.style.display = (level < 12) ? '' : 'none';
    show('win');
  }
  document.getElementById('startBtn').onclick = function () { buildLevelSelect(); show('levelsel'); };
  document.getElementById('replayBtn').onclick = function () { loadLevel(level); };
  document.getElementById('nextBtn').onclick = function () { if (level < 12) loadLevel(level + 1); else { buildLevelSelect(); show('levelsel'); } };
  document.getElementById('winMenuBtn').onclick = function () { buildLevelSelect(); show('levelsel'); };

  // ---------- 启动 ----------
  // 找到已解锁的最高关作为「继续」起点
  (function init() {
    var b = loadBest(); var cont = 1;
    for (var i = 1; i <= 12; i++) { if (b[i] >= 1) cont = i + 1; }
    if (cont > 12) cont = 12;
    window.__TANFIT = { loadLevel: loadLevel, getGame: function () { return game; }, best: b };
    // 预载第一关作为背景，再盖开始浮层
    loadLevel(1);
    show('start');
    requestAnimationFrame(frame);
  })();
})();
