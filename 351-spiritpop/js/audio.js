/* 351-spiritpop · 音频层（WebAudio 五声音阶，零依赖）
 * 首次用户手势后初始化；静音状态持久化。
 */
(function (root) {
  "use strict";
  const KEY = "sp351_muted";
  const Audio = {
    ctx: null,
    muted: false,
    master: null,
    ready: false,
  };

  Audio.init = function () {
    if (Audio.ready) return;
    try {
      const AC = root.AudioContext || root.webkitAudioContext;
      Audio.ctx = new AC();
      Audio.master = Audio.ctx.createGain();
      Audio.master.gain.value = 0.5;
      Audio.master.connect(Audio.ctx.destination);
      Audio.ready = true;
    } catch (e) { Audio.ready = false; }
    Audio.muted = (localStorage.getItem(KEY) === "1");
    if (Audio.muted && Audio.master) Audio.master.gain.value = 0;
  };

  Audio.resume = function () {
    if (Audio.ctx && Audio.ctx.state === "suspended") Audio.ctx.resume();
  };

  Audio.setMuted = function (m) {
    Audio.muted = !!m;
    localStorage.setItem(KEY, Audio.muted ? "1" : "0");
    if (Audio.master) Audio.master.gain.value = Audio.muted ? 0 : 0.5;
  };
  Audio.toggle = function () { Audio.setMuted(!Audio.muted); return Audio.muted; };

  // 五声音阶（宫商角徵羽）频率，按 combo 升八度
  const PENTA = [261.63, 293.66, 329.63, 392.00, 440.00];
  function freq(combo) {
    const deg = PENTA[((combo - 1) % 5 + 5) % 5];
    const oct = Math.min(3, Math.floor((combo - 1) / 5));
    return deg * Math.pow(2, oct);
  }

  function tone(f, dur, type, vol, when) {
    if (!Audio.ready || Audio.muted) return;
    const t0 = (when || Audio.ctx.currentTime);
    const o = Audio.ctx.createOscillator();
    const g = Audio.ctx.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(f, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.3, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(Audio.master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  Audio.launch = function () { tone(150, 0.12, "triangle", 0.18); };
  Audio.hit = function (combo) {
    const f = freq(Math.max(1, combo));
    tone(f, 0.22, "sine", 0.32);
    tone(f * 2, 0.12, "sine", 0.10);
  };
  Audio.miss = function () { tone(110, 0.16, "sine", 0.14); };
  Audio.unlock = function () {
    tone(523.25, 0.18, "sine", 0.28);
    setTimeout(() => tone(783.99, 0.26, "sine", 0.24), 90);
  };
  Audio.wave = function () { tone(392, 0.3, "sine", 0.22); };
  Audio.over = function () {
    [261.63, 329.63, 392, 523.25].forEach((f, i) =>
      setTimeout(() => tone(f, 0.4, "sine", 0.26), i * 110));
  };

  root.GameAudio = Audio;
})(typeof self !== "undefined" ? self : this);
