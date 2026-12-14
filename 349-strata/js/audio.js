// 349-strata · 音频（WebAudio 五声音阶 + 轻响；静音持久化）
(function (global) {
  'use strict';
  var KEY = 'strata_mute';
  function Audio() {
    this.ctx = null; this.muted = (localStorage.getItem(KEY) === '1'); this.combo = 0; this.last = 0;
    var scale = [261.63, 293.66, 329.63, 392.00, 440.00]; // C D E G A
    this.scale = scale;
  }
  Audio.prototype.ensure = function () {
    if (this.ctx) return;
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.ctx = null; }
  };
  Audio.prototype.setMuted = function (m) {
    this.muted = m; try { localStorage.setItem(KEY, m ? '1' : '0'); } catch (e) {}
  };
  Audio.prototype.tone = function (freq, dur, type, gain, when) {
    if (this.muted || !this.ctx) return;
    var t0 = (when || this.ctx.currentTime);
    var o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.12, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(this.ctx.destination); o.start(t0); o.stop(t0 + dur + 0.02);
  };
  Audio.prototype.noiseBurst = function (dur, gain) {
    if (this.muted || !this.ctx) return;
    var t0 = this.ctx.currentTime, len = Math.floor(this.ctx.sampleRate * dur);
    var buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    var src = this.ctx.createBufferSource(); src.buffer = buf;
    var f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.8;
    var g = this.ctx.createGain(); g.gain.value = gain || 0.06;
    src.connect(f); f.connect(g); g.connect(this.ctx.destination); src.start(t0);
  };
  Audio.prototype.brush = function () {
    this.ensure(); if (!this.ctx) return;
    var now = this.ctx.currentTime;
    this.combo++; if (now - this.last > 0.9) this.combo = 1; this.last = now;
    var note = this.scale[(this.combo - 1) % this.scale.length];
    this.tone(note * (this.combo > 5 ? 2 : 1), 0.22, 'sine', 0.10);
    this.noiseBurst(0.08, 0.03);
  };
  Audio.prototype.crack = function () {
    this.ensure(); if (!this.ctx) return;
    this.combo = 0;
    this.tone(110, 0.18, 'square', 0.10); this.tone(82, 0.22, 'triangle', 0.08);
  };
  Audio.prototype.win = function () {
    this.ensure(); if (!this.ctx) return;
    var t0 = this.ctx.currentTime, s = this.scale;
    for (var i = 0; i < 5; i++) this.tone(s[i % s.length] * (1 + Math.floor(i / s.length)), 0.5, 'sine', 0.12, t0 + i * 0.11);
    this.tone(523.25, 0.9, 'sine', 0.10, t0 + 0.6);
  };
  global.STRATAudio = Audio;
})(typeof window !== 'undefined' ? window : globalThis);
