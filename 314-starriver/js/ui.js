// 星河·一灯引 —— 界面与流程层（DOM HUD + 状态机 + 输入 + 自动托管钩子）
(function () {
  'use strict';
  const SC = window.SC314, R = SC.render, A = SC.audio;
  const U = {};
  const SEED = 20260920;
  const LS = 'sc314v1';
  let cv, stage, st, scene = 'menu', autoMode = null, lastT = 0;
  let pointer = { x: 450, y: 310 };
  let litSet = new Set();
  let data = load();

  function load() { try { return JSON.parse(localStorage.getItem(LS)) || { best: {}, unlocked: 0, mute: false }; } catch (e) { return { best: {}, unlocked: 0, mute: false }; } }
  function save() { try { localStorage.setItem(LS, JSON.stringify(data)); } catch (e) { } }
  function $(id) { return document.getElementById(id); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  const CLOSE = [
    '你放的灯，替夜空记住了那些字。',
    '河很长，你只照亮了一小段，也够了。',
    '风把没点的字吹散了，下回再来认。',
    '星河不急，你也不急。',
    '这一程，灯比字更暖。'
  ];

  function fit() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = SC.W * dpr; cv.height = SC.H * dpr;
    if (R) R._dpr = dpr;
    const sc = Math.min(window.innerWidth / SC.W, window.innerHeight / SC.H);
    stage.style.transform = 'scale(' + sc + ')';
  }

  U.boot = function () {
    cv = $('cv'); stage = $('stage');
    fit(); R.init(cv); A.init(); A.setMute(!!data.mute);
    if (data.mute) { $('bMute').textContent = '✕'; $('bMute').setAttribute('aria-pressed', 'true'); }
    window.addEventListener('resize', fit);
    wire();
    buildGrid();
    requestAnimationFrame(loop);
  };

  function wire() {
    $('btnStart').onclick = function () { start(0); };
    $('bMute').onclick = function () {
      const m = A.toggleMute(); data.mute = m; save();
      $('bMute').textContent = m ? '✕' : '♪'; $('bMute').setAttribute('aria-pressed', m ? 'true' : 'false');
    };
    $('btnRetry').onclick = function () { start(st.level); };
    $('btnNext').onclick = function () { if (st.level < 7) start(st.level + 1); else showMenu(); };
    $('btnMenu').onclick = showMenu;
    cv.addEventListener('pointermove', function (e) {
      const p = map(e); pointer.x = p.x; pointer.y = p.y;
      if (scene === 'playing' && st) st.aimY = p.y;
    });
    cv.addEventListener('pointerdown', function (e) {
      e.preventDefault(); A.resume();
      const p = map(e); pointer.x = p.x; pointer.y = p.y;
      if (scene === 'playing' && st) { if (SC.releaseAt(st, p.x, p.y)) A.release(); }
    });
    cv.style.touchAction = 'none';
  }

  function map(e) {
    const rect = cv.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width * SC.W;
    const y = (e.clientY - rect.top) / rect.height * SC.H;
    return { x: clamp(x, 0, SC.W), y: clamp(y, 0, SC.H) };
  }

  function buildGrid() {
    const g = $('lvGrid'); g.innerHTML = '';
    for (let lv = 0; lv < 8; lv++) {
      const b = document.createElement('button');
      b.className = 'lvbtn' + (lv > data.unlocked ? ' lock' : '');
      const best = data.best[lv] ? (' ' + data.best[lv]) : '';
      b.textContent = (lv + 1) + '·' + SC.NAMES[lv] + best;
      b.disabled = lv > data.unlocked;
      b.onclick = (function (l) { return function () { start(l); }; })(lv);
      g.appendChild(b);
    }
  }

  function start(level) {
    st = SC.createState(SEED, level); litSet.clear();
    scene = 'playing'; R.setScene('playing'); autoMode = null;
    $('menu').classList.add('hidden'); $('result').classList.add('hidden');
    $('lvName').textContent = (level + 1) + '·' + SC.NAMES[level];
    $('totNum').textContent = st.M;
    updateHud();
  }

  function showMenu() {
    scene = 'menu'; R.setScene('menu');
    buildGrid();
    $('result').classList.add('hidden'); $('menu').classList.remove('hidden');
  }

  function updateHud() {
    if (!st) return;
    $('litNum').textContent = st.litCount;
    $('budgetNum').textContent = st.budget;
    $('scoreNum').textContent = st.score;
  }

  function onOver() {
    scene = 'result'; R.setScene('result');
    const lv = st.level;
    if (st.score > (data.best[lv] || 0)) data.best[lv] = st.score;
    if (st.win && lv + 1 > data.unlocked) data.unlocked = Math.min(7, lv + 1);
    save(); buildGrid();
    if (st.stars >= 1) A.win();
    $('resStars').textContent = '★'.repeat(st.stars) + '☆'.repeat(3 - st.stars);
    $('resLit').textContent = st.litCount + '/' + st.M;
    $('resScore').textContent = st.score;
    $('resVerse').textContent = CLOSE[st.stars >= 3 ? 0 : (st.win ? 3 : 1 + (lv % 2))];
    $('btnNext').style.display = (lv < 7) ? '' : 'none';
    $('result').classList.remove('hidden');
  }

  const idleSt = { motes: [], lantern: null, budget: 0, over: false };

  function loop(ts) {
    const dt = Math.min(0.05, (ts - lastT) / 1000 || 0); lastT = ts;
    const t = ts / 1000;
    if (scene === 'playing' && st) {
      if (autoMode) SC.aiStep(st, dt, autoMode);
      const before = st.litCount;
      SC.update(st, dt);
      if (st.litCount > before) {
        for (const m of st.motes) if (m.lit && !litSet.has(m.id)) { litSet.add(m.id); A.lit(m.note); }
      }
      R.frame(st, t, pointer);
      updateHud();
      if (st.over) onOver();
    } else {
      R.frame(idleSt, t, pointer);
    }
    requestAnimationFrame(loop);
  }

  // —— 测试钩子 ——
  U.start = start; U.showMenu = showMenu; U.setAuto = function (m) { autoMode = m; };
  U.getState = function () { return st; }; U.scene = function () { return scene; };
  U.data = function () { return data; };
  window.SC314.ui = U;
})();
