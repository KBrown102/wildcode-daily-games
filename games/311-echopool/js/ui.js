// 回响 · 一池磬 —— 输入 / 主循环 / HUD / 存档
(function () {
  'use strict';
  const G = window.SC311.G, R = window.SC311.R, A = window.SC311.A;
  const KEY_BEST = 'sc311_best_v1', KEY_UNLOCK = 'sc311_unlock_v1', KEY_MUTE = 'sc311_mute_v1';
  const LVN = G.LEVELS.length;
  const NAMES = ['一', '二', '三', '四', '五', '六', '七', '八'];

  const $ = function (s) { return document.querySelector(s); };
  const stage = $('#stage'), cv = $('#cv'), ctx = cv.getContext('2d');
  const cache = R.createCache();
  let st = null, lvIdx = 0, seed = 20260919, running = false, autoFn = null;
  let keys = {}, drag = null, aim = { x: G.W / 2, y: G.H / 2 }, lastT = 0;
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
    const k = Math.min(dpr * sc, 2.6) / sc;
    const bw = Math.ceil(G.W * sc * k), bh = Math.ceil(G.H * sc * k);
    if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; }
    ctx.setTransform(bw / G.W, 0, 0, bh / G.H, 0, 0);
    cv.dataset.bw = bw; cv.dataset.bh = bh;
    R.bake(cache, G);
  }
  window.addEventListener('resize', resize);

  // ── 输入：WASD ≡ 方向键 严格等价 ──────────────────────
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
    const k = keyOf(e); if (!k) return;
    if (k !== 'space') { keys[k] = true; e.preventDefault(); }
    else {
      e.preventDefault();
      if (mask && !mask.classList.contains('hide')) start(lvIdx);
      else if (running && st && !st.over) doStrike();
    }
  });
  window.addEventListener('keyup', function (e) { const k = keyOf(e); if (k) keys[k] = false; });
  window.addEventListener('blur', function () { keys = {}; drag = null; });

  function toWorld(ev) {
    const r = cv.getBoundingClientRect();
    return { x: (ev.clientX - r.left) / r.width * G.W, y: (ev.clientY - r.top) / r.height * G.H };
  }
  function doStrike() {
    if (!st || st.over || !running) return;
    if (G.strike(st, aim.x, aim.y)) A.splash();
  }
  cv.addEventListener('pointerdown', function (e) {
    A.resume();
    if (!running || !st || st.over) return;
    const p = toWorld(e);
    aim.x = p.x; aim.y = p.y;
    drag = { id: e.pointerId };
    try { cv.setPointerCapture(e.pointerId); } catch (err) { }
    doStrike();
    e.preventDefault();
  });
  cv.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    const p = toWorld(e); aim.x = p.x; aim.y = p.y;
  });
  function endPtr(e) { if (drag && (!e || e.pointerId === drag.id)) drag = null; }
  cv.addEventListener('pointerup', endPtr);
  cv.addEventListener('pointercancel', endPtr);

  // ── 主循环 ────────────────────────────────────────────
  function loop(ts) {
    requestAnimationFrame(loop);
    if (!lastT) lastT = ts;
    let dt = (ts - lastT) / 1000; lastT = ts;
    if (!(dt > 0)) dt = 1 / 60;
    if (dt > 0.05) dt = 0.05;
    if (!st) return;
    if (running && !st.over) {
      // 键盘挪击点
      const sp = 430 * dt;
      if (keys.left) aim.x -= sp; if (keys.right) aim.x += sp;
      if (keys.up) aim.y -= sp; if (keys.down) aim.y += sp;
      aim.x = G.clamp(aim.x, G.POOL.x0, G.POOL.x1);
      aim.y = G.clamp(aim.y, G.POOL.y0, G.POOL.y1);
      if (autoFn) {
        const a = autoFn(st);
        if (a && a.sx !== undefined) { aim.x = a.sx; aim.y = a.sy; G.strike(st, a.sx, a.sy); }
      }
      G.update(st, dt);
      drain();
    }
    R.draw(ctx, G, st, cache, { aim: aim });
    hud();
  }
  function drain() {
    for (let i = 0; i < st.events.length; i++) {
      const ev = st.events[i];
      if (ev.type === 'echo') A.note(ev.note);
      else if (ev.type === 'hit') A.hit(ev.note);
      else if (ev.type === 'wrong') A.wrong();
      else if (ev.type === 'over') { if (ev.win) A.playScore(st.score); else A.fail(); finish(); }
    }
    st.events.length = 0;
  }

  // ── HUD ───────────────────────────────────────────────
  const scoreBox = $('#scoreBox');
  function hud() {
    if (!st) return;
    $('#lvName').textContent = '第' + NAMES[lvIdx] + '池 · ' + st.lv.name;
    $('#litN').textContent = st.step + ' / ' + st.score.length;
    const qf = Math.max(0, st.qi / st.qi0);
    $('#wickBar').style.width = (qf * 100).toFixed(1) + '%';
    $('#wickBar').style.background = qf < 0.25 ? '#C4553B' : '#8FA9C4';
    $('#scoreN').textContent = st.over ? st.finalScore : G.score(st);
    // 乐谱条
    if (scoreBox.dataset.k !== (lvIdx + '|' + st.step)) {
      scoreBox.dataset.k = lvIdx + '|' + st.step;
      let h = '';
      for (let i = 0; i < st.score.length; i++) {
        const n = st.score[i];
        let cls = 'nt';
        if (i < st.step) cls += ' ok'; else if (i === st.step) cls += ' cur';
        h += '<span class="' + cls + '">' + G.NOTES[n] + '</span>';
      }
      scoreBox.innerHTML = h;
    }
  }

  // ── 关卡流程 ──────────────────────────────────────────
  const mask = $('#mask');
  function start(i) {
    lvIdx = Math.max(0, Math.min(LVN - 1, i));
    let lv = G.genLevel(lvIdx, seed);
    if (!lv) lv = G.genLevel(lvIdx, 7);
    st = G.createState(lv);
    aim.x = G.W / 2; aim.y = G.H / 2;
    running = true; lastT = 0; keys = {}; drag = null;
    scoreBox.dataset.k = '';
    mask.classList.add('hide');
    $('#over').classList.add('hide');
    A.resume();
  }
  function finish() {
    running = false;
    const sc = st.finalScore, ns = G.starOf(st.lv, sc);
    const k = 'L' + lvIdx;
    if (!best[k] || best[k] < sc) best[k] = sc;
    if (st.win && lvIdx + 1 >= unlock) { unlock = Math.min(LVN, lvIdx + 2); save(KEY_UNLOCK, unlock); }
    save(KEY_BEST, best);
    const o = $('#over');
    o.classList.remove('hide');
    $('#oTitle').textContent = st.win ? '一池磬成' : '息尽';
    $('#oSub').textContent = st.win ? st.lv.poem : '气用完了。磬还在雾里，等下一口气。';
    $('#oScore').textContent = sc;
    const n2 = Math.max(0, Math.min(3, ns | 0));
    $('#oStar').textContent = '★'.repeat(n2) + '☆'.repeat(3 - n2);
    $('#oBest').textContent = best[k] || sc;
    $('#btnNext').style.display = (st.win && lvIdx + 1 < LVN) ? '' : 'none';
    buildLevels();
  }

  function buildLevels() {
    const box = $('#levels'); box.innerHTML = '';
    for (let i = 0; i < LVN; i++) {
      const b = document.createElement('button');
      const bsc = best['L' + i] || 0;
      b.className = 'lvBtn' + (i >= unlock ? ' lock' : '');
      b.innerHTML = '<b>' + NAMES[i] + '</b><span>' + (i >= unlock ? '未启' : (bsc ? bsc + '分' : '未响')) + '</span>';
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
  window.SC311.ui = {
    start: start,
    getState: function () { return st; },
    setAuto: function (fn) { autoFn = fn; },
    isRunning: function () { return running; },
    key: function (k, down) { keys[k] = !!down; },
    setAim: function (x, y) { aim.x = x; aim.y = y; },
    strikeAt: function (x, y) { aim.x = x; aim.y = y; return G.strike(st, x, y); },
    getAim: function () { return { x: aim.x, y: aim.y }; },
    resize: resize,
    best: function () { return best; },
    unlock: function () { return unlock; },
    setLv: function (i) { lvIdx = i; },
    LEVELS: G.LEVELS
  };

  // ── 启动 ──────────────────────────────────────────────
  if (load(KEY_MUTE, 0)) { A.setMuted(true); bM.textContent = '🔇'; bM.setAttribute('aria-pressed', '1'); }
  buildLevels();
  resize();
  st = G.createState(G.genLevel(0, seed));
  requestAnimationFrame(loop);
})();
