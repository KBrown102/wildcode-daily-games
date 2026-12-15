// 320-wardspin · 音频层（WebAudio 合成，无外部资源，离线可用）
(function (global) {
  'use strict';
  var ctx = null, master = null, muted = false;
  // 五声音阶（C 大调五声）频率表，按连击升调
  var PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

  function init() {
    if (ctx) return;
    try {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch (e) { ctx = null; }
  }
  function setMuted(b) { muted = b; if (master) master.gain.value = b ? 0 : 0.5; }
  function resume() { if (ctx && ctx.state === 'suspended') ctx.resume(); }

  function blip(freq, dur, type, vol, delay) {
    if (!ctx || muted) return;
    var t0 = ctx.currentTime + (delay || 0);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.3, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  function playParry(combo) {
    var idx = Math.min(PENTA.length - 1, Math.floor((combo || 1) / 3));
    blip(PENTA[idx], 0.18, 'triangle', 0.32);
    blip(PENTA[idx] * 2, 0.10, 'sine', 0.12, 0.005);
  }
  function playHit() { blip(120, 0.28, 'sawtooth', 0.32); blip(80, 0.30, 'sine', 0.22, 0.01); }
  function playPulse() { blip(330, 0.4, 'sine', 0.3); blip(220, 0.5, 'sine', 0.2, 0.02); }
  function playWin() {
    [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { blip(f, 0.3, 'triangle', 0.3, i * 0.12); });
  }
  function playFail() { blip(196, 0.5, 'sawtooth', 0.3); blip(147, 0.6, 'sine', 0.2, 0.05); }

  global.Audio320 = {
    init: init, setMuted: setMuted, resume: resume,
    playParry: playParry, playHit: playHit, playPulse: playPulse,
    playWin: playWin, playFail: playFail
  };
})(typeof window !== 'undefined' ? window : globalThis);
