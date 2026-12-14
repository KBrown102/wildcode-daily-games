/* 拼板 · 一形归 — WebAudio 五声音阶（零外部依赖，离线可用） */
(function (root) {
  'use strict';
  var NOTES = [523.25, 587.33, 659.25, 783.99, 880.0]; // C5 D5 E5 G5 A5 五声
  function Audio() {
    this.ctx = null; this.muted = false;
    try { this.muted = localStorage.getItem('tanfit_mute') === '1'; } catch (e) {}
  }
  Audio.prototype.ensure = function () {
    if (!this.ctx) {
      try { var AC = window.AudioContext || window.webkitAudioContext; this.ctx = new AC(); } catch (e) {}
    }
    if (this.ctx && this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) {} }
  };
  Audio.prototype.tone = function (freq, dur, type, gain) {
    if (this.muted) return; this.ensure(); if (!this.ctx) return;
    var t = this.ctx.currentTime;
    var o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain || 0.16, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.4));
    o.connect(g); g.connect(this.ctx.destination);
    o.start(t); o.stop(t + (dur || 0.4) + 0.03);
  };
  Audio.prototype.place = function (step) { this.tone(NOTES[((step || 0) % NOTES.length + NOTES.length) % NOTES.length], 0.30, 'sine', 0.15); };
  Audio.prototype.rotate = function () { this.tone(329.63, 0.10, 'triangle', 0.07); };
  Audio.prototype.bad = function () { this.tone(196.0, 0.12, 'sine', 0.05); };
  Audio.prototype.win = function () {
    var self = this;
    NOTES.forEach(function (f, i) { setTimeout(function () { self.tone(f, 0.6, 'sine', 0.17); }, i * 85); });
    setTimeout(function () { self.tone(261.63, 1.0, 'sine', 0.13); }, 130);
  };
  Audio.prototype.setMuted = function (m) {
    this.muted = m; try { localStorage.setItem('tanfit_mute', m ? '1' : '0'); } catch (e) {}
  };
  root.TanfitAudio = Audio;
})(typeof self !== 'undefined' ? self : this);
