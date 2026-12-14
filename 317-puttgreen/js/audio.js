/* audio.js — 轻量 WebAudio 音效（五声音阶 + 推杆/水声），零外部资源 */
(function (global) {
  'use strict';
  var ctx = null, master = null, muted = false;
  var PENT = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25];
  var KEY = 'sc317_mute';

  function ensure() {
    if (ctx) return;
    try {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
    } catch (e) { ctx = null; }
  }
  function loadMute() { try { muted = localStorage.getItem(KEY) === '1'; } catch (e) {} }
  function saveMute() { try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) {} }

  function note(freq, dur, type, vol, when) {
    if (!ctx || muted) return;
    var t = (when || ctx.currentTime);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'triangle'; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.3, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.25));
    o.connect(g); g.connect(master); o.start(t); o.stop(t + (dur || 0.25) + 0.02);
  }
  function noise(dur, vol, lp) {
    if (!ctx || muted) return;
    var t = ctx.currentTime, n = Math.floor(ctx.sampleRate * (dur || 0.1));
    var buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    var src = ctx.createBufferSource(); src.buffer = buf;
    var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp || 800;
    var g = ctx.createGain(); g.gain.value = vol || 0.25;
    src.connect(f); f.connect(g); g.connect(master); src.start(t);
  }

  var API = {
    init: function () { loadMute(); ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    isMuted: function () { return muted; },
    toggle: function () { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.5; saveMute(); return muted; },
    putt: function (power) {
      ensure(); if (!ctx) return;
      var p = Math.max(0, Math.min(1, power || 0.5));
      note(180 + p * 260, 0.12, 'triangle', 0.22 + p * 0.12);
      noise(0.05, 0.12, 1200);
    },
    wall: function () { ensure(); note(150, 0.07, 'square', 0.10); noise(0.04, 0.10, 500); },
    sand: function () { ensure(); noise(0.12, 0.10, 600); },
    water: function () { ensure(); noise(0.25, 0.22, 900); note(220, 0.18, 'sine', 0.12); },
    sink: function () {
      ensure(); if (!ctx) return;
      var base = 2;
      for (var k = 0; k < 5; k++) note(PENT[base + k], 0.45, 'triangle', 0.26, ctx.currentTime + k * 0.09);
    },
    deny: function () { ensure(); note(110, 0.14, 'sawtooth', 0.12); }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  global.SC317_AUDIO = API;
})(typeof window !== 'undefined' ? window : this);
