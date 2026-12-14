/* 叠不倒 · Tumble Tower — Canvas 世界 + DOM 界面；无外链资源
 * 真物理：每只不倒翁是一根带修复力矩+阻尼的摆，落点偏心给上方叠加静态失衡，
 * 下方摆的角加速度通过底座耦合传给上方，整塔重心投影越出底座或单只倾角越界即倾覆。
 */
(function () {
  'use strict';
  const C = Object.freeze({ W: 720, H: 1160, CX: 360, GROUND: 968, DT: 1 / 120,
    DH: 96, SUPPORT_HALF: 104, FALL_ANGLE: 0.86, BIAS_GAIN: 0.72, COUPLE: 11,
    DROP_KICK: 0.0062, NUDGE_GAIN: 0.055, NUDGE_CD: 0.1, NUDGE_MAX: 26,
    SETTLE_MOTION: 0.055, SETTLE_TIME: 0.5, MAX_DOLLS: 9, AIM_LIMIT: 96 });
  const DOLLS = [
    { name: '青竹', en: 'Bamboo', color: '#7a9a72', dark: '#4e6b4c', K: 22, damp: 2.6, dh: 96, mass: 1, need: 0, note: '温顺均衡，第一手' },
    { name: '陶土', en: 'Clay', color: '#b98b63', dark: '#8a5f3c', K: 30, damp: 3.1, dh: 90, mass: 1.45, need: 500, note: '沉稳，回正快' },
    { name: '朱砂', en: 'Cinnabar', color: '#b5503c', dark: '#863627', K: 36, damp: 2.4, dh: 88, mass: 1.15, need: 1500, note: '重心低，最不服歪' },
    { name: '墨石', en: 'Inkstone', color: '#4a5550', dark: '#2b3330', K: 17, damp: 1.9, dh: 108, mass: 1.3, need: 3200, note: '高而飘，险中求稳' },
    { name: '金穗', en: 'Goldtassel', color: '#c1a24e', dark: '#917531', K: 27, damp: 2.8, dh: 100, mass: 1.1, need: 5600, note: '全面耐叠，压轴之选' }
  ];
  const SAVE_KEY = 'dg:tumble-tower:v1';
  const $ = id => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const finite = v => Number.isFinite(v);
  let save = loadSave();
  let st = null, particles = [], toastTimer = 0, lastFrame = 0, uiClock = 0;

  function loadSave() {
    const base = { best: 0, total: 0, rounds: 0, mute: false, doll: 0, unlocked: DOLLS.map((_, i) => i === 0) };
    try {
      const raw = localStorage.getItem(SAVE_KEY); if (!raw) return base;
      const v = JSON.parse(raw);
      return { ...base, ...v, unlocked: DOLLS.map((_, i) => !!(v.unlocked && v.unlocked[i]) || i === 0) };
    } catch (_) { return base; }
  }
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (_) {} }
  function dollType() { return DOLLS[save.doll] || DOLLS[0]; }

  function resetState(phase) {
    st = { phase: phase || 'ready', dolls: [], offset: 0, aimX: C.CX,
      banked: 0, pending: 0, combo: 1, settleT: 0, nudgeCd: 0,
      topple: false, cash: false, autoFreeze: false, time: 0, camY: 0,
      typeIdx: save.doll, score: 0, bestAtStart: save.best };
    particles = [];
    updateBook(); updateUI();
  }
  function startRound() {
    resetState('aim');
    $('hud').classList.add('on');
    $('ovStart').style.display = 'none'; $('ovResult').style.display = 'none';
    toast('左右拖动选落点，松手放下第一只');
  }

  // —— 物理：固定步长积分 ——
  // 每只翁：θ 相对竖直倾角；θeq 由上方累计偏心决定（静态失衡）；
  // 修复力矩 -K·sin(θ-θeq) + 阻尼 -damp·ω + 下方底座角加速度耦合 → 真实阻尼摆动。
  function stepPhysics(dt) {
    if (!st || st.autoFreeze || (st.phase !== 'wobble' && st.phase !== 'aim')) return;
    const d = dollType(), n = st.dolls.length;
    st.time += dt; st.nudgeCd = Math.max(0, st.nudgeCd - dt);
    if (!n) return;
    // 1) 计算每只的平衡倾角（累计自身及上方偏心 / 分摊高度）
    let cum = 0;
    for (let i = n - 1; i >= 0; i--) {
      cum += st.dolls[i].offset;
      const span = C.DH * (n - i);
      let eq = clamp(cum / span * C.BIAS_GAIN, -C.FALL_ANGLE, C.FALL_ANGLE);
      st.dolls[i].thetaEq = eq;
    }
    // 2) 逐只积分：弹簧耦合摆（下方翁的偏角把上方一起带着走，真实传递晃动）
    //    alpha = -K·sin(θ-θeq) - damp·ω + COUPLE·(θ_below-θ)
    //    量纲统一为角加速度，不会因质量/臂长连乘而爆炸。
    for (let i = 0; i < n; i++) {
      const b = st.dolls[i];
      const below = i > 0 ? st.dolls[i - 1] : null;
      const tauRestore = -d.K * Math.sin(b.theta - b.thetaEq);
      const tauDamp = -d.damp * b.omega;
      const tauCouple = below ? C.COUPLE * (below.theta - b.theta) : 0;
      const alpha = (tauRestore + tauDamp + tauCouple) / d.mass;
      b.lastAlpha = alpha;
      b.omega += alpha * dt;
      if (!finite(b.omega)) b.omega = 0;
      b.theta += b.omega * dt;
      if (!finite(b.theta)) b.theta = 0;
    }
    // 3) 整塔重心投影 + 单只倾角 → 倾覆判定
    //    cursorX 用绝对坐标（从底座中心 CX + 底座偏移出发），与绘制一致
    let cursorX = C.CX + st.dolls[0].groundX, msum = 0, xsum = 0, maxTilt = 0;
    for (let i = 0; i < n; i++) {
      const b = st.dolls[i];
      cursorX += (i ? C.DH * Math.sin(st.dolls[i - 1].theta) : 0) + b.offset;
      const comX = cursorX + (C.DH / 2) * Math.sin(b.theta);
      xsum += d.mass * comX; msum += d.mass;
      maxTilt = Math.max(maxTilt, Math.abs(b.theta));
    }
    const comX = msum ? xsum / msum : C.CX;
    st.comX = comX; st.comOff = comX - C.CX; st.maxTilt = maxTilt;
    if (st.phase === 'wobble' && (Math.abs(st.comOff) > C.SUPPORT_HALF || maxTilt > C.FALL_ANGLE)) {
      topple(); return;
    }
    // 4) 稳定判定：整塔角速度趋零（=不再摆动）且持续一小段时间 → 落袋。
    //    稳态倾角因耦合会偏离 thetaEq，故不能用 |theta-thetaEq| 当运动量。
    if (st.phase === 'wobble') {
      let motion = 0;
      for (const b of st.dolls) motion += Math.abs(b.omega);
      st.motion = motion;
      if (motion < C.SETTLE_MOTION) {
        st.settleT += dt;
        if (st.settleT >= C.SETTLE_TIME) settleDoll();
      } else st.settleT = 0;
    }
    // 相机跟随塔顶：塔越高 n 越大，画面需整体下移才能把塔顶留在视野内。
    // 所有渲染点统一用 y = ... - camY，故 camY 必须为负（画面下移 = 相机上移看塔顶）。
    const target = -Math.max(0, (n - 5) * C.DH * 0.9);
    st.camY += (target - st.camY) * Math.min(1, dt * 4);
  }

  function placeDoll(worldX) {
    if (st.phase !== 'aim') return false;
    const d = dollType(), n = st.dolls.length;
    if (n >= C.MAX_DOLLS) { toast('这塔够高了，见好就收吧'); return false; }
    const centerTop = C.CX + (n ? C.DH * Math.sin(st.dolls[n - 1].theta) : 0);
    let off = clamp((worldX - centerTop), -C.AIM_LIMIT, C.AIM_LIMIT);
    if (!finite(off)) off = 0;
    const groundX = n ? 0 : off;
    if (n === 0) off = 0; // 第一只落在底座中心，底座承载靠 groundX 微调
    const theta = clamp(off / C.DH * 0.5, -0.4, 0.4);
    st.dolls.push({ theta, omega: off * C.DROP_KICK, thetaEq: 0, lastAlpha: 0, offset: off, groundX, typeIdx: save.doll });
    st.phase = 'wobble'; st.settleT = 0;
    st.pending = Math.round((90 + n * 25) * st.combo);
    tone(300 + n * 42, .08, .02);
    updateUI(); return true;
  }
  function nudge(dx) {
    if (st.phase !== 'wobble' || st.nudgeCd > 0 || !st.dolls.length) return false;
    const amt = clamp(dx, -C.NUDGE_MAX, C.NUDGE_MAX) * C.NUDGE_GAIN;
    if (!finite(amt) || Math.abs(amt) < 0.001) return false;
    const top = st.dolls[st.dolls.length - 1];
    top.omega = clamp(top.omega + amt, -8, 8);
    if (st.dolls.length > 1) st.dolls[st.dolls.length - 2].omega = clamp(st.dolls[st.dolls.length - 2].omega + amt * 0.35, -8, 8);
    st.nudgeCd = C.NUDGE_CD;
    st.nudges = (st.nudges || 0) + 1;
    return true;
  }
  function settleDoll() {
    if (st.phase !== 'wobble') return;
    st.banked += st.pending; st.score = st.banked;
    st.pending = 0; st.combo = Math.min(9, st.combo + 1);
    st.phase = 'aim'; st.settleT = 0;
    st.aimX = C.CX + (st.dolls.length ? C.DH * Math.sin(st.dolls[st.dolls.length - 1].theta) : 0);
    for (let i = 0; i < 12; i++) particles.push({ x: C.CX + (Math.random() - .5) * 140, y: C.GROUND - st.dolls.length * C.DH - st.camY + (Math.random() - .5) * 40, vx: (Math.random() - .5) * 60, vy: -20 - Math.random() * 40, life: .6 + Math.random() * .5, c: dollType().color });
    tone(523 + st.dolls.length * 60, .14, .03);
    toast('稳住了 · +' + (st.banked) + ' 已落袋');
    updateUI();
  }
  function topple() {
    if (st.phase === 'result') return;
    st.topple = true; st.phase = 'result'; st.pending = 0; st.score = st.banked;
    // 倾覆演出：给每只翁一个甩出的速度
    st.dolls.forEach((b, i) => { b.omega += (i % 2 ? -1 : 1) * (1.5 + Math.random()); b.theta += (Math.random() - .5) * .3; });
    finishRound();
  }
  function cashOut() {
    if (st.phase !== 'aim' || !st.dolls.length) { toast('先稳住一只再收'); return false; }
    st.cash = true; st.phase = 'result'; st.score = st.banked;
    finishRound(); return true;
  }
  function finishRound() {
    st.phase = 'result'; st.score = st.banked;
    save.rounds++; save.total += st.score; save.best = Math.max(save.best, st.score);
    DOLLS.forEach((d, i) => { if (save.total >= d.need) save.unlocked[i] = true; });
    persist(); updateBook();
    $('resultEyebrow').textContent = st.cash ? '见好就收' : (st.topple ? '塔倾了' : '收工');
    $('resultTitle').textContent = st.cash ? '落袋为安' : (st.score >= 1200 ? '稳如青竹' : st.score >= 600 ? '叠得不错' : '差一点，就稳住了');
    $('rScore').textContent = st.score;
    $('rHeight').textContent = st.dolls.length;
    $('rCombo').textContent = '×' + st.combo;
    $('rBest').textContent = save.best;
    $('rStars').textContent = st.score >= 1200 ? '★★★' : st.score >= 600 ? '★★☆' : st.score > 0 ? '★☆☆' : '☆☆☆';
    setTimeout(() => { if (st.phase === 'result') $('ovResult').style.display = 'flex'; }, st.topple ? 700 : 350);
    updateUI();
  }
  function setDoll(i) {
    if (i < 0 || i >= DOLLS.length || !save.unlocked[i]) return false;
    save.doll = i; persist();
    if (st) st.typeIdx = i;
    updateBook(); updateUI(); toast('换翁 · ' + DOLLS[i].name); return true;
  }
  function resetSave() { save = { best: 0, total: 0, rounds: 0, mute: save.mute, doll: 0, unlocked: DOLLS.map((_, i) => i === 0) }; persist(); resetState('ready'); }
  function setTotal(n) { save.total = n; DOLLS.forEach((d, i) => { if (n >= d.need) save.unlocked[i] = true; }); persist(); updateBook(); }
  function toggleMute() {
    save.mute = !save.mute; persist();
    $('btnMute').textContent = save.mute ? '×' : '♪';
    $('btnMute').setAttribute('aria-label', save.mute ? '取消静音' : '静音');
    if (window.BGM) BGM.setMuted(save.mute);
  }
  function updateBook() {
    const grid = $('tumblerGrid'); if (!grid) return;
    grid.innerHTML = '';
    DOLLS.forEach((d, i) => {
      const b = document.createElement('button');
      b.className = 'tum-card' + (save.unlocked[i] ? '' : ' locked') + (save.doll === i ? ' active' : '');
      b.style.setProperty('--sw', d.color); b.style.setProperty('--dk', d.dark);
      b.innerHTML = '<span class="doll"></span><b>' + d.name + '</b><small>' + (save.unlocked[i] ? d.note : '累计 ' + d.need + ' 分解锁') + '</small><span class="lock">' + (save.unlocked[i] ? (save.doll === i ? '用' : '') : '锁') + '</span>';
      b.addEventListener('click', () => setDoll(i)); grid.appendChild(b);
    });
  }
  function updateUI() {
    if (!st) return;
    $('heightVal').textContent = st.dolls.length;
    $('pendingVal').textContent = st.pending;
    $('bankedVal').textContent = st.banked;
    $('comboVal').textContent = '×' + st.combo;
    $('bestVal').textContent = save.best;
    $('totalVal').textContent = save.total;
    $('roundVal').textContent = save.rounds + 1;
    const off = st.comOff || 0, ratio = clamp(off / C.SUPPORT_HALF, -1, 1);
    $('comMark').style.left = ((ratio * 0.5 + 0.5) * 100) + '%';
    const risky = st.phase === 'wobble' && (Math.abs(ratio) > .62 || (st.maxTilt || 0) > C.FALL_ANGLE * .62);
    $('stabilityLabel').textContent = st.phase === 'wobble' ? (risky ? '险' : '晃') : (st.dolls.length ? '稳' : '—');
    $('stabilityLabel').classList.toggle('warn', !!risky);
    $('btnDrop').disabled = st.phase !== 'aim';
    $('btnDrop').textContent = st.dolls.length ? '放下第 ' + (st.dolls.length + 1) + ' 只' : '放下第一只';
    $('btnCash').disabled = st.phase !== 'aim' || !st.dolls.length;
    if (st.phase === 'aim') { $('phaseLabel').textContent = '待叠'; $('hint').textContent = st.dolls.length ? '左右拖动选落点' : '放下第一只，压稳底座'; }
    else if (st.phase === 'wobble') { $('phaseLabel').textContent = '扶正'; $('hint').textContent = '左右拖动，朝倾斜的反方向扶'; }
    else { $('phaseLabel').textContent = st.topple ? '已倾' : '收工'; $('hint').textContent = '已落袋 ' + st.banked + ' 分'; }
  }
  function toast(text) { $('toast').textContent = text; $('toast').classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), 1700); }
  let audio = null;
  function tone(freq, dur, vol) {
    if (save.mute || !navigator.userActivation || !navigator.userActivation.hasBeenActive) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator(), g = audio.createGain(); o.type = 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(vol, audio.currentTime); g.gain.exponentialRampToValueAtTime(.0001, audio.currentTime + dur);
      o.connect(g); g.connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
    } catch (_) {}
  }

  /* ---------- 绘制 ---------- */
  function rrect(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  function backdrop() {
    ctx.fillStyle = '#e8e4d8'; ctx.fillRect(0, 0, C.W, C.H);
    const g = ctx.createLinearGradient(0, 0, 0, C.H); g.addColorStop(0, '#eef0e6'); g.addColorStop(.55, '#e6e7d9'); g.addColorStop(1, '#d9ddcf');
    ctx.fillStyle = g; ctx.fillRect(0, 0, C.W, C.H);
    // 远竹剪影
    ctx.save(); ctx.globalAlpha = .07; ctx.fillStyle = '#436049';
    for (let i = 0; i < 6; i++) { const x = 40 + i * 128; ctx.fillRect(x, 120, 5, 700); for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.ellipse(x + (k % 2 ? 22 : -22), 190 + k * 150, 34, 7, k % 2 ? -.5 : .5, 0, Math.PI * 2); ctx.fill(); } }
    ctx.restore();
    // 地面
    const gy = C.GROUND - (st ? st.camY : 0);
    const fg = ctx.createLinearGradient(0, gy, 0, C.H); fg.addColorStop(0, '#cdd2c1'); fg.addColorStop(1, '#b9c0ab');
    ctx.fillStyle = fg; ctx.fillRect(0, gy, C.W, C.H - gy);
    ctx.strokeStyle = 'rgba(80,96,74,.25)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(C.W, gy); ctx.stroke();
  }
  function drawPedestal() {
    const y = C.GROUND - (st ? st.camY : 0);
    ctx.save();
    ctx.fillStyle = 'rgba(40,52,42,.16)'; ctx.beginPath(); ctx.ellipse(C.CX, y + 16, C.SUPPORT_HALF + 18, 20, 0, 0, Math.PI * 2); ctx.fill();
    const g = ctx.createLinearGradient(0, y - 16, 0, y + 24); g.addColorStop(0, '#8a8f7a'); g.addColorStop(1, '#5c6455');
    ctx.fillStyle = g; rrect(C.CX - C.SUPPORT_HALF, y - 12, C.SUPPORT_HALF * 2, 30, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,240,.3)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(C.CX - C.SUPPORT_HALF + 8, y - 9); ctx.lineTo(C.CX + C.SUPPORT_HALF - 8, y - 9); ctx.stroke();
    // 安全区标记
    ctx.fillStyle = 'rgba(95,128,103,.35)'; ctx.fillRect(C.CX - 26, y - 14, 52, 4);
    ctx.restore();
  }
  function drawDoll(b, worldX, worldY, d, alpha) {
    ctx.save();
    ctx.translate(worldX, worldY); ctx.rotate(b ? b.theta : 0);
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    const half = C.DH / 2 - 6;
    // 影
    ctx.fillStyle = 'rgba(30,40,32,.14)'; ctx.beginPath(); ctx.ellipse(0, half + 4, half * .9, 8, 0, 0, Math.PI * 2); ctx.fill();
    // 身体：上圆下重的梨形（重心低）
    const g = ctx.createLinearGradient(-half, -half, half, half);
    g.addColorStop(0, d.color); g.addColorStop(1, d.dark);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(-half, half);
    ctx.bezierCurveTo(-half - 4, half - 26, -half * .82, -half * .5, -half * .5, -half);
    ctx.bezierCurveTo(-half * .2, -half - 12, half * .2, -half - 12, half * .5, -half);
    ctx.bezierCurveTo(half * .82, -half * .5, half + 4, half - 26, half, half);
    ctx.quadraticCurveTo(0, half + 12, -half, half); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(20,28,22,.28)'; ctx.lineWidth = 2; ctx.stroke();
    // 底部配重弧
    ctx.fillStyle = 'rgba(20,28,22,.2)'; ctx.beginPath(); ctx.ellipse(0, half - 12, half * .78, 12, 0, 0, Math.PI); ctx.fill();
    // 眼睛 + 腮（判定同向：实心亮=可叠）
    ctx.fillStyle = '#f4f1e4'; ctx.beginPath(); ctx.arc(-13, -6, 6, 0, Math.PI * 2); ctx.arc(13, -6, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2a332c'; ctx.beginPath(); ctx.arc(-13, -5, 2.6, 0, Math.PI * 2); ctx.arc(13, -5, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(181,80,60,.4)'; ctx.beginPath(); ctx.arc(-22, 5, 5, 0, Math.PI * 2); ctx.arc(22, 5, 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  function render() {
    backdrop(); drawPedestal();
    if (!st) return;
    const d = dollType(), camY = st.camY;
    const n = st.dolls.length;
    // 已放置的翁：自底向上累积水平位置（与物理一致）
    let cursorX = n ? C.CX + st.dolls[0].groundX : C.CX;
    for (let i = 0; i < n; i++) {
      const b = st.dolls[i];
      cursorX += (i ? C.DH * Math.sin(st.dolls[i - 1].theta) : 0) + b.offset;
      const y = C.GROUND - (i + .5) * C.DH - camY;
      const bd = DOLLS[b.typeIdx] || d;
      drawDoll(b, cursorX, y, bd, 1);
    }
    // 待放置的幽灵翁
    if (st.phase === 'aim' && n < C.MAX_DOLLS) {
      const topY = C.GROUND - n * C.DH - camY;
      const topCenter = C.CX + (n ? C.DH * Math.sin(st.dolls[n - 1].theta) : 0);
      drawDoll(null, st.aimX, topY - C.DH / 2 - camY * 0, d, .42);
      ctx.save(); ctx.setLineDash([6, 6]); ctx.strokeStyle = 'rgba(95,128,103,.5)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(topCenter, topY); ctx.lineTo(st.aimX, topY); ctx.stroke();
      ctx.restore();
    }
    // 扶正提示箭头
    if (st.phase === 'wobble' && n) {
      const topY = C.GROUND - (n - .5) * C.DH - camY;
      ctx.save(); ctx.globalAlpha = .5; ctx.fillStyle = '#b5503c'; ctx.font = '15px serif'; ctx.textAlign = 'center';
      const lean = st.dolls[n - 1].theta;
      ctx.fillText(lean > .04 ? '← 向左扶' : lean < -.04 ? '向右扶 →' : '轻轻扶住', C.CX, topY - C.DH / 2 - 16);
      ctx.restore();
    }
    // 粒子
    particles.forEach(p => { ctx.globalAlpha = clamp(p.life, 0, 1); ctx.fillStyle = p.c || '#7a9a72'; ctx.beginPath(); ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2); ctx.fill(); }); ctx.globalAlpha = 1;
  }
  function step(dt) {
    if (!st) return;
    // 物理走固定步长
    let acc = dt;
    while (acc > 0) { const s = Math.min(C.DT, acc); stepPhysics(s); acc -= s; }
    if (st.autoFreeze) return;
    particles.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 90 * dt; p.life -= dt; });
    particles = particles.filter(p => p.life > 0);
  }
  function frame(t) {
    const dt = Math.min(.05, (t - lastFrame) / 1000 || .016); lastFrame = t;
    step(dt); render(); uiClock += dt; if (uiClock > .1) { updateUI(); uiClock = 0; }
    requestAnimationFrame(frame);
  }

  /* ---------- 输入 ---------- */
  function point(e) { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * C.W / r.width, y: (e.clientY - r.top) * C.H / r.height }; }
  let ptrActive = false, lastPX = 0;
  function pointerDown(e) {
    if (st.phase === 'aim') { const p = point(e); st.aimX = clamp(p.x, C.CX - C.AIM_LIMIT, C.CX + C.AIM_LIMIT); updateUI(); }
    else if (st.phase === 'wobble') { lastPX = point(e).x; }
    ptrActive = true;
    try { cv.setPointerCapture(e.pointerId); } catch (_) {}
    e.preventDefault();
  }
  function pointerMove(e) {
    if (!ptrActive || !st) return;
    const p = point(e);
    if (st.phase === 'aim') { st.aimX = clamp(p.x, C.CX - C.AIM_LIMIT, C.CX + C.AIM_LIMIT); updateUI(); }
    else if (st.phase === 'wobble') { const dx = p.x - lastPX; lastPX = p.x; nudge(dx); }
    e.preventDefault();
  }
  function pointerUp(e) {
    if (ptrActive && st && st.phase === 'aim') placeDoll(st.aimX);
    ptrActive = false;
    try { cv.releasePointerCapture(e.pointerId); } catch (_) {}
  }
  cv.addEventListener('pointerdown', pointerDown); cv.addEventListener('pointermove', pointerMove);
  cv.addEventListener('pointerup', pointerUp); cv.addEventListener('pointercancel', pointerUp);
  $('btnStart').addEventListener('click', startRound);
  $('btnDrop').addEventListener('click', () => placeDoll(st.aimX));
  $('btnCash').addEventListener('click', cashOut);
  $('btnMute').addEventListener('click', toggleMute);
  $('btnBook').addEventListener('click', () => { $('ovBook').style.display = 'flex'; });
  $('btnBookBack').addEventListener('click', () => { $('ovBook').style.display = 'none'; });
  $('btnRetry').addEventListener('click', startRound);
  $('btnShare').addEventListener('click', () => { const a = document.createElement('a'); a.download = '叠不倒.png'; a.href = cv.toDataURL('image/png'); a.click(); });
  window.addEventListener('keydown', e => {
    if (e.code === 'Space') { e.preventDefault(); if (st.phase === 'ready' || st.phase === 'result') startRound(); else if (st.phase === 'aim') placeDoll(st.aimX); }
    if (e.code === 'KeyM') toggleMute();
    if (e.code === 'ArrowLeft' && st.phase === 'wobble') nudge(-12);
    if (e.code === 'ArrowRight' && st.phase === 'wobble') nudge(12);
  });
  window.addEventListener('resize', fit);
  function fit() {
    const sc = Math.min(innerWidth / C.W, innerHeight / C.H);
    document.documentElement.style.setProperty('--sc', sc.toFixed(4));
  }
  function init() {
    fit(); resetState(new URLSearchParams(location.search).has('auto') ? 'aim' : 'ready');
    $('btnMute').textContent = save.mute ? '×' : '♪';
    if (window.BGM) BGM.setMuted(save.mute);
    if (new URLSearchParams(location.search).has('auto')) {
      document.documentElement.classList.add('autoshot'); $('hud').classList.add('on'); $('ovStart').style.display = 'none';
      // 预叠一座偏心 yet 未倒的塔，让缩略图看得到「塔」
      const offs = [0, 14, -20, 26, -14];
      offs.forEach((o, i) => {
        st.dolls.push({ theta: (i - 2) * 0.035, omega: 0, thetaEq: (i - 2) * 0.03, lastAlpha: 0, offset: o, groundX: i === 0 ? 0 : 0 });
      });
      st.banked = 640; st.score = 640; st.combo = 3; st.phase = 'aim'; st.aimX = C.CX + 30; st.autoFreeze = true; st.camY = 0;
      updateUI();
    }
    requestAnimationFrame(frame);
  }
  window.__tumble = {
    C, DOLLS,
    get st() { return st; },
    step, startRound, placeDoll, nudge, cashOut, setDoll, resetSave, setTotal,
    // 测试专用：直接驱动物理到稳定/倾覆，绕过真实时间
    forceSettle: () => { if (st.phase === 'wobble') { for (const b of st.dolls) { b.omega = 0; b.theta = b.thetaEq; } settleDoll(); } },
    forceTopple: () => { if (st.phase === 'wobble') topple(); },
    stats: () => ({ phase: st.phase, height: st.dolls.length, banked: st.banked, pending: st.pending,
      score: st.score, combo: st.combo, comOff: st.comOff || 0, maxTilt: st.maxTilt || 0,
      motion: st.motion || 0, best: save.best, total: save.total, doll: save.doll, nudges: st.nudges || 0 })
  };
  init();
})();
