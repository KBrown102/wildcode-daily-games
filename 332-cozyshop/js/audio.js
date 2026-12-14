// audio.js — 《拾物 · 一铺光》轻量五声音阶音效（WebAudio，零依赖）
// 乌白屏兜底：无音频环境时静默降级。静音状态持久化。
(function () {
  'use strict';
  var AC = null;
  var muted = false;
  try { muted = localStorage.getItem('cozyshop.mute') === '1'; } catch (e) {}

  function ctx() {
    if (AC) return AC;
    try {
      var C = window.AudioContext || window.webkitAudioContext;
      AC = new C();
    } catch (e) { AC = null; }
    return AC;
  }

  // 五声音阶（宫商角徵羽）自低向高，发现越多音越高
  var SCALE = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00];

  function note(freq, dur, gain) {
    if (muted) return;
    var c = ctx(); if (!c) return;
    if (c.state === 'suspended') { try { c.resume(); } catch (e) {} }
    var t0 = c.currentTime;
    var osc = c.createOscillator();
    var g = c.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    var peak = (gain == null ? 0.18 : gain);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(c.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  // 新发现：音高随已发现数量上升
  function discover(count) {
    var i = Math.max(0, Math.min(SCALE.length - 1, count - 1));
    note(SCALE[i], 0.9, 0.2);
    // 叠一个高八度泛音，更亮
    if (i + 5 < SCALE.length) setTimeout(function () { note(SCALE[i + 5], 0.6, 0.08); }, 60);
  }
  // 无反应：极轻的低音，不惩罚
  function nope() { note(146.83, 0.18, 0.06); }
  // 通关：上行琶音
  function win() {
    [0, 2, 4, 7, 9].forEach(function (k, idx) {
      setTimeout(function () { note(SCALE[Math.min(SCALE.length - 1, k)], 0.7, 0.16); }, idx * 110);
    });
  }

  function setMuted(m) {
    muted = !!m;
    try { localStorage.setItem('cozyshop.mute', muted ? '1' : '0'); } catch (e) {}
  }
  function isMuted() { return muted; }

  window.GameAudio = { discover: discover, nope: nope, win: win, setMuted: setMuted, isMuted: isMuted, ctx: ctx };
})();
