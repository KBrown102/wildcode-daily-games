// 灯影 · 一台戏 —— 输入 / 主循环 / HUD / 存档
(function () {
  'use strict';
  const G = window.SC309.G, R = window.SC309.R, A = window.SC309.A;
  const KEY_BEST = 'sc309_best_v1', KEY_UNLOCK = 'sc309_unlock_v1', KEY_MUTE = 'sc309_mute_v1';
  const LVN = G.LEVELS.length;
  const NAMES = ['一', '二', '三', '四', '五', '六', '七', '八'];

  const $ = function (s) { return document.querySelector(s); };
  const stage = $('#stage'), cv = $('#cv'), ctx = cv.getContext('2d');
  const cache = R.createCache();
  let st = null, lvIdx = 0, seed = 20260918, running = false, autoFn = null;
  let keys = {}, ptr = null, lastT = 0, acc = 0, target = null;
  let best = load(KEY_BEST, {}), unlock = load(KEY_UNLOCK, 1);

  function load(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }

  // ── 视口等比 ──────────────────────────────────────────
  function resize() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const sc = Math.min(vw / G.W, vh / G.H, 1.6);
    stage.style.setProperty('--sc', sc.toFixed(4));
    stage.style.setProperty('--inv', (1 / sc).toFixed(4));
    stage.classList.toggle('compact', sc < 0.8);
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const k = Math.min(dpr * sc, 2.6) / sc;   // backing >= CSS
    const bw = Math.ceil(G.W * sc * k), bh = Math.ceil(G.H * sc * k);
    if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; }
    ctx.setTransform(bw / G.W, 0, 0, bh / G.H, 0, 0);
    cv.dataset.bw = bw; cv.dataset.bh = bh;
  }
  window.addEventListener('resize', resize);

  // ── 输入（WASD ≡ 方向键 严格等价）──────────────────────
  function keyOf(e) {
    const c = e.code || '', k = (e.key || '').toLowerCase();
    if (c === 'ArrowUp' || c === 'KeyW' || k === 'arrowup' || k === 'w') return 'up';
    if (c === 'ArrowDown' || c === 'KeyS' || k === 'arrowdown' || k === 's') return 'down';
    if (c === 'ArrowLeft' || c === 'KeyA' || k === 'arrowleft' || k === 'a') return 'left';
    if (c === 'ArrowRight' || c === 'KeyD' || k === 'arrowright' || k === 'd') return 'right';
    if (c === 'Space' || k === ' ') return 'space';
    return null;
  }
  window.addEventListener('keydown', function (e) {
    const k = keyOf(e);
    if (!k) return;
    if (k !== 'space') { keys[k] = true; e.preventDefault(); }
    if (k === 'space' && mask && !mask.classList.contains('hide')) { start(lvIdx); e.preventDefault(); }
  });
  window.addEventListener('keyup', function (e) { const k = keyOf(e); if (k) keys[k] = false; });
  window.addEventListener('blur', function () { keys = {}; ptr = null; target = null; });

  function toWorld(ev) {
    const r = cv.getBoundingClientRect();
    return { x: (ev.clientX - r.left) / r.width * G.W, y: (ev.clientY - r.top) / r.height * G.H };
  }
  cv.addEventListener('pointerdown', function (e) {
    A.resume();
    if (!running) return;
    ptr = { id: e.pointerId };
    target = toWorld(e);
    try { cv.setPointerCapture(e.pointerId); } catch (err) { }
    e.preventDefault();
  });
  cv.addEventListener('pointermove', function (e) { if (ptr && e.pointerId === ptr.id) target = toWorld(e); });
  function endPtr(e) { if (ptr && (!e || e.pointerId === ptr.id)) { ptr = null; target = null; } }
  cv.addEventListener('pointerup', endPtr);
  cv.addEventListener('pointercancel', endPtr);

  // ── 每帧输入 → ax, ay ─────────────────────────────────
  function inputVec() {
    let ax = 0, ay = 0;
    if (keys.left) ax -= 1; if (keys.right) ax += 1;
    if (keys.up) ay -= 1; if (keys.down) ay += 1;
    if (!ax && !ay && target && st) {
      const dx = target.x - st.lamp.x, dy = target.y - st.lamp.y;
      const d = Math.hypot(dx, dy);
      if (d > 6) { const k = Math.min(1, d / 52); ax = dx / d * k; ay = dy / d * k; }
    }
    return { ax: ax, ay: ay };
  }

  // ── 主循环 ────────────────────────────────────────────
  function loop(ts) {
    requestAnimationFrame(loop);
    if (!lastT) lastT = ts;
    let dt = (ts - lastT) / 1000; lastT = ts;
    if (!(dt > 0)) dt = 1 / 60;
    if (dt > 0.05) dt = 0.05;
    if (!st) return;
    if (running && !st.over) {
      const iv = autoFn ? (autoFn(st) || { ax: 0, ay: 0 }) : inputVec();
      const before = st.litCount;
      G.update(st, dt, iv);
      if (st.litCount > before) A.lit(st.litCount - 1);
      drain();
    }
    R.draw(ctx, G, st, cache, { target: target });
    hud();
  }
  function drain() {
    for (const ev of st.events) {
      if (ev.type === 'over') { ev.win ? A.win(st.order) : A.fail(); finish(); }
    }
    st.events.length = 0;
  }

  // ── HUD ───────────────────────────────────────────────
  function hud() {
    if (!st) return;
    $('#lvName').textContent = '第' + NAMES[lvIdx] + '折';
    $('#litN').textContent = st.litCount + ' / ' + st.lv.eyes.length;
    const wf = Math.max(0, st.wick / st.lv.wick0);
    $('#wickBar').style.width = (wf * 100).toFixed(1) + '%';
    $('#wickBar').style.background = wf < 0.22 ? '#C4553B' : '#E0A93B';
    $('#scoreN').textContent = st.over ? st.finalScore : (st.litCount * 120);
  }

  // ── 关卡流程 ──────────────────────────────────────────
  const mask = $('#mask');
  function start(i) {
    lvIdx = Math.max(0, Math.min(LVN - 1, i));
    seed = 20260918;
    const lv = G.genLevel(lvIdx, seed);
    if (!lv) { seed = 7; }
    st = G.createState(G.genLevel(lvIdx, seed));
    running = true; lastT = 0; keys = {}; target = null;
    mask.classList.add('hide');
    $('#over').classList.add('hide');
    A.resume(); A.padOn();
  }
  function finish() {
    running = false;
    const sc = st.finalScore, nstar = G.starOf(st.lv, sc);
    const k = 'L' + lvIdx;
    if (!best[k] || best[k] < sc) best[k] = sc;
    if (st.win && lvIdx + 1 >= unlock) { unlock = Math.min(LVN, lvIdx + 2); save(KEY_UNLOCK, unlock); }
    save(KEY_BEST, best);
    const o = $('#over');
    o.classList.remove('hide');
    $('#oTitle').textContent = st.win ? '一折戏成' : '灯尽';
    $('#oSub').textContent = st.win
      ? '你没碰过任何一个影子，它们自己走到了位上。'
      : '芯烧完了。影子还在原地等你回来。';
    $('#oScore').textContent = sc;
    const ns = Math.max(0, Math.min(3, nstar | 0));   // repeat 的 count 必须 clamp
    $('#oStar').textContent = '★'.repeat(ns) + '☆'.repeat(3 - ns);
    $('#oBest').textContent = best[k] || sc;
    $('#btnNext').style.display = (st.win && lvIdx + 1 < LVN) ? '' : 'none';
    buildLevels();
  }

  function buildLevels() {
    const box = $('#levels'); box.innerHTML = '';
    for (let i = 0; i < LVN; i++) {
      const b = document.createElement('button');
      const bsc = best['L' + i] || 0;
      const ns = bsc ? G.starOf({ eyes: new Array(G.LEVELS[i].n) }, bsc) : 0;
      b.className = 'lvBtn' + (i >= unlock ? ' lock' : '');
      b.innerHTML = '<b>' + NAMES[i] + '</b><span>' + (i >= unlock ? '未启' : (bsc ? bsc + '分' : '未演')) + '</span>';
      b.style.setProperty('--n', ns);
      if (i < unlock) b.onclick = function () { A.click(); start(i); };
      box.appendChild(b);
    }
  }

  // ── 按钮 ──────────────────────────────────────────────
  $('#btnStart').onclick = function () { A.resume(); A.click(); start(0); };
  $('#btnAgain').onclick = function () { A.click(); start(lvIdx); };
  $('#btnNext').onclick = function () { A.click(); start(lvIdx + 1); };
  $('#btnBack').onclick = function () { A.click(); mask.classList.remove('hide'); $('#over').classList.add('hide'); buildLevels(); };
  const bM = $('#bMute');
  bM.onclick = function () {
    const m = !A.isMuted(); A.setMuted(m); save(KEY_MUTE, m ? 1 : 0);
    bM.textContent = m ? '🔇' : '🔊'; bM.setAttribute('aria-pressed', m ? '1' : '0');
  };

  // ── 探针钩子 ──────────────────────────────────────────
  window.SC309.ui = {
    start: start,
    getState: function () { return st; },
    setAuto: function (fn) { autoFn = fn; },
    isRunning: function () { return running; },
    key: function (k, down) { keys[k] = !!down; },
    setTarget: function (t) { target = t; },
    resize: resize,
    best: function () { return best; },
    unlock: function () { return unlock; },
    setLv: function (i) { lvIdx = i; },
    LEVELS: G.LEVELS
  };

  // ── 启动 ──────────────────────────────────────────────
  if (load(KEY_MUTE, 0)) { A.setMuted(true); bM.textContent = '🔇'; }
  buildLevels();
  resize();
  st = G.createState(G.genLevel(0, seed));
  requestAnimationFrame(loop);
})();
