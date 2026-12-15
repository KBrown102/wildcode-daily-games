/*
 * audio.js — 五声音阶轻音（WebAudio，零外部资源）
 * 旋转接上更多格 → 音高随「已点亮数」升调；通关奏一段上行琶音。
 * 必须首个用户手势后才能创建 AudioContext（浏览器自动播放策略）。
 */
(function (global) {
  'use strict';
  var AC = global.AudioContext || global.webkitAudioContext;

  function Audio() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    // C 大调五声音阶，两个八度
    this.scale = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00];
  }
  Audio.prototype.ensure = function () {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
  };
  Audio.prototype.setMuted = function (m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.5;
  };
  Audio.prototype._note = function (freq, t0, dur, type, gain) {
    if (!this.ctx || this.muted) return;
    var o = this.ctx.createOscillator();
    var g = this.ctx.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.25, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  };
  // poweredCount：当前已点亮格数；越接越多音越亮
  Audio.prototype.tick = function (poweredCount) {
    if (!this.ctx || this.muted) return;
    var idx = Math.max(0, Math.min(this.scale.length - 1, Math.floor(poweredCount)));
    var f = this.scale[idx];
    this._note(f, this.ctx.currentTime, 0.22, 'sine', 0.22);
    // 轻微泛音，更「水」
    this._note(f * 2, this.ctx.currentTime, 0.16, 'triangle', 0.06);
  };
  Audio.prototype.win = function () {
    if (!this.ctx || this.muted) return;
    var t = this.ctx.currentTime;
    var seq = [0, 2, 4, 5, 7, 9];
    for (var i = 0; i < seq.length; i++) {
      this._note(this.scale[seq[i]], t + i * 0.11, 0.5, 'sine', 0.26);
      this._note(this.scale[seq[i]] * 2, t + i * 0.11, 0.3, 'triangle', 0.05);
    }
  };
  Audio.prototype.click = function () {
    if (!this.ctx || this.muted) return;
    this._note(196.0, this.ctx.currentTime, 0.08, 'sine', 0.12);
  };
  global.GameAudio339 = Audio;
})(typeof self !== 'undefined' ? self : this);
