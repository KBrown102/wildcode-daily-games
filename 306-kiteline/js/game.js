/* SC306 — 纸鸢 · 一线
 * 纯逻辑层：零 DOM、零 Canvas，可在 Node 里直接 require 做冒烟。
 * 核心：唯一连续控制量 = 线长 L（收/放），第二轴 = 沿地面走位（改锚点 ax），
 *       脉冲动词 = 抖线（抖一下鸢就爬升，花臂力）。
 *       仰角 th 由「风的平衡仰角」通过弹簧-阻尼追随 —— 风是电梯，线是半径。
 */
(function (root) {
  'use strict';

  // ── 舞台 ────────────────────────────────────────────────────────────
  var W = 900, H = 600;
  var GROUND_Y = 526;
  var A_Y = 526;                       // 锚点高度（握线的人，站在地上）
  var A_X0 = 126, A_X_MIN = 100, A_X_MAX = 268;
  var SKY_TOP = 54;                    // 鸢不许飞出屏幕顶

  // ── 线 / 鸢 ─────────────────────────────────────────────────────────
  var L_MIN = 92;
  var REEL = 112;                      // 收放线速率 px/s
  var WALK = 96;                       // 走位速率 px/s
  var TH_LO = 0.03, TH_HI = 1.32;
  var TH_BASE = 0.40;                  // 基础仰角
  var TH_WIND = 0.132;                 // 每「级」风贡献的仰角
  var TH_SAG = 0.34;                   // 满量程线长的下坠
  var K_SPRING = 3.4, DAMP = 3.0;      // 阻尼比 ≈0.81，略欠阻尼有手感
  var K_REEL = 6.4;                    // 收线抬升增益
  var K_WALK = 0.80;                   // 走位甩动注入角速度的比例
  var TUG_OM = 1.05, TUG_CD = 0.42, TUG_ARM = 7;
  var ARM_REGEN = 5.4, ARM_EXH = 22, ARM_REEL = 1.7;
  var SHEAR_H = 460;                   // 风切变参考高度

  // ── 判定 ────────────────────────────────────────────────────────────
  var R_DWELL = 38, DWELL_T = 0.36;
  var GROW = 1 / DWELL_T;              // ≈2.78/s
  var DECAY = 1.15;                    // 离开就退 —— 「一扫而过不算」
  // 「挂住」而不是「刮过」：涨速按鸢速线性衰减。实测 random 点亮时鸢速中位 115px/s、
  // strong 只有 50px/s —— 硬门槛会误伤强档，所以做斜坡：慢下来全额涨，快掠过净亏
  var V_SLOW = 34, V_FAST = 150, GROW_FLOOR = 0.22;
  function growMul(spd) {
    return clamp(1 - (num(spd, 0) - V_SLOW) / (V_FAST - V_SLOW), GROW_FLOOR, 1);
  }
  var LAMP_GAP = 84;                   // 灯之间最小间距
  var SPREAD_X = 210, SPREAD_Y = 140;  // 字条必须铺开，不许挤成一坨
  var NOOP_MARGIN = R_DWELL + 24;      // noop 轨迹禁区

  // ── 8 关递进 ────────────────────────────────────────────────────────
  var LEVELS = [
    { n: 3, lmax: 400, w0: 3.6, shear: 0.8, gust: 2.2, tg: 9.0, arm: 100, tmax: 72, walk: 0.00, bias: 0.70, climb: 0.00, name: '巷口', poem: '起风了' },
    { n: 4, lmax: 440, w0: 3.9, shear: 1.2, gust: 2.6, tg: 8.4, arm: 100, tmax: 84, walk: 0.00, bias: 0.55, climb: 0.00, name: '东墙', poem: '东风上檐' },
    { n: 5, lmax: 480, w0: 4.2, shear: 1.6, gust: 2.9, tg: 7.8, arm: 96, tmax: 96, walk: 0.35, bias: 0.42, climb: 0.16, name: '瓦上', poem: '纸鸢过墙头' },
    { n: 5, lmax: 520, w0: 4.4, shear: 2.0, gust: 3.2, tg: 7.2, arm: 94, tmax: 108, walk: 0.42, bias: 0.32, climb: 0.24, name: '晒台', poem: '一线牵高窗' },
    { n: 6, lmax: 560, w0: 4.6, shear: 2.3, gust: 3.4, tg: 6.8, arm: 92, tmax: 120, walk: 0.48, bias: 0.24, climb: 0.30, name: '过街', poem: '巷口风正暖时' },
    { n: 7, lmax: 600, w0: 4.8, shear: 2.6, gust: 3.7, tg: 6.4, arm: 88, tmax: 134, walk: 0.54, bias: 0.16, climb: 0.34, name: '檐牙', poem: '纸鸢替我看远处' },
    { n: 8, lmax: 640, w0: 5.0, shear: 2.9, gust: 4.0, tg: 6.0, arm: 84, tmax: 148, walk: 0.58, bias: 0.08, climb: 0.38, name: '高窗', poem: '一线之上风替我走' },
    { n: 9, lmax: 680, w0: 5.4, shear: 3.2, gust: 4.4, tg: 5.6, arm: 80, tmax: 162, walk: 0.62, bias: 0.00, climb: 0.42, name: '一线天', poem: '把想说的话都系在风' }
  ];

  // ── 工具 ────────────────────────────────────────────────────────────
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function push(st, ev) { if (st.events.length < 48) st.events.push(ev); }

  // 风：随高度切变 + 周期阵风（完全确定、可预告）
  function windAt(alt, t, lv) {
    var raw = lv.w0 + lv.gust * Math.sin(2 * Math.PI * num(t, 0) / lv.tg);
    return Math.max(0.1, raw + lv.shear * (num(alt, 0) / SHEAR_H));
  }
  // 天花板：鸢不许飞出屏幕顶
  function thCeil(L) {
    var s = clamp((A_Y - SKY_TOP) / Math.max(L, 1), 0.05, 1);
    return Math.min(TH_HI, Math.asin(s));
  }
  function sagOf(L, lv) { return TH_SAG * (L - L_MIN) / (lv.lmax - L_MIN); }

  // 给定线长与「裸风速」求平衡仰角的不动点（含风切变正反馈，增益 <1 必收敛）
  function thFixed(L, wRaw, lv) {
    var hi = thCeil(L), th = clamp(0.5, TH_LO, hi);
    for (var k = 0; k < 16; k++) {
      var ww = wRaw + lv.shear * (L * Math.sin(th)) / SHEAR_H;
      var nt = clamp(TH_BASE + TH_WIND * ww - sagOf(L, lv), TH_LO, hi);
      if (Math.abs(nt - th) < 1e-6) { th = nt; break; }
      th = nt;
    }
    return th;
  }

  // ── 关卡生成 ────────────────────────────────────────────────────────
  function genLamps(li, rnd) {
    var lv = LEVELS[li], out = [];
    var tries = 0;
    while (out.length < lv.n && tries < 6000) {
      tries++;
      var L = L_MIN + 34 + rnd() * (lv.lmax - L_MIN - 52);
      // 阵风相位取样：bias 越大越往阵风两端挤（早关更容易——极值处风几乎不动，好停）
      var s = rnd() * 2 - 1;
      s = (s < 0 ? -1 : 1) * Math.pow(Math.abs(s), 1 - lv.bias);
      var w = clamp(lv.w0 + lv.gust * s, 0.2, 14);
      var th = thFixed(L, w, lv);
      // 「风送不到的高度」：挂在**最大风的平衡弧之上**——等风永远等不到，
      // 只能抖一把/猛收一把，在抛物线的顶点上停那一瞬
      if (rnd() < lv.climb) {
        var thMax = thFixed(L, lv.w0 + lv.gust, lv);
        th = Math.min(thCeil(L), thMax + 0.04 + rnd() * 0.10);
      }
      var ax = A_X0;
      if (rnd() < lv.walk) ax = A_X0 + rnd() * (A_X_MAX - A_X0);
      var x = ax + L * Math.cos(th), y = A_Y - L * Math.sin(th);
      if (x < ax + 92 || x > 862 || y < 66 || y > A_Y - 56) continue;
      var ok = true;
      for (var i = 0; i < out.length; i++) {
        if (Math.hypot(x - out[i].x, y - out[i].y) < LAMP_GAP) { ok = false; break; }
      }
      if (!ok) continue;
      out.push({ i: out.length, x: x, y: y, ax: ax, L: L, th: th, w: w, e: 0, lit: false, tLit: -1 });
    }
    for (var j = 0; j < out.length; j++) out[j].i = j;
    if (out.length !== lv.n) return null;
    var x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (var m = 0; m < out.length; m++) {
      if (out[m].x < x0) x0 = out[m].x; if (out[m].x > x1) x1 = out[m].x;
      if (out[m].y < y0) y0 = out[m].y; if (out[m].y > y1) y1 = out[m].y;
    }
    var sx = 0.40 * (lv.lmax - L_MIN), sy = 0.30 * (lv.lmax - L_MIN);
    if (x1 - x0 < sx || y1 - y0 < sy) return null;
    return out;
  }

  function makeState(li, seed, lamps) {
    var lv = LEVELS[li];
    var L0 = L_MIN + 0.42 * (lv.lmax - L_MIN);
    var th0 = thFixed(L0, windAt(L0 * 0.4, 0, lv) - lv.shear * 0.4 * (L0 * 0.4) / SHEAR_H, lv);
    th0 = thFixed(L0, lv.w0 + lv.gust * Math.sin(0), lv);
    return {
      li: li, seed: seed, lv: lv, lamps: lamps,
      t: 0, tLeft: lv.tmax, over: false, win: false, score: 0,
      ax: A_X0, L: L0, th: clamp(th0, TH_LO, thCeil(L0)), om: 0,
      kx: 0, ky: 0, kvx: 0, kvy: 0, _pdt: 0, wind: lv.w0, thEq: th0,
      arm: lv.arm, armMax: lv.arm, exh: false, tugCd: 0, tugs: 0,
      in: { left: false, right: false, inn: false, out: false, tug: false },
      events: [], litOrder: [], nearIdx: -1
    };
  }

  function updateKite(st) {
    var px = st.kx, py = st.ky;
    st.kx = st.ax + st.L * Math.cos(st.th);
    st.ky = A_Y - st.L * Math.sin(st.th);
    if (px !== undefined && py !== undefined && st._pdt) {
      st.kvx = (st.kx - px) / st._pdt; st.kvy = (st.ky - py) / st._pdt;
    }
  }

  function stepRaw(st, dt) {
    var lv = st.lv;
    st._pdt = dt;
    // 走位 → 锚点横移（鸢保持空间位置不变 ⇒ 相对仰角几何抬升 dth = sin(th)/L · dAx）
    var wv = 0;
    if (st.in.left) wv -= 1;
    if (st.in.right) wv += 1;
    if (wv !== 0) {
      var nx = clamp(st.ax + wv * WALK * dt, A_X_MIN, A_X_MAX);
      var dax = nx - st.ax;
      st.ax = nx;
      if (dax !== 0) {
        // 人横移 δ 而鸢留在原处 ⇒ 相对仰角的几何速率 dθ/dt = sinθ/L · v
        var rate = (Math.sin(st.th) / st.L) * (dax / dt);
        st.th = clamp(st.th + rate * dt * 0.80, TH_LO, thCeil(st.L));
        st.om = clamp(st.om + (rate - st.om) * K_WALK * 0.28, -3.2, 3.2);
      }
    }
    // 收放线
    var rl = 0;
    if (st.in.inn) rl -= 1;
    if (st.in.out) rl += 1;
    if (rl < 0 && st.exh) rl = -0.45;               // 力竭时只能慢慢收
    if (rl !== 0) {
      var nL = clamp(st.L + rl * REEL * dt, L_MIN, lv.lmax);
      var dL = nL - st.L;
      st.L = nL;
      st.om += K_REEL * (-dL) / st.L;               // 收线 ⇒ 爬升
      var ww = windAt(st.L * Math.sin(st.th), st.t, lv);
      st.arm -= ARM_REEL * (1 + 0.18 * ww) * Math.abs(dL) / REEL;
    }
    // 抖线（脉冲动词，花臂力）
    st.tugCd = Math.max(0, st.tugCd - dt);
    // 门槛只挡「已经没劲了」，不挡「扣完会归零」——否则臂力永远花不干净，力竭这层资源形同虚设
    if (st.in.tug && st.tugCd <= 0 && !st.exh && st.arm > 0.5) {
      st.om += TUG_OM; st.arm -= TUG_ARM; st.tugCd = TUG_CD; st.tugs++;
      push(st, { k: 'tug', x: st.kx, y: st.ky });
    }
    // 臂力
    st.arm = Math.min(lv.arm, st.arm + ARM_REGEN * dt);
    if (st.arm <= 0) { st.arm = 0; if (!st.exh) { st.exh = true; push(st, { k: 'exh' }); } }
    else if (st.exh && st.arm >= ARM_EXH) { st.exh = false; push(st, { k: 'rec' }); }
    // 角度动力学
    var alt = st.L * Math.sin(st.th);
    var w = windAt(alt, st.t, lv);
    var hi = thCeil(st.L);
    var thEq = clamp(TH_BASE + TH_WIND * w - sagOf(st.L, lv), TH_LO, hi);
    st.om += (K_SPRING * (thEq - st.th) - DAMP * st.om) * dt;
    var nth = st.th + st.om * dt;
    if (nth <= TH_LO) { nth = TH_LO; st.om *= 0.35; }
    else if (nth >= hi) { nth = hi; st.om *= 0.35; }
    st.th = nth; st.wind = w; st.thEq = thEq;
    updateKite(st);
    st.t += dt;                       // 时间推进必须在这里，否则 noopSafe 会停在 t=0 的恒定风里
  }

  function update(st, dt) {
    if (!st || st.over) return st;
    dt = num(dt, 0);
    if (!(dt > 0)) return st;
    if (dt > 0.05) dt = 0.05;

    stepRaw(st, dt);

    // 字条：含住才涨、离开就退（涨速按鸢速打折 —— 刮过去不算）
    var best = -1, bestD = 1e9;
    var kspd = Math.hypot(num(st.kvx, 0), num(st.kvy, 0));
    var gm = growMul(kspd);
    for (var i = 0; i < st.lamps.length; i++) {
      var lp = st.lamps[i];
      if (lp.lit) continue;
      var d = Math.hypot(st.kx - lp.x, st.ky - lp.y);
      if (d < bestD) { bestD = d; best = i; }
      if (d < R_DWELL) {
        lp.e += GROW * gm * dt;
        if (lp.e >= 1) {
          lp.e = 1; lp.lit = true; lp.tLit = st.t;
          st.litOrder.push(i);
          push(st, { k: 'lit', i: i, x: lp.x, y: lp.y, n: st.litOrder.length });
        }
      } else if (lp.e > 0) {
        lp.e -= DECAY * dt; if (lp.e < 0) lp.e = 0;
      }
    }
    st.nearIdx = bestD < R_DWELL ? best : -1;

    st.tLeft = st.lv.tmax - st.t;
    var all = true;
    for (var j = 0; j < st.lamps.length; j++) if (!st.lamps[j].lit) { all = false; break; }
    if (all) { st.win = true; st.score = score(st); st.over = true; push(st, { k: 'win' }); }
    else if (st.tLeft <= 0) { st.tLeft = 0; st.win = false; st.score = score(st); st.over = true; push(st, { k: 'end' }); }
    return st;
  }

  function score(st) {
    if (st.over) return st.score;
    var lv = st.lv, lit = 0;
    for (var i = 0; i < st.lamps.length; i++) if (st.lamps[i].lit) lit++;
    var s = lit * 120;
    if (st.win) {
      s += 220;
      s += Math.round(200 * clamp(st.arm / lv.arm, 0, 1));
      s += Math.round(170 * clamp(st.tLeft / lv.tmax, 0, 1));
      s += Math.round(230 * clamp(1 - (st.tugs - lit) / (lit * 3 + 4), 0, 1));
    }
    return s;
  }

  function thresholds(li) {
    var lv = LEVELS[li];
    var floor = lv.n * 120 + 220;
    return [floor + Math.round(600 * 0.08), floor + Math.round(600 * 0.30), floor + Math.round(600 * 0.48)];
  }
  function starsOf(li, sc) {
    var th = thresholds(li);
    if (sc >= th[2]) return 3; if (sc >= th[1]) return 2; if (sc >= th[0]) return 1; return 0;
  }

  // noop 安全检查：把整局不操作的轨迹采出来，任何字条都不得落在这条轨迹的禁区里
  function noopSafe(li, lamps) {
    var st = makeState(li, 0, lamps.map(function (l) {
      return { i: l.i, x: l.x, y: l.y, ax: l.ax, L: l.L, th: l.th, w: l.w, e: 0, lit: false, tLit: -1 };
    }));
    updateKite(st);
    var dt = 1 / 50, T = LEVELS[li].tmax;
    for (var t = 0; t < T; t += dt) {
      stepRaw(st, dt);
      for (var i = 0; i < st.lamps.length; i++) {
        if (Math.hypot(st.kx - st.lamps[i].x, st.ky - st.lamps[i].y) < NOOP_MARGIN) return false;
      }
    }
    return true;
  }

  function start(li, seed) {
    li = clamp(li | 0, 0, LEVELS.length - 1);
    seed = (seed | 0) || 1;
    for (var a = 0; a < 260; a++) {
      var rnd = mulberry32(seed * 7919 + a * 104729 + li * 31);
      var lamps = genLamps(li, rnd);
      if (!lamps) continue;
      if (!noopSafe(li, lamps)) continue;
      var st = makeState(li, seed, lamps);
      updateKite(st);
      return st;
    }
    // 兜底：放宽到只要生成成功
    for (var b = 0; b < 400; b++) {
      var r2 = mulberry32(seed * 7919 + b * 104729 + li * 31 + 999983);
      var lp2 = genLamps(li, r2);
      if (lp2) { var s2 = makeState(li, seed, lp2); updateKite(s2); return s2; }
    }
    return null;
  }

  var API = {
    W: W, H: H, GROUND_Y: GROUND_Y, A_Y: A_Y, SKY_TOP: SKY_TOP, A_X0: A_X0, A_X_MIN: A_X_MIN, A_X_MAX: A_X_MAX,
    L_MIN: L_MIN, REEL: REEL, WALK: WALK, TH_LO: TH_LO, TH_HI: TH_HI,
    TH_BASE: TH_BASE, TH_WIND: TH_WIND, TH_SAG: TH_SAG,
    K_SPRING: K_SPRING, DAMP: DAMP, K_REEL: K_REEL,
    TUG_OM: TUG_OM, TUG_CD: TUG_CD, TUG_ARM: TUG_ARM,
    ARM_REGEN: ARM_REGEN, ARM_EXH: ARM_EXH, ARM_REEL: ARM_REEL, SHEAR_H: SHEAR_H,
    R_DWELL: R_DWELL, DWELL_T: DWELL_T, GROW: GROW, DECAY: DECAY, LAMP_GAP: LAMP_GAP,
    V_SLOW: V_SLOW, V_FAST: V_FAST, GROW_FLOOR: GROW_FLOOR, growMul: growMul,
    LEVELS: LEVELS,
    clamp: clamp, windAt: windAt, thCeil: thCeil, thFixed: thFixed, sagOf: sagOf,
    mulberry32: mulberry32, genLamps: genLamps, makeState: makeState,
    start: start, update: update, stepRaw: stepRaw, score: score,
    thresholds: thresholds, starsOf: starsOf, noopSafe: noopSafe
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.SC306 = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
