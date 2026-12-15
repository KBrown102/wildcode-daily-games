/*
 * 定格 · 卡准绿区  —  核心逻辑（UMD：浏览器挂 window.StopCore，Node 可 require 跑测试）
 * 零 DOM / 零 Canvas / 零 Audio 依赖。坐标全部归一化 0..1，由 render 层换算成像素。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.StopCore = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function makeStorage(opts) {
    if (opts && opts.storage) return opts.storage;
    try { if (typeof localStorage !== 'undefined') return localStorage; } catch (e) {}
    return null;
  }

  function createGame(opts) {
    opts = opts || {};
    var storage = makeStorage(opts);
    var KEY = 'stopzone_best_v1';

    function loadBest() {
      if (!storage) return { score: 0, streak: 0 };
      try {
        var s = storage.getItem(KEY);
        if (s) {
          var o = JSON.parse(s);
          return { score: o.score | 0, streak: o.streak | 0 };
        }
      } catch (e) {}
      return { score: 0, streak: 0 };
    }
    function saveBest(b) {
      if (!storage) return;
      try { storage.setItem(KEY, JSON.stringify(b)); } catch (e) {}
    }

    var state = {
      phase: 'ready',        // ready | sweeping | over
      marker: 0.5,
      dir: 1,
      speed: 0.9,            // 归一化单位 / 秒（0..1 横条宽）
      zoneStart: 0.3,
      zoneEnd: 0.62,
      perfectHalf: 0.04,
      level: 1,
      score: 0,
      streak: 0,
      comboMult: 1,
      lastResult: null,      // 'perfect' | 'good' | 'miss'
      lastGain: 0,
      best: loadBest(),
      newBest: false,
      effects: [],           // 粒子 / 飘字（归一化坐标）
      shake: 0,
      flash: 0,              // 0..1 失误红闪
      green: 0,              // 0..1 命中绿脉冲
      time: 0
    };

    function rand(a, b) { return a + Math.random() * (b - a); }

    function setupRound() {
      var lvl = state.level;
      state.speed = Math.min(0.9 + (lvl - 1) * 0.07, 2.4);
      var zw = Math.max(0.10, 0.34 - (lvl - 1) * 0.013);
      state.zoneStart = rand(0.06, 0.94 - zw);
      state.zoneEnd = state.zoneStart + zw;
      state.perfectHalf = zw * 0.22;
      // 指针从绿区外侧起手，朝绿区方向移动
      if (state.zoneStart > 0.5) { state.marker = 0.0; state.dir = 1; }
      else { state.marker = 1.0; state.dir = -1; }
    }

    function start() {
      state.phase = 'sweeping';
      state.level = 1;
      state.score = 0;
      state.streak = 0;
      state.comboMult = 1;
      state.lastResult = null;
      state.lastGain = 0;
      state.newBest = false;
      state.effects.length = 0;
      state.shake = 0;
      state.flash = 0;
      state.green = 0;
      setupRound();
    }

    function reset() {
      state.phase = 'ready';
      state.marker = 0.5;
      state.score = 0;
      state.streak = 0;
      state.level = 1;
      state.lastResult = null;
      state.effects.length = 0;
      state.shake = 0;
      state.flash = 0;
      state.green = 0;
      state.best = loadBest();
    }

    function addSpark(nx, color, n) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2;
        var sp = rand(0.15, 0.55);
        state.effects.push({
          type: 'spark', x: nx, y: 0.5,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.1,
          t: 0, life: rand(0.35, 0.7), color: color
        });
      }
    }

    function onTap() {
      if (state.phase === 'ready') { start(); return; }
      if (state.phase === 'over') { start(); return; }
      if (state.phase !== 'sweeping') return;

      var m = state.marker;
      var center = (state.zoneStart + state.zoneEnd) / 2;

      if (m >= state.zoneStart && m <= state.zoneEnd) {
        var dist = Math.abs(m - center);
        var result, base;
        if (dist <= state.perfectHalf) { result = 'perfect'; base = 200; }
        else { result = 'good'; base = 100; }
        state.streak += 1;
        state.comboMult = Math.min(1 + (state.streak - 1) * 0.1, 5);
        var gain = Math.round(base * state.comboMult);
        state.score += gain;
        state.lastResult = result;
        state.lastGain = gain;
        state.green = 1;
        state.newBest = state.score > state.best.score;
        if (state.score > state.best.score) state.best.score = state.score;
        if (state.streak > state.best.streak) state.best.streak = state.streak;
        saveBest(state.best);

        var col = result === 'perfect' ? '#9dffb0' : '#7fe3ff';
        addSpark(center, col, result === 'perfect' ? 16 : 11);
        state.effects.push({ type: 'float', x: center, y: 0.42, vy: -0.28, t: 0, life: 0.9, text: '+' + gain, color: col });
        if (result === 'perfect') {
          state.effects.push({ type: 'float', x: center, y: 0.37, vy: -0.2, t: 0, life: 1.0, text: 'PERFECT', color: '#fff6a8' });
        }
        state.level += 1;
        setupRound();
      } else {
        state.lastResult = 'miss';
        state.lastGain = 0;
        state.streak = 0;
        state.comboMult = 1;
        state.phase = 'over';
        state.shake = 1;
        state.flash = 1;
        state.newBest = state.score > state.best.score;
        if (state.score > state.best.score) state.best.score = state.score;
        saveBest(state.best);
        addSpark(m, '#ff6b6b', 14);
      }
    }

    function update(dt) {
      if (dt > 0.05) dt = 0.05; // 失焦回来不要瞬移
      state.time += dt;
      if (state.phase === 'sweeping') {
        state.marker += state.dir * state.speed * dt;
        if (state.marker >= 1) { state.marker = 1; state.dir = -1; }
        else if (state.marker <= 0) { state.marker = 0; state.dir = 1; }
      }
      for (var i = state.effects.length - 1; i >= 0; i--) {
        var e = state.effects[i];
        e.t += dt;
        e.x += (e.vx || 0) * dt;
        e.y += (e.vy || 0) * dt;
        if (e.type === 'spark') e.vy += 0.9 * dt; // 重力
        if (e.t >= e.life) state.effects.splice(i, 1);
      }
      if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 2.2);
      if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 2.0);
      if (state.green > 0) state.green = Math.max(0, state.green - dt * 2.4);
    }

    return {
      state: state,
      update: update,
      onTap: onTap,
      start: start,
      reset: reset
    };
  }

  return { createGame: createGame };
});
