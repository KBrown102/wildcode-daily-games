/* 312 《织锦 · 一经一纬》—— WebAudio 合成音（五声音阶 / 织机音效） */
(function (root, factory) {
  var G = (typeof module === 'object' && module.exports) ? require('./game.js') : root.SC312;
  if (typeof module === 'object' && module.exports) module.exports = factory(G);
  else root.SC312A = factory(G);
})(typeof self !== 'undefined' ? self : this, function (G) {
  'use strict';

  var ctx = null, master = null, padGain = null, muted = false, started = false;
  var PENTA = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25];

  function ensure() {
    if (ctx) return ctx;
    var AC = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return null;
    try { ctx = new AC(); } catch (e) { return null; }
    master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    return ctx;
  }
  function resume() { if (ctx && ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { } } }

  function tone(freq, dur, type, vol, delay, glide) {
    if (muted) return;
    var c = ensure(); if (!c) return;
    var t0 = c.currentTime + (delay || 0);
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
    if (glide) o.frequency.exponentialRampToValueAtTime(Math.max(40, glide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.18, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.03);
  }

  function noise(dur, f, q, vol, delay) {
    if (muted) return;
    var c = ensure(); if (!c) return;
    var t0 = c.currentTime + (delay || 0);
    var n = Math.floor(c.sampleRate * dur);
    var buf = c.createBuffer(1, Math.max(1, n), c.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var src = c.createBufferSource(); src.buffer = buf;
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q || 1.2;
    var g = c.createGain(); g.gain.value = vol || 0.12;
    src.connect(bp); bp.connect(g); g.connect(master);
    src.start(t0); src.stop(t0 + dur + 0.02);
  }

  function startPad() {
    if (started) return;
    var c = ensure(); if (!c) return;
    started = true;
    padGain = c.createGain(); padGain.gain.value = 0.055; padGain.connect(master);
    [110, 164.81].forEach(function (f) {
      var o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.value = 0.5;
      var lfo = c.createOscillator(), lg = c.createGain();
      lfo.frequency.value = 0.07 + Math.random() * 0.05; lg.gain.value = 0.22;
      lfo.connect(lg); lg.connect(g.gain); lfo.start();
      o.connect(g); g.connect(padGain); o.start();
    });
  }

  var API = {
    resume: function () { ensure(); resume(); startPad(); },
    setMuted: function (m) { muted = !!m; if (master) master.gain.value = muted ? 0 : 0.5; },
    isMuted: function () { return muted; },
    toggleMute: function () { API.setMuted(!muted); return muted; },
    shaft: function (on) { tone(on ? 520 : 380, 0.07, 'square', 0.055, 0, on ? 620 : 300); },
    weft: function (k) { tone(PENTA[(k - 1) % PENTA.length] * 0.75, 0.14, 'triangle', 0.10); },
    shuttle: function () { noise(0.26, 1500, 0.9, 0.075, 0); },
    beat: function () { noise(0.12, 180, 1.6, 0.14, 0.16); tone(96, 0.14, 'sine', 0.14, 0.16, 62); },
    rowOk: function (n) { tone(PENTA[n % PENTA.length], 0.34, 'triangle', 0.15); },
    rowBad: function () { tone(150, 0.22, 'sawtooth', 0.075, 0, 96); },
    unweave: function () { noise(0.2, 900, 1.1, 0.08); tone(320, 0.16, 'sine', 0.07, 0, 200); },
    learn: function () { tone(720, 0.1, 'sine', 0.08); tone(960, 0.12, 'sine', 0.06, 0.06); },
    win: function (rows) {
      var n = Math.min(rows, 12);
      for (var i = 0; i < n; i++) tone(PENTA[i % PENTA.length] * (i > 5 ? 2 : 1), 0.42, 'triangle', 0.14, i * 0.13);
    },
    click: function () { tone(660, 0.06, 'square', 0.05); }
  };
  return API;
});
