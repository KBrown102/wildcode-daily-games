// game.js — 《绽拍 · 一拍花》纯逻辑核心（无 DOM / 无 Canvas / 无 window 顶层依赖）
// 可被浏览器 <script> 或 Node require 使用（UMD）。判定与计分完全由 (dt, tap) 驱动，
// 与音频/渲染解耦，便于离线冒烟验证「noop 恒弱 / perfect 全 3★ / 确定性 / 异常 dt」。
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.BloomBeat = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // —— 种子 PRNG（mulberry32），保证谱面确定性 ——
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // —— 关卡配置（12 关：1→3 轨、BPM 72→127、时长 ~28-40s）——
  function levelConfig(id) {
    const bpm = 72 + (id - 1) * 5;
    const beatDur = 60 / bpm;
    const lanes = id <= 4 ? 1 : id <= 8 ? 2 : 3;
    const beats = 28 + id * 2;
    return { id: id, bpm: bpm, beatDur: beatDur, lanes: lanes, beats: beats, startOffset: 0 };
  }

  const TRAVEL_BEATS = 2; // 音符从顶端到判定线的提前量（拍）

  // —— 谱面生成（确定性）——
  function genBeatmap(level) {
    const rng = mulberry32(level.id * 9973 + 12345);
    const { lanes, beatDur, beats } = level;
    const density = Math.min(0.5 + level.id * 0.025, 0.85);
    const minGap = beatDur * (level.id < 5 ? 1.0 : 0.5);
    const notes = [];
    const lastLaneHit = {};
    for (let b = 4; b < beats - 2; b++) {
      if (rng() < density) {
        let lane = Math.floor(rng() * lanes);
        const t = b * beatDur;
        if (lastLaneHit[lane] !== undefined && t - lastLaneHit[lane] < minGap) {
          lane = (lane + 1) % lanes;
          if (lastLaneHit[lane] !== undefined && t - lastLaneHit[lane] < minGap) continue;
        }
        notes.push({ beat: b, lane: lane, hitTime: t, judged: false, result: null });
        lastLaneHit[lane] = t;
        // 高关偶尔双押（不同轨同时）
        if (level.id >= 7 && lanes >= 2 && rng() < 0.18) {
          const l2 = (lane + 1) % lanes;
          if (lastLaneHit[l2] === undefined || t - lastLaneHit[l2] >= minGap) {
            notes.push({ beat: b, lane: l2, hitTime: t, judged: false, result: null });
            lastLaneHit[l2] = t;
          }
        }
      }
    }
    notes.sort(function (a, b) { return a.hitTime - b.hitTime; });
    return notes;
  }

  // —— 判定窗口（随拍缩放但有下限，保证高 BPM 仍可玩）——
  function windows(beatDur) {
    return {
      perfect: Math.max(0.045, 0.085 * beatDur),
      good: Math.max(0.09, 0.16 * beatDur),
    };
  }

  function comboMult(combo) {
    return 1 + 0.16 * Math.min(combo, 16); // 1x → 3.56x（满连击滚雪球，粗心者连不上）
  }

  function accuracyOf(s) {
    if (s.total === 0) return 0;
    return (s.perfect + 0.5 * s.good) / s.total;
  }

  function starsOf(acc) {
    if (acc >= 0.9) return 3;
    if (acc >= 0.7) return 2;
    return 1;
  }

  // —— 创建一局游戏 ——
  function createGame(id) {
    const level = levelConfig(id);
    const notes = genBeatmap(level);
    const w = windows(level.beatDur);
    const lastHit = notes.length ? notes[notes.length - 1].hitTime : 0;
    const endTime = lastHit + w.good + 0.6;
    return {
      level: level,
      notes: notes,
      total: notes.length,
      windows: w,
      travelTime: TRAVEL_BEATS * level.beatDur,
      now: 0,
      score: 0,
      combo: 0,
      maxCombo: 0,
      perfect: 0,
      good: 0,
      miss: 0,
      garden: { full: 0, bud: 0, wilt: 0 }, // 全花 / 花苞 / 枯萎
      finished: false,
      endTime: endTime,
      durationSec: endTime,
    };
  }

  // —— 推进时间：自动把越过 good 窗口的未判定音符记为 Miss ——
  function update(g, dt) {
    if (g.finished) return g;
    // 异常/大 dt 钳制，避免一次跳太多导致漏判（但保持确定性）
    if (dt < 0) dt = 0;
    if (dt > 0.1) dt = 0.1;
    g.now += dt;
    const limit = g.now - g.windows.good;
    for (let i = 0; i < g.notes.length; i++) {
      const n = g.notes[i];
      if (!n.judged && n.hitTime < limit) {
        n.judged = true; n.result = "miss";
        g.miss++; g.combo = 0; g.garden.wilt++;
      }
    }
    if (g.now >= g.endTime) {
      // 收尾：把剩余未判定全部算 miss
      for (let i = 0; i < g.notes.length; i++) {
        const n = g.notes[i];
        if (!n.judged) { n.judged = true; n.result = "miss"; g.miss++; g.garden.wilt++; }
      }
      g.finished = true;
    }
    return g;
  }

  // —— 玩家点击某轨：找该轨内最近、未判定、在 good 窗口内的音符判定 ——
  function tap(g, lane) {
    if (g.finished) return { result: null };
    let best = null, bestDiff = Infinity;
    for (let i = 0; i < g.notes.length; i++) {
      const n = g.notes[i];
      if (n.judged || n.lane !== lane) continue;
      const d = Math.abs(n.hitTime - g.now);
      if (d <= g.windows.good && d < bestDiff) { bestDiff = d; best = n; }
    }
    if (!best) return { result: null }; // 空击不罚
    best.judged = true;
    let res;
    if (bestDiff <= g.windows.perfect) res = "perfect";
    else res = "good";
    best.result = res;
    if (res === "perfect") {
      g.perfect++; g.combo++; g.score += Math.round(150 * comboMult(g.combo)); g.garden.full++;
    } else {
      g.good++; g.combo++; g.score += Math.round(40 * comboMult(g.combo)); g.garden.bud++;
    }
    if (g.combo > g.maxCombo) g.maxCombo = g.combo;
    return { result: res, diff: bestDiff, combo: g.combo };
  }

  function accuracy(g) { return accuracyOf(g); }
  function stars(g) { return starsOf(accuracyOf(g)); }

  // —— 完美机器人：每步把「最接近的待判定音符」在 perfect 窗口内敲掉 ——
  function autoPerfect(g) {
    let best = null, bestDiff = Infinity;
    for (let i = 0; i < g.notes.length; i++) {
      const n = g.notes[i];
      if (n.judged) continue;
      const d = n.hitTime - g.now;
      if (d >= -g.windows.perfect && d <= g.windows.perfect && Math.abs(d) < bestDiff) { bestDiff = Math.abs(d); best = n; }
    }
    if (best) return tap(g, best.lane);
    return { result: null };
  }

  // 简单随机数机器人（用于梯度验证）：不跟拍、偶尔乱敲 = 粗心的玩家代理
  function autoRandom(g, rng) {
    if (rng() < 0.15) {
      const lane = Math.floor(rng() * g.level.lanes);
      return tap(g, lane);
    }
    return { result: null };
  }

  return {
    mulberry32: mulberry32,
    levelConfig: levelConfig,
    genBeatmap: genBeatmap,
    windows: windows,
    createGame: createGame,
    update: update,
    tap: tap,
    accuracy: accuracy,
    stars: stars,
    autoPerfect: autoPerfect,
    autoRandom: autoRandom,
    comboMult: comboMult,
    accuracyOf: accuracyOf,
    starsOf: starsOf,
    TRAVEL_BEATS: TRAVEL_BEATS,
    LEVEL_COUNT: 12,
  };
});
