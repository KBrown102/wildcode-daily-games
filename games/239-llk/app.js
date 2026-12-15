/*
 * 连连看 · 一一对应 —— 渲染 / 交互 / 声音层（依赖 game.js 暴露的 window.LLGame）
 * 纯 Canvas2D，零外部依赖、零 CDN，桌面鼠标点击 / 移动端触摸。
 */
(function () {
  'use strict';
  const G0 = window.LLGame;
  if (!G0) { console.error('LLGame missing'); return; }

  // ---- 关卡配置（尺寸与符号数，均保证可解）----
  const LEVELS = [
    { c: 6, r: 8, types: 8 },
    { c: 8, r: 8, types: 8 },
    { c: 8, r: 10, types: 10 },
    { c: 10, r: 10, types: 10 },
    { c: 10, r: 12, types: 12 },
  ];
  function levelConfig(lv) { return LEVELS[Math.min(lv, LEVELS.length) - 1]; }

  // ---- 符号外观：10 形状 × 5 颜色，构成 50 个互异组合 ----
  const COLORS = ['#e8554e', '#3a9bd6', '#52b788', '#f2a541', '#9b5de5', '#e76f9e'];
  const SH = 10, CO = 5;
  const PALETTE = [];
  for (let i = 0; i < SH * CO; i++) PALETTE.push({ shape: i % SH, color: Math.floor(i / SH) % CO });

  function drawSymbol(ctx, type, cx, cy, r) {
    const p = PALETTE[type % PALETTE.length];
    const col = COLORS[p.color];
    ctx.save();
    ctx.fillStyle = col;
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = Math.max(1.5, r * 0.08);
    ctx.lineJoin = 'round';
    const s = p.shape;
    ctx.beginPath();
    if (s === 0) { // 圆
      ctx.arc(cx, cy, r * 0.78, 0, Math.PI * 2);
    } else if (s === 1) { // 方
      roundRect(ctx, cx - r * 0.7, cy - r * 0.7, r * 1.4, r * 1.4, r * 0.22);
    } else if (s === 2) { // 三角
      ctx.moveTo(cx, cy - r * 0.82);
      ctx.lineTo(cx + r * 0.78, cy + r * 0.62);
      ctx.lineTo(cx - r * 0.78, cy + r * 0.62);
      ctx.closePath();
    } else if (s === 3) { // 菱形
      ctx.moveTo(cx, cy - r * 0.85);
      ctx.lineTo(cx + r * 0.8, cy);
      ctx.lineTo(cx, cy + r * 0.85);
      ctx.lineTo(cx - r * 0.8, cy);
      ctx.closePath();
    } else if (s === 4) { // 五角星
      star(ctx, cx, cy, 5, r * 0.85, r * 0.38);
    } else if (s === 5) { // 六边形
      poly(ctx, cx, cy, 6, r * 0.82, -Math.PI / 2);
    } else if (s === 6) { // 心
      heart(ctx, cx, cy, r);
    } else if (s === 7) { // 十字
      const w = r * 0.34;
      ctx.rect(cx - w, cy - r * 0.8, w * 2, r * 1.6);
      ctx.rect(cx - r * 0.8, cy - w, r * 1.6, w * 2);
    } else if (s === 8) { // 五边形
      poly(ctx, cx, cy, 5, r * 0.82, -Math.PI / 2);
    } else { // 月牙
      ctx.arc(cx - r * 0.12, cy, r * 0.8, Math.PI * 0.5, Math.PI * 1.5, false);
      ctx.arc(cx + r * 0.28, cy - r * 0.05, r * 0.72, Math.PI * 1.32, Math.PI * 0.68, true);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, rad) {
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }
  function star(ctx, cx, cy, n, R, r) {
    for (let i = 0; i < n * 2; i++) {
      const ang = -Math.PI / 2 + i * Math.PI / n;
      const rad = i % 2 ? r : R;
      const px = cx + Math.cos(ang) * rad, py = cy + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }
  function poly(ctx, cx, cy, n, R, rot) {
    for (let i = 0; i < n; i++) {
      const ang = rot + i * (Math.PI * 2 / n);
      const px = cx + Math.cos(ang) * R, py = cy + Math.sin(ang) * R;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }
  function heart(ctx, cx, cy, r) {
    ctx.moveTo(cx, cy + r * 0.7);
    ctx.bezierCurveTo(cx - r * 1.1, cy - r * 0.1, cx - r * 0.5, cy - r * 0.85, cx, cy - r * 0.3);
    ctx.bezierCurveTo(cx + r * 0.5, cy - r * 0.85, cx + r * 1.1, cy - r * 0.1, cx, cy + r * 0.7);
    ctx.closePath();
  }

  // ---- DOM ----
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const elLevel = document.getElementById('st-level');
  const elPairs = document.getElementById('st-pairs');
  const elScore = document.getElementById('st-score');
  const elTime = document.getElementById('st-time');
  const overlay = document.getElementById('overlay');
  const ovTitle = document.getElementById('ov-title');
  const ovText = document.getElementById('ov-text');
  const ovBtn = document.getElementById('ov-btn');

  let muted = false;
  try { muted = localStorage.getItem('ll_muted') === '1'; } catch (e) {}

  // ---- 状态 ----
  const G = {
    level: 1, cols: 0, rows: 0, types: 0, grid: [],
    selected: null, hint: null, hintUntil: 0,
    score: 0, combo: 0, lastMatch: 0,
    startTime: 0, elapsed: 0, running: false,
    anim: null, won: false,
    // 布局
    tile: 40, ox: 0, oy: 0, dpr: 1,
  };

  // ---- 声音（WebAudio 五声音阶）----
  let actx = null;
  const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0];
  function ensureAudio() {
    if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; } }
    if (actx && actx.state === 'suspended') actx.resume();
  }
  function tone(freq, dur, type, vol) {
    if (muted || !actx) return;
    const t = actx.currentTime;
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.18, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(actx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function sndSelect() { tone(392.0, 0.12, 'sine', 0.12); }
  function sndMatch(combo) {
    const i = Math.min(combo - 1, PENTA.length - 1);
    tone(PENTA[Math.max(0, i)], 0.13, 'triangle', 0.2);
    tone(PENTA[Math.min(i + 1, PENTA.length - 1)], 0.16, 'triangle', 0.16);
  }
  function sndNo() { tone(174.6, 0.16, 'sawtooth', 0.12); }
  function sndShuffle() { tone(329.6, 0.1, 'sine', 0.14); tone(440, 0.1, 'sine', 0.12); }
  function sndWin() {
    [0, 1, 2, 3, 4].forEach((k, i) => setTimeout(() => tone(PENTA[k], 0.22, 'triangle', 0.2), i * 110));
  }

  // ---- 关卡 / 局面 ----
  function newLevel(lv) {
    const cfg = levelConfig(lv);
    G.level = lv; G.cols = cfg.c; G.rows = cfg.r; G.types = cfg.types;
    G.grid = G0.generate(cfg.c, cfg.r, cfg.types);
    G.selected = null; G.hint = null; G.anim = null; G.won = false;
    G.combo = 0; G.lastMatch = 0;
    G.startTime = now(); G.running = true;
    hideOverlay();
    updateHud();
  }

  function now() { return (typeof performance !== 'undefined' ? performance.now() : Date.now()); }

  function pairsLeft() { return G0.countTiles(G.grid) / 2; }

  function updateHud() {
    if (elLevel) elLevel.textContent = G.level;
    if (elPairs) elPairs.textContent = pairsLeft();
    if (elScore) elScore.textContent = G.score;
    if (elTime) elTime.textContent = fmtTime(G.elapsed);
  }
  function fmtTime(ms) {
    const s = Math.floor(ms / 1000);
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  // ---- 输入 ----
  function pointerCell(ev) {
    const rect = cv.getBoundingClientRect();
    const px = (ev.clientX - rect.left);
    const py = (ev.clientY - rect.top);
    const x = Math.floor((px - G.ox) / G.tile) - 1;
    const y = Math.floor((py - G.oy) / G.tile) - 1;
    if (x < 0 || y < 0 || x >= G.cols || y >= G.rows) return null;
    if (G.grid[y][x] === -1) return null;
    return { x, y };
  }

  function onDown(ev) {
    ensureAudio();
    if (G.won) return;
    ev.preventDefault();
    const cell = pointerCell(ev);
    if (!cell) { G.selected = null; return; }
    if (!G.selected) {
      G.selected = cell; sndSelect(); return;
    }
    if (G.selected.x === cell.x && G.selected.y === cell.y) {
      G.selected = null; return;
    }
    const a = G.selected, b = cell;
    if (G.grid[a.y][a.x] === G.grid[b.y][b.x]) {
      const r = G0.canLink(G.grid, a, b);
      if (r.ok) {
        // 消除
        G0.removePair(G.grid, a, b);
        G.anim = { path: r.path, t0: now(), a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y } };
        const t = now();
        if (t - G.lastMatch < 3000) G.combo++; else G.combo = 1;
        G.lastMatch = t;
        G.score += 10 * G.combo;
        sndMatch(G.combo);
        G.selected = null; G.hint = null;
        updateHud();
        if (G0.isCleared(G.grid)) { onCleared(); return; }
        if (!G0.hasMove(G.grid)) {
          // 死局：自动重排
          setTimeout(() => {
            if (!G.won && !G0.hasMove(G.grid)) {
              G.grid = G0.shuffleBoard(G.grid);
              sndShuffle();
              G.selected = null; G.hint = null;
            }
          }, 260);
        }
        return;
      }
    }
    // 不匹配（符号不同，或同符号但不连通）→ 改选新块
    G.selected = cell; sndSelect();
  }

  function onCleared() {
    G.running = false; G.won = true; sndWin();
    // 记录最佳关
    try {
      const best = parseInt(localStorage.getItem('ll_best_level') || '0', 10) || 0;
      if (G.level > best) localStorage.setItem('ll_best_level', String(G.level));
    } catch (e) {}
    showOverlay('第 ' + G.level + ' 关 · 清空！',
      '用时 ' + fmtTime(G.elapsed) + '　得分 ' + G.score,
      '下一关');
  }

  function showOverlay(title, text, btn) {
    if (!overlay) return;
    if (ovTitle) ovTitle.textContent = title;
    if (ovText) ovText.textContent = text;
    if (ovBtn) ovBtn.textContent = btn;
    overlay.classList.add('show');
  }
  function hideOverlay() { if (overlay) overlay.classList.remove('show'); }

  function doHint() {
    const m = G0.findMove(G.grid);
    if (m) { G.hint = m; G.hintUntil = now() + 2600; sndSelect(); }
  }
  function doShuffle() {
    if (G.won) return;
    G.grid = G0.shuffleBoard(G.grid);
    G.selected = null; G.hint = null; sndShuffle();
  }
  function doRestart() { newLevel(G.level); }

  // ---- 布局 / 尺寸 ----
  function resize() {
    const rect = cv.getBoundingClientRect();
    const W = Math.max(1, rect.width), H = Math.max(1, rect.height);
    G.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    cv.width = Math.round(W * G.dpr);
    cv.height = Math.round(H * G.dpr);
    ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
    const PAD = 10;
    const tile = Math.floor(Math.min((W - 2 * PAD) / (G.cols + 2), (H - 2 * PAD) / (G.rows + 2)));
    G.tile = Math.max(18, tile);
    const boardW = G.tile * (G.cols + 2), boardH = G.tile * (G.rows + 2);
    G.ox = (W - boardW) / 2;
    G.oy = (H - boardH) / 2;
  }

  function cellCenter(x, y) {
    return { x: G.ox + (x + 1) * G.tile + G.tile / 2, y: G.oy + (y + 1) * G.tile + G.tile / 2 };
  }

  // ---- 渲染 ----
  function draw() {
    const W = cv.width / G.dpr, H = cv.height / G.dpr;
    ctx.clearRect(0, 0, W, H);

    // 棋盘底
    const bx = G.ox + G.tile, by = G.oy + G.tile;
    const bw = G.tile * G.cols, bh = G.tile * G.rows;
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    roundRect(ctx, bx - 6, by - 6, bw + 12, bh + 12, 14); ctx.fill();

    const t = now();
    const pulse = 0.5 + 0.5 * Math.sin(t / 220);

    for (let y = 0; y < G.rows; y++) {
      for (let x = 0; x < G.cols; x++) {
        const v = G.grid[y][x];
        if (v === -1) continue;
        const px = G.ox + (x + 1) * G.tile, py = G.oy + (y + 1) * G.tile;
        const pad = G.tile * 0.06;
        // 牌底
        ctx.fillStyle = '#f7f1e3';
        ctx.strokeStyle = '#d8cdb5';
        ctx.lineWidth = 1;
        roundRect(ctx, px + pad, py + pad, G.tile - pad * 2, G.tile - pad * 2, G.tile * 0.18);
        ctx.fill(); ctx.stroke();
        // 符号
        drawSymbol(ctx, v, px + G.tile / 2, py + G.tile / 2, G.tile * 0.42);

        // 选中高亮
        if (G.selected && G.selected.x === x && G.selected.y === y) {
          ctx.save();
          ctx.strokeStyle = '#f4b400';
          ctx.lineWidth = 3;
          ctx.shadowColor = 'rgba(244,180,0,0.8)';
          ctx.shadowBlur = 12;
          roundRect(ctx, px + pad, py + pad, G.tile - pad * 2, G.tile - pad * 2, G.tile * 0.18);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // 提示
    if (G.hint && t < G.hintUntil) {
      [G.hint.a, G.hint.b].forEach(c => {
        const px = G.ox + (c.x + 1) * G.tile, py = G.oy + (c.y + 1) * G.tile;
        ctx.save();
        ctx.strokeStyle = 'rgba(80,200,160,' + (0.5 + 0.5 * pulse) + ')';
        ctx.lineWidth = 3;
        roundRect(ctx, px + 2, py + 2, G.tile - 4, G.tile - 4, G.tile * 0.18);
        ctx.stroke();
        ctx.restore();
      });
    } else if (G.hint && t >= G.hintUntil) G.hint = null;

    // 连线动画
    if (G.anim) {
      const age = t - G.anim.t0;
      const dur = 300;
      if (age > dur) G.anim = null;
      else {
        const a = 1 - age / dur;
        ctx.save();
        ctx.strokeStyle = 'rgba(244,180,0,' + (0.9 * a) + ')';
        ctx.lineWidth = Math.max(3, G.tile * 0.12);
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.shadowColor = 'rgba(244,180,0,0.9)';
        ctx.shadowBlur = 14 * a;
        ctx.beginPath();
        for (let i = 0; i < G.anim.path.length; i++) {
          const c = cellCenter(G.anim.path[i].x, G.anim.path[i].y);
          if (i === 0) ctx.moveTo(c.x, c.y); else ctx.lineTo(c.x, c.y);
        }
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // ---- 主循环 ----
  function loop() {
    if (G.running) {
      G.elapsed = now() - G.startTime;
      if (elTime) elTime.textContent = fmtTime(G.elapsed);
    }
    draw();
    requestAnimationFrame(loop);
  }

  // ---- 绑定 ----
  cv.addEventListener('pointerdown', onDown);
  window.addEventListener('resize', resize);
  if (ovBtn) ovBtn.addEventListener('click', () => {
    if (G.won) { newLevel(G.level + 1); }
  });
  const bHint = document.getElementById('btn-hint');
  const bShuf = document.getElementById('btn-shuffle');
  const bRest = document.getElementById('btn-restart');
  const bMute = document.getElementById('btn-mute');
  if (bHint) bHint.addEventListener('click', doHint);
  if (bShuf) bShuf.addEventListener('click', doShuffle);
  if (bRest) bRest.addEventListener('click', doRestart);
  if (bMute) bMute.addEventListener('click', () => {
    muted = !muted;
    try { localStorage.setItem('ll_muted', muted ? '1' : '0'); } catch (e) {}
    if (bMute) bMute.textContent = muted ? '🔇 静音' : '🔊 声音';
  });

  // ---- 启动 ----
  function boot() {
    newLevel(1);
    resize();
    if (bMute) bMute.textContent = muted ? '🔇 静音' : '🔊 声音';
    requestAnimationFrame(loop);
  }
  boot();

  // 暴露测试钩子
  window.__LL = {
    get state() { return G; },
    get grid() { return G.grid; },
    newLevel, onDown, doHint, doShuffle, doRestart,
    canLink: (a, b) => G0.canLink(G.grid, a, b),
    findMove: () => G0.findMove(G.grid),
    config: levelConfig,
  };
})();
