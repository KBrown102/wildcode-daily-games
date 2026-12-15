/*
 * audio.js — WebAudio 五声音阶轻音（落子/落定/通关），无外部依赖。
 * 必须在用户手势后初始化（绕过自动播放策略）。
 */
(function (root) {
  "use strict";
  function Audio() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }
  Audio.prototype.ensure = function () {
    if (this.ctx) return;
    const AC = (root.AudioContext || root.webkitAudioContext);
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  };
  // 五声音阶（宫商角徵羽）频率，按八度循环
  Audio.prototype._scale = function (i) {
    const base = [261.63, 293.66, 329.63, 392.0, 440.0];
    const oct = Math.floor(i / 5);
    return base[i % 5] * Math.pow(2, oct);
  };
  Audio.prototype.pluck = function (step) {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const f = this._scale(Math.max(0, Math.min(24, step)));
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "triangle";
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.32, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + 0.55);
  };
  Audio.prototype.thunk = function () {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(180, t);
    o.frequency.exponentialRampToValueAtTime(90, t + 0.12);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + 0.25);
  };
  Audio.prototype.chord = function () {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    [0, 2, 4, 7].forEach((s, i) => {
      const f = this._scale(s + 5);
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = "triangle";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + i * 0.06);
      g.gain.exponentialRampToValueAtTime(0.26, t + i * 0.06 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.06 + 1.1);
      o.connect(g); g.connect(this.master);
      o.start(t + i * 0.06); o.stop(t + i * 0.06 + 1.2);
    });
  };
  root.GameAudio = new Audio();
})(typeof window !== "undefined" ? window : globalThis);
