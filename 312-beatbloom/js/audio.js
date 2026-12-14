/*
 * audio.js — 312-beatbloom 轻量 WebAudio 合成（浏览器端）
 * 五声音阶：把「跟拍命中」变成悦耳旋律（通感彩蛋）。
 * 静音状态持久化。无 AudioContext 环境（如 Node 冒烟）自动降级为空操作。
 */
(function (global) {
  'use strict';
  var ctx = null, master = null, muted = false, seq = 0;
  var SEMI = [0, 2, 4, 7, 9]; // 大调五声
  var BASE = 261.63;

  function loadMute() {
    try { muted = localStorage.getItem('bb_mute') === '1'; } catch (e) { muted = false; }
    return muted;
  }
  function saveMute() { try { localStorage.setItem('bb_mute', muted ? '1' : '0'); } catch (e) {} }

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
    return ctx;
  }

  function tone(freq, dur, type, gain, when) {
    if (muted || !ctx) return;
    var t0 = (when || ctx.currentTime);
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  function playHit(kind, lane) {
    if (!ensure()) return;
    var idx = (seq++) % SEMI.length;
    var semi = SEMI[idx] + (lane ? 12 : 0);
    var f = BASE * Math.pow(2, semi / 12);
    if (kind === 'perfect') {
      tone(f, 0.42, 'triangle', 0.22);
      tone(f * 2, 0.30, 'sine', 0.10); // 泛音更亮
    } else {
      tone(f, 0.34, 'sine', 0.16);
    }
  }

  function playMiss() {
    if (!ensure()) return;
    tone(150, 0.16, 'sine', 0.05); // 极弱的低音提示，不惩罚
  }

  function tick() {
    if (!ensure()) return;
    tone(880, 0.05, 'sine', 0.035); // 轻柔节拍木鱼，帮跟拍
  }

  function unlock() { ensure(); }

  var API = {
    loadMute: loadMute, saveMute: saveMute,
    isMuted: function () { return muted; },
    setMuted: function (m) { muted = m; saveMute(); },
    playHit: playHit, playMiss: playMiss, tick: tick, unlock: unlock, ensure: ensure
  };
  global.BBAudio = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
