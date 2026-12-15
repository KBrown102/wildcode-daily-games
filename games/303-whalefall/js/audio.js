/* 303 鲸落 · 音频层：WebAudio 合成，零外部文件
 * - 深海低频垫音（两个失谐正弦 + 缓慢滤波扫动）
 * - 附着音：五声音阶（宫商角徵羽），越深的带越低八度；按附着顺序连成一段旋律
 * - 落底：整段旋律回放（你这一生养活的顺序，就是这段调子）
 */
(function (g) {
  'use strict';
  var PENTA = [0, 2, 4, 7, 9];          // 宫 商 角 徵 羽
  var A = { ctx: null, master: null, pad: null, muted: false, nodes: 0, seq: [] };

  function ensure() {
    if (A.ctx) return A.ctx;
    var AC = g.AudioContext || g.webkitAudioContext;
    if (!AC) return null;
    A.ctx = new AC();
    A.master = A.ctx.createGain();
    A.master.gain.value = A.muted ? 0 : 0.5;
    A.master.connect(A.ctx.destination);
    return A.ctx;
  }
  function resume() { var c = ensure(); if (c && c.state === 'suspended') c.resume(); }

  // —— 深海垫音：两个失谐低频 + 缓慢开合的低通
  function startPad() {
    var c = ensure(); if (!c || A.pad) return;
    var out = c.createGain(); out.gain.value = 0; out.connect(A.master);
    var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 340; lp.Q.value = 0.6;
    lp.connect(out);
    var o1 = c.createOscillator(); o1.type = 'sine'; o1.frequency.value = 55;
    var o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = 55.6;
    var o3 = c.createOscillator(); o3.type = 'triangle'; o3.frequency.value = 110.3;
    var g3 = c.createGain(); g3.gain.value = 0.16;
    o1.connect(lp); o2.connect(lp); o3.connect(g3); g3.connect(lp);
    // 极慢的滤波扫动 = 深海水压的呼吸
    var lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.045;
    var lg = c.createGain(); lg.gain.value = 150;
    lfo.connect(lg); lg.connect(lp.frequency);
    [o1, o2, o3, lfo].forEach(function (o) { o.start(); });
    out.gain.linearRampToValueAtTime(0.30, c.currentTime + 3.0);
    A.pad = { out: out, lp: lp };
    A.nodes += 5;
  }

  function tone(freq, dur, vol, type, delay) {
    var c = ensure(); if (!c || A.muted) return;
    var t0 = c.currentTime + (delay || 0);
    var o = c.createOscillator(); o.type = type || 'sine'; o.frequency.value = freq;
    var gn = c.createGain();
    gn.gain.setValueAtTime(0, t0);
    gn.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gn.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    o.connect(gn); gn.connect(A.master);
    o.start(t0); o.stop(t0 + dur + 0.05);
    A.nodes++;
  }

  // 附着音：band 决定八度，index 决定音级 —— 一串下来就是一段五声旋律
  function attach(band, rare, idx) {
    var oct = [0, 0, -1, -1][band] || 0;
    var n = PENTA[idx % 5] + 12 * oct + (rare ? 12 : 0);
    var f = 261.63 * Math.pow(2, n / 12);
    tone(f, rare ? 1.5 : 0.95, rare ? 0.34 : 0.24, rare ? 'triangle' : 'sine', 0);
    tone(f * 2, rare ? 0.9 : 0.5, rare ? 0.10 : 0.06, 'sine', 0.02);
    A.seq.push(n);
  }
  function tired() { tone(98, 0.55, 0.16, 'sawtooth', 0); tone(73, 0.7, 0.12, 'sine', 0.05); }
  function land() {
    tone(130.81, 2.4, 0.26, 'sine', 0);
    tone(196.00, 2.2, 0.18, 'sine', 0.08);
    tone(261.63, 2.0, 0.14, 'sine', 0.16);
  }
  // 落底后回放整段附着旋律 —— 你埋的顺序，就是冬天挖出来听到的调子（同 294 的通感彩蛋）
  function replay() {
    if (A.muted || !A.seq.length) return;
    A.seq.forEach(function (n, i) {
      tone(261.63 * Math.pow(2, n / 12), 0.62, 0.22, 'sine', 0.34 + i * 0.19);
    });
  }
  function clearSeq() { A.seq.length = 0; }
  function setMuted(m) {
    A.muted = !!m;
    if (A.master) A.master.gain.value = A.muted ? 0 : 0.5;
  }

  g.SC303A = {
    ensure: ensure, resume: resume, startPad: startPad, attach: attach, tired: tired,
    land: land, replay: replay, clearSeq: clearSeq, setMuted: setMuted, muted: function () { return A.muted; },
    nodeCount: function () { return A.nodes; }, seqLen: function () { return A.seq.length; }, PENTA: PENTA
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
