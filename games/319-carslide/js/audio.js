// 319-carslide · 音频层（WebAudio 合成，无外部资源，离线可用）
(function (global) {
  'use strict';
  var ctx = null;
  var muted = false;
  try { muted = localStorage.getItem('cs319_mute') === '1'; } catch (e) { }

  function ensure() {
    if (ctx) return ctx;
    try {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch (e) { ctx = null; }
    return ctx;
  }

  function blip(freq, dur, type, gain) {
    var c = ensure(); if (!c || muted) return;
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'triangle';
    o.frequency.value = freq;
    var now = c.currentTime;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gain || 0.18, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g); g.connect(c.destination);
    o.start(now); o.stop(now + dur + 0.02);
  }

  function click() { blip(330 + Math.random() * 30, 0.09, 'triangle', 0.12); }
  function thud() { blip(180, 0.12, 'sine', 0.14); }

  function win() {
    var notes = [523.25, 587.33, 659.25, 783.99, 880.0]; // 五声音阶感
    notes.forEach(function (f, i) {
      setTimeout(function () { blip(f, 0.5, 'triangle', 0.16); }, i * 90);
    });
  }

  function isMuted() { return muted; }
  function setMute(m) {
    muted = !!m;
    try { localStorage.setItem('cs319_mute', muted ? '1' : '0'); } catch (e) { }
  }
  function toggleMute() { setMute(!muted); return muted; }
  function resume() { var c = ensure(); if (c && c.state === 'suspended') c.resume(); }

  var API = { click: click, thud: thud, win: win, isMuted: isMuted, setMute: setMute, toggleMute: toggleMute, resume: resume };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  global.Audio319 = API;
})(typeof window !== 'undefined' ? window : globalThis);
