/*
 * ui.js — 312-beatbloom 主循环 / 输入 / HUD / 关卡流程（浏览器端）
 * DOM 排界面 + Canvas 画世界；响应式缩放（逻辑 960×600）。
 */
(function () {
  'use strict';
  var GAME = window.GAME312, R = window.BBRender, A = window.BBAudio;
  var W = R.W, H = R.H;
  var cv = document.getElementById('cv');
  var ctx = cv.getContext('2d');
  var stage = document.getElementById('stage');
  var dpr = Math.min(window.devicePixelRatio || 1, 2.6);

  var st = GAME.createState();
  var last = 0, lastBeat = -1, resultShown = false;
  var best = loadBest(), unlocked = loadUnlocked();

  // —— 缩放 ——
  function fit() {
    var vw = window.innerWidth, vh = window.innerHeight;
    var sc = Math.min(vw / W, vh / H);
    if (sc > 1.18) sc = 1.18;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    stage.style.width = W + 'px'; stage.style.height = H + 'px';
    stage.style.transform = 'translate(-50%,-50%) scale(' + sc + ')';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', fit);

  // —— 持久化 ——
  function loadBest() { try { return JSON.parse(localStorage.getItem('bb_best') || '{}'); } catch (e) { return {}; } }
  function saveBest() { try { localStorage.setItem('bb_best', JSON.stringify(best)); } catch (e) {} }
  function loadUnlocked() { var v = 1; try { v = parseInt(localStorage.getItem('bb_unlocked') || '1', 10) || 1; } catch (e) {} return Math.max(1, v); }
  function saveUnlocked() { try { localStorage.setItem('bb_unlocked', String(unlocked)); } catch (e) {} }

  // —— 输入 ——
  function doPress(lane) {
    if (!st.playing) return;
    var res = GAME.press(st, lane);
    if (res === 'perfect' || res === 'good') A.playHit(res, lane);
  }
  window.addEventListener('keydown', function (e) {
    A.unlock();
    var k = e.key;
    if (k === 'a' || k === 'A' || k === 'ArrowLeft') { doPress(0); e.preventDefault(); }
    else if (k === 'l' || k === 'L' || k === 'ArrowRight') { doPress(1); e.preventDefault(); }
  });
  cv.addEventListener('pointerdown', function (e) {
    A.unlock();
    if (!st.playing) return;
    var rect = cv.getBoundingClientRect();
    var lx = (e.clientX - rect.left) / rect.width * W;
    doPress(lx < W / 2 ? 0 : 1);
  });

  // —— 静音 ——
  var bMute = document.getElementById('bMute');
  A.loadMute();
  function syncMute() { bMute.textContent = A.isMuted() ? '🔇' : '♪'; bMute.setAttribute('aria-pressed', A.isMuted() ? 'true' : 'false'); }
  bMute.addEventListener('click', function () { A.setMuted(!A.isMuted()); syncMute(); });
  syncMute();

  // —— 关卡流程 ——
  function startLevel(idx) {
    if (idx >= GAME.LEVELS.length) idx = 0;
    GAME.startLevel(st, idx);
    R.resetLevel();
    lastBeat = -1; resultShown = false;
    document.getElementById('overlay').classList.add('hidden');
    document.getElementById('result').classList.add('hidden');
    var params = new URLSearchParams(location.search);
    var ai = params.get('ai');
    if (ai === 'perfect' || ai === 'random') GAME.setAI(st, ai);
  }

  function showResult() {
    var r = st.result || { stars: 0, acc: 0 };
    best[st.level] = Math.max(best[st.level] || 0, r.stars);
    saveBest();
    if (st.level + 1 < GAME.LEVELS.length) { unlocked = Math.max(unlocked, st.level + 2); saveUnlocked(); }
    var res = document.getElementById('result');
    document.getElementById('rTitle').textContent = '《' + st.name + '》落幕';
    document.getElementById('rStars').textContent = starStr(r.stars);
    document.getElementById('rScore').textContent = st.score;
    document.getElementById('rCombo').textContent = st.maxCombo;
    document.getElementById('rAcc').textContent = Math.round(r.acc * 100) + '%';
    var next = document.getElementById('bNext');
    if (st.level + 1 < GAME.LEVELS.length) { next.style.display = ''; next.textContent = '下一座 · ' + GAME.LEVELS[st.level + 1].name; }
    else { next.style.display = 'none'; }
    res.classList.remove('hidden');
  }
  function starStr(n) { var s = ''; for (var i = 0; i < 3; i++) s += i < n ? '★' : '☆'; return s; }

  // —— 选关界面 ——
  function buildMenu() {
    var box = document.getElementById('levels');
    box.innerHTML = '';
    GAME.LEVELS.forEach(function (L, i) {
      var b = document.createElement('button');
      b.className = 'lvl';
      var locked = i >= unlocked;
      if (locked) b.classList.add('locked');
      b.innerHTML = '<span class="ln">' + (i + 1) + '. ' + L.name + '</span>' +
        '<span class="ls">' + (locked ? '🔒' : starStr(best[i] || 0)) + '</span>' +
        '<span class="lb">' + L.bpm + ' BPM</span>';
      if (!locked) b.addEventListener('click', function () { startLevel(i); });
      box.appendChild(b);
    });
    document.getElementById('menuHint').textContent = '跟着节拍敲：左键 A/← 或点左半屏，右键 L/→ 或点右半屏。命中的音符会唤醒一座夜花园。';
  }
  document.getElementById('bRetry').addEventListener('click', function () { startLevel(st.level); });
  document.getElementById('bMenu').addEventListener('click', function () {
    document.getElementById('result').classList.add('hidden');
    buildMenu(); document.getElementById('overlay').classList.remove('hidden');
  });
  document.getElementById('bNext').addEventListener('click', function () { startLevel(st.level + 1); });

  // —— HUD ——
  function updateHUD() {
    document.getElementById('hScore').textContent = st.score;
    document.getElementById('hCombo').textContent = st.combo > 1 ? (st.combo + ' 连') : '';
    document.getElementById('hLevel').textContent = st.name || '';
    var done = st.perfect + st.good + st.miss;
    var pct = st.total ? (done / st.total) * 100 : 0;
    document.getElementById('progFill').style.width = pct + '%';
  }

  // —— 主循环 ——
  function frame(now) {
    var dt = (now - last) / 1000; last = now;
    if (!(dt >= 0)) dt = 0;
    GAME.update(st, dt);
    if (st.playing && st.beatDur) {
      var bi = Math.floor(st.time / st.beatDur);
      if (bi !== lastBeat) { lastBeat = bi; A.tick(); }
    }
    if (st.finished && !resultShown) { showResult(); resultShown = true; }
    R.draw(ctx, st, now / 1000, dt);
    updateHUD();
    requestAnimationFrame(frame);
  }

  // —— 启动 ——
  fit();
  R.init();
  buildMenu();
  var params = new URLSearchParams(location.search);
  var aiUrl = params.get('ai');
  if (aiUrl === 'perfect' || aiUrl === 'random') {
    startLevel(0); // 探针：直接进入自动托管
  }
  // 暴露给探针
  window.__bb = {
    state: st, GAME: GAME, press: doPress, start: startLevel,
    info: function () {
      return { score: st.score, combo: st.combo, maxCombo: st.maxCombo, perfect: st.perfect, good: st.good, miss: st.miss, total: st.total, playing: st.playing, finished: st.finished, result: st.result, level: st.level, time: st.time, endTime: st.endTime };
    }
  };
  requestAnimationFrame(frame);
})();
