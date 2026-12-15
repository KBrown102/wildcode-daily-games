/* SC307A — 临帖 · 一笔  音频层（WebAudio 合成，零外部资源）
 * 笔尖沙沙（带通噪声，随笔速变响），每一笔落实在五声音阶取一音，
 * 临完一句诗时按落笔顺序连成一段小调 —— 你把字写实的次序，就是收帖时听到的曲子。
 */
(function (root) {
  'use strict';

  var ctx = null, master = null, muted = false, started = false;
  var padNodes = [];
  var scratchSrc = null, scratchGain = null, scratchFilt = null;

  var PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
  function hz(semi) { return 261.63 * Math.pow(2, semi / 12); }

  function ensure() {
    if (ctx) return true;
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.82;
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

  function startPad() {
    if (!ensure() || padNodes.length) return;
    [55, 82.5].forEach(function (f, i) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.value = i === 0 ? 0.028 : 0.016;
      o.connect(g); g.connect(master); o.start();
      padNodes.push(o, g);
    });
    // 笔尖沙沙的常驻噪声源
    scratchSrc = ctx.createBufferSource();
    scratchSrc.buffer = noiseBuffer(3); scratchSrc.loop = true;
    scratchFilt = ctx.createBiquadFilter();
    scratchFilt.type = 'bandpass'; scratchFilt.frequency.value = 1800; scratchFilt.Q.value = 0.9;
    scratchGain = ctx.createGain(); scratchGain.gain.value = 0;
    scratchSrc.connect(scratchFilt); scratchFilt.connect(scratchGain); scratchGain.connect(master);
    scratchSrc.start();
  }

  function setScratch(spd, down) {
    if (!scratchGain) return;
    var target = down ? Math.min(0.16, 0.02 + spd / 1400) : 0;
    var now = ctx.currentTime;
    scratchGain.gain.setTargetAtTime(target, now, 0.04);
    scratchFilt.frequency.setTargetAtTime(1200 + Math.min(1600, spd * 6), now, 0.05);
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

  var A = {
    init: function () { if (ensure() && ctx.state === 'suspended') ctx.resume(); startPad(); started = true; },
    setMuted: function (m) { muted = !!m; if (master) master.gain.value = muted ? 0 : 0.82; },
    isMuted: function () { return muted; },
    scratch: function (spd, down) { if (started) setScratch(spd, down); },
    stroke: function (idx) { tone(hz(PENTA[Math.min(PENTA.length - 1, idx)] + 12), 0.5, 'sine', 0.20); tone(hz(PENTA[Math.min(PENTA.length - 1, idx)] + 19), 0.34, 'sine', 0.08); },
    win: function (order) {
      for (var i = 0; i < order.length; i++) tone(hz(PENTA[Math.min(PENTA.length - 1, i)] + 12), 0.6, 'sine', 0.18, i * 0.2);
      tone(hz(24), 1.4, 'sine', 0.12, order.length * 0.2 + 0.1);
    },
    lose: function () { tone(hz(-5), 0.9, 'sine', 0.12); tone(hz(-12), 1.1, 'sine', 0.09); },
    ui: function () { tone(hz(12), 0.10, 'triangle', 0.10); }
  };

  root.SC307A = A;
})(typeof globalThis !== 'undefined' ? globalThis : this);
