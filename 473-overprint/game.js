/* 套印 · Overprint — 木版套色拓印工艺模拟器；Canvas 世界 + DOM 界面；无外链资源 */
(function () {
  'use strict';

  /* ============ 常量 ============ */
  const C = Object.freeze({
    W: 720, H: 1160,
    PX: 112, PY: 322, PW: 496, PH: 496,   // 宣纸方形台面
    GRID: 24,                              // 覆盖判定网格
    BRUSH: 0.085,                          // 刷/拓笔半径（归一化）
    DT: 1 / 120
  });

  /* 中国传统色板 */
  const COL = {
    bamboo: '#3f5c3c', leaf: '#6f8f4a', seal: '#b23a2e',
    branch: '#5a4632', petal: '#c8443c', stamen: '#d2a02c',
    lotusLeaf: '#4f7a4a', lotusPetal: '#d3798a', seedpod: '#c6a23c',
    water: '#6d93a6', farMtn: '#84939c', nearMtn: '#3f4a42', sun: '#c4553b',
    peonyA: '#c65b6e', peonyB: '#d98a4b', peonyC: '#8f6a9c', gold: '#b9953e'
  };

  /* 图元构造（归一化坐标 0..1） */
  const CIRC = (x, y, r) => ({ t: 'c', x, y, r });
  const RECT = (x, y, w, h) => ({ t: 'r', x, y, w, h });
  const SEG = (x1, y1, x2, y2, w) => ({ t: 's', x1, y1, x2, y2, w });
  const PET = (x, y, rx, ry, a) => ({ t: 'p', x, y, rx, ry, a });
  const POLY = (pts) => ({ t: 'g', pts });

  function flower(cx, cy, r) {
    const a = [CIRC(cx, cy, r * 0.34)];
    for (let i = 0; i < 5; i++) {
      const ang = i * Math.PI * 2 / 5 - Math.PI / 2;
      a.push(PET(cx + Math.cos(ang) * r * 0.62, cy + Math.sin(ang) * r * 0.62, r * 0.42, r * 0.3, ang));
    }
    return a;
  }
  function sealP(cx, cy, w) {
    return [RECT(cx - w / 2, cy - w / 2, w, w),
      SEG(cx - w * 0.28, cy - w * 0.18, cx + w * 0.28, cy - w * 0.18, w * 0.07),
      SEG(cx - w * 0.28, cy + w * 0.16, cx + w * 0.28, cy + w * 0.16, w * 0.07),
      SEG(cx, cy - w * 0.28, cx, cy + w * 0.28, w * 0.07)];
  }
  function waves() {
    const a = [];
    for (let i = 0; i < 4; i++) a.push(SEG(0.14, 0.72 + i * 0.055, 0.86, 0.71 + i * 0.055, 0.018));
    return a;
  }

  /* ============ 画谱数据 ============ */
  const DESIGNS = [
    { name: '竹', en: 'Bamboo', need: 0, note: '三版 · 青绿', plates: [
      { name: '竿', color: COL.bamboo, note: '竹青', prims: [
        SEG(0.34, 0.10, 0.30, 0.92, 0.042), SEG(0.62, 0.14, 0.67, 0.92, 0.036),
        CIRC(0.327, 0.36, 0.026), CIRC(0.313, 0.63, 0.026), CIRC(0.646, 0.46, 0.023)] },
      { name: '叶', color: COL.leaf, note: '叶绿', prims: [
        PET(0.24, 0.26, 0.12, 0.035, -0.5), PET(0.45, 0.20, 0.13, 0.032, 0.45),
        PET(0.22, 0.52, 0.13, 0.034, 0.4), PET(0.50, 0.48, 0.12, 0.03, -0.5),
        PET(0.76, 0.34, 0.13, 0.034, -0.35), PET(0.78, 0.60, 0.12, 0.03, 0.4)] },
      { name: '印', color: COL.seal, note: '朱砂', prims: sealP(0.80, 0.80, 0.14) }
    ] },
    { name: '梅', en: 'Plum', need: 400, note: '四版 · 朱白', plates: [
      { name: '枝', color: COL.branch, note: '墨褐', prims: [
        SEG(0.16, 0.86, 0.44, 0.24, 0.032), SEG(0.30, 0.56, 0.68, 0.42, 0.026),
        SEG(0.44, 0.24, 0.74, 0.16, 0.022), SEG(0.40, 0.62, 0.58, 0.80, 0.022)] },
      { name: '花', color: COL.petal, note: '胭脂', prims:
        [].concat(flower(0.44, 0.26, 0.13), flower(0.68, 0.43, 0.12),
          flower(0.58, 0.78, 0.11), flower(0.27, 0.55, 0.10)) },
      { name: '蕊', color: COL.stamen, note: '藤黄', prims: [
        CIRC(0.44, 0.26, 0.035), CIRC(0.68, 0.43, 0.032),
        CIRC(0.58, 0.78, 0.03), CIRC(0.27, 0.55, 0.028)] },
      { name: '印', color: COL.seal, note: '朱砂', prims: sealP(0.16, 0.86, 0.13) }
    ] },
    { name: '荷', en: 'Lotus', need: 1000, note: '五版 · 叠色', plates: [
      { name: '叶', color: COL.lotusLeaf, note: '荷叶青', prims: [
        PET(0.36, 0.62, 0.26, 0.19, 0.15), PET(0.64, 0.70, 0.22, 0.16, -0.2)] },
      { name: '花', color: COL.lotusPetal, note: '藕荷', prims:
        [].concat(flower(0.52, 0.40, 0.16), flower(0.34, 0.34, 0.10)) },
      { name: '蓬', color: COL.seedpod, note: '莲黄', prims: [
        CIRC(0.52, 0.42, 0.05), CIRC(0.50, 0.40, 0.012), CIRC(0.55, 0.41, 0.012), CIRC(0.52, 0.45, 0.012)] },
      { name: '水', color: COL.water, note: '水青', prims: waves() },
      { name: '印', color: COL.seal, note: '朱砂', prims: sealP(0.82, 0.84, 0.12) }
    ] },
    { name: '山', en: 'Mountain', need: 1800, note: '五版 · 远近', plates: [
      { name: '远山', color: COL.water, note: '淡青', prims: [
        POLY([[0.06, 0.62], [0.32, 0.28], [0.52, 0.52], [0.70, 0.24], [0.94, 0.60], [0.94, 0.66], [0.06, 0.66]])] },
      { name: '近山', color: '#3f4a42', note: '苍墨', prims: [
        POLY([[0.10, 0.80], [0.40, 0.46], [0.58, 0.68], [0.74, 0.50], [0.92, 0.82]])] },
      { name: '日', color: COL.seal, note: '朱砂', prims: [CIRC(0.72, 0.26, 0.075)] },
      { name: '水', color: '#8fa9b5', note: '波光', prims: waves() },
      { name: '印', color: COL.seal, note: '朱砂', prims: sealP(0.16, 0.82, 0.12) }
    ] },
    { name: '牡丹', en: 'Peony', need: 2800, note: '五版 · 繁华', plates: [
      { name: '叶', color: COL.leaf, note: '叶绿', prims: [
        PET(0.30, 0.68, 0.20, 0.09, 0.5), PET(0.70, 0.66, 0.20, 0.09, -0.5), PET(0.50, 0.80, 0.18, 0.08, 0.05)] },
      { name: '瓣', color: '#cf6b86', note: '牡丹粉', prims:
        [].concat(flower(0.50, 0.42, 0.20), flower(0.36, 0.52, 0.12), flower(0.64, 0.52, 0.12)) },
      { name: '心', color: COL.stamen, note: '藤黄', prims: [
        CIRC(0.50, 0.42, 0.06), CIRC(0.36, 0.52, 0.035), CIRC(0.64, 0.52, 0.035)] },
      { name: '蕾', color: '#b5475f', note: '深绯', prims: [
        PET(0.80, 0.30, 0.09, 0.13, 0.2), PET(0.20, 0.28, 0.08, 0.12, -0.2)] },
      { name: '印', color: COL.seal, note: '朱砂', prims: sealP(0.82, 0.84, 0.12) }
    ] }
  ];

  /* ============ 存档 ============ */
  const SAVE_KEY = 'dg:overprint:v1';
  function loadSave() {
    const base = { best: 0, total: 0, rounds: 0, mute: false, design: 0, book: DESIGNS.map((_, i) => i === 0) };
    try {
      const v = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null') || {};
      return { ...base, ...v, book: DESIGNS.map((_, i) => i === 0 || !!(v.book && v.book[i])) };
    } catch (_) { return base; }
  }
  let save = loadSave();
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (_) {} }

  const $ = id => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const inPaper = (nx, ny) => nx >= 0 && nx <= 1 && ny >= 0 && ny <= 1;

  let st = null, toastTimer = 0, lastFrame = 0, uiClock = 0, audio = null;
  let speckles = [];
  (function seedSpeckles() {
    let s = 12345; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
    for (let i = 0; i < 140; i++) speckles.push({ x: rnd(), y: rnd(), r: 0.4 + rnd() * 1.2, a: 0.03 + rnd() * 0.07 });
  })();

  /* ============ 图元命中 / 绘制 ============ */
  function primHit(pr, nx, ny) {
    switch (pr.t) {
      case 'c': { const dx = nx - pr.x, dy = ny - pr.y; return dx * dx + dy * dy <= pr.r * pr.r; }
      case 'r': return nx >= pr.x && nx <= pr.x + pr.w && ny >= pr.y && ny <= pr.y + pr.h;
      case 's': {
        const dx = pr.x2 - pr.x1, dy = pr.y2 - pr.y1, l2 = dx * dx + dy * dy;
        const t = l2 ? clamp(((nx - pr.x1) * dx + (ny - pr.y1) * dy) / l2, 0, 1) : 0;
        const qx = pr.x1 + t * dx, qy = pr.y1 + t * dy;
        return Math.hypot(nx - qx, ny - qy) <= pr.w / 2;
      }
      case 'p': {
        const dx = nx - pr.x, dy = ny - pr.y, ca = Math.cos(pr.a), sa = Math.sin(pr.a);
        const lx = dx * ca + dy * sa, ly = -dx * sa + dy * ca;
        return (lx * lx) / (pr.rx * pr.rx) + (ly * ly) / (pr.ry * pr.ry) <= 1;
      }
      case 'g': return primHitPoly(pr.pts, nx, ny);
      default: return false;
    }
  }
  function primHitPoly(pts, nx, ny) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
      if (((yi > ny) !== (yj > ny)) && (nx < (xj - xi) * (ny - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }
  function drawPrim(g, pr, color) {
    const R = { x: C.PX, y: C.PY, w: C.PW, h: C.PH };
    const X = u => R.x + u * R.w, Y = v => R.y + v * R.h, S = Math.min(R.w, R.h);
    g.beginPath();
    switch (pr.t) {
      case 'c': g.arc(X(pr.x), Y(pr.y), pr.r * S, 0, Math.PI * 2); break;
      case 'r': g.rect(X(pr.x), Y(pr.y), pr.w * R.w, pr.h * R.h); break;
      case 's': {
        g.lineCap = 'round'; g.lineWidth = pr.w * S;
        g.moveTo(X(pr.x1), Y(pr.y1)); g.lineTo(X(pr.x2), Y(pr.y2)); break;
      }
      case 'p': {
        g.ellipse(X(pr.x), Y(pr.y), pr.rx * R.w, pr.ry * R.h, pr.a, 0, Math.PI * 2); break;
      }
      case 'g': {
        pr.pts.forEach((p, i) => i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])));
        g.closePath(); break;
      }
    }
    g.fillStyle = color; g.fill();
  }
  function drawMotif(g, prims, color, alpha) {
    g.save(); g.globalAlpha = alpha;
    prims.forEach(p => drawPrim(g, p, color));
    g.restore();
  }

  /* ============ 状态 / 机制 ============ */
  function buildMask(plate) {
    const n = C.GRID, mask = new Uint8Array(n * n);
    for (let gy = 0; gy < n; gy++) for (let gx = 0; gx < n; gx++) {
      const nx = (gx + 0.5) / n, ny = (gy + 0.5) / n;
      mask[gy * n + gx] = plate.prims.some(p => primHit(p, nx, ny)) ? 1 : 0;
    }
    return mask;
  }
  function freshPlateState(plate) {
    const n = C.GRID;
    return {
      name: plate.name, color: plate.color, note: plate.note, prims: plate.prims,
      mask: buildMask(plate), inked: new Uint8Array(n * n), rubbed: new Uint8Array(n * n),
      off: { x: 0, y: 0 }, aligned: false, quality: 0
    };
  }
  function resetState(phase) {
    const di = st ? st.di : (save.design || 0);
    st = {
      phase: phase || 'ready', di, pl: 0,
      cur: null, printed: [], scores: [],
      inkVel: 0, rubVel: 0, lastPt: null,
      flash: 0, time: 0, autoFreeze: false, result: null
    };
    updateUI();
  }
  function startRound(di) {
    if (typeof di === 'number' && save.book[di]) save.design = di;
    unlockCheck();
    const d = save.book[save.design] ? save.design : 0;
    save.design = d;
    st = null; resetState('ink');
    st.di = d; st.cur = freshPlateState(DESIGNS[d].plates[0]);
    $('hud').classList.add('on');
    $('ovStart').style.display = 'none'; $('ovResult').style.display = 'none'; $('ovBook').style.display = 'none';
    toast('在木版上拖动刷墨，把刻纹盖满');
    updateUI();
  }
  function unlockCheck() {
    DESIGNS.forEach((_, i) => { if (save.total >= DESIGNS[i].need) save.book[i] = true; });
  }
  function selectDesign(i) {
    if (i < 0 || i >= DESIGNS.length || !save.book[i]) return false;
    save.design = i; persist(); updateBook(); return true;
  }
  function coverage(arr, mask) {
    let tot = 0, got = 0;
    for (let i = 0; i < mask.length; i++) if (mask[i]) { tot++; if (arr[i]) got++; }
    return tot ? got / tot : 0;
  }
  function inkCov() { return st.cur ? coverage(st.cur.inked, st.cur.mask) : 0; }
  function rubCov() { return st.cur ? coverage(st.cur.rubbed, st.cur.mask) : 0; }
  function alignScore() {
    if (!st.cur || !st.cur.aligned) return 0;
    const d = Math.hypot(st.cur.off.x, st.cur.off.y);
    return clamp(1 - d / 0.30, 0, 1);
  }
  function scoreQuality(cov) {
    return clamp(cov / 0.72, 0, 1);   // 刻纹盖满即满分，网格只统计纹内覆墨
  }
  function stamp(arr, nx, ny) {
    const n = C.GRID, r = C.BRUSH;
    const cx = nx * n, cy = ny * n, cr = r * n;
    let x0 = Math.max(0, Math.floor(cx - cr)), x1 = Math.min(n - 1, Math.ceil(cx + cr));
    let y0 = Math.max(0, Math.floor(cy - cr)), y1 = Math.min(n - 1, Math.ceil(cy + cr));
    const mask = st.cur.mask;
    for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) {
      const ddx = (gx + 0.5 - cx), ddy = (gy + 0.5 - cy);
      if (ddx * ddx + ddy * ddy <= cr * cr) {
        const k = gy * n + gx;
        if (mask[k]) arr[k] = 1;
      }
    }
  }
  function brushAt(nx, ny) {
    if (!st || st.autoFreeze) return false;
    if (!inPaper(nx, ny)) return false;
    if (st.phase === 'ink') { stamp(st.cur.inked, nx, ny); return true; }
    if (st.phase === 'rub') { stamp(st.cur.rubbed, nx, ny); return true; }
    return false;
  }
  function moveAlign(dnx, dny) {
    if (!st || st.autoFreeze || st.phase !== 'align') return false;
    if (!Number.isFinite(dnx) || !Number.isFinite(dny)) return false;
    st.cur.off.x = clamp(st.cur.off.x + dnx, -0.35, 0.35);
    st.cur.off.y = clamp(st.cur.off.y + dny, -0.35, 0.35);
    if (Math.abs(dnx) + Math.abs(dny) > 0.003) st.cur.aligned = true;
    return true;
  }
  function setOffset(x, y) {
    if (!st || st.phase !== 'align') return false;
    st.cur.off.x = clamp(x, -0.35, 0.35);
    st.cur.off.y = clamp(y, -0.35, 0.35);
    st.cur.aligned = true; return true;
  }
  function revealPlate() {
    const ic = inkCov(), rc = rubCov(), ac = alignScore();
    const q = scoreQuality(ic) * scoreQuality(rc) * (0.32 + 0.68 * ac);
    st.cur.quality = q;
    const pt = Math.round(q * 100);
    st.scores.push(pt);
    if (q > 0.04) {
      st.printed.push({
        prims: st.cur.prims, color: st.cur.color,
        off: { x: st.cur.off.x, y: st.cur.off.y },
        alpha: clamp(0.30 + 0.62 * q, 0, 0.95)
      });
    }
    tone(520 + st.scores.length * 40, 0.10, 0.03);
    st.flash = 0.7;
    st.pl++;
    if (st.pl >= DESIGNS[st.di].plates.length) finishDesign();
    else { st.cur = freshPlateState(DESIGNS[st.di].plates[st.pl]); st.phase = 'ink'; toast('换第 ' + (st.pl + 1) + ' 版，继续刷墨'); }
    updateUI();
    return pt;
  }
  function advance() {
    if (!st || st.autoFreeze) return false;
    if (st.phase === 'ink') {
      if (inkCov() < 0.30) { toast('墨还没刷匀，多刷几下'); return false; }
      st.phase = 'align'; toast('拖动木版，让两个十字套准'); tone(380, 0.07, 0.02);
    } else if (st.phase === 'align') {
      st.phase = 'rub'; toast('覆上纸，用马连来回拓印');
    } else if (st.phase === 'rub') {
      if (rubCov() < 0.30) { toast('还没拓匀，纸背再走几遍'); return false; }
      revealPlate();
    } else return false;
    updateUI(); return true;
  }
  function redoPlate() {
    if (!st || st.autoFreeze || st.phase === 'result') return false;
    st.cur = freshPlateState(DESIGNS[st.di].plates[st.pl]);
    st.phase = 'ink'; toast('这一版重来，墨已刮净'); updateUI(); return true;
  }
  function finishDesign() {
    const n = st.scores.length || 1;
    const avg = st.scores.reduce((a, b) => a + b, 0) / n;      // 0..100
    const total = Math.round(avg * (DESIGNS[st.di].plates.length / 3)); // 换算成百分制上下
    st.result = { score: total, avg: Math.round(avg),
      ink: Math.round(avg), align: 0, rub: 0 };
    // 分项均值
    const qs = st.printed.slice(), scores = st.scores;
    st.result.score = Math.round(avg);
    st.result.best = save.best;
    save.total += total; save.rounds++;
    if (total > save.best) save.best = total;
    const before = save.book.slice(); unlockCheck();
    const newly = DESIGNS.findIndex((_, i) => !before[i] && save.book[i]);
    st.result.newDesign = newly;
    persist();
    st.phase = 'result';
    fillResult();
    $('ovResult').style.display = 'flex';
  }
  function fillResult() {
    const r = st.result;
    $('resultTitle').textContent = DESIGNS[st.di].name + '影初成';
    $('rScore').textContent = r.score;
    $('rInk').textContent = r.ink; $('rAlign').textContent = r.align; $('rRub').textContent = r.rub;
    $('rStars').textContent = '★'.repeat(r.score >= 85 ? 3 : r.score >= 60 ? 2 : r.score >= 30 ? 1 : 0) +
      '☆'.repeat(3 - (r.score >= 85 ? 3 : r.score >= 60 ? 2 : r.score >= 30 ? 1 : 0));
  }

  /* ============ 音效 ============ */
  function tone(freq, dur, vol) {
    try {
      if (!navigator.userActivation || !navigator.userActivation.hasBeenActive) return;
      if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = 'sine'; o.frequency.value = freq; g.gain.value = vol;
      o.connect(g); g.connect(audio.destination); o.start();
      g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
      o.stop(audio.currentTime + dur);
    } catch (_) {}
  }

  /* ============ UI ============ */
  function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); toastTimer = 1.8; }
  function toggleMute() {
    save.mute = !save.mute; persist();
    $('btnMute').textContent = save.mute ? '✕' : '♪';
    $('btnMute').setAttribute('aria-label', save.mute ? '取消静音' : '静音');
    if (window.BGM) BGM.setMuted(save.mute);
  }
  function updateBook() {
    const grid = $('designGrid'); if (!grid) return;
    grid.innerHTML = '';
    DESIGNS.forEach((d, i) => {
      const ok = save.book[i], card = document.createElement('div');
      card.className = 'design-card' + (ok ? '' : ' locked');
      const dots = d.plates.map(p => '<i style="background:' + p.color + '"></i>').join('');
      card.innerHTML = '<div class="ttl">' + d.name + '</div><div class="sub">' + d.note + '</div>' +
        '<div class="dots">' + dots + '</div><div class="mk">' + (ok ? (save.design === i ? '当前' : '已解') : (d.need + '分')) + '</div>';
      if (ok) card.addEventListener('click', () => { selectDesign(i); startRound(i); });
      grid.appendChild(card);
    });
  }
  function updateUI() {
    if (!st) return;
    const d = DESIGNS[st.di], plate = st.cur;
    $('designName').textContent = d.name;
    $('plateStep').textContent = '第 ' + (st.pl + 1) + ' / ' + d.plates.length + ' 版';
    $('designStep').textContent = '第 ' + (st.di + 1) + ' 幅';
    if (plate) {
      $('plateSwatch').style.background = plate.color;
      $('plateName').textContent = plate.name; $('plateNote').textContent = plate.note;
    }
    const ic = inkCov(), ac = st.phase === 'align' || st.phase === 'rub' || st.phase === 'result' ? alignScore() : 0, rc = rubCov();
    $('inkBar').style.width = Math.round(ic * 100) + '%'; $('inkVal').textContent = Math.round(ic * 100) + '%';
    $('alignBar').style.width = Math.round(ac * 100) + '%'; $('alignVal').textContent = st.cur && st.cur.aligned ? Math.round(ac * 100) + '%' : '—';
    $('rubBar').style.width = Math.round(rc * 100) + '%'; $('rubVal').textContent = Math.round(rc * 100) + '%';
    document.querySelectorAll('.meter')[0].classList.toggle('hot', st.phase === 'ink');
    document.querySelectorAll('.meter')[1].classList.toggle('hot', st.phase === 'align');
    document.querySelectorAll('.meter')[2].classList.toggle('hot', st.phase === 'rub');
    const labels = { ink: '覆纸 · 对位', align: '落刷 · 拓印', rub: '揭纸 · 成色', result: '再印一幅' };
    $('btnMain').textContent = labels[st.phase] || '刷墨';
    $('btnMain').disabled = st.phase === 'result' && !save.book.some(Boolean);
    $('btnRedo').disabled = !plate || st.phase === 'result';
    $('phaseLabel').textContent = { ink: '刷墨', align: '对位', rub: '拓印', result: '已成' }[st.phase] || '备版';
    $('hint').textContent = { ink: '拖动刷子把刻纹盖满墨', align: '拖动木版让两个十字套准', rub: '覆纸后来回拓，墨才会转印' }[st.phase] || '一幅画，几块版，层层套印';
    $('bestVal').textContent = save.best; $('totalVal').textContent = save.total;
    if (!save.mute) { $('btnMute').textContent = '♪'; }
  }

  /* ============ 渲染 ============ */
  function paperBase() {
    const g = ctx;
    g.fillStyle = '#201d17'; g.fillRect(0, 0, C.W, C.H);
    const gr = g.createLinearGradient(0, C.PY, 0, C.PY + C.PH);
    gr.addColorStop(0, '#f3ebd8'); gr.addColorStop(0.5, '#ece2ca'); gr.addColorStop(1, '#e5d9bd');
    g.fillStyle = gr; g.fillRect(C.PX, C.PY, C.PW, C.PH);
    speckles.forEach(s => { g.globalAlpha = s.a; g.fillStyle = '#6a5c42';
      g.beginPath(); g.arc(C.PX + s.x * C.PW, C.PY + s.y * C.PH, s.r, 0, Math.PI * 2); g.fill(); });
    g.globalAlpha = 1;
    g.strokeStyle = 'rgba(90,72,44,.35)'; g.lineWidth = 2;
    g.strokeRect(C.PX, C.PY, C.PW, C.PH);
  }
  function cellFill(arr, color, alpha) {
    const g = ctx, n = C.GRID, cw = C.PW / n, ch = C.PH / n;
    g.save(); g.globalAlpha = alpha; g.globalCompositeOperation = 'multiply';
    g.fillStyle = color;
    for (let i = 0; i < arr.length; i++) if (arr[i]) {
      const gx = i % n, gy = (i / n) | 0;
      g.fillRect(C.PX + gx * cw - 0.5, C.PY + gy * ch - 0.5, cw + 1, ch + 1);
    }
    g.restore();
  }
  function printCross(x, y, color) {
    const g = ctx, X = C.PX + x * C.PW, Y = C.PY + y * C.PH;
    g.save(); g.strokeStyle = color; g.lineWidth = 2; g.globalAlpha = 0.9;
    g.beginPath(); g.arc(X, Y, 18, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(X - 28, Y); g.lineTo(X + 28, Y); g.moveTo(X, Y - 28); g.lineTo(X, Y + 28); g.stroke();
    g.restore();
  }
  function cursorRing(p, color) {
    if (!p) return;
    const g = ctx, X = C.PX + p.x * C.PW, Y = C.PY + p.y * C.PH, r = C.BRUSH * Math.min(C.PW, C.PH);
    g.save(); g.strokeStyle = color; g.lineWidth = 2; g.globalAlpha = 0.85;
    g.beginPath(); g.arc(X, Y, r, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(X - 5, Y); g.lineTo(X + 5, Y); g.moveTo(X, Y - 5); g.lineTo(X, Y + 5); g.stroke(); g.restore();
  }
  function render() {
    paperBase();
    // 已印版：multiply 叠色
    st.printed.forEach(p => {
      ctx.save(); ctx.globalCompositeOperation = 'multiply';
      ctx.translate(p.off.x * C.PW, p.off.y * C.PH);
      drawMotif(ctx, p.prims, p.color, p.alpha);
      ctx.restore();
    });
    const pl = st.cur;
    if (pl && st.phase === 'ink') {
      // 木版底 + 刻纹暗影
      ctx.save(); ctx.globalAlpha = 0.10; ctx.fillStyle = '#5a4526';
      ctx.fillRect(C.PX, C.PY, C.PW, C.PH); ctx.restore();
      drawMotif(ctx, pl.prims, '#7a6a4e', 0.35);
      cellFill(pl.inked, pl.color, 0.9);
      cursorRing(st.lastPt, '#8a6a3a');
    } else if (pl && st.phase === 'align') {
      printCross(0.5, 0.5, '#2b7a72');                       // 纸上套准十字（目标）
      ctx.save(); ctx.translate(pl.off.x * C.PW, pl.off.y * C.PH);
      drawMotif(ctx, pl.prims, pl.color, 0.45);
      printCross(-pl.off.x + 0.5, -pl.off.y + 0.5, '#b23a2e'); // 版上十字（随拖动）
      ctx.restore();
      ctx.fillStyle = 'rgba(43,40,34,.55)'; ctx.font = '17px serif'; ctx.textAlign = 'center';
      ctx.fillText('把红十字拖到青十字上', C.PX + C.PW / 2, C.PY - 22);
    } else if (pl && st.phase === 'rub') {
      drawMotif(ctx, pl.prims, pl.color, 0.13);
      const both = new Uint8Array(pl.inked.length);
      for (let i = 0; i < both.length; i++) both[i] = pl.inked[i] && pl.rubbed[i] ? 1 : 0;
      cellFill(both, pl.color, 0.9);
      cursorRing(st.lastPt, '#4a4236');
    } else if (st.phase === 'result') {
      ctx.fillStyle = 'rgba(43,40,34,.45)'; ctx.font = '17px serif'; ctx.textAlign = 'center';
      ctx.fillText('套印完成 · 得分 ' + (st.result ? st.result.score : 0), C.PX + C.PW / 2, C.PY + C.PH + 30);
    }
    if (st.flash > 0) {
      const t = clamp(st.flash / 0.7, 0, 1);
      ctx.save(); ctx.globalAlpha = t * 0.9;
      ctx.fillStyle = '#f3ebd8';
      ctx.beginPath();
      ctx.moveTo(C.PX, C.PY);
      ctx.lineTo(C.PX + C.PW, C.PY);
      ctx.lineTo(C.PX + C.PW, C.PY + C.PH * (1 - t));
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
  function step(dt) {
    if (!st || st.autoFreeze) return;
    st.time += dt;
    if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) $('toast').classList.remove('on'); }
    if (st.flash > 0) st.flash = Math.max(0, st.flash - dt);
    uiClock += dt;
    if (uiClock > 0.12) { uiClock = 0; if (st.phase !== 'result') updateUI(); }
  }
  function fit() {
    const sc = Math.min(window.innerWidth / 720, window.innerHeight / 1160, 1);
    document.documentElement.style.setProperty('--sc', Math.max(0.4, sc));
  }

  /* ============ 输入 ============ */
  function toNorm(e) {
    const r = cv.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width * C.W, py = (e.clientY - r.top) / r.height * C.H;
    return { x: (px - C.PX) / C.PW, y: (py - C.PY) / C.PH, px, py };
  }
  function pointerDown(e) {
    if (!st || st.autoFreeze || st.phase === 'result') return;
    try { cv.setPointerCapture && cv.setPointerCapture(e.pointerId); } catch (_) {}
    const p = toNorm(e);
    if (st.phase === 'ink' || st.phase === 'rub') {
      st.lastPt = { x: p.x, y: p.y }; brushAt(p.x, p.y);
    } else if (st.phase === 'align') {
      st.lastPt = { x: p.x, y: p.y };
    }
  }
  function pointerMove(e) {
    if (!st || st.autoFreeze || e.buttons === 0) return;
    const p = toNorm(e);
    if (st.phase === 'ink' || st.phase === 'rub') {
      const last = st.lastPt || { x: p.x, y: p.y };
      const d = Math.hypot(p.x - last.x, p.y - last.y);
      let x = last.x, y = last.y;
      const steps = Math.max(1, Math.ceil(d / (C.BRUSH * 0.5)));
      for (let i = 1; i <= steps; i++) {
        const qx = last.x + (p.x - last.x) * i / steps, qy = last.y + (p.y - last.y) * i / steps;
        brushAt(qx, qy);
      }
      st.lastPt = { x: p.x, y: p.y };
    } else if (st.phase === 'align') {
      const last = st.lastPt || { x: p.x, y: p.y };
      moveAlign(p.x - last.x, p.y - last.y);
      st.lastPt = { x: p.x, y: p.y };
    }
  }
  function pointerUp() { st && (st.lastPt = null); }

  /* ============ auto 截图模式 ============ */
  function setupAuto() {
    document.documentElement.classList.add('autoshot');
    $('hud').classList.add('on');
    $('ovStart').style.display = 'none'; $('ovResult').style.display = 'none'; $('ovBook').style.display = 'none';
    st = null; resetState('result');
    st.di = 2; // 荷 · 五版叠色，画面饱满
    const d = DESIGNS[st.di];
    st.printed = d.plates.map(p => ({ prims: p.prims, color: p.color, off: { x: 0, y: 0 }, alpha: 0.82 }));
    st.scores = d.plates.map(() => 88);
    st.result = { score: 88, avg: 88, ink: 88, align: 88, rub: 88 };
    st.autoFreeze = true;
    updateUI();
  }

  /* ============ 启动 ============ */
  function init() {
    fit();
    $('btnMute').textContent = save.mute ? '✕' : '♪';
    if (window.BGM) BGM.setMuted(save.mute);
    updateBook();
    cv.addEventListener('pointerdown', pointerDown);
    cv.addEventListener('pointermove', pointerMove);
    cv.addEventListener('pointerup', pointerUp);
    cv.addEventListener('pointercancel', pointerUp);
    $('btnStart').addEventListener('click', () => startRound());
    $('btnMain').addEventListener('click', () => { if (st.phase === 'result') startRound(); else advance(); });
    $('btnRedo').addEventListener('click', redoPlate);
    $('btnMute').addEventListener('click', toggleMute);
    $('btnBook').addEventListener('click', () => { unlockCheck(); updateBook(); $('ovBook').style.display = 'flex'; });
    $('btnBookBack').addEventListener('click', () => { $('ovBook').style.display = 'none'; });
    $('btnNext').addEventListener('click', () => startRound());
    $('btnShare').addEventListener('click', () => {
      const a = document.createElement('a'); a.download = '套印-' + DESIGNS[st.di].name + '.png';
      a.href = cv.toDataURL('image/png'); a.click();
    });
    window.addEventListener('keydown', e => {
      if (e.code === 'Space') { e.preventDefault(); if (st.phase === 'result') startRound(); else advance(); }
    });
    window.addEventListener('resize', fit);
    if (new URLSearchParams(location.search).has('auto')) setupAuto();
    else resetState('ready');
    requestAnimationFrame(frame);
  }
  let rafLast = 0;
  function frame(t) {
    const dt = Math.min(0.05, (t - rafLast) / 1000 || 0); rafLast = t;
    step(dt); render();
    requestAnimationFrame(frame);
  }

  /* ============ 测试钩子 ============ */
  window.__print = {
    st: null, C, DESIGNS, COL,
    step, startRound, selectDesign, brushAt, moveAlign, setOffset,
    advance, redoPlate, inkCov, rubCov, alignScore, unlockCheck,
    resetSave: () => { save = { best: 0, total: 0, rounds: 0, mute: save.mute, design: 0, book: DESIGNS.map((_, i) => i === 0) }; persist(); resetState('ready'); },
    setTotal: v => { save.total = v; unlockCheck(); persist(); return save.total; },
    stats: () => ({ phase: st.phase, di: st.di, pl: st.pl, ink: inkCov(), rub: rubCov(),
      align: alignScore(), scores: st.scores.slice(), printed: st.printed.length,
      score: st.result ? st.result.score : 0, best: save.best, total: save.total,
      autoFreeze: st.autoFreeze, aligned: st.cur ? st.cur.aligned : false })
  };
  Object.defineProperty(window.__print, 'st', { get: () => st });
  init();
})();
