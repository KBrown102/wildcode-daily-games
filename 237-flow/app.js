(function () {
  'use strict';
  var PALETTE = [
    '#e6194b', '#3cb44b', '#4363d8', '#f58231', '#911eb4',
    '#42d4f4', '#f032e6', '#bfef45', '#fabed4', '#469990',
    '#dcbeff', '#9a6324'
  ];
  var LEVELS = [
    { rows: 5, cols: 5, k: 4 }, { rows: 5, cols: 5, k: 5 },
    { rows: 6, cols: 6, k: 5 }, { rows: 6, cols: 6, k: 6 },
    { rows: 7, cols: 7, k: 6 }, { rows: 7, cols: 7, k: 7 },
    { rows: 8, cols: 8, k: 6 }, { rows: 8, cols: 8, k: 8 },
    { rows: 9, cols: 9, k: 7 }, { rows: 9, cols: 9, k: 9 },
    { rows: 9, cols: 9, k: 10 }, { rows: 10, cols: 10, k: 9 },
    { rows: 10, cols: 10, k: 11 }
  ];

  var canvas = document.getElementById('board');
  var ctx = canvas.getContext('2d');
  var stage = document.getElementById('stage');
  var elLvl = document.getElementById('lvl');
  var elPairs = document.getElementById('pairs');
  var elFill = document.getElementById('fill');
  var elWin = document.getElementById('win');
  var elWinSub = document.getElementById('winSub');
  var btnMute = document.getElementById('btnMute');

  var game = null;
  var level = 0;
  var cell = 0, offX = 0, offY = 0, boardPx = 0;
  var dragging = false, lastR = -1, lastC = -1;
  var muted = false;
  var best = 1;
  try { best = parseInt(localStorage.getItem('flow_best') || '1', 10) || 1; } catch (e) {}
  try { muted = localStorage.getItem('flow_mute') === '1'; } catch (e) {}
  btnMute.textContent = muted ? '🔇' : '🔊';

  // Audio
  var actx = null;
  var PENTA = [523.25, 587.33, 659.25, 783.99, 880.0];
  function ensureAudio() {
    if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
    if (actx && actx.state === 'suspended') actx.resume();
  }
  function beep(freq, dur, type) {
    if (muted || !actx) return;
    var o = actx.createOscillator(), g = actx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.value = 0.18;
    o.connect(g); g.connect(actx.destination);
    var t = actx.currentTime;
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.18));
    o.start(t); o.stop(t + (dur || 0.18) + 0.02);
  }
  function noteFor(i) { return PENTA[Math.min(PENTA.length - 1, i % PENTA.length)]; }

  function newSeed() { return ((Date.now() ^ (Math.random() * 1e9)) >>> 0); }

  function loadPuzzle(lvIndex, seed) {
    if (lvIndex >= LEVELS.length) lvIndex = LEVELS.length - 1;
    level = lvIndex;
    var cfg = LEVELS[lvIndex];
    var puzzle = FlowGame.genPuzzle(cfg, seed != null ? seed : newSeed());
    game = new FlowGame.Game(puzzle);
    dragging = false;
    elWin.classList.add('hide');
    updateHud();
    layout();
  }

  function updateHud() {
    var total = game.colors.length;
    var conn = game.connectedCount();
    var N = game.rows * game.cols;
    var fillPct = Math.round(game.fillCount() / N * 100);
    elLvl.textContent = (level + 1);
    elPairs.textContent = conn + '/' + total;
    elFill.textContent = fillPct + '%';
  }

  function layout() {
    var margin = 10;
    var size = Math.min(stage.clientWidth, stage.clientHeight) - margin;
    size = Math.max(200, size);
    boardPx = size;
    var dpr = window.devicePixelRatio || 1;
    canvas.style.width = size + 'px';
    canvas.style.height = size + 'px';
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var span = Math.max(game.rows, game.cols);
    cell = boardPx / span;
    offX = (boardPx - cell * game.cols) / 2;
    offY = (boardPx - cell * game.rows) / 2;
  }

  function cx(c) { return offX + (c + 0.5) * cell; }
  function cy(r) { return offY + (r + 0.5) * cell; }

  function draw() {
    ctx.clearRect(0, 0, boardPx, boardPx);
    // board bg
    roundRect(0, 0, boardPx, boardPx, 14);
    ctx.fillStyle = '#161b27';
    ctx.fill();
    // grid cells
    for (var r = 0; r < game.rows; r++) {
      for (var c = 0; c < game.cols; c++) {
        var x = offX + c * cell, y = offY + r * cell;
        roundRect(x + 1.5, y + 1.5, cell - 3, cell - 3, 5);
        ctx.fillStyle = ((r + c) % 2 === 0) ? '#1d2433' : '#1b2230';
        ctx.fill();
      }
    }
    // paths
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (var i = 0; i < game.colors.length; i++) {
      var p = game.paths[i];
      if (!p || p.length === 0) continue;
      ctx.strokeStyle = PALETTE[i % PALETTE.length];
      ctx.lineWidth = cell * 0.40;
      ctx.beginPath();
      ctx.moveTo(cx(p[0][1]), cy(p[0][0]));
      for (var k = 1; k < p.length; k++) ctx.lineTo(cx(p[k][1]), cy(p[k][0]));
      ctx.stroke();
    }
    // endpoints
    for (var j = 0; j < game.colors.length; j++) {
      var col = game.colors[j];
      var col2 = PALETTE[j % PALETTE.length];
      drawEndpoint(col.a[1], col.a[0], col2);
      drawEndpoint(col.b[1], col.b[0], col2);
    }
    requestAnimationFrame(draw);
  }

  function drawEndpoint(c, r, color) {
    var x = cx(c), y = cy(r);
    ctx.beginPath();
    ctx.arc(x, y, cell * 0.30, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = Math.max(2, cell * 0.05);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, cell * 0.12, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fill();
  }

  function roundRect(x, y, w, h, rad) {
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  // ---- input ----
  function cellAt(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    var x = clientX - rect.left, y = clientY - rect.top;
    var c = Math.floor((x - offX) / cell);
    var r = Math.floor((y - offY) / cell);
    if (r < 0 || r >= game.rows || c < 0 || c >= game.cols) return null;
    return [r, c];
  }

  function onDown(e) {
    ensureAudio();
    var pos = cellAt(e.clientX, e.clientY);
    if (!pos) return;
    if (game.begin(pos[0], pos[1])) {
      dragging = true;
      lastR = pos[0]; lastC = pos[1];
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    }
  }

  function onMove(e) {
    if (!dragging) return;
    var pos = cellAt(e.clientX, e.clientY);
    if (!pos) return;
    var tr = pos[0], tc = pos[1];
    if (tr === lastR && tc === lastC) return;
    stepToward(tr, tc);
    updateHud();
  }

  function tryStep(nr, nc) {
    var before = game.connectedCount();
    var ok = game.extend(nr, nc);
    if (ok) {
      lastR = nr; lastC = nc;
      var after = game.connectedCount();
      if (after > before) beep(noteFor(after), 0.16);
    }
    return ok;
  }

  function stepToward(tr, tc) {
    var guard = 0;
    while ((lastR !== tr || lastC !== tc) && guard++ < 80) {
      var dR = Math.sign(tr - lastR), dC = Math.sign(tc - lastC);
      var firstR = lastR, firstC = lastC, secondR = lastR, secondC = lastC;
      if (Math.abs(tr - lastR) >= Math.abs(tc - lastC)) firstR += dR; else firstC += dC;
      if (tryStep(firstR, firstC)) continue;
      if (Math.abs(tr - lastR) >= Math.abs(tc - lastC)) secondC += dC; else secondR += dR;
      if (tryStep(secondR, secondC)) continue;
      break;
    }
  }

  function onUp(e) {
    if (!dragging) return;
    dragging = false;
    game.end();
    updateHud();
    if (game.complete()) onWin();
  }

  function onWin() {
    var N = game.rows * game.cols;
    var fillPct = Math.round(game.fillCount() / N * 100);
    var perfect = fillPct === 100;
    var lvNum = level + 1;
    if (lvNum > best) {
      best = lvNum;
      try { localStorage.setItem('flow_best', String(best)); } catch (e) {}
    }
    elWinSub.innerHTML = '第 ' + lvNum + ' 关 · 铺满 ' + fillPct + '%' +
      (perfect ? ' · 完美通关！' : '');
    elWin.classList.remove('hide');
    // arpeggio
    if (!muted) { for (var i = 0; i < 4; i++) setTimeout(function (n) { beep(noteFor(n + 1) * 1.0, 0.18); }, 90 * i, i); }
  }

  // buttons
  document.getElementById('btnReset').addEventListener('click', function () {
    game.reset(); dragging = false; elWin.classList.add('hide'); updateHud();
  });
  document.getElementById('btnNew').addEventListener('click', function () {
    loadPuzzle(level, newSeed());
  });
  document.getElementById('btnAgain').addEventListener('click', function () {
    loadPuzzle(level, newSeed());
  });
  document.getElementById('btnNext').addEventListener('click', function () {
    loadPuzzle(level + 1, newSeed());
  });
  btnMute.addEventListener('click', function () {
    muted = !muted;
    btnMute.textContent = muted ? '🔇' : '🔊';
    try { localStorage.setItem('flow_mute', muted ? '1' : '0'); } catch (e) {}
  });

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', layout);

  loadPuzzle(0, newSeed());
  requestAnimationFrame(draw);
})();
