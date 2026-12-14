// game.js — 《锻光 · 一锤生光》纯逻辑核心（无 DOM / 无 Canvas）
// UMD：浏览器挂 window.ForgeGame，Node 下 module.exports，供冒烟测试 require。
(function (global) {
  "use strict";

  // 判定窗口（秒）
  var PERFECT = 0.085;
  var GOOD = 0.17;
  var HEAVY_EVERY = 8; // 每 8 拍一个「重锤·雷霆」拍

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function ForgeGame(opts) {
    opts = opts || {};
    this.bpm = opts.bpm || 62;
    this.seed = (opts.seed != null ? opts.seed : (Date.now() & 0x7fffffff)) >>> 0;
    this.rng = mulberry32(this.seed);
    this.reset(this.seed);
  }

  ForgeGame.prototype.reset = function (seed) {
    if (seed != null) this.seed = seed >>> 0;
    this.rng = mulberry32(this.seed);
    this.startTime = 0;     // 首次 update/strike 时锁定
    this.t = 0;
    this.lastT = null;
    this.progress = 0;      // 锻造成进度 0..1
    this.resonance = 0;     // 共鸣（充电宝安全垫）0..1
    this.heat = 0;          // 锻光热度（视觉）
    this.good = 0;          // 命中（完美+好）次数
    this.total = 0;         // 落锤总次数
    this.combo = 0;
    this.bestCombo = 0;
    this.forged = false;    // 是否铸成
    this.bladeSeed = (Math.floor(this.rng() * 1e9)) >>> 0;
    this.events = [];       // 视觉事件队列（render 消费）
    this.started = false;
  };

  ForgeGame.prototype.beatInterval = function () { return 60 / this.bpm; };

  ForgeGame.prototype.elapsed = function () {
    return this.startTime ? (this.t - this.startTime) : 0;
  };

  // 拍内相位 [0,1)，0 落在拍点上
  ForgeGame.prototype.phase = function () {
    var e = this.elapsed();
    if (e <= 0) return 0;
    var bi = this.beatInterval();
    return (e % bi) / bi;
  };

  ForgeGame.prototype.beatIndex = function () {
    var e = this.elapsed();
    return e <= 0 ? 0 : Math.floor(e / this.beatInterval());
  };

  // 距最近拍点的秒数
  ForgeGame.prototype.dtToBeat = function () {
    var p = this.phase();
    return Math.min(p, 1 - p) * this.beatInterval();
  };

  ForgeGame.prototype.isHeavyBeat = function () {
    var k = this.beatIndex();
    return k > 0 && (k % HEAVY_EVERY === 0);
  };

  ForgeGame.prototype.update = function (t) {
    if (this.startTime === 0) { this.startTime = t; this.started = true; }
    var dt = this.lastT != null ? (t - this.lastT) : 0;
    if (dt < 0) dt = 0;
    if (dt > 0.1) dt = 0.1; // 防卡顿大跳
    this.lastT = t;
    this.t = t;
    // 热度衰减
    this.heat = Math.max(0, this.heat - dt * 1.5);
  };

  // 落锤：传入与 update 同源的秒时钟
  ForgeGame.prototype.strike = function (t) {
    if (this.startTime === 0) { this.startTime = t; this.started = true; }
    this.t = t;
    if (this.forged) {
      this.events.push({ type: "strike", grade: "none", t: t });
      return { grade: "none", forged: true };
    }
    var dt = this.dtToBeat();
    var grade = dt <= PERFECT ? "perfect" : (dt <= GOOD ? "good" : "miss");
    var heavy = this.isHeavyBeat();

    this.total++;
    var dProg = 0, dRes = 0, burst = 0, tone = 0;
    if (grade === "perfect") { dProg = 0.058; dRes = 0.12; this.good++; this.combo++; burst = 1; tone = 1; }
    else if (grade === "good") { dProg = 0.03; dRes = 0.06; this.good++; this.combo++; burst = 0.6; tone = 0.7; }
    else { dProg = 0.004; dRes = -0.05; this.combo = 0; burst = 0.15; tone = 0.25; }

    if (heavy && grade !== "miss") { dProg += 0.03; burst += 0.6; tone = Math.max(tone, 0.9); }

    this.progress = clamp(this.progress + dProg, 0, 1);
    this.resonance = clamp(this.resonance + dRes, 0, 1);
    this.heat = 1;
    if (this.combo > this.bestCombo) this.bestCombo = this.combo;

    // 共鸣满 → 自动「共鸣」安全垫（充电宝）：免费完美一击
    var auto = false;
    if (this.resonance >= 1) {
      this.resonance = 0;
      this.progress = clamp(this.progress + 0.06, 0, 1);
      auto = true;
      burst += 0.5;
    }

    var forgedNow = false;
    if (this.progress >= 1 && !this.forged) {
      this.forged = true;
      forgedNow = true;
      this.bladeSeed = (Math.floor(this.rng() * 1e9)) >>> 0;
    }

    var harmony = this.total > 0 ? this.good / this.total : 0;
    this.events.push({
      type: "strike", grade: grade, heavy: heavy, auto: auto,
      burst: burst, tone: tone, combo: this.combo, t: t
    });
    if (forgedNow) this.events.push({ type: "forge", bladeSeed: this.bladeSeed, t: t });

    return {
      grade: grade, heavy: heavy, auto: auto, burst: burst, tone: tone,
      progress: this.progress, resonance: this.resonance,
      harmony: harmony, forged: this.forged, combo: this.combo
    };
  };

  ForgeGame.prototype.harmony = function () {
    return this.total > 0 ? this.good / this.total : 0;
  };

  ForgeGame.prototype.drainEvents = function () {
    var e = this.events;
    this.events = [];
    return e;
  };

  ForgeGame.prototype.getState = function () {
    return {
      progress: this.progress, resonance: this.resonance, heat: this.heat,
      good: this.good, total: this.total, combo: this.combo, bestCombo: this.bestCombo,
      forged: this.forged, harmony: this.harmony(), phase: this.phase(),
      heavy: this.isHeavyBeat(), bladeSeed: this.bladeSeed, started: this.started
    };
  };

  if (typeof module !== "undefined" && module.exports) module.exports = ForgeGame;
  else global.ForgeGame = ForgeGame;
})(typeof window !== "undefined" ? window : this);
