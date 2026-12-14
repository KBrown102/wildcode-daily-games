// audio.js — 《守巷》WebAudio 合成（五声音阶 · 灯语）
(function (global) {
  'use strict';
  var AC = null, master = null, muted = false;
  var PENTA = [0, 2, 4, 7, 9]; // 宫商角徵羽 半音
  function freq(semi) { return 261.63 * Math.pow(2, semi / 12); }
  function ensure() {
    if (AC) return;
    var C = global.AudioContext || global.webkitAudioContext;
    if (!C) return;
    AC = new C();
    master = AC.createGain(); master.gain.value = 0.5; master.connect(AC.destination);
  }
  function blip(semi, dur, type, vol) {
    if (muted || !AC) return;
    var t = AC.currentTime;
    var o = AC.createOscillator(); var g = AC.createGain();
    o.type = type || 'sine'; o.frequency.value = freq(semi);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol || 0.3, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.25));
    o.connect(g); g.connect(master); o.start(t); o.stop(t + (dur || 0.25) + 0.02);
  }
  function noise(dur, vol) {
    if (muted || !AC) return;
    var t = AC.currentTime, n = Math.floor(AC.sampleRate * (dur || 0.15));
    var buf = AC.createBuffer(1, n, AC.sampleRate); var d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var s = AC.createBufferSource(); s.buffer = buf;
    var g = AC.createGain(); g.gain.value = vol || 0.2;
    var f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600;
    s.connect(f); f.connect(g); g.connect(master); s.start(t);
  }
  var api = {
    init: function () { ensure(); if (AC && AC.state === 'suspended') AC.resume(); },
    setMuted: function (m) { muted = m; },
    isMuted: function () { return muted; },
    build: function () { blip(7, 0.3, 'triangle', 0.3); },
    upgrade: function (tier) { blip(7 + PENTA[Math.min(tier, 4)], 0.32, 'triangle', 0.32); blip(7 + 12 + PENTA[Math.min(tier, 4)], 0.28, 'sine', 0.18); },
    kill: function () { blip(12 + PENTA[Math.floor(Math.random() * 5)], 0.12, 'sine', 0.12); },
    leak: function () { noise(0.18, 0.18); },
    waveClear: function () { [0, 4, 7, 12].forEach(function (s, i) { setTimeout(function () { blip(s, 0.3, 'triangle', 0.25); }, i * 70); }); },
    win: function () { [0, 4, 7, 12, 16].forEach(function (s, i) { setTimeout(function () { blip(s, 0.4, 'triangle', 0.28); }, i * 110); }); }
  };
  global.SCAudio323 = api;
})(typeof window !== 'undefined' ? window : globalThis);
