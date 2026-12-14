/**
 * core/audio.js —— WebAudio 即时合成（五声音阶）
 * 命名空间：EK.audio
 * 零资源文件；首次用户手势后才创建 AudioContext（自动播放策略）
 */
(function (g) {
  'use strict';
  var EK = g.EK = g.EK || {};

  var PENTA = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00];
  var actx = null;
  var master = null;
  var muted = false;

  function ensure() {
    if (actx) {
      if (actx.state === 'suspended' && actx.resume) actx.resume();
      return actx;
    }
    try {
      var AC = g.AudioContext || g.webkitAudioContext;
      if (!AC) return null;
      actx = new AC();
      master = actx.createGain();
      master.gain.value = 0.55;
      master.connect(actx.destination);
    } catch (e) { actx = null; }
    return actx;
  }

  function tone(freq, dur, vol, wave, slideTo, delay) {
    if (muted) return;
    var ctx = ensure();
    if (!ctx) return;
    var t0 = ctx.currentTime + (delay || 0);
    var o = ctx.createOscillator();
    var gn = ctx.createGain();
    o.type = wave || 'triangle';
    o.frequency.setValueAtTime(Math.max(30, freq), t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    gn.gain.setValueAtTime(0.0001, t0);
    gn.gain.linearRampToValueAtTime(vol, t0 + 0.008);
    gn.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    o.connect(gn); gn.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.03);
  }

  function noise(dur, vol, hp) {
    if (muted) return;
    var ctx = ensure();
    if (!ctx) return;
    var n = Math.floor(ctx.sampleRate * dur);
    if (n <= 0) return;
    var buf = ctx.createBuffer(1, n, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var src = ctx.createBufferSource();
    src.buffer = buf;
    var f = ctx.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = hp || 700;
    var gn = ctx.createGain(); gn.gain.value = vol;
    src.connect(f); f.connect(gn); gn.connect(master);
    src.start();
  }

  var SFX = {
    shoot:    function () { tone(PENTA[5], 0.06, 0.035, 'square', PENTA[3]); },
    hit:      function () { tone(PENTA[6], 0.05, 0.03, 'triangle', PENTA[5]); },
    kill:     function () { tone(PENTA[4], 0.09, 0.045, 'sine', PENTA[6]); },
    level:    function () { for (var i = 0; i < 5; i++) (function (k) { tone(PENTA[k + 3], 0.16, 0.07, 'sine', 0, k * 0.06); })(i); },
    evolve:   function () { for (var i = 0; i < 6; i++) (function (k) { tone(PENTA[k + 2], 0.5, 0.08, 'sine', 0, k * 0.05); })(i); noise(0.3, 0.05, 1200); },
    hurt:     function () { tone(180, 0.16, 0.10, 'sawtooth', 80); },
    down:     function () { tone(120, 0.5, 0.12, 'sawtooth', 48); },
    revive:   function () { tone(196, 0.35, 0.10, 'sine', 784); },
    item:     function () { tone(PENTA[7], 0.10, 0.06, 'sine', PENTA[8]); },
    epic:     function () { tone(PENTA[8], 0.12, 0.07, 'sine'); tone(PENTA[9], 0.18, 0.07, 'sine', 0, 0.09); },
    boss:     function () { tone(110, 0.7, 0.11, 'sawtooth', 92); tone(116.5, 0.7, 0.09, 'sawtooth', 98); },
    dash:     function () { noise(0.12, 0.05, 1600); },
    ult:      function () { for (var i = 0; i < 4; i++) (function (k) { tone(PENTA[k + 5], 0.9, 0.09, 'sine', PENTA[k + 5] * 1.5, k * 0.04); })(i); noise(0.4, 0.06, 500); },
    win:      function () { for (var i = 0; i < 8; i++) (function (k) { tone(PENTA[k], 0.6, 0.08, 'sine', 0, k * 0.11); })(i); },
    over:     function () { for (var i = 0; i < 6; i++) (function (k) { tone(PENTA[5 - k] * 0.5, 0.4, 0.08, 'sine', 0, k * 0.12); })(i); },
    ui:       function () { tone(PENTA[5], 0.04, 0.03, 'sine'); }
  };

  EK.audio = {
    init: function () { ensure(); },
    sfx: function (name) { var f = SFX[name]; if (f) { try { f(); } catch (e) {} } },
    get muted() { return muted; },
    setMute: function (v) { muted = !!v; },
    toggle: function () { muted = !muted; return muted; }
  };
})(typeof window !== 'undefined' ? window : this);
