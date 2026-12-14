/*
 * game.js — 312-beatbloom《节拍 · 一座花园》纯逻辑核心
 * 零依赖、UMD（浏览器 <script> 与 Node require 双可用）。
 * 只管状态 / 谱面 / 判定 / 计分 / AI，不碰 DOM / Canvas / Audio。
 */
(function (global) {
  'use strict';

  // —— 确定性 RNG ——
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var TRAVEL = 1.7; // 音符从顶部落到判定线的秒数（与 BPM 无关，保证公平可读）

  // —— 8 关配置（固定种子，可复现；难度沿 BPM/密度递增）——
  var LEVELS = [
    { name: '初绽', bpm: 72,  bars: 16, sub: 1, density: 0.55, seed: 12011 },
    { name: '微风', bpm: 80,  bars: 16, sub: 1, density: 0.62, seed: 12027 },
    { name: '晚香', bpm: 88,  bars: 18, sub: 2, density: 0.48, seed: 12043 },
    { name: '流萤', bpm: 96,  bars: 18, sub: 2, density: 0.56, seed: 12059 },
    { name: '星落', bpm: 104, bars: 20, sub: 2, density: 0.62, seed: 12073 },
    { name: '潮音', bpm: 112, bars: 20, sub: 2, density: 0.68, seed: 12091 },
    { name: '焰火', bpm: 120, bars: 22, sub: 2, density: 0.72, seed: 12107 },
    { name: '满月', bpm: 128, bars: 24, sub: 2, density: 0.78, seed: 12123 }
  ];

  function comboMult(c) { return 1 + Math.min(Math.floor(c / 10), 6) * 0.5; }

  function buildChart(L) {
    var rng = mulberry32(L.seed);
    var beatDur = 60 / L.bpm;
    var stepDur = beatDur / L.sub;
    var notes = [];
    var totalSteps = L.bars * 4 * L.sub;
    var lastLane = -1;
    for (var i = 0; i < totalSteps; i++) {
      var t = (i + 1) * stepDur; // 命中时刻（留 1 拍导入）
      if (rng() < L.density) {
        var lane = (lastLane === 0) ? 1 : (lastLane === 1 ? 0 : (rng() < 0.5 ? 0 : 1));
        notes.push({ lane: lane, hitTime: t, judged: false, result: null, hit: false });
        lastLane = lane;
      } else {
        lastLane = -1; // 空拍后下次随机，制造交替呼吸感
      }
    }
    notes.sort(function (a, b) { return a.hitTime - b.hitTime; });
    var last = notes.length ? notes[notes.length - 1].hitTime : 0;
    return { notes: notes, endTime: last + 1.4, beatDur: beatDur, stepDur: stepDur };
  }

  function createState() {
    return {
      playing: false, finished: false, time: 0, level: 0,
      notes: [], endTime: 0, score: 0, combo: 0, maxCombo: 0,
      perfect: 0, good: 0, miss: 0, strays: 0, total: 0,
      perfectWin: 0.072, goodWin: 0.145, travel: TRAVEL,
      bloomPops: [], ai: null, beatDur: 0, stepDur: 0,
      name: '', bpm: 0, bars: 0, result: null, _rng: null
    };
  }

  function startLevel(st, idx) {
    if (idx < 0 || idx >= LEVELS.length) idx = 0;
    var L = LEVELS[idx];
    var ch = buildChart(L);
    st.level = idx; st.name = L.name; st.bpm = L.bpm; st.bars = L.bars;
    st.beatDur = ch.beatDur; st.stepDur = ch.stepDur;
    st.notes = ch.notes; st.total = ch.notes.length; st.endTime = ch.endTime;
    st.time = 0; st.score = 0; st.combo = 0; st.maxCombo = 0;
    st.perfect = 0; st.good = 0; st.miss = 0; st.strays = 0;
    st.playing = true; st.finished = false; st.bloomPops.length = 0;
    st.ai = null; st.result = null;
    return st;
  }

  function _bloom(st, kind, lane) {
    st.bloomPops.push({ kind: kind, t: st.time, lane: lane });
  }

  // 玩家在 lane(0 左 / 1 右) 敲击一次，返回 'perfect' | 'good' | 'stray'
  function press(st, lane) {
    if (!st.playing) return null;
    var best = null, bd = 1e9;
    for (var i = 0; i < st.notes.length; i++) {
      var n = st.notes[i];
      if (n.lane !== lane || n.judged) continue;
      var dt = st.time - n.hitTime;
      if (Math.abs(dt) <= st.goodWin) {
        var ad = Math.abs(dt);
        if (ad < bd) { bd = ad; best = n; }
      }
    }
    if (!best) { // 空敲（判定线附近无音符）→ 断连，不扣分
      st.combo = 0; st.strays++; return 'stray';
    }
    best.judged = true; best.hit = true;
    if (bd <= st.perfectWin) {
      best.result = 'perfect'; st.perfect++; st.combo++;
      st.score += Math.round(100 * comboMult(st.combo));
      _bloom(st, 'perfect', lane);
      if (st.combo > st.maxCombo) st.maxCombo = st.combo;
      return 'perfect';
    } else {
      best.result = 'good'; st.good++; st.combo++;
      st.score += Math.round(50 * comboMult(st.combo));
      _bloom(st, 'good', lane);
      if (st.combo > st.maxCombo) st.maxCombo = st.combo;
      return 'good';
    }
  }

  function finalize(st) {
    var starScore = st.total ? (st.perfect + st.good * 0.5) / st.total : 0;
    var acc = st.total ? (st.perfect + st.good) / st.total : 0;
    var stars = 0;
    if (starScore >= 0.92) stars = 3;
    else if (starScore >= 0.75) stars = 2;
    else if (starScore >= 0.50) stars = 1;
    st.result = { acc: acc, starScore: starScore, stars: stars };
  }

  function setAI(st, kind) {
    st.ai = kind;
    if (kind === 'random') st._rng = mulberry32(99991);
  }

  function update(st, dt) {
    if (dt !== dt || dt <= 0) return;        // NaN 守卫
    if (dt > 0.05) dt = 0.05;                 // 卡顿截断
    if (!st.playing) return;
    st.time += dt;

    // 漏接自动判 Miss（充电宝：仅断连，不额外惩罚）
    for (var i = 0; i < st.notes.length; i++) {
      var n = st.notes[i];
      if (!n.judged && st.time > n.hitTime + st.goodWin) {
        n.judged = true; n.result = 'miss'; st.miss++; st.combo = 0;
      }
    }

    // AI 托管（仅供平衡对照 / 探针）
    if (st.ai === 'perfect') {
      for (var j = 0; j < st.notes.length; j++) {
        var m = st.notes[j];
        if (!m.judged && st.time >= m.hitTime && st.time - m.hitTime <= st.perfectWin * 0.6) {
          press(st, m.lane);
        }
      }
    } else if (st.ai === 'random') {
      // 每个音符只做一次随机决定是否敲：约一半命中(Perfect)，一半漏接(Miss)
      for (var k = 0; k < st.notes.length; k++) {
        var q = st.notes[k];
        if (q.judged || q._rdone) continue;
        if (Math.abs(st.time - q.hitTime) <= st.perfectWin) {
          q._rdone = true;
          if (st._rng() < 0.5) press(st, q.lane);
        }
      }
      if (st._rng() < 0.01) press(st, st._rng() < 0.5 ? 0 : 1); // 偶发空敲干扰
    }

    if (st.time >= st.endTime) {
      st.playing = false; st.finished = true; finalize(st);
    }
  }

  var API = {
    TRAVEL: TRAVEL, LEVELS: LEVELS, comboMult: comboMult,
    createState: createState, startLevel: startLevel, update: update,
    press: press, setAI: setAI, buildChart: buildChart, finalize: finalize
  };
  global.GAME312 = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
