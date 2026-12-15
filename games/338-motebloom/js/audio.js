/*
 * 338-motebloom · 拾光 · 一脉生 — 音频层
 * WebAudio 五声音阶（宫商角徵羽），柔和正弦/三角，命中随连击升调，绽放奏上行琶音。
 * 零外部依赖；移动端需用户手势后 init+resume（由 ui.js 在「开始」按钮里触发）。
 */
(function (global) {
  'use strict';
  var ctx = null, master = null, muted = false;
  // 五声音阶半音偏移（C 大调五声：宫商角徵羽）
  var SCALE = [0, 2, 4, 7, 9];
  var BASE = 261.63; // C4

  function init() {
    if (ctx) return;
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.22;
    master.connect(ctx.destination);
  }
  function resume() { if (ctx && ctx.state === 'suspended') ctx.resume(); }

  function penta(i) {
    var oct = Math.floor(i / 5);
    var deg = ((i % 5) + 5) % 5;
    return BASE * Math.pow(2, (SCALE[deg] + 12 * oct) / 12);
  }

  function note(freq, dur, type, vol) {
    if (!ctx || muted) return;
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    var t = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol || 0.5, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.03);
  }

  function catchNote(combo) {
    var i = Math.min(Math.max(combo, 1), 16);
    note(penta(i + 2), 0.22, 'sine', 0.40);
  }
  function goldNote() {
    note(penta(7), 0.40, 'triangle', 0.5);
    note(penta(9), 0.55, 'sine', 0.28);
  }
  function evolveNote(stage) {
    if (!ctx || muted) return;
    var seq = [0, 2, 4, 7];
    for (var k = 0; k < seq.length; k++) {
      (function (kk) {
        setTimeout(function () { note(penta(seq[kk] + (stage - 1)), 0.5, 'sine', 0.5); }, kk * 95);
      })(k);
    }
  }

  function setMuted(m) {
    muted = m;
    if (master) master.gain.value = m ? 0 : 0.22;
  }
  function isMuted() { return muted; }

  global.Audio338 = {
    init: init, resume: resume,
    catchNote: catchNote, goldNote: goldNote, evolveNote: evolveNote,
    setMuted: setMuted, isMuted: isMuted
  };
})(typeof window !== 'undefined' ? window : this);
