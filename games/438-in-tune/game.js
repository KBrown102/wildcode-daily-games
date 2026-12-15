/* 对音 · In Tune — 内核（UMD，零 DOM）
   调音逻辑全部在这里：拨弦试音 → 拧轴连续标量调整 → 松手锁定（拍纹停驻）
   → 合奏验收判型（准/微跑/跑）→ 五夜陪练自适应。
   node 里 require 同一份，浏览器里 window.InTune，逻辑不分叉。 */
(function (root, factory) {
  var lib = factory();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.InTune = lib;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var W = 720, H = 1120;
  var LOCK_C = 5;            // 松手锁定阈值（音分）
  var SENS = 0.55;           // 拖 1 逻辑 px = 0.55 音分
  var CLAMP_C = 220;         // 偏差上下限（音分）
  var NAMES = ['宫', '商', '角', '徵', '羽'];
  var BASE = [261.63, 293.66, 329.63, 392.00, 440.00]; // C4 D4 E4 G4 A4 五声

  /* 弦在舞台上的几何（竖屏 720×1120）：横弦一排 + 右侧弦轴列 */
  var GEO = {
    W: W, H: H,
    x0: 74, x1: 560, pegX: 606, pegR: 26,
    bandCY: 636, gap: 108, hitR: 30
  };

  /* 五夜：弦数 3→5、偏差 110→26、方向提示第三夜起关闭（靠拍纹流向） */
  var NIGHTS = [
    { n: 1, strings: 3, minC: 55, maxC: 110, showDir: true },
    { n: 2, strings: 4, minC: 30, maxC: 70, showDir: true },
    { n: 3, strings: 5, minC: 16, maxC: 45, showDir: false },
    { n: 4, strings: 5, minC: 11, maxC: 34, showDir: false },
    { n: 5, strings: 5, minC: 8, maxC: 26, showDir: false }
  ];

  function makeRng(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s ^= s << 13; s >>>= 0;
      s ^= s >>> 17;
      s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  }

  function stringYs(n) {
    var out = [];
    var cy = GEO.bandCY, gap = GEO.gap;
    if (n >= 5) gap = 100;
    for (var i = 0; i < n; i++) out.push(Math.round(cy + (i - (n - 1) / 2) * gap));
    return out;
  }

  function hzOf(base, cents) { return base * Math.pow(2, cents / 1200); }

  function createNight(idx, seed, rangeOv) {
    var cfg = NIGHTS[Math.max(0, Math.min(NIGHTS.length - 1, idx | 0))];
    cfg = {
      n: cfg.n, strings: cfg.strings,
      minC: rangeOv ? Math.max(6, Math.round(rangeOv.minC)) : cfg.minC,
      maxC: rangeOv ? Math.max(cfg.minC, Math.round(rangeOv.maxC)) : cfg.maxC,
      showDir: cfg.showDir
    };
    if (cfg.maxC < cfg.minC + 6) cfg.maxC = cfg.minC + 6;
    var rand = makeRng((seed >>> 0) || 1);
    var st = {
      night: cfg.n, cfg: cfg, seed: (seed >>> 0) || 1, rand: rand,
      strings: [], ys: stringYs(cfg.strings),
      time: 0, status: 'run', reason: '',
      score: 0, locks: 0, firstTryCount: 0,
      adaptive: { attempts: 0, sum: 0 },
      final: 0, stars: 0, avgR: 0, classes: [],
      ensembleDone: false, ev: []
    };
    // 每根弦都带真实偏差（minC ≥ 8 > LOCK，绝不会「开局即准」），符号随机
    for (var i = 0; i < cfg.strings; i++) {
      var mag = cfg.minC + rand() * (cfg.maxC - cfg.minC);
      var det = (rand() < 0.5 ? -1 : 1) * Math.round(mag * 10) / 10;
      st.strings.push({
        i: i, name: NAMES[i], baseHz: BASE[i], det: det,
        locked: false, lockDet: 0, attempts: 0, firstTry: false,
        pluckT: -9, energy: 0, pegA: det * 0.012, wavePhase: rand() * 6.28
      });
    }
    return st;
  }

  function nextUnlocked(st) {
    for (var i = 0; i < st.strings.length; i++) if (!st.strings[i].locked) return st.strings[i];
    return null;
  }

  function allLocked(st) { return !nextUnlocked(st); }

  function findString(st, i) {
    return (i >= 0 && i < st.strings.length) ? st.strings[i] : null;
  }

  /* 拨弦：试音（锁定后也允许，算排练） */
  function pluck(st, i) {
    var s = findString(st, i);
    if (!s || st.status !== 'run') return null;
    s.pluckT = 0;
    s.energy = 1;
    var ev = { t: 'pluck', i: i, det: s.det, locked: s.locked, hz: hzOf(s.baseHz, s.det) };
    st.ev.push(ev);
    return ev;
  }

  /* 拧轴：连续标量调整。dCents 正 = 拧紧（音升高） */
  function adjust(st, i, dCents) {
    var s = findString(st, i);
    if (!s || s.locked || st.status !== 'run') return null;
    s.det = Math.max(-CLAMP_C, Math.min(CLAMP_C, s.det + dCents));
    s.det = Math.round(s.det * 10) / 10;
    s.pegA = s.det * 0.012;
    var ev = { t: 'adjust', i: i, det: s.det };
    st.ev.push(ev);
    return ev;
  }

  /* 松手：拖动过才计数；|det|≤LOCK 即锁定并计分，否则滑脱（不惩罚，只记尝试） */
  function release(st, i, moved) {
    var s = findString(st, i);
    if (!s || s.locked || st.status !== 'run') return null;
    var r = Math.abs(s.det);
    if (!moved) { var ev0 = { t: 'listen', i: i, det: s.det }; st.ev.push(ev0); return ev0; }
    if (r <= LOCK_C) {
      s.locked = true; s.lockDet = s.det;
      s.firstTry = s.attempts === 0;
      var acc = 1 - r / LOCK_C;
      var gain = 60 + Math.round(40 * acc);
      if (s.firstTry) gain += 50;
      st.score += gain;
      st.locks++;
      if (s.firstTry) st.firstTryCount++;
      st.adaptive.sum += r;
      st.energy = 0.7;
      var ev = { t: 'lock', i: i, det: s.det, gain: gain, firstTry: s.firstTry, complete: allLocked(st) };
      st.ev.push(ev);
      return ev;
    }
    s.attempts++;
    st.adaptive.attempts++;
    var ev2 = { t: 'slip', i: i, det: s.det };
    st.ev.push(ev2);
    return ev2;
  }

  /* 合奏验收：判型（对象不变，只归类）——准 ≤1.5¢ / 微跑 ≤3.5¢ / 跑 >3.5¢ */
  function ensemble(st) {
    if (st.status !== 'run' || !allLocked(st)) return null;
    var classes = [], off = 0, sum = 0;
    for (var i = 0; i < st.strings.length; i++) {
      var r = Math.abs(st.strings[i].lockDet);
      var c = r <= 1.5 ? 'pure' : (r <= 3.5 ? 'near' : 'off');
      if (c === 'off') off++;
      sum += r;
      classes.push(c);
    }
    st.classes = classes;
    st.avgR = Math.round(sum / st.strings.length * 10) / 10;
    st.stars = off === 0 ? 3 : (off <= 1 ? 2 : 1);
    st.status = 'done'; st.reason = 'finale';
    st.final = st.score;                 // 先冻结，演出不再改分
    st.ensembleDone = true;
    var ev = { t: 'end', stars: st.stars, avgR: st.avgR, classes: classes, off: off };
    st.ev.push(ev);
    return ev;
  }

  /* 陪练自适应：校得准且干脆 → 下一夜偏差收窄；反复滑脱 → 放宽一点 */
  function nextRange(st) {
    var locks = Math.max(1, st.locks);
    var per = st.adaptive.attempts / locks;
    var avgR = st.adaptive.sum / locks;
    var f = 1;
    if (avgR <= 1.3 && per <= 0.5) f = 0.82;
    else if (per >= 2.5) f = 1.22;
    f = Math.max(0.55, Math.min(1.6, f));
    var lo = Math.max(6, Math.round(st.cfg.minC * f));
    var hi = Math.max(lo + 8, Math.round(st.cfg.maxC * f));
    return { minC: lo, maxC: hi };
  }

  /* 方向提示：音偏高 / 偏低。拍纹流向 = 应该拧的方向（低 → 右拧紧，高 → 左拧松） */
  function dirOf(det) {
    return det > 0.5 ? 'high' : (det < -0.5 ? 'low' : 'ok');
  }

  function stats(st) {
    var out = {
      night: st.night, score: st.score, locked: st.locks,
      total: st.strings.length, status: st.status, reason: st.reason,
      stars: st.stars, final: st.final, avgR: st.avgR, classes: st.classes,
      firstTry: st.firstTryCount, showDir: st.cfg.showDir,
      strings: []
    };
    for (var i = 0; i < st.strings.length; i++) {
      var s = st.strings[i];
      out.strings.push({
        det: s.det, locked: s.locked, lockDet: s.lockDet,
        attempts: s.attempts, dir: s.locked ? 'ok' : dirOf(s.det)
      });
    }
    return out;
  }

  function step(st, dt) {
    dt = Math.max(0, Math.min(0.05, dt || 0));
    st.time += dt;
    for (var i = 0; i < st.strings.length; i++) {
      var s = st.strings[i];
      s.pluckT += dt;
      if (s.energy > 0) s.energy = Math.max(0, s.energy - dt * (s.locked ? 0.9 : 0.45));
      s.wavePhase += dt * (0.5 + Math.min(6, Math.abs(s.det) * 0.12));
    }
    return st;
  }

  /* 演示 / 自动截图机器人：拨 → 听 → 拧到准 → 松手，只做「人会做」的动作 */
  function demoStep(st, dt, acc) {
    acc = acc || { phase: 'wait', si: -1, wait: 0.15, moved: 0 };
    if (st.status !== 'run') return acc;
    acc.wait -= dt;
    if (acc.wait > 0) return acc;
    if (acc.phase === 'wait') {
      var s = nextUnlocked(st);
      if (!s) return acc;
      acc.si = s.i; acc.phase = 'pluck'; acc.wait = 0;
      return acc;
    }
    if (acc.phase === 'pluck') {
      pluck(st, acc.si);
      acc.phase = 'listen'; acc.wait = st.strings.length > 3 ? 0.5 : 0.8;
      return acc;
    }
    if (acc.phase === 'listen') { acc.phase = 'turn'; acc.wait = 0; return acc; }
    if (acc.phase === 'turn') {
      var s2 = st.strings[acc.si];
      var speed = Math.min(110, 24 + Math.abs(s2.det) * 2.2);   // 音分/秒
      var d = Math.sign(-s2.det) * speed * dt;
      adjust(st, acc.si, d);
      if (Math.abs(s2.det) <= 2.6) { acc.phase = 'release'; acc.wait = 0; }
      else acc.wait = 0;
      return acc;
    }
    if (acc.phase === 'release') {
      release(st, acc.si, true);
      acc.phase = 'wait'; acc.si = -1;
      acc.wait = st.strings.length > 3 ? 0.45 : 0.9;
      return acc;
    }
    return acc;
  }

  return {
    W: W, H: H, LOCK_C: LOCK_C, SENS: SENS, CLAMP_C: CLAMP_C,
    GEO: GEO, NAMES: NAMES, BASE: BASE, NIGHTS: NIGHTS,
    createNight: createNight, step: step, demoStep: demoStep,
    pluck: pluck, adjust: adjust, release: release,
    ensemble: ensemble, nextRange: nextRange, dirOf: dirOf,
    hzOf: hzOf, stringYs: stringYs, stats: stats, allLocked: allLocked, nextUnlocked: nextUnlocked
  };
});
