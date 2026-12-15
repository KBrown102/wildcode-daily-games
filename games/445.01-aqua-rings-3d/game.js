/* 水机套圈 · 立体水缸 3D —— 445 衍生（WebGL / three.js r160 共享库）
 * 结构：CORE（纯逻辑模拟，无 THREE 依赖，可无头测试） + RENDER（WebGL 世界） + DOM UI
 * 机制：左右两颗按钮 = 缸底左右两个水孔；按一下喷一股斜向水流把圈顶起、扫动、翻滚。
 *       柱穿进圈孔就是纯物理落定（无漏斗、无引力、无任何吸附）——圈可以套到任意颜色的柱上，
 *       但只有「圈色 = 柱色」才算套对、才计分、才算通关；已套的圈随时能被水流再冲起来。
 *       圈/柱/圈间/装饰物全是弹性碰撞（会弹开、会翻转）。
 * 外壳：掌上水机造型 + 缸内彩印背景画 + 下巴按钮孔；水流为扩散扭曲 shader（锥形喷幅 +
 *       旋涡摆动 + 折射光带）+ 水面翻滚 + 气泡残留/合并/浮面破裂。
 * 视角：固定正面（像掌上水机摆在面前），距离按画面宽高自适应，任何屏幕整机完整入画且留白。
 * 防毒：noop 恒 0——不按泵圈就趴在缸底，永远不可能自己上柱得分。
 */
