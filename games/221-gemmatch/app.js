// 221-gemmatch · 视图 / 交互 / 音频层（浏览器运行；Node require 时直接跳过）
(function () {
  'use strict';
  if (typeof document === 'undefined') return;

  const Logic = (typeof module !== 'undefined' && module.exports)
    ? require('./game.js')
    : window.MatchLogic;
  const { gemAt, byId, swapPositions, adjacent, findMatches, hasMove, newBoard, collapse } = Logic;

  const ROWS = 8, COLS = 8, COLORS = 6;
  const SWAP_MS = 150, POP_MS = 180, FALL_MS = 260;
  const LS_BEST = 'gemmatch_best';

  // 配色（低饱和、清晰、彼此可辨）
  const PALETTE = [
    { fill: '#ff7a7a', glyph: 'circle' },   // 红
    { fill: '#ffce5c', glyph: 'square' },    // 黄
    { fill: '#5fd6a6', glyph: 'triangle' }, // 绿
    { fill: '#5aa9ff', glyph: 'diamond' },  // 蓝
    { fill: '#b89bff', glyph: 'star' },     // 紫
    { fill: '#ff93c2', glyph: 'plus' }      // 粉
  ];

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const elScore = document.getElementById('score');
  const elBest = document.getElementById('best');
  const elLevel = document.getElementById('level');
  const btnMute = document.getElementById('mute');
  const btnRestart = document.getElementById('restart');

  let W = 0, H = 0, DPR = 1;
  let boardX = 0, boardY = 0, cell = 0;
  const TOPBAR = 70;

  let board = null;
  let score = 0, best = 0, level = 1;
  let state = 'idle';       // idle | swapping | swapback | resolve | reshuffle
  let phase = null;         // { name, t } 当前阶段计时
  let combo = 0;
  let selected = null;      // 已选中宝石
  let muted = false;
  let lastSwap = null;      // 记录最近一次交换对，便于无效时回退

  // 动画 / 粒子
  const particles = [];
  const popups = [];
  const gems = [];          // 视图层宝石（含 px,py,anim,scale）

  // ---------- 音频 ----------
  let actx = null;
  const SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.7, 1318.5];
  function audio() {
    if (!actx) {
      try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; }
    }
    if (actx && actx.state === 'suspended') actx.resume();
    return actx;
  }
  function tone(freq, dur, type, vol) {
    if (muted) return;
    const a = audio(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, a.currentTime);
    g.gain.exponentialRampToValueAtTime(vol || 0.18, a.currentTime + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + (dur || 0.18));
    o.connect(g); g.connect(a.destination);
    o.start(); o.stop(a.currentTime + (dur || 0.18) + 0.02);
  }
  function sndSwap() { tone(440, 0.08, 'triangle', 0.08); }
  function sndInvalid() { tone(150, 0.16, 'sawtooth', 0.07); }
  function sndMatch(c) {
    const i = Math.min(SCALE.length - 1, Math.max(0, (c - 1)));
    tone(SCALE[i], 0.16, 'sine', 0.16);
  }
  function sndLevel() { [523.25, 659.25, 783.99].forEach((f, k) => setTimeout(() => tone(f, 0.2, 'sine', 0.14), k * 70)); }

  // ---------- 布局 ----------
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const availW = W * 0.94;
    const availH = (H - TOPBAR) * 0.94;
    cell = Math.floor(Math.min(availW / COLS, availH / ROWS));
    const bw = cell * COLS, bh = cell * ROWS;
    boardX = (W - bw) / 2;
    boardY = TOPBAR + ((H - TOPBAR) - bh) / 2;
    // 重算所有宝石目标并吸附
    for (const g of gems) { const t = cellCenter(g.r, g.c); g.px = t.x; g.py = t.y; g.anim = null; }
  }

  function cellCenter(r, c) {
    return { x: boardX + c * cell + cell / 2, y: boardY + r * cell + cell / 2 };
  }
  function gemUnder(x, y) {
    const c = Math.floor((x - boardX) / cell);
    const r = Math.floor((y - boardY) / cell);
    if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return null;
    return gemAt(board, r, c);
  }

  // ---------- 初始化 ----------
  function syncGemsFromBoard(snapAbove) {
    // 依据 board.gems 重建视图层（保持已有 px,py 以平滑过渡）
    const prev = new Map();
    for (const g of gems) prev.set(g.id, g);
    gems.length = 0;
    for (const bg of board.gems) {
      const old = prev.get(bg.id);
      const t = cellCenter(bg.r, bg.c);
      const vg = old || { id: bg.id, px: t.x, py: t.y, scale: 1, anim: null };
      vg.color = bg.color; vg.r = bg.r; vg.c = bg.c;
      if (!old && snapAbove) { vg.px = t.x; vg.py = t.y - cell * ROWS; }
      gems.push(vg);
    }
  }

  function newGame() {
    board = newBoard(ROWS, COLS, COLORS);
    score = 0; level = 1; combo = 0; selected = null;
    state = 'idle'; phase = null;
    particles.length = 0; popups.length = 0;
    best = parseInt(localStorage.getItem(LS_BEST) || '0', 10) || 0;
    syncGemsFromBoard(false);
    updateHud();
  }

  function updateHud() {
    elScore.textContent = score;
    elBest.textContent = best;
    elLevel.textContent = level;
  }

  // ---------- 交换尝试 ----------
  function attemptSwap(a, b) {
    if (state !== 'idle') return;
    if (!a || !b || !adjacent(a, b)) return;
    audio();
    swapPositions(a, b);
    state = 'swapping';
    const ta = cellCenter(a.r, a.c), tb = cellCenter(b.r, b.c);
    const va = gemById(a.id), vb = gemById(b.id);
    setMove(va, va.px, va.py, ta.x, ta.y, SWAP_MS);
    setMove(vb, vb.px, vb.py, tb.x, tb.y, SWAP_MS);
    phase = { name: 'swap', t: 0 };
  }
  function gemById(id) { for (const g of gems) if (g.id === id) return g; return null; }

  // ---------- 连锁消除 ----------
  function beginResolve() {
    combo = 0;
    phase = { name: 'pop', t: 0 };
    state = 'resolve';
    markPops(findMatches(board), true);
  }
  function markPops(ids, first) {
    if (ids.length === 0) {
      // 本轮结束
      if (!hasMove(board)) { doReshuffle(); return; }
      state = 'idle'; phase = null; selected = null;
      return;
    }
    combo++;
    const gain = ids.length * 10 * combo;
    score += gain;
    if (score > best) { best = score; localStorage.setItem(LS_BEST, String(best)); }
    // 关卡成长：每 1200 分升一关
    const newLevel = 1 + Math.floor(score / 1200);
    if (newLevel > level) { level = newLevel; sndLevel(); flashLevel(); }
    // 取一处作为分数弹出中心
    let cx = 0, cy = 0;
    for (const id of ids) { const g = gemById(id); if (g) { cx += g.px; cy += g.py; spawnBurst(g.px, g.py, PALETTE[g.color].fill); } }
    cx /= ids.length; cy /= ids.length;
    popups.push({ x: cx, y: cy, text: '+' + gain + (combo > 1 ? ' x' + combo : ''), life: 0, max: 0.7 });
    sndMatch(combo);
    // 标记 pop 动画
    for (const id of ids) { const g = gemById(id); if (g) g.anim = { type: 'pop', t: 0, dur: POP_MS }; }
    updateHud();
  }

  function doCollapseAnim() {
    // 找出已播放完 pop 动画的宝石（应被消除）
    const dead = new Set();
    for (const g of gems) {
      if (g.anim && g.anim.type === 'pop' && g.anim.t >= g.anim.dur) dead.add(g.id);
    }
    // 从逻辑盘移除
    board.gems = board.gems.filter(g => !dead.has(g.id));
    collapse(board);
    // 重建视图层：保留已有宝石（平滑过渡），补入新宝石（从上方落入）
    const prev = new Map(); for (const g of gems) prev.set(g.id, g);
    const next = [];
    for (const bg of board.gems) {
      let v = prev.get(bg.id);
      if (!v) {
        const t = cellCenter(bg.r, bg.c);
        v = { id: bg.id, px: t.x, py: t.y - cell * ROWS, scale: 1, anim: null, color: bg.color, r: bg.r, c: bg.c };
      } else { v.color = bg.color; v.r = bg.r; v.c = bg.c; }
      next.push(v);
    }
    gems.length = 0; for (const g of next) gems.push(g);
    for (const g of gems) {
      const t = cellCenter(g.r, g.c);
      setMove(g, g.px, g.py, t.x, t.y, FALL_MS);
    }
    phase = { name: 'fall', t: 0 };
  }

  function doReshuffle() {
    state = 'reshuffle';
    popups.push({ x: W / 2, y: H / 2, text: '换个新局', life: 0, max: 1.1 });
    board = newBoard(ROWS, COLS, COLORS);
    syncGemsFromBoard(true);
    setTimeout(() => { state = 'idle'; phase = null; }, 500);
  }

  // ---------- 动画辅助 ----------
  function setMove(g, fx, fy, tx, ty, dur) {
    g.anim = { type: 'move', fx, fy, tx, ty, t: 0, dur };
  }
  function easeOut(k) { return 1 - Math.pow(1 - k, 3); }

  // ---------- 主循环 ----------
  let last = 0;
  function frame(ts) {
    const dt = last ? Math.min(33, ts - last) : 16; last = ts;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  function update(dt) {
    // 推进阶段计时
    if (phase) {
      phase.t += dt;
      if (phase.name === 'swap' && phase.t >= SWAP_MS) {
        const m = findMatches(board);
        if (m.length > 0) { beginResolve(); }
        else {
          // 交换无效：换回逻辑位并播放回弹
          undoLastSwap();
          state = 'swapback';
          for (const g of gems) {
            const bg = board.gems.find(b => b.id === g.id);
            if (bg) { const t = cellCenter(bg.r, bg.c); setMove(g, g.px, g.py, t.x, t.y, SWAP_MS); }
          }
          sndInvalid();
          phase = { name: 'swapback', t: 0 };
        }
      } else if (phase.name === 'swapback' && phase.t >= SWAP_MS) {
        state = 'idle'; phase = null; selected = null;
      } else if (phase.name === 'pop' && phase.t >= POP_MS) {
        doCollapseAnim();
      } else if (phase.name === 'fall' && phase.t >= FALL_MS) {
        const m = findMatches(board);
        if (m.length > 0) { markPops(m, false); phase = { name: 'pop', t: 0 }; }
        else {
          if (!hasMove(board)) { doReshuffle(); return; }
          state = 'idle'; phase = null; selected = null;
        }
      }
    }

    // 推进宝石动画
    for (const g of gems) {
      if (g.anim && g.anim.type === 'move') {
        g.anim.t = Math.min(g.anim.dur, g.anim.t + dt);
        const k = easeOut(g.anim.t / g.anim.dur);
        g.px = g.anim.fx + (g.anim.tx - g.anim.fx) * k;
        g.py = g.anim.fy + (g.anim.ty - g.anim.fy) * k;
        if (g.anim.t >= g.anim.dur) { g.px = g.anim.tx; g.py = g.anim.ty; g.anim = null; }
      } else if (g.anim && g.anim.type === 'pop') {
        g.anim.t = Math.min(g.anim.dur, g.anim.t + dt);
      } else {
        // 静止时吸附到目标（兜底）
        const t = cellCenter(g.r, g.c);
        g.px += (t.x - g.px) * 0.3;
        g.py += (t.y - g.py) * 0.3;
      }
    }

    // 粒子
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt / 16; p.y += p.vy * dt / 16;
      p.vy += 0.12 * dt / 16; p.life += dt / 1000;
      if (p.life >= p.max) particles.splice(i, 1);
    }
    // 分数弹出
    for (let i = popups.length - 1; i >= 0; i--) {
      const p = popups[i]; p.life += dt / 1000; p.y -= 0.4 * dt / 16;
      if (p.life >= p.max) popups.splice(i, 1);
    }
  }

  // 撤销最近一次交换：attemptSwap 调用时交换了逻辑位，
  // 无效时只需再交换回来（board 中仍是被交换后的状态）。
  function undoLastSwap() {
    if (lastSwap) { swapPositions(lastSwap.a, lastSwap.b); lastSwap = null; }
  }

  // ---------- 渲染 ----------
  function render() {
    ctx.clearRect(0, 0, W, H);
    // 背景
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#11151f');
    g.addColorStop(1, '#0b0e16');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    // 棋盘底
    const bw = cell * COLS, bh = cell * ROWS;
    roundRect(boardX - 8, boardY - 8, bw + 16, bh + 16, 16);
    ctx.fillStyle = 'rgba(255,255,255,0.04)'; ctx.fill();

    // 格子底纹
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const x = boardX + c * cell, y = boardY + r * cell;
      roundRect(x + 3, y + 3, cell - 6, cell - 6, 8);
      ctx.fillStyle = ((r + c) % 2 === 0) ? 'rgba(255,255,255,0.025)' : 'rgba(255,255,255,0.05)';
      ctx.fill();
    }

    // 宝石
    for (const vg of gems) {
      const p = PALETTE[vg.color] || PALETTE[0];
      let scale = 1;
      if (vg.anim && vg.anim.type === 'pop') {
        const k = vg.anim.t / vg.anim.dur;
        scale = k < 0.4 ? 1 + k * 0.6 : 1.24 * (1 - (k - 0.4) / 0.6);
        if (scale < 0) scale = 0;
      }
      const sel = selected && selected.id === vg.id;
      drawGem(vg.px, vg.py, cell * 0.42 * scale, p, sel);
    }

    // 选中环
    if (selected) {
      const t = cellCenter(selected.r, selected.c);
      const pr = cell * 0.46 + Math.sin(performance.now() / 200) * 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(t.x, t.y, pr, 0, Math.PI * 2); ctx.stroke();
    }

    // 粒子
    for (const p of particles) {
      const a = 1 - p.life / p.max;
      ctx.globalAlpha = Math.max(0, a);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 分数弹出
    for (const p of popups) {
      const a = p.life < 0.1 ? p.life / 0.1 : (1 - (p.life - 0.1) / (p.max - 0.1));
      ctx.globalAlpha = Math.max(0, Math.min(1, a));
      ctx.fillStyle = '#fff';
      ctx.font = 'bold ' + Math.round(cell * 0.4) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawGem(x, y, rad, p, sel) {
    ctx.save();
    ctx.translate(x, y);
    // 主体
    const grad = ctx.createRadialGradient(-rad * 0.3, -rad * 0.3, rad * 0.2, 0, 0, rad);
    grad.addColorStop(0, lighten(p.fill, 0.25));
    grad.addColorStop(1, p.fill);
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.fill();
    // 高光
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.arc(-rad * 0.3, -rad * 0.35, rad * 0.28, 0, Math.PI * 2); ctx.fill();
    // 形状符号（辅助辨识）
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = Math.max(1.5, rad * 0.12);
    drawGlyph(p.glyph, rad * 0.42);
    ctx.restore();
  }

  function drawGlyph(kind, s) {
    ctx.beginPath();
    if (kind === 'circle') { ctx.arc(0, 0, s, 0, Math.PI * 2); ctx.stroke(); }
    else if (kind === 'square') { ctx.rect(-s, -s, s * 2, s * 2); ctx.stroke(); }
    else if (kind === 'triangle') { ctx.moveTo(0, -s); ctx.lineTo(s, s); ctx.lineTo(-s, s); ctx.closePath(); ctx.stroke(); }
    else if (kind === 'diamond') { ctx.moveTo(0, -s); ctx.lineTo(s, 0); ctx.lineTo(0, s); ctx.lineTo(-s, 0); ctx.closePath(); ctx.stroke(); }
    else if (kind === 'star') {
      for (let i = 0; i < 5; i++) {
        const a1 = -Math.PI / 2 + i * 2 * Math.PI / 5;
        const a2 = a1 + Math.PI / 5;
        ctx.lineTo(Math.cos(a1) * s, Math.sin(a1) * s);
        ctx.lineTo(Math.cos(a2) * s * 0.45, Math.sin(a2) * s * 0.45);
      }
      ctx.closePath(); ctx.stroke();
    }
    else if (kind === 'plus') { ctx.moveTo(-s, 0); ctx.lineTo(s, 0); ctx.moveTo(0, -s); ctx.lineTo(0, s); ctx.stroke(); }
  }

  function spawnBurst(x, y, color) {
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 3;
      particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1, r: 2 + Math.random() * 2, life: 0, max: 0.5 + Math.random() * 0.3, color });
    }
  }

  function flashLevel() {
    popups.push({ x: W / 2, y: boardY + cell * ROWS / 2, text: '关卡 ' + level, life: 0, max: 1.0 });
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function lighten(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = Math.min(255, Math.round(r + (255 - r) * amt));
    g = Math.min(255, Math.round(g + (255 - g) * amt));
    b = Math.min(255, Math.round(b + (255 - b) * amt));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  // ---------- 输入 ----------
  let downGem = null, downX = 0, downY = 0, dragging = false, swappedThisDrag = false;

  function pos(e) {
    const rect = canvas.getBoundingClientRect();
    const t = e.touches ? e.touches[0] : e;
    return { x: t.clientX - rect.left, y: t.clientY - rect.top };
  }

  function onDown(e) {
    if (state !== 'idle') return;
    e.preventDefault();
    audio();
    const p = pos(e);
    downX = p.x; downY = p.y; dragging = true; swappedThisDrag = false;
    downGem = gemUnder(p.x, p.y);
  }
  function onMove(e) {
    if (!dragging || !downGem || swappedThisDrag || state !== 'idle') return;
    e.preventDefault();
    const p = pos(e);
    const dx = p.x - downX, dy = p.y - downY;
    if (Math.abs(dx) < cell * 0.4 && Math.abs(dy) < cell * 0.4) return;
    let dr = 0, dc = 0;
    if (Math.abs(dx) > Math.abs(dy)) dc = dx > 0 ? 1 : -1; else dr = dy > 0 ? 1 : -1;
    const target = gemAt(board, downGem.r + dr, downGem.c + dc);
    if (target) { lastSwap = { a: downGem, b: target }; attemptSwap(downGem, target); swappedThisDrag = true; }
  }
  function onUp(e) {
    if (!dragging) return;
    dragging = false;
    if (swappedThisDrag) { selected = null; downGem = null; return; }
    const p = pos(e.changedTouches ? { touches: e.changedTouches } : e);
    const g = gemUnder(p.x, p.y);
    downGem = null;
    if (!g) { selected = null; return; }
    if (!selected) { selected = g; }
    else if (selected.id === g.id) { selected = null; }
    else if (adjacent(selected, g)) { lastSwap = { a: selected, b: g }; attemptSwap(selected, g); selected = null; }
    else { selected = g; }
  }

  canvas.addEventListener('mousedown', onDown);
  canvas.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
  canvas.addEventListener('touchstart', onDown, { passive: false });
  canvas.addEventListener('touchmove', onMove, { passive: false });
  canvas.addEventListener('touchend', onUp, { passive: false });

  btnMute.addEventListener('click', () => {
    muted = !muted;
    btnMute.textContent = muted ? '🔇' : '♪';
    btnMute.classList.toggle('off', muted);
  });
  btnRestart.addEventListener('click', () => { audio(); newGame(); });

  window.addEventListener('resize', resize);

  // ---------- 启动 ----------
  function main() {
    resize();
    newGame();
    requestAnimationFrame(frame);
  }
  main();
})();
