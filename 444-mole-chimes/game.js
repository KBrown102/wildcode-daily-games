/* 444《星鼠夜琴 · Mole Chimes》
   打地鼠 × 五声音阶：夜田九洞冒星鼠，敲中即弹宫商角徵羽。
   核心循环：陪练（难度随命中率自适应）+ 充电宝（月光槽 → 星落全场收割）。
   机制元：生成 → 移除 → 标量调整（连击倍率）→ 随机选择（鼠种）→ 揭示（图鉴）。
   视觉：极简留白夜田 · 单色冷蓝 + 唯一暖点（暖橙星鼠）。 */
(function () {
  "use strict";

  /* =================== 工具 =================== */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function mulberry(seed) {
    var t = seed >>> 0;
    return function () {
      t += 0x6D2B79F5;
      var r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }
  var AUTO = (typeof location !== "undefined" && /[?&]auto=1/.test(location.search || ""));

  /* =================== 配置 =================== */
  var CFG = {
    DUR: 90,                       // 一夜秒数
    FREQ: [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99],
    NOTE: ["宫", "商", "角", "徵", "羽", "宫'", "商'", "角'", "徵'"],
    RISE: 0.14, SINK: 0.22, HITFX: 0.30,
    UP0: 1.30, UP1: 0.60,          // 冒头时长 起点→终点（随夜深缩短）
    SPAWN0: 1.05, SPAWN1: 0.58,
    SPEED_LO: 0.80, SPEED_HI: 1.25,// 陪练自适应区间（×冒头/间隔）
    PERF_A: 0.82,
    P_GOLD: 0.09, P_SPIKY: 0.15,
    GOLD_AFTER: 8, SPIKY_AFTER: 5,
    V_NORMAL: 10, V_GOLD: 40,
    MULT_STEP: 0.08, MULT_CAP: 15, // mult = 1 + 0.08×min(combo,15) → ×2.2
    MOON_HIT: 7, MOON_GOLD: 18, MOON_SPIKY: 10, MOON_MAX: 100,
    SPIKY_PEN: 15,
    MAX_UP: 4,                     // 同屏上限
    P2_0: 0.04, P2_1: 0.22,        // 双冒概率 随夜深
    STAR: [1000, 1900, 2700]       // 三星线（好手机器人均值 ~3400 × 0.80；新手 ~1200 可过一星）
  };

  var SPECIES = [
    { id: "star", name: "星鼠", note: "夜田主角 · 敲中弹一音，越连越亮" },
    { id: "gold", name: "金鼠", note: "满月前后才来的稀客 · 值 40 分，喂月光" },
    { id: "spiky", name: "刺球鼠", note: "带刺的空心邻居 · 别敲，它自己会走" }
  ];

  /* =================== 状态 =================== */
  var cv = null, g = null;
  var W = 390, H = 780, dpr = 1;
  var bgCv = null;
  var st = null;
  var frameErrors = [];
  var rng = mulberry(20261127);
  var rand = function () { return rng(); };
  var LO = { sealed: false };

  function newState(seed) {
    return {
      mode: "idle",               // idle | run | end
      t: 0, left: CFG.DUR,
      score: 0, combo: 0, bestCombo: 0, hits: 0, escapes: 0, spikyHits: 0,
      moon: 0, falls: 0, fallT: 0,
      moles: [], fx: [], floats: [],
      spawnCd: 0.8, perf: 0.55, speedMul: 1,
      shake: 0, toastT: 0,
      dex: { star: false, gold: false, spiky: false },
      uid: 1, seed: seed || 0, frame: 0
    };
  }
  st = newState(1);

  /* 九个洞：3×3，归一化坐标（全部落在田里，行距 > 鼠高） */
  var HOLES = [
    [0.22, 0.62], [0.50, 0.605], [0.78, 0.62],
    [0.20, 0.75], [0.50, 0.735], [0.80, 0.75],
    [0.22, 0.875], [0.50, 0.862], [0.78, 0.875]
  ];

  /* =================== 布局与烘焙 =================== */
  function px(nx) { return nx * W; }
  function py(ny) { return ny * H; }

  function layout() {
    var vw = Math.max(280, window.innerWidth || 390);
    var vh = Math.max(360, window.innerHeight || 780);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = vw; H = vh;
    cv.width = Math.round(vw * dpr);
    cv.height = Math.round(vh * dpr);
    cv.style.width = vw + "px";
    cv.style.height = vh + "px";
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    bake();
    var prRaw = clamp(Math.min(W, H) * 0.105, 30, 62);   // 洞半径
    var rowGap = (HOLES[3][1] - HOLES[0][1]) * H;        // 行距（px）
    LO.pr = Math.min(prRaw, rowGap / 1.9);               // 鼠高不超过行距一半多
    LO.moleH = LO.pr;
    LO.sealed = true;
  }

  function bake() {
    // 夜田底图一次烘焙：天空渐变 + 星 + 月 + 山影 + 草地 + 田垄
    bgCv = document.createElement("canvas");
    bgCv.width = Math.round(W); bgCv.height = Math.round(H);
    var s = bgCv.getContext("2d");
    if (!s) return;
    var sky = s.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#0c1425");
    sky.addColorStop(0.45, "#14203a");
    sky.addColorStop(1, "#1c2b47");
    s.fillStyle = sky;
    s.fillRect(0, 0, W, H);

    // 静态星
    var rg = mulberry(909);
    for (var i = 0; i < 90; i++) {
      var sx = rg() * W, sy = rg() * H * 0.52, r = 0.6 + rg() * 1.4;
      s.globalAlpha = 0.25 + rg() * 0.6;
      s.fillStyle = "#cfd8ee";
      s.beginPath(); s.arc(sx, sy, r, 0, Math.PI * 2); s.fill();
    }
    s.globalAlpha = 1;

    // 月（右上弦月 + 柔光）——先画月盘再用 destination-out 挖出真弦月
    var mx = W * 0.80, my = H * 0.13, mr = Math.min(W, H) * 0.062;
    s.fillStyle = "#f2e6c4";
    s.beginPath(); s.arc(mx, my, mr, 0, Math.PI * 2); s.fill();
    // 减圆直接取该高度的天空色（星星画在月之前，挖掉即净）
    s.fillStyle = "#0e182b";
    s.beginPath(); s.arc(mx - mr * 0.46, my - mr * 0.20, mr * 0.94, 0, Math.PI * 2); s.fill();
    var glow = s.createRadialGradient(mx, my, mr * 0.3, mx, my, mr * 3.1);
    glow.addColorStop(0, "rgba(242,230,196,0.18)");
    glow.addColorStop(1, "rgba(242,230,196,0)");
    s.fillStyle = glow;
    s.beginPath(); s.arc(mx, my, mr * 3.1, 0, Math.PI * 2); s.fill();

    // 远山两叠
    s.fillStyle = "#111c33";
    s.beginPath();
    s.moveTo(0, H * 0.44);
    s.quadraticCurveTo(W * 0.22, H * 0.36, W * 0.46, H * 0.435);
    s.quadraticCurveTo(W * 0.72, H * 0.50, W, H * 0.415);
    s.lineTo(W, H * 0.55); s.lineTo(0, H * 0.55); s.closePath(); s.fill();
    s.fillStyle = "#0e1730";
    s.beginPath();
    s.moveTo(0, H * 0.495);
    s.quadraticCurveTo(W * 0.30, H * 0.44, W * 0.58, H * 0.505);
    s.quadraticCurveTo(W * 0.80, H * 0.55, W, H * 0.48);
    s.lineTo(W, H * 0.585); s.lineTo(0, H * 0.585); s.closePath(); s.fill();

    // 田（下半）
    var fld = s.createLinearGradient(0, H * 0.55, 0, H);
    fld.addColorStop(0, "#1e2d4a");
    fld.addColorStop(1, "#17233c");
    s.fillStyle = fld;
    s.fillRect(0, H * 0.55, W, H * 0.45);

    // 草叶剪影
    var rg2 = mulberry(311);
    s.strokeStyle = "rgba(120,145,190,0.20)";
    s.lineWidth = 1.1;
    for (var k = 0; k < 130; k++) {
      var gx = rg2() * W, gy = H * 0.565 + rg2() * H * 0.42, gl = 4 + rg2() * 11;
      var bend = (rg2() - 0.5) * 7;
      s.beginPath();
      s.moveTo(gx, gy);
      s.quadraticCurveTo(gx + bend * 0.4, gy - gl * 0.6, gx + bend, gy - gl);
      s.stroke();
    }

    // 田垄（每列洞脚下一条淡光埂）
    s.strokeStyle = "rgba(160,180,220,0.10)";
    s.lineWidth = 2;
    for (var row = 0; row < 3; row++) {
      var yy = py(HOLES[row * 3 + 1][1]) + LO.pr * 0.9;
      s.beginPath();
      s.moveTo(W * 0.06, yy + 14);
      s.quadraticCurveTo(W * 0.5, yy - 8, W * 0.94, yy + 14);
      s.stroke();
    }

    // 暗角
    var vg = s.createRadialGradient(W / 2, H * 0.46, Math.min(W, H) * 0.42, W / 2, H * 0.5, Math.max(W, H) * 0.78);
    vg.addColorStop(0, "rgba(6,10,22,0)");
    vg.addColorStop(1, "rgba(6,10,22,0.42)");
    s.fillStyle = vg;
    s.fillRect(0, 0, W, H);
  }

  /* =================== 音频 =================== */
  var AC = null;
  function ac() {
    if (AC) return AC;
    try {
      var C = window.AudioContext || window.webkitAudioContext;
      if (C) AC = new C();
    } catch (e) { AC = null; }
    return AC;
  }
  function pluck(i, gain) {
    var a = ac(); if (!a) return;
    try {
      var f = CFG.FREQ[clamp(i, 0, 8)];
      var t0 = a.currentTime;
      var o = a.createOscillator(), gn = a.createGain();
      o.type = "triangle"; o.frequency.value = f;
      gn.gain.setValueAtTime(0.0001, t0);
      gn.gain.exponentialRampToValueAtTime(gain || 0.22, t0 + 0.012);
      gn.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.55);
      o.connect(gn); gn.connect(a.destination);
      o.start(t0); o.stop(t0 + 0.6);
      var o2 = a.createOscillator(), g2 = a.createGain();
      o2.type = "sine"; o2.frequency.value = f * 2;
      g2.gain.setValueAtTime(0.0001, t0);
      g2.gain.exponentialRampToValueAtTime((gain || 0.22) * 0.3, t0 + 0.010);
      g2.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.3);
      o2.connect(g2); g2.connect(a.destination);
      o2.start(t0); o2.stop(t0 + 0.35);
    } catch (e) { /* 静默 */ }
  }
  function thud() {
    var a = ac(); if (!a) return;
    try {
      var t0 = a.currentTime;
      var o = a.createOscillator(), gn = a.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(120, t0);
      o.frequency.exponentialRampToValueAtTime(52, t0 + 0.18);
      gn.gain.setValueAtTime(0.22, t0);
      gn.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
      o.connect(gn); gn.connect(a.destination);
      o.start(t0); o.stop(t0 + 0.25);
    } catch (e) { /* 静默 */ }
  }
  function pop() {
    var a = ac(); if (!a) return;
    try {
      var t0 = a.currentTime;
      var o = a.createOscillator(), gn = a.createGain();
      o.type = "sine"; o.frequency.setValueAtTime(330, t0);
      o.frequency.exponentialRampToValueAtTime(190, t0 + 0.09);
      gn.gain.setValueAtTime(0.06, t0);
      gn.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.1);
      o.connect(gn); gn.connect(a.destination);
      o.start(t0); o.stop(t0 + 0.12);
    } catch (e) { /* 静默 */ }
  }
  function fallArp() {
    for (var i = 0; i < 5; i++) {
      (function (k) {
        setTimeout(function () { pluck(k * 2, 0.16); }, k * 55);
      })(i);
    }
  }

  /* =================== 生成 =================== */
  function freeHole() {
    var used = {};
    for (var i = 0; i < st.moles.length; i++) {
      var m = st.moles[i];
      if (m && m.state !== "gone" && m.state !== "hit") used[m.hole] = 1;
    }
    var free = [];
    for (var h = 0; h < 9; h++) if (!used[h]) free.push(h);
    if (!free.length) return -1;
    return free[Math.floor(rand() * free.length) % free.length];
  }
  function hasSpiky() {
    for (var i = 0; i < st.moles.length; i++) {
      var m = st.moles[i];
      if (m && m.kind === "spiky" && m.state !== "gone" && m.state !== "hit") return true;
    }
    return false;
  }
  function pickKind() {
    var r = rand();
    if (st.t > CFG.GOLD_AFTER && r < CFG.P_GOLD) return "gold";
    if (st.t > CFG.SPIKY_AFTER && r < CFG.P_GOLD + CFG.P_SPIKY && !hasSpiky()) return "spiky";
    return "star";
  }
  function spawn(kind, holeIdx, stayOv) {
    if (st.mode !== "run") return null;
    var up = 0;
    for (var i = 0; i < st.moles.length; i++) {
      var m = st.moles[i];
      if (m && m.state !== "gone" && m.state !== "hit") up++;
    }
    if (up >= CFG.MAX_UP) return null;
    var hole = (typeof holeIdx === "number") ? holeIdx : freeHole();
    if (hole < 0) return null;
    if (kind === "spiky" && hasSpiky()) kind = "star";
    var prog = clamp(st.t / CFG.DUR, 0, 1);
    var stay = stayOv || lerp(CFG.UP0, CFG.UP1, prog) * st.speedMul;
    if (kind === "gold") stay *= 0.72;
    if (kind === "spiky") stay *= 1.25;
    var mole = {
      id: st.uid++, hole: hole, kind: kind || "star",
      x: HOLES[hole][0], y: HOLES[hole][1],
      rise: 0, stay: stay, state: "rise", stT: 0, hit: false
    };
    st.moles.push(mole);
    // 出土尘
    for (var k = 0; k < 4; k++) {
      st.fx.push({ x: mole.x + (rand() - 0.5) * 0.05, y: mole.y + (rand() - 0.5) * 0.018,
        vx: (rand() - 0.5) * 0.10, vy: -0.05 - rand() * 0.08, life: 0.5, t: 0, c: "#8fa3cc", r: 2 + rand() * 2 });
    }
    return mole;
  }

  /* =================== 计分与敲击 =================== */
  function multOf(combo) { return 1 + CFG.MULT_STEP * Math.min(combo, CFG.MULT_CAP); }

  function perfUpdate(outcome) {   // outcome: 1 命中 / 0 逃脱（只对星鼠·金鼠）
    st.perf = st.perf * CFG.PERF_A + outcome * (1 - CFG.PERF_A);
    st.perf = clamp(st.perf, 0, 1);
    st.speedMul = CFG.SPEED_HI - (CFG.SPEED_HI - CFG.SPEED_LO) * st.perf;
  }

  function collectGood(m, viaFall) {
    st.combo++;
    if (st.combo > st.bestCombo) st.bestCombo = st.combo;
    var mult = multOf(st.combo);
    var v = Math.round((m.kind === "gold" ? CFG.V_GOLD : CFG.V_NORMAL) * mult);
    st.score += v;
    st.hits++;
    if (!viaFall) st.moon = clamp(st.moon + (m.kind === "gold" ? CFG.MOON_GOLD : CFG.MOON_HIT), 0, CFG.MOON_MAX);
    st.dex[m.kind] = true;
    perfUpdate(1);
    // 星光粒子
    var warm = m.kind === "gold" ? "#f5c257" : "#e8944a";
    for (var k = 0; k < (m.kind === "gold" ? 14 : 8); k++) {
      var a = rand() * Math.PI * 2, sp = 0.10 + rand() * 0.22;
      st.fx.push({ x: m.x, y: m.y - 0.03, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.10,
        life: 0.5 + rand() * 0.3, t: 0, c: warm, r: 1.6 + rand() * 2.4, star: rand() < 0.5 });
    }
    st.floats.push({ x: m.x, y: m.y - 0.075, txt: "+" + v, sub: "×" + mult.toFixed(1) + " " + CFG.NOTE[m.hole],
      t: 0, life: 0.9, warm: m.kind === "gold" });
    if (m.kind === "gold") st.floats.push({ x: m.x, y: m.y - 0.13, txt: "金鼠！", sub: "", t: 0, life: 0.9, warm: true });
    m.state = "hit"; m.stT = 0; m.hit = true;
  }

  function whackSpiky(m) {
    st.combo = 0;
    st.score = Math.max(0, st.score - CFG.SPIKY_PEN);
    st.moon = clamp(st.moon - CFG.MOON_SPIKY, 0, CFG.MOON_MAX);
    st.spikyHits++;
    st.dex.spiky = true;
    st.shake = 0.4;
    thud();
    st.floats.push({ x: m.x, y: m.y - 0.075, txt: "哎哟 -" + CFG.SPIKY_PEN, sub: "连击断了", t: 0, life: 0.9, warm: false, bad: true });
    for (var k = 0; k < 6; k++) {
      st.fx.push({ x: m.x, y: m.y - 0.02, vx: (rand() - 0.5) * 0.2, vy: -0.06 - rand() * 0.1,
        life: 0.45, t: 0, c: "#5b6a8c", r: 2 + rand() * 2 });
    }
    m.state = "hit"; m.stT = 0; m.hit = true;
  }

  function whack(nx, ny) {
    if (st.mode !== "run") return { hit: null };
    // 找最近的冒头鼠
    var prN = LO.pr / Math.min(W, H);   // 判定半径（归一化，以短边为基准）
    var best = null, bd = 1e9;
    for (var i = 0; i < st.moles.length; i++) {
      var m = st.moles[i];
      if (!m || m.state === "gone" || m.state === "hit") continue;
      if (m.state === "sink" && m.stT > CFG.SINK * 0.5) continue;
      var dx = (nx - m.x), dy = (ny - m.y) * (H / Math.min(W, H)) * 0.9;
      var d = Math.hypot(dx, dy);
      if (d < prN * 1.05 && d < bd) { bd = d; best = m; }
    }
    if (!best) {
      // 落空：小尘
      st.fx.push({ x: nx, y: ny, vx: 0, vy: -0.03, life: 0.3, t: 0, c: "#5b6a8c", r: 2.4, puff: true });
      pop();
      return { hit: null };
    }
    if (best.kind === "spiky") whackSpiky(best);
    else { collectGood(best, false); pluck(best.hole, best.kind === "gold" ? 0.26 : 0.2); comboPulse(); }
    return { hit: best };
  }

  function starFall() {
    if (st.mode !== "run" || st.moon < CFG.MOON_MAX) return 0;
    st.moon = 0;
    st.falls++;
    st.fallT = 1.2;
    fallArp();
    var n = 0;
    for (var i = 0; i < st.moles.length; i++) {
      var m = st.moles[i];
      if (!m || m.state === "gone" || m.state === "hit" || m.kind === "spiky") continue;
      collectGood(m, true);
      n++;
    }
    // 星雨
    var rgx = mulberry(Math.floor(st.t * 1000) + 7);
    for (var k = 0; k < 26; k++) {
      st.fx.push({ x: rgx(), y: rgx() * 0.4, vx: (rgx() - 0.5) * 0.03, vy: 0.35 + rgx() * 0.3,
        life: 0.8 + rgx() * 0.5, t: 0, c: k % 3 === 0 ? "#f5c257" : "#e8944a", r: 1.6 + rgx() * 2, star: true });
    }
    st.floats.push({ x: 0.5, y: 0.36, txt: "星落！", sub: n ? "收了 " + n + " 只" : "下一波再来", t: 0, life: 1.1, warm: true, big: true });
    return n;
  }

  /* =================== 主更新 =================== */
  function step(dt) {
    dt = clamp(dt, 0.0001, 0.05);
    st.frame++;
    if (st.mode !== "run") { decayFx(dt); return; }
    st.t += dt;
    st.left = Math.max(0, CFG.DUR - st.t);
    if (st.shake > 0) st.shake = Math.max(0, st.shake - dt * 2.2);
    if (st.fallT > 0) st.fallT = Math.max(0, st.fallT - dt);

    // 生成节奏
    st.spawnCd -= dt;
    if (st.spawnCd <= 0) {
      var prog = clamp(st.t / CFG.DUR, 0, 1);
      spawn();
      if (rand() < lerp(CFG.P2_0, CFG.P2_1, prog)) spawn();
      st.spawnCd = lerp(CFG.SPAWN0, CFG.SPAWN1, prog) * st.speedMul * (0.75 + rand() * 0.5);
    }

    // 鼠更新
    for (var i = st.moles.length - 1; i >= 0; i--) {
      var m = st.moles[i];
      m.stT += dt;
      if (m.state === "rise") {
        m.rise = clamp(m.stT / CFG.RISE, 0, 1);
        if (m.rise >= 1) { m.state = "up"; m.stT = 0; }
      } else if (m.state === "up") {
        if (m.stT >= m.stay) { m.state = "sink"; m.stT = 0; }
      } else if (m.state === "sink") {
        m.rise = clamp(1 - m.stT / CFG.SINK, 0, 1);
        if (m.rise <= 0) {
          if (m.kind !== "spiky") {
            st.escapes++;
            if (st.combo > 0) { st.combo = 0; comboPulse(); }
            perfUpdate(0);
            st.floats.push({ x: m.x, y: m.y - 0.06, txt: "溜了", sub: "", t: 0, life: 0.7, warm: false, dim: true });
            pop();
          }
          st.moles.splice(i, 1);
          continue;
        }
      } else if (m.state === "hit") {
        if (m.stT >= CFG.HITFX) { st.moles.splice(i, 1); continue; }
      }
    }

    decayFx(dt);

    // 收夜
    if (st.t >= CFG.DUR) endNight();
  }

  function decayFx(dt) {
    for (var i = st.fx.length - 1; i >= 0; i--) {
      var p = st.fx[i];
      p.t += dt;
      if (p.t >= p.life) { st.fx.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (!p.star) p.vy += 0.30 * dt;
    }
    for (var j = st.floats.length - 1; j >= 0; j--) {
      var f = st.floats[j];
      f.t += dt;
      if (f.t >= f.life) { st.floats.splice(j, 1); continue; }
      f.y -= 0.045 * dt;
    }
    if (st.toastT > 0) st.toastT -= dt;
  }

  function endNight() {
    st.mode = "end";
    st.moles.length = 0;
    var best = 0;
    try {
      best = parseInt(localStorage.getItem("smc_best") || "0", 10) || 0;
      if (st.score > best) { best = st.score; localStorage.setItem("smc_best", String(best)); }
      var dd = JSON.parse(localStorage.getItem("smc_dex") || "{}");
      for (var k in st.dex) if (st.dex[k]) dd[k] = true;
      localStorage.setItem("smc_dex", JSON.stringify(dd));
    } catch (e) { /* 存档失败不挡结算 */ }
    showEnd(best);
  }

  /* =================== 渲染 =================== */
  /* 每个洞：暗口 → 冒头的鼠（裁剪）→ 前沿洞沿。行序绘制保证前后遮挡正确 */
  function drawHole(i, mole) {
    var pxh = px(HOLES[i][0]), pyh = py(HOLES[i][1]);
    var pr = LO.pr, mh = LO.moleH;
    // 暗口
    g.fillStyle = "#0a1220";
    g.beginPath();
    g.ellipse(pxh, pyh, pr * 0.92, pr * 0.38, 0, 0, Math.PI * 2);
    g.fill();

    if (mole) {
      var m = mole;
      var rise = m.rise;
      var squash = 1, dy = 0;
      if (m.state === "hit") {
        var ht = clamp(m.stT / CFG.HITFX, 0, 1);
        squash = 1 - 0.55 * Math.sin(Math.min(ht * 2.6, 1) * Math.PI * 0.5);
        dy = ht * 6;
      }
      if (rise > 0.01) {
        g.save();
        g.beginPath();
        g.rect(pxh - pr * 1.2, pyh - pr * 1.45, pr * 2.4, pr * 1.5);
        g.clip();
        var cy = pyh + pr * (0.60 - 1.15 * rise) + dy;   // 身体中心：rise 0→1
        var rx = pr * 0.52, ry = pr * 0.62 * squash;
        // 身体
        var bodyC = m.kind === "gold" ? "#f5c257" : (m.kind === "spiky" ? "#48597e" : "#d97f3f");
        var bellyC = m.kind === "spiky" ? "#3a4866" : "#f4e3c2";
        g.fillStyle = bodyC;
        g.beginPath();
        g.ellipse(pxh, cy, rx, ry, 0, 0, Math.PI * 2);
        g.fill();
        // 肚
        g.fillStyle = bellyC;
        g.beginPath();
        g.ellipse(pxh, cy + pr * 0.08, rx * 0.62, ry * 0.55, 0, 0, Math.PI * 2);
        g.fill();
        // 耳
        g.fillStyle = bodyC;
        g.beginPath(); g.arc(pxh - rx * 0.70, cy - ry * 0.72, rx * 0.26, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(pxh + rx * 0.70, cy - ry * 0.72, rx * 0.26, 0, Math.PI * 2); g.fill();
        // 眼
        var ey = cy - ry * 0.22;
        g.fillStyle = m.kind === "spiky" ? "#cfd8ee" : "#2a1c10";
        g.beginPath(); g.arc(pxh - rx * 0.36, ey, rx * 0.13, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(pxh + rx * 0.36, ey, rx * 0.13, 0, Math.PI * 2); g.fill();
        // 腮红（暖点只给好鼠）
        if (m.kind !== "spiky") {
          g.fillStyle = m.kind === "gold" ? "rgba(232,120,80,0.5)" : "rgba(216,110,70,0.42)";
          g.beginPath(); g.arc(pxh - rx * 0.58, ey + rx * 0.42, rx * 0.16, 0, Math.PI * 2); g.fill();
          g.beginPath(); g.arc(pxh + rx * 0.58, ey + rx * 0.42, rx * 0.16, 0, Math.PI * 2); g.fill();
        }
        if (m.kind === "star") {
          // 额头小星（发光 = 可敲）
          var stw = rx * 0.30, pulse = 0.75 + 0.25 * Math.sin(st.frame * 0.15 + m.id);
          g.fillStyle = "rgba(242,230,196," + (0.9 * pulse).toFixed(2) + ")";
          drawStar(pxh, cy - ry * 0.52, stw * pulse, 5, stw * 0.42);
          g.fillStyle = "rgba(242,176,96," + (0.35 * pulse).toFixed(2) + ")";
          g.beginPath(); g.arc(pxh, cy - ry * 0.52, stw * 1.8, 0, Math.PI * 2); g.fill();
        } else if (m.kind === "gold") {
          // 金鼠：光柱
          var gl = 0.6 + 0.4 * Math.sin(st.frame * 0.2 + m.id);
          g.fillStyle = "rgba(245,194,87," + (0.22 * gl).toFixed(2) + ")";
          g.beginPath(); g.arc(pxh, cy - pr * 0.10, rx * 1.8, 0, Math.PI * 2); g.fill();
          g.fillStyle = "#fff6da";
          drawStar(pxh, cy - ry * 0.52, rx * 0.34, 5, rx * 0.14);
        } else {
          // 刺球鼠：空心环脸（危险符号）+ 背刺
          g.strokeStyle = "#cfd8ee";
          g.lineWidth = Math.max(2, pr * 0.05);
          g.beginPath(); g.arc(pxh, cy - ry * 0.35, rx * 0.28, 0, Math.PI * 2); g.stroke();
          g.fillStyle = "#2a3550";
          g.beginPath(); g.arc(pxh, cy - ry * 0.35, rx * 0.13, 0, Math.PI * 2); g.fill();
          g.strokeStyle = "#8fa3cc";
          g.lineWidth = Math.max(1.5, pr * 0.04);
          for (var si = 0; si < 7; si++) {
            var sa = -Math.PI * 0.92 + (si / 6) * Math.PI * 1.05;
            var bx = pxh + Math.cos(sa) * rx * 0.98, by = cy + Math.sin(sa) * ry * 0.92;
            g.beginPath();
            g.moveTo(bx, by);
            g.lineTo(bx + Math.cos(sa) * rx * 0.30, by + Math.sin(sa) * ry * 0.18);
            g.stroke();
          }
        }
        g.restore();
      }
    }

    // 前缘洞沿（盖住鼠的下沿）
    g.strokeStyle = "#31446b";
    g.lineWidth = pr * 0.16;
    g.beginPath();
    g.ellipse(pxh, pyh, pr * 0.92, pr * 0.38, 0, 0.12 * Math.PI, 0.88 * Math.PI);
    g.stroke();
    g.strokeStyle = "rgba(160,180,220,0.28)";
    g.lineWidth = Math.max(1.4, pr * 0.05);
    g.beginPath();
    g.ellipse(pxh, pyh + pr * 0.06, pr * 0.98, pr * 0.42, 0, 0.14 * Math.PI, 0.86 * Math.PI);
    g.stroke();
  }

  function drawStar(x, y, R, n, r) {
    g.beginPath();
    for (var i = 0; i < n * 2; i++) {
      var ang = -Math.PI / 2 + i * Math.PI / n;
      var rr = i % 2 === 0 ? R : r;
      var xx = x + Math.cos(ang) * rr, yy = y + Math.sin(ang) * rr;
      if (i === 0) g.moveTo(xx, yy); else g.lineTo(xx, yy);
    }
    g.closePath();
    g.fill();
  }

  function draw() {
    try { drawInner(); return null; }
    catch (e) { return e; }
  }
  function drawInner() {
    if (!g) return;
    g.clearRect(0, 0, W, H);
    if (bgCv) g.drawImage(bgCv, 0, 0, W, H);

    var shx = 0, shy = 0;
    if (st.shake > 0) { shx = (rand() - 0.5) * st.shake * 14; shy = (rand() - 0.5) * st.shake * 10; }
    g.save();
    if (shx || shy) g.translate(shx, shy);

    // 闪烁星（少量，逐帧）
    for (var i = 0; i < 7; i++) {
      var twX = px(0.08 + i * 0.135), twY = py(0.06 + (i % 3) * 0.075);
      var al = 0.25 + 0.55 * Math.abs(Math.sin(st.frame * 0.02 + i * 1.7));
      g.globalAlpha = al;
      g.fillStyle = "#e6ecff";
      g.beginPath(); g.arc(twX, twY, 1.4 + (i % 2), 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;

    // 星落天光
    if (st.fallT > 0) {
      g.fillStyle = "rgba(242,230,196," + (0.10 * st.fallT / 1.2).toFixed(3) + ")";
      g.fillRect(0, 0, W, H);
    }

    // 洞 + 鼠（行序绘制，保证遮挡正确；空洞也画出来）
    for (var hi = 0; hi < 9; hi++) {
      var hm = null;
      for (var mi = 0; mi < st.moles.length; mi++) {
        var mm = st.moles[mi];
        if (mm.hole === hi && mm.state !== "gone") { hm = mm; }
      }
      drawHole(hi, hm);
    }

    // 粒子
    for (var p = 0; p < st.fx.length; p++) {
      var pt = st.fx[p];
      var lt = 1 - pt.t / pt.life;
      if (!(lt > 0)) continue;
      g.globalAlpha = clamp(lt, 0, 1);
      g.fillStyle = pt.c;
      var rr = (pt.r || 2) * (0.5 + lt * 0.5);
      if (pt.star) drawStar(px(pt.x), py(pt.y), rr * 1.7, 4, rr * 0.6);
      else { g.beginPath(); g.arc(px(pt.x), py(pt.y), rr, 0, Math.PI * 2); g.fill(); }
    }
    g.globalAlpha = 1;

    // 浮字
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (var f = 0; f < st.floats.length; f++) {
      var fl = st.floats[f];
      var fa = clamp(1 - fl.t / fl.life, 0, 1);
      g.globalAlpha = fa;
      var fs = fl.big ? Math.min(W, H) * 0.062 : Math.min(W, H) * 0.042;
      g.font = "900 " + fs.toFixed(0) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
      g.fillStyle = fl.bad ? "#8fa3cc" : (fl.dim ? "#7d8aa8" : (fl.warm ? "#f5c257" : "#f2b060"));
      g.fillText(fl.txt, px(fl.x), py(fl.y));
      if (fl.sub) {
        g.font = "700 " + (fs * 0.52).toFixed(0) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
        g.fillStyle = "rgba(244,236,220,0.75)";
        g.fillText(fl.sub, px(fl.x), py(fl.y) + fs * 0.85);
      }
    }
    g.globalAlpha = 1;
    g.restore();
  }

  /* =================== UI =================== */
  var ui = {};
  function bind() {
    ["timeV", "scoreV", "goalV", "barFill", "moonFill", "btnFall", "btnMute", "mLine", "mWave",
     "comboChip", "ovTitle", "ovEnd", "ovDex", "btnStart", "btnAgain", "btnDex", "btnDex2",
     "btnDexClose", "dexGrid", "dexStat", "endScore", "endNote", "endStars", "endBest", "endTitle",
     "toast"].forEach(function (id) { ui[id] = document.getElementById(id); });

    if (ui.btnStart) ui.btnStart.addEventListener("click", function () { startGame(); });
    if (ui.btnAgain) ui.btnAgain.addEventListener("click", function () { startGame(); });
    if (ui.btnDex) ui.btnDex.addEventListener("click", function () { openDex(); });
    if (ui.btnDex2) ui.btnDex2.addEventListener("click", function () { openDex(); });
    if (ui.btnDexClose) ui.btnDexClose.addEventListener("click", function () { ui.ovDex.classList.remove("show"); });
    if (ui.btnFall) ui.btnFall.addEventListener("click", function () { doFall(); });
    if (ui.btnMute) ui.btnMute.addEventListener("click", function () { toggleMute(); });
    window.addEventListener("keydown", function (ev) {
      if (ev.key === " ") { ev.preventDefault(); doFall(); return; }
      var n = parseInt(ev.key, 10);
      if (n >= 1 && n <= 9 && st.mode === "run") {
        var h = HOLES[n - 1];
        whack(h[0], h[1]);
      }
    });

    // 触摸 / 鼠标
    cv.addEventListener("pointerdown", function (ev) {
      ac();
      var r = cv.getBoundingClientRect();
      var nx = (ev.clientX - r.left) / Math.max(1, r.width);
      var ny = (ev.clientY - r.top) / Math.max(1, r.height);
      whack(nx, ny);
    });

    var muted = false;
    try { muted = localStorage.getItem("smc_muted") === "1"; } catch (e) { /* 忽略 */ }
    applyMute(muted);
    refreshDexGrid();
  }

  var mutedNow = false;
  function applyMute(m) {
    mutedNow = !!m;
    try { localStorage.setItem("smc_muted", m ? "1" : "0"); } catch (e) { /* 忽略 */ }
    if (window.BGM) window.BGM.setMuted(mutedNow);
    if (ui.btnMute) ui.btnMute.classList.toggle("off", mutedNow);
    if (ui.mLine) ui.mLine.style.display = mutedNow ? "block" : "none";
    if (ui.mWave) ui.mWave.style.display = mutedNow ? "none" : "block";
  }
  function toggleMute() { applyMute(!mutedNow); return mutedNow; }

  function doFall() {
    if (st.mode !== "run") return;
    ac();
    starFall();
  }

  function comboPulse() {
    if (!ui.comboChip) return;
    var m = multOf(st.combo);
    if (st.combo >= 3) {
      ui.comboChip.textContent = "连 " + st.combo + " · ×" + m.toFixed(1);
      ui.comboChip.classList.add("on");
      ui.comboChip.classList.remove("pulse");
      void ui.comboChip.offsetWidth;
      ui.comboChip.classList.add("pulse");
    }
    if (st.combo === 0) ui.comboChip.classList.remove("on");
  }

  function toast(msg) {
    if (!ui.toast) return;
    ui.toast.textContent = msg;
    ui.toast.classList.add("show");
    st.toastT = 1.6;
  }

  function refreshDexGrid() {
    if (!ui.dexGrid) return;
    var html = "";
    var unlocked = {};
    try { unlocked = JSON.parse(localStorage.getItem("smc_dex") || "{}"); } catch (e) { /* 忽略 */ }
    SPECIES.forEach(function (sp) {
      var on = !!(unlocked[sp.id] || st.dex[sp.id]);
      var ic = "";
      if (sp.id === "star") ic = '<div class="ic" style="background:rgba(232,148,74,.18)">✦</div>';
      else if (sp.id === "gold") ic = '<div class="ic" style="background:rgba(245,194,87,.18)">★</div>';
      else ic = '<div class="ic" style="background:rgba(91,106,140,.20)">◌</div>';
      html += '<div class="it' + (on ? "" : " lock") + '">' + ic +
        '<div><div class="nm">' + (on ? sp.name : "？？？") + "</div>" +
        '<div class="ds">' + (on ? sp.note : "守完一夜自然就认识了") + "</div></div></div>";
    });
    ui.dexGrid.innerHTML = html;
    if (ui.dexStat) {
      var best = 0;
      try { best = parseInt(localStorage.getItem("smc_best") || "0", 10) || 0; } catch (e) { /* 忽略 */ }
      ui.dexStat.textContent = "最佳一夜 " + best + " 分 · 最长连击 " + st.bestCombo;
    }
  }

  function openDex() { refreshDexGrid(); if (ui.ovDex) ui.ovDex.classList.add("show"); }

  function showEnd(bestSoFar) {
    if (!ui.ovEnd) return;
    if (ui.endScore) ui.endScore.textContent = String(st.score);
    if (ui.endNote) ui.endNote.textContent = "敲中 " + st.hits + " 只 · 溜走 " + st.escapes +
      " · 最长连击 " + st.bestCombo + (st.falls ? " · 星落 " + st.falls + " 次" : "");
    var line = CFG.STAR, n = 0;
    if (st.score >= line[0]) n = 1;
    if (st.score >= line[1]) n = 2;
    if (st.score >= line[2]) n = 3;
    if (ui.endStars) {
      var dots = ui.endStars.querySelectorAll("i");
      for (var i = 0; i < dots.length; i++) dots[i].classList.toggle("on", i < n);
    }
    if (ui.endTitle) {
      ui.endTitle.textContent = n === 3 ? "满田都是歌" : n === 2 ? "夜琴很好听" : n === 1 ? "有几点星光" : "夜还长";
    }
    if (ui.endBest) {
      ui.endBest.textContent = (st.score >= bestSoFar && st.score > 0 ? "新纪录！ " : "最佳一夜 ") + bestSoFar + " 分";
    }
    setTimeout(function () { if (ui.ovEnd) ui.ovEnd.classList.add("show"); }, 500);
  }

  function startGame() {
    st = newState(Math.floor(Math.random() * 1e9) + 1);
    rng = mulberry(st.seed);
    st.mode = "run";
    if (ui.ovTitle) ui.ovTitle.classList.remove("show");
    if (ui.ovEnd) ui.ovEnd.classList.remove("show");
    if (ui.comboChip) ui.comboChip.classList.remove("on");
    if (AUTO) {
      // 截图预热：两只有货的鼠 + 少量星尘，保证缩略图不空场
      var m1 = spawn("star", 4, 3.0);
      var m2 = spawn("gold", 1, 3.2);
      if (m1) m1.rise = 1, m1.state = "up";
      if (m2) m2.rise = 1, m2.state = "up";
      for (var k = 0; k < 10; k++) {
        st.fx.push({ x: 0.3 + rand() * 0.4, y: 0.45 + rand() * 0.25, vx: (rand() - 0.5) * 0.06,
          vy: -0.05 - rand() * 0.06, life: 1.5, t: 0, c: "#e8944a", r: 2 + rand() * 2, star: true });
      }
    }
  }

  /* =================== 主循环 =================== */
  var lastT = 0;
  function loop(ts) {
    var dt = lastT ? (ts - lastT) / 1000 : 1 / 60;
    lastT = ts;
    try { step(dt); } catch (e) { frameErrors.push(e && e.message); }
    draw();
    syncUI();
    requestAnimationFrame(loop);
  }

  function syncUI() {
    if (!ui.scoreV) return;
    ui.scoreV.textContent = String(st.score);
    if (ui.timeV) ui.timeV.textContent = String(Math.ceil(st.left));
    var line = CFG.STAR;
    if (ui.barFill) {
      var pct = clamp(st.score / line[2] * 100, 0, 100);
      ui.barFill.style.width = pct.toFixed(1) + "%";
      ui.barFill.style.background = st.score >= line[2] ? "linear-gradient(90deg,#f5c257,#f2e6c4)" : "";
    }
    if (ui.goalV) ui.goalV.textContent = "三星 " + line[2];
    if (ui.moonFill) ui.moonFill.style.width = (st.moon / CFG.MOON_MAX * 100).toFixed(0) + "%";
    if (ui.btnFall) ui.btnFall.classList.toggle("ready", st.moon >= CFG.MOON_MAX && st.mode === "run");
    if (st.toastT <= 0 && ui.toast && ui.toast.classList.contains("show")) ui.toast.classList.remove("show");
    if (st.combo === 0 && ui.comboChip) ui.comboChip.classList.remove("on");
  }

  /* =================== 测试钩子 =================== */
  function boot() {
    cv = document.getElementById("cv");
    if (!cv) return;
    g = cv.getContext("2d");
    if (!g) return;
    layout();
    bind();
    window.addEventListener("resize", function () { layout(); });
    if (AUTO) {
      try { document.documentElement.classList.add("autoshot"); } catch (e) {}
      startGame();                // 截图模式：跳过标题直接开夜
    }
    requestAnimationFrame(loop);
  }
  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
    else boot();
  }

  window.__MOLE = {
    cfg: CFG,
    species: SPECIES,
    holes: function () { return HOLES; },
    state: function () { return st; },
    layout: function () { return { W: W, H: H, pr: LO.pr, moleH: LO.moleH }; },
    start: function () { startGame(); },
    stop: function () { st.mode = "idle"; },
    seed: function (s) { rng = mulberry(s >>> 0); st.seed = s >>> 0; },
    spawn: function (kind, hole, stay) { return spawn(kind, hole, stay); },
    whack: function (x, y) { return whack(x, y); },
    fall: function () { return starFall(); },
    tick: function (n) { for (var i = 0; i < (n || 1); i++) step(1 / 60); },
    step: function (dt) { step(dt); },
    dex: function () { return st.dex; },
    dexCount: function () { var n = 0; for (var k in st.dex) if (st.dex[k]) n++; return n; },
    starLine: function () { return CFG.STAR.slice(); },
    toggleMute: function () { return toggleMute(); },
    draw: function () { return draw(); },
    frameErrors: function () { return frameErrors; },
    poke: function () { st.spawnCd = 0; }
  };
})();
