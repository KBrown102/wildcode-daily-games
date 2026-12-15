// 回响 · 一池磬 —— WebAudio（低频垫音 + 敲水 + 五声磬音 + 通关回放）
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SC311 = Object.assign(root.SC311 || {}, { A: factory() });
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  let ac = null, muted = false, master = null, pad = null, padGain = null, started = false;
  let noiseBuf = null;

  function ensure() {
    if (ac) return ac;
    const AC = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return null;
    try { ac = new AC(); } catch (e) { return null; }
    master = ac.createGain(); master.gain.value = muted ? 0 : 0.85; master.connect(ac.destination);
    return ac;
  }
  function resume() {
    const c = ensure(); if (!c) return;
    if (c.state === 'suspended') c.resume();
    if (!started) { padOn(); started = true; }
  }
  function setMuted(m) {
    muted = !!m;
    if (master) master.gain.value = muted ? 0 : 0.85;
  }
  function isMuted() { return muted; }

  function noise() {
    if (noiseBuf) return noiseBuf;
    const n = ac.sampleRate * 0.6;
    noiseBuf = ac.createBuffer(1, n, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    return noiseBuf;
  }

  // 垫音：夜池低频
  function padOn() {
    const c = ensure(); if (!c) return;
    if (pad) return;
    padGain = c.createGain(); padGain.gain.value = 0.0; padGain.connect(master);
    pad = [];
    [55, 82.5, 110].forEach(function (f, i) {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const g = c.createGain(); g.gain.value = [0.30, 0.16, 0.09][i];
      const lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = [0.07, 0.11, 0.05][i];
      const lg = c.createGain(); lg.gain.value = g.gain.value * 0.55;
      lfo.connect(lg); lg.connect(g.gain);
      o.connect(g); g.connect(padGain);
      o.start(); lfo.start();
      pad.push(o, lfo);
    });
    padGain.gain.linearRampToValueAtTime(0.16, c.currentTime + 2.2);
  }

  // 敲水
  function splash() {
    const c = ensure(); if (!c || muted) return;
    const s = c.createBufferSource(); s.buffer = noise();
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 1.1;
    const g = c.createGain();
    g.gain.setValueAtTime(0.30, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.30);
    s.connect(bp); bp.connect(g); g.connect(master);
    s.start(); s.stop(c.currentTime + 0.34);
  }

  // 磬音：正弦 + 泛音，长衰减
  function chime(freq, vol) {
    const c = ensure(); if (!c || muted) return;
    const t0 = c.currentTime;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime((vol || 0.30), t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + 1.85);
    g.connect(master);
    [[1, 1], [2.02, 0.32], [3.01, 0.14]].forEach(function (p) {
      const o = c.createOscillator(); o.type = 'sine';
      o.frequency.value = freq * p[0];
      const og = c.createGain(); og.gain.value = p[1];
      o.connect(og); og.connect(g);
      o.start(t0); o.stop(t0 + 1.95);
    });
  }
  const FREQ = [261.63, 293.66, 329.63, 392.00, 440.00];
  function note(n) { chime(FREQ[n] || 261.63, 0.30); }
  function hit(n) { chime((FREQ[n] || 261.63) * 2, 0.34); }
  function wrong() {
    const c = ensure(); if (!c || muted) return;
    const t0 = c.currentTime;
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(180, t0);
    o.frequency.exponentialRampToValueAtTime(96, t0 + 0.22);
    const g = c.createGain();
    g.gain.setValueAtTime(0.16, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.26);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + 0.28);
  }
  // 通关：回放整段乐谱
  function playScore(arr) {
    const c = ensure(); if (!c || muted) return;
    arr.forEach(function (n, i) { setTimeout(function () { note(n); }, i * 260); });
  }
  function fail() {
    const c = ensure(); if (!c || muted) return;
    const t0 = c.currentTime;
    const s = c.createBufferSource(); s.buffer = noise();
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
    const g = c.createGain();
    g.gain.setValueAtTime(0.22, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 1.1);
    s.connect(lp); lp.connect(g); g.connect(master);
    s.start(); s.stop(c.currentTime + 1.2);
  }
  function click() {
    const c = ensure(); if (!c || muted) return;
    const t0 = c.currentTime;
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = 660;
    const g = c.createGain();
    g.gain.setValueAtTime(0.10, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.09);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + 0.1);
  }

  return {
    resume: resume, setMuted: setMuted, isMuted: isMuted, padOn: padOn,
    splash: splash, note: note, hit: hit, wrong: wrong, fail: fail,
    playScore: playScore, click: click
  };
});
