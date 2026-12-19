/* 翻瓶 · Bottle Flip —— 纯 UMD 真物理内核（无 DOM，固定步进，seeded 确定性）
 * 真物理：抛射走重力抛物线；瓶子持续自转且角速度按帧率无关衰减；
 * 落地瞬间按「瓶身与竖直夹角」+「残余角速度」双阈值判定立住 / 倾倒 / 落空。
 * noop 恒 0：不抛瓶就不消耗次数、不得分。
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BottleSim = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var W = 960, H = 620;
  var GROUND_Y = 500;          // 台面顶线
  var LAUNCH_X = 180;          // 抛出点
  var LAUNCH_Y = GROUND_Y - 46;
  var PAD_BASE_X = 460;        // 目标台面中心
  var PAD_BASE_W = 200;        // 目标台面初始宽度
  var G = 1200;                // 重力 px/s²
  var BW = 40, BH = 92;        // 瓶子碰撞尺寸（质心到瓶底约 BH/2）
  var K_OMEGA = 2.5;           // 角速度指数衰减系数（e^{-K t}）
  var CHARGE_RATE = 1.1;       // 蓄力条往复速度（0→1 用 ~0.9s）
  var THROWS = 15;             // 一局瓶数
  var SETTLE = 0.18;           // 落地后底部撞击的稳定窗口（s）

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function norm(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
  function finite(v, fb) { return typeof v === 'number' && isFinite(v) ? v : fb; }
  function seed(s) { var a = (s || 1) >>> 0; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  // 难度曲线：角度容差温和收紧到 0.26（保证恒有窗口）；转速阈值保持宽松
  // （转速本质是「转了几圈」的副产品，收紧它会让关卡无解）。真正的难度来自
  // 台面收窄 + 风扰 + 台面中心漂移，都作用在上手难度而非可行性上。
  function tolAngle(lvl) { return Math.max(0.26, 0.52 - lvl * 0.022); }
  function tolSpin(lvl) { return Math.max(3.2, 4.2 - lvl * 0.08); }
  function padWidth(lvl) { return Math.max(90, PAD_BASE_W - lvl * 9); }

  function freshBottle() {
    return { x: LAUNCH_X, y: LAUNCH_Y, vx: 0, vy: 0, theta: 0, omega: 0,
             inFlight: false, landed: false, outcome: null, resetTimer: 0 };
  }

  function create(rngSeed) {
    var st = {
      phase: 'ready', throwsLeft: THROWS, combo: 0, bestCombo: 0, score: 0,
      perfects: 0, charms: 0, lvl: 0,
      power: 0, chargeDir: 1, charging: false,
      bottle: freshBottle(),
      pad: { x: PAD_BASE_X, w: PAD_BASE_W, y: GROUND_Y },
      wind: 0, windOn: false,
      events: [], elapsed: 0, rng: seed(rngSeed || 1),
      lastAngleErr: 0, lastSpinErr: 0, lastPadHit: false, lastPerfect: false
    };
    return st;
  }

  function start(st) { if (st) { st.phase = 'playing'; } return st; }

  function beginCharge(st) {
    if (!st || st.phase !== 'playing') return false;
    var b = st.bottle;
    if (b.inFlight || b.resetTimer > 0) return false;
    st.charging = true; st.power = 0; st.chargeDir = 1;
    return true;
  }

  function launchAt(st, power) {
    if (!st || st.phase !== 'playing') return false;
    var b = st.bottle;
    if (b.inFlight || b.resetTimer > 0) return false;
    power = clamp(finite(power, 0.5), 0, 1);
    st.charging = false;
    st.throwsLeft = Math.max(0, st.throwsLeft - 1);
    b.x = LAUNCH_X; b.y = LAUNCH_Y;
    b.vx = 250 + power * 210;             // 水平初速
    b.vy = -(430 + power * 90);           // 上抛初速（仰角固定）
    b.theta = 0;                          // 起始直立
    b.omega = 10 + power * 16;            // 初始角速度（顺时针）
    b.inFlight = true; b.landed = false; b.outcome = null; b.resetTimer = 0;
    st.power = power;
    st.lastPerfect = false;
    st.events.push({ type: 'throw', power: power });
    return true;
  }

  function release(st) {
    if (!st || !st.charging) return false;
    return launchAt(st, st.power);
  }

  // 纯预测：不改状态，返回轨迹采样与预测落点判定（供瞄准线）
  function predict(st, power) {
    if (!st) return null;
    power = clamp(finite(power, 0.5), 0, 1);
    var x = LAUNCH_X, y = LAUNCH_Y, vx = 250 + power * 210, vy = -(430 + power * 90),
        theta = 0, omega = 10 + power * 16, dt = 1 / 120, pts = [], wind = st.windOn ? st.wind : 0;
    for (var i = 0; i < 240; i++) {
      vx += wind * dt; vy += G * dt;
      x += vx * dt; y += vy * dt;
      omega *= Math.pow(0.5, K_OMEGA * dt * (1 / Math.LN2)); // = e^{-K t}，帧率无关
      theta += omega * dt;
      if (i % 7 === 0) pts.push({ x: x, y: y });
      if (y + BH / 2 >= GROUND_Y && vy > 0) break;
    }
    var ang = Math.abs(norm(theta)), spn = Math.abs(omega);
    var inPad = Math.abs(x - st.pad.x) <= st.pad.w / 2;
    return { pts: pts, landX: x, theta: theta, angleErr: ang, spinErr: spn,
             inPad: inPad, ok: inPad && ang < tolAngle(st.lvl) && spn < tolSpin(st.lvl) };
  }

  function advancePad(st) {
    st.lvl = Math.min(12, st.lvl + 1);
    st.pad.w = padWidth(st.lvl);
    // 台面中心在基准附近小幅漂移，保持新鲜感（确定性）
    st.pad.x = PAD_BASE_X + Math.round((st.rng() - 0.5) * 60);
    st.windOn = st.combo >= 4;
    st.wind = st.windOn ? Math.round((st.rng() < 0.5 ? -1 : 1) * (70 + st.rng() * 90)) : 0;
  }

  function resolveLanding(st) {
    var b = st.bottle;
    b.inFlight = false; b.landed = true;
    var ang = Math.abs(norm(b.theta)), spn = Math.abs(b.omega);
    // 稳定窗口：角度正但转速过快，落地后仍会翻倒 → 用 settleAngle 统一判定
    var settleAng = Math.abs(norm(b.theta + b.omega * SETTLE * 0.5));
    var inPad = Math.abs(b.x - st.pad.x) <= st.pad.w / 2;
    st.lastAngleErr = ang; st.lastSpinErr = spn; st.lastPadHit = inPad;
    st.lastPerfect = false;

    if (!inPad) {
      b.outcome = 'miss'; st.combo = 0;
      st.events.push({ type: 'land-fail', reason: 'miss' });
    } else if (settleAng < tolAngle(st.lvl) && spn < tolSpin(st.lvl)) {
      b.outcome = 'stand';
      st.combo++; st.bestCombo = Math.max(st.bestCombo, st.combo);
      var perfect = ang < 0.16 && Math.abs(b.x - st.pad.x) < st.pad.w * 0.14;
      st.lastPerfect = perfect;
      if (perfect) { st.perfects++; if (st.perfects % 3 === 0) st.charms = Math.min(2, st.charms + 1); }
      var mult = 1 + Math.min(st.combo - 1, 10) * 0.15;
      var gain = Math.round((100 + (perfect ? 150 : 0) + st.lvl * 8) * mult);
      st.score += gain;
      advancePad(st);
      st.events.push({ type: 'land-ok', gain: gain, combo: st.combo, perfect: perfect, charm: st.charms });
    } else {
      // 稳手护符：把一次倾倒救成「勉强立住」（半分、连击不断）
      if (st.charms > 0) {
        st.charms--;
        b.outcome = 'save';
        var g2 = Math.round(50 * (1 + Math.min(st.combo, 10) * 0.15));
        st.score += g2;
        st.events.push({ type: 'save', gain: g2, charms: st.charms });
      } else {
        b.outcome = 'tip'; st.combo = 0;
        st.events.push({ type: 'land-fail', reason: settleAng >= tolAngle(st.lvl) ? 'tip' : 'spin' });
      }
    }
    b.vx = 0; b.vy = 0;
    b.resetTimer = b.outcome === 'stand' || b.outcome === 'save' ? 0.85 : 1.05;
    if (st.throwsLeft <= 0) {
      // 次数耗尽，等复位动画结束后结算（由 step 触发 over）
      st._pendingOver = true;
    }
  }

  function step(st, dt) {
    if (!st || st.phase !== 'playing') return;
    dt = clamp(finite(dt, 1 / 120), 0, 0.05);
    st.elapsed += dt;
    var b = st.bottle;

    if (st.charging && !b.inFlight && b.resetTimer <= 0) {
      st.power += st.chargeDir * CHARGE_RATE * dt;
      if (st.power >= 1) { st.power = 1; st.chargeDir = -1; }
      else if (st.power <= 0) { st.power = 0; st.chargeDir = 1; }
    }

    if (b.inFlight) {
      var wind = st.windOn ? st.wind : 0;
      b.vx += wind * dt; b.vy += G * dt;
      b.x += b.vx * dt; b.y += b.vy * dt;
      b.omega *= Math.pow(0.5, K_OMEGA * dt * (1 / Math.LN2)); // e^{-K t}
      b.theta += b.omega * dt;
      // 非有限守卫：绝不让 NaN 冲进物理
      if (!isFinite(b.x) || !isFinite(b.y) || !isFinite(b.theta) || !isFinite(b.omega)) {
        b.x = LAUNCH_X; b.y = LAUNCH_Y; b.vx = 0; b.vy = 0; b.omega = 0; b.theta = 0;
        b.inFlight = false; b.outcome = 'miss'; st.combo = 0;
        st.events.push({ type: 'land-fail', reason: 'nan' });
      } else if (b.y + BH / 2 >= GROUND_Y && b.vy > 0) {
        b.y = GROUND_Y - BH / 2;
        resolveLanding(st);
      }
    } else if (b.resetTimer > 0) {
      b.resetTimer = Math.max(0, b.resetTimer - dt);
      if (b.resetTimer === 0) {
        b.x = LAUNCH_X; b.y = LAUNCH_Y; b.vx = 0; b.vy = 0;
        b.theta = 0; b.omega = 0; b.inFlight = false; b.landed = false; b.outcome = null;
        if (st._pendingOver) { st._pendingOver = false; st.phase = 'over'; st.events.push({ type: 'over' }); }
      }
    }
  }

  return {
    W: W, H: H, GROUND_Y: GROUND_Y, LAUNCH_X: LAUNCH_X, LAUNCH_Y: LAUNCH_Y,
    PAD_BASE_X: PAD_BASE_X, PAD_BASE_W: PAD_BASE_W, G: G, BW: BW, BH: BH,
    THROWS: THROWS, CHARGE_RATE: CHARGE_RATE, K_OMEGA: K_OMEGA, STEP: 1 / 120,
    tolAngle: tolAngle, tolSpin: tolSpin, padWidth: padWidth, norm: norm,
    create: create, start: start, beginCharge: beginCharge, release: release,
    launchAt: launchAt, predict: predict, step: step
  };
});
