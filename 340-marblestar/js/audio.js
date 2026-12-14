/*
 * 340-marblestar · 音频层（WebAudio，零依赖）
 * 五声音阶：C D E G A，连击越高音越亮；收集/通关/发射各有音色。静音状态持久化。
 */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) module.exports = factory();
  else (typeof self !== "undefined" ? self : this).Audio2 = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var STORE_KEY = "marblestar_muted";
  var SCALE = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.0];

  function Audio2() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    try { this.muted = localStorage.getItem(STORE_KEY) === "1"; } catch (e) { this.muted = false; }
  }

  Audio2.prototype._ensure = function () {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(this.ctx.destination);
  };

  Audio2.prototype.resume = function () { this._ensure(); };

  Audio2.prototype.setMuted = function (m) {
    this.muted = !!m;
    try { localStorage.setItem(STORE_KEY, this.muted ? "1" : "0"); } catch (e) {}
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.9;
  };

  Audio2.prototype.toggle = function () { this.setMuted(!this.muted); return this.muted; };

  Audio2.prototype._tone = function (freq, dur, type, gain, when) {
    if (!this.ctx || this.muted) return;
    var t = (when || this.ctx.currentTime);
    var o = this.ctx.createOscillator();
    var g = this.ctx.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain || 0.25, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  };

  // 收集：连击越高音越亮（沿五声音阶上行）
  Audio2.prototype.collect = function (combo) {
    this._ensure();
    var idx = Math.max(0, Math.min(SCALE.length - 1, (combo - 1) + 2));
    this._tone(SCALE[idx], 0.28, "triangle", 0.28);
    this._tone(SCALE[idx] * 2, 0.16, "sine", 0.10);
  };

  Audio2.prototype.fire = function () {
    this._ensure();
    if (!this.ctx || this.muted) return;
    var t = this.ctx.currentTime;
    var o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(180, t);
    o.frequency.exponentialRampToValueAtTime(520, t + 0.12);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.2);
  };

  Audio2.prototype.win = function () {
    this._ensure();
    if (!this.ctx || this.muted) return;
    var t = this.ctx.currentTime;
    var arp = [SCALE[0], SCALE[2], SCALE[3], SCALE[4], SCALE[5], SCALE[7]];
    for (var i = 0; i < arp.length; i++) this._tone(arp[i], 0.5, "triangle", 0.26, t + i * 0.09);
  };

  Audio2.prototype.lose = function () {
    this._ensure();
    if (!this.ctx || this.muted) return;
    var t = this.ctx.currentTime;
    this._tone(SCALE[2] * 0.75, 0.4, "sine", 0.2, t);
    this._tone(SCALE[0] * 0.75, 0.5, "sine", 0.16, t + 0.08);
  };

  return Audio2;
});
