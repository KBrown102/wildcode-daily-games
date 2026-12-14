// 灯影 · 一台戏 —— 五声音阶 WebAudio（无外部资源）
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SC309 = Object.assign(root.SC309 || {}, { A: factory() });
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  let ac = null, master = null, muted = false, padTimer = null;
  // 宫商角徵羽
  const PENTA = [261.63, 293.66, 329.63, 392.00, 440.00];

  function ensure() {
    if (ac) return ac;
    const AC = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return null;
    ac = new AC();
    master = ac.createGain();
    master.gain.value = 0.24;
    master.connect(ac.destination);
    return ac;
  }
  function resume() { const c = ensure(); if (c && c.state === 'suspended') c.resume(); }
  function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.24; }
  function isMuted() { return muted; }

  function tone(freq, dur, type, vol, delay) {
    const c = ensure(); if (!c || muted) return;
    const t0 = c.currentTime + (delay || 0);
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.22, t0 + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  // 点亮：按点亮顺序走五声音阶（音律彩蛋）
  function lit(k) { tone(PENTA[k % 5] * (k >= 5 ? 2 : 1), 0.62, 'sine', 0.24); tone(PENTA[k % 5] * 2, 0.30, 'triangle', 0.06); }
  function move() { tone(180, 0.06, 'sine', 0.035); }        // 挪灯的沙沙
  function blocked() { tone(120, 0.14, 'sawtooth', 0.05); }
  function win(order) {
    resume();
    const seq = (order && order.length) ? order : [0, 1, 2, 3, 4];
    seq.forEach(function (_, i) { tone(PENTA[i % 5] * (i >= 5 ? 2 : 1), 0.85, 'sine', 0.22, i * 0.17); });
    tone(PENTA[0] / 2, 1.6, 'sine', 0.10, seq.length * 0.17 + 0.1);
  }
  function fail() { tone(196, 0.5, 'sine', 0.14); tone(146.83, 0.7, 'sine', 0.10, 0.12); }
  function click() { tone(523.25, 0.07, 'triangle', 0.10); }

  // 低音垫（后台环境）
  function padOn() {
    const c = ensure(); if (!c || muted || padTimer) return;
    padTimer = setInterval(function () {
      tone(PENTA[0] / 4, 3.4, 'sine', 0.045);
      tone(PENTA[3] / 4, 3.4, 'sine', 0.028, 0.4);
    }, 3200);
  }
  function padOff() { if (padTimer) { clearInterval(padTimer); padTimer = null; } }

  return {
    ensure: ensure, resume: resume, setMuted: setMuted, isMuted: isMuted,
    lit: lit, move: move, blocked: blocked, win: win, fail: fail, click: click,
    padOn: padOn, padOff: padOff, PENTA: PENTA
  };
});
