/* audio.js — 轻量 WebAudio 音效（五声音阶 + 暖垫），零外部资源 */
(function (global) {
  'use strict';
  var ctx = null, master = null, muted = false, pad = null;
  var PENT = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33]; // C D E G A c d
  var KEY = 'sc316_mute';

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

  function loadMute() {
    try { muted = localStorage.getItem(KEY) === '1'; } catch (e) {}
  }
  function saveMute() { try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) {} }

  function note(freq, dur, type, vol, when) {
    if (!ctx || muted) return;
    var t = (when || ctx.currentTime);
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = type || 'triangle';
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.3, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.25));
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + (dur || 0.25) + 0.02);
  }
  // 柔和噪点（挖掘/锤击质感）
  function thunk(dur, vol) {
    if (!ctx || muted) return;
    var t = ctx.currentTime;
    var n = Math.floor((ctx.sampleRate) * (dur || 0.08));
    var buf = ctx.createBuffer(1, n, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    var src = ctx.createBufferSource(); src.buffer = buf;
    var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    var g = ctx.createGain(); g.gain.value = vol || 0.25;
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t);
  }

  var API = {
    init: function () { loadMute(); ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    isMuted: function () { return muted; },
    toggle: function () { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.5; saveMute(); return muted; },
    // 动作音
    mine: function () { ensure(); thunk(0.09, 0.22); note(146.83, 0.18, 'sine', 0.18); },
    merge: function (tier) {
      ensure();
      var i = Math.min(PENT.length - 1, (tier || 2) - 1);
      note(PENT[i], 0.16, 'triangle', 0.3);
      note(PENT[Math.min(PENT.length - 1, i + 2)], 0.22, 'triangle', 0.22, (ctx ? ctx.currentTime + 0.07 : 0));
    },
    deliver: function (tier) {
      ensure();
      var i = Math.min(PENT.length - 1, 2 + (tier || 1));
      note(PENT[i], 0.2, 'square', 0.18);
      note(PENT[Math.min(PENT.length - 1, i + 1)], 0.26, 'triangle', 0.26, (ctx ? ctx.currentTime + 0.05 : 0));
    },
    finish: function (win) {
      ensure(); if (!ctx) return;
      var base = win ? 0 : 2;
      for (var k = 0; k < 4; k++) note(PENT[base + k], 0.4, 'triangle', 0.24, ctx.currentTime + k * 0.1);
    },
    deny: function () { ensure(); note(110, 0.16, 'sawtooth', 0.14); }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  global.SC316_AUDIO = API;
})(typeof window !== 'undefined' ? window : this);
