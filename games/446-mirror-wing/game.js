/* 对影 · Mirror Wing —— 446
   折一只纸飞机掠过黄昏纸海：按住俯冲、松手滑翔；
   点「对折」沿水面折痕镜像瞬移进倒影世界——
   天上是实影，水里是虚影，两条路轮流是活路。
   零依赖零外链，file:// 直开。 */
(function () {
  "use strict";

  /* =============== 基础 =============== */
  var cv = document.getElementById("cv");
  var ctx = cv.getContext("2d");
  if (!ctx) return;

  var $ = function (id) { return document.getElementById(id); };
  var ui = {
    scoreV: $("scoreV"), bestV: $("bestV"), starV: $("starV"),
    btnMute: $("btnMute"), mWave: $("mWave"), mLine: $("mLine"),
    flipBtn: $("flipBtn"), energyFill: $("energyFill"),
    ovTitle: $("ovTitle"), ovEnd: $("ovEnd"),
    endScore: $("endScore"), endStars: $("endStars"), endNote: $("endNote"),
    btnStart: $("btnStart"), btnAgain: $("btnAgain"), toast: $("toast"),
    planes: [$("pc0"), $("pc1"), $("pc2")], pc1st: $("pc1st"), pc2st: $("pc2st")
  };

  var IS_AUTO = /[?&]auto=1/.test(location.search);
  if (IS_AUTO) document.documentElement.classList.add("autoshot");
  var seedMatch = location.search.match(/[?&]seed=(\d+)/);
  var BASE_SEED = seedMatch ? (parseInt(seedMatch[1], 10) >>> 0) : 20261128;

  /* =============== 存储 =============== */
  var LS_BEST = "mw_best", LS_PAPERS = "mw_papers", LS_MUTE = "mw_muted", LS_PLANE = "mw_plane";
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 忽略 */ } }

  /* =============== 折法（机型） =============== */
  var PLANES = [
    { name: "平头折", dive: 175, glide: 135, flipCost: 40, need: 0 },
    { name: "尖头折", dive: 205, glide: 158, flipCost: 46, need: 80 },
    { name: "燕尾折", dive: 175, glide: 135, flipCost: 28, need: 200 }
  ];

  /* 三星线（机器人标定：70s 长航均值 ~2300，t3=好手×0.85 t2=×0.58 t1=×0.34） */
  var THRESH = [780, 1350, 2000];

  /* =============== 工具 =============== */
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
  var W = 0, H = 0, dpr = 1, SC = 1;
  var BAND = { top: 100, crease: 400, bot: 700 };
  var st = {
    running: false, over: false, time: 0, dist: 0,
    score: 0, starPts: 0, stars: 0, streak: 0,
    energy: 100, layer: 0, held: false, grace: 0,
    crashT: 0, endShown: false, wave: 0, seed: BASE_SEED,
    planeIdx: 0, bot: false, lastUnlock: -1
  };
  var pl = { x: 120, y: 400, vy: 0, r: 13 };
  var best = parseInt(lsGet(LS_BEST) || "0", 10) || 0;
  var papers = parseInt(lsGet(LS_PAPERS) || "0", 10) || 0;
  try { st.planeIdx = clamp(parseInt(lsGet(LS_PLANE) || "0", 10) || 0, 0, PLANES.length - 1); } catch (e) { st.planeIdx = 0; }
  if (PLANES[st.planeIdx].need > papers) st.planeIdx = 0;

  var obstacles = [], starsArr = [], sparks = [], floaters = [], scraps = [];
  var foldFx = 0, foldFrom = 0, foldTo = 0;
  var skyGrad = null, waterGrad = null, sunGrad = null;
  var ridgePh = [];
  {
    var rr = mulberry32(9137);
    for (var ri = 0; ri < 3; ri++) ridgePh.push({ p1: rr() * 6.28, p2: rr() * 6.28, p3: rr() * 6.28, f1: 0.0016 + rr() * 0.0012, f2: 0.004 + rr() * 0.003, f3: 0.011 + rr() * 0.008 });
  }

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

    SC = clamp(Math.min(H / 844, W / 640) * 1.25, 0.72, 1.5);
    BAND.top = 96 * SC + 12;
    BAND.crease = H * 0.52;
    BAND.bot = H - 118 * SC;
    pl.x = W * 0.30;
    pl.r = 13 * SC;
    pl.y = clamp(pl.y, BAND.top, BAND.bot);

    skyGrad = null; waterGrad = null; sunGrad = null;
  }

  /* 障碍带盖到上下边界：贴顶/贴底悬停不是安全区（防白嫖走廊） */
  function bandOf(layer) { return layer === 0 ? { a: BAND.top - 6 * SC, b: BAND.crease - 74 * SC } : { a: BAND.crease + 74 * SC, b: BAND.bot + 6 * SC }; }

  /* =============== 生成（种子确定，可复盘） =============== */
  var SKY_TYPES = ["pagoda", "crane", "cloud"];
  var WAT_TYPES = ["koi", "pagodaR", "lotus"];
  function spawnWave() {
    st.wave++;
    var rnd = mulberry32(st.seed + st.wave * 977);
    var d = st.dist;
    /* 纸墙：整层贯通 + 随机缺口（贴边悬停不是安全区；对面层整面可穿） */
    var wallOK = true;
    for (var wk = 0; wk < obstacles.length; wk++) {
      if (obstacles[wk].type === "wall" && obstacles[wk].x > W - 480 * SC) { wallOK = false; break; }
    }
    var wantWall = wallOK && rnd() < Math.min(0.10 + d * 0.0006, 0.30);
    if (wantWall) {
      var wl = rnd() < 0.5 ? 0 : 1;
      var wb = bandOf(wl);
      var gapH = 178 * SC;
      var gy = wb.a + gapH / 2 + 20 * SC + rnd() * Math.max(10, (wb.b - wb.a) - gapH - 40 * SC);
      obstacles.push({
        x: W + 70 * SC, layer: wl, type: "wall", w: 20 * SC,
        gapY: gy, gapH: gapH, bandA: wb.a, bandB: wb.b, ph: rnd() * 6.28, cr: 0
      });
      var ns = 1 + (rnd() < 0.5 ? 1 : 0);
      for (var ws = 0; ws < ns; ws++) {
        starsArr.push({ x: W + 70 * SC + (58 + ws * 44) * SC, y: gy + (ws ? 20 * SC : -20 * SC), layer: wl, got: false, missed: false, ph: rnd() * 6.28 });
      }
      return;
    }
    var nObs = 1 + (rnd() < Math.min(0.16 + d * 0.0004, 0.5) ? 1 : 0);
    var watBias = 0.40 + Math.min(d * 0.0002, 0.16);
    for (var i = 0; i < nObs; i++) {
      var layer = rnd() < (1 - watBias) ? 0 : 1;
      var types = layer === 0 ? SKY_TYPES : WAT_TYPES;
      var type = types[Math.floor(rnd() * types.length)];
      var cr = { pagoda: 42, crane: 27, cloud: 34, koi: 27, pagodaR: 38, lotus: 30 }[type] * SC;
      var band = bandOf(layer);
      var x = W + 70 * SC + (i === 1 ? (70 + rnd() * 170) * SC : 0);
      var y = 0, guard = 0, ok = false;
      while (!ok && guard < 24) {
        guard++;
        y = band.a + cr + rnd() * Math.max(10, (band.b - band.a) - cr * 2);
        ok = true;
        for (var k = 0; k < obstacles.length; k++) {
          var o = obstacles[k];
          if (o.layer === layer && Math.abs(o.x - x) < (o.cr + cr) * 2.2 && Math.abs(o.y - y) < o.cr + cr + 56 * SC) { ok = false; break; }
        }
      }
      obstacles.push({ x: x, y: y, layer: layer, type: type, cr: cr, solid: true, ph: rnd() * 6.28, dead: false });
    }
    /* 星屑带 */
    var nStar = 2 + Math.floor(rnd() * 3);
    var arcPh = rnd() * 6.28;
    for (var s = 0; s < nStar; s++) {
      var sl = rnd() < 0.62 ? 0 : 1;
      var sb = bandOf(sl);
      var sx = W + 90 * SC + s * (46 + rnd() * 44) * SC;
      var sy = sb.a + 20 * SC + (sb.b - sb.a - 40 * SC) * (0.5 + 0.42 * Math.sin(arcPh + s * 0.9));
      /* 别把星塞进实影障碍里 */
      for (var c = 0; c < 3; c++) {
        var clash = false;
        for (var k2 = 0; k2 < obstacles.length; k2++) {
          var o2 = obstacles[k2];
          if (o2.layer === sl && Math.abs(o2.x - sx) < o2.cr + 42 * SC && Math.abs(o2.y - sy) < o2.cr + 34 * SC) { clash = true; break; }
        }
        if (!clash) break;
        sy = sb.a + 20 * SC + rnd() * Math.max(10, (sb.b - sb.a) - 40 * SC);
      }
      starsArr.push({ x: sx, y: sy, layer: sl, got: false, missed: false, ph: rnd() * 6.28 });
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
  function sfxStar(si) { var f = PENTA[Math.min(si, PENTA.length - 1)]; tone(f, 0.4, "triangle", 0.13); tone(f * 2, 0.22, "sine", 0.05); }
  function sfxFlip() { tone(620, 0.22, "sine", 0.09, 180); tone(310, 0.16, "triangle", 0.05, 130); }
  function sfxDeny() { tone(150, 0.12, "square", 0.05, 120); }
  function sfxCrash() { tone(110, 0.28, "sawtooth", 0.1, 40); tone(70, 0.4, "sine", 0.08, 30); }
  function sfxUnlock() { tone(PENTA[0], 0.3, "triangle", 0.11); setTimeout(function () { tone(PENTA[2], 0.3, "triangle", 0.11); }, 100); setTimeout(function () { tone(PENTA[4], 0.45, "triangle", 0.12); }, 200); }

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
    if (ui.scoreV) ui.scoreV.innerHTML = st.score + "<em>分</em>";
    if (ui.bestV) ui.bestV.textContent = "最佳 " + best;
    if (ui.starV) ui.starV.textContent = st.stars;
    if (ui.energyFill) {
      var pc = clamp(st.energy, 0, 100);
      ui.energyFill.style.height = pc + "%";
      ui.energyFill.classList.toggle("low", pc < 32);
    }
    if (ui.flipBtn) ui.flipBtn.classList.toggle("cant", st.energy < PLANES[st.planeIdx].flipCost);
  }
  var toastT = 0;
  function toast(msg) {
    if (!ui.toast) return;
    ui.toast.textContent = msg;
    ui.toast.classList.add("on");
    toastT = st.time + 1.5;
  }

  /* =============== 效果 =============== */
  function addSpark(x, y, color, n, spread) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, v = (spread || 120) * (0.4 + Math.random() * 0.6);
      sparks.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.3, t: 0, color: color, r: 1.5 + Math.random() * 2.5 });
    }
  }
  function addScraps(x, y, n) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 160;
      scraps.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 8, s: 3 + Math.random() * 6, t: 0, life: 1.1 + Math.random() * 0.5, warm: Math.random() < 0.35 });
    }
  }
  function addFloater(x, y, txt, color) {
    floaters.push({ x: x, y: y, txt: txt, color: color || "#fff8ec", t: 0, life: 1.0 });
  }

  /* =============== 输入动作 =============== */
  function setHeld(on) {
    st.held = !!on;
    if (on) ensureAC();
  }
  function doFlip() {
    if (!st.running || st.over) return false;
    var cost = PLANES[st.planeIdx].flipCost;
    if (st.energy < cost) {
      sfxDeny();
      toast("折痕不够 · 拾星屑回折痕");
      if (ui.flipBtn) { ui.flipBtn.classList.remove("shake"); void ui.flipBtn.offsetWidth; ui.flipBtn.classList.add("shake"); }
      return false;
    }
    st.energy -= cost;
    foldFrom = pl.y;
    pl.y = clamp(2 * BAND.crease - pl.y, BAND.top + 10, BAND.bot - 10);
    pl.vy *= -0.45;
    st.layer ^= 1;
    st.grace = 0.42;
    foldTo = pl.y;
    foldFx = 1;
    sfxFlip();
    addSpark(pl.x, pl.y, "#e8b85a", 8, 130);
    updateHUD();
    return true;
  }

  /* =============== 机器人（标定 + auto 演示） =============== */
  function solidAhead(x0, x1, layer, y0, y1) {
    for (var i = 0; i < obstacles.length; i++) {
      var o = obstacles[i];
      if (o.layer !== layer) continue;
      if (o.x > x0 && o.x < x1 && o.y > y0 - o.cr && o.y < y1 + o.cr) return o;
    }
    return null;
  }
  function botThink() {
    var look = 380 * SC;
    var px = pl.x, py = pl.y;
    /* 纸墙优先：整层贯通，必须穿缺口（或对折换层） */
    var wall = null, wd = 1e9;
    for (var wi = 0; wi < obstacles.length; wi++) {
      var wo = obstacles[wi];
      if (wo.type !== "wall" || wo.layer !== st.layer || wo.x < px - 10) continue;
      var wdd = wo.x - px;
      if (wdd < 520 * SC && wdd < wd) { wd = wdd; wall = wo; }
    }
    if (wall) {
      var gy = wall.gapY;
      var inGap = Math.abs(py - gy) < wall.gapH / 2 - 26 * SC;
      if (!inGap && wd < 130 * SC && st.energy > PLANES[st.planeIdx].flipCost + 6) {
        var mwy = 2 * BAND.crease - py;
        var wallOther = null;
        for (var wj = 0; wj < obstacles.length; wj++) {
          var wo2 = obstacles[wj];
          if (wo2.type === "wall" && wo2.layer === (st.layer ^ 1) && Math.abs(wo2.x - wall.x) < 200 * SC) { wallOther = wo2; break; }
        }
        var mirrorClear = !wallOther || Math.abs(wallOther.gapY - mwy) < wallOther.gapH / 2 - 26 * SC;
        if (mirrorClear) return { held: false, flip: true };
      }
      return { held: py < gy - 6 * SC, flip: false };
    }
    var threat = null, thd = 1e9;
    for (var i = 0; i < obstacles.length; i++) {
      var o = obstacles[i];
      if (o.layer !== st.layer || o.x < px - 16 || o.x > px + look) continue;
      var dd = o.x - px;
      if (Math.abs(o.y - py) < o.cr + pl.r + 60 * SC && dd < thd) { thd = dd; threat = o; }
    }
    if (threat) {
      /* 障碍在飞机上方 → 往下逃（俯冲）；在下方 → 往上逃（滑翔） */
      var fleeDown = threat.y < py;
      /* 逃跑方向被另一坨挡住时考虑对折 */
      var myBand = bandOf(st.layer);
      var blocked = solidAhead(px - 10, px + 220 * SC, st.layer,
        fleeDown ? py : Math.max(myBand.a, py - 170 * SC),
        fleeDown ? Math.min(myBand.b, py + 170 * SC) : py);
      if (blocked && st.energy > PLANES[st.planeIdx].flipCost + 6) {
        var my = 2 * BAND.crease - py;
        var otherSafe = !solidAhead(px - 10, px + 260 * SC, st.layer ^ 1, my - 70 * SC, my + 70 * SC);
        if (otherSafe) return { held: false, flip: true };
      }
      return { held: fleeDown, flip: false };
    }
    /* 追最近的同层星 */
    var tgt = null, tdist = 1e9;
    for (var s = 0; s < starsArr.length; s++) {
      var t = starsArr[s];
      if (t.got || t.layer !== st.layer || t.x < px || t.x > px + look * 1.5) continue;
      var td = t.x - px;
      if (td < tdist) { tdist = td; tgt = t; }
    }
    var ty = tgt ? tgt.y : BAND.crease + (st.layer === 0 ? -70 * SC : 70 * SC);
    return { held: py < ty - 8 * SC, flip: false };
  }

  /* =============== 流程 =============== */
  function hideOverlays() {
    ui.ovTitle.classList.remove("show");
    ui.ovEnd.classList.remove("show");
  }
  function refreshPlaneChips() {
    for (var i = 0; i < PLANES.length; i++) {
      var el = ui.planes[i];
      if (!el) continue;
      var locked = papers < PLANES[i].need;
      el.classList.toggle("lock", locked);
      el.classList.toggle("sel", i === st.planeIdx);
      if (locked) {
        var stEl = el.querySelector(".st");
        if (stEl) stEl.textContent = "拾 " + PLANES[i].need + " 星解锁";
      } else {
        var stEl2 = el.querySelector(".st");
        if (stEl2 && i === 1) stEl2.textContent = "更快 · 折更贵";
        if (stEl2 && i === 2) stEl2.textContent = "折更省";
      }
    }
  }
  function startGame() {
    st.running = true; st.over = false; st.endShown = false;
    st.dist = 0; st.score = 0; st.starPts = 0; st.stars = 0; st.streak = 0;
    st.energy = 100; st.layer = 0; st.grace = 0; st.crashT = 0;
    st.wave = 0; st.seed = BASE_SEED; st.lastUnlock = -1;
    st.spawnT = 0.7;
    pl.y = BAND.crease - 40 * SC; pl.vy = 0;
    obstacles = []; starsArr = []; sparks = []; floaters = []; scraps = [];
    foldFx = 0;
    hideOverlays();
    refreshPlaneChips();
    updateHUD();
  }
  function crash() {
    if (st.over) return;
    st.over = true;
    st.crashT = 0;
    st.held = false;
    addScraps(pl.x, pl.y, 14);
    addSpark(pl.x, pl.y, "#c4553b", 10, 160);
    sfxCrash();
    if (st.score > best) { best = st.score; lsSet(LS_BEST, String(best)); }
    papers += st.stars;
    lsSet(LS_PAPERS, String(papers));
    updateHUD();
  }
  function ratingOf(score) {
    if (score >= THRESH[2]) return 3;
    if (score >= THRESH[1]) return 2;
    if (score >= THRESH[0]) return 1;
    return 0;
  }
  function showEnd() {
    st.endShown = true;
    var unlocked = -1;
    for (var i = 0; i < PLANES.length; i++) {
      if (papers >= PLANES[i].need && PLANES[i].need > 0 && st.lastUnlock < i) { unlocked = i; st.lastUnlock = i; }
    }
    /* 用存档累计值判断解锁（跨局生效） */
    unlocked = -1;
    for (var j = 0; j < PLANES.length; j++) {
      if (PLANES[j].need > 0 && papers >= PLANES[j].need && parseInt(lsGet(LS_PLANE + "_seen" + j) || "0", 10) === 0) {
        lsSet(LS_PLANE + "_seen" + j, "1");
        unlocked = j;
      }
    }
    var stars = ratingOf(st.score);
    if (ui.endScore) ui.endScore.textContent = st.score;
    var els = ui.endStars ? ui.endStars.children : [];
    for (var s = 0; s < els.length; s++) els[s].className = s < stars ? "on" : "";
    if (ui.endNote) {
      ui.endNote.textContent = "滑了 " + Math.floor(st.dist / 10) + " 米 · 拾星 " + st.stars +
        " · " + (st.score >= best ? "新纪录！" : "最佳 " + best) +
        (unlocked >= 0 ? " · 解锁新折法「" + PLANES[unlocked].name + "」" : "");
    }
    if (unlocked >= 0) { toast("解锁新折法「" + PLANES[unlocked].name + "」"); sfxUnlock(); }
    refreshPlaneChips();
    ui.ovEnd.classList.add("show");
  }

  /* =============== 更新 =============== */
  function update(dt) {
    st.time += dt;

    /* 特效永远跑 */
    for (var s = sparks.length - 1; s >= 0; s--) {
      var sp = sparks[s];
      sp.t += dt; sp.x += sp.vx * dt; sp.y += sp.vy * dt;
      if (sp.t > sp.life) sparks.splice(s, 1);
    }
    for (var f = floaters.length - 1; f >= 0; f--) {
      var fl = floaters[f];
      fl.t += dt; fl.y -= 26 * dt;
      if (fl.t > fl.life) floaters.splice(f, 1);
    }
    for (var q = scraps.length - 1; q >= 0; q--) {
      var sc = scraps[q];
      sc.t += dt; sc.x += sc.vx * dt; sc.y += sc.vy * dt;
      sc.vy += 300 * dt; sc.rot += sc.vr * dt;
      if (sc.t > sc.life) scraps.splice(q, 1);
    }
    foldFx = Math.max(0, foldFx - dt * 3.4);
    if (toastT > 0 && st.time > toastT) { ui.toast.classList.remove("on"); toastT = 0; }

    if (st.over) {
      st.crashT += dt;
      if (st.crashT > 0.9 && !st.endShown) showEnd();
      return;
    }
    if (!st.running) {
      /* 标题页：纸飞机缓缓浮沉当背景 */
      pl.y = BAND.crease - 40 * SC + Math.sin(st.time * 0.9) * 26 * SC;
      pl.vy = Math.cos(st.time * 0.9) * 24 * SC;
      st.dist += 55 * SC * dt;
      driftWorld(55 * SC * dt, dt);
      return;
    }

    /* 机器人接管（auto 演示 / 标定） */
    if (st.bot) {
      var cmd = botThink();
      setHeld(cmd.held);
      if (cmd.flip) doFlip();
    }

    /* 速度弧线：越飞越快 */
    var v = (235 + Math.min(st.dist * 0.020, 205)) * SC;
    st.dist += v * dt;

    /* 俯仰：按住低头俯冲，松手抬头滑翔（连续插值，无跳变） */
    var P = PLANES[st.planeIdx];
    var tv = st.held ? P.dive * SC : -P.glide * SC;
    pl.vy = approach(pl.vy, tv, dt, 3.2);
    pl.y += pl.vy * dt;
    if (pl.y < BAND.top) { pl.y = BAND.top; if (pl.vy < 0) pl.vy = Math.abs(pl.vy) * 0.3; }
    if (pl.y > BAND.bot) { pl.y = BAND.bot; if (pl.vy > 0) pl.vy = -Math.abs(pl.vy) * 0.3; }

    /* 折痕（能量）回复 */
    st.energy = Math.min(100, st.energy + 3.2 * dt);
    st.grace = Math.max(0, st.grace - dt);

    /* 生成波 */
    st.spawnT -= dt;
    if (st.spawnT <= 0) {
      spawnWave();
      st.spawnT = clamp(1.85 - st.dist * 0.00045, 1.1, 1.85);
    }

    /* 世界移动 + 碰撞 + 拾星 */
    var hit = driftWorld(v * dt, dt);
    if (hit) { crash(); return; }

    /* 计分 */
    st.score = Math.floor(st.dist / 12) + st.starPts;
    updateHUD();
  }

  /* 世界推进；返回 true = 撞了 */
  function driftWorld(dx, dt) {
    for (var i = obstacles.length - 1; i >= 0; i--) {
      var o = obstacles[i];
      o.x -= dx;
      o.ph += dt;
      if (o.x < -120 * SC) { obstacles.splice(i, 1); continue; }
    }
    for (var k = starsArr.length - 1; k >= 0; k--) {
      var t = starsArr[k];
      t.x -= dx;
      t.ph += dt;
      if (t.x < -60) { starsArr.splice(k, 1); continue; }
      if (t.got || t.layer !== st.layer) continue; /* 拾星必须同层：水里的星要对折过去拿 */
      if (!t.missed && t.x < pl.x - 60 * SC) {
        t.missed = true;
        if (st.streak > 0) { st.streak = 0; }
        continue;
      }
      var ddx = t.x - pl.x, ddy = t.y - pl.y;
      if (ddx * ddx + ddy * ddy < (30 * SC) * (30 * SC)) {
        t.got = true;
        st.stars++;
        st.streak++;
        var pts = 15 + 5 * Math.min(st.streak - 1, 6);
        st.starPts += pts;
        st.energy = Math.min(100, st.energy + 9);
        addSpark(t.x, t.y, "#c4553b", 7, 110);
        addFloater(t.x, t.y - 14 * SC, "+" + pts, "#c4553b");
        sfxStar(st.streak - 1);
        starsArr.splice(k, 1);
      }
    }
    /* 碰撞：只判本层实影；对折后的宽限帧不算 */
    if (st.grace > 0 || !st.running || st.over) return false;
    var hitR = pl.r * 0.92;
    for (var j = 0; j < obstacles.length; j++) {
      var o2 = obstacles[j];
      if (o2.layer !== st.layer) continue;
      var ax = o2.x - pl.x;
      if (o2.type === "wall") {
        if (Math.abs(ax) < o2.w / 2 + hitR * 0.9) {
          var insideGap = Math.abs(pl.y - o2.gapY) < o2.gapH / 2 - pl.r * 0.55;
          if (!insideGap) return true;
        }
        continue;
      }
      var ay = o2.y - pl.y;
      var rr2 = o2.cr * 0.82 + hitR;
      if (ax * ax + ay * ay < rr2 * rr2) return true;
    }
    return false;
  }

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
  function ridgeY(wx, L) {
    return L.base +
      Math.sin(wx * L.f1 + L.p1) * L.a1 +
      Math.sin(wx * L.f2 + L.p2) * L.a2 +
      Math.sin(wx * L.f3 + L.p3) * L.a3;
  }
  function ridgePts(par, base, a1, a2, L) {
    var pts = [], step = 26;
    for (var x = -step; x <= W + step; x += step) {
      pts.push([x, ridgeY(st.dist * par + x + L.p1 * 40, {
        base: base, a1: a1, a2: a2, a3: a1 * 0.3,
        f1: L.f1, f2: L.f2, f3: L.f3, p1: L.p1, p2: L.p2, p3: L.p3
      })]);
    }
    return pts;
  }
  function drawRidge(par, base, a1, a2, L, color, edge, flip) {
    var pts = ridgePts(par, base, a1, a2, L);
    ctx.beginPath();
    for (var i = 0; i < pts.length; i++) {
      var y = flip ? 2 * BAND.crease - pts[i][1] : pts[i][1];
      if (i === 0) ctx.moveTo(pts[i][0], y); else ctx.lineTo(pts[i][0], y);
    }
    var fillTo = flip ? H + 4 : BAND.crease; /* 实景山到水线为止，不许淌进水里 */
    ctx.lineTo(W + 26, fillTo);
    ctx.lineTo(-26, fillTo);
    ctx.closePath();
    if (flip) ctx.globalAlpha = 0.55; /* 倒影半透，露出水色 */
    ctx.fillStyle = color;
    ctx.fill();
    ctx.globalAlpha = 1;
    /* 纸的厚度边 */
    ctx.beginPath();
    for (var j = 0; j < pts.length; j++) {
      var y2 = flip ? 2 * BAND.crease - pts[j][1] : pts[j][1];
      if (j === 0) ctx.moveTo(pts[j][0], y2); else ctx.lineTo(pts[j][0], y2);
    }
    ctx.strokeStyle = edge;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  /* 障碍剪影路径（局部坐标，r 尺度） */
  function obsPath(type, r) {
    ctx.beginPath();
    if (type === "pagoda") {
      ctx.moveTo(-r, r * 0.9);
      ctx.lineTo(-r * 0.55, r * 0.1);
      ctx.lineTo(-r * 0.8, r * 0.1);
      ctx.lineTo(-r * 0.38, -r * 0.5);
      ctx.lineTo(-r * 0.62, -r * 0.5);
      ctx.lineTo(0, -r);
      ctx.lineTo(r * 0.62, -r * 0.5);
      ctx.lineTo(r * 0.38, -r * 0.5);
      ctx.lineTo(r * 0.8, r * 0.1);
      ctx.lineTo(r * 0.55, r * 0.1);
      ctx.lineTo(r, r * 0.9);
      ctx.closePath();
    } else if (type === "crane") {
      ctx.moveTo(-r, -r * 0.1);
      ctx.quadraticCurveTo(-r * 0.2, -r * 0.75, r * 0.7, -r * 0.35);
      ctx.quadraticCurveTo(r * 0.2, -r * 0.05, r, r * 0.3);
      ctx.quadraticCurveTo(r * 0.1, r * 0.15, -r * 0.35, r * 0.4);
      ctx.quadraticCurveTo(-r * 0.55, r * 0.1, -r, -r * 0.1);
      ctx.closePath();
    } else if (type === "cloud") {
      /* 云 = 三团纸 + 底座（分开画才有「剪纸叠层」感，合一个 path 会 fill 成怪形） */
      ctx.moveTo(-r * 0.9, r * 0.5);
      ctx.lineTo(r * 0.9, r * 0.5);
      ctx.lineTo(r * 0.9, r * 0.05);
      ctx.lineTo(-r * 0.9, r * 0.05);
      ctx.closePath();
    } else if (type === "koi") {
      ctx.ellipse(0, 0, r, r * 0.45, 0, 0, 6.283);
      ctx.moveTo(r * 0.8, 0);
      ctx.lineTo(r * 1.35, -r * 0.45);
      ctx.lineTo(r * 1.3, 0);
      ctx.lineTo(r * 1.35, r * 0.45);
      ctx.closePath();
    } else if (type === "pagodaR") {
      ctx.moveTo(-r, -r * 0.9);
      ctx.lineTo(-r * 0.55, -r * 0.1);
      ctx.lineTo(-r * 0.8, -r * 0.1);
      ctx.lineTo(-r * 0.38, r * 0.5);
      ctx.lineTo(-r * 0.62, r * 0.5);
      ctx.lineTo(0, r);
      ctx.lineTo(r * 0.62, r * 0.5);
      ctx.lineTo(r * 0.38, r * 0.5);
      ctx.lineTo(r * 0.8, -r * 0.1);
      ctx.lineTo(r * 0.55, -r * 0.1);
      ctx.lineTo(r, -r * 0.9);
      ctx.closePath();
    } else { /* lotus */
      ctx.moveTo(-r, r * 0.5);
      ctx.quadraticCurveTo(-r * 0.5, -r * 0.9, 0, r * 0.3);
      ctx.quadraticCurveTo(r * 0.5, -r * 0.9, r, r * 0.5);
      ctx.quadraticCurveTo(0, r * 0.9, -r, r * 0.5);
      ctx.closePath();
    }
  }
  function drawWallStrips(x, w, bandA, bandB, gapY, gapH, layer, mode) {
    var segs = [[bandA - 22 * SC, gapY - gapH / 2], [gapY + gapH / 2, bandB + 22 * SC]];
    for (var i = 0; i < segs.length; i++) {
      var y0 = segs[i][0], y1 = segs[i][1];
      if (y1 - y0 < 4) continue;
      ctx.beginPath();
      /* 纸边锯齿（撕纸边） */
      ctx.moveTo(x - w / 2, y0);
      ctx.lineTo(x + w / 2, y0);
      ctx.lineTo(x + w / 2 + 5 * SC, y0 + 7 * SC);
      ctx.lineTo(x + w / 2 - 3 * SC, y0 + 15 * SC);
      ctx.lineTo(x + w / 2 + 4 * SC, y0 + 24 * SC);
      ctx.lineTo(x + w / 2, y1 - 6 * SC);
      ctx.lineTo(x + w / 2, y1);
      ctx.lineTo(x - w / 2, y1);
      ctx.closePath();
      if (mode === "solid") {
        ctx.fillStyle = layer === 0 ? "#c98d5f" : "#6b4a34";
        ctx.fill();
        ctx.strokeStyle = "rgba(90,66,50,.75)";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.globalAlpha = 0.3;
        ctx.strokeStyle = "rgba(255,255,255,.8)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x - w / 2 + 3 * SC, y0 + 4 * SC);
        ctx.lineTo(x - w / 2 + 3 * SC, y1 - 4 * SC);
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else {
        ctx.globalAlpha = 0.16;
        ctx.strokeStyle = "#5a4232";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  }
  function drawObstacle(o, mode) {
    if (o.type === "wall") {
      if (mode === "solid") {
        drawWallStrips(o.x, o.w, o.bandA, o.bandB, o.gapY, o.gapH, o.layer, "solid");
      } else {
        var c = 2 * BAND.crease;
        drawWallStrips(o.x, o.w, c - o.bandB, c - o.bandA, c - o.gapY, o.gapH, o.layer, "ghost");
      }
      return;
    }
    ctx.save();
    ctx.translate(o.x, o.y + (mode === "solid" ? Math.sin(o.ph * 1.3) * 4 * SC : 0));
    if (mode === "solid") {
      if (o.layer === 0) {
        ctx.fillStyle = o.type === "crane" ? "#fff8ec" : (o.type === "cloud" ? "#fbeed6" : "#c98d5f");
      } else {
        ctx.fillStyle = o.type === "koi" ? "#8a5a3a" : "#6b4a34";
      }
      obsPath(o.type, o.cr);
      ctx.fill();
      ctx.strokeStyle = "rgba(90,66,50,.75)";
      ctx.lineWidth = 2;
      ctx.stroke();
      /* 云：三团纸叠在底座上（剪纸叠层） */
      if (o.type === "cloud") {
        var puffs = [[-o.cr * 0.45, -o.cr * 0.05, o.cr * 0.42], [o.cr * 0.05, -o.cr * 0.32, o.cr * 0.5], [o.cr * 0.52, -o.cr * 0.02, o.cr * 0.36]];
        for (var ci = 0; ci < puffs.length; ci++) {
          ctx.beginPath();
          ctx.arc(puffs[ci][0], puffs[ci][1], puffs[ci][2], 0, 6.283);
          ctx.fillStyle = "#fbeed6";
          ctx.fill();
          ctx.stroke();
        }
      }
      /* 一点纸高光 */
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = "rgba(255,255,255,.8)";
      ctx.beginPath();
      ctx.arc(-o.cr * 0.25, -o.cr * 0.3, o.cr * 0.32, Math.PI * 0.9, Math.PI * 1.6);
      ctx.stroke();
      if (o.type === "crane") { /* 朱柿顶 */
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#c4553b";
        ctx.beginPath();
        ctx.arc(-o.cr * 0.72, -o.cr * 0.18, o.cr * 0.16, 0, 6.283);
        ctx.fill();
      }
    } else {
      ctx.globalAlpha = 0.16;
      obsPath(o.type, o.cr);
      ctx.strokeStyle = "#5a4232";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPlane(x, y, ang, alpha, wob) {
    ctx.save();
    ctx.translate(x, y + wob);
    ctx.rotate(ang);
    ctx.globalAlpha = alpha;
    var s = pl.r / 13;
    ctx.scale(s, s);
    /* 下翼（影面） */
    ctx.beginPath();
    ctx.moveTo(24, 0); ctx.lineTo(-14, 10); ctx.lineTo(6, 2);
    ctx.closePath();
    ctx.fillStyle = "#e8d3ae"; ctx.fill();
    ctx.strokeStyle = "rgba(90,66,50,.8)"; ctx.lineWidth = 1.6; ctx.stroke();
    /* 上翼（光面） */
    ctx.beginPath();
    ctx.moveTo(24, 0); ctx.lineTo(-18, -8); ctx.lineTo(6, 2);
    ctx.closePath();
    ctx.fillStyle = "#fff8ec"; ctx.fill();
    ctx.stroke();
    /* 折痕 */
    ctx.beginPath();
    ctx.moveTo(24, 0); ctx.lineTo(6, 2);
    ctx.strokeStyle = "rgba(90,66,50,.45)"; ctx.lineWidth = 1.2; ctx.stroke();
    /* 对折宽限：微光晕 */
    if (st.grace > 0) {
      ctx.globalAlpha = alpha * 0.5 * st.grace * 2;
      ctx.strokeStyle = "#e8b85a"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 22, 0, 6.283); ctx.stroke();
    }
    ctx.restore();
  }

  function drawStar(t) {
    var r = 10 * SC * (1 + Math.sin(t.ph * 2.2) * 0.08);
    ctx.save();
    ctx.translate(t.x, t.y + Math.sin(t.ph * 1.7) * 4 * SC);
    /* 光晕半径 ≈ 拾取半径 */
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = "#c4553b";
    ctx.beginPath(); ctx.arc(0, 0, 30 * SC, 0, 6.283); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    for (var i = 0; i < 8; i++) {
      var ang = i * Math.PI / 4 - Math.PI / 2;
      var rad = i % 2 === 0 ? r : r * 0.42;
      var px = Math.cos(ang) * rad, py = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = "#c4553b";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,248,236,.9)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  function render() {
    /* 天空 */
    if (!skyGrad) {
      skyGrad = ctx.createLinearGradient(0, 0, 0, BAND.crease);
      skyGrad.addColorStop(0, "#f7ecd7");
      skyGrad.addColorStop(1, "#f2dcb4");
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, BAND.crease);
    /* 水面 */
    if (!waterGrad) {
      waterGrad = ctx.createLinearGradient(0, BAND.crease, 0, H);
      waterGrad.addColorStop(0, "#dfb886");
      waterGrad.addColorStop(1, "#a87c4e");
    }
    ctx.fillStyle = waterGrad;
    ctx.fillRect(0, BAND.crease, W, H - BAND.crease);

    /* 日（唯一暖点的同伴：淡金，别抢朱柿的戏） */
    if (!sunGrad) {
      sunGrad = ctx.createRadialGradient(W * 0.76, BAND.crease * 0.45, 8, W * 0.76, BAND.crease * 0.45, 84 * SC);
      sunGrad.addColorStop(0, "rgba(240,205,140,.75)");
      sunGrad.addColorStop(1, "rgba(240,205,140,0)");
    }
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, W, BAND.crease);
    ctx.beginPath();
    ctx.arc(W * 0.76, BAND.crease * 0.45, 30 * SC, 0, 6.283);
    ctx.fillStyle = "rgba(238,196,124,.9)";
    ctx.fill();

    /* 远山（实景 + 倒影） */
    drawRidge(0.24, BAND.crease - 92 * SC, 44 * SC, 20 * SC, ridgePh[0], "#e0b788", "rgba(255,248,236,.55)", false);
    drawRidge(0.24, BAND.crease - 92 * SC, 44 * SC, 20 * SC, ridgePh[0], "#c9a071", "rgba(255,248,236,.25)", true);
    drawRidge(0.5, BAND.crease - 46 * SC, 30 * SC, 14 * SC, ridgePh[1], "#cf9a63", "rgba(255,248,236,.5)", false);
    drawRidge(0.5, BAND.crease - 46 * SC, 30 * SC, 14 * SC, ridgePh[1], "#b07f4e", "rgba(255,248,236,.22)", true);

    /* 水纹 */
    ctx.strokeStyle = "rgba(255,248,236,.30)";
    ctx.lineWidth = 1.6;
    for (var wv = 0; wv < 5; wv++) {
      var wy = BAND.crease + 26 * SC + wv * ((H - BAND.crease) / 6.5);
      var wob = Math.sin(st.time * 1.1 + wv * 1.7) * 30 * SC;
      ctx.beginPath();
      ctx.moveTo(((st.dist * 0.6 + wv * 200) % (W + 160)) - 80 + wob, wy);
      ctx.lineTo(((st.dist * 0.6 + wv * 200) % (W + 160)) + 60 * SC + wob, wy);
      ctx.stroke();
    }

    /* 虚影（倒影层预览） */
    for (var g = 0; g < obstacles.length; g++) {
      var ob = obstacles[g];
      drawObstacle({ x: ob.x, y: 2 * BAND.crease - ob.y, layer: 0, type: ob.type, cr: ob.cr, ph: ob.ph }, "ghost");
    }

    /* 星屑 */
    for (var t2 = 0; t2 < starsArr.length; t2++) if (!starsArr[t2].got) drawStar(starsArr[t2]);

    /* 实影障碍 */
    for (var o3 = 0; o3 < obstacles.length; o3++) drawObstacle(obstacles[o3], "solid");

    /* 折痕（水面界线） */
    ctx.save();
    ctx.globalAlpha = 0.5 + foldFx * 0.5;
    ctx.strokeStyle = "#e8b85a";
    ctx.lineWidth = 2 + foldFx * 3;
    ctx.setLineDash([12 * SC, 9 * SC]);
    ctx.lineDashOffset = -st.dist * 0.4;
    ctx.beginPath();
    ctx.moveTo(0, BAND.crease);
    ctx.lineTo(W, BAND.crease);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    /* 纸飞机倒影（永远画一份，alpha 低） */
    drawPlane(pl.x, 2 * BAND.crease - pl.y, -clamp(pl.vy * 0.0016, -0.35, 0.55), st.layer === 0 ? 0.14 : 0.9, st.layer === 0 ? 0 : Math.sin(st.time * 7) * 2.5 * SC);

    /* 纸飞机本体 / 揉纸团 */
    if (!st.over) {
      var ang = clamp(pl.vy * 0.0016, -0.35, 0.55);
      drawPlane(pl.x, pl.y, ang, 1, 0);
      /* 航迹细线 */
      ctx.globalAlpha = 0.25;
      ctx.strokeStyle = "#5a4232";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(pl.x - 30 * SC, pl.y - pl.vy * 0.06);
      ctx.lineTo(pl.x - 8 * SC, pl.y - pl.vy * 0.02);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else {
      /* 揉纸团 */
      var ct = clamp(st.crashT / 0.9, 0, 1);
      ctx.save();
      ctx.translate(pl.x, pl.y);
      ctx.rotate(ct * 2.2);
      var bs = pl.r * (1 - ct * 0.35);
      ctx.beginPath();
      for (var pi = 0; pi < 8; pi++) {
        var pa = pi * Math.PI / 4;
        var pr = bs * (0.75 + 0.3 * Math.sin(pa * 3 + st.time * 20));
        if (pi === 0) ctx.moveTo(Math.cos(pa) * pr, Math.sin(pa) * pr); else ctx.lineTo(Math.cos(pa) * pr, Math.sin(pa) * pr);
      }
      ctx.closePath();
      ctx.fillStyle = "#e8d3ae";
      ctx.fill();
      ctx.strokeStyle = "rgba(90,66,50,.8)";
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }

    /* 对折特效：折痕路径 + 全屏折光 */
    if (foldFx > 0) {
      ctx.save();
      ctx.globalAlpha = foldFx * 0.75;
      ctx.strokeStyle = "#e8b85a";
      ctx.lineWidth = 2.4;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.moveTo(pl.x, foldFrom);
      ctx.lineTo(pl.x, foldTo);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = foldFx * 0.22;
      ctx.fillStyle = "#fff8ec";
      ctx.fillRect(0, BAND.crease - 26, W, 52);
      ctx.restore();
    }

    /* 粒子 & 浮字 & 纸屑 */
    for (var s2 = 0; s2 < sparks.length; s2++) {
      var sp2 = sparks[s2];
      ctx.globalAlpha = Math.max(0, 1 - sp2.t / sp2.life);
      ctx.beginPath();
      ctx.arc(sp2.x, sp2.y, sp2.r, 0, Math.PI * 2);
      ctx.fillStyle = sp2.color;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (var q2 = 0; q2 < scraps.length; q2++) {
      var sq = scraps[q2];
      ctx.save();
      ctx.translate(sq.x, sq.y);
      ctx.rotate(sq.rot);
      ctx.globalAlpha = Math.max(0, 1 - sq.t / sq.life);
      ctx.fillStyle = sq.warm ? "#c4553b" : "#fff8ec";
      ctx.fillRect(-sq.s / 2, -sq.s / 3, sq.s, sq.s * 0.66);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = "center";
    for (var f2 = 0; f2 < floaters.length; f2++) {
      var fl2 = floaters[f2];
      ctx.globalAlpha = Math.max(0, 1 - fl2.t / fl2.life);
      ctx.font = "800 " + Math.round(13 * SC + 3) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.fillStyle = fl2.color;
      ctx.fillText(fl2.txt, fl2.x, fl2.y);
    }
    ctx.globalAlpha = 1;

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
      update(dt);
      render();
    } catch (e) { /* 单帧异常不中断循环 */ }
  }

  /* =============== 输入 =============== */
  function bindInput() {
    cv.addEventListener("pointerdown", function (e) {
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
      setHeld(true);
      e.preventDefault();
    });
    var upHandler = function () { setHeld(false); };
    cv.addEventListener("pointerup", upHandler);
    cv.addEventListener("pointercancel", upHandler);
    cv.addEventListener("pointerleave", function () { if (!st.held || document.pointerLockElement !== cv) setHeld(false); });

    ui.flipBtn.addEventListener("pointerdown", function (e) {
      try { ui.flipBtn.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
      ensureAC();
      doFlip();
      e.preventDefault();
    });

    window.addEventListener("keydown", function (e) {
      if (e.code === "Space") { setHeld(true); e.preventDefault(); }
      if (e.code === "KeyF") { ensureAC(); doFlip(); }
    });
    window.addEventListener("keyup", function (e) {
      if (e.code === "Space") setHeld(false);
    });

    ui.btnMute.addEventListener("click", toggleMute);
    ui.btnStart.addEventListener("click", function () { ensureAC(); startGame(); });
    ui.btnAgain.addEventListener("click", startGame);
    for (var i = 0; i < ui.planes.length; i++) {
      (function (idx) {
        ui.planes[idx].addEventListener("click", function () {
          if (papers < PLANES[idx].need) { toast("拾满 " + PLANES[idx].need + " 颗星屑解锁"); return; }
          st.planeIdx = idx;
          lsSet(LS_PLANE, String(idx));
          refreshPlaneChips();
        });
      })(i);
    }
    window.addEventListener("resize", layout);
  }

  /* =============== 启动 =============== */
  layout();
  pl.y = BAND.crease - 40 * SC;
  bindInput();
  refreshPlaneChips();
  updateHUD();
  requestAnimationFrame(frame);

  if (IS_AUTO) {
    startGame();
    st.bot = true;
  }

  /* 测试钩子（无头 harness 用） */
  window.__MW = {
    step: function (dt) { update(dt); },
    render: render,
    state: function () {
      return {
        st: st, pl: pl, obstacles: obstacles, stars: starsArr,
        BAND: BAND, PLANES: PLANES, THRESH: THRESH, W: W, H: H, SC: SC, papers: papers, best: best
      };
    },
    dive: setHeld,
    flip: doFlip,
    start: startGame,
    layout: layout,
    bot: function (on) { st.bot = !!on; },
    selectPlane: function (i) { st.planeIdx = clamp(i, 0, PLANES.length - 1); },
    setPapers: function (n) { papers = n | 0; }
  };
})();
