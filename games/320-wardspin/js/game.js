// 320-wardspin · 纯逻辑层（浏览器与 Node 共用，可被 require 跑冒烟）
// 玩法：中央核心 + 可旋转盾弧。弹丸从外缘沿径向飞向核心，过盾环瞬间若被盾弧罩住即弹反，
// 否则击中核心扣护盾值。连击蓄能，能量满可放脉冲清场。护盾归零则本关失败重来。
(function (global) {
  'use strict';
  var TAU = Math.PI * 2;

  var CFG = {
    cx: 300, cy: 300,
    R2: 288, R1: 150, coreR: 44, projR: 9,
    ROT_SPEED: 5.0,        // rad/s，盾旋转上限（不直接瞬移，需技巧）
    E_MAX: 100, E_PARRY: 12, PULSE_MIN: 100
  };

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function angDiff(a, b) {
    var d = (a - b) % TAU;
    if (d > Math.PI) d -= TAU;
    if (d < -Math.PI) d += TAU;
    return d;
  }
  function comboMult(c) { return 1 + Math.min(6, Math.floor(c / 5)) * 0.5; } // 1 .. 4

  var LEVELS = (typeof window !== 'undefined' && window.LEVELS) ? window.LEVELS
    : (global.LEVELS || []);

  function hasLS() { try { return typeof localStorage !== 'undefined'; } catch (e) { return false; } }
  function loadBest(idx) {
    if (!hasLS()) return null;
    try { var v = localStorage.getItem('ws320_best_' + idx); return v == null ? null : parseInt(v, 10); } catch (e) { return null; }
  }
  function saveBest(idx, score) {
    if (!hasLS()) return;
    try { var p = loadBest(idx); if (p == null || score > p) localStorage.setItem('ws320_best_' + idx, String(score)); } catch (e) { }
  }
  function loadUnlocked() {
    if (!hasLS()) return 1;
    try { var v = localStorage.getItem('ws320_unlocked'); return v == null ? 1 : Math.max(1, parseInt(v, 10)); } catch (e) { return 1; }
  }
  function unlockUpTo(idx) {
    if (!hasLS()) return;
    try { var cur = loadUnlocked(); if (idx + 1 > cur) localStorage.setItem('ws320_unlocked', String(idx + 1)); } catch (e) { }
  }

  function newGame(idx) {
    var L = LEVELS[idx];
    return {
      index: idx, level: L,
      integrity: L.integrity, maxIntegrity: L.integrity,
      energy: 0, combo: 0, bestCombo: 0, score: 0,
      hits: 0, parries: 0, pulses: 0,
      shieldAng: -Math.PI / 2,
      projectiles: [],
      events: L.events.map(function (e) { return { t: e.t, ang: e.ang, speed: e.speed, done: false }; }),
      evIdx: 0,
      time: 0, duration: L.duration,
      won: false, failed: false, over: false, stars: 0,
      best: loadBest(idx), unlocked: loadUnlocked(),
      _rng: mulberry32(7 * idx + 13)
    };
  }

  function spawnProjectile(st, e) {
    st.projectiles.push({
      ang: e.ang, r: CFG.R2, prevR: CFG.R2, vr: -e.speed,
      deflected: false, passed: false, hit: false, dead: false,
      flash: 0
    });
  }

  function doPulse(st) {
    st.energy = 0; st.pulses++;
    for (var i = 0; i < st.projectiles.length; i++) {
      var p = st.projectiles[i];
      if (!p.deflected && !p.dead && p.r > CFG.coreR) { p.dead = true; st.score += 40; }
    }
  }

  function update(st, dt, input) {
    if (st.over) return st;
    if (dt > 0.05) dt = 0.05;
    if (input) {
      if (input.aimAngle != null) {
        var d = angDiff(input.aimAngle, st.shieldAng);
        var maxStep = CFG.ROT_SPEED * dt;
        st.shieldAng += Math.abs(d) <= maxStep ? d : (d > 0 ? 1 : -1) * maxStep;
      } else if (input.rotateDir) {
        st.shieldAng += input.rotateDir * CFG.ROT_SPEED * dt;
      }
      st.shieldAng = (st.shieldAng % TAU + TAU) % TAU;
      if (input.pulse && st.energy >= CFG.PULSE_MIN) doPulse(st);
    }
    st.time += dt;

    while (st.evIdx < st.events.length && st.events[st.evIdx].t <= st.time) {
      spawnProjectile(st, st.events[st.evIdx]); st.evIdx++;
    }

    var halfW = (st.level.shieldW * Math.PI / 180) / 2;
    for (var i = 0; i < st.projectiles.length; i++) {
      var p = st.projectiles[i];
      if (p.dead) continue;
      if (!p.deflected) {
        p.prevR = p.r;
        p.r += p.vr * dt; // vr<0 向内
        if (!p.passed && p.prevR > CFG.R1 && p.r <= CFG.R1) {
          if (Math.abs(angDiff(p.ang, st.shieldAng)) <= halfW) {
            p.deflected = true; p.vr = Math.abs(p.vr);
            st.parries++; st.combo++;
            if (st.combo > st.bestCombo) st.bestCombo = st.combo;
            st.energy = Math.min(CFG.E_MAX, st.energy + CFG.E_PARRY);
            st.score += Math.round(100 * comboMult(st.combo));
            p.flash = 0.28;
          } else {
            p.passed = true;
          }
        }
        if (p.passed && !p.deflected && p.prevR > CFG.coreR && p.r <= CFG.coreR) {
          p.hit = true; p.dead = true; st.combo = 0; st.hits++;
          st.integrity--;
          if (st.integrity <= 0) { st.failed = true; st.over = true; }
        }
      } else {
        p.prevR = p.r; p.r += p.vr * dt; // 向外飞出
        if (p.r > CFG.R2 + 6) p.dead = true;
      }
      if (p.flash) p.flash = Math.max(0, p.flash - dt);
    }
    if (st.projectiles.length > 220) st.projectiles = st.projectiles.filter(function (p) { return !p.dead; });

    if (!st.over && st.evIdx >= st.events.length && st.projectiles.every(function (p) { return p.dead; })) {
      st.won = true; st.over = true;
      st.stars = starsFor(st.hits, st.index);
      saveBest(st.index, st.score); unlockUpTo(st.index); st.best = loadBest(st.index);
    }
    return st;
  }

  function starsFor(hits, idx) {
    if (hits === 0) return 3;
    if (hits <= 2) return 2;
    return 1;
  }

  // —— AI（供冒烟 / 探针使用）——
  function aiInput(st, mode) {
    if (mode === 'noop') return null;
    if (mode === 'random') {
      return { rotateDir: (st._rng() < 0.5 ? -1 : 1), pulse: false };
    }
    // strong：只盯「尚未越过盾环」的来弹，取最快到环的那颗（已越环的注定命中，不浪费转向）
    var best = null, bu = 1e9;
    for (var i = 0; i < st.projectiles.length; i++) {
      var p = st.projectiles[i];
      if (p.dead || p.deflected || p.passed) continue;
      var u = CFG.R1 * 100 + (p.r - CFG.R1) / Math.abs(p.vr);
      if (u < bu) { bu = u; best = p; }
    }
    var aim = best ? best.ang : st.shieldAng;
    var live = 0;
    for (var j = 0; j < st.projectiles.length; j++) if (!st.projectiles[j].dead && !st.projectiles[j].deflected) live++;
    var pulse = (st.energy >= CFG.E_MAX && live >= 3);
    return { aimAngle: aim, pulse: pulse };
  }

  function runAI(idx, mode, maxT) {
    var st = newGame(idx);
    var t = 0; maxT = maxT || (st.duration + 5);
    while (t < maxT && !st.over) {
      update(st, 1 / 60, aiInput(st, mode));
      t += 1 / 60;
    }
    return st;
  }

  var API = {
    CFG: CFG, LEVELS: LEVELS,
    newGame: newGame, update: update, doPulse: doPulse,
    starsFor: starsFor, comboMult: comboMult, angDiff: angDiff,
    aiInput: aiInput, runAI: runAI,
    loadBest: loadBest, loadUnlocked: loadUnlocked
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  global.Game320 = API;
})(typeof window !== 'undefined' ? window : globalThis);
