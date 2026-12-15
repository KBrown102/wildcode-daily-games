// 319-carslide · UI 控制层（输入 / 主循环 / 自动解 / 覆盖层）
(function () {
  'use strict';
  var G = window.Game319, R = window.Render319, A = window.Audio319, N = G.N;

  var canvas, ctx, S = 0, dpr = 1;
  var st = null, drag = null, winAnim = null, animT = 0;
  var selected = -1;
  var auto = null;          // {queue, cd, onDone}
  var els = {};

  function $(id) { return document.getElementById(id); }

  function setup() {
    canvas = $('cv');
    ctx = canvas.getContext('2d');
    els.title = $('lvTitle'); els.moves = $('mV'); els.best = $('bV');
    els.opt = $('oV'); els.dots = $('dots'); els.overlay = $('overlay');
    els.oMoves = $('oMoves'); els.oStars = $('oStars'); els.oBest = $('oBest');
    els.oTitle = $('oTitle'); els.toast = $('toast');
    resize();
    window.addEventListener('resize', resize);
    bindInput();
    bindButtons();
    var start = 0;
    try { var q = new URLSearchParams(location.search).get('lv'); if (q) start = Math.max(0, Math.min(G.LEVELS.length - 1, parseInt(q, 10))); } catch (e) { }
    load(start);
    requestAnimationFrame(loop);
  }

  function resize() {
    var wrap = canvas.parentElement;
    var size = Math.min(wrap.clientWidth, wrap.clientHeight);
    size = Math.max(240, size);
    dpr = Math.min(window.devicePixelRatio || 1, 2.6);
    S = size;
    canvas.style.width = size + 'px';
    canvas.style.height = size + 'px';
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function cellPx() { return S / N; }

  function load(idx) {
    st = G.newGame(idx);
    drag = null; winAnim = null; selected = -1; auto = null;
    els.overlay.classList.remove('show');
    updateHUD();
    buildDots();
  }

  function updateHUD() {
    var names = ['起步', '热身', '错车', '拥堵', '环岛', '晚峰', '迷宫', '终局'];
    els.title.textContent = '第 ' + (st.index + 1) + ' 关 · ' + (names[st.index] || '');
    els.moves.textContent = st.moves;
    els.best.textContent = st.best == null ? '—' : st.best + ' 步';
    els.opt.textContent = st.opt > 0 ? st.opt + ' 步' : '—';
  }

  function buildDots() {
    var unlocked = G.loadUnlocked();
    els.dots.innerHTML = '';
    for (var i = 0; i < G.LEVELS.length; i++) {
      var b = document.createElement('button');
      b.className = 'dot' + (i === st.index ? ' cur' : '') + (i < unlocked ? '' : ' lock');
      b.textContent = (i < unlocked) ? (i + 1) : '🔒';
      (function (i) { b.onclick = function () { if (i < G.loadUnlocked()) { A.resume(); load(i); } }; })(i);
      els.dots.appendChild(b);
    }
  }

  // —— 输入 ——
  function posToCell(px, py) {
    var rect = canvas.getBoundingClientRect();
    var x = (px - rect.left) / rect.width * S;
    var y = (py - rect.top) / rect.height * S;
    return { c: Math.floor(x / cellPx()), r: Math.floor(y / cellPx()) };
  }

  function bindInput() {
    canvas.addEventListener('pointerdown', function (e) {
      A.resume();
      if (st.won || winAnim) return;
      var p = posToCell(e.clientX, e.clientY);
      var idx = G.carAt(st, p.r, p.c);
      if (idx < 0) { selected = -1; return; }
      selected = idx;
      var c = st.cars[idx];
      var range = G.freeRange(st.cars, idx);
      var cur = c.o === 'h' ? c.c : c.r;
      drag = { idx: idx, o: c.o, startX: e.clientX, startY: e.clientY, cur: cur, range: range, pos: cur };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var cell = cellPx();
      var rect = canvas.getBoundingClientRect();
      var delta;
      if (drag.o === 'h') delta = (e.clientX - drag.startX) / rect.width * S / cell;
      else delta = (e.clientY - drag.startY) / rect.height * S / cell;
      var np = drag.cur + delta;
      np = Math.max(drag.range[0], Math.min(drag.range[1], np));
      drag.pos = np;
    });
    function endDrag(e) {
      if (!drag) return;
      var target = Math.round(drag.pos);
      if (target !== drag.cur) {
        if (G.tryMove(st, drag.idx, target)) { A.click(); updateHUD(); maybeWin(); }
      }
      drag = null;
    }
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    window.addEventListener('keydown', function (e) {
      if (st.won || winAnim || selected < 0) return;
      var c = st.cars[selected];
      var cur = c.o === 'h' ? c.c : c.r;
      var d = 0;
      if (c.o === 'h') { if (e.key === 'ArrowLeft' || e.key === 'a') d = -1; else if (e.key === 'ArrowRight' || e.key === 'd') d = 1; }
      else { if (e.key === 'ArrowUp' || e.key === 'w') d = -1; else if (e.key === 'ArrowDown' || e.key === 's') d = 1; }
      if (d && G.tryMove(st, selected, cur + d)) { A.click(); updateHUD(); maybeWin(); }
    });
  }

  function maybeWin() {
    if (st.won && !winAnim) {
      winAnim = { t: 0 };
      A.win();
    }
  }

  function bindButtons() {
    $('btnPrev').onclick = function () { if (st.index > 0) { A.resume(); load(st.index - 1); } };
    $('btnNext').onclick = function () { if (st.index < G.LEVELS.length - 1 && st.index + 1 < G.loadUnlocked()) { A.resume(); load(st.index + 1); } };
    $('btnReset').onclick = function () { A.resume(); G.reset(st); updateHUD(); };
    $('btnUndo').onclick = function () { A.resume(); if (G.undo(st)) { A.thud(); updateHUD(); } };
    $('btnMute').onclick = function () {
      var m = A.toggleMute();
      $('btnMute').textContent = m ? '🔇' : '🔊';
      $('btnMute').setAttribute('aria-pressed', m ? 'true' : 'false');
    };
    $('btnMute').textContent = A.isMuted() ? '🔇' : '🔊';
    $('btnMute').setAttribute('aria-pressed', A.isMuted() ? 'true' : 'false');
    $('btnRetry').onclick = function () { G.reset(st); updateHUD(); els.overlay.classList.remove('show'); };
    $('btnNext2').onclick = function () {
      if (st.index < G.LEVELS.length - 1) { load(st.index + 1); }
      else els.overlay.classList.remove('show');
    };
  }

  // —— 主循环 ——
  var last = 0;
  function loop(ts) {
    var dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016; last = ts;
    stepAuto(dt);
    if (winAnim) {
      winAnim.t += dt;
      var red = st.cars.findIndex(function (c) { return c.id === 'R'; });
      var off = Math.min(1.2, winAnim.t / 0.55) * 1.4;
      drag = { idx: red, o: 'h', pos: (N - st.cars[red].len) + off };
      if (winAnim.t > 0.7 && !els.overlay.classList.contains('show')) showOverlay();
    }
    R.draw(ctx, S, st, drag, ts / 1000);
    requestAnimationFrame(loop);
  }

  function showOverlay() {
    var stars = G.starsFor(st.moves, st.opt);
    els.oTitle.textContent = '第 ' + (st.index + 1) + ' 关 · 脱困！';
    els.oMoves.textContent = st.moves + ' 步';
    els.oBest.textContent = st.best == null ? '—' : st.best + ' 步';
    var s = '';
    for (var i = 0; i < 3; i++) s += (i < stars ? '★' : '☆');
    els.oStars.textContent = s;
    els.oStars.className = 'stars s' + stars;
    $('btnNext2').style.display = (st.index < G.LEVELS.length - 1) ? '' : 'none';
    els.overlay.classList.add('show');
    buildDots();
  }

  // —— 自动解（浏览器探针接管）——
  function stepAuto(dt) {
    if (!auto || st.won) return;
    auto.cd -= dt;
    if (auto.cd > 0) return;
    auto.cd = 0.22;
    if (!auto.queue) {
      var sol = G.solve(st);
      if (!sol || sol.dist < 0) { auto = null; if (auto && auto.onDone) auto.onDone(false); return; }
      auto.queue = sol.path.slice();
    }
    if (!auto.queue.length) { auto = null; return; }
    var m = auto.queue.shift();
    if (G.tryMove(st, m.idx, m.pos)) { A.click(); updateHUD(); maybeWin(); }
    if (!auto.queue.length && st.won) { if (auto.onDone) auto.onDone(true); auto = null; }
  }

  // 探针 API
  window.CS319UI = {
    start: function (idx) { load(idx || 0); },
    getState: function () { return { index: st.index, moves: st.moves, won: st.won, opt: st.opt, best: st.best, cars: G.cloneCars(st.cars) }; },
    startAuto: function (onDone) { auto = { queue: null, cd: 0, onDone: onDone || null }; },
    isAuto: function () { return !!auto; },
    tryMove: function (idx, pos) { var ok = G.tryMove(st, idx, pos); if (ok) { updateHUD(); maybeWin(); } return ok; },
    setMute: function (m) { A.setMute(m); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup);
  else setup();
})();
