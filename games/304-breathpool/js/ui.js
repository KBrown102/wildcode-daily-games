/* 304-breathpool · ui.js —— DOM/CSS HUD + 输入 + 选关 + 结算 + 存档 */
(function () {
  'use strict';
  var G = window.SC304, R = window.SCR, A = window.SCA;
  var K = G.K, W = G.W, H = G.H;
  var LS = 'sc304_breathpool_v1';

  var $ = function (id) { return document.getElementById(id); };
  var stage = $('stage'), cv = $('cv'), ctx = cv.getContext('2d');

  var save = { best: {}, unlocked: 1, muted: false };
  try {
    var raw = localStorage.getItem(LS);
    if (raw) { var o = JSON.parse(raw); if (o && typeof o === 'object') { save.best = o.best || {}; save.unlocked = o.unlocked || 1; save.muted = !!o.muted; } }
  } catch (e) { }
  function persist() { try { localStorage.setItem(LS, JSON.stringify(save)); } catch (e) { } }

  var st = null, sc = 1, inv = 1, raf = 0, last = 0, running = false, paused = false;
  var autoHook = null;   // 探针用：接管主循环输入

  // ---------- 舞台缩放（inverse-scale） ----------
  function layout() {
    var vw = window.innerWidth, vh = window.innerHeight;
    var vhv = window.innerHeight;
    document.documentElement.style.setProperty('--vh', vhv * 0.01 + 'px');
    var pad = 0;
    sc = Math.min((vw - pad) / W, (vh - pad) / H);
    sc = Math.max(0.30, Math.min(1.35, sc));
    inv = 1 / sc;
    stage.style.setProperty('--sc', sc);
    stage.style.setProperty('--inv', inv);
    var compact = sc < 0.8;
    document.body.classList.toggle('compact', compact);
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    var backing = Math.ceil(W * Math.min(dpr * sc, 2.6));
    if (cv.width !== backing) {
      cv.width = backing;
      cv.height = Math.round(backing * H / W);
    }
    ctx.setTransform(cv.width / W, 0, 0, cv.width / W, 0, 0);
  }

  // ---------- 主循环 ----------
  function frame(ts) {
    raf = requestAnimationFrame(frame);
    var dt = (ts - last) / 1000; last = ts;
    if (!(dt > 0)) dt = 0.016;
    if (dt > 0.05) dt = 0.05;
    if (!st) return;
    if (!paused && !st.over) {
      if (autoHook) autoHook(st, dt);
      applyKeys(dt);
      G.update(st, dt);
      consumeAudio();
      if (st.over) onOver();
      syncHud();
    }
    R.draw(ctx, st, dt);
  }

  function consumeAudio() {
    for (var i = 0; i < st.events.length; i++) {
      var e = st.events[i];
      if (e.type === 'wave') A.wave();
      else if (e.type === 'hit') { if (e.delta > 0.05) A.good(noteOf(e.id), Math.abs(e.delta)); else if (e.delta < -0.05) A.bad(); }
      else if (e.type === 'lit') A.lit(noteOf(e.id));
      else if (e.type === 'denied') A.denied();
    }
  }
  function noteOf(id) { return st.lamps[id] ? st.lamps[id].note : 0; }

  // ---------- HUD ----------
  function syncHud() {
    $('hLevel').textContent = '第 ' + (st.idx + 1) + ' 关 · ' + st.cfg.name;
    $('hLamp').textContent = st.litCount + ' / ' + st.lamps.length;
    $('hTime').textContent = Math.max(0, Math.ceil(st.time - st.t)) + 's';
    var q = Math.max(0, Math.min(1, st.qi / st.qiMax));
    $('qiFill').style.width = (q * 100).toFixed(1) + '%';
    $('qiBar').classList.toggle('low', q < 0.24);
    $('hWave').textContent = st.wavesUsed;
  }

  // ---------- 开局 / 结算 ----------
  function start(idx) {
    st = G.create(idx);
    paused = false;
    R.reset();
    $('over').classList.add('hide');
    $('startMask').classList.add('hide');
    $('tip').textContent = st.cfg.line;
    syncHud();
    A.resume(); A.startPad();
    if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
  }

  function onOver() {
    var s = G.score(st), n = G.starOf(st);
    var key = 'L' + st.idx;
    if (!save.best[key] || s > save.best[key]) save.best[key] = s;
    if (st.win && st.idx + 1 >= save.unlocked) save.unlocked = Math.min(G.LEVELS.length, st.idx + 2);
    persist();
    var notes = st.litOrder.map(function (id) { return st.lamps[id].note; });
    A.win(notes);
    $('rTitle').textContent = st.win ? '满池' : '天亮了';
    $('rSub').textContent = st.win ? st.cfg.line : '还剩 ' + (st.lamps.length - st.litCount) + ' 盏没亮。' + st.cfg.line;
    $('rStar').textContent = st.win ? ('★★★☆☆☆'.slice(3 - n, 6 - n)) : '☆☆☆';
    $('rScore').textContent = s;
    $('rBest').textContent = save.best[key] || s;
    var rows = [
      ['点亮', st.litCount + ' / ' + st.lamps.length + '　×100'],
      ['通关', st.win ? '+260' : '—'],
      ['余息', st.win ? '+' + Math.round(200 * st.qi / st.qiMax) : '—'],
      ['余时', st.win ? '+' + Math.round(160 * Math.max(0, (st.time - st.t) / st.time)) : '—'],
      ['省力', st.win ? '+' + Math.round(220 * st.lamps.length / Math.max(1, st.wavesUsed)) + '（' + st.wavesUsed + ' 波）' : '—']
    ];
    $('rTable').innerHTML = rows.map(function (r) {
      return '<div class="tr"><span>' + r[0] + '</span><b>' + r[1] + '</b></div>';
    }).join('');
    var mel = $('rMelody');
    mel.disabled = !(st.litOrder.length > 0);
    mel.onclick = function () { A.resume(); A.win(notes); };
    var nx = $('rNext');
    nx.style.display = (st.win && st.idx + 1 < G.LEVELS.length) ? '' : 'none';
    nx.onclick = function () { start(st.idx + 1); };
    buildLevels();
    $('over').classList.remove('hide');
  }

  // ---------- 选关 ----------
  function buildLevels() {
    var box = $('lvBox');
    if (!box) return;
    box.innerHTML = '';
    for (var i = 0; i < G.LEVELS.length; i++) {
      var L = G.LEVELS[i];
      var locked = (i + 1) > save.unlocked;
      var d = document.createElement('button');
      d.className = 'lv' + (locked ? ' lock' : '');
      var b = save.best['L' + i];
      var stars = 0;
      if (b) { for (var k = 0; k < 3; k++) if (b >= G.STARS[i][k]) stars = k + 1; }
      d.innerHTML = '<i>' + (i + 1) + '</i><span>' + L.name + '</span><em>' + (b ? ('★★★'.slice(0, stars) + ' ' + b) : (locked ? '未启' : '未玩')) + '</em>';
      if (locked) { d.disabled = true; }
      else d.onclick = (function (ii) { return function () { start(ii); }; })(i);
      box.appendChild(d);
    }
  }

  // ---------- 输入 ----------
  function toWorld(clientX, clientY) {
    var r = cv.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(W, (clientX - r.left) / r.width * W)),
      y: Math.max(0, Math.min(H, (clientY - r.top) / r.height * H))
    };
  }

  var keys = {};
  function keyOf(e) {
    var k = (e.code || '') + '|' + (e.key || '');
    if (/ArrowLeft|^KeyA/i.test(e.code || '') || e.key === 'a' || e.key === 'A') return 'L';
    if (/ArrowRight|^KeyD/i.test(e.code || '') || e.key === 'd' || e.key === 'D') return 'R';
    if (/ArrowUp|^KeyW/i.test(e.code || '') || e.key === 'w' || e.key === 'W') return 'U';
    if (/ArrowDown|^KeyS/i.test(e.code || '') || e.key === 's' || e.key === 'S') return 'D';
    if (e.code === 'Space' || e.key === ' ' || e.key === 'Enter') return 'F';
    return null;
  }
  window.addEventListener('keydown', function (e) {
    var k = keyOf(e);
    if (!k) return;
    e.preventDefault();
    if (k === 'F') { if (st && !st.over && !paused) { A.resume(); G.sendWave(st, st.cursor.x, st.cursor.y); } return; }
    keys[k] = true;
  });
  window.addEventListener('keyup', function (e) { var k = keyOf(e); if (k) keys[k] = false; });
  window.addEventListener('blur', function () { keys = {}; });

  function applyKeys(dt) {
    if (!st || st.over) return;
    var v = 340 * dt;
    var dx = (keys.R ? 1 : 0) - (keys.L ? 1 : 0);
    var dy = (keys.D ? 1 : 0) - (keys.U ? 1 : 0);
    if (dx || dy) {
      var n = Math.sqrt(dx * dx + dy * dy) || 1;
      st.cursor.x = Math.max(6, Math.min(W - 6, st.cursor.x + dx / n * v));
      st.cursor.y = Math.max(6, Math.min(H - 6, st.cursor.y + dy / n * v));
    }
  }

  var dragging = false;
  function sendAt(cx, cy) {
    if (!st || st.over || paused) return;
    var p = toWorld(cx, cy);
    st.cursor.x = p.x; st.cursor.y = p.y;
    A.resume();
    G.sendWave(st, p.x, p.y);
  }
  cv.addEventListener('pointerdown', function (e) {
    dragging = true;
    try { cv.setPointerCapture(e.pointerId); } catch (err) { }
    sendAt(e.clientX, e.clientY);
    e.preventDefault();
  });
  cv.addEventListener('pointermove', function (e) {
    if (!st) return;
    var p = toWorld(e.clientX, e.clientY);
    st.cursor.x = p.x; st.cursor.y = p.y;
    if (dragging && st.qi >= K.QI_COST && st.cd <= 0) { /* 拖着不连发，必须重新点 */ }
  });
  cv.addEventListener('pointerup', function () { dragging = false; });
  cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  // ---------- 按钮 ----------
  $('bAgain').onclick = function () { start(st ? st.idx : 0); };
  $('bLevels').onclick = function () { $('over').classList.add('hide'); $('startMask').classList.remove('hide'); buildLevels(); };
  $('bMute').onclick = function () {
    save.muted = !save.muted; persist(); A.setMuted(save.muted);
    $('bMute').textContent = save.muted ? '♪ 关' : '♪ 开';
  };
  $('bPause').onclick = function () { paused = !paused; $('bPause').textContent = paused ? '继续' : '歇一下'; };
  $('rRetry').onclick = function () { start(st.idx); };
  $('rLevels').onclick = function () { $('over').classList.add('hide'); $('startMask').classList.remove('hide'); buildLevels(); };

  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', function () { setTimeout(layout, 200); });

  // ---------- 启动 ----------
  A.setMuted(save.muted);
  $('bMute').textContent = save.muted ? '♪ 关' : '♪ 开';
  buildLevels();
  layout();
  st = G.create(0);
  R.reset();
  syncHud();
  $('tip').textContent = G.LEVELS[0].line;
  running = true; last = performance.now(); raf = requestAnimationFrame(frame);

  // 探针钩子
  window.SCUI = {
    start: start,
    getState: function () { return st; },
    getScale: function () { return sc; },
    setAuto: function (fn) { autoHook = fn; },
    isPaused: function () { return paused; },
    setPaused: function (p) { paused = !!p; },
    save: save, persist: persist,
    sendAt: function (x, y) { if (st) return G.sendWave(st, x, y); return false; }
  };
})();
