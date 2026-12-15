// ui.js — 322-dustweave 主控（主循环 / 输入 / HUD / 覆盖层 / 持久化 / 探针钩子）
// 渲染按内容选型：Canvas 画世界（render.js），DOM/CSS 排 HUD 与覆盖层。
// 固定逻辑舞台 900×600，按 --sc 缩放铺满视口；HUD 字号乘 --inv 保持恒定屏幕可读。
(function () {
  'use strict';
  const G = window.Game322, LEVELS = window.LEVELS, R = window.Render322, A = window.Audio322;
  const W = G.W, H = G.H;

  // —— DOM ——
  const stage = document.getElementById('stage');
  const canvas = document.getElementById('cv');
  const ctx = canvas.getContext('2d');
  const el = (id) => document.getElementById(id);
  const hud = {
    level: el('hLevel'), score: el('hScore'), combo: el('hCombo'), mult: el('hMult'),
    time: el('hTime'), motes: el('hMotes'), hits: el('hHits'), reso: el('hReso'),
    burst: el('hBurst'),
  };
  const bMute = el('bMute'), bBurst = el('bBurst');
  const ovStart = el('start'), ovSelect = el('select'), ovResult = el('result');
  const lvGrid = el('lvGrid');

  // —— 视图/缩放 ——
  let effK = 1;
  function resize() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const sc = Math.min(vw / W, vh / H);
    stage.style.setProperty('--sc', sc);
    stage.style.setProperty('--inv', 1 / sc);
    const dpr = window.devicePixelRatio || 1;
    effK = Math.min(sc * dpr, 2.6);
    canvas.width = Math.round(W * effK);
    canvas.height = Math.round(H * effK);
  }
  window.addEventListener('resize', resize);

  // —— 状态 ——
  let scene = 'menu';          // menu | select | playing | result
  let st = null, levelIdx = 0;
  let autoFn = null;            // 探针：自动输入函数
  let autoTimer = null;

  // —— 输入 ——
  const keys = { left: false, right: false, up: false, down: false };
  let burstKeys = false, burstBtn = false;
  const pointer = { active: false, x: W / 2, y: H / 2 };
  const keyDir = {
    ArrowLeft: 'left', a: 'left', A: 'left',
    ArrowRight: 'right', d: 'right', D: 'right',
    ArrowUp: 'up', w: 'up', W: 'up',
    ArrowDown: 'down', s: 'down', S: 'down',
  };
  function keyOf(e) { return keyDir[e.code] || keyDir[e.key] || null; }

  window.addEventListener('keydown', (e) => {
    const d = keyOf(e);
    if (d) { keys[d] = true; e.preventDefault(); return; }
    if (e.code === 'Space' || e.key === ' ') { burstKeys = true; e.preventDefault(); }
  });
  window.addEventListener('keyup', (e) => {
    const d = keyOf(e);
    if (d) { keys[d] = false; return; }
    if (e.code === 'Space' || e.key === ' ') burstKeys = false;
  });
  window.addEventListener('blur', () => { keys.left = keys.right = keys.up = keys.down = false; burstKeys = false; pointer.active = false; });

  function toLogical(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (clientX - r.left) / r.width * W,
      y: (clientY - r.top) / r.height * H,
    };
  }
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault(); const p = toLogical(e.clientX, e.clientY);
    pointer.active = true; pointer.x = p.x; pointer.y = p.y;
    unlockAudio();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pointer.active) return;
    const p = toLogical(e.clientX, e.clientY); pointer.x = p.x; pointer.y = p.y;
  });
  const endPointer = () => { pointer.active = false; };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('pointerleave', endPointer);

  function gatherInput() {
    return {
      left: keys.left, right: keys.right, up: keys.up, down: keys.down,
      burst: burstKeys || burstBtn,
      pointer: pointer.active ? { active: true, x: pointer.x, y: pointer.y } : { active: false },
    };
  }

  // —— 音频解锁（浏览器需手势）——
  let audioUnlocked = false;
  function unlockAudio() { if (!audioUnlocked) { audioUnlocked = true; A.ensure(); } }
  window.addEventListener('pointerdown', unlockAudio, { once: false });
  window.addEventListener('keydown', unlockAudio, { once: false });

  // —— 持久化 ——
  const K_BEST = 'dust322_best', K_UNLOCK = 'dust322_unlock';
  let best = {}, unlock = 0;
  function loadProgress() {
    try { best = JSON.parse(localStorage.getItem(K_BEST) || '{}') || {}; } catch (e) { best = {}; }
    const u = parseInt(localStorage.getItem(K_UNLOCK) || '0', 10);
    unlock = isNaN(u) ? 0 : Math.max(0, Math.min(u, LEVELS.length - 1));
  }
  function saveProgress() {
    try { localStorage.setItem(K_BEST, JSON.stringify(best)); localStorage.setItem(K_UNLOCK, String(unlock)); } catch (e) { }
  }

  // —— 关卡流程 ——
  function startLevel(i) {
    if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
    levelIdx = Math.max(0, Math.min(i | 0, LEVELS.length - 1));
    st = G.createState(levelIdx, (Date.now() & 0x7fffffff) ^ (levelIdx * 2654435761));
    R.resetTrail();
    scene = 'playing';
    hideAll();
    A.ensure();
  }
  function onLevelEnd() {
    const s = G.stars(st);
    const rec = best[levelIdx] || { score: 0, stars: 0 };
    if (st.score > rec.score) rec.score = st.score;
    if (s > rec.stars) rec.stars = s;
    best[levelIdx] = rec;
    if (st.won && levelIdx + 1 < LEVELS.length) unlock = Math.max(unlock, levelIdx + 1);
    saveProgress();
    showResult(s);
    scene = 'result';
    if (autoFn) {
      autoTimer = setTimeout(() => {
        if (levelIdx + 1 < LEVELS.length) startLevel(levelIdx + 1);
        else { autoFn = null; }
      }, 500);
    }
  }

  // —— 覆盖层 ——
  function hideAll() { ovStart.classList.remove('show'); ovSelect.classList.remove('show'); ovResult.classList.remove('show'); }
  function showStart() { hideAll(); ovStart.classList.add('show'); scene = 'menu'; }
  function showSelect() {
    hideAll(); buildGrid();
    ovSelect.classList.add('show'); scene = 'select';
  }
  function buildGrid() {
    lvGrid.innerHTML = '';
    for (let i = 0; i < LEVELS.length; i++) {
      const cell = document.createElement('div');
      cell.className = 'lv-cell' + (i > unlock ? ' locked' : '');
      const rec = best[i];
      const stars = rec ? '★'.repeat(rec.stars) + '☆'.repeat(3 - rec.stars) : '';
      cell.innerHTML = i > unlock
        ? `<div>${i + 1}</div><div class="lock">🔒</div>`
        : `<div>${i + 1}</div><div class="mini-stars">${stars}</div>`;
      if (i <= unlock) cell.addEventListener('click', () => startLevel(i));
      lvGrid.appendChild(cell);
    }
  }
  function showResult(s) {
    el('rTitle').textContent = st.won ? (s === 3 ? '完美通关' : '通过') : '时间到';
    el('rStars').textContent = '★'.repeat(s) + '☆'.repeat(3 - s);
    const rows = [
      ['总分', st.score],
      ['最高连击', st.maxCombo],
      ['受击', st.hits],
      ['速通奖励', st.timeBonus || 0],
      ['干净通关', st.cleanBonus || 0],
    ];
    el('rBreak').innerHTML = rows.map((r) => `<div class="row"><span>${r[0]}</span><span class="v">${r[1]}</span></div>`).join('');
    el('bNext').style.display = (st.won && levelIdx + 1 < LEVELS.length) ? '' : 'none';
    ovResult.classList.add('show');
  }

  // —— HUD ——
  function updateHUD() {
    if (!st) return;
    hud.level.textContent = levelIdx + 1;
    hud.score.textContent = st.score;
    hud.combo.textContent = st.combo;
    hud.mult.textContent = '×' + G.comboMult(st.combo).toFixed(1);
    hud.time.textContent = st.t.toFixed(1);
    hud.motes.textContent = st.collected + '/' + st.L.mot;
    hud.hits.textContent = st.hits;
    hud.reso.style.width = Math.round(st.resonance * 100) + '%';
    const ready = st.resonance >= 1;
    hud.burst.classList.toggle('show', ready);
    bBurst.classList.toggle('show', ready);
  }

  // —— 主循环 ——
  let raf = 0, last = performance.now();
  let fpsAccum = 0, fpsFrames = 0, fpsVal = 0, fpsLast = performance.now();
  function loop(now) {
    let dt = (now - last) / 1000; last = now;
    if (!(dt > 0)) dt = 0; if (dt > 0.05) dt = 0.05;

    if (scene === 'playing' && st) {
      const inp = autoFn ? autoFn(st) : gatherInput();
      G.step(st, dt, inp);
      A.consume(st.events);
      st.events.length = 0;
      if (st.over) onLevelEnd();
    }

    if (st) {
      ctx.setTransform(effK, 0, 0, effK, 0, 0);
      ctx.clearRect(0, 0, W, H);
      R.frame(ctx, st);
    }

    updateHUD();

    // fps
    fpsFrames++; fpsAccum += dt;
    if (now - fpsLast >= 500) { fpsVal = fpsFrames / ((now - fpsLast) / 1000); fpsFrames = 0; fpsLast = now; }

    raf = requestAnimationFrame(loop);
  }

  // —— 静音按钮 ——
  function reflectMute() {
    const m = A.isMuted();
    bMute.textContent = m ? '🔇' : '♪';
    bMute.setAttribute('aria-pressed', m ? 'true' : 'false');
  }
  bMute.addEventListener('click', () => { A.ensure(); A.toggle(); reflectMute(); });
  bBurst.addEventListener('pointerdown', (e) => { e.preventDefault(); burstBtn = true; });
  bBurst.addEventListener('pointerup', () => { burstBtn = false; });
  bBurst.addEventListener('pointercancel', () => { burstBtn = false; });
  bBurst.addEventListener('pointerleave', () => { burstBtn = false; });

  // —— 按钮 ——
  el('bStart').addEventListener('click', () => { unlockAudio(); showSelect(); });
  el('bBack').addEventListener('click', showStart);
  el('bReplay').addEventListener('click', () => startLevel(levelIdx));
  el('bNext').addEventListener('click', () => startLevel(levelIdx + 1));
  el('bSelect').addEventListener('click', showSelect);

  // —— 探针钩子 ——
  window.Dust322UI = {
    isReady: () => true,
    setAuto: (fn) => { autoFn = fn; },
    getState: () => st,
    getInfo: () => ({
      scene: scene, levelIdx: levelIdx, over: st ? st.over : false, won: st ? st.won : false,
      stars: st ? G.stars(st) : 0, score: st ? st.score : 0, maxCombo: st ? st.maxCombo : 0,
      hits: st ? st.hits : 0, collected: st ? st.collected : 0, mot: st ? st.L.mot : 0,
      resonance: st ? st.resonance : 0, fps: Math.round(fpsVal),
      backing: { w: canvas.width, h: canvas.height }, muted: A.isMuted(),
    }),
    startLevel: (i) => startLevel(i),
    nextLevel: () => startLevel(levelIdx + 1),
    showSelect: showSelect,
    levels: LEVELS, G: G,
    setMute: (m) => { A.setMute(m); reflectMute(); },
  };

  // —— 启动 ——
  A.loadMute();
  reflectMute();
  loadProgress();
  resize();
  showStart();
  raf = requestAnimationFrame(loop);
})();
