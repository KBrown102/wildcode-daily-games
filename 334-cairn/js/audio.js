/*
 * 334-cairn · audio.js
 * WebAudio 五声音阶合成：落石/完美/落空/撤销。首个用户手势后惰性初始化（规避自动播放策略）。
 * 静音状态持久化到 localStorage（可见态 + 语义态同步，避免刷新断言失败）。
 */
(function (root) {
  'use strict';
  let actx = null, master = null, muted = false;
  const SCALE = [0, 2, 4, 7, 9]; // 五声音阶半音偏移

  function isMuted() {
    try { return root.localStorage && root.localStorage.getItem('cairn_mute') === '1'; } catch (e) { return false; }
  }
  muted = isMuted();

  function ensure() {
    if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
    try {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return;
      actx = new AC();
      master = actx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(actx.destination);
    } catch (e) { actx = null; }
  }

  function blip(freq, dur, type, gain) {
    if (!actx || muted) return;
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    o.connect(g); g.connect(master);
    const t = actx.currentTime;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain || 0.2, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.start(t); o.stop(t + dur + 0.03);
  }

  function note(shift) {
    const base = 261.63;
    const i = ((shift % 5) + 5) % 5;
    const oct = Math.floor(shift / 5);
    const f = base * Math.pow(2, (SCALE[i] + 12 * oct) / 12);
    blip(f, 0.5, 'sine', 0.18);
  }

  const api = {
    ensure: ensure,
    note: note,
    perfect: function (combo) { note(Math.min(20, combo)); },
    land: function () { blip(196, 0.22, 'triangle', 0.12); },
    miss: function () { blip(110, 0.5, 'sine', 0.16); },
    undo: function () { blip(330, 0.18, 'sine', 0.09); },
    setMuted: function (m) {
      muted = m;
      if (master) master.gain.value = m ? 0 : 0.5;
      try { if (root.localStorage) root.localStorage.setItem('cairn_mute', m ? '1' : '0'); } catch (e) {}
    },
    isMuted: function () { return muted; },
  };
  root.CairnAudio = api;
})(typeof self !== 'undefined' ? self : this);
