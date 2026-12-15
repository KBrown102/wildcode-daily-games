// audio.js — 322-dustweave 音频（WebAudio 合成，零外部资源）
// 五声音阶收集音（通感彩蛋：收集顺序连成旋律）、命中闷响、擦弹轻 tick、脉冲扫频、柔垫底噪。
// 静音状态持久化到 localStorage，初始化时可见态(图标)+语义态(aria-pressed)同步恢复。
(function (global) {
  'use strict';
  const KEY = 'dust322_mute';
  let ctx = null, master = null, padGain = null, muted = false;
  let ready = false;

  function loadMute() {
    try { muted = localStorage.getItem(KEY) === '1'; } catch (e) { muted = false; }
  }
  function saveMute() { try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) { } }

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
    // 柔垫底噪：两枚微失谐低频振荡 + 低通，长音铺底
    padGain = ctx.createGain();
    padGain.gain.value = 0.05;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 420;
    padGain.connect(lp); lp.connect(master);
    [55, 82.4].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = 'sine'; o.frequency.value = f * (1 + (i ? 0.004 : -0.004));
      o.connect(padGain); o.start();
    });
    ready = true;
  }

  // 五声音阶（C5 D5 E5 G5 A5）
  const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0];
  function blip(freq, dur, type, gain, slideTo) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || 'triangle';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain || 0.25, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function noiseBurst(dur, freq, gain) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const n = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = freq || 600;
    const g = ctx.createGain(); g.gain.value = gain || 0.3;
    src.connect(lp); lp.connect(g); g.connect(master);
    src.start(t);
  }

  function onCollect(tone) { ensure(); blip(PENTA[((tone | 0) % 5 + 5) % 5], 0.18, 'triangle', 0.22); }
  function onGraze() { ensure(); blip(1320, 0.06, 'sine', 0.08); }
  function onHit() { ensure(); noiseBurst(0.22, 500, 0.35); blip(120, 0.18, 'sine', 0.3, 70); }
  function onBurst() { ensure(); blip(220, 0.5, 'sawtooth', 0.18, 880); noiseBurst(0.4, 1800, 0.18); }

  // 消费 logic 层产出的事件
  function consume(events) {
    if (!events || !events.length) return;
    for (const e of events) {
      if (e.type === 'collect') onCollect(e.tone);
      else if (e.type === 'graze') onGraze();
      else if (e.type === 'hit') onHit();
      else if (e.type === 'burst') onBurst();
    }
  }

  function setMute(m) {
    muted = m; saveMute();
    if (master) master.gain.value = muted ? 0 : 0.9;
  }
  function toggle() { ensure(); setMute(!muted); return muted; }
  function isMuted() { return muted; }

  const Audio322 = {
    ensure: ensure, consume: consume, setMute: setMute, toggle: toggle, isMuted: isMuted,
    loadMute: loadMute, onCollect: onCollect, onHit: onHit, onBurst: onBurst, onGraze: onGraze,
  };
  if (typeof window !== 'undefined') window.Audio322 = Audio322;
  if (typeof module !== 'undefined' && module.exports) module.exports = Audio322;
  if (typeof global !== 'undefined') global.Audio322 = Audio322;
})(typeof window !== 'undefined' ? window : globalThis);
