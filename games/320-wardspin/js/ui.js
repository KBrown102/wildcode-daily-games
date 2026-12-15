// 320-wardspin · UI / 输入 / 主循环（DOM 排 UI，Canvas 画世界）
(function () {
  'use strict';
  var G = window.Game320, R = window.Render320, A = window.Audio320, LEVELS = window.LEVELS;
  var cv = document.getElementById('cv');
  var ctx = cv.getContext('2d');
  var dpr = Math.min(2, window.devicePixelRatio || 1);
  var scale = 1;

  var st = null;
  var aimAngle = null;       // 指针拖拽目标角
  var aiming = false;
  var rotateDir = 0;         // 键盘转向
  var pulseReq = false;
  var autoFn = null;         // 探针接管
  var lastT = 0;

  function resize() {
    var wrap = cv.parentElement;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    var s = Math.min(wrap.clientWidth, wrap.clientHeight) || wrap.clientWidth || 600;
    cv.width = Math.round(s * dpr);
    cv.height = Math.round(s * dpr);
    scale = cv.width / 600;
    if (!R.__inited) { R.init(600, 600); R.__inited = true; }
  }
  window.addEventListener('resize', resize);

  // —— 输入 ——
  function toLogical(e) {
    var rect = cv.getBoundingClientRect();
    var x = (e.clientX - rect.left) / rect.width * 600;
    var y = (e.clientY - rect.top) / rect.height * 600;
    return { x: x, y: y, ang: Math.atan2(y - 300, x - 300), dist: Math.hypot(x - 300, y - 300) };
  }
  function firstGesture() { A.init(); A.resume(); }

  cv.addEventListener('pointerdown', function (e) {
    firstGesture();
    var p = toLogical(e);
    if (p.dist < 50) { pulseReq = true; return; }   // 点核心 = 脉冲
    aiming = true; aimAngle = p.ang;
    cv.setPointerCapture && cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener('pointermove', function (e) {
    if (!aiming) return;
    aimAngle = toLogical(e).ang;
  });
  function endAim() { aiming = false; }
  cv.addEventListener('pointerup', endAim);
  cv.addEventListener('pointercancel', endAim);

  window.addEventListener('keydown', function (e) {
    firstGesture();
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') rotateDir = -1;
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') rotateDir = 1;
    else if (e.code === 'Space') { pulseReq = true; e.preventDefault(); }
    else if (e.code === 'KeyR') retry();
    else if (e.code === 'KeyN') next();
  });
  window.addEventListener('keyup', function (e) {
    if ((e.code === 'ArrowLeft' || e.code === 'KeyA') && rotateDir === -1) rotateDir = 0;
    if ((e.code === 'ArrowRight' || e.code === 'KeyD') && rotateDir === 1) rotateDir = 0;
  });

  // —— DOM 引用 ——
  var el = function (id) { return document.getElementById(id); };
  var muteBtn = el('btnMute');
  function applyMute(b) {
    A.setMuted(b);
    muteBtn.textContent = b ? '🔇' : '🔊';
    muteBtn.setAttribute('aria-pressed', b ? 'true' : 'false');
    try { localStorage.setItem('ws320_mute', b ? '1' : '0'); } catch (e) { }
  }
  (function () { try { applyMute(localStorage.getItem('ws320_mute') === '1'); } catch (e) { } })();
  muteBtn.addEventListener('click', function () { applyMute(muteBtn.getAttribute('aria-pressed') !== 'true'); });

  el('btnPulse').addEventListener('click', function () { firstGesture(); pulseReq = true; });
  el('btnReset').addEventListener('click', retry);
  el('btnNext').addEventListener('click', next);
  el('btnNext2').addEventListener('click', next);
  el('btnPrev').addEventListener('click', prev);
  el('btnRetry').addEventListener('click', retry);

  // —— 流程 ——
  function start(idx) {
    idx = Math.max(0, Math.min(LEVELS.length - 1, idx));
    st = G.newGame(idx);
    st.best = G.loadBest(idx);
    aimAngle = null; aiming = false; rotateDir = 0; pulseReq = false;
    el('overlay').classList.add('hidden');
    el('lvTitle').textContent = st.level.name;
    refreshDots();
    updateHUD();
  }
  function retry() { if (st) start(st.index); }
  function next() { if (st && st.index < LEVELS.length - 1) start(st.index + 1); else if (st) start(st.index); }
  function prev() { if (st && st.index > 0) start(st.index - 1); else if (st) start(st.index); }

  function refreshDots() {
    var box = el('dots'); box.innerHTML = '';
    var unlocked = G.loadUnlocked();
    for (var i = 0; i < LEVELS.length; i++) {
      var d = document.createElement('div');
      d.className = 'dot' + (st && i === st.index ? ' cur' : '') + (i >= unlocked ? ' lock' : '');
      d.textContent = (i + 1);
      var best = G.loadBest(i);
      if (best != null) { var s = document.createElement('span'); s.className = 'ds'; s.textContent = best; d.appendChild(s); }
      (function (ii) { d.addEventListener('click', function () { if (ii < unlocked) start(ii); }); })(i);
      box.appendChild(d);
    }
  }

  function updateHUD() {
    el('sParry').textContent = st.parries;
    el('sCombo').textContent = st.combo;
    el('sInteg').textContent = Math.max(0, st.integrity);
    el('sBest').textContent = st.best == null ? '—' : st.best;
  }

  function showOverlay() {
    var ov = el('overlay'); ov.classList.remove('hidden');
    el('oTitle').textContent = st.won ? '守住了！' : '核心失守';
    el('oStars').textContent = st.won ? '★★★☆☆☆'.slice(3 - st.stars, 6 - st.stars) : '——';
    el('oParries').textContent = st.parries;
    el('oHits').textContent = st.hits;
    el('oScore').textContent = st.score;
    el('oBest').textContent = st.best == null ? '—' : st.best;
    el('oTip').textContent = st.won
      ? (st.stars === 3 ? '零失误，完美的回旋之守。' : '再少受几击就能拿满三星。')
      : '护盾撑不住了——盯紧最先到环的那颗弹丸，提前把盾转过去。';
    el('btnNext2').style.display = (st.won && st.index < LEVELS.length - 1) ? '' : 'none';
  }

  // —— 主循环 ——
  function frame(t) {
    if (!lastT) lastT = t;
    var dt = (t - lastT) / 1000; lastT = t;
    if (dt > 0.05) dt = 0.05;

    if (st) {
      var input = null;
      if (autoFn) {
        input = autoFn(st) || null;
      } else {
        if (aimAngle != null) input = { aimAngle: aimAngle };
        else if (rotateDir) input = { rotateDir: rotateDir };
        if (pulseReq) { input = input || {}; input.pulse = true; pulseReq = false; }
      }

      var before = { p: st.parries, h: st.hits, pu: st.pulses };
      G.update(st, dt, input);

      if (st.parries > before.p) A.playParry(st.combo);
      if (st.hits > before.h) A.playHit();
      if (st.pulses > before.pu) A.playPulse();
      if (st.over && !st._announced) {
        st._announced = true;
        if (st.won) A.playWin(); else A.playFail();
        refreshDots(); showOverlay();
      }

      ctx.setTransform(scale, 0, 0, scale, 0, 0);   // 逻辑 600 坐标 → 整块画布
      R.draw(ctx, st, t);
      updateHUD();
    }
    requestAnimationFrame(frame);
  }

  // —— 探针钩子 ——
  window.Game320UI = {
    start: start,
    retry: retry,
    next: next,
    setAuto: function (fn) { autoFn = fn; },
    clearAuto: function () { autoFn = null; },
    getState: function () {
      if (!st) return null;
      return {
        over: st.over, won: st.won, failed: st.failed, hits: st.hits,
        parries: st.parries, score: st.score, stars: st.stars, index: st.index,
        integrity: st.integrity, energy: st.energy, time: st.time,
        projectiles: st.projectiles.length, combo: st.combo
      };
    },
    isReady: function () { return !!st; }
  };

  resize();
  start(0);
  requestAnimationFrame(frame);
})();
