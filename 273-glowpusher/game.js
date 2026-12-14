/*
 * 流光推台 · 推石成光  —  game.js
 * 纯逻辑层（零 DOM 依赖，可在 Node 里 require 跑测试）。
 * 视觉 / 输入 / 音频在 render.js 与 index.html。
 *
 * 玩法：七列光石推台。点一列把发光石落到该列最里（后）端，
 * 推台每隔一段时间整体前推一格，前缘的光石被推下崖即「收集」，
 * 迸光 + 奏五声音阶、按连击叠分。无倒计时、无惩罚、随时重来。
 */
(function (global) {
  'use strict';

  var COLS = 7;
  var DEPTH = 8;          // 列深度（行），row 0 = 崖边，DEPTH-1 = 最里端
  var BASE_PUSH = 1500;   // 推台周期（ms）
  var MIN_PUSH = 720;
  var PUSH_STEP = 70;     // 每升一级缩短的推台周期
  var DROP_CD = 130;      // 落子冷却（ms）
  var COMBO_WINDOW = 1700;
  var MAX_MULT = 5;
  var BASE_VALUE = 10;
  var LEVEL_GOAL = 180;   // 每升一级所需光量

  // 视觉色相（列 -> 色相），暖调为主的七色
  var HUES = [40, 24, 52, 150, 175, 282, 330];
  // 五声音阶（C 大调五声）跨两个八度，列 -> 频率（Hz）
  var PITCHES = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33];

  function makeGrid() {
    var g = [];
    for (var c = 0; c < COLS; c++) g.push(new Array(DEPTH).fill(null));
    return g;
  }

  function loadBest(S, storage) {
    try {
      if (storage) {
        var b = parseInt(storage.getItem('glowpusher_best') || '0', 10);
        if (!isNaN(b)) S.best = b;
      }
    } catch (e) {}
  }
  function saveBest(S, storage) {
    try {
      if (storage && S.score > S.best) {
        S.best = S.score;
        storage.setItem('glowpusher_best', String(S.best));
      }
    } catch (e) {}
  }

  function createGame(opts) {
    opts = opts || {};
    var storage = opts.storage || (typeof global !== 'undefined' && global.localStorage ? global.localStorage : null);

    var S = {
      phase: 'menu',
      score: 0, best: 0,
      combo: 0, maxCombo: 0, mult: 1,
      level: 1, light: 0,
      cols: COLS, depth: DEPTH,
      grid: makeGrid(),
      pushTimer: 0, pushInterval: BASE_PUSH,
      dropCd: 0,
      clock: 0,
      lastCollectAt: -1e9,
      totalCollected: 0,
      tokenSeq: 0,
      cursor: Math.floor(COLS / 2)
    };

    function start() {
      S.phase = 'play';
      S.score = 0; S.combo = 0; S.maxCombo = 0; S.mult = 1;
      S.level = 1; S.light = 0;
      S.grid = makeGrid();
      S.pushTimer = 0; S.pushInterval = BASE_PUSH; S.dropCd = 0;
      S.clock = 0; S.lastCollectAt = -1e9; S.totalCollected = 0; S.tokenSeq = 0;
      S.cursor = Math.floor(COLS / 2);
      loadBest(S, storage);
      return { phase: S.phase };
    }

    function moveCursor(d) {
      if (S.phase !== 'play') return;
      S.cursor = (S.cursor + d + COLS) % COLS;
    }

    function drop(col) {
      if (S.phase !== 'play') return { ok: false };
      if (col == null) col = S.cursor;
      if (col < 0 || col >= COLS) return { ok: false };
      S.cursor = col;
      if (S.dropCd > 0) return { ok: false, reason: 'cooldown' };
      var back = DEPTH - 1;
      if (S.grid[col][back]) return { ok: false, reason: 'full' };
      var id = ++S.tokenSeq;
      var tok = { id: id, col: col, row: back, hue: HUES[col], pitch: PITCHES[col] };
      S.grid[col][back] = tok;
      S.dropCd = DROP_CD;
      return { ok: true, token: tok };
    }

    function doPush(events) {
      for (var c = 0; c < COLS; c++) {
        var toks = [];
        for (var r = 0; r < DEPTH; r++) {
          if (S.grid[c][r]) toks.push({ r: r, tok: S.grid[c][r] });
        }
        toks.sort(function (a, b) { return a.r - b.r; });
        var collected = [];
        for (var i = 0; i < toks.length; i++) {
          var rr = toks[i].r, tok = toks[i].tok;
          var nr = rr - 1;
          S.grid[c][rr] = null;
          if (nr < 0) { collected.push(tok); }
          else { S.grid[c][nr] = tok; tok.row = nr; }
        }
        for (var k = 0; k < collected.length; k++) {
          var t = collected[k];
          if (S.clock - S.lastCollectAt <= COMBO_WINDOW) S.combo++; else S.combo = 1;
          S.lastCollectAt = S.clock;
          if (S.combo > S.maxCombo) S.maxCombo = S.combo;
          S.mult = 1 + Math.min(MAX_MULT - 1, Math.floor((S.combo - 1) / 3));
          var gain = BASE_VALUE * S.mult;
          S.score += gain;
          S.light += gain;
          S.totalCollected++;
          events.push({ type: 'collect', id: t.id, col: t.col, hue: t.hue, pitch: t.pitch, gain: gain, mult: S.mult, combo: S.combo });
          while (S.light >= S.level * LEVEL_GOAL) {
            S.level++;
            S.pushInterval = Math.max(MIN_PUSH, BASE_PUSH - (S.level - 1) * PUSH_STEP);
            events.push({ type: 'level', level: S.level });
          }
        }
      }
      saveBest(S, storage);
    }

    function tick(dt) {
      var events = [];
      if (S.phase !== 'play') return { events: events };
      if (dt < 0) dt = 0;
      if (dt > 400) dt = 400;
      S.clock += dt;
      if (S.dropCd > 0) S.dropCd = Math.max(0, S.dropCd - dt);
      if (S.combo > 0 && (S.clock - S.lastCollectAt) > COMBO_WINDOW) { S.combo = 0; S.mult = 1; }
      S.pushTimer += dt;
      var guard = 0;
      while (S.pushTimer >= S.pushInterval && guard < 64) {
        S.pushTimer -= S.pushInterval;
        doPush(events);
        guard++;
      }
      return { events: events };
    }

    function snapshot() {
      var toks = [];
      for (var c = 0; c < COLS; c++)
        for (var r = 0; r < DEPTH; r++)
          if (S.grid[c][r]) toks.push({ id: S.grid[c][r].id, col: c, row: r, hue: S.grid[c][r].hue, pitch: S.grid[c][r].pitch });
      return {
        phase: S.phase, score: S.score, best: S.best, combo: S.combo, maxCombo: S.maxCombo,
        mult: S.mult, level: S.level, light: S.light, levelGoal: S.level * LEVEL_GOAL,
        cols: COLS, depth: DEPTH, pushInterval: S.pushInterval, cursor: S.cursor, clock: S.clock,
        totalCollected: S.totalCollected, tokens: toks
      };
    }

    loadBest(S, storage);

    return {
      state: S,
      start: start, drop: drop, tick: tick, moveCursor: moveCursor, snapshot: snapshot,
      COLS: COLS, DEPTH: DEPTH, HUES: HUES, PITCHES: PITCHES,
      CONST: { BASE_PUSH: BASE_PUSH, MIN_PUSH: MIN_PUSH, COMBO_WINDOW: COMBO_WINDOW, MAX_MULT: MAX_MULT, BASE_VALUE: BASE_VALUE, LEVEL_GOAL: LEVEL_GOAL }
    };
  }

  var mod = { createGame: createGame, HUES: HUES, PITCHES: PITCHES, COLS: COLS, DEPTH: DEPTH };
  if (typeof module !== 'undefined' && module.exports) module.exports = mod;
  else global.GlowPusherGame = mod;
})(typeof window !== 'undefined' ? window : globalThis);
