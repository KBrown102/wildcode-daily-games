// audio.js — WebAudio 五声音阶旋律 + 命中音效（零样本、零外部依赖）
(function (root) {
  "use strict";
  // C 大调五声音阶（治愈、明亮）
  const PENTA = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
  // 8 拍一段的温柔旋律（索引到 PENTA）
  const MELODY = [0, 2, 4, 2, 3, 5, 4, 2];

  function AudioEngine() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.ready = false;
  }
  AudioEngine.prototype.init = function () {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(this.ctx.destination);
    this.ready = true;
  };
  AudioEngine.prototype.resume = function () {
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
  };
  AudioEngine.prototype.setMuted = function (m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.9;
  };
  AudioEngine.prototype._tone = function (freq, t, dur, peak, type) {
    if (!this.ready || this.muted) return;
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || "triangle";
    o.frequency.value = freq;
    o.connect(g); g.connect(this.master);
    const a = 0.012, r = dur;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + r);
    o.start(t); o.stop(t + a + r + 0.02);
  };
  // 每拍的旋律音（与游戏时钟对齐，由 main 在跨拍时调用）
  AudioEngine.prototype.beat = function (beatIndex) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const note = PENTA[MELODY[beatIndex % MELODY.length]];
    this._tone(note, t, 0.32, 0.16, "triangle");
  };
  AudioEngine.prototype.perfect = function () {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this._tone(PENTA[5], t, 0.18, 0.22, "sine");
    this._tone(PENTA[7], t + 0.06, 0.22, 0.18, "sine");
  };
  AudioEngine.prototype.good = function () {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this._tone(PENTA[3], t, 0.16, 0.14, "sine");
  };
  AudioEngine.prototype.miss = function () {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this._tone(146.83, t, 0.12, 0.08, "sine");
  };
  root.BBAudio = new AudioEngine();
})(window);
