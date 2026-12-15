/* 滚墨 · 五声音阶 WebAudio（宫 商 角 徵 羽），零依赖 */
(function (g) {
  'use strict';

  var AC = g.AudioContext || g.webkitAudioContext;
  var ac = null, master = null, noiseBuf = null, muted = false;
  var BASE = [261.63, 293.66, 329.63, 392.00, 440.00];   // 宫 商 角 徵 羽
  var ORDER = { jiao: 0, nong: 1, zhong: 2, dan: 3, qing: 4 };

  function ensure() {
    if (!AC) return false;
    if (!ac) {
      try { ac = new AC(); } catch (e) { return false; }
      master = ac.createGain();
      master.gain.value = 0.5;
      master.connect(ac.destination);
      var len = Math.floor(ac.sampleRate * 1.2);
      noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') ac.resume();
    return true;
  }

  function tone(freq, dur, type, gain, glideTo) {
    if (muted || !ensure()) return;
    var t0 = ac.currentTime;
    var o = ac.createOscillator();
    var gn = ac.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, glideTo), t0 + dur);
    gn.gain.setValueAtTime(0.0001, t0);
    gn.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(gn); gn.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  function noise(dur, f0, f1, gain, q) {
    if (muted || !ensure()) return;
    var t0 = ac.currentTime;
    var s = ac.createBufferSource();
    s.buffer = noiseBuf;
    var lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = q || 0.8;
    lp.frequency.setValueAtTime(f0, t0);
    lp.frequency.exponentialRampToValueAtTime(Math.max(60, f1), t0 + dur);
    var gn = ac.createGain();
    gn.gain.setValueAtTime(gain, t0);
    gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(lp); lp.connect(gn); gn.connect(master);
    s.start(t0); s.stop(t0 + dur + 0.05);
  }

  g.InkAudio = {
    unlock: function () { ensure(); },
    isMuted: function () { return muted; },
    toggleMute: function () { muted = !muted; return muted; },

    /** 接墨：按串长沿五声阶上行，越接越高 */
    catchNote: function (chain, colorId) {
      var deg = (ORDER[colorId] == null) ? (chain - 1) % 5 : ORDER[colorId];
      var idx = Math.max(0, chain - 1);
      var oct = Math.min(2, Math.floor(idx / 5));
      var f = BASE[deg % 5] * Math.pow(2, oct);
      tone(f, 0.42, 'triangle', 0.11);
      tone(f * 2, 0.20, 'sine', 0.035);
    },

    /** 洗笔：一汪水下去，音往下沉 */
    wash: function () {
      tone(180, 0.36, 'sine', 0.10, 92);
      noise(0.30, 700, 160, 0.07, 1.1);
    },

    /** 落笔：泼墨 */
    splat: function (chain) {
      noise(0.48, 1500, 240, 0.13, 0.9);
      var f = 130 + Math.min(chain, 10) * 6;
      tone(f, 0.34, 'sine', 0.09);
      tone(f * 1.5, 0.22, 'triangle', 0.04);
    },

    miss: function () { noise(0.06, 900, 400, 0.035, 1.0); },
    empty: function () { tone(150, 0.10, 'sine', 0.05); },

    end: function () {
      [0, 2, 4].forEach(function (i, n) {
        setTimeout(function () { tone(BASE[i], 0.9, 'sine', 0.075); }, n * 190);
      });
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
