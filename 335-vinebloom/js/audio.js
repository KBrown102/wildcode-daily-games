// audio.js — WebAudio 五声音阶（绽放随连击升调）。无外部依赖，无 AudioContext 时静默。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VineAudio = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SCALE = [392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00]; // G A C D E G A
  function createAudio() {
    var ctx = null, muted = false, master = null;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) { ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination); }
    } catch (e) { ctx = null; }

    function ensure() { if (ctx && ctx.state === 'suspended') ctx.resume(); }
    function tone(freq, dur, type, vol, when) {
      if (!ctx || muted) return;
      ensure();
      var t0 = ctx.currentTime + (when || 0);
      var o = ctx.createOscillator(), gn = ctx.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      gn.gain.setValueAtTime(0.0001, t0);
      gn.gain.exponentialRampToValueAtTime(vol || 0.3, t0 + 0.01);
      gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(gn); gn.connect(master); o.start(t0); o.stop(t0 + dur + 0.02);
    }

    return {
      setMuted: function (m) { muted = !!m; },
      isMuted: function () { return muted; },
      resume: function () { ensure(); },
      playBloom: function (combo) {
        var idx = Math.min(SCALE.length - 1, (combo || 1) - 1);
        tone(SCALE[idx], 0.5, 'sine', 0.32);
        tone(SCALE[idx] * 2, 0.35, 'triangle', 0.10, 0.0);
      },
      playLaunch: function () { tone(220, 0.25, 'sine', 0.18); },
      playWin: function () {
        for (var i = 0; i < 4; i++) tone(SCALE[i + 2], 0.6, 'sine', 0.3, i * 0.12);
      }
    };
  }
  return { createAudio: createAudio };
});
