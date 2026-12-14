/**
 * audio.js — WebAudio 五声音阶音效层 + 程序化背景音乐
 * ------------------------------------------------------------------
 * 蓄力过程用连续音高斜坡（竞品"按住 tunes up"手感），松手/落地/完美各有短音。
 * v1.1：新增 BGM（五声音阶琶音循环，零外链、可静音、页面隐藏自动停），
 *       perfect 专属三音的高音铃，miss 专属下沉音——与普通落地明显区分。
 * @module core/audio
 */
(function (root) {
  'use strict';
  var NS = root.TidalLeap || (root.TidalLeap = {});
  var PENTA = [392, 440, 523.25, 587.33, 659.25]; // G A C D E
  var ctx = null, muted = false, chargeOsc = null, chargeGain = null;

  // BGM 状态
  var bgmOn = false, bgmTimer = null, bgmStep = 0, bgmNext = 0;
  var BGM_SEQ = [0, 2, 4, 2, 3, 1, 2, 4, 0, 3, 2, 1]; // 12 拍五声琶音
  var BGM_BEAT = 0.42; // s/拍

  function ac() {
    if (!ctx) {
      try { ctx = new (root.AudioContext || root.webkitAudioContext)(); } catch (e) { ctx = null; }
    }
    return ctx;
  }
  function tone(freq, dur, type, vol, when, attack) {
    if (muted) return;
    var a = ac(); if (!a) return;
    try {
      var o = a.createOscillator(), g = a.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      g.gain.value = 0; o.connect(g); g.connect(a.destination);
      var t = when == null ? a.currentTime : when;
      var atk = attack == null ? 0.012 : attack;
      g.gain.linearRampToValueAtTime(vol || 0.13, t + atk);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.18));
      o.start(t); o.stop(t + (dur || 0.18) + 0.02);
    } catch (e) { /* 音频不可用不影响玩法 */ }
  }

  /** BGM 调度器：提前排一小段音符，低音量不盖音效 */
  function bgmTick() {
    var a = ac(); if (!a || !bgmOn || muted) return;
    try {
      var now = a.currentTime;
      if (bgmNext < now) bgmNext = now + 0.05;
      while (bgmNext < now + 0.9) {
        var n = BGM_SEQ[bgmStep % BGM_SEQ.length];
        var f = PENTA[n] / 2; // 低八度铺底
        tone(f, BGM_BEAT * 1.6, 'sine', 0.028, bgmNext, 0.05);
        if (bgmStep % 4 === 0) tone(f * 2, BGM_BEAT * 2.2, 'triangle', 0.014, bgmNext, 0.08);
        bgmStep++;
        bgmNext += BGM_BEAT;
      }
    } catch (e) { /* 静默降级 */ }
  }

  var Audio = {
    setMuted: function (m) {
      muted = !!m;
      if (m) { this.stopCharge(); this.stopBGM(); }
    },
    isMuted: function () { return muted; },

    /** 背景音乐：进入游戏时开，回菜单/结算可继续，静音则停 */
    startBGM: function () {
      if (bgmOn || muted) return;
      var a = ac(); if (!a) return;
      bgmOn = true; bgmStep = 0; bgmNext = a.currentTime + 0.05;
      try { if (a.state === 'suspended') a.resume(); } catch (e) { }
      bgmTick();
      clearInterval(bgmTimer);
      bgmTimer = setInterval(bgmTick, 250);
    },
    stopBGM: function () {
      bgmOn = false;
      if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; }
    },
    isBGMOn: function () { return bgmOn; },

    /** 蓄力起始：起一个随蓄力升高的连续音 */
    startCharge: function () {
      if (muted) return;
      var a = ac(); if (!a) return;
      this.stopCharge();
      try {
        chargeOsc = a.createOscillator(); chargeGain = a.createGain();
        chargeOsc.type = 'triangle';
        chargeOsc.frequency.value = PENTA[0];
        chargeGain.gain.value = 0;
        chargeOsc.connect(chargeGain); chargeGain.connect(a.destination);
        var t = a.currentTime;
        chargeGain.gain.linearRampToValueAtTime(0.08, t + 0.04);
        chargeOsc.start(t);
      } catch (e) { chargeOsc = null; }
    },
    /** 蓄力中：ratio 0..1 映射音高爬升（五声跨度） */
    updateCharge: function (ratio) {
      if (!chargeOsc || muted) return;
      try {
        var a = ac();
        chargeOsc.frequency.setTargetAtTime(PENTA[0] * (1 + 0.7 * ratio), a.currentTime, 0.02);
      } catch (e) { }
    },
    stopCharge: function () {
      if (!chargeOsc) return;
      try {
        var a = ac(), t = a.currentTime;
        chargeGain.gain.setTargetAtTime(0.0001, t, 0.02);
        chargeOsc.stop(t + 0.1);
      } catch (e) { }
      chargeOsc = null; chargeGain = null;
    },
    jump: function () { tone(PENTA[2], 0.12, 'triangle', 0.10); },
    land: function (combo) { tone(PENTA[Math.min(4, combo % 5)], 0.16, 'sine', 0.13); },
    /** 完美落地：三音上行铃音 + 高八度尾音，明显区别于普通 land */
    perfect: function () {
      var t = ac() ? ac().currentTime : null;
      tone(PENTA[2], 0.18, 'sine', 0.14, t);
      tone(PENTA[4], 0.20, 'sine', 0.14, t == null ? null : t + 0.07);
      tone(PENTA[4] * 2, 0.28, 'triangle', 0.10, t == null ? null : t + 0.14);
    },
    /** 落水失败：下行小二度，明确"失败"而非温柔托回 */
    miss: function () {
      var t = ac() ? ac().currentTime : null;
      tone(300, 0.22, 'sine', 0.11, t);
      tone(220, 0.34, 'sine', 0.10, t == null ? null : t + 0.10);
    },
    species: function () { tone(880, 0.3, 'sine', 0.16); tone(1174.66, 0.24, 'triangle', 0.08); },
    chapter: function () { tone(PENTA[0], 0.4, 'sine', 0.12); tone(PENTA[3], 0.4, 'triangle', 0.08); },
    ui: function () { tone(PENTA[1], 0.09, 'sine', 0.08); }
  };
  NS.Audio = Audio;
})(typeof window !== 'undefined' ? window : globalThis);
