/* SC306A — 纸鸢 · 一线  音频层（WebAudio 合成，零外部资源）
 * 风声垫底（噪声 + 带通，随风速变调），抖线是绷绳的一记闷响，
 * 点亮字条按序在五声音阶上取一音 —— 你把字条点亮的顺序，就是收工时听到的那首曲子。
 */
(function (root) {
  'use strict';

  var ctx = null, master = null, muted = false, started = false;
  var windSrc = null, windGain = null, windFilt = null;
  var padNodes = [];

  var PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];   // 宫商角徵羽 + 上八度
  function hz(semi) { return 261.63 * Math.pow(2, semi / 12); }

  function ensure() {
    if (ctx) return true;
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.85;
    master.connect(ctx.destination);
    return true;
  }

  function noiseBuffer(sec) {
    var n = Math.floor(ctx.sampleRate * sec);
    var b = ctx.createBuffer(1, n, ctx.sampleRate);
    var d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  function startWind() {
    if (!ensure() || windSrc) return;
    windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuffer(3);
    windSrc.loop = true;
    windFilt = ctx.createBiquadFilter();
    windFilt.type = 'bandpass'; windFilt.frequency.value = 420; windFilt.Q.value = 0.85;
    windGain = ctx.createGain(); windGain.gain.value = 0.05;
    windSrc.connect(windFilt); windFilt.connect(windGain); windGain.connect(master);
    windSrc.start();

    // 低频垫音（两个失谐正弦，像巷子里空空的回响）
    [55, 82.5].forEach(function (f, i) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.value = i === 0 ? 0.030 : 0.018;
      o.connect(g); g.connect(master); o.start();
      padNodes.push(o, g);
    });
  }

  function setWind(w) {
    if (!windFilt || !windGain) return;
    var k = Math.max(0, Math.min(1, (w - 1) / 11));
    windFilt.frequency.value = 320 + k * 760;
    windGain.gain.value = 0.030 + k * 0.085;
  }

  function tone(freq, dur, type, vol, when) {
    if (!ensure() || muted) return;
    var t = (when || 0) + ctx.currentTime;
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol == null ? 0.18 : vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.03);
  }

  function noiseHit(dur, freq, vol) {
    if (!ensure() || muted) return;
    var s = ctx.createBufferSource(); s.buffer = noiseBuffer(dur + 0.05);
    var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 2.2;
    var g = ctx.createGain();
    var t = ctx.currentTime;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t); s.stop(t + dur + 0.05);
  }

  var A = {
    init: function () { if (ensure() && ctx.state === 'suspended') ctx.resume(); startWind(); started = true; },
    setMuted: function (m) {
      muted = !!m;
      if (master) master.gain.value = muted ? 0 : 0.85;
    },
    isMuted: function () { return muted; },
    wind: function (w) { if (started) setWind(w); },
    tug: function () { noiseHit(0.13, 900, 0.16); tone(150, 0.10, 'triangle', 0.09); },
    lit: function (idx) { tone(hz(PENTA[Math.min(PENTA.length - 1, idx)] + 12), 0.55, 'sine', 0.20); tone(hz(PENTA[Math.min(PENTA.length - 1, idx)] + 19), 0.40, 'sine', 0.09); },
    exhaust: function () { tone(96, 0.42, 'sawtooth', 0.10); },
    recover: function () { tone(hz(7), 0.28, 'sine', 0.10); },
    win: function (order) {
      for (var i = 0; i < order.length; i++) tone(hz(PENTA[Math.min(PENTA.length - 1, i)] + 12), 0.62, 'sine', 0.19, i * 0.22);
      tone(hz(24), 1.4, 'sine', 0.13, order.length * 0.22 + 0.1);
    },
    lose: function () { tone(hz(-5), 0.9, 'sine', 0.13); tone(hz(-12), 1.1, 'sine', 0.10); },
    ui: function () { tone(hz(12), 0.10, 'triangle', 0.10); }
  };

  root.SC306A = A;
})(typeof globalThis !== 'undefined' ? globalThis : this);