(function () {
  "use strict";

  /* ================= 工具 ================= */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function approach(cur, target, dt, rate) {
    var d = target - cur;
    var m = rate * dt;
    if (d > m) d = m; else if (d < -m) d = -m;
    return cur + d;
  }
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var HAS_DOM = typeof document !== "undefined" && typeof document.getElementById === "function";
  function $(id) { return HAS_DOM ? document.getElementById(id) : null; }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }

  /* ================= 常量 ================= */
  var TANK = { hw: 1.3, hd: 0.45, h: 1.5 };          /* 半宽 / 半深 / 高（米）——扁宽水窗 */
  var R = 0.17, TUBE = 0.055;                        /* 圈半径 / 管粗 */
  var REST_Y = 0.09;                                 /* 搁底圈心高度 */
  var SLOT_GAP = 0.12;                               /* 柱上每槽间距 */
  var PEG_H = 0.55, PEG_R = 0.035;                   /* 柱高 / 柱半径（细柱：穿孔容差更大，外柱才玩得动） */
  var HOLE_TOL = R - TUBE - PEG_R;                   /* 穿孔容差：孔内径(R-TUBE) − 柱径，柱穿进孔里才算套着 */
  var PEG_CAP = 4;                                   /* 每柱最多叠 4 层 */
  var SURF_Y = 1.42;                                 /* 水面 */
  var SINK_V = -0.45, SINK_RATE = 3.6;               /* 无脉冲时的沉降目标速度 / 弛豫率 */
  var PULSE_ACC_Y = 11.0, PULSE_ACC_X = 4.5;         /* 脉冲水流顶升 / 横推加速度（横推收着给：顶起为主、微调为辅，圈更容易吊在柱口正上方） */
  var PULSE_VCAP_Y = 3.4, PULSE_VCAP_X = 2.3;        /* 脉冲顶升 / 横推的速度上限 */
  var JET_Z = 0.32, JET_R0 = 0.35, JET_RFALL = 1.6;  /* 水孔 z / 全强核半径 / 衰减距离（远侧泵也要够得着外柱；弱流托举由 lift>0.30 门槛挡住） */
  var PENTA = [523.25, 587.33, 659.25, 783.99, 880.0];

  var RING_COLORS = [
    { main: 0xef4655, css: "#ef4655", name: "红" },   /* 0 红 */
    { main: 0x12b3a8, css: "#12b3a8", name: "青" },   /* 1 青 */
    { main: 0xa06bf8, css: "#a06bf8", name: "紫" },   /* 2 紫 */
    { main: 0xfb8b3c, css: "#fb8b3c", name: "橙" }    /* 3 橙 */
  ];
  var GOLD = { main: 0xf6b73c, css: "#f6b73c" };
  var JET_COLORS = [0xef4655, 0x12b3a8, 0xa06bf8];
  var PEG_COLS = [0xef4655, 0x12b3a8, 0xa06bf8, 0xfb8b3c];   /* 柱颜色 = 对应圈色（结算判型用，金圈百搭） */

  /* 轮次表：rings 颜色序列（g=金圈，百搭加分） / pegs [x,z,z]（物理不分色，结算按颜色匹配） /
     jets 恒左右双孔（左孔 dir=+1 把圈往右扫、右孔 dir=-1 往左扫） / cur 环境流 / turb 湍流 / obs 装饰阻挡物 */
  var PEG_Z = 0.32;
  var JETS_LR = [-0.88, 0.88];
  var ROUNDS = [
    { rings: [0, 0, 0],       pegs: [[0, PEG_Z]],                                              cur: 0,    turb: 0,    obs: [] },
    { rings: [0, 0, 1, 1],    pegs: [[-0.35, PEG_Z], [0.35, PEG_Z]],                           cur: 0,    turb: 0,    obs: [] },
    { rings: [0, 0, 1, 1, 2], pegs: [[-0.5, PEG_Z], [0, PEG_Z], [0.5, PEG_Z]],               cur: 0.28, turb: 0,    obs: [] },
    { rings: [0, 0, 1, 1, 2, 2], pegs: [[-0.5, PEG_Z], [0, PEG_Z], [0.5, PEG_Z]],              cur: 0.40, turb: 0.10,
      obs: [ { type: "fish", cx: -0.4, cz: 0, cy: 1.05, rad: 0.30, speed: 0.50, ph: 0.6, color: 0xfb8b3c },
             { type: "fish", cx: 0.5,  cz: -0.12, cy: 1.00, rad: 0.28, speed: -0.42, ph: 2.4, color: 0x3fa0f8 } ] },
    { rings: [0, 0, 0, 1, 1, 2, 2, "g"], pegs: [[-0.55, PEG_Z], [-0.2, PEG_Z], [0.2, PEG_Z], [0.55, PEG_Z]], cur: 0.45, turb: 0.20,
      obs: [ { type: "fish", cx: -0.4, cz: 0.05, cy: 1.06, rad: 0.30, speed: 0.52, ph: 0.6, color: 0xfb8b3c },
             { type: "fish", cx: 0.5,  cz: -0.12, cy: 1.01, rad: 0.28, speed: -0.42, ph: 2.4, color: 0x3fa0f8 },
             { type: "fish", cx: 0,    cz: 0.10, cy: 1.16, rad: 0.34, speed: 0.62, ph: 4.1, color: 0xef4655 },
             { type: "star", x: -0.45, z: 0.28, y0: 0.92, ph: 0.3, color: 0xa06bf8 },
             { type: "star", x: 0.45,  z: 0.16, y0: 0.88, ph: 2.1, color: 0xfb8b3c } ] }
  ];
  /* 星级阈值（双泵机器人基线：R1=21 / R2=47 / R3=37 泵全通，R4=308 / R5=367 泵半数以上；
     R4/R5 机器人被错色拆柱长按拖累计数虚高，沿用宽松值） */
  var PUMP_STARS = [
    [84, 63, 42],
    [188, 141, 94],
    [148, 111, 74],
    [300, 225, 150],
    [300, 225, 150]
  ];

  /* ================= 状态 ================= */
  var st = {
    running: false, over: false, round: 0,
    score: 0, streak: 0, pumps: 0,
    time: 0, clearTimer: -1, lastPulseT: -10,
    totalStars: parseInt(lsGet("aqua3d_stars15") || "0", 10) || 0,
    best: parseInt(lsGet("aqua3d_best") || "0", 10) || 0,
    rng: Math.random
  };
  var rings = [], pegs = [], jets = [], obstacles = [], bubbles = [];
  var ui = {};
  var mutedNow = lsGet("aqua3d_muted") === "1";
  var autoMode = false, autoT = 0;

  /* 套对判定：圈物理上可以挂任意柱，但只有同色柱（金圈百搭）才算有效套圈 */
  function isMatched(r) {
    return r.rest && r.onPeg >= 0 &&
      (r.gold || r.onPeg < pegs.length && pegs[r.onPeg].col === RING_COLORS[r.color].main);
  }

  /* ================= 音效（WebAudio 五声） ================= */
  var AC = null;
  function ensureAC() {
    if (!AC) {
      try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; }
    }
    if (AC && AC.state === "suspended" && AC.resume) AC.resume();
  }
  function tone(freq, dur, type, vol, slide) {
    if (!AC || mutedNow) return;
    try {
      var o = AC.createOscillator(), g = AC.createGain();
      o.type = type || "sine"; o.frequency.value = freq;
      if (slide) o.frequency.linearRampToValueAtTime(Math.max(40, freq - slide), AC.currentTime + dur);
      g.gain.value = vol || 0.08;
      g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + dur);
      o.connect(g); g.connect(AC.destination);
      o.start(); o.stop(AC.currentTime + dur + 0.05);
    } catch (e) { }
  }
  function sfxBlub() { tone(150 + Math.random() * 60, 0.14, "sine", 0.06, 90); }
  function sfxLand(i) {
    tone(PENTA[Math.min(i, PENTA.length - 1)], 0.5, "triangle", 0.14);
    tone(PENTA[Math.min(i, PENTA.length - 1)] * 2, 0.3, "sine", 0.05);
  }
  function sfxNope() { tone(150, 0.12, "square", 0.05, 120); }
  function sfxMiss() { tone(110, 0.16, "sine", 0.05); }
  function sfxClear() {
    tone(PENTA[0], 0.3, "triangle", 0.12);
    setTimeout(function () { tone(PENTA[2], 0.35, "triangle", 0.12); }, 110);
    setTimeout(function () { tone(PENTA[4], 0.5, "triangle", 0.13); }, 220);
  }
  function applyMute(m) {
    mutedNow = m; lsSet("aqua3d_muted", m ? "1" : "0");
    if (ui.mute) ui.mute.textContent = m ? "🔇" : "🔊";
    if (window.BGM) BGM.setMuted(m);
  }

  /* ================= HUD / UI ================= */
  function updateHUD() {
    if (!ui.round) return;
    var onN = 0, total = rings.length;
    for (var i = 0; i < rings.length; i++) if (isMatched(rings[i])) onN++;
    ui.round.textContent = (st.round + 1) + "/" + ROUNDS.length;
    ui.score.textContent = String(st.score);
    ui.rings.textContent = onN + "/" + total;
  }
  function toast(msg) {
    if (!ui.hint) return;
    ui.hint.textContent = msg;
  }
  function buildPumpBar() {
    if (!ui.pumps) return;
    ui.pumps.innerHTML = "";
    pumpBtns = [];
    var labels = ["◀ 左泵", "右泵 ▶"];
    var subs = ["LEFT JET", "RIGHT JET"];
    for (var i = 0; i < jets.length; i++) {
      var b = document.createElement("button");
      b.className = "pumpBtn p" + (i + 1);
      b.id = "pumpBtn" + i;
      b.innerHTML = labels[i % labels.length] + '<span class="sub">' + subs[i % subs.length] + '</span><span class="dot"></span>';
      (function (idx, el) {
        el.addEventListener("pointerdown", function (e) {
          e.preventDefault();
          try { el.setPointerCapture(e.pointerId); } catch (err) { }
          setPump(idx, true);
        });
        var off = function () { setPump(idx, false); };
        el.addEventListener("pointerup", off);
        el.addEventListener("pointercancel", off);
        el.addEventListener("lostpointercapture", off);
      })(i, b);
      ui.pumps.appendChild(b);
      pumpBtns.push(b);
    }
  }
  var pumpBtns = [];
  function setPump(i, on) {
    var j = jets[i];
    if (!j) return;
    if (on && !j.held) {           /* 按下 = 从该水孔喷一股水流脉冲 */
      st.pumps++; ensureAC(); st.lastPulseT = st.time;
      j.pulse = 1;
      sfxBlub();
    }
    j.held = on;
    if (pumpBtns[i]) pumpBtns[i].classList.toggle("held", on);
  }

  /* ================= 轮次装配 ================= */
  function loadRound(idx) {
    st.round = clamp(idx, 0, ROUNDS.length - 1);
    var D = ROUNDS[st.round];
    st.pumps = 0; st.streak = 0;
    st.clearTimer = -1; st.over = false;
    st.rng = mulberry32(20261128 + st.round * 7919);
    st.time = 0; st.lastPulseT = -10; st.bf = 0;
    bubbles = [];

    pegs = [];
    for (var p = 0; p < D.pegs.length; p++) {
      pegs.push({ x: D.pegs[p][0], z: D.pegs[p][1], col: PEG_COLS[p % PEG_COLS.length], flash: 0 });
    }
    jets = [];
    for (var j = 0; j < JETS_LR.length; j++) {
      jets.push({ x: JETS_LR[j], z: JET_Z, held: false, pulse: 0, dir: JETS_LR[j] <= 0 ? 1 : -1 });
    }
    obstacles = [];
    for (var o = 0; o < D.obs.length; o++) {
      var od = D.obs[o];
      if (od.type === "fish") {
        obstacles.push({ type: "fish", cx: od.cx, cz: od.cz, cy: od.cy, rad: od.rad, speed: od.speed,
          ph: od.ph, color: od.color, r: 0.055, x: od.cx, y: od.cy, z: od.cz,
          vx: 0, vy: 0, vz: 0, heading: 0 });
      } else {
        obstacles.push({ type: "star", x: od.x, z: od.z, x0: od.x, z0: od.z, y0: od.y0, ph: od.ph,
          color: od.color, r: 0.048, y: od.y0, vx: 0, vy: 0, vz: 0 });
      }
    }

    rings = [];
    for (var i = 0; i < D.rings.length; i++) {
      var c = D.rings[i];
      /* 圈出生在自己颜色柱附近（±0.35 抖动）：物理上仍要自己冲进孔，
         但不用横穿整缸去找柱——掌上水机该有的难度 */
      var home = D.pegs[c === "g" ? (i % D.pegs.length) : c % D.pegs.length];
      var x = home[0] + (st.rng() * 2 - 1) * 0.35;
      var z = (st.rng() * 2 - 1) * 0.30;
      rings.push({
        id: i, x: x, y: REST_Y, z: z, vx: 0, vy: 0, vz: 0,
        rx: 0, rz: 0, arx: 0, arz: 0,
        r: R, color: c === "g" ? 3 : c, gold: c === "g",
        state: "free", pop: 0, missCool: 0, wobble: st.rng() * 6.28,
        onPeg: -1, rest: false, wasOn: false, bestSlot: -1, agitT: -10
      });
    }
    buildPumpBar();
    if (RE.ready && RE.layoutPumps) RE.layoutPumps();
    updateHUD();
    if (RE.ready) RE.syncAll();
  }

  function startGame() {
    loadRound(0);
    st.score = 0;
    st.running = true;
    hideOverlays();
    updateHUD();
  }
  function hideOverlays() {
    var ids = ["ovStart", "ovClear", "ovEnd"];
    for (var i = 0; i < ids.length; i++) {
      var el = $(ids[i]);
      if (el) el.classList.remove("show");
    }
  }
  function roundStars() {
    var th = PUMP_STARS[st.round];
    if (st.pumps <= th[2]) return 3;
    if (st.pumps <= th[1]) return 2;
    if (st.pumps <= th[0]) return 1;
    return 1;
  }
  function onRoundClear() {
    var bonus = 400 + st.round * 100;
    st.score += bonus;
    var stars = roundStars();
    st.totalStars = Math.min(15, st.totalStars + stars);
    lsSet("aqua3d_stars15", String(st.totalStars));
    sfxClear();
    var last = st.round >= ROUNDS.length - 1;
    if (st.score > st.best) { st.best = st.score; lsSet("aqua3d_best", String(st.best)); }
    if (last) {
      st.over = true;
      if (ui.endScore) ui.endScore.textContent = String(st.score);
      if (ui.endStars) ui.endStars.textContent = "总星数 " + st.totalStars + " / 15";
      if (ui.endBest) ui.endBest.textContent = "历史最佳 " + st.best;
      var ov = $("ovEnd"); if (ov) ov.classList.add("show");
    } else {
      if (ui.clearBonus) ui.clearBonus.textContent = "清场奖 +" + bonus + " · 用泵 " + st.pumps + " 次";
      var starEls = document.querySelectorAll("#clearStars i");
      for (var i = 0; i < starEls.length; i++) starEls[i].classList.toggle("on", i < stars);
      var ov2 = $("ovClear"); if (ov2) ov2.classList.add("show");
      st.running = false;
    }
    updateHUD();
  }

  /* ================= 清场判定 ================= */
  /* 通关 = 所有圈都套在同色柱上（金圈百搭）；错色挂柱不算，必须挪到正确颜色柱 */
  function allRested() {
    for (var i = 0; i < rings.length; i++) if (!isMatched(rings[i])) return false;
    return true;
  }
  function checkClear() {
    if (allRested() && st.clearTimer < 0) st.clearTimer = st.time + 0.75;
  }

  /* ================= 核心模拟（无 THREE，可无头跑） ================= */
  /* 碰撞冲量附带翻滚（rng 在确定性种子下可复现） */
  function kick(r, amt) {
    r.arx += (st.rng() - 0.5) * amt;
    r.arz += (st.rng() - 0.5) * amt;
  }
  function stepSim(dt) {
    /* 大步长自动细分（30fps 与 60fps 物理一致） */
    if (dt > 1 / 50) { stepSim(dt / 2); stepSim(dt / 2); return; }
    st.time += dt;
    var D = ROUNDS[st.round];

    /* 各水孔脉冲衰减 */
    for (var jn = 0; jn < jets.length; jn++) {
      var jj = jets[jn];
      if (jj.pulse > 0) jj.pulse = Math.max(0, jj.pulse - dt * 2.8);
    }
    var anyPump = false;
    for (jn = 0; jn < jets.length; jn++) if (jets[jn].pulse > 0.25) anyPump = true;

    /* 喷水气泡：脉冲时细密气泡流（大多是小泡，少数大泡），环境气泡常开丰富细节 */
    for (jn = 0; jn < jets.length; jn++) {
      var je = jets[jn];
      if (je.pulse > 0.3) {
        var n = je.pulse > 0.6 ? 4 : 2;
        for (var q = 0; q < n; q++) {
          if (bubbles.length < 300) bubbles.push({
            x: je.x + (st.rng() - 0.5) * 0.22, y: 0.05 + st.rng() * 0.10, z: je.z + (st.rng() - 0.5) * 0.18,
            r: 0.004 + st.rng() * 0.011 + (st.rng() < 0.12 ? 0.018 : 0),
            vy: 0.38 + st.rng() * 0.75 + je.pulse * 0.55, ph: st.rng() * 6.28,
            life: 0, pop: 0, age: 0
          });
        }
      }
    }
    if (bubbles.length < 300 && st.rng() < dt * 4.0 && jets.length) {
      var aj = jets[Math.min((st.rng() * jets.length) | 0, jets.length - 1)];
      bubbles.push({
        x: aj.x + (st.rng() - 0.5) * 0.18, y: 0.05, z: aj.z + (st.rng() - 0.5) * 0.14,
        r: 0.004 + st.rng() * 0.008, vy: 0.12 + st.rng() * 0.16, ph: st.rng() * 6.28,
        life: 0, pop: 0, age: 0
      });
    }
    /* 气泡生命周期：上升 → 小泡碰并成大气泡 → 浮到水面停留 → 破裂消失 */
    for (var b = bubbles.length - 1; b >= 0; b--) {
      var bb = bubbles[b];
      bb.age += dt;
      if (bb.pop > 0) {                         /* 破裂动画：快速缩没 */
        bb.pop -= dt * 3.0;
        if (bb.pop <= 0) bubbles.splice(b, 1);
        continue;
      }
      if (bb.life > 0) {                        /* 水面残留：扁着晃一会儿再破 */
        bb.life -= dt;
        bb.y = SURF_Y - 0.02 - bb.r * 0.45;
        bb.x += Math.sin(st.time * 2.1 + bb.ph) * 0.05 * dt;
        bb.z += Math.cos(st.time * 1.7 + bb.ph) * 0.04 * dt;
        if (bb.life <= 0) bb.pop = 1;
        continue;
      }
      bb.y += bb.vy * dt;
      bb.x += Math.sin(st.time * 3 + bb.ph) * (0.05 + bb.r * 3) * dt;
      bb.z += Math.cos(st.time * 2.4 + bb.ph) * 0.025 * dt;
      if (bb.y >= SURF_Y - 0.02 - bb.r * 0.45) {
        bb.y = SURF_Y - 0.02 - bb.r * 0.45;
        bb.vy = 0;
        bb.life = 0.6 + st.rng() * 1.2;         /* 浮在水面停留 0.6~1.8 秒 */
      }
    }
    /* 合并：上升中的小泡相遇 → 体积守恒变成大泡（每两帧扫一次，上限 140 只控成本） */
    st.bf = ((st.bf || 0) + 1) % 2;
    if (st.bf === 0) {
      for (var bi = 0; bi < bubbles.length && bi < 140; bi++) {
        var ba = bubbles[bi];
        if (ba.pop > 0 || ba.life > 0 || ba.r > 0.022) continue;
        for (var bj = bi + 1; bj < bubbles.length && bj < 140; bj++) {
          var bc = bubbles[bj];
          if (bc.pop > 0 || bc.life > 0 || bc.r > 0.022) continue;
          var ex = ba.x - bc.x, ey = ba.y - bc.y, ez = ba.z - bc.z;
          var md = (ba.r + bc.r) * 1.25;
          if (ex * ex + ey * ey + ez * ez < md * md) {
            ba.r = Math.cbrt(ba.r * ba.r * ba.r + bc.r * bc.r * bc.r);
            ba.vy = Math.max(ba.vy, bc.vy) * 0.95 + 0.05;
            bubbles.splice(bj, 1);
            bj--;
            if (ba.r > 0.022) break;
          }
        }
      }
    }

    /* 装饰物物理：小鱼/海星是可推动的塑料小物——巡游点是软弹簧目标，
       被水流冲走/被圈撞开后会慢慢游（飘）回巡游点；水阻限速防乱飞 */
    for (var ob = 0; ob < obstacles.length; ob++) {
      var o = obstacles[ob];
      var tx, ty, tz;
      if (o.type === "fish") {
        var a = st.time * o.speed + o.ph;
        tx = o.cx + Math.cos(a) * o.rad;
        tz = o.cz + Math.sin(a) * o.rad * 0.55;
        ty = o.cy + Math.sin(st.time * 1.3 + o.ph) * 0.09;
        o.heading = -(a + (o.speed > 0 ? Math.PI / 2 : -Math.PI / 2));
      } else {
        tx = o.x0; tz = o.z0;
        ty = o.y0 + Math.sin(st.time * 0.9 + o.ph) * 0.07;
      }
      /* 软弹簧回位：被冲走后自己飘回来（纵向强：不许被水流顶到水面砸圈堆） */
      o.vx += (tx - o.x) * 2.2 * dt;
      o.vy += (ty - o.y) * 3.0 * dt;
      o.vz += (tz - o.z) * 2.2 * dt;
      /* 柱区回避：套圈作业区不让小物凑热闹——被微弱排斥推走+轻轻上浮让出穿孔走廊 */
      for (var op = 0; op < pegs.length; op++) {
        var opg = pegs[op];
        var odpx = o.x - opg.x, odpz = o.z - opg.z;
        var odp = Math.sqrt(odpx * odpx + odpz * odpz);
        if (odp < 0.34 && o.y < PEG_H + 0.35) {
          var opushF = (0.34 - odp) * 6.0;
          o.vx += (odp > 0.001 ? odpx / odp : 1) * opushF * dt;
          o.vz += (odp > 0.001 ? odpz / odp : 1) * opushF * dt;
          if (o.y < PEG_H + 0.1) o.vy += 2.2 * dt;
        }
      }
      /* 水流冲力：小物轻，横推明显（升力收弱——会晃会漂，不会被顶飞出巡游层） */
      var olift = 0, opush = 0;
      for (jn = 0; jn < jets.length; jn++) {
        var ojt = jets[jn];
        if (ojt.pulse <= 0.02) continue;
        var odx = o.x - ojt.x, odz = o.z - ojt.z;
        var odj = Math.sqrt(odx * odx + odz * odz);
        var ofall = odj < JET_R0 ? 1 : clamp(1 - (odj - JET_R0) / JET_RFALL, 0.06, 1);
        var ow = ojt.pulse * ofall;
        olift += ow; opush += ojt.dir * ow;
      }
      o.vy += Math.min(olift, 1.0) * 1.6 * dt;
      o.vx += opush * 4.5 * dt;
      /* 水阻 + 限速 */
      o.vx = approach(o.vx, 0, dt, 1.5); o.vy = approach(o.vy, 0, dt, 1.5); o.vz = approach(o.vz, 0, dt, 1.5);
      o.vx = clamp(o.vx, -1.2, 1.2); o.vy = clamp(o.vy, -1.0, 1.2); o.vz = clamp(o.vz, -1.2, 1.2);
      o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      /* 缸壁 / 水面 / 缸底：塑料小物撞墙即停，不入沙不出水 */
      if (o.x < -TANK.hw + o.r) { o.x = -TANK.hw + o.r; if (o.vx < 0) o.vx = 0; }
      if (o.x > TANK.hw - o.r) { o.x = TANK.hw - o.r; if (o.vx > 0) o.vx = 0; }
      if (o.z < -TANK.hd + o.r) { o.z = -TANK.hd + o.r; if (o.vz < 0) o.vz = 0; }
      if (o.z > TANK.hd - o.r) { o.z = TANK.hd - o.r; if (o.vz > 0) o.vz = 0; }
      if (o.y > SURF_Y - o.r * 1.2) { o.y = SURF_Y - o.r * 1.2; if (o.vy > 0) o.vy = 0; }
      if (o.y < o.r + 0.04) { o.y = o.r + 0.04; if (o.vy < 0) o.vy = 0; }
    }

    /* 圈物理 */
    for (var i = 0; i < rings.length; i++) {
      var r = rings[i];
      if (r.state !== "free") { r.pop = Math.max(0, r.pop - dt * 3); continue; }
      r.wobble += dt * (1.2 + (anyPump ? 0.8 : 0));
      r.missCool = Math.max(0, r.missCool - dt);
      r.tipCool = Math.max(0, (r.tipCool || 0) - dt);

      /* 双侧水孔脉冲水流：左孔向右扫、右孔向左扫，同时把圈顶起并搅得翻滚 */
      var lift = 0, push = 0;
      for (jn = 0; jn < jets.length; jn++) {
        var jt = jets[jn];
        if (jt.pulse <= 0.02) continue;
        var ddx = r.x - jt.x, ddz = r.z - jt.z;
        var dj = Math.sqrt(ddx * ddx + ddz * ddz);
        var fall = dj < JET_R0 ? 1 : clamp(1 - (dj - JET_R0) / JET_RFALL, 0.06, 1);
        var w = jt.pulse * fall;
        lift += w;
        push += jt.dir * w * (0.55 + 0.45 * fall);
      }
      lift = Math.min(lift, 1.25);
      /* 已套的圈照样能被水流冲起（用户明确要求）：水柱穿过圈孔把圈顶离柱尖，
         故只做中档折减；穿孔悬着的圈同样折减，避免小弹跳被全额升力雪球冲飞 */
      if (r.rest) { lift *= 0.62; push *= 0.85; }
      else if (r.onPeg >= 0 && r.y < PEG_H + TUBE) { lift *= 0.62; push *= 0.55; }
      /* 水推与沉降连续竞争：弱余流托不起圈（沉降仍快），强水柱才压得住沉降把圈顶起；
         不用硬阈值，否则脉冲衰减跨阈值时 vy 反复拍回、远侧泵永远推不动外柱 */
      r.vy += lift * PULSE_ACC_Y * dt;
      if (r.vy > PULSE_VCAP_Y) r.vy = PULSE_VCAP_Y;
      r.vy = approach(r.vy, SINK_V, dt, SINK_RATE * Math.max(0.08, 1 - Math.min(lift, 1) * 0.92));
      if (lift > 0.05) {
        r.vx += push * PULSE_ACC_X * dt;
        if (r.vx > PULSE_VCAP_X) r.vx = PULSE_VCAP_X; else if (r.vx < -PULSE_VCAP_X) r.vx = -PULSE_VCAP_X;
        /* 水流搅动 → 翻滚：升力让圈后仰、横推让圈侧倾（物理驱动，确定性可复现） */
        r.arx += lift * 5.0 * dt;
        r.arz += push * 3.6 * dt;
      }

      /* 环境流 / 湍流 + 水阻（脉冲期间水阻变小，圈滑得远） */
      var targetVx = D.cur > 0 ? Math.sin(st.time * 0.55 + r.wobble) * D.cur * 0.30 : 0;
      var targetVz = Math.cos(st.time * 0.42 + r.wobble) * D.cur * 0.18;
      if (D.turb > 0 && st.rng() < D.turb * dt * 2.2) {
        r.vx += (st.rng() - 0.5) * 1.15 * D.turb;
        r.vz += (st.rng() - 0.5) * 0.9 * D.turb;
        r.vy += (st.rng() - 0.5) * 0.5 * D.turb;
      }
      /* 水流卷吸：水柱会把周围的水（以及其中的圈）带向水孔所在深度——这是流体卷吸，
         不是柱子的吸附；不泵水就完全没有这股牵引 */
      if (lift > 0.06) {
        targetVz += clamp((JET_Z - r.z) * 2.2, -0.6, 0.6);
      }
      r.vx = approach(r.vx, clamp(targetVx, -0.5, 0.5), dt, lift > 0.05 ? 0.30 : 1.8);
      r.vz = approach(r.vz, clamp(targetVz, -0.6, 0.6), dt, lift > 0.05 ? 1.6 : 1.4);
      /* 搁在柱上的圈：静水里靠摩擦稳住，但强水流冲上来时立刻松摩擦——
         这样「已套的圈还能被再推起来换柱」是真物理，不是连按 trick */
      if (r.rest && lift < 0.25) {
        r.vx = approach(r.vx, 0, dt, 6.0);
        r.vz = approach(r.vz, 0, dt, 6.0);
      }

      /* 翻滚姿态：角速度/姿态指数衰减（乘法衰减不会把小量精确归零，翻滚才积累得起来） */
      var ad = Math.max(0, 1 - 3.2 * dt);
      r.arx *= ad; r.arz *= ad;
      if (r.arx > 6) r.arx = 6; else if (r.arx < -6) r.arx = -6;
      if (r.arz > 6) r.arz = 6; else if (r.arz < -6) r.arz = -6;
      r.rx += r.arx * dt;
      r.rz += r.arz * dt;
      var rd = Math.max(0, 1 - 2.2 * dt);
      r.rx *= rd;
      r.rz *= rd;
      if (r.rx > 2.0) r.rx = 2.0; else if (r.rx < -2.0) r.rx = -2.0;
      if (r.rz > 2.0) r.rz = 2.0; else if (r.rz < -2.0) r.rz = -2.0;

      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.z += r.vz * dt;

      /* 缸壁：弹性反弹 + 撞墙翻滚 */
      if (r.x < -TANK.hw + R * 0.62) { r.x = -TANK.hw + R * 0.62; if (r.vx < 0) { if (r.vx < -0.4) kick(r, 1.4 + Math.abs(r.vx) * 0.5); r.vx = -r.vx * 0.55; } }
      if (r.x > TANK.hw - R * 0.62) { r.x = TANK.hw - R * 0.62; if (r.vx > 0) { if (r.vx > 0.4) kick(r, 1.4 + Math.abs(r.vx) * 0.5); r.vx = -r.vx * 0.55; } }
      if (r.z < -TANK.hd + R * 0.62) { r.z = -TANK.hd + R * 0.62; if (r.vz < 0) { if (r.vz < -0.4) kick(r, 1.3); r.vz = -r.vz * 0.55; } }
      if (r.z > TANK.hd - R * 0.62) { r.z = TANK.hd - R * 0.62; if (r.vz > 0) { if (r.vz > 0.4) kick(r, 1.3); r.vz = -r.vz * 0.55; } }
      /* 缸底：重摔会弹一下，轻放歇底 */
      if (r.y < REST_Y) {
        r.y = REST_Y;
        if (r.vy < -0.6) { r.vy = -r.vy * 0.34; kick(r, 1.8); }
        else if (r.vy < 0) r.vy = 0;
      }
      /* 水面：冲得太猛会被水面弹回来 */
      if (r.y > SURF_Y - R * 0.3) {
        r.y = SURF_Y - R * 0.3;
        if (r.vy > 0.8) { r.vy = -r.vy * 0.28; kick(r, 2.0); }
        else if (r.vy > 0) r.vy = 0;
      }

      /* 装饰物碰撞：质量远小于圈——圈几乎不受影响，小物被撞飞让路 */
      for (ob = 0; ob < obstacles.length; ob++) {
        var oo = obstacles[ob];
        var ox = r.x - oo.x, oy = r.y - oo.y, oz = r.z - oo.z;
        var od3 = Math.sqrt(ox * ox + oy * oy + oz * oz);
        if (od3 < 0.02) { ox = st.rng() - 0.5; oy = 0.2; oz = st.rng() - 0.5; od3 = Math.sqrt(ox * ox + oy * oy + oz * oz) || 0.001; }
        var minD = oo.r + R * 0.85;
        if (od3 < minD) {
          /* 法线横向偏置：圈会被绕着推开，不会在装饰物正下方形成托底陷阱 */
          var nx4 = ox / od3, ny4 = (oy / od3) * 0.45, nz4 = oz / od3;
          var nl4 = Math.sqrt(nx4 * nx4 + ny4 * ny4 + nz4 * nz4) || 1;
          nx4 /= nl4; ny4 /= nl4; nz4 /= nl4;
          var pen2 = minD - od3;
          /* 位置修正全部给小物（质量悬殊）：圈纹丝不动，小物被顶开 */
          oo.x -= nx4 * pen2; oo.y -= ny4 * pen2; oo.z -= nz4 * pen2;
          var vrel2 = (r.vx - oo.vx) * nx4 + (r.vy - oo.vy) * ny4 + (r.vz - oo.vz) * nz4;
          if (vrel2 < 0) {
            /* 冲量几乎全给小物（质量低被撞得远），圈只吃 6% 微扰 */
            oo.vx += nx4 * (-vrel2) * 1.2; oo.vy += ny4 * (-vrel2) * 1.2; oo.vz += nz4 * (-vrel2) * 1.2;
            r.vx -= nx4 * vrel2 * 0.06; r.vy -= ny4 * vrel2 * 0.06; r.vz -= nz4 * vrel2 * 0.06;
            if (vrel2 < -0.3) kick(r, 0.6);
          }
        }
      }

      /* 柱交互：纯物理，无吸附、无漏斗——穿孔(被柱托住)/孔沿挂柱弹开/柱尖弹起；
         任何颜色都能物理套任何柱，但结算只认同色柱 */
      var threadedP = -1;
      for (var p = 0; p < pegs.length; p++) {
        var peg = pegs[p];
        var dxp = r.x - peg.x, dzp = r.z - peg.z;
        var dp = Math.sqrt(dxp * dxp + dzp * dzp);
        /* 穿孔的圈被柱孔约束：孔沿挡着横移出不去（要整个顶过柱尖才冲得走） */
        if (r.onPeg === p && r.y < PEG_H + TUBE && dp > HOLE_TOL * 0.98) {
          var cl = dp > 0.001 ? 1 / dp : 0;
          r.x = peg.x + dxp * cl * HOLE_TOL * 0.98;
          r.z = peg.z + dzp * cl * HOLE_TOL * 0.98;
          var vo = (r.vx * dxp + r.vz * dzp) * cl;
          if (vo > 0) { r.vx -= dxp * cl * vo; r.vz -= dzp * cl * vo; }
          dp = HOLE_TOL * 0.98;
        }
        if (dp < HOLE_TOL) {
          /* 柱穿进了圈孔：可以滑到柱上被托住（孔内无碰撞）；须近期被水流冲过（防鱼顶白捡） */
          if (r.y < PEG_H + 0.02 && (r.onPeg === p || st.time - st.lastPulseT < 6)) threadedP = p;
          continue;
        }
        /* 柱尖倒角：圆头柱尖只有 6cm 倒角带，圈口擦到倒角且正往下沉时沿接触法线滑进孔里——
           这是接触几何（像圆形笔尖插进戒指），不是漏斗、不是远程吸附；
           范围外一律弹开，柱身对圈没有任何牵引力 */
        if (r.y >= PEG_H - 0.03 && r.y < PEG_H + 0.06 && r.vy <= 0 &&
            dp >= HOLE_TOL && dp < HOLE_TOL + 0.06) {
          var ch = (HOLE_TOL + 0.06 - dp) * 14 * dt;
          r.x -= (dxp / dp) * ch; r.z -= (dzp / dp) * ch;
          dp -= ch;
          if (dp < HOLE_TOL) {
            if (r.y < PEG_H + 0.02 && (r.onPeg === p || st.time - st.lastPulseT < 6)) threadedP = p;
            continue;
          }
        }
        /* 孔沿挂柱 / 圈管外缘撞柱身：弹性弹开（恢复系数 0.72，只有真实冲击才翻滚）
           环形材料带 [R-TUBE, R+TUBE]，接触深度分内缘/外缘两段 */
        if (r.y < PEG_H + TUBE && dp > HOLE_TOL && dp < R + TUBE + PEG_R) {
          var holeOuter = (R - TUBE) + PEG_R;               /* 孔沿外半径 + 柱半径 */
          var pen3 = dp < holeOuter ? (dp - HOLE_TOL) : (R + TUBE + PEG_R - dp);
          var nlx = dp > 0.001 ? dxp / dp : 1, nlz = dp > 0.001 ? dzp / dp : 0;
          r.x += nlx * pen3 * 0.4; r.z += nlz * pen3 * 0.4;
          var vrel3 = r.vx * nlx + r.vz * nlz;
          if (vrel3 < 0) {
            r.vx -= nlx * vrel3 * 1.30; r.vz -= nlz * vrel3 * 1.30;
            if (vrel3 < -0.3) kick(r, 1.6 + Math.abs(vrel3) * 1.8);
          }
        }
        /* 柱尖弹性碰撞：砸到柱尖会向上弹起并被侧偏滑落（低弹+强侧偏+冷却，防在柱尖上无限弹跳） */
        if (dp > HOLE_TOL + 0.06 && dp < R * 0.9 && r.y > PEG_H - TUBE && r.y < PEG_H + TUBE * 3 && r.vy < 0 && r.tipCool <= 0) {
          var ty = r.y - PEG_H;
          var dt3 = Math.sqrt(dp * dp + ty * ty) || 0.001;
          var vyUp = Math.abs(r.vy) * 0.5 + 0.12;
          r.vy = vyUp;
          var sideX = dp > 0.015 ? dxp / dp : (st.rng() < 0.5 ? -0.8 : 0.8);
          var sideZ = dp > 0.015 ? dzp / dp : 0;
          r.vx = sideX * Math.max(0.38, vyUp * 0.85);
          r.vz = sideZ * Math.max(0.22, vyUp * 0.5);
          kick(r, 1.6);
          r.tipCool = 0.3;
        }
      }

      /* 穿孔托住 + 落定（堆叠层数 = 柱上已托住的圈数）；被顶起悬在柱上仍算穿孔 */
      r.rest = false;
      if (threadedP >= 0) {
        var below = 0;
        for (var q = 0; q < rings.length; q++) {
          var qr = rings[q];
          if (qr !== r && qr.onPeg === threadedP && qr.y < r.y - 0.02) below++;
        }
        below = Math.min(below, PEG_CAP);
        var restY = REST_Y + below * SLOT_GAP;
        if (r.y <= restY + 0.008 && r.vy <= 0) {
          /* 只在下沉时归位：上升时绝不能把圈钳回 restY，
             否则 vy 小时每帧位移 <8mm 会被反复吸回，套上的圈永远吹不起来 */
          r.y = restY;   /* 归位（含地板钳到正好 restY 的情况） */
          if (r.vy < -0.5) { r.vy = -r.vy * 0.3; kick(r, 1.2); }
          else if (r.vy < 0) r.vy = 0;
          if (!r.rest) {
            r.rest = true; r.onPeg = threadedP;
            r.wasOn = isMatched(r);   /* 只有套对的圈被冲掉才断连击 */
            if (isMatched(r)) {
              /* 落定计分：只有套对颜色、且落到比历史最高层更高的一层才给分
                 （同层反复起落 = 0 分，防「泵起-落回」无限刷分） */
              if (below > r.bestSlot) {
                r.bestSlot = below;
                st.streak++;
                var pts = 100 + 25 * Math.min(st.streak - 1, 8);
                if (r.gold) pts += 300;
                st.score += pts;
                pegs[threadedP].flash = 1;
                sfxLand(st.streak - 1);
                if (RE.ready) {
                  RE.onSnap(r, pegs[threadedP]);
                  RE.floater(r.x, r.y + 0.16, r.z, "+" + pts, r.gold ? "#f6b73c" : "#1a6f8a");
                }
                updateHUD();
              }
            } else {
              /* 错色：物理上照样挂着，但不算完成、不给分——只在落定那一下提示一次，
                 圈在柱上微抖反复进出 rest 不会反复刷提示（冲过柱尖/离开柱子才重置） */
              if (!r.nopeShown) {
                r.nopeShown = true;
                sfxNope();
                if (RE.ready) RE.floater(r.x, r.y + 0.16, r.z, "颜色不对", "#ef4655");
                updateHUD();
              }
            }
          }
        } else if (r.y < restY + 0.03 && r.vy <= 0.08) {
          /* 微速抖动：保持 rest 但不拉低高度，避免把正在起飞的圈拽回去 */
          r.rest = true; r.onPeg = threadedP;
        } else {
          /* 有效上升 → 脱开落定（已套的圈随时能被再冲起，无需连按） */
          r.rest = false; r.onPeg = threadedP;
          if (r.y > PEG_H + TUBE) r.nopeShown = false;   /* 冲过柱尖=真正离开，再落错色才再提示 */
        }
      } else {
        r.onPeg = -1;
        r.nopeShown = false;
        /* 被冲落到缸底：断连击 + 这只圈的计分层清零（重新爬层才能再得分） */
        if (r.y <= REST_Y + 0.015) {
          if (r.wasOn) {
            r.wasOn = false;
            st.streak = 0;
            sfxMiss();
            if (RE.ready) RE.floater(r.x, r.y + 0.16, r.z, "冲掉了", "rgba(255,248,236,.9)");
            updateHUD();
          }
          r.bestSlot = -1;
        }
      }
    }

    /* 圈 vs 圈：真实弹性碰撞（等质量冲量交换，恢复系数 0.72），尽量别穿模：
       碰撞半径提到外切值 2×(R+TUBE)；同心豁免收窄到「至少一圈已穿在该柱上」——
       两只自由圈在同一柱轴附近也要实打实碰撞 */
    for (var i2 = 0; i2 < rings.length; i2++) {
      var ra = rings[i2];
      for (var i3 = i2 + 1; i3 < rings.length; i3++) {
        var rb = rings[i3];
        /* 都被柱约束着：柱距与槽间距已保证不穿模，再互相推会跟柱约束打架 */
        if (ra.onPeg >= 0 && rb.onPeg >= 0) continue;
        /* 同轴垂直嵌套豁免：两圈都在同一柱孔范围内且一上一下（高度差 > 0.09）= 串进
           同一孔的嵌套关系（真实套圈玩具允许先后落进同一根柱），不互碰；
           同高度争孔 / 趴在柱脚边的圈照样实碰防穿模 */
        var concentric = false;
        for (var pp = 0; pp < pegs.length; pp++) {
          var pg = pegs[pp];
          var da = Math.sqrt((ra.x - pg.x) * (ra.x - pg.x) + (ra.z - pg.z) * (ra.z - pg.z));
          var db2 = Math.sqrt((rb.x - pg.x) * (rb.x - pg.x) + (rb.z - pg.z) * (rb.z - pg.z));
          if (da < 0.20 && db2 < 0.20 && Math.abs(ra.y - rb.y) > 0.09) { concentric = true; break; }
        }
        if (concentric) continue;
        var dxr = rb.x - ra.x, dyr = rb.y - ra.y, dzr = rb.z - ra.z;
        var dr3 = Math.sqrt(dxr * dxr + dyr * dyr + dzr * dzr) || 0.001;
        var minDr = R * 2.35;                    /* ≈0.40：接近管壁外切，静态不穿模 */
        if (dr3 >= minDr) continue;
        var nx2 = dxr / dr3, ny2 = dyr / dr3, nz2 = dzr / dr3;
        var pen = minDr - dr3;
        /* 位置/冲量修正按约束加权：已穿套的圈由柱子锚定（不动），自由圈被完全推开 */
        var wa = ra.onPeg >= 0 ? 0 : 1, wb = rb.onPeg >= 0 ? 0 : 1, wt = wa + wb;
        ra.x -= nx2 * pen * (wa / wt); ra.y -= ny2 * pen * (wa / wt); ra.z -= nz2 * pen * (wa / wt);
        rb.x += nx2 * pen * (wb / wt); rb.y += ny2 * pen * (wb / wt); rb.z += nz2 * pen * (wb / wt);
        var vrel = (rb.vx - ra.vx) * nx2 + (rb.vy - ra.vy) * ny2 + (rb.vz - ra.vz) * nz2;
        if (vrel < 0) {
          var jimp = -(1 + 0.72) * vrel / 2;
          ra.vx -= nx2 * jimp * (wa / wt); ra.vy -= ny2 * jimp * (wa / wt); ra.vz -= nz2 * jimp * (wa / wt);
          rb.vx += nx2 * jimp * (wb / wt); rb.vy += ny2 * jimp * (wb / wt); rb.vz += nz2 * jimp * (wb / wt);
          if (vrel < -0.3) {
            kick(ra, 1.4 + Math.abs(vrel) * 1.5);
            kick(rb, 1.4 + Math.abs(vrel) * 1.5);
          }
        }
      }
    }

    /* 清场计时（触发时再验一次：期间被冲掉就撤钟，重新攒齐再计） */
    checkClear();
    if (st.clearTimer >= 0 && st.time >= st.clearTimer) {
      if (allRested()) { st.clearTimer = -1; onRoundClear(); }
      else st.clearTimer = -1;
    }
  }

  /* ================= RENDER（three.js 世界） ================= */
  var RE = { ready: false, syncAll: function () { }, onSnap: function () { }, floater: function () { } };

  function initRender() {
    if (!window.THREE) { failGL("这台设备的浏览器不支持 WebGL"); return; }
    var cv = $("cv");
    var T3 = window.THREE;
    var renderer;
    var isMobile = /Mobi|Android|iPhone/i.test(navigator.userAgent || "");
    try {
      renderer = new T3.WebGLRenderer({ canvas: cv, antialias: !isMobile, alpha: true, powerPreference: "high-performance" });
    } catch (e) { failGL("WebGL 初始化失败"); return; }
    renderer.outputColorSpace = T3.SRGBColorSpace;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.6 : 2));
    renderer.setClearColor(0x000000, 0);

    var scene = new T3.Scene();
    var camera = new T3.PerspectiveCamera(40, 1, 0.1, 120);
    /* 固定正面机位：正对整机（含塑料外壳与下巴），完整入画并留白（掌机体量感） */
    var FOCUS_Y = 0.51;                       /* 视线焦点高度（外壳竖直中心） */
    var MACH_HW = 1.78;                       /* 含外壳的半宽 */
    var MACH_HH = 1.26;                       /* 含外壳/下巴的半高（(-0.72..1.74)/2） */
    function fitCamera() {
      var aspect = camera.aspect;
      var portrait = aspect < 0.9;
      var tanV = Math.tan(camera.fov * Math.PI / 360);
      var mx = portrait ? 0.5 : 0.9;          /* 左右留白 → 掌机体量 */
      var my = portrait ? 0.75 : 0.95;        /* 上下留白（桌面端以高度定距为主） */
      var dW = (MACH_HW + mx) / (tanV * Math.max(aspect, 0.35));
      var dH = (MACH_HH + my) / tanV;
      var d = Math.max(dW, dH, 2.6);
      /* 近似正面：只抬高一点点（≈6°），能瞥见水面即可 */
      camera.position.set(0, FOCUS_Y + d * 0.10, d);
      camera.lookAt(0, FOCUS_Y, 0);
      camera.updateMatrixWorld();   /* 立即刷新矩阵：首帧渲染前 RE.layoutPumps 的投影也要用 */
    }

    scene.add(new T3.HemisphereLight(0xfff6e0, 0xcfe8e8, 1.05));
    var sun = new T3.DirectionalLight(0xffffff, 0.95);
    sun.position.set(3, 6, 4);
    scene.add(sun);

    var V3 = T3.Vector3;

    /* --- 掌机外壳：彩色塑料壳（窗偏上 / 下巴加厚放按钮） + 后盖 --- */
    var TW = TANK.hw * 2, TD = TANK.hd * 2, TH = TANK.h;
    var shellMat = new T3.MeshStandardMaterial({ color: 0x2f86d6, roughness: 0.40, metalness: 0.06 });
    function roundedRect(w, h, r, cx, cy) {
      var s = new T3.Shape();
      var x0 = cx - w / 2, y0 = cy - h / 2;
      s.moveTo(x0 + r, y0);
      s.lineTo(x0 + w - r, y0); s.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
      s.lineTo(x0 + w, y0 + h - r); s.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h);
      s.lineTo(x0 + r, y0 + h); s.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r);
      s.lineTo(x0, y0 + r); s.quadraticCurveTo(x0, y0, x0 + r, y0);
      return s;
    }
    var OW = TW + 0.84, OH = TH + 0.88, OCR = 0.34;
    var OCY = ((TH + 0.20) + (-0.68)) / 2;     /* 外壳中心世界 y：上沿 1.70 / 下沿 -0.68 */
    var shellFace = roundedRect(OW, OH, OCR, 0, OCY);
    shellFace.holes.push(roundedRect(TW + 0.12, TH + 0.18, 0.10, 0, TH / 2));
    var shellGeo = new T3.ExtrudeGeometry(shellFace,
      { depth: 0.30, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.035, bevelSegments: 2, curveSegments: 10 });
    var shell = new T3.Mesh(shellGeo, shellMat);
    shell.position.z = TANK.hd + 0.02;
    scene.add(shell);
    var backGeo = new T3.ExtrudeGeometry(roundedRect(OW - 0.10, OH - 0.10, OCR - 0.05, 0, OCY),
      { depth: 0.12, bevelEnabled: false, curveSegments: 10 });
    var back = new T3.Mesh(backGeo, shellMat);
    back.position.z = -TANK.hd - 0.15;
    scene.add(back);
    /* 缸底（沙色） */
    var floor = new T3.Mesh(new T3.BoxGeometry(TW, 0.06, TD),
      new T3.MeshStandardMaterial({ color: 0xf2d8a8, roughness: 0.9 }));
    floor.position.set(0, -0.03, 0);
    scene.add(floor);
    /* 缸内彩印背景板（仿印刷水贴画：海草 / 小鱼 / 沙底 / 气泡） */
    function makeBackdropTex() {
      var c = document.createElement("canvas");
      c.width = 512; c.height = 320;
      var g = c.getContext("2d");
      var grd = g.createLinearGradient(0, 0, 0, 320);
      grd.addColorStop(0, "#a5ecf2"); grd.addColorStop(0.45, "#48bedd"); grd.addColorStop(1, "#1b7fae");
      g.fillStyle = grd; g.fillRect(0, 0, 512, 320);
      g.fillStyle = "#f4dcab";
      g.beginPath(); g.moveTo(0, 320);
      for (var x = 0; x <= 512; x += 16) g.lineTo(x, 284 + Math.sin(x * 0.05) * 8);
      g.lineTo(512, 320); g.closePath(); g.fill();
      g.strokeStyle = "rgba(23,112,88,.85)"; g.lineWidth = 10; g.lineCap = "round";
      for (var s2 = 0; s2 < 6; s2++) {
        var bx = 34 + s2 * 86 + (s2 % 2) * 22, bh = 58 + (s2 * 37) % 62;
        g.beginPath(); g.moveTo(bx, 288);
        g.quadraticCurveTo(bx + 14, 288 - bh * 0.5, bx - 6, 288 - bh);
        g.stroke();
      }
      var fishCols = ["#fb8b3c", "#f6b73c", "#ef4655", "#3fa0f8", "#a06bf8"];
      for (var f = 0; f < 7; f++) {
        var fx = 44 + (f * 97) % 432, fy = 66 + (f * 61) % 148, fr = 14 + (f * 13) % 10;
        g.globalAlpha = 0.9;
        g.fillStyle = fishCols[f % fishCols.length];
        g.beginPath(); g.ellipse(fx, fy, fr * 1.4, fr, 0, 0, 6.29); g.fill();
        g.beginPath(); g.moveTo(fx - fr * 1.3, fy);
        g.lineTo(fx - fr * 2.1, fy - fr * 0.7); g.lineTo(fx - fr * 2.1, fy + fr * 0.7);
        g.closePath(); g.fill();
        g.fillStyle = "#20242c";
        g.beginPath(); g.arc(fx + fr * 0.6, fy - fr * 0.25, 2.4, 0, 6.29); g.fill();
        g.globalAlpha = 1;
      }
      g.strokeStyle = "rgba(255,255,255,.5)"; g.lineWidth = 2;
      for (var b2 = 0; b2 < 14; b2++) {
        g.beginPath(); g.arc((b2 * 71) % 496 + 10, (b2 * 53) % 236 + 12, 3 + (b2 % 3) * 2, 0, 6.29); g.stroke();
      }
      var tex = new T3.CanvasTexture(c);
      if (T3.SRGBColorSpace) tex.colorSpace = T3.SRGBColorSpace;
      return tex;
    }
    var bg = new T3.Mesh(new T3.PlaneGeometry(TW, TH),
      new T3.MeshBasicMaterial({ map: makeBackdropTex() }));
    bg.position.set(0, TH / 2, -TANK.hd + 0.012);
    scene.add(bg);
    /* 玻璃壁（透明） */
    var glassMat = new T3.MeshBasicMaterial({ color: 0x9fe4ef, transparent: true, opacity: 0.10, side: T3.DoubleSide, depthWrite: false });
    var wallDefs = [
      { w: TW, h: TH, d: 0.02, x: 0, z: -TANK.hd },
      { w: TW, h: TH, d: 0.02, x: 0, z: TANK.hd },
      { w: 0.02, h: TH, d: TD, x: -TANK.hw, z: 0 },
      { w: 0.02, h: TH, d: TD, x: TANK.hw, z: 0 }
    ];
    for (var wi = 0; wi < wallDefs.length; wi++) {
      var wd = wallDefs[wi];
      var wall = new T3.Mesh(new T3.BoxGeometry(wd.w, wd.h, wd.d), glassMat);
      wall.position.set(wd.x, TH / 2, wd.z);
      scene.add(wall);
    }
    /* 下巴上的按钮孔（DOM 圆按钮会投影对准这里） */
    var recessMat = new T3.MeshStandardMaterial({ color: 0x143a5e, roughness: 0.7 });
    var recesses = [];
    function buildRecesses() {
      for (var i = 0; i < recesses.length; i++) scene.remove(recesses[i]);
      recesses = [];
      for (var j = 0; j < jets.length; j++) {
        var m = new T3.Mesh(new T3.CircleGeometry(0.16, 20), recessMat);
        m.position.set(jets[j].x, -0.385, TANK.hd + 0.35);
        scene.add(m);
        recesses.push(m);
      }
    }

    /* --- 水面（顶点波动） --- */
    var surfGeo = new T3.PlaneGeometry(TW, TD, 22, 14);
    var surfMat = new T3.MeshBasicMaterial({ color: 0x35d0e8, transparent: true, opacity: 0.30, side: T3.DoubleSide, depthWrite: false });
    var surf = new T3.Mesh(surfGeo, surfMat);
    surf.rotation.x = -Math.PI / 2;
    surf.position.set(0, SURF_Y, 0);
    scene.add(surf);
    var surfPos = surfGeo.attributes.position;

    /* --- 喷嘴 --- */
    var jetMeshes = [];
    function buildJets() {
      for (var i = 0; i < jetMeshes.length; i++) scene.remove(jetMeshes[i].group);
      jetMeshes = [];
      for (var j = 0; j < jets.length; j++) {
        var g = new T3.Group();
        var col = JET_COLORS[j % JET_COLORS.length];
        var nozzle = new T3.Mesh(new T3.CylinderGeometry(0.07, 0.09, 0.12, 12),
          new T3.MeshStandardMaterial({ color: 0x3a5560, roughness: 0.5 }));
        nozzle.position.set(0, 0.06, 0);
        g.add(nozzle);
        var collar = new T3.Mesh(new T3.TorusGeometry(0.075, 0.02, 8, 16),
          new T3.MeshStandardMaterial({ color: col, roughness: 0.4 }));
        collar.rotation.x = Math.PI / 2;
        collar.position.y = 0.11;
        g.add(collar);
        /* 水流：扩散锥 shader——喷幅越往上越宽，旋涡摆动 + 域扭曲折射光带（加色混合） */
        var jetUniforms = {
          uTime: { value: 0 },
          uPulse: { value: 0 },
          uColor: { value: new T3.Color(0x8fd8ef) }
        };
        var beamMat = new T3.ShaderMaterial({
          uniforms: jetUniforms,
          vertexShader: [
            "uniform float uTime; uniform float uPulse;",
            "varying vec2 vUv;",
            "void main(){",
            "  vUv = uv;",
            "  vec3 p = position;",
            "  float t = uv.y;",                                        /* 0 底 → 1 顶 */
            "  float ang = atan(p.z, p.x);",
            "  float rr = length(p.xz);",
            "  float swirl = uTime * 2.6 + t * 7.0 + sin(t * 11.0 - uTime * 4.0) * 0.8;",
            "  float amp = 0.06 + uPulse * 0.12;",
            "  p.x += sin(ang * 3.0 + swirl) * amp * t * t;",            /* 旋涡：越往上摆幅越大 */
            "  p.z += cos(ang * 2.0 - swirl * 0.8) * amp * 0.7 * t * t;",
            "  p.xz *= 1.0 + sin(uTime * 8.0 + t * 13.0 + ang * 2.0) * 0.10 * t * uPulse;",
            "  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);",
            "}"
          ].join("\n"),
          fragmentShader: [
            "uniform float uTime; uniform float uPulse; uniform vec3 uColor;",
            "varying vec2 vUv;",
            "float hash(vec2 q){ return fract(sin(dot(q, vec2(127.1,311.7))) * 43758.5453); }",
            "void main(){",
            "  float t = vUv.y;",
            "  float warp = sin(t * 17.0 - uTime * 5.0) * 0.12 + sin(vUv.x * 21.0 + uTime * 2.4) * 0.06;",  /* 域扭曲 */
            "  float band = sin((vUv.x + warp) * 17.0 + uTime * 6.5 + sin(t * 23.0 + uTime * 3.0) * 1.3);",
            "  float streak = smoothstep(0.25, 1.0, band) * 0.42;",      /* 往上跑的折射光带 */
            "  float n = hash(floor(vec2((vUv.x + warp) * 46.0, vUv.y * 60.0 - uTime * 26.0)));",
            "  float sparkle = step(0.87, n) * 0.55;",                  /* 折射颗粒闪烁 */
            "  float edge = sin(vUv.x * 3.14159);",
            "  float a = uPulse * ((1.0 - t) * 0.72 + 0.28) * (0.23 + streak + sparkle) * (0.38 + 0.62 * edge);",
            "  vec3 c = mix(uColor, vec3(1.0), streak * 0.40 + sparkle * 0.30);",
            "  gl_FragColor = vec4(c, a);",
            "}"
          ].join("\n"),
          transparent: true, depthWrite: false, side: T3.DoubleSide,
          blending: T3.AdditiveBlending
        });
        var beam = new T3.Mesh(new T3.CylinderGeometry(0.26, 0.07, TH - 0.2, 22, 16, true), beamMat);
        beam.position.y = (TH - 0.2) / 2 + 0.12;
        g.add(beam);
        /* 水面涟漪：脉冲衰减时从水孔上方扩散开的一圈波纹 */
        var splashMat = new T3.MeshBasicMaterial({ color: 0xa9eeff, transparent: true, opacity: 0,
          side: T3.DoubleSide, depthWrite: false, blending: T3.AdditiveBlending });
        var splash = new T3.Mesh(new T3.TorusGeometry(0.18, 0.018, 6, 24), splashMat);
        splash.rotation.x = Math.PI / 2;
        splash.position.y = SURF_Y - 0.01;
        g.add(splash);
        g.position.set(jets[j].x, 0, jets[j].z);
        scene.add(g);
        jetMeshes.push({ group: g, beam: beam, uni: jetUniforms, splash: splash, collar: collar });
      }
    }

    /* --- 柱 --- */
    var pegMeshes = [];
    function buildPegs() {
      for (var i = 0; i < pegMeshes.length; i++) scene.remove(pegMeshes[i].group);
      pegMeshes = [];
      for (var p = 0; p < pegs.length; p++) {
        var peg = pegs[p];
        var g = new T3.Group();
        var col = peg.col;
        var bodyCol = new T3.Color(col).lerp(new T3.Color(0xfff8ee), 0.68);
        var bodyMat = new T3.MeshStandardMaterial({ color: bodyCol, roughness: 0.45, metalness: 0.05 });
        var body = new T3.Mesh(new T3.CylinderGeometry(PEG_R, PEG_R * 1.1, PEG_H, 14), bodyMat);
        body.position.y = PEG_H / 2;
        g.add(body);
        /* 无漏斗、无喇叭口：柱子就是一根普通细柱，颜色一眼可辨（柱身淡色 + 柱尖实色） */
        var tipMat = new T3.MeshStandardMaterial({ color: col, roughness: 0.35, metalness: 0.3 });
        var tip = new T3.Mesh(new T3.SphereGeometry(PEG_R * 0.9, 14, 12), tipMat);
        tip.position.y = PEG_H + 0.15;
        g.add(tip);
        var foot = new T3.Mesh(new T3.CylinderGeometry(0.11, 0.13, 0.05, 16), tipMat);
        foot.position.y = 0.025;
        g.add(foot);
        g.position.set(peg.x, 0, peg.z);
        scene.add(g);
        pegMeshes.push({ group: g, tip: tip, flash: 0 });
      }
    }

    /* --- 圈 --- */
    var ringGeo = new T3.TorusGeometry(R, TUBE, 14, 28);
    var ringMats = {};
    function ringMat(colorIdx, gold) {
      var key = gold ? "g" : colorIdx;
      if (!ringMats[key]) {
        var col = gold ? GOLD.main : RING_COLORS[colorIdx].main;
        ringMats[key] = new T3.MeshStandardMaterial({ color: col, roughness: gold ? 0.25 : 0.4, metalness: gold ? 0.7 : 0.35 });
      }
      return ringMats[key];
    }
    var ringMeshes = [];
    function buildRings() {
      for (var i = 0; i < ringMeshes.length; i++) {
        scene.remove(ringMeshes[i].mesh);
        scene.remove(ringMeshes[i].shadow);
      }
      ringMeshes = [];
      for (var i2 = 0; i2 < rings.length; i2++) {
        var rr = rings[i2];
        var mesh = new T3.Mesh(ringGeo, ringMat(rr.color, rr.gold));
        mesh.rotation.x = Math.PI / 2;
        scene.add(mesh);
        var sh = new T3.Mesh(new T3.CircleGeometry(R * 0.95, 18),
          new T3.MeshBasicMaterial({ color: 0x1a5f70, transparent: true, opacity: 0.16, depthWrite: false }));
        sh.rotation.x = -Math.PI / 2;
        sh.position.y = 0.012;
        scene.add(sh);
        ringMeshes.push({ mesh: mesh, shadow: sh });
      }
    }

    /* --- 装饰物：小鱼 / 海星 --- */
    var obMeshes = [];
    function buildObstacles() {
      for (var i = 0; i < obMeshes.length; i++) scene.remove(obMeshes[i].group);
      obMeshes = [];
      for (var o = 0; o < obstacles.length; o++) {
        var od = obstacles[o];
        var g = new T3.Group();
        var mat = new T3.MeshStandardMaterial({ color: od.color, roughness: 0.35, metalness: 0.15 });
        if (od.type === "fish") {
          /* 塑料微缩装饰：体型只有圈的 1/3 左右 */
          var body = new T3.Mesh(new T3.SphereGeometry(0.06, 14, 12), mat);
          body.scale.set(1.15, 0.85, 0.7);
          g.add(body);
          var tail = new T3.Mesh(new T3.ConeGeometry(0.027, 0.056, 8), mat);
          tail.rotation.z = Math.PI / 2;
          tail.position.x = -0.08;
          g.add(tail);
          var eye = new T3.Mesh(new T3.SphereGeometry(0.013, 8, 8),
            new T3.MeshBasicMaterial({ color: 0x20242c }));
          eye.position.set(0.04, 0.018, 0.024);
          g.add(eye);
          var fin = new T3.Mesh(new T3.ConeGeometry(0.021, 0.036, 6), mat);
          fin.position.set(0, 0.054, 0);
          g.add(fin);
          obMeshes.push({ group: g, tail: tail, od: od });
        } else {
          var starShape = new T3.Shape();
          for (var k = 0; k < 10; k++) {
            var ang = k * Math.PI / 5 - Math.PI / 2;
            var rad = k % 2 === 0 ? 0.06 : 0.027;
            var sx = Math.cos(ang) * rad, sy = Math.sin(ang) * rad;
            if (k === 0) starShape.moveTo(sx, sy); else starShape.lineTo(sx, sy);
          }
          starShape.closePath();
          var starGeo = new T3.ExtrudeGeometry(starShape, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 1 });
          var star = new T3.Mesh(starGeo, mat);
          star.rotation.y = 0;
          g.add(star);
          obMeshes.push({ group: g, star: star, od: od });
        }
        scene.add(g);
      }
    }

    /* --- 气泡（InstancedMesh） --- */
    var bubbleGeo = new T3.SphereGeometry(1, 8, 8);
    var bubbleMat = new T3.MeshBasicMaterial({ color: 0xdffaff, transparent: true, opacity: 0.55, depthWrite: false });
    var bubbleIM = new T3.InstancedMesh(bubbleGeo, bubbleMat, 300);
    bubbleIM.instanceMatrix.setUsage(T3.DynamicDrawUsage);
    scene.add(bubbleIM);
    var dummy = new T3.Object3D();

    /* --- 特效：套圈光斑 / 浮字（DOM 层） --- */
    var fxLayer = null;
    function ensureFx() {
      if (fxLayer) return fxLayer;
      fxLayer = document.createElement("div");
      fxLayer.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:6;overflow:hidden";
      document.body.appendChild(fxLayer);
      return fxLayer;
    }
    RE.floater = function (wx, wy, wz, txt, color) {
      var p = worldToScreen(wx, wy, wz);
      if (!p) return;
      var el = document.createElement("div");
      el.textContent = txt;
      el.style.cssText = "position:absolute;font-weight:900;font-size:15px;color:" + color +
        ";text-shadow:0 1px 4px rgba(60,30,20,.3);transition:transform 1s,opacity 1s;transform:translate(-50%,-50%)";
      el.style.left = p.x + "px"; el.style.top = p.y + "px";
      ensureFx().appendChild(el);
      requestAnimationFrame(function () {
        el.style.transform = "translate(-50%,-160%)";
        el.style.opacity = "0";
      });
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1050);
    };
    RE.onSnap = function (ring, peg) {
      var pg = pegMeshes[pegs.indexOf(peg)];
      if (pg) pg.flash = 1;
    };

    var _v3 = new V3();
    function worldToScreen(wx, wy, wz) {
      _v3.set(wx, wy, wz).project(camera);
      if (_v3.z > 1) return null;
      return {
        x: (_v3.x * 0.5 + 0.5) * window.innerWidth,
        y: (-_v3.y * 0.5 + 0.5) * window.innerHeight
      };
    }

    /* --- 同步与重绘 --- */
    function syncRing(i) {
      var r = rings[i], m = ringMeshes[i];
      if (!m) return;
      m.mesh.position.set(r.x, r.y, r.z);
      if (r.state === "free") {
        m.mesh.rotation.x = Math.PI / 2 + r.rx;
        m.mesh.rotation.z = r.rz + Math.sin(r.wobble * 1.6) * 0.10;
        m.shadow.position.set(r.x, 0.012, r.z);
        var shScale = 1 - clamp(r.y / 1.5, 0, 1) * 0.55;
        m.shadow.material.opacity = 0.17 * shScale;
        m.shadow.visible = true;
      } else {
        m.mesh.rotation.x = Math.PI / 2;
        m.mesh.rotation.z = 0;
        m.shadow.visible = false;
      }
      var pop = r.pop;
      if (pop > 0) {
        var s = 1 + Math.sin(pop * Math.PI) * 0.18;
        m.mesh.scale.set(s, s, s);
      } else m.mesh.scale.set(1, 1, 1);
    }
    RE.syncAll = function () {
      buildRings(); buildPegs(); buildJets(); buildObstacles(); buildRecesses();
      for (var i = 0; i < rings.length; i++) syncRing(i);
    };

    function resize() {
      var vw = window.innerWidth, vh = window.innerHeight;
      var dpr = Math.min(window.devicePixelRatio || 1, /Mobi|Android|iPhone/i.test(navigator.userAgent || "") ? 1.6 : 2);
      renderer.setPixelRatio(dpr);
      renderer.setSize(vw, vh, false);
      camera.aspect = vw / vh;
      camera.updateProjectionMatrix();
      fitCamera();   /* 固定正面 + 自适应取距：转屏/分屏/小窗都完整入画 */
      if (RE.layoutPumps) RE.layoutPumps();
    }
    window.addEventListener("resize", resize);
    window.addEventListener("orientationchange", resize);
    if (window.visualViewport && window.visualViewport.addEventListener) {
      window.visualViewport.addEventListener("resize", resize);
    }
    resize();

    /* --- 输入：双泵按钮即全部操控（无拖拽——真机就是两只按钮） --- */

    /* --- 主循环 --- */
    var lastT = 0;
    function frame(t) {
      requestAnimationFrame(frame);
      if (!lastT) lastT = t;
      var dt = Math.min((t - lastT) / 1000, 0.033);
      lastT = t;
      if (autoMode) autoThink(dt);
      if (st.running || st.over || autoMode) stepSim(dt);
      else stepDeco(dt);
      draw(dt);
    }
    function stepDeco(dt) { /* 静态时仅水面/鱼动 */
      st.time += dt * 0.5;
      for (var ob = 0; ob < obstacles.length; ob++) {
        var o = obstacles[ob];
        if (o.type === "fish") {
          var a = st.time * o.speed + o.ph;
          o.x = o.cx + Math.cos(a) * o.rad;
          o.z = o.cz + Math.sin(a) * o.rad * 0.55;
          o.y = o.cy + Math.sin(st.time * 1.3 + o.ph) * 0.09;
        } else o.y = o.y0 + Math.sin(st.time * 0.9 + o.ph) * 0.07;
      }
    }
    function draw(dt) {
      /* 水面翻滚：多频行波 + 脉冲时叠加的湍动（不只是小起伏） */
      var pulseMax = 0;
      for (var jj0 = 0; jj0 < jets.length; jj0++) if (jets[jj0].pulse > pulseMax) pulseMax = jets[jj0].pulse;
      for (var i = 0; i < surfPos.count; i++) {
        var x0 = surfPos.getX(i), y0 = surfPos.getY(i);
        var w = Math.sin(x0 * 2.6 + st.time * 2.5) * 0.034 +
                Math.cos(y0 * 4.3 - st.time * 2.0) * 0.026 +
                Math.sin((x0 + y0) * 7.0 + st.time * 5.2) * 0.012 * (0.3 + pulseMax);
        surfPos.setZ(i, w);
      }
      surfPos.needsUpdate = true;
      surf.material.opacity = 0.28 + pulseMax * 0.10;
      /* 喷水柱：shader 参数驱动 + 水面涟漪扩散 */
      for (var j = 0; j < jets.length && j < jetMeshes.length; j++) {
        var jm = jetMeshes[j], jt = jets[j];
        jm.uni.uTime.value = st.time;
        jm.uni.uPulse.value = jt.pulse;
        jm.beam.visible = jt.pulse > 0.015;
        jm.splash.material.opacity = jt.pulse * 0.55;
        jm.splash.scale.setScalar(0.5 + (1 - jt.pulse) * 2.2);
        jm.splash.visible = jt.pulse > 0.02;
      }
      /* 柱闪光 */
      for (var p = 0; p < pegMeshes.length; p++) {
        var pm = pegMeshes[p];
        if (pm.flash > 0) {
          pm.flash = Math.max(0, pm.flash - dt * 2.2);
          pm.tip.scale.setScalar(1 + Math.sin(pm.flash * Math.PI) * 0.5);
        }
      }
      /* 气泡实例 */
      var bn = Math.min(bubbles.length, 300);
      for (var b = 0; b < 300; b++) {
        if (b < bn) {
          var bu = bubbles[b];
          var bsc = bu.pop > 0 ? bu.r * (0.22 + 0.78 * bu.pop) : bu.r;   /* 破裂时缩没 */
          dummy.position.set(bu.x, bu.y, bu.z);
          dummy.scale.set(bsc, bu.life > 0 ? bsc * 0.62 : bsc, bsc);    /* 浮面时压扁 */
        } else {
          dummy.position.set(0, -10, 0);
          dummy.scale.setScalar(0.0001);
        }
        dummy.updateMatrix();
        bubbleIM.setMatrixAt(b, dummy.matrix);
      }
      bubbleIM.instanceMatrix.needsUpdate = true;
      /* 圈同步 */
      for (var ri = 0; ri < rings.length && ri < ringMeshes.length; ri++) syncRing(ri);
      /* 装饰物姿态 */
      for (var ob = 0; ob < obMeshes.length; ob++) {
        var om = obMeshes[ob], od = om.od;
        om.group.position.set(od.x, od.y, od.z);
        if (od.type === "fish") {
          om.group.rotation.y = od.heading;
          om.tail.rotation.x = Math.sin(st.time * 9 + od.ph) * 0.5;
        } else {
          om.star.rotation.y = st.time * 0.7 + od.ph;
        }
      }
      renderer.render(scene, camera);
    }
    requestAnimationFrame(frame);

    RE.info = function () {
      return { tris: renderer.info.render.triangles, calls: renderer.info.render.calls };
    };
    RE.project = function (wx, wy, wz) {
      _v3.set(wx, wy, wz).project(camera);
      return { x: _v3.x, y: _v3.y, z: _v3.z };
    };
    /* 把 DOM 圆按钮投影到下巴水孔位置（真机手感：按钮正对水孔）；间距不够（窄屏 3 泵）则回落底栏 */
    RE.layoutPumps = function () {
      if (!HAS_DOM || !pumpBtns.length) return;
      var vw = window.innerWidth, vh = window.innerHeight;
      var bw = pumpBtns[0].offsetWidth || 84;
      var pts = [];
      for (var i = 0; i < jets.length; i++) {
        var p = RE.project(jets[i].x, -0.385, TANK.hd + 0.42);
        pts.push({ x: (p.x * 0.5 + 0.5) * vw, y: (-p.y * 0.5 + 0.5) * vh });
      }
      var onToy = true;   /* 默认投影到下巴水孔上；按钮间距不够（窄屏）才回落底栏 */
      for (i = 1; i < pts.length; i++) if (pts[i].x - pts[i - 1].x < bw + 10) onToy = false;
      for (i = 0; i < pts.length; i++) {
        var el = pumpBtns[i]; if (!el) continue;
        if (onToy && pts[i].y < vh * 0.82 && pts[i].x > bw * 0.6 + 6 && pts[i].x < vw - bw * 0.6 - 6) {
          el.classList.add("onToy");
          el.style.left = Math.round(clamp(pts[i].x, bw / 2 + 6, vw - bw / 2 - 6) - bw / 2) + "px";
          el.style.top = Math.round(pts[i].y - bw / 2) + "px";
        } else {
          el.classList.remove("onToy");
          el.style.left = ""; el.style.top = "";
        }
      }
    };
    RE.ready = true;
    RE.shaderJets = true;      /* 水流为 ShaderMaterial（冒烟断言用） */
    RE.maxBubbles = 300;
    RE.bubbleLifecycle = true; /* 气泡：残留 + 合并 + 浮面破裂 */
    RE.noFunnel = true;        /* 柱上没有任何漏斗/引力装置 */
    RE.layoutPumps();
  }

  function failGL(msg) {
    var el = $("nogl");
    if (el) {
      var m = $("noglMsg");
      if (m && msg) m.textContent = msg + "。2D 原版《水机套圈》照样好玩，去玩它吧！";
      el.style.display = "flex";
    }
  }

  /* ================= 键盘 ================= */
  function bindKeys() {
    if (!HAS_DOM) return;
    /* 手机端防误触：禁 iOS 捏合缩放与双击缩放（画布/泵钮已各自 touch-action） */
    document.addEventListener("gesturestart", function (e) { e.preventDefault(); });
    document.addEventListener("dblclick", function (e) { e.preventDefault(); });
    window.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") { e.preventDefault(); setPump(0, true); }
      else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") { e.preventDefault(); setPump(1, true); }
    });
    window.addEventListener("keyup", function (e) {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") setPump(0, false);
      else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") setPump(1, false);
    });
  }

  /* ================= AUTO 演示（?auto=1 截图用） ================= */
  function autoThink(dt) {
    autoT += dt;
    /* 左右泵交替短按：水流脉冲把圈冲起、扫动、翻滚 */
    var cyc = autoT % 1.6;
    setPump(0, cyc < 0.14);
    setPump(1, cyc >= 0.8 && cyc < 0.94);
  }

  /* ================= 启动 ================= */
  function boot() {
    if (HAS_DOM) {
      ui = {
        round: $("uiRound"), score: $("uiScore"), rings: $("uiRings"),
        mute: $("muteBtn"), hint: $("hint"), pumps: $("pumps"),
        clearBonus: $("clearBonus"), endScore: $("endScore"),
        endStars: $("endStars"), endBest: $("endBest")
      };
      var qs = (typeof location !== "undefined" && location.search) || "";
      autoMode = qs.indexOf("auto=1") >= 0;
      if (autoMode && document.documentElement.classList) document.documentElement.classList.add("autoshot");

      applyMute(mutedNow);
      ui.mute.addEventListener("click", function () { applyMute(!mutedNow); ensureAC(); });

      var btnStart = $("btnStart");
      btnStart.addEventListener("click", function () { ensureAC(); startGame(); });
      var btnNext = $("btnNext");
      btnNext.addEventListener("click", function () {
        loadRound(st.round + 1);
        st.running = true;
        hideOverlays();
      });
      var btnReplay = $("btnReplay");
      btnReplay.addEventListener("click", function () {
        loadRound(st.round);
        st.running = true;
        hideOverlays();
      });
      var btnAgain = $("btnAgain");
      btnAgain.addEventListener("click", function () {
        startGame();
      });
      bindKeys();
    }

    loadRound(0);
    st.running = false;

    if (HAS_DOM && window.THREE) {
      initRender();
    } else if (HAS_DOM && !window.THREE) {
      failGL(null);
    }

    if (autoMode) {
      startGame();
      autoT = 0;
    }
  }

  /* ================= 测试钩子 ================= */
  window.__AQUA3D = {
    state: function () { return { st: st, rings: rings, pegs: pegs, jets: jets, obstacles: obstacles, bubbles: bubbles }; },
    loadRound: loadRound,
    start: startGame,
    pump: setPump,
    mark: function () { st.lastPulseT = st.time; },
    step: stepSim,
    build: function () { if (RE.ready) RE.syncAll(); },
    info: function () { return RE.ready && RE.info ? RE.info() : null; },
    project: function (x, y, z) { return RE.ready ? RE.project(x, y, z) : null; },
    gfx: function () {
      return RE.ready ? { shaderJets: !!RE.shaderJets, maxBubbles: RE.maxBubbles || 0,
        bubbleLifecycle: !!RE.bubbleLifecycle, noFunnel: !!RE.noFunnel } : null;
    },
    matched: function () { return rings.map(isMatched); },
    auto: function () { return autoMode; }
  };

  boot();
})();
