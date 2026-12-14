'use strict';
(function () {
  const canvas = document.getElementById('c');
  const wrap = document.getElementById('wrap');
  const ctx = canvas.getContext('2d');
  const game = new PoolGame();
  const VW = 900, VH = 500;
  let view = { scale: 1, ox: 0, oy: 0 };
  let dragging = false, dragStart = null;
  // [ChargeControl] MAXPULL 已废弃：满蓄力改用视口短边*0.34（见 updateAim 屏幕像素距离）

  // audio
  let actx = null, muted = false;
  function ensureAudio() {
    if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; } }
    if (actx && actx.state === 'suspended') actx.resume();
  }
  const PENT = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25];
  function tone(freq, dur, type, vol) {
    if (muted || !actx) return;
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    o.connect(g); g.connect(actx.destination);
    const t = actx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol || 0.18, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function sfxHit(sp) { const i = Math.min(PENT.length - 1, Math.floor(sp / 300) % PENT.length); tone(PENT[i], 0.06, 'triangle', 0.10); }
  function sfxCushion(sp) { if (sp < 70) return; tone(170, 0.04, 'sine', 0.05); }
  function sfxPot(combo) { const i = Math.min(PENT.length - 1, 2 + combo); tone(PENT[i], 0.22, 'sine', 0.20); setTimeout(() => tone(PENT[i] * 1.5, 0.18, 'sine', 0.10), 40); }
  function sfxScratch() { tone(120, 0.3, 'sawtooth', 0.16); }
  function sfxClear() { [0, 2, 4, 5, 7].forEach((p, i) => setTimeout(() => tone(PENT[p % PENT.length] * (i > 4 ? 2 : 1), 0.3, 'sine', 0.18), i * 90)); }

  // floats
  let floats = [];
  function addFloat(x, y, text, color) { floats.push({ x, y, text, color: color || '#fff', life: 1.1 }); }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const cw = wrap.clientWidth, ch = wrap.clientHeight;
    canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
    canvas.width = Math.floor(cw * dpr); canvas.height = Math.floor(ch * dpr);
    const scale = Math.min(canvas.width / VW, canvas.height / VH);
    view.scale = scale;
    view.ox = (canvas.width - VW * scale) / 2;
    view.oy = (canvas.height - VH * scale) / 2;
  }
  window.addEventListener('resize', resize);

  function toVirtual(e) {
    const rect = canvas.getBoundingClientRect();
    const px = (e.clientX - rect.left) * (canvas.width / rect.width);
    const py = (e.clientY - rect.top) * (canvas.height / rect.height);
    return { x: (px - view.ox) / view.scale, y: (py - view.oy) / view.scale };
  }

  // input
  let downScreen = null;   // [ChargeControl] 屏幕坐标锚点，用于归一化蓄力
  function updateAim(e) {
    const v = toVirtual(e);
    if (!dragStart) dragStart = v;
    // 任意位置按下，拖动向量取反 = 击球方向；力度只看拖了多远（不再受白球贴边的限制）
    const dx = dragStart.x - v.x, dy = dragStart.y - v.y;
    const dist = Math.hypot(dx, dy);
    game.aimAngle = Math.atan2(dy, dx);
    // [ChargeControl] 满蓄力 = 视口短边*0.34（屏幕像素距离），不再写死 220
    const sr = canvas.getBoundingClientRect();
    const spd = Math.hypot(e.clientX - downScreen.x, e.clientY - downScreen.y);
    game.aimPower = Math.max(0, Math.min(1, spd / (Math.min(sr.width, sr.height) * 0.34)));
  }
  function onDown(e) {
    ensureAudio();
    if (game.status === 'start') { game.begin(); return; }
    if (game.status === 'levelclear') { game.nextLevel(); return; }
    if (game.status !== 'aim') return;
    dragging = true; dragStart = toVirtual(e); downScreen = { x: e.clientX, y: e.clientY }; updateAim(e); e.preventDefault();
  }
  function onMove(e) { if (!dragging) return; updateAim(e); e.preventDefault(); }
  function onUp(e) {
    if (!dragging) return;
    dragging = false; dragStart = null;
    if (game.aimPower > 0.04) game.shoot(game.aimAngle, game.aimPower);
    e.preventDefault();
  }
  canvas.addEventListener('pointerdown', onDown);
  // [ChargeControl] move 绑 window（不只 canvas），拖出画面也持续更新蓄力
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);

  window.addEventListener('keydown', (e) => {
    if (game.status !== 'aim') return;
    if (e.key === 'ArrowLeft') game.aimAngle -= 0.04;
    else if (e.key === 'ArrowRight') game.aimAngle += 0.04;
    else if (e.key === 'ArrowUp') game.aimPower = Math.min(1, game.aimPower + 0.04);
    else if (e.key === 'ArrowDown') game.aimPower = Math.max(0.04, game.aimPower - 0.04);
    else if (e.key === ' ') { ensureAudio(); if (game.aimPower > 0.04) game.shoot(game.aimAngle, game.aimPower); }
    else return;
    e.preventDefault();
  });

  document.getElementById('muteBtn').addEventListener('click', (e) => { muted = !muted; e.target.textContent = muted ? '声音 关' : '声音 开'; e.stopPropagation(); });
  document.getElementById('restartBtn').addEventListener('click', (e) => { game.restart(); e.stopPropagation(); });
  document.getElementById('levelBtn').addEventListener('click', (e) => { if (game.status === 'aim' || game.status === 'rolling') { game.setupLevel(game.level); game.status = 'aim'; } e.stopPropagation(); });

  function predict() {
    const dir = { x: Math.cos(game.aimAngle), y: Math.sin(game.aimAngle) };
    const ox = game.cue.x, oy = game.cue.y;
    let bestT = Infinity, hitBall = null;
    for (const b of game.objectBalls) {
      if (b.potted) continue;
      const fx = ox - b.x, fy = oy - b.y;
      const bd = fx * dir.x + fy * dir.y;
      const c = fx * fx + fy * fy - (2 * game.R) * (2 * game.R);
      const disc = bd * bd - c;
      if (disc >= 0) { const t = -bd - Math.sqrt(disc); if (t > 0.001 && t < bestT) { bestT = t; hitBall = b; } }
    }
    let railT = Infinity, rp = null, rd = null;
    const tryRail = (t, px, py, ndx, ndy, side) => {
      if (t > 0.001 && t < railT) {
        let ok = true;
        if (side === 'v') ok = !(py > game.playTop + game.R && py < game.playBottom - game.R && !game._mouthY(py));
        else ok = !(px > game.playLeft + game.R && px < game.playRight - game.R && !game._mouthX(px));
        if (ok) { railT = t; rp = [px, py]; rd = [ndx, ndy]; }
      }
    };
    if (dir.x < 0) { const t = (game.playLeft + game.R - ox) / dir.x; tryRail(t, game.playLeft + game.R, oy + dir.y * t, -dir.x, dir.y, 'v'); }
    if (dir.x > 0) { const t = (game.playRight - game.R - ox) / dir.x; tryRail(t, game.playRight - game.R, oy + dir.y * t, -dir.x, dir.y, 'v'); }
    if (dir.y < 0) { const t = (game.playTop + game.R - oy) / dir.y; tryRail(t, ox + dir.x * t, game.playTop + game.R, dir.x, -dir.y, 'h'); }
    if (dir.y > 0) { const t = (game.playBottom - game.R - oy) / dir.y; tryRail(t, ox + dir.x * t, game.playBottom - game.R, dir.x, -dir.y, 'h'); }

    const res = { l1: null, l2: null, ghost: null, obj: null };
    if (hitBall && bestT < railT) {
      const cx = ox + dir.x * bestT, cy = oy + dir.y * bestT;
      res.l1 = [ox, oy, cx, cy];
      res.ghost = [cx, cy];
      const odx = hitBall.x - cx, ody = hitBall.y - cy, ol = Math.hypot(odx, ody) || 1;
      res.obj = [hitBall.x, hitBall.y, hitBall.x + odx / ol * 60, hitBall.y + ody / ol * 60];
    } else if (rp) {
      res.l1 = [ox, oy, rp[0], rp[1]];
      res.l2 = [rp[0], rp[1], rp[0] + rd[0] * 120, rp[1] + rd[1] * 120];
    } else {
      res.l1 = [ox, oy, ox + dir.x * 420, oy + dir.y * 420];
    }
    return res;
  }

  function lighten(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) + amt, g = ((n >> 8) & 255) + amt, b = (n & 255) + amt;
    r = Math.min(255, r); g = Math.min(255, g); b = Math.min(255, b);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }
  function drawBall(b, isCue) {
    ctx.save();
    ctx.beginPath(); ctx.arc(b.x, b.y, game.R, 0, Math.PI * 2);
    const grad = ctx.createRadialGradient(b.x - game.R * 0.35, b.y - game.R * 0.35, game.R * 0.2, b.x, b.y, game.R);
    if (isCue) { grad.addColorStop(0, '#ffffff'); grad.addColorStop(1, '#cfcfcf'); }
    else { const col = game.colors[b.idx % game.colors.length]; grad.addColorStop(0, lighten(col, 45)); grad.addColorStop(1, col); }
    ctx.fillStyle = grad; ctx.fill();
    ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.stroke();
    if (!isCue) { ctx.beginPath(); ctx.arc(b.x, b.y, game.R * 0.32, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill(); }
    ctx.restore();
  }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0e0b08'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, VW, VH); ctx.clip();

    ctx.fillStyle = '#15100b'; ctx.fillRect(0, 0, VW, VH);

    // wood rail
    roundRect(game.outerLeft, game.outerTop, game.outerRight - game.outerLeft, game.outerBottom - game.outerTop, 18);
    ctx.fillStyle = '#5a3a22'; ctx.fill();
    // cushion frame
    roundRect(game.playLeft - 6, game.playTop - 6, (game.playRight - game.playLeft) + 12, (game.playBottom - game.playTop) + 12, 8);
    ctx.fillStyle = '#0d6b3f'; ctx.fill();
    // felt
    const fg = ctx.createLinearGradient(0, game.playTop, 0, game.playBottom);
    fg.addColorStop(0, '#13834e'); fg.addColorStop(1, '#0c6840');
    roundRect(game.playLeft, game.playTop, game.playRight - game.playLeft, game.playBottom - game.playTop, 6);
    ctx.fillStyle = fg; ctx.fill();

    // pockets
    for (const p of game.pockets) { ctx.beginPath(); ctx.arc(p[0], p[1], game.PR, 0, Math.PI * 2); ctx.fillStyle = '#0a0a0a'; ctx.fill(); }

    // aim guide
    if (game.status === 'aim' && !game.cue.potted) {
      const pr = predict();
      ctx.save();
      ctx.setLineDash([8, 7]); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      if (pr.l1) { ctx.beginPath(); ctx.moveTo(pr.l1[0], pr.l1[1]); ctx.lineTo(pr.l1[2], pr.l1[3]); ctx.stroke(); }
      if (pr.l2) { ctx.setLineDash([5, 6]); ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.moveTo(pr.l2[0], pr.l2[1]); ctx.lineTo(pr.l2[2], pr.l2[3]); ctx.stroke(); }
      ctx.setLineDash([]);
      if (pr.ghost) { ctx.beginPath(); ctx.arc(pr.ghost[0], pr.ghost[1], game.R, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.6; ctx.stroke(); }
      if (pr.obj) { ctx.beginPath(); ctx.moveTo(pr.obj[0], pr.obj[1]); ctx.lineTo(pr.obj[2], pr.obj[3]); ctx.strokeStyle = 'rgba(255,230,120,0.9)'; ctx.lineWidth = 2.4; ctx.stroke(); }
      const al = 20 + game.aimPower * 46;
      ctx.beginPath(); ctx.moveTo(game.cue.x, game.cue.y); ctx.lineTo(game.cue.x + Math.cos(game.aimAngle) * al, game.cue.y + Math.sin(game.aimAngle) * al);
      ctx.strokeStyle = 'rgba(255,200,80,' + (0.4 + 0.5 * game.aimPower) + ')'; ctx.lineWidth = 3 + game.aimPower * 3; ctx.stroke();
      ctx.restore();
    }

    // balls
    for (const b of game.objectBalls) if (!b.potted) drawBall(b, false);
    if (game.cue && !game.cue.potted) drawBall(game.cue, true);

    // floats
    for (const f of floats) {
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
      ctx.font = 'bold 18px sans-serif'; ctx.fillStyle = f.color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(f.text, f.x, f.y);
      ctx.globalAlpha = 1;
    }

    // HUD
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, 0, VW, 42);
    ctx.fillStyle = '#f3e9dc'; ctx.font = '15px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('关卡 ' + game.level, 16, 21);
    ctx.fillText('杆数 ' + game.strokes, 120, 21);
    ctx.fillText('总分 ' + game.score, 224, 21);
    ctx.fillText('最佳 ' + game.bestScore + '（第' + game.bestLevel + '关）', 350, 21);

    if (game.status === 'aim' && game.level === 1 && game.strokes === 0) {
      ctx.fillStyle = 'rgba(243,233,220,0.8)'; ctx.font = '14px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('拖动白球后方蓄力，松手击球；把彩球全部打进袋', VW / 2, game.playBottom + 30);
    }

    if (game.status === 'start') drawOverlay('桌球 · 一杆清台', ['拖动白球后方蓄力，松手击球', '把桌上彩球全打进袋 · 越省杆越好', '点击开始']);
    else if (game.status === 'levelclear') drawOverlay('第 ' + game.level + ' 关 · 清台！', ['总分 ' + game.score + '   杆数 ' + game.strokes, '点击进入第 ' + (game.level + 1) + ' 关']);

    ctx.restore();
  }
  function drawOverlay(title, lines) {
    ctx.fillStyle = 'rgba(8,6,4,0.72)'; ctx.fillRect(0, 0, VW, VH);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe9b0'; ctx.font = 'bold 34px sans-serif'; ctx.fillText(title, VW / 2, VH / 2 - 50);
    ctx.fillStyle = '#f3e9dc'; ctx.font = '16px sans-serif';
    lines.forEach((l, i) => ctx.fillText(l, VW / 2, VH / 2 + 10 + i * 28));
  }

  // loop
  let last = 0;
  function frame(t) {
    const dt = last ? Math.min((t - last) / 1000, 1 / 30) : 0; last = t;
    game.step(dt);
    for (const ev of game.events) {
      if (ev.type === 'hit') { if (ev.speed > 120) sfxHit(ev.speed); }
      else if (ev.type === 'cushion') sfxCushion(ev.speed);
      else if (ev.type === 'pot') { sfxPot(ev.combo); addFloat(ev.x, ev.y, '+' + ev.pts + (ev.combo > 1 ? '  ×' + ev.combo : ''), '#ffe27a'); }
      else if (ev.type === 'scratch') sfxScratch();
      else if (ev.type === 'scratchdone') addFloat(game.cue.x, game.cue.y - 20, '犯规 -50', '#ff8a8a');
      else if (ev.type === 'levelclear') sfxClear();
    }
    game.events.length = 0;
    for (const f of floats) { f.y -= 0.4; f.life -= dt; }
    floats = floats.filter(f => f.life > 0);
    render();
    requestAnimationFrame(frame);
  }

  resize();
  requestAnimationFrame(frame);

  // 只读探针（真浏览器/无头冒烟用）
  window.__POOL = {
    get: () => ({ status: game.status, aimPower: game.aimPower, aimAngle: game.aimAngle,
      cue: game.cue ? { x: game.cue.x, y: game.cue.y, vx: game.cue.vx, vy: game.cue.vy } : null,
      potted: game.cue ? game.cue.potted : null })
  };
})();
