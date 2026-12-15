// roomsort · 音频（WebAudio 五声音阶 + 柔和环境垫，零外部依赖）
(function (global) {
  "use strict";
  function Audio() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
    this.pad = null;
    this._step = 0;
    try { this.muted = localStorage.getItem("rs_mute") === "1"; } catch (e) {}
  }
  Audio.prototype.ensure = function () {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(this.ctx.destination);
  };
  // 五声音阶（宫商角徵羽）→ 频率
  var SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33];
  Audio.prototype.note = function (i, dur, type, vol) {
    if (!this.ctx || this.muted) return;
    var t = this.ctx.currentTime;
    var o = this.ctx.createOscillator();
    var g = this.ctx.createGain();
    o.type = type || "sine";
    o.frequency.value = SCALE[Math.max(0, Math.min(SCALE.length - 1, i))];
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol || 0.18, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.35));
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + (dur || 0.35) + 0.02);
  };
  // 正确归位：随连击升调
  Audio.prototype.correct = function (combo) {
    this.ensure(); if (!this.ctx) return;
    var step = (combo || 1) - 1;
    this.note((step % 5) + (Math.floor(step / 5) % 2) * 2, 0.32, "sine", 0.16);
    this.note((step % 5) + (Math.floor(step / 5) % 2) * 2 + 2, 0.5, "triangle", 0.05);
  };
  // 放错：柔和低音「差一点」
  Audio.prototype.wrong = function () {
    this.ensure(); if (!this.ctx) return;
    this.note(0, 0.22, "sine", 0.10);
  };
  // 通关琶音
  Audio.prototype.win = function () {
    this.ensure(); if (!this.ctx) return;
    var self = this;
    [0, 2, 4, 5, 4, 5].forEach(function (n, k) {
      setTimeout(function () { self.note(n, 0.4, "sine", 0.16); }, k * 110);
    });
  };
  Audio.prototype.toggleMute = function () {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.9;
    try { localStorage.setItem("rs_mute", this.muted ? "1" : "0"); } catch (e) {}
    return this.muted;
  };
  global.RoomAudio = Audio;
})(typeof window !== "undefined" ? window : globalThis);
