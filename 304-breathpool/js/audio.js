/* 304-breathpool · audio.js —— WebAudio 合成：水声 / 呼吸垫音 / 五声音阶点灯 */
(function (root) {
  'use strict';
  var ctx = null, master = null, padGain = null, muted = false, started = false;
  var PENTA = [0, 2, 4, 7, 9];

  function hz(semi) { return 220 * Math.pow(2, semi / 12); }

  function ensure() {
    if (ctx) return ctx;
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.85;
    master.connect(ctx.destination);
    return ctx;
  }

  function resume() {
    ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }

  function startPad() {
    if (!ensure() || started) return;
    started = true;
    padGain = ctx.createGain();
    padGain.gain.value = 0.0;
    var lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 620;
    padGain.connect(lp); lp.connect(master);
    [55, 82.4, 110.5].forEach(function (f, i) {
      var o = ctx.createOscillator();
      o.type = i === 2 ? 'triangle' : 'sine';
      o.frequency.value = f * (1 + (i - 1) * 0.0016);
      var g = ctx.createGain(); g.gain.value = 0.14 / (i + 1);
      o.connect(g); g.connect(padGain); o.start();
    });
    padGain.gain.linearRampToValueAtTime(0.10, ctx.currentTime + 3.0);
  }

  function tone(freq, dur, type, vol, delay, detune) {
    if (!ensure() || muted) return;
    var t0 = ctx.currentTime + (delay || 0);
    var o = ctx.createOscillator();
    o.type = type || 'sine';
    o.frequency.value = freq;
    if (detune) o.detune.value = detune;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  function noise(dur, freq, q, vol, delay) {
    if (!ensure() || muted) return;
    var t0 = ctx.currentTime + (delay || 0);
    var n = Math.floor(ctx.sampleRate * dur);
    var buf = ctx.createBuffer(1, Math.max(1, n), ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var s = ctx.createBufferSource(); s.buffer = buf;
    var f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q || 1.2;
    var g = ctx.createGain(); g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t0);
  }

  var A = {
    resume: resume,
    startPad: startPad,
    setMuted: function (m) {
      muted = !!m;
      if (master) master.gain.value = muted ? 0 : 0.85;
    },
    isMuted: function () { return muted; },
    // 发波：一声低沉的「咚」+ 水花
    wave: function () { tone(96, 0.34, 'sine', 0.30); noise(0.26, 900, 0.9, 0.14); },
    // 同相：上行五声音阶
    good: function (note, mag) {
      var s = PENTA[note % 5] + 12 * Math.floor(note / 5) + 24;
      tone(hz(s), 0.30, 'triangle', 0.05 + 0.11 * Math.min(1, mag * 3));
    },
    // 反相：一记闷响
    bad: function () { tone(72, 0.24, 'sine', 0.16); noise(0.16, 260, 1.6, 0.07); },
    // 点亮：铜铃
    lit: function (note) {
      var s = PENTA[note % 5] + 12 * Math.floor(note / 5) + 24;
      tone(hz(s), 1.15, 'sine', 0.20);
      tone(hz(s + 12), 0.85, 'sine', 0.09, 0.02);
      tone(hz(s + 19), 0.55, 'triangle', 0.05, 0.03);
      noise(0.30, 2600, 2.0, 0.05, 0.01);
    },
    denied: function () { tone(58, 0.14, 'square', 0.05); },
    win: function (notes) {
      var arr = notes || [0, 2, 4, 7];
      arr.forEach(function (n, i) {
        var s = PENTA[n % 5] + 12 * Math.floor(n / 5) + 24;
        tone(hz(s), 0.9, 'sine', 0.17, 0.14 * i);
        tone(hz(s + 12), 0.6, 'sine', 0.06, 0.14 * i + 0.02);
      });
      tone(hz(12), 2.4, 'sine', 0.12, 0.14 * arr.length);
    },
    lose: function () { tone(hz(-5), 1.4, 'sine', 0.14); tone(hz(-12), 1.8, 'sine', 0.08, 0.08); }
  };
  root.SCA = A;
})(typeof window !== 'undefined' ? window : this);
