/* audio.js — 轻量 WebAudio 音效（五声音阶拾光 + 发射/反弹），零外部资源 */
(function (global) {
  'use strict';
  var ctx = null, master = null, muted = false;
  var PENT = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00];
  var KEY = 'sc318_mute';
  loadMute(); // 模块加载即读取持久化静音状态，使 boot 期 isMuted() 已正确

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
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.3, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.3));
    o.connect(g); g.connect(master); o.start(t); o.stop(t + (dur || 0.3) + 0.02);
  }
  function noise(dur, vol, lp) {
    if (!ctx || muted) return;
    var t = ctx.currentTime, n = Math.floor(ctx.sampleRate * (dur || 0.1));
    var buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    var src = ctx.createBufferSource(); src.buffer = buf;
    var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp || 900;
    var g = ctx.createGain(); g.gain.value = vol || 0.2;
    src.connect(f); f.connect(g); g.connect(master); src.start(t);
  }

  var API = {
    init: function () { loadMute(); ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    isMuted: function () { return muted; },
    toggle: function () { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.5; saveMute(); return muted; },
    // 发射：力度越大音越亮
    launch: function (power) {
      ensure(); if (!ctx) return;
      var p = Math.max(0, Math.min(1, power || 0.5));
      note(180 + p * 200, 0.14, 'triangle', 0.18 + p * 0.10);
      noise(0.06, 0.10, 1400);
    },
    // 收集光点：连击越高音越高的五声音阶（通感彩蛋）
    collect: function (combo) {
      ensure(); if (!ctx) return;
      var idx = Math.min(PENT.length - 1, 2 + Math.min(combo - 1, 7));
      note(PENT[idx], 0.42, 'sine', 0.26);
      note(PENT[idx] * 2, 0.30, 'sine', 0.08);
    },
    wall: function () { ensure(); note(140, 0.06, 'square', 0.08); noise(0.035, 0.08, 480); },
    deny: function () { ensure(); note(110, 0.14, 'sawtooth', 0.10); }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  global.SC318_AUDIO = API;
})(typeof window !== 'undefined' ? window : this);
