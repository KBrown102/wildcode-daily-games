// 星河·一灯引 —— 音频层（五声音阶；点亮星屑即奏一音，连成你打出的河曲）
(function () {
  'use strict';
  const SC = window.SC314;
  const A = {};
  let actx = null, master = null, muted = false;
  const RATIOS = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3]; // 宫商角徵羽
  const BASE = 261.63;

  A.init = function () {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      actx = new AC();
      master = actx.createGain();
      master.gain.value = muted ? 0 : 0.85;
      master.connect(actx.destination);
    } catch (e) { actx = null; }
  };
  function tone(freq, dur, type, gain, when) {
    if (!actx) return;
    const t0 = when || actx.currentTime;
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain || 0.2, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.03);
  }
  A.resume = function () { if (actx && actx.state === 'suspended') actx.resume(); };
  A.lit = function (idx) {
    const f = BASE * RATIOS[((idx % 5) + 5) % 5];
    tone(f, 0.5, 'sine', 0.22); tone(f * 2, 0.32, 'triangle', 0.05);
  };
  A.release = function () { tone(185, 0.22, 'sine', 0.09); };
  A.miss = function () { tone(110, 0.12, 'sine', 0.05); };
  A.win = function () {
    if (!actx) return; const t = actx.currentTime;
    [0, 1, 2, 3, 4].forEach(function (i, k) { tone(BASE * RATIOS[i], 0.6, 'sine', 0.18, t + k * 0.12); });
  };
  A.setMute = function (m) { muted = m; if (master) master.gain.value = m ? 0 : 0.85; };
  A.toggleMute = function () { muted = !muted; A.setMute(muted); return muted; };
  A.isMuted = function () { return muted; };
  window.SC314.audio = A;
})();
