/* audio.js — 皮影·一窗戏 音频（WebAudio 合成，零外部资源） */
(function (root) {
  "use strict";
  let ctx = null, master = null, ambGain = null, started = false, muted = false;
  const PENT = [261.63, 294.00, 329.63, 392.00, 440.00]; // C D E G A

  try { muted = localStorage.getItem("sp310_mute") === "1"; } catch (e) {}

  function ensure() {
    if (ctx) return;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9; master.connect(ctx.destination);
    } catch (e) { ctx = null; }
  }

  function startAmbient() {
    if (!ctx || started) return; started = true;
    ambGain = ctx.createGain(); ambGain.gain.value = 0.06; ambGain.connect(master);
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 520; lp.connect(ambGain);
    [110, 110 * 1.5, 165].forEach((f, i) => {
      const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = f * (1 + (i - 1) * 0.002);
      const g = ctx.createGain(); g.gain.value = i === 2 ? 0.4 : 0.7; o.connect(g); g.connect(lp); o.start();
    });
    // 缓慢呼吸的 LFO
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lg = ctx.createGain(); lg.gain.value = 0.03; lfo.connect(lg); lg.connect(ambGain.gain); lfo.start();
  }

  function tone(freq, dur, type, peak, delay) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator(); o.type = type || "triangle"; o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
  }

  const A = {
    init() { ensure(); if (ctx && ctx.state === "suspended") ctx.resume(); startAmbient(); },
    snap(note) { ensure(); if (!ctx) return; const f = PENT[((note % 5) + 5) % 5] * (note >= 5 ? 2 : 1); tone(f, 0.5, "triangle", 0.22); },
    clear() { ensure(); [0, 2, 4].forEach((n, i) => tone(PENT[n] * 1.0, 1.1, "sine", 0.18, i * 0.06)); tone(PENT[2] * 2, 1.2, "sine", 0.10, 0.18); },
    rotate() { ensure(); tone(330, 0.08, "square", 0.05); },
    isMuted() { return muted; },
    setMute(m) { muted = m; if (master) master.gain.value = muted ? 0 : 0.9; try { localStorage.setItem("sp310_mute", muted ? "1" : "0"); } catch (e) {} },
    toggleMute() { this.setMute(!muted); return muted; }
  };

  if (typeof window !== "undefined") window.A = A;
  if (typeof module !== "undefined" && module.exports) module.exports = A;
})(typeof globalThis !== "undefined" ? globalThis : this);
