/* 水机套圈 · Aqua Rings —— 445
   按住泵水让圈浮起，拖动倾斜让圈横移，松手沉落穿柱即套上；
   彩圈套同色柱，泵数越少星越多。零依赖零外链，file:// 直开。 */
(function () {
  "use strict";

  /* =============== 基础 =============== */
  var cv = document.getElementById("cv");
  var ctx = cv.getContext("2d");
  if (!ctx) return;

  var $ = function (id) { return document.getElementById(id); };
  var ui = {
    roundV: $("roundV"), scoreV: $("scoreV"), bestV: $("bestV"), ringsV: $("ringsV"),
    btnMute: $("btnMute"), mWave: $("mWave"), mLine: $("mLine"),
    pumpBtn: $("pumpBtn"), botHint: $("botHint"),
    ovTitle: $("ovTitle"), ovClear: $("ovClear"), ovEnd: $("ovEnd"),
    clearKicker: $("clearKicker"), clearStars: $("clearStars"), clearScore: $("clearScore"), clearNote: $("clearNote"),
    btnNext: $("btnNext"), btnReplay: $("btnReplay"),
    endScore: $("endScore"), endStars: $("endStars"), endNote: $("endNote"),
    btnStart: $("btnStart"), btnAgain: $("btnAgain"), toast: $("toast")
  };

  var IS_AUTO = /[?&]auto=1/.test(location.search);
  if (IS_AUTO) document.documentElement.classList.add("autoshot");

  /* =============== 存储 =============== */
  var LS_BEST = "ar_best", LS_STARS = "ar_stars", LS_MUTE = "ar_muted";
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 忽略 */ } }

  /* =============== 调色板（暖色怀旧玩具） =============== */
  var RING_COLORS = [
    { name: "赤", main: "#e05a4e", deep: "#a83a34", lite: "#f4938a" },
    { name: "青", main: "#3aa6a0", deep: "#22756f", lite: "#7ccfc8" },
    { name: "琥", main: "#e0a13e", deep: "#a86f22", lite: "#f2c47e" }
  ];
  var GOLD = { name: "金", main: "#f0c25a", deep: "#b8862a", lite: "#fbe19a" };

  /* =============== 关卡（种子确定，可复盘重练） =============== */
  /* pegs: null=百搭柱，数字=色 idx；caps: 每柱槽数 */
  var ROUNDS = [
    { rings: 3, pegs: [null],       caps: [3],              cur: 0,    turb: 0,    pegH: 0.40 },
    { rings: 4, pegs: [0, 1],       caps: [2, 2],           cur: 0,    turb: 0,    pegH: 0.36 },
    { rings: 5, pegs: [0, 1, 2],    caps: [2, 2, 1],        cur: 0.20, turb: 0,    pegH: 0.36 },
    { rings: 6, pegs: [0, 1, 2],    caps: [2, 2, 2],        cur: 0.32, turb: 0.15, pegH: 0.33 },
    { rings: 8, pegs: [0, 1, 2, 3], caps: [3, 2, 2, 1],     cur: 0.32, turb: 0.20, pegH: 0.30 }
  ];
  /* 每轮圈的色表（与 pegs 顺序对应） */
  var ROUND_RING_COLORS = [
    [0, 0, 0],
    [0, 0, 1, 1],
    [0, 0, 1, 1, 2],
    [0, 0, 1, 1, 2, 2],
    [0, 0, 0, 1, 1, 2, 2, 3]
  ];
  /* 星级泵数阈值（机器人实测 3/5/3/7/10 泵：t3=好手×2，t2=×3，一星完成即得） */
  var PUMP_STARS = [
    [14, 9, 6],
    [20, 14, 9],
    [16, 11, 7],
    [27, 19, 13],
    [36, 26, 18]
  ];

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function approach(cur, target, dt, rate) {
    var k = 1 - Math.exp(-dt * rate);
    return cur + (target - cur) * k;
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  /* =============== 状态 =============== */
  var W = 0, H = 0, dpr = 1;
  var st = {
    running: false, round: 0, score: 0, pumps: 0,
    streak: 0, over: false, clearTimer: -1,
    time: 0, pumpP: 0, pumpHeld: false, pumpT: 0,
    tiltTarget: 0, tiltP: 0, keysTilt: 0,
    stars: [0, 0, 0, 0, 0], totalPumps: 0, totalStars: 0
  };
  var best = parseInt(lsGet(LS_BEST) || "0", 10) || 0;
  try {
    var ss = JSON.parse(lsGet(LS_STARS) || "[]");
    if (Array.isArray(ss)) for (var si = 0; si < 5; si++) st.stars[si] = ss[si] | 0;
  } catch (e) { /* 忽略 */ }

  var LO = { shell: null, tank: null, floorY: 0, pegTopY: 0, R: 24, tol: 8, pegR: 4 };
  var rings = [], pegs = [], bubbles = [], sparks = [], floaters = [];
  var bgGrad = null, waterGrad = null;

  /* =============== 布局 =============== */
  function layout() {
    var vw = Math.max(280, window.innerWidth || 390);
    var vh = Math.max(360, window.innerHeight || 780);
    dpr = Math.min(window.devicePixelRatio || 1, 2.6);
    W = vw; H = vh;
    cv.width = Math.round(vw * dpr);
    cv.height = Math.round(vh * dpr);
    cv.style.width = vw + "px";
    cv.style.height = vh + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var topEl = $("top");
    var topH = 0, botH = 0;
    try {
      topH = (topEl ? topEl.getBoundingClientRect().height : 0) + 14;
      botH = (ui.bot ? ui.bot.getBoundingClientRect().height : 0) + 10;
    } catch (e) { topH = 70; botH = 92; }
    if (!(topH > 20)) topH = 70;
    if (!(botH > 20)) botH = 96;

    var sw = Math.min(vw * 0.88, 560);
    var sh = Math.min(vh - topH - botH - 16, sw * 1.30);
    sh = Math.max(sh, 240);
    var sx = (vw - sw) / 2;
    var sy = topH + (vh - topH - botH - sh) / 2;
    LO.shell = { x: sx, y: sy, w: sw, h: sh };

    var pad = sw * 0.075;
    var tx = sx + pad, ty = sy + sh * 0.115, tw = sw - pad * 2, th = sh - ty + sy - pad;
    LO.tank = { x: tx, y: ty, w: tw, h: th };
    LO.floorY = ty + th - th * 0.06;

    bgGrad = null; waterGrad = null;
    syncGeometry();
  }

  function syncGeometry() {
    var D = ROUNDS[st.round] || ROUNDS[0];
    var tk = LO.tank;
    var nP = D.pegs.length;
    var margin = tk.w * 0.14;
    var span = tk.w - margin * 2;
    LO.R = clamp(Math.min(span / nP, tk.h * 0.30) * 0.36, 14, 44);
    LO.tol = LO.R * 0.36;
    LO.pegR = clamp(LO.R * 0.17, 3, 7);
    var pegHpx = clamp(tk.h * D.pegH, 46, 170);
    LO.pegTopY = LO.floorY - pegHpx;

    /* 柱位置（等距，画布绝对坐标） */
    pegs = [];
    for (var i = 0; i < nP; i++) {
      var px = tk.x + margin + span * (nP === 1 ? 0.5 : i / (nP - 1));
      pegs.push({
        x: px, top: LO.pegTopY, cap: D.caps[i], stack: 0,
        color: D.pegs[i] === null ? null : D.pegs[i],
        gold: D.pegs[i] === 3,
        flash: 0
      });
    }
  }

  /* =============== 生成圈（种子确定） =============== */
  function spawnRings() {
    var D = ROUNDS[st.round];
    var colors = ROUND_RING_COLORS[st.round];
    var rnd = mulberry32(1234 + st.round * 77);
    var tk = LO.tank;
    rings = [];
    var guard = 0;
    for (var i = 0; i < D.rings; i++) {
      var x = 0, y = 0, ok = false;
      while (!ok && guard < 300) {
        guard++;
        x = tk.x + LO.R + rnd() * (tk.w - LO.R * 2);
        y = tk.y + tk.h * 0.28 + rnd() * (tk.h * 0.30);
        ok = true;
        for (var p = 0; p < pegs.length; p++) {
          if (Math.abs(x - pegs[p].x) < LO.tol * 2.6) { ok = false; break; }
        }
        if (ok) for (var r = 0; r < rings.length; r++) {
          var dx = x - rings[r].x, dy = y - rings[r].y;
          if (dx * dx + dy * dy < (LO.R * 2.1) * (LO.R * 2.1)) { ok = false; break; }
        }
      }
      rings.push({
        id: i,
        x: x, y: y, vx: 0, vy: 0, r: LO.R,
        color: colors[i], gold: colors[i] === 3,
        state: "free", wobble: rnd() * Math.PI * 2, spin: (rnd() - 0.5) * 0.6,
        canThread: -1, inPlay: false, pop: 0, missCool: 0, lifted: false, wasHigh: false
      });
    }
  }

  /* =============== 音效（WebAudio 轻合成） =============== */
  var AC = null, master = null;
  var mutedNow = false;
  try { mutedNow = lsGet(LS_MUTE) === "1"; } catch (e) { /* 忽略 */ }
  function ensureAC() {
    if (AC) return;
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    try {
      AC = new Ctor();
      master = AC.createGain();
      master.gain.value = mutedNow ? 0 : 0.9;
      master.connect(AC.destination);
    } catch (e) { AC = null; }
  }
  function tone(freq, dur, type, vol, slide) {
    if (!AC || mutedNow) return;
    try {
      var o = AC.createOscillator(), g = AC.createGain();
      o.type = type || "triangle";
      o.frequency.value = freq;
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), AC.currentTime + dur);
      g.gain.value = vol || 0.1;
      g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + dur);
      o.connect(g); g.connect(master);
      o.start(); o.stop(AC.currentTime + dur + 0.02);
    } catch (e) { /* 忽略 */ }
  }
  var PENTA = [523.25, 587.33, 659.25, 783.99, 880.00, 1046.5, 1174.7, 1318.5];
  var blubT = 0;
  function sfxBlub() { tone(150 + Math.random() * 60, 0.14, "sine", 0.06, 90); }
  function sfxLand(streakIdx) { tone(PENTA[Math.min(streakIdx, PENTA.length - 1)], 0.5, "triangle", 0.14); tone(PENTA[Math.min(streakIdx, PENTA.length - 1)] * 2, 0.3, "sine", 0.05); }
  function sfxNope() { tone(150, 0.12, "square", 0.05, 120); }
  function sfxMiss() { tone(110, 0.16, "sine", 0.05); }
  function sfxClear() {
    tone(PENTA[0], 0.35, "triangle", 0.12);
    setTimeout(function () { tone(PENTA[2], 0.35, "triangle", 0.12); }, 110);
    setTimeout(function () { tone(PENTA[4], 0.5, "triangle", 0.13); }, 220);
  }

  /* =============== 静音 =============== */
  function applyMute(m) {
    mutedNow = !!m;
    lsSet(LS_MUTE, m ? "1" : "0");
    if (window.BGM) window.BGM.setMuted(mutedNow);
    if (master) master.gain.value = mutedNow ? 0 : 0.9;
    if (ui.btnMute) ui.btnMute.classList.toggle("off", mutedNow);
    if (ui.mWave) ui.mWave.style.display = mutedNow ? "none" : "block";
    if (ui.mLine) ui.mLine.style.display = mutedNow ? "block" : "none";
  }
  function toggleMute() { applyMute(!mutedNow); }
  applyMute(mutedNow);

  /* =============== HUD =============== */
  function updateHUD() {
    if (ui.roundV) ui.roundV.textContent = (st.round + 1) + "/5";
    if (ui.scoreV) ui.scoreV.innerHTML = st.score + "<em>分</em>";
    if (ui.bestV) ui.bestV.textContent = "最佳 " + best;
    var done = 0;
    for (var i = 0; i < rings.length; i++) if (rings[i].state === "on") done++;
    if (ui.ringsV) ui.ringsV.textContent = done + "/" + rings.length;
  }
  var toastT = 0;
  function toast(msg) {
    if (!ui.toast) return;
    ui.toast.textContent = msg;
    ui.toast.classList.add("on");
    toastT = st.time + 1.4;
  }

  /* =============== 效果 =============== */
  function addSpark(x, y, color, n, spread) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, v = (spread || 120) * (0.4 + Math.random() * 0.6);
      sparks.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.55 + Math.random() * 0.3, t: 0, color: color, r: 2 + Math.random() * 3 });
    }
  }
  function addFloater(x, y, txt, color) {
    floaters.push({ x: x, y: y, txt: txt, color: color || "#fff", t: 0, life: 1.1 });
  }

  /* =============== 泵 & 倾斜 =============== */
  function setPump(on) {
    if (on && !st.pumpHeld) { st.pumpT = st.time; }
    if (!on && st.pumpHeld) {
      var dur = st.time - st.pumpT;
      if (dur > 0.1 && st.running && !st.over) { st.pumps++; st.totalPumps++; updateHUD(); }
    }
    st.pumpHeld = !!on;
    if (on) ensureAC();
    ui.pumpBtn.classList.toggle("hot", !!on);
  }
  function pointerTilt(px) {
    st.tiltTarget = clamp((px - W / 2) / (W * 0.30), -1, 1);
  }

  /* =============== 套圈判定 =============== */
  function trySnap(ring) {
    for (var i = 0; i < pegs.length; i++) {
      var peg = pegs[i];
      var dx = ring.x - peg.x;
      if (Math.abs(dx) > LO.tol) continue;
      /* 颜色判定：null=百搭；gold 柱只收金圈，金圈只能进金柱 */
      var colorOK = peg.color === null ? !ring.gold : (ring.gold ? peg.gold : ring.color === peg.color);
      if (!colorOK) continue;
      if (peg.stack >= peg.cap) continue;
      /* 沉到最高空槽即套上（槽 0 = 缸底搁置高度，往上每槽 0.8R） */
      var slotY = LO.floorY - LO.R * 0.72 - peg.stack * LO.R * 0.80;
      if (ring.y >= slotY - 2 && ring.vy > -30) {
        ring.state = "on"; ring.x = peg.x; ring.y = slotY;
        ring.vx = 0; ring.vy = 0; ring.pop = 1;
        peg.stack++; peg.flash = 1;
        st.streak++;
        var pts = 100 + 25 * Math.min(st.streak - 1, 8);
        if (ring.gold) pts += 300;
        st.score += pts;
        addSpark(peg.x, slotY, ring.gold ? GOLD.main : RING_COLORS[ring.color].main, 10, 150);
        addFloater(peg.x, slotY - LO.R * 1.4, "+" + pts, ring.gold ? GOLD.main : "#fff8ec");
        sfxLand(st.streak - 1);
        updateHUD();
        checkClear();
        return true;
      }
    }
    return false;
  }

  function checkClear() {
    var all = true;
    for (var i = 0; i < rings.length; i++) if (rings[i].state !== "on") { all = false; break; }
    if (all && st.clearTimer < 0) st.clearTimer = st.time + 0.75;
  }

  function roundStars() {
    var th = PUMP_STARS[st.round];
    if (st.pumps <= th[2]) return 3;
    if (st.pumps <= th[1]) return 2;
    return 1;
  }

  /* =============== 轮次流程 =============== */
  function loadRound(idx) {
    st.round = clamp(idx, 0, ROUNDS.length - 1);
    st.pumps = 0; st.streak = 0;
    st.roundStartScore = st.score;
    st.clearTimer = -1; st.over = false;
    bubbles = []; sparks = []; floaters = [];
    syncGeometry();
    spawnRings();
    updateHUD();
  }
  function startGame() {
    st.score = 0; st.totalPumps = 0;
    loadRound(0);
    st.running = true;
    hideOverlays();
    updateHUD();
  }
  function hideOverlays() {
    ui.ovTitle.classList.remove("show");
    ui.ovClear.classList.remove("show");
    ui.ovEnd.classList.remove("show");
  }

  function onRoundClear() {
    st.running = false;
    st.over = true;
    var bonus = 400 + st.round * 100;
    st.score += bonus;
    var stars = roundStars();
    if (stars > st.stars[st.round]) st.stars[st.round] = stars;
    lsSet(LS_STARS, JSON.stringify(st.stars));
    if (st.score > best) { best = st.score; lsSet(LS_BEST, String(best)); }
    updateHUD();
    sfxClear();

    if (st.round >= ROUNDS.length - 1) {
      var total = 0;
      for (var i = 0; i < 5; i++) total += st.stars[i];
      if (ui.endScore) ui.endScore.textContent = st.score;
      if (ui.endNote) {
        var starEls = ui.endStars ? ui.endStars.children : [];
        for (var s = 0; s < starEls.length; s++) starEls[s].className = s < total ? "on" : "";
        ui.endNote.textContent = "五轮全清 · 泵了 " + st.totalPumps + " 次 · 星 " + total + "/15" + (st.score >= best ? " · 新纪录！" : " · 最佳 " + best);
      }
      ui.ovEnd.classList.add("show");
    } else {
      if (ui.clearKicker) ui.clearKicker.textContent = "ROUND " + (st.round + 1) + " CLEAR · 这一轮清了";
      var starEls2 = ui.clearStars ? ui.clearStars.children : [];
      for (var s2 = 0; s2 < starEls2.length; s2++) starEls2[s2].className = s2 < stars ? "on" : "";
      if (ui.clearScore) ui.clearScore.textContent = st.score;
      if (ui.clearNote) ui.clearNote.textContent = "本轮泵了 " + st.pumps + " 次（≤" + PUMP_STARS[st.round][2] + " 次三星）· 清场奖 +" + bonus;
      ui.ovClear.classList.add("show");
    }
  }

  /* =============== 物理更新 =============== */
  function update(dt) {
    st.time += dt;
    var D = ROUNDS[st.round];

    /* 泵力度缓动 */
    st.pumpP = approach(st.pumpP, st.pumpHeld ? 1 : 0, dt, st.pumpHeld ? 5.5 : 4);
    /* 倾斜缓动（键盘优先，其次指针目标；松开由事件归零） */
    var tt = st.keysTilt !== 0 ? st.keysTilt : st.tiltTarget;
    st.tiltP = approach(st.tiltP, tt, dt, 6);

    /* 泵水冒泡声 */
    if (st.pumpHeld && st.time - blubT > 0.19) { blubT = st.time; sfxBlub(); }
    /* 玩家意图标记：泵过水的圈才算「被玩过」，noop 恒 0 的硬保证 */
    if (st.pumpP > 0.5) {
      for (var li = 0; li < rings.length; li++) if (rings[li].state === "free") rings[li].lifted = true;
    }

    /* 气泡 */
    var spawnN = (st.pumpP > 0.25 ? 2 : 0) + (Math.random() < 0.10 ? 1 : 0);
    for (var b = 0; b < spawnN; b++) {
      bubbles.push({
        x: LO.tank.x + 8 + Math.random() * (LO.tank.w - 16),
        y: LO.floorY - Math.random() * 10,
        r: 1.5 + Math.random() * (st.pumpP > 0.4 ? 4.5 : 2.5),
        vy: -(14 + Math.random() * 26 + st.pumpP * 70),
        ph: Math.random() * Math.PI * 2
      });
    }
    for (var b2 = bubbles.length - 1; b2 >= 0; b2--) {
      var bb = bubbles[b2];
      bb.y += bb.vy * dt;
      bb.x += Math.sin(st.time * 3 + bb.ph) * 10 * dt;
      if (bb.y < LO.tank.y + 8 || bubbles.length > 140) bubbles.splice(b2, 1);
    }

    /* 圈物理：泵力 = 连续浮力旋钮（pumpP 从沉到升平滑过渡，无切换跳变） */
    var vtUp = -142, vtDown = 40;
    for (var i = 0; i < rings.length; i++) {
      var r = rings[i];
      if (r.state !== "free") { r.pop = Math.max(0, r.pop - dt * 3); continue; }
      r.wobble += dt * (1.2 + st.pumpP * 2);
      r.missCool = Math.max(0, r.missCool - dt);

      /* 垂直：目标速度随 pumpP 连续插值 */
      var targetVy = vtUp * st.pumpP + vtDown * (1 - st.pumpP);
      r.vy = approach(r.vy, targetVy, dt, 3.0);

      /* 水平：倾斜 + 环境流 + 湍流 */
      var ax = st.tiltP * 170;
      if (D.cur > 0) ax += Math.sin(st.time * 0.55 + r.wobble) * D.cur * 95;
      if (D.turb > 0 && Math.random() < D.turb * dt * 2.2) {
        r.vx += (Math.random() - 0.5) * 130 * D.turb;
        r.vy += (Math.random() - 0.5) * 60 * D.turb;
      }
      r.vx += ax * dt;
      r.vx = approach(r.vx, 0, dt, 2.6);
      var vxMax = 110;
      r.vx = clamp(r.vx, -vxMax, vxMax);

      r.x += r.vx * dt;
      r.y += r.vy * dt;

      /* 缸壁 */
      var tk = LO.tank;
      if (r.x < tk.x + r.r * 0.62) { r.x = tk.x + r.r * 0.62; r.vx = Math.abs(r.vx) * 0.4; }
      if (r.x > tk.x + tk.w - r.r * 0.62) { r.x = tk.x + tk.w - r.r * 0.62; r.vx = -Math.abs(r.vx) * 0.4; }
      if (r.y < tk.y + r.r * 0.62) { r.y = tk.y + r.r * 0.62; r.vy = Math.abs(r.vy) * 0.3; }

      /* 柱尖交互（穿判 / 漏斗引导 / 滑开） */
      for (var p = 0; p < pegs.length; p++) {
        var peg = pegs[p];
        var dx = r.x - peg.x;
        var inTipBand = r.y > peg.top - r.r * 0.9 && r.y < LO.floorY - LO.R * 0.2;
        if (!inTipBand) continue;
        var absdx = Math.abs(dx);
        var pegAccept = (peg.color === null ? !r.gold : (r.gold ? peg.gold : r.color === peg.color)) && peg.stack < peg.cap && r.lifted;
        if (absdx <= LO.tol) {
          if (pegAccept) {
            trySnap(r);
            if (r.state !== "free") break;
          } else if (r.missCool <= 0) {
            /* 错色/满槽/未泵过：柱尖把圈滑开（不是暴力弹飞） */
            r.vx = (dx === 0 ? (Math.random() - 0.5) * 0.4 : dx > 0 ? 1 : -1) * 46;
            r.missCool = 0.7;
            sfxNope();
            addFloater(peg.x, peg.top - 14, peg.stack >= peg.cap ? "满了" : "✕", "#c96f33");
          }
        } else if (absdx < r.r * 0.62 + LO.pegR) {
          if (r.vy > 5 && pegAccept) {
            /* 漏斗：下沉途中被柱尖接住，往孔心引导——像真水机那样「落到附近就被接住」 */
            r.vx += (dx > 0 ? -1 : 1) * 300 * dt;
            r.vx = clamp(r.vx, -70, 70);
          } else if (r.vy > 5) {
            /* 沉落但这根柱不收：顺着柱尖滑开 */
            r.vx += (dx > 0 ? 1 : -1) * 200 * dt;
          } else {
            /* 悬停蹭到柱尖：轻轻推开 */
            r.vx += (dx > 0 ? 1 : -1) * 130 * dt;
          }
        }
      }
      if (r.state !== "free") continue;

      /* 沉到缸底 = miss（断连击；wasHigh=这趟确实从柱顶上方沉过） */
      var restY = LO.floorY - r.r * 0.72;
      if (r.y < LO.pegTopY - r.r) r.wasHigh = true;
      if (r.y >= restY) {
        r.y = restY;
        if (r.wasHigh) {
          r.wasHigh = false;
          if (st.streak > 0) {
            st.streak = 0;
            sfxMiss();
            addFloater(r.x, r.y - r.r, "断了连击", "rgba(255,248,236,.85)");
          }
        }
        r.vy = 0;
        r.vx *= 0.6;
      }

      /* 自由圈互相轻推开（套圈通道内豁免：柱列附近的圈不许被挤偏） */
      var inLane = false;
      for (var lp = 0; lp < pegs.length; lp++) {
        if (Math.abs(r.x - pegs[lp].x) < LO.tol * 3.2 && r.y > pegs[lp].top - LO.R * 3) { inLane = true; break; }
      }
      if (!inLane) {
        for (var j = i + 1; j < rings.length; j++) {
          var o = rings[j];
          if (o.state !== "free") continue;
          var oInLane = false;
          for (var lp2 = 0; lp2 < pegs.length; lp2++) {
            if (Math.abs(o.x - pegs[lp2].x) < LO.tol * 3.2 && o.y > pegs[lp2].top - LO.R * 3) { oInLane = true; break; }
          }
          if (oInLane) continue;
          /* 双方都近乎静止时跳过互推：静态贴靠不打架，防止搁底死锁 */
          if (Math.abs(r.vx) < 10 && Math.abs(r.vy) < 10 && Math.abs(o.vx) < 10 && Math.abs(o.vy) < 10) continue;
          var ddx = o.x - r.x, ddy = o.y - r.y;
          var dd = Math.sqrt(ddx * ddx + ddy * ddy) || 1;
          var minD = r.r * 1.06;
          if (dd < minD) {
            /* 只水平推开：垂直互推会把圈顶成链、托住不放（沉不下去） */
            var pushX = (minD - dd) * 2.2;
            var sx2 = Math.abs(ddx) < 1 ? (Math.random() - 0.5) : ddx / dd;
            r.x -= sx2 * pushX * dt * 6;
            o.x += sx2 * pushX * dt * 6;
          }
        }
      }
    }

    /* 清场延迟 */
    if (st.clearTimer >= 0 && st.time >= st.clearTimer) {
      st.clearTimer = -1;
      onRoundClear();
    }

    /* 特效粒子 */
    for (var s = sparks.length - 1; s >= 0; s--) {
      var sp = sparks[s];
      sp.t += dt;
      sp.x += sp.vx * dt; sp.y += sp.vy * dt;
      sp.vy += 260 * dt;
      if (sp.t > sp.life) sparks.splice(s, 1);
    }
    for (var f = floaters.length - 1; f >= 0; f--) {
      var fl = floaters[f];
      fl.t += dt;
      fl.y -= 26 * dt;
      if (fl.t > fl.life) floaters.splice(f, 1);
    }
    if (toastT > 0 && st.time > toastT) { ui.toast.classList.remove("on"); toastT = 0; }

    /* 柱闪光衰减 */
    for (var pf = 0; pf < pegs.length; pf++) pegs[pf].flash = Math.max(0, pegs[pf].flash - dt * 2.4);
  }
  var pointerDown = false;

  /* =============== 渲染 =============== */
  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawRing(r, alpha) {
    var col = r.gold ? GOLD : RING_COLORS[r.color];
    var rr2 = r.r * (1 + r.pop * 0.16);
    var hole = rr2 * 0.52;
    var squash = 1 + Math.sin(r.wobble) * 0.05;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(r.x, r.y);
    ctx.rotate(Math.sin(r.wobble * 0.7) * 0.14 + r.spin * 0.3);
    /* 底影 */
    ctx.beginPath();
    ctx.ellipse(0, rr2 * 0.9, rr2 * 0.8, rr2 * 0.22, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(60,40,20,.10)";
    ctx.fill();
    /* 环体 */
    ctx.beginPath();
    ctx.ellipse(0, 0, rr2, rr2 * squash, 0, 0, Math.PI * 2);
    ctx.lineWidth = (rr2 - hole) * 0.86;
    var grd = null;
    if (isFinite(rr2) && rr2 > 1) {
      grd = ctx.createLinearGradient(0, -rr2, 0, rr2);
      grd.addColorStop(0, col.lite);
      grd.addColorStop(0.55, col.main);
      grd.addColorStop(1, col.deep);
    }
    ctx.strokeStyle = grd || col.main;
    ctx.stroke();
    /* 高光弧 */
    ctx.beginPath();
    ctx.ellipse(0, 0, rr2 - (rr2 - hole) * 0.32, rr2 * squash - (rr2 - hole) * 0.32, 0, Math.PI * 1.05, Math.PI * 1.75);
    ctx.lineWidth = (rr2 - hole) * 0.3;
    ctx.strokeStyle = "rgba(255,255,255,.55)";
    ctx.stroke();
    ctx.restore();
  }

  function render() {
    /* 背景 */
    if (!bgGrad) {
      bgGrad = ctx.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, "#f7e7cd");
      bgGrad.addColorStop(0.55, "#f2d9b8");
      bgGrad.addColorStop(1, "#eac79b");
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    var sh = LO.shell, tk = LO.tank;
    var cx = W / 2, pivotY = tk.y + tk.h / 2;
    ctx.save();
    ctx.translate(cx, pivotY);
    ctx.rotate(st.tiltP * 0.038);
    ctx.translate(-cx, -pivotY);

    /* 机身阴影 */
    ctx.beginPath();
    ctx.ellipse(cx, sh.y + sh.h - 6, sh.w * 0.52, 14, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(120,80,40,.16)";
    ctx.fill();

    /* 机身 */
    rr(sh.x, sh.y, sh.w, sh.h, sh.w * 0.13);
    var sg = ctx.createLinearGradient(0, sh.y, 0, sh.y + sh.h);
    sg.addColorStop(0, "#f7c184");
    sg.addColorStop(0.5, "#f2b06a");
    sg.addColorStop(1, "#e09048");
    ctx.fillStyle = sg;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(180,105,45,.5)";
    ctx.stroke();
    /* 机身高光 */
    rr(sh.x + 8, sh.y + 7, sh.w - 16, sh.h * 0.34, sh.w * 0.09);
    ctx.fillStyle = "rgba(255,255,255,.22)";
    ctx.fill();

    /* 水缸（玻璃） */
    var tr = Math.min(tk.w, tk.h) * 0.10;
    rr(tk.x, tk.y, tk.w, tk.h, tr);
    if (!waterGrad) {
      waterGrad = ctx.createLinearGradient(0, tk.y, 0, tk.y + tk.h);
      waterGrad.addColorStop(0, "rgba(190,230,235,.88)");
      waterGrad.addColorStop(0.6, "rgba(127,196,207,.92)");
      waterGrad.addColorStop(1, "rgba(78,147,168,.95)");
    }
    ctx.fillStyle = waterGrad;
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = "rgba(255,255,255,.55)";
    ctx.stroke();
    /* 水面高光带 */
    ctx.save();
    rr(tk.x, tk.y, tk.w, tk.h, tr);
    ctx.clip();
    ctx.beginPath();
    ctx.ellipse(tk.x + tk.w * 0.32, tk.y + tk.h * 0.14, tk.w * 0.3, tk.h * 0.05, -0.15, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,.30)";
    ctx.fill();

    /* 气泡（画在缸内 clip 里） */
    for (var b = 0; b < bubbles.length; b++) {
      var bb = bubbles[b];
      ctx.beginPath();
      ctx.arc(bb.x, bb.y, bb.r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,.42)";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(bb.x - bb.r * 0.3, bb.y - bb.r * 0.3, bb.r * 0.35, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,.6)";
      ctx.fill();
    }
    ctx.restore();

    /* 柱 */
    for (var p = 0; p < pegs.length; p++) {
      var peg = pegs[p];
      var col = peg.gold ? GOLD : (peg.color === null ? { main: "#c96f33", deep: "#a0522d", lite: "#e8944a" } : RING_COLORS[peg.color]);
      /* 柱身 */
      ctx.beginPath();
      ctx.moveTo(peg.x - LO.pegR, LO.floorY);
      ctx.lineTo(peg.x - LO.pegR * 0.55, peg.top + LO.pegR);
      ctx.arc(peg.x, peg.top + LO.pegR, LO.pegR * 0.55, Math.PI, 0);
      ctx.lineTo(peg.x + LO.pegR, LO.floorY);
      ctx.closePath();
      var pg = ctx.createLinearGradient(peg.x - LO.pegR, 0, peg.x + LO.pegR, 0);
      pg.addColorStop(0, col.deep);
      pg.addColorStop(0.5, col.main);
      pg.addColorStop(1, col.deep);
      ctx.fillStyle = pg;
      ctx.fill();
      /* 柱帽（色标球） */
      ctx.beginPath();
      ctx.arc(peg.x, peg.top, LO.pegR * 1.7, 0, Math.PI * 2);
      ctx.fillStyle = col.main;
      ctx.fill();
      if (peg.flash > 0) {
        ctx.beginPath();
        ctx.arc(peg.x, peg.top, LO.pegR * 1.7 + peg.flash * 10, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(255,255,255," + (peg.flash * 0.8).toFixed(2) + ")";
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
      /* 底座 */
      ctx.beginPath();
      ctx.ellipse(peg.x, LO.floorY, LO.pegR * 2.6, LO.pegR * 1.1, 0, 0, Math.PI * 2);
      ctx.fillStyle = col.deep;
      ctx.globalAlpha = 0.5;
      ctx.fill();
      ctx.globalAlpha = 1;
      /* 底座刻槽 */
      ctx.beginPath();
      ctx.ellipse(peg.x, LO.floorY - LO.R * 0.5, LO.pegR * 2.2, LO.pegR, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255,255,255,.35)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    /* 已套上的圈（先画，被柱后景遮一半无所谓，简单叠画） */
    for (var ri = 0; ri < rings.length; ri++) {
      if (rings[ri].state === "on") drawRing(rings[ri], 1);
    }
    /* 自由圈 */
    for (var ri2 = 0; ri2 < rings.length; ri2++) {
      if (rings[ri2].state === "free") drawRing(rings[ri2], 1);
    }

    /* 粒子 & 浮字 */
    for (var s = 0; s < sparks.length; s++) {
      var sp = sparks[s];
      ctx.globalAlpha = Math.max(0, 1 - sp.t / sp.life);
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
      ctx.fillStyle = sp.color;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = "center";
    for (var f = 0; f < floaters.length; f++) {
      var fl = floaters[f];
      ctx.globalAlpha = Math.max(0, 1 - fl.t / fl.life);
      ctx.font = "800 " + Math.round(LO.R * 0.62 + 4) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.fillStyle = fl.color;
      ctx.fillText(fl.txt, fl.x, fl.y);
    }
    ctx.globalAlpha = 1;

    /* 缸底刻度线 */
    ctx.beginPath();
    ctx.moveTo(tk.x + 6, LO.floorY);
    ctx.lineTo(tk.x + tk.w - 6, LO.floorY);
    ctx.strokeStyle = "rgba(255,255,255,.35)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore(); /* tilt */

    /* AUTO 模式准星提示（截图氛围） */
    if (IS_AUTO) {
      ctx.font = "800 12px sans-serif";
      ctx.fillStyle = "rgba(122,84,44,.6)";
      ctx.textAlign = "left";
      ctx.fillText("AUTO DEMO", 12, H - 12);
    }
  }

  /* =============== 主循环 =============== */
  var lastT = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    var now = t * 0.001;
    var dt = lastT ? Math.min(now - lastT, 0.05) : 0.016;
    lastT = now;
    if (!(dt > 0)) return;
    try {
      if (IS_AUTO) autoTick(dt);
      if (st.running || st.over) update(dt);
      else { /* 标题页：让圈缓缓浮沉当背景 */
        st.time += dt;
        st.pumpP = approach(st.pumpP, 0.35 + Math.sin(st.time * 0.8) * 0.3, dt, 2);
        for (var i = 0; i < rings.length; i++) {
          var r = rings[i];
          if (r.state !== "free") continue;
          r.wobble += dt;
          r.vy = approach(r.vy, Math.sin(st.time * 0.7 + r.wobble) * 26 - 4, dt, 2);
          r.y += r.vy * dt;
          var restY = LO.floorY - r.r * 0.72;
          if (r.y > restY) r.y = restY;
          if (r.y < LO.tank.y + LO.tank.h * 0.2) r.y = LO.tank.y + LO.tank.h * 0.2;
        }
        for (var b = 0; b < 1; b++) if (Math.random() < 0.3) bubbles.push({ x: LO.tank.x + 8 + Math.random() * (LO.tank.w - 16), y: LO.floorY, r: 1.5 + Math.random() * 3, vy: -(14 + Math.random() * 24), ph: Math.random() * 6.28 });
        for (var b2 = bubbles.length - 1; b2 >= 0; b2--) {
          bubbles[b2].y += bubbles[b2].vy * dt;
          if (bubbles[b2].y < LO.tank.y + 8) bubbles.splice(b2, 1);
        }
      }
      render();
    } catch (e) { /* 单帧异常不中断循环 */ }
  }

  /* =============== 输入 =============== */
  function bindInput() {
    cv.addEventListener("pointerdown", function (e) {
      pointerDown = true;
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
      setPump(true);
      pointerTilt(e.clientX);
      e.preventDefault();
    });
    cv.addEventListener("pointermove", function (e) {
      pointerTilt(e.clientX); /* 悬停也能微调方向 */
    });
    cv.addEventListener("pointerleave", function () {
      if (!pointerDown) st.tiltTarget = 0;
    });
    var upHandler = function () {
      pointerDown = false;
      setPump(false);
    };
    cv.addEventListener("pointerup", upHandler);
    cv.addEventListener("pointercancel", upHandler);

    ui.pumpBtn.addEventListener("pointerdown", function (e) {
      try { ui.pumpBtn.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
      setPump(true);
      e.preventDefault();
    });
    ui.pumpBtn.addEventListener("pointerup", function () { setPump(false); });
    ui.pumpBtn.addEventListener("pointercancel", function () { setPump(false); });

    window.addEventListener("keydown", function (e) {
      if (e.code === "Space") { setPump(true); e.preventDefault(); }
      if (e.code === "ArrowLeft") { st.keysTilt = -1; e.preventDefault(); }
      if (e.code === "ArrowRight") { st.keysTilt = 1; e.preventDefault(); }
    });
    window.addEventListener("keyup", function (e) {
      if (e.code === "Space") setPump(false);
      if (e.code === "ArrowLeft" && st.keysTilt < 0) st.keysTilt = 0;
      if (e.code === "ArrowRight" && st.keysTilt > 0) st.keysTilt = 0;
    });

    ui.btnMute.addEventListener("click", toggleMute);
    ui.btnStart.addEventListener("click", function () { ensureAC(); startGame(); });
    ui.btnAgain.addEventListener("click", startGame);
    ui.btnNext.addEventListener("click", function () {
      loadRound(st.round + 1);
      st.running = true;
      hideOverlays();
    });
    ui.btnReplay.addEventListener("click", function () {
      st.score = st.roundStartScore || 0;
      loadRound(st.round);
      st.running = true;
      hideOverlays();
    });
    window.addEventListener("resize", layout);
  }

  /* =============== AUTO 演示 =============== */
  var autoNext = 1.0;
  function autoTick(dt) {
    autoNext -= dt;
    if (autoNext <= 0) {
      if (st.pumpHeld) {
        setPump(false);
        autoNext = 1.4;
      } else {
        setPump(true);
        autoNext = 0.9;
      }
    }
    st.tiltTarget = Math.sin(st.time * 0.6) * 0.55;
  }

  /* =============== 启动 =============== */
  layout();
  loadRound(0);
  st.running = false;
  bindInput();
  requestAnimationFrame(frame);

  if (IS_AUTO) {
    startGame();
    st.tiltTarget = 0.4;
  }

  /* 测试钩子（无头 harness 用） */
  window.__AQUA = {
    step: function (dt) { update(dt); },
    render: render,
    state: function () { return { rings: rings, pegs: pegs, st: st, LO: LO, ROUNDS: ROUNDS, PUMP_STARS: PUMP_STARS, BUBBLES: bubbles }; },
    pump: setPump,
    tilt: function (v) { st.tiltTarget = clamp(v, -1, 1); },
    loadRound: loadRound,
    start: startGame,
    layout: layout
  };
})();
