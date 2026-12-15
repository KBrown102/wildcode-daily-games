// audio.js — 《锻光》WebAudio 合成（五声音阶落锤音 · 雷霆重拍 · 柔和环境垫）
(function (global) {
  "use strict";

  // C 大调五声音阶（两个八度）
  var SCALE = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25];

  function Audio() {
    this.ctx = null;
    this.master = null;
    this.pad = null;
    this.muted = (localStorage.getItem("forgeglow_mute") === "1");
  }

  Audio.prototype.init = function () {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(this.ctx.destination);
    this._startPad();
  };

  Audio.prototype._startPad = function () {
    if (!this.ctx) return;
    var t = this.ctx.currentTime;
    var g = this.ctx.createGain();
    g.gain.value = 0.0;
    g.gain.linearRampToValueAtTime(0.06, t + 2.5);
    var filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = 420;
    var o1 = this.ctx.createOscillator(); o1.type = "sine"; o1.frequency.value = 65.4;   // C2
    var o2 = this.ctx.createOscillator(); o2.type = "sine"; o2.frequency.value = 98.0;    // G2
    o2.detune.value = 6;
    o1.connect(filter); o2.connect(filter); filter.connect(g); g.connect(this.master);
    o1.start(t); o2.start(t);
    // 缓慢起伏 LFO
    var lfo = this.ctx.createOscillator(); lfo.frequency.value = 0.07;
    var lfoG = this.ctx.createGain(); lfoG.gain.value = 0.03;
    lfo.connect(lfoG); lfoG.connect(g.gain); lfo.start(t);
    this.pad = { g: g, o1: o1, o2: o2, lfo: lfo };
  };

  Audio.prototype._note = function (freq, dur, type, peak) {
    if (!this.ctx || this.muted) return;
    var t = this.ctx.currentTime;
    var o = this.ctx.createOscillator(); o.type = type || "triangle"; o.frequency.value = freq;
    var g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  };

  Audio.prototype._thud = function () {
    if (!this.ctx || this.muted) return;
    var t = this.ctx.currentTime;
    var o = this.ctx.createOscillator(); o.type = "sine"; o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(55, t + 0.18);
    var g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + 0.24);
  };

  // grade: perfect|good|miss ; tone 0..1 ; heavy bool ; combo int
  Audio.prototype.strike = function (grade, tone, heavy, combo) {
    if (!this.ctx) return;
    if (grade === "miss") { this._thud(); return; }
    var idx = (grade === "perfect") ? 3 + Math.min(4, Math.floor(combo / 3)) : 1 + Math.min(3, Math.floor(combo / 4));
    var f = SCALE[Math.max(0, Math.min(SCALE.length - 1, idx))];
    if (heavy) f = SCALE[0] / 2; // 雷霆拍用更低的实根音
    this._note(f, heavy ? 0.6 : 0.32, heavy ? "sawtooth" : "triangle", heavy ? 0.32 : 0.22 + tone * 0.12);
    if (heavy) this._note(f * 1.5, 0.5, "sine", 0.12);
  };

  Audio.prototype.forge = function () {
    if (!this.ctx || this.muted) return;
    // 上行和弦刮奏
    for (var i = 0; i < SCALE.length; i++) {
      (function (self, f, i) {
        setTimeout(function () { self._note(f, 0.7, "triangle", 0.2); }, i * 70);
      })(this, SCALE[i], i);
    }
  };

  Audio.prototype.toggleMute = function () {
    this.muted = !this.muted;
    localStorage.setItem("forgeglow_mute", this.muted ? "1" : "0");
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.9;
    return this.muted;
  };

  if (typeof module !== "undefined" && module.exports) module.exports = Audio;
  else global.ForgeAudio = Audio;
})(typeof window !== "undefined" ? window : this);
