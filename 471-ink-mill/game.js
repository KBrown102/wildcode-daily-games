/* 研墨 · Ink Mill — Canvas 世界 + DOM 界面；无外链资源 */
(function () {
  'use strict';
  const C = Object.freeze({ W: 720, H: 1160, CX: 360, CY: 700, RX: 264, RY: 202, CONTACT: 122, DT: 1 / 120,
    TARGET_INK: 48, IDEAL_LO: .56, IDEAL_HI: .72, MAX_INK: 100, MAX_WATER: 100, WATER_DROP: 14,
    GRIND_SPEED: 300, PAINT_LEFT: 58, PAINT_TOP: 260, PAINT_RIGHT: 662, PAINT_BOTTOM: 735 });
  const INKS = [
    { name: '松烟', en: 'Pine Soot', color: '#252924', rate: .055, ideal: .63, need: 0, note: '温润均衡，第一方砚' },
    { name: '桐油', en: 'Tung Oil', color: '#30332c', rate: .068, ideal: .58, need: 800, note: '出墨快，宜轻腕' },
    { name: '朱砂', en: 'Cinnabar', color: '#713c32', rate: .050, ideal: .68, need: 1800, note: '暖调浓墨，宜慢研' },
    { name: '金墨', en: 'Gold Ink', color: '#81704b', rate: .045, ideal: .60, need: 3200, note: '细腻缓慢，淡处生光' },
    { name: '宿墨', en: 'Old Ink', color: '#3c403b', rate: .040, ideal: .72, need: 5000, note: '沉厚胶着，最考耐心' }
  ];
  const GUIDES = [
    { a: { x: 246, y: 355 }, b: { x: 246, y: 660 }, name: '左峰' },
    { a: { x: 360, y: 292 }, b: { x: 360, y: 684 }, name: '主峰' },
    { a: { x: 214, y: 656 }, b: { x: 506, y: 656 }, name: '远山' }
  ];
  const $ = id => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const segDist = (p, a, b) => {
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    const t = l2 ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / l2, 0, 1) : 0;
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
  };
  const SAVE_KEY = 'dg:ink-mill:v1';
  let save = loadSave();
  let st = null, particles = [], drops = [], toastTimer = 0, lastFrame = 0, uiClock = 0;

  function loadSave() {
    const base = { best: 0, total: 0, rounds: 0, mute: false, ink: 0, book: INKS.map((_, i) => i === 0) };
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return base;
      const v = JSON.parse(raw);
      return { ...base, ...v, book: INKS.map((_, i) => !!(v.book && v.book[i]) || i === 0) };
    } catch (_) { return base; }
  }
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (_) {} }
  function concentration() { return st.ink + st.water > .01 ? st.ink / (st.ink + st.water) : 0; }
  function concScore(conc, ideal) { return clamp(1 - Math.abs(conc - ideal) / .42, 0, 1); }
  function inkColor(alpha) {
    const col = INKS[st.inkType].color;
    ctx.globalAlpha = alpha; ctx.fillStyle = col; ctx.strokeStyle = col;
  }
  function resetState(phase) {
    st = { phase: phase || 'ready', ink: 0, water: 18, feel: 0, angle: -.8, active: false, lastAngle: 0, lastT: 0,
      waterCd: 0, inkType: save.ink || 0, grindQuality: 0, reserve: 0, strokes: [], current: null,
      score: 0, paintScore: 0, grindScore: 0, bestAtStart: save.best, autoFreeze: false, time: 0 };
    particles = []; drops = [];
    updateBook(); updateUI();
  }
  function startRound() {
    if (save.total >= INKS[4].need && !save.book[4]) save.book[4] = true;
    resetState('grind');
    $('hud').classList.add('on');
    $('ovStart').style.display = 'none'; $('ovResult').style.display = 'none';
    toast('沿石砚内侧转腕，墨会慢慢化开');
  }
  function addWater() {
    if (st.phase !== 'grind' || st.waterCd > 0) return false;
    st.water = Math.min(C.MAX_WATER, st.water + C.WATER_DROP);
    st.waterCd = .42;
    for (let i = 0; i < 9; i++) drops.push({ x: C.CX + 30 + Math.random() * 60, y: 390 + Math.random() * 70, vy: 150 + Math.random() * 100, life: 1 });
    tone(520, .08, .025);
    updateUI(); return true;
  }
  function grindMove(angle, now) {
    if (st.phase !== 'grind' || !st.active || st.autoFreeze) return;
    let d = angle - st.lastAngle;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    const dt = Math.max(.008, (now - st.lastT) / 1000);
    st.lastAngle = angle; st.lastT = now;
    if (Math.abs(d) > 1.15) return;
    const arc = Math.abs(d) * C.CONTACT, speed = arc / dt;
    if (arc < .25 || speed < 18 || speed > 1600) return;
    const ink = INKS[st.inkType];
    st.ink = Math.min(C.MAX_INK, st.ink + arc * ink.rate * (.82 + .18 * st.feel));
    st.water = Math.max(0, st.water - arc * .004);
    const target = clamp(1 - Math.abs(speed - C.GRIND_SPEED) / 720, 0, 1);
    st.feel = lerp(st.feel, target, clamp(arc / 85, .04, .35));
    st.angle = angle;
    for (let i = 0; i < Math.min(4, 1 + Math.floor(arc / 18)); i++) {
      particles.push({ x: C.CX + Math.cos(angle) * (70 + Math.random() * 95), y: C.CY + Math.sin(angle) * (52 + Math.random() * 70),
        vx: (Math.random() - .5) * 24, vy: -8 - Math.random() * 24, life: .6 + Math.random() * .5, size: 1 + Math.random() * 2.6 });
    }
  }
  function finishGrind() {
    if (st.phase !== 'grind') return false;
    if (st.ink < 12) { toast('墨还太少，再转几圈'); return false; }
    const conc = concentration(), ink = INKS[st.inkType];
    const fullness = clamp(st.ink / C.TARGET_INK, 0, 1);
    st.grindQuality = clamp(st.feel * .58 + concScore(conc, ink.ideal) * .42, 0, 1) * (.55 + .45 * fullness);
    st.grindScore = Math.round(st.grindQuality * 1000);
    st.reserve = Math.round(34 + st.ink * .66);
    st.phase = 'paint'; st.active = false; st.current = null;
    toast(conc < ink.ideal - .1 ? '墨色偏淡，落笔轻一些' : conc > ink.ideal + .12 ? '墨色偏浓，笔锋慢一些' : '浓淡正好，落笔');
    updateUI(); return true;
  }
  function beginStroke(p) {
    if (st.phase !== 'paint' || st.current || st.strokes.length >= 3) return false;
    if (p.x < C.PAINT_LEFT || p.x > C.PAINT_RIGHT || p.y < C.PAINT_TOP || p.y > C.PAINT_BOTTOM) return false;
    st.current = { points: [p], len: 0, jitter: 0 };
    return true;
  }
  function moveStroke(p) {
    if (!st.current) return;
    const pts = st.current.points, last = pts[pts.length - 1], d = dist(p, last);
    if (d < 2.5) return;
    if (pts.length > 2) {
      const a = pts[pts.length - 2], b = pts[pts.length - 1];
      const v1 = Math.atan2(b.y - a.y, b.x - a.x), v2 = Math.atan2(p.y - b.y, p.x - b.x);
      let da = Math.abs(v2 - v1); if (da > Math.PI) da = Math.PI * 2 - da;
      st.current.jitter += da;
    }
    st.current.len += d; pts.push(p);
  }
  function endStroke() {
    if (!st.current) return 0;
    const cur = st.current; st.current = null;
    if (cur.points.length < 3 || cur.len < 55) { toast('这一笔太短，再落一次'); return 0; }
    const start = cur.points[0];
    let best = 0, bestD = Infinity;
    GUIDES.forEach((g, i) => { if (st.strokes.some(s => s.guide === i)) return; const d = dist(start, g.a); if (d < bestD) { bestD = d; best = i; } });
    if (bestD > 150) { toast('从墨稿的一端起笔'); return 0; }
    const g = GUIDES[best];
    let sum = 0; cur.points.forEach(p => { sum += segDist(p, g.a, g.b); });
    const proximity = clamp(1 - (sum / cur.points.length) / 115, 0, 1);
    const coverage = clamp(cur.len / dist(g.a, g.b), 0, 1);
    const smooth = clamp(1 - cur.jitter / 2.2, 0, 1);
    const score = Math.round(proximity * 220 + coverage * 50 + smooth * 30);
    st.strokes.push({ guide: best, points: cur.points.slice(), score });
    st.paintScore += score;
    tone(330 + best * 90, .11, .02);
    if (st.strokes.length === 3) { st.score = st.grindScore + st.paintScore; setTimeout(finishRound, 650); }
    updateUI(); return score;
  }
  function finishRound() {
    if (st.phase === 'result') return;
    if (st.phase === 'paint' && st.current) endStroke();
    if (st.phase !== 'paint') return;
    st.phase = 'result'; st.score = st.grindScore + st.paintScore;
    save.rounds++; save.total += st.score; save.best = Math.max(save.best, st.score);
    INKS.forEach((ink, i) => { if (save.total >= ink.need) save.book[i] = true; });
    persist(); updateBook();
    $('rScore').textContent = st.score;
    $('rInk').textContent = st.grindScore;
    $('rPaint').textContent = st.paintScore;
    $('rBest').textContent = save.best;
    $('rStars').textContent = st.score >= 1750 ? '★★★' : st.score >= 1250 ? '★★☆' : '★☆☆';
    $('resultTitle').textContent = st.score >= 1750 ? '墨分五色' : st.score >= 1250 ? '山色入纸' : '一笔一息';
    setTimeout(() => { if (st.phase === 'result') $('ovResult').style.display = 'flex'; }, 550);
    updateUI();
  }
  function setInk(i) {
    if (i < 0 || i >= INKS.length || !save.book[i]) return false;
    save.ink = i; persist(); st.inkType = i; updateBook(); updateUI();
    toast('已换 · ' + INKS[i].name); return true;
  }
  function resetSave() { save = { best: 0, total: 0, rounds: 0, mute: save.mute, ink: 0, book: INKS.map((_, i) => i === 0) }; persist(); resetState('ready'); }
  function setTotal(n) { save.total = n; INKS.forEach((ink, i) => { if (n >= ink.need) save.book[i] = true; }); persist(); updateBook(); }
  function toggleMute() {
    save.mute = !save.mute; persist();
    $('btnMute').textContent = save.mute ? '×' : '♪';
    $('btnMute').setAttribute('aria-label', save.mute ? '取消静音' : '静音');
    if (window.BGM) BGM.setMuted(save.mute);
  }
  function updateBook() {
    const grid = $('inkGrid'); if (!grid) return;
    grid.innerHTML = '';
    INKS.forEach((ink, i) => {
      const b = document.createElement('button'); b.className = 'ink-card' + (save.book[i] ? '' : ' locked') + (st && st.inkType === i ? ' active' : '');
      b.style.setProperty('--sw', ink.color);
      b.innerHTML = '<span class="swatch"></span><b>' + ink.name + '</b><small>' + (save.book[i] ? ink.note : '累计 ' + ink.need + ' 分解锁') + '</small><span class="lock">' + (save.book[i] ? (st && st.inkType === i ? '用' : '') : '锁') + '</span>';
      b.addEventListener('click', () => setInk(i)); grid.appendChild(b);
    });
  }
  function updateUI() {
    if (!st) return;
    const conc = concentration(), ink = INKS[st.inkType], inIdeal = conc >= C.IDEAL_LO && conc <= C.IDEAL_HI;
    $('inkVal').textContent = Math.round(st.ink);
    $('inkBar').style.width = (st.ink / C.MAX_INK * 100) + '%';
    $('concVal').textContent = conc ? Math.round(conc * 100) + '%' : '—';
    $('concDot').style.left = (conc * 100) + '%';
    $('feelVal').textContent = st.feel ? Math.round(st.feel * 100) : '—';
    $('feelBar').style.width = (st.feel * 100) + '%';
    $('bestVal').textContent = save.best;
    $('roundVal').textContent = save.rounds + 1;
    $('btnWater').disabled = st.phase !== 'grind' || st.waterCd > 0;
    $('btnMain').disabled = st.phase === 'result';
    if (st.phase === 'ready') { $('phaseLabel').textContent = '备砚'; $('hint').textContent = '转动手腕，让墨色活过来'; $('btnMain').textContent = '开始研墨'; }
    if (st.phase === 'grind') { $('phaseLabel').textContent = '研墨'; $('hint').textContent = inIdeal ? '浓淡正好，可以落笔了' : conc < C.IDEAL_LO ? '再研一会儿，墨色尚淡' : '滴一滴水，把墨化开'; $('btnMain').textContent = st.ink >= 12 ? '落笔 · ' + ink.name : '研满一些'; }
    if (st.phase === 'paint') { $('phaseLabel').textContent = '落笔'; $('hint').textContent = '三笔成山，不急着描满'; $('btnMain').textContent = st.strokes.length ? '收笔 · ' + st.strokes.length + '/3' : '沿稿落笔'; }
    if (st.phase === 'result') { $('phaseLabel').textContent = '成砚'; $('hint').textContent = '这一砚，已被你研出来了'; $('btnMain').textContent = '已成'; }
    $('grindPanel').style.display = st.phase === 'grind' ? 'block' : 'none';
    $('paintPanel').style.display = st.phase === 'paint' ? 'flex' : 'none';
    [...document.querySelectorAll('.stroke-dots i')].forEach((e, i) => e.classList.toggle('done', i < st.strokes.length));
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
  function rounded(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
  function paperTexture() {
    ctx.fillStyle = '#eee6d6'; ctx.fillRect(0, 0, C.W, C.H);
    for (let i = 0; i < 950; i++) {
      const x = (i * 83.17) % C.W, y = (i * 137.53) % C.H;
      ctx.fillStyle = i % 3 ? 'rgba(91,76,52,.028)' : 'rgba(255,255,255,.12)'; ctx.fillRect(x, y, 1 + i % 2, 1);
    }
    const g = ctx.createRadialGradient(360, 420, 20, 360, 520, 720); g.addColorStop(0, 'rgba(255,252,241,.42)'); g.addColorStop(1, 'rgba(116,92,57,.07)'); ctx.fillStyle = g; ctx.fillRect(0, 0, C.W, C.H);
  }
  function drawMountainGuide(alpha) {
    ctx.save(); ctx.strokeStyle = 'rgba(72,72,62,' + alpha + ')'; ctx.lineWidth = 2; ctx.setLineDash([5, 10]); ctx.lineCap = 'round';
    GUIDES.forEach(g => { ctx.beginPath(); ctx.moveTo(g.a.x, g.a.y); ctx.lineTo(g.b.x, g.b.y); ctx.stroke(); }); ctx.restore();
  }
  function drawStroke(s) {
    if (s.points.length < 2) return;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const q = st.grindQuality;
    for (let i = 1; i < s.points.length; i++) {
      const p = s.points[i], a = s.points[i - 1];
      ctx.strokeStyle = INKS[st.inkType].color; ctx.globalAlpha = .24 + q * .68;
      ctx.lineWidth = 7 + q * 12 + Math.sin(i * .17) * 2.5;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(p.x, p.y); ctx.stroke();
      if (i % 5 === 0) { ctx.globalAlpha *= .16; ctx.lineWidth += 7; ctx.stroke(); }
    }
    ctx.restore();
  }
  function drawInkstone() {
    ctx.save();
    ctx.fillStyle = 'rgba(46,39,29,.14)'; ctx.beginPath(); ctx.ellipse(C.CX + 9, C.CY + 30, C.RX + 14, C.RY + 18, 0, 0, Math.PI * 2); ctx.fill();
    let g = ctx.createLinearGradient(0, C.CY - C.RY, 0, C.CY + C.RY); g.addColorStop(0, '#55564e'); g.addColorStop(.5, '#292c28'); g.addColorStop(1, '#171b18');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(C.CX, C.CY, C.RX, C.RY, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#74766b'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#111713'; ctx.beginPath(); ctx.ellipse(C.CX, C.CY + 2, C.RX - 25, C.RY - 23, 0, 0, Math.PI * 2); ctx.fill();
    const pool = clamp(st.ink / 58, 0, 1);
    if (pool > .01) {
      const ink = INKS[st.inkType];
      g = ctx.createRadialGradient(C.CX - 25, C.CY - 18, 4, C.CX, C.CY, 190);
      g.addColorStop(0, ink.color); g.addColorStop(.62, ink.color + 'dc'); g.addColorStop(1, ink.color + '55');
      ctx.globalAlpha = .38 + pool * .58; ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(C.CX, C.CY + 4, 45 + pool * 150, 30 + pool * 112, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(236,232,211,.12)'; ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(C.CX, C.CY + 4, 45 + pool * (42 + i * 27), 27 + pool * (31 + i * 20), st.angle * .08 + i * .4, .2, 4.8); ctx.stroke(); }
    }
    ctx.strokeStyle = 'rgba(240,236,218,.18)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(C.CX - 4, C.CY - 4, C.RX - 34, C.RY - 31, 0, 3.5, 5.9); ctx.stroke();
    ctx.restore();
  }
  function drawStick() {
    const a = st.angle, r = C.CONTACT;
    ctx.save(); ctx.translate(C.CX + Math.cos(a) * r, C.CY + Math.sin(a) * r * .76); ctx.rotate(a);
    ctx.fillStyle = 'rgba(0,0,0,.25)'; rounded(-22, 8, 44, 205, 12); ctx.fill();
    const g = ctx.createLinearGradient(-20, 0, 20, 0); g.addColorStop(0, '#171b17'); g.addColorStop(.45, INKS[st.inkType].color); g.addColorStop(1, '#101510');
    ctx.fillStyle = g; rounded(-20, 0, 40, 198, 10); ctx.fill();
    ctx.fillStyle = 'rgba(225,214,178,.55)'; ctx.fillRect(-12, 102, 24, 48);
    ctx.fillStyle = '#3d4036'; ctx.font = '15px serif'; ctx.textAlign = 'center'; ctx.fillText(INKS[st.inkType].name[0], 0, 124); ctx.fillText(INKS[st.inkType].name[1] || '', 0, 142);
    ctx.fillStyle = '#0a0e0a'; rounded(-20, 0, 40, 18, 7); ctx.fill();
    ctx.restore();
  }
  function drawDrops() {
    drops.forEach(d => { ctx.fillStyle = 'rgba(92,117,119,.55)'; ctx.beginPath(); ctx.ellipse(d.x, d.y, 3.5, 7, 0, 0, Math.PI * 2); ctx.fill(); });
  }
  function drawSeal(x, y) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(-.04); ctx.fillStyle = '#b34a38'; rounded(-25, -25, 50, 50, 4); ctx.fill();
    ctx.strokeStyle = '#f1e5d0'; ctx.lineWidth = 2; ctx.strokeRect(-19, -19, 38, 38); ctx.fillStyle = '#f1e5d0'; ctx.font = '25px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('山', 0, 1); ctx.restore();
  }
  function render() {
    paperTexture();
    if (st.phase === 'paint' || st.phase === 'result') {
      drawMountainGuide(.15); st.strokes.forEach(drawStroke); if (st.current) drawStroke({ points: st.current.points });
      drawSeal(566, 700);
      ctx.fillStyle = 'rgba(77,70,57,.5)'; ctx.font = '16px serif'; ctx.textAlign = 'right'; ctx.fillText('研墨 · ' + INKS[st.inkType].name, 650, 755);
    } else {
      drawMountainGuide(.08);
      ctx.fillStyle = 'rgba(62,60,50,.46)'; ctx.font = '18px serif'; ctx.textAlign = 'center'; ctx.fillText('水 · 墨 · 腕', C.CX, 428);
      drawInkstone(); drawStick(); drawDrops();
      particles.forEach(p => { ctx.globalAlpha = clamp(p.life, 0, 1) * .5; ctx.fillStyle = INKS[st.inkType].color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill(); }); ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(72,65,52,.5)'; ctx.font = '15px serif'; ctx.textAlign = 'center'; ctx.fillText('按住砚面，沿内侧缓缓转圈', C.CX, 956);
    }
  }
  function step(dt) {
    if (!st || st.autoFreeze) return;
    st.time += dt; st.waterCd = Math.max(0, st.waterCd - dt);
    if (st.phase === 'grind' && !st.active) st.water = Math.max(0, st.water - dt * .018);
    drops.forEach(d => { d.y += d.vy * dt; d.vy += 260 * dt; });
    drops = drops.filter(d => d.y < C.CY + 20);
    particles.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; });
    particles = particles.filter(p => p.life > 0);
  }
  function frame(t) {
    const dt = Math.min(.04, (t - lastFrame) / 1000 || .016); lastFrame = t;
    step(dt); render(); uiClock += dt; if (uiClock > .1) { updateUI(); uiClock = 0; }
    requestAnimationFrame(frame);
  }

  /* ---------- 输入 ---------- */
  function point(e) { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * C.W / r.width, y: (e.clientY - r.top) * C.H / r.height }; }
  function pointerDown(e) {
    if (st.phase === 'grind') {
      const p = point(e), d = Math.hypot((p.x - C.CX) / 1.1, p.y - C.CY);
      if (d < 70 || d > 315) { toast('从石砚内侧起手'); return; }
      st.active = true; st.lastAngle = Math.atan2((p.y - C.CY) / .76, p.x - C.CX); st.lastT = performance.now(); cv.setPointerCapture(e.pointerId); e.preventDefault();
    } else if (st.phase === 'paint') { beginStroke(point(e)); cv.setPointerCapture(e.pointerId); e.preventDefault(); }
  }
  function pointerMove(e) {
    const p = point(e);
    if (st.phase === 'grind' && st.active) grindMove(Math.atan2((p.y - C.CY) / .76, p.x - C.CX), performance.now());
    else if (st.phase === 'paint' && st.current) moveStroke(p);
    e.preventDefault();
  }
  function pointerUp(e) { if (st.phase === 'grind') st.active = false; else if (st.phase === 'paint') endStroke(); try { cv.releasePointerCapture(e.pointerId); } catch (_) {} }
  cv.addEventListener('pointerdown', pointerDown); cv.addEventListener('pointermove', pointerMove); cv.addEventListener('pointerup', pointerUp); cv.addEventListener('pointercancel', pointerUp);
  $('btnStart').addEventListener('click', startRound);
  $('btnMain').addEventListener('click', () => { if (st.phase === 'ready') startRound(); else if (st.phase === 'grind') finishGrind(); else if (st.phase === 'paint') finishRound(); });
  $('btnWater').addEventListener('click', addWater);
  $('btnMute').addEventListener('click', toggleMute);
  $('btnBook').addEventListener('click', () => { $('ovBook').style.display = 'flex'; });
  $('btnBookBack').addEventListener('click', () => { $('ovBook').style.display = 'none'; });
  $('btnRetry').addEventListener('click', startRound);
  $('btnShare').addEventListener('click', () => { const a = document.createElement('a'); a.download = '研墨-山.png'; a.href = cv.toDataURL('image/png'); a.click(); });
  window.addEventListener('keydown', e => {
    if (e.code === 'Space') { e.preventDefault(); if (st.phase === 'ready') startRound(); else if (st.phase === 'grind') finishGrind(); }
    if (e.code === 'KeyW') addWater();
    if (e.code === 'KeyM') toggleMute();
  });
  window.addEventListener('resize', fit);
  function fit() {
    const sc = Math.min(innerWidth / C.W, innerHeight / C.H);
    document.documentElement.style.setProperty('--sc', sc.toFixed(4));
  }
  function init() {
    fit(); resetState(new URLSearchParams(location.search).has('auto') ? 'grind' : 'ready');
    $('btnMute').textContent = save.mute ? '×' : '♪';
    if (window.BGM) BGM.setMuted(save.mute);
    if (new URLSearchParams(location.search).has('auto')) {
      document.documentElement.classList.add('autoshot'); $('hud').classList.add('on'); $('ovStart').style.display = 'none';
      st.ink = 53; st.water = 32; st.feel = .92; st.angle = -1.05; st.autoFreeze = true; st.grindQuality = .9;
      for (let i = 0; i < 22; i++) particles.push({ x: C.CX - 80 + Math.random() * 160, y: C.CY - 55 + Math.random() * 110, vx: 0, vy: -5, life: .5 + Math.random(), size: 1 + Math.random() * 2 });
      updateUI();
    }
    requestAnimationFrame(frame);
  }
  window.__ink = { st, C, INKS, GUIDES, step, startRound, addWater, finishGrind, finishRound, setInk, resetSave, setTotal,
    beginStroke, moveStroke, endStroke, stats: () => ({ phase: st.phase, ink: st.ink, water: st.water, conc: concentration(), feel: st.feel,
      grindQuality: st.grindQuality, score: st.score, paintScore: st.paintScore, grindScore: st.grindScore, strokes: st.strokes.length, best: save.best, total: save.total }) };
  // 让测试与调用方始终读到当前 state 引用
  Object.defineProperty(window.__ink, 'st', { get: () => st });
  init();
})();
