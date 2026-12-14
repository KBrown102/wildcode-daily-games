/*
 * 278-starwell · 《星井 · 喂亮一夜星河》
 * game.js — 零 DOM 纯逻辑核心（浏览器 + Node 双用，可 require 冒烟）
 *
 * 设计骨架（灵感完善专家 → 质量门 lean+healing = PROCEED）
 *   核心循环：陪练(节奏密度自适应) + 充电宝(漏接零惩罚、收集不丢失)
 *   机制元  ：生成 → 位移 → 揭示(五音) → 标量调整(共鸣) → 合并/收集(星图)
 *   视觉    ：hirostoptime 留白夜空 · 中央星井(黑洞星) · 五音星点
 *   单关目标：跟随节奏点收星，点亮星图、拉高共鸣连击；曲目结束给结算
 *   复用    ：277 的 WebAudio 五声音阶 + 光晕粒子思路，混合架构(Canvas 世界 + DOM 毛玻璃 HUD)
 */
(function (g) {
  'use strict';

  // —— 五音（宫商角徵羽）· 中国传统色 + 频率 ——
  // 宫=C 商=D 角=E 徵=G 羽=A（C 大调五声音阶）
  var TONES = [
    { name: '宫', color: '#E8C36B', rgb: [232, 195, 107], freq: 261.63 }, // 土·黄
    { name: '商', color: '#EDEDED', rgb: [237, 237, 237], freq: 293.66 }, // 金·白
    { name: '角', color: '#7FC8A9', rgb: [127, 200, 169], freq: 329.63 }, // 木·青
    { name: '徵', color: '#E8736B', rgb: [232, 115, 107], freq: 392.00 }, // 火·红
    { name: '羽', color: '#6FA8DC', rgb: [111, 168, 220], freq: 440.00 }  // 水·蓝
  ];

  // 旋律走向（五音音级索引），循环复用，温柔起伏
  var MELODY = [
    0, 2, 4, 2,  3, 1, 2, 0,  4, 3, 1, 2,  0, 2, 4, 4,
    1, 3, 2, 1,  0, 2, 1, 0,  4, 2, 3, 4,  2, 0, 1, 2
  ];

  var GOOD = 0.19;   // ±0.19s 命中窗口（GOOD）
  var PERF = 0.075;  // ±0.075s 完美窗口（PERFECT）
  var STAR_MAP_TOTAL = 28;

  function makeSong(opts) {
    opts = opts || {};
    var bpm = opts.bpm || 80;
    var beat = 60 / bpm;
    var lead = opts.lead || 1.55;          // 星点从外圈飘到共鸣环的提前量
    var bars = opts.bars || 24;            // 24 小节 × 4 拍 = 96 拍
    var beatsPerBar = 4;
    var total = bars * beatsPerBar;
    var beats = [];
    var GA = Math.PI * (3 - Math.sqrt(5)); // 黄金角，均匀铺开角度
    var idx = 0;
    for (var i = 0; i < total; i++) {
      var inBar = i % beatsPerBar;
      // 弱拍留白（每两小节的第 4 拍歇一拍），给呼吸空间
      var isRest = (inBar === 3 && (Math.floor(i / beatsPerBar) % 2 === 1));
      if (isRest) continue;
      var t = i * beat;
      var tone = MELODY[idx % MELODY.length];
      var angle = (idx * GA) % (Math.PI * 2);
      beats.push({ time: t, tone: tone, angle: angle, spawnTime: t - lead, id: i });
      idx++;
    }
    var endTime = total * beat + 2.6; // 尾奏留白
    return { beats: beats, beat: beat, lead: lead, endTime: endTime, total: total };
  }

  function createGame(opts) {
    opts = opts || {};
    var song = makeSong(opts);
    var state = {
      status: 'menu',            // menu | playing | over
      time: 0,
      stars: [],
      combo: 0,
      maxCombo: 0,
      collected: 0,
      missed: 0,
      totalNotes: song.beats.length,
      resonance: 0,             // 0..1，驱动星井亮度 + 难度自适应（陪练）
      starMapCount: 0,
      starMapTotal: STAR_MAP_TOTAL,
      events: [],                // 渲染/音频每帧 drain
      best: opts.best || { collected: 0, combo: 0 },
      song: song,
      _nextBeat: 0
    };

    function start() {
      state.status = 'playing';
      state.time = 0;
      state.stars = [];
      state.combo = 0;
      state.maxCombo = 0;
      state.collected = 0;
      state.missed = 0;
      state.resonance = 0;
      state.starMapCount = 0;
      state._nextBeat = 0;
      state.events.push({ type: 'start' });
    }

    // 陪练：连击越高，星点飘得越快（提前量略缩），始终比当前水平快一点点
    function effectiveLead() {
      var reduce = Math.min(0.26, state.combo * 0.011);
      return song.lead * (1 - reduce);
    }

    function update(dt) {
      if (state.status !== 'playing') return;
      state.time += dt;
      var lead = effectiveLead();

      // 生成：到点 spawn
      while (state._nextBeat < song.beats.length &&
             song.beats[state._nextBeat].spawnTime <= state.time) {
        var b = song.beats[state._nextBeat];
        state.stars.push({
          id: b.id, tone: b.tone, angle: b.angle,
          beatTime: b.time, spawnTime: b.time - lead,
          hit: false, missed: false, quality: null, prog: 0
        });
        state._nextBeat++;
      }

      // 位移进度 + 漏接判定（零惩罚：漏了只飘散，不清进度、不结算失败）
      for (var i = 0; i < state.stars.length; i++) {
        var s = state.stars[i];
        if (s.hit || s.missed) continue;
        s.prog = (state.time - s.spawnTime) / lead;
        if (state.time - s.beatTime > GOOD) {
          s.missed = true;
          state.missed++;
          state.combo = 0;
          state.events.push({ type: 'miss', tone: s.tone, angle: s.angle });
        }
      }

      // 清理离场星点
      state.stars = state.stars.filter(function (s) {
        if (s.hit) return state.time - s.beatTime < 0.6;     // 命中后留片刻做特效
        if (s.missed) return state.time - s.beatTime < 0.55; // 漏接轻化飘散
        return s.prog < 1.75;
      });

      // 结束
      if (state.time >= song.endTime) {
        state.status = 'over';
        var summary = getSummary();
        // 最佳成绩持久化（调用方负责写 localStorage）
        state.events.push({ type: 'end', summary: summary });
      }
    }

    // 玩家动词：收星（点击/触屏/空格）。定时判定，最靠近共鸣环的星点优先
    function tap() {
      if (state.status !== 'playing') return;
      var best = null, bestDt = 1e9;
      for (var i = 0; i < state.stars.length; i++) {
        var s = state.stars[i];
        if (s.hit || s.missed) continue;
        var dt = Math.abs(state.time - s.beatTime);
        if (dt < bestDt) { bestDt = dt; best = s; }
      }
      if (best && bestDt <= GOOD) {
        best.hit = true;
        best.quality = bestDt <= PERF ? 'PERFECT' : 'GOOD';
        state.collected++;
        state.combo++;
        if (state.combo > state.maxCombo) state.maxCombo = state.combo;
        state.resonance = Math.min(1, state.resonance + 0.035);
        state.starMapCount = Math.min(state.starMapTotal, state.starMapCount + 1);
        state.events.push({
          type: 'hit', tone: best.tone, quality: best.quality,
          angle: best.angle, combo: state.combo
        });
      } else {
        // 空敲：无惩罚，仅轻涟漪反馈，不打断节奏
        state.events.push({ type: 'tap-empty' });
      }
    }

    function getSummary() {
      var acc = state.totalNotes ? Math.round((state.collected / state.totalNotes) * 100) : 0;
      return {
        collected: state.collected,
        maxCombo: state.maxCombo,
        missed: state.missed,
        total: state.totalNotes,
        accuracy: acc,
        resonance: Math.round(state.resonance * 100),
        starMap: Math.round((state.starMapCount / state.starMapTotal) * 100),
        best: state.best
      };
    }

    return {
      state: state,
      start: start,
      update: update,
      tap: tap,
      getSummary: getSummary,
      effectiveLead: effectiveLead,
      TONES: TONES
    };
  }

  g.createStarwell = createGame;
  g.STARWELL_TONES = TONES;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { createStarwell: createGame, TONES: TONES };
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
