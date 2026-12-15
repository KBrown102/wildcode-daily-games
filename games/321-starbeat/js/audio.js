/*
 * 321-starbeat 音频层（WebAudio 合成，零外部资源）。
 * 静音状态持久化到 localStorage。浏览器自动播放策略：首次用户手势后解锁。
 */
(function (global) {
  "use strict";
  let actx = null, master = null;
  let muted = false;
  const KEY = "starbeat_mute_v1";

  function loadMute() {
    try { muted = localStorage.getItem(KEY) === "1"; } catch (e) { muted = false; }
    return muted;
  }
  function setMute(m) {
    muted = !!m;
    try { localStorage.setItem(KEY, muted ? "1" : "0"); } catch (e) {}
    if (master) master.gain.value = muted ? 0 : 0.6;
  }
  function toggleMute() { setMute(!muted); return muted; }
  function isMuted() { return muted; }

  function ensure() {
    if (actx) return;
    try {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return;
      actx = new AC();
      master = actx.createGain();
      master.gain.value = muted ? 0 : 0.6;
      master.connect(actx.destination);
    } catch (e) { actx = null; }
  }
  function resume() { ensure(); if (actx && actx.state === "suspended") actx.resume(); }

  // 五声音阶（宫商角徵羽）用于击砖音高
  const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0];
  function tone(freq, dur, type, vol, when) {
    if (!actx || muted) return;
    const t = (when || actx.currentTime);
    const o = actx.createOscillator();
    const g = actx.createGain();
    o.type = type || "triangle";
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.3, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function playBreak(combo) {
    ensure(); if (!actx) return;
    const i = Math.min(PENTA.length - 1, Math.floor((combo || 0) / 4));
    tone(PENTA[i], 0.12, "triangle", 0.25);
  }
  function playStar() { ensure(); if (!actx) return; tone(1175, 0.18, "sine", 0.22); tone(1568, 0.18, "sine", 0.14, (actx ? actx.currentTime + 0.04 : 0)); }
  function playLaunch() { ensure(); if (!actx) return; tone(330, 0.12, "sawtooth", 0.18); }
  function playPulse() { ensure(); if (!actx) return; tone(120, 0.3, "square", 0.25); tone(240, 0.3, "square", 0.15); }
  function playClear() {
    ensure(); if (!actx) return;
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, "triangle", 0.25, (actx ? actx.currentTime + i * 0.08 : 0)));
  }
  function playWin() {
    ensure(); if (!actx) return;
    [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.35, "triangle", 0.28, (actx ? actx.currentTime + i * 0.1 : 0)));
  }
  function playBeat() { ensure(); if (!actx) return; tone(880, 0.05, "sine", 0.06); }

  global.Game321Audio = {
    loadMute, setMute, toggleMute, isMuted, resume,
    playBreak, playStar, playLaunch, playPulse, playClear, playWin, playBeat,
  };
})(typeof window !== "undefined" ? window : globalThis);
