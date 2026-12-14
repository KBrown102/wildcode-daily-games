/* ui.js — DOM 胶水层：输入 / 主循环 / 选关 / 存档 / 结算 / 探针钩子 */
(function () {
  'use strict';
  var G = window.SC318_GAME, A = window.SC318_AUDIO, R = window.SC318_RENDER;
  var SAVE = 'sc318v1';
  var st = null, auto = null, lastAuto = 0, resultShown = false;
  var aim = { active: false, mode: null, angle: 0, power: 0 };
  var dragStart = null;
  var keys = {};
  var lastWall = 0;
  var MAXPULL = G.MAXPULL;

  var cv = document.getElementById('cv');
  var elLvl = document.getElementById('lvlName');
  var elCollect = document.getElementById('collect');
  var elStrokes = document.getElementById('strokes');
  var elPar = document.getElementById('par');
  var elBest = document.getElementById('best');
  var elToast = document.getElementById('toast');
  var overlay = document.getElementById('overlay');
  var panel = document.getElementById('panel');
  var bMute = document.getElementById('bMute');
  var bRestart = document.getElementById('bRestart');
  var bLevels = document.getElementById('bLevels');
  var hint = document.getElementById('hint');

  function load() { try { return JSON.parse(localStorage.getItem(SAVE)) || { best: {}, unlocked: 1 }; } catch (e) { return { best: {}, unlocked: 1 }; } }
  function save(p) { try { localStorage.setItem(SAVE, JSON.stringify(p)); } catch (e) {} }
  var prog = load();

  function toast(m) {
    elToast.textContent = m; elToast.classList.remove('hidden');
    elToast.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { elToast.classList.remove('show'); }, 1300);
  }

  function start(level) {
    st = G.createState(level, { seed: (Date.now() & 0x7fffffff) });
    R.setLevel(st); R.setAim(null);
    auto = null; resultShown = false; aim.active = false; aim.mode = null;
    updateHud(); hideOverlay();
  }

  function updateHud() {
    if (!st) return;
    elLvl.textContent = '第 ' + (st.level + 1) + ' 关 · 标准杆 ' + st.par;
    elCollect.textContent = st.collectedCount + '/' + st.total;
    elStrokes.textContent = st.strokes;
    elPar.textContent = st.par;
    elBest.textContent = prog.best[st.level] || '—';
  }

  // —— 发射 ——
  function doShoot(angle, power) {
    var r = G.shoot(st, angle, power);
    if (!r.ok) { if (r.why === 'weak') return false; A.deny(); return false; }
    A.launch(power);
    aim.active = false; aim.mode = null; R.setAim(null);
    return true;
  }

  // —— 输入：拖拽（弹弓式）——
  cv.addEventListener('pointerdown', function (e) {
    A.init();
    if (!st || st.over || st.status !== 'ready') return;
    e.preventDefault();
    aim.active = true; aim.mode = 'drag';
    var _r = cv.getBoundingClientRect();
    dragStart = R.toWorld(e.clientX - _r.left, e.clientY - _r.top);
    updateDragAim(e);
  });
  cv.addEventListener('pointermove', function (e) {
    if (!aim.active || aim.mode !== 'drag') return;
    e.preventDefault(); updateDragAim(e);
  });
  function endDrag(e) {
    if (!aim.active || aim.mode !== 'drag') return;
    dragStart = null;
    if (aim.power > 0.06) doShoot(aim.angle, aim.power);
    else { aim.active = false; aim.mode = null; R.setAim(null); }
  }
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', endDrag);

  function updateDragAim(e) {
    var rect = cv.getBoundingClientRect();
    var w = R.toWorld(e.clientX - rect.left, e.clientY - rect.top);
    if (!dragStart) dragStart = w;
    var dx = dragStart.x - w.x, dy = dragStart.y - w.y; // 拖拽反方向 = 发射方向（力度只看拖了多远）
    aim.angle = Math.atan2(dy, dx);
    var worldDist = Math.hypot(dx, dy);
    var scn = Math.min(rect.width / G.W, rect.height / G.H);
    aim.power = Math.max(0, Math.min(1, (worldDist * scn) / MAXPULL));
    refreshAimPreview();
  }

  // —— 输入：键盘（WASD ≡ 方向键）——
  function keyOf(e) {
    var c = e.code || e.key;
    if (c === 'ArrowLeft' || c === 'a' || c === 'A' || c === 'KeyA') return 'left';
    if (c === 'ArrowRight' || c === 'd' || c === 'D' || c === 'KeyD') return 'right';
    if (c === 'ArrowUp' || c === 'w' || c === 'W' || c === 'KeyW') return 'up';
    if (c === 'ArrowDown' || c === 's' || c === 'S' || c === 'KeyS') return 'down';
    if (c === ' ' || c === 'Spacebar' || c === 'Space') return 'shoot';
    return null;
  }
  // 默认瞄准：指向剩余光点的质心
  function defaultAngle() {
    var sx = 0, sy = 0, n = 0;
    for (var i = 0; i < st.motes.length; i++) { if (!st.motes[i].collected) { sx += st.motes[i].x; sy += st.motes[i].y; n++; } }
    if (!n) return 0;
    return Math.atan2(sy / n - st.ball.y, sx / n - st.ball.x);
  }
  window.addEventListener('keydown', function (e) {
    var k = keyOf(e);
    if (!k) return;
    if (k === 'shoot') {
      if (st && !st.over && st.status === 'ready') {
        A.init();
        if (aim.mode !== 'key') { aim.mode = 'key'; aim.angle = defaultAngle(); aim.power = 0.6; }
        doShoot(aim.angle, aim.power);
      }
      e.preventDefault(); return;
    }
    keys[k] = true; e.preventDefault();
  });
  window.addEventListener('keyup', function (e) { var k = keyOf(e); if (k) keys[k] = false; });

  function handleKeyAim(dt) {
    if (!st || st.over || st.status !== 'ready') return;
    if (aim.mode === 'drag') return;
    var has = keys.left || keys.right || keys.up || keys.down;
    if (!has) { if (aim.mode === 'key') { aim.mode = null; aim.active = false; R.setAim(null); } return; }
    if (aim.mode !== 'key') { aim.mode = 'key'; aim.angle = defaultAngle(); aim.power = 0.6; }
    aim.active = true;
    var ROT = 2.2, PWR = 0.9;
    if (keys.left) aim.angle -= ROT * dt;
    if (keys.right) aim.angle += ROT * dt;
    if (keys.up) aim.power = Math.min(1, aim.power + PWR * dt);
    if (keys.down) aim.power = Math.max(0.05, aim.power - PWR * dt);
    refreshAimPreview();
  }

  function refreshAimPreview() {
    var sim = G.simulate(st, aim.angle, aim.power, 2.2);
    R.setAim({ active: true, angle: aim.angle, power: aim.power, points: sim.points });
  }

  // —— 事件音效 + 反馈 ——
  function onEvents(ev) {
    for (var i = 0; i < ev.length; i++) {
      var s = ev[i];
      if (s.type === 'collect') {
        A.collect(s.combo);
        R.burst(s.x, s.y, s.combo >= 2 ? ('连击 x' + s.combo) : '✦', '#FFC56B');
        updateHud();
      } else if (s.type === 'win') {
        setTimeout(showResult, 460);
      } else if (s.type === 'wall') {
        var now = performance.now(); if (now - lastWall > 90) { A.wall(); lastWall = now; }
      } else if (s.type === 'stop' || s.type === 'timeout') {
        updateHud();
      }
    }
  }

  // —— 结算 ——
  function showResult() {
    if (!st || resultShown) return;
    resultShown = true;
    var isBest = false;
    if (st.win && (prog.best[st.level] == null || st.strokes < prog.best[st.level])) { prog.best[st.level] = st.strokes; isBest = true; }
    if (st.win && prog.unlocked < st.level + 2) prog.unlocked = st.level + 2;
    if (prog.unlocked > 8) prog.unlocked = 8;
    save(prog); updateHud();

    var starHtml = '';
    for (var i = 0; i < 3; i++) starHtml += '<span class="' + (i < st.stars ? 'on' : 'off') + '">★</span>';
    var hasNext = st.win && st.level + 1 < 8;
    var msg = st.strokes <= st.par ? '低于标准杆，漂亮！' : (st.strokes <= st.par + Math.ceil(st.par * 0.7) ? '稳稳收光。' : '收光就好，下次少几杆。');
    panel.innerHTML =
      '<h2>星图拾光！</h2>' +
      '<div class="stars">' + starHtml + '</div>' +
      '<div class="big">' + st.strokes + ' <small>杆 / 标准 ' + st.par + '</small></div>' +
      '<p>收集 ' + st.total + ' 颗光点 · 得分 ' + st.score + (isBest ? ' · <b style="color:#FFC56B">最佳成绩！</b>' : '') + '</p>' +
      '<p>' + msg + '</p>' +
      '<div class="row">' +
      (hasNext ? '<button id="bBext">下一关 →</button>' : '') +
      '<button class="ghost" id="bRe">重玩</button>' +
      '<button class="ghost" id="bLv">选关</button>' +
      '</div>';
    overlay.classList.remove('hidden');
    var bBext = document.getElementById('bBext');
    if (bBext) bBext.onclick = function () { start(st.level + 1); };
    document.getElementById('bRe').onclick = function () { start(st.level); };
    document.getElementById('bLv').onclick = showLevels;
  }

  function showLevels() {
    var html = '<h2>选关</h2><p>已解锁 ' + Math.min(prog.unlocked, 8) + ' / 8 关</p><div class="lv-grid">';
    for (var i = 0; i < 8; i++) {
      var locked = i >= prog.unlocked;
      var b = prog.best[i];
      html += '<div class="lv' + (locked ? ' locked' : '') + '" data-lv="' + i + '">' +
        '<div class="n">' + (i + 1) + '</div>' +
        '<div class="s">' + (locked ? '🔒' : (b != null ? b + ' 杆' : '—')) + '</div></div>';
    }
    html += '</div><div class="row"><button class="ghost" id="bClose">返回</button></div>';
    panel.innerHTML = html;
    overlay.classList.remove('hidden');
    Array.prototype.forEach.call(panel.querySelectorAll('.lv:not(.locked)'), function (el) {
      el.onclick = function () { start(parseInt(el.getAttribute('data-lv'), 10)); };
    });
    document.getElementById('bClose').onclick = function () { if (st && !st.over) hideOverlay(); else showIntro(); };
  }

  function showIntro() {
    panel.innerHTML =
      '<h2>拾光 · 一弹星图</h2>' +
      '<p>夜色里散落着游移的光点。拖动收集器向后拉、松手弹射一颗拾光弹，让它在引力与反弹间穿行，把所有光点收进囊中。</p>' +
      '<p><b>拖拽</b>收集器往后拉再松手发射（拉得越远力越大）；也可<b>方向键 / WASD</b> 调角度与力度，<b>空格</b>发射。' +
      '瞄准时淡蓝虚线是飞行轨迹。收集越多连击越高，杆数越少星越多。</p>' +
      '<p>墙与岩会反弹，蓝色反射柱更弹。无限杆数，慢慢来。</p>' +
      '<div class="row"><button id="bGo">开球 →</button>' +
      '<button class="ghost" id="bLv2">选关</button></div>';
    overlay.classList.remove('hidden');
    document.getElementById('bGo').onclick = function () { start(0); };
    document.getElementById('bLv2').onclick = showLevels;
  }

  function hideOverlay() { overlay.classList.add('hidden'); }

  // —— 按钮 ——
  bRestart.addEventListener('click', function () { if (st) start(st.level); });
  bMute.addEventListener('click', function () {
    A.init(); var m = A.toggle();
    bMute.setAttribute('aria-pressed', m ? 'true' : 'false');
    bMute.textContent = m ? '🔇' : '♪';
  });
  bLevels.addEventListener('click', showLevels);

  // —— 主循环 ——
  var lastT = 0;
  function frame(now) {
    var dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 0.016; lastT = now;
    if (st) {
      if (st.status === 'rolling') { onEvents(G.update(st, dt)); }
      handleKeyAim(dt);
      if (auto && !st.over && st.status === 'ready') {
        if (now - lastAuto > 90) { auto(st); lastAuto = now; }
      }
      if (st.over && !resultShown) showResult();
    }
    R.draw(now);
    requestAnimationFrame(frame);
  }

  // —— 探针 / 自动化钩子 ——
  window.SC318 = {
    get state() { return st; },
    GAME: G,
    start: start,
    shoot: function (angle, power) { return doShoot(angle, power); },
    toWorld: function (px, py) { return R.toWorld(px, py); },
    setAuto: function (fn) { auto = fn; lastAuto = 0; resultShown = false; },
    isOver: function () { return st && st.over; },
    isWin: function () { return st && st.win; },
    aimState: function () { return { angle: aim.angle, power: aim.power, mode: aim.mode, active: aim.active }; },
    dbgKeys: function () { return { left: !!keys.left, right: !!keys.right, up: !!keys.up, down: !!keys.down, mode: aim.mode, angle: aim.angle }; },
    runKind: function (kind, level, seed) {
      start(level || 0);
      if (seed != null) { st = G.createState(level || 0, { seed: seed }); R.setLevel(st); }
      G.runAI(st, kind, 80); showResult(); return st;
    },
    // 让探针用浏览器主循环真实驱动强 AI 自动通关
    autoStrong: function () {
      window.SC318.setAuto(function (s) {
        if (s.status === 'ready') { var a = G.bestLaunch(s); G.shoot(s, a.angle, a.power); }
      });
    }
  };

  // boot
  R.setup(cv);
  function doResize() { R.resize(); }
  window.addEventListener('resize', doResize);
  doResize();
  if (A.isMuted()) { bMute.setAttribute('aria-pressed', 'true'); bMute.textContent = '🔇'; }
  showIntro();
  requestAnimationFrame(frame);
})();
