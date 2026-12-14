/* ============================================================
 * _lib/bgm.js —— 共享背景音乐引擎（经典脚本，无模块、无外部资源）
 *
 * 由来：432-clay《飞靶》里那段「9 音音级表 + 一串『音,拍』数字 + setTimeout 自调度」
 * 被证明够用、够小、够好听。这个文件把它抽成库，并补齐工程细节。
 *
 * 设计约束（和 432 一致）：
 *   · 不含任何音频文件——所有声音都是振荡器现场合成
 *   · 不依赖 Web Audio 之外的东西；没有 AudioContext 就静默降级，绝不报错
 *   · 不在用户手势之前创建 AudioContext（否则 Chrome 控制台会有 autoplay 警告）
 *
 * 用法（3 行接入）：
 *   <script src="../_lib/bgm.js"></script>
 *   <script> if (window.BGM) BGM.play('zen'); </script>
 *   ... 静音按钮里加一行： if (window.BGM) BGM.setMuted(muted);
 *
 * 可选：BGM.play('hype', {volume: 0.5});  BGM.stop();  BGM.toggle();
 * ============================================================ */
(function (global) {
  'use strict';
  if (global.BGM) return;

  /* ---------------- 音高三层：预设里只写音级序号，频率现算 ---------------- */
  function hz(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

  /* ---------------- 五套预设 ----------------
   * unit  : 一拍多少秒
   * scale : MIDI 音高表，melody 里的数字是「第几个音」，0 = 休止
   * melody: [音级, 拍数] 打平的一条序列
   * bass  : every=每几拍一次低音；prog=低音走位（音级序号，逐小节轮换）；oct=八度偏移
   * 一首曲子的长度 = melody 总拍数 × unit，下面五套都在 12~22 秒，适合循环。
   */
  var MOODS = {
    /* 禅意：极慢、极疏、五声音阶，只留一个低音垫底 */
    zen: {
      label: '禅意', unit: 0.58,
      scale: [57, 60, 62, 64, 67, 69, 72, 74, 76],
      lead: { type: 'triangle', gain: 0.042 },
      bass: { every: 8, prog: [1, 1, 4, 1], oct: -12, type: 'sine', gain: 0.052 },
      melody: [
        [5, 2], [4, 2], [3, 4], [5, 2], [7, 2], [5, 4],
        [4, 2], [2, 2], [3, 4], [5, 2], [6, 2], [5, 4],
        [3, 4], [0, 4]
      ]
    },

    /* 治愈：中慢、连成句子的大调五声，低音两小节换一次根音 */
    heal: {
      label: '治愈', unit: 0.40,
      scale: [60, 62, 64, 67, 69, 72, 74, 76, 79],
      lead: { type: 'triangle', gain: 0.048 },
      bass: { every: 8, prog: [1, 1, 5, 4], oct: -12, type: 'sine', gain: 0.055, harm: true },
      melody: [
        [5, 1], [6, 1], [8, 2], [6, 1], [5, 1], [3, 2],
        [4, 1], [5, 1], [6, 2], [5, 4],
        [8, 1], [7, 1], [6, 2], [5, 1], [4, 1], [2, 2],
        [3, 1], [4, 1], [5, 2], [4, 4],
        [6, 1], [8, 1], [9, 2], [8, 1], [6, 1], [5, 2],
        [4, 2], [5, 2], [6, 4]
      ]
    },

    /* 热血：快、密、方波，低音每四拍一记心跳 */
    hype: {
      label: '热血', unit: 0.19,
      scale: [50, 53, 55, 57, 60, 62, 65, 67, 69],
      lead: { type: 'square', gain: 0.036 },
      bass: { every: 4, prog: [1, 1, 6, 5], oct: -12, type: 'square', gain: 0.062 },
      melody: [
        [5, 1], [5, 1], [8, 1], [7, 1], [5, 1], [5, 1], [8, 2],
        [6, 1], [5, 1], [3, 1], [5, 1], [6, 2], [5, 2],
        [7, 1], [7, 1], [8, 1], [9, 1], [7, 1], [5, 1], [3, 2],
        [5, 1], [6, 1], [7, 1], [8, 1], [5, 4],
        [5, 1], [5, 1], [8, 1], [9, 1], [8, 1], [7, 1], [6, 2],
        [5, 1], [3, 1], [5, 1], [6, 1], [3, 2], [1, 2]
      ]
    },

    /* 紧张：小调顽固音型，低音半音游走，不给解决 */
    tense: {
      label: '紧张', unit: 0.24,
      scale: [52, 53, 55, 56, 59, 62, 64, 67, 68],
      lead: { type: 'triangle', gain: 0.040 },
      bass: { every: 4, prog: [1, 1, 3, 2], oct: -12, type: 'square', gain: 0.058 },
      melody: [
        [1, 1], [1, 1], [3, 1], [1, 1], [2, 1], [1, 1], [3, 1], [4, 1],
        [1, 1], [1, 1], [3, 1], [1, 1], [5, 1], [4, 1], [3, 1], [2, 1],
        [3, 1], [3, 1], [5, 1], [3, 1], [4, 1], [3, 1], [5, 1], [6, 1],
        [4, 2], [3, 2], [2, 2], [1, 2],
        [6, 1], [5, 1], [4, 1], [3, 1], [2, 1], [1, 1], [2, 1], [3, 1],
        [1, 4], [0, 4]
      ]
    },

    /* 欢快：大调跳进、短句重复，像小铺子的门铃 */
    bright: {
      label: '欢快', unit: 0.26,
      scale: [60, 62, 64, 67, 69, 72, 76, 79, 81],
      lead: { type: 'triangle', gain: 0.044 },
      bass: { every: 8, prog: [1, 5, 1, 4], oct: -12, type: 'triangle', gain: 0.058, harm: true },
      melody: [
        [5, 1], [3, 1], [5, 1], [8, 1], [7, 1], [5, 1], [3, 2],
        [4, 1], [5, 1], [6, 1], [8, 1], [5, 2], [0, 2],
        [6, 1], [8, 1], [9, 2], [7, 1], [5, 1], [4, 2],
        [3, 1], [4, 1], [5, 2], [5, 4],
        [8, 1], [7, 1], [6, 1], [5, 1], [6, 2], [8, 2],
        [9, 1], [8, 1], [7, 2], [5, 4]
      ]
    }
  };

  /* ---------------- 状态 ---------------- */
  var AC = null, MASTER = null, timer = null;
  var playing = false, moodName = 'heal', muted = false, vol = 0.55;
  var nextTime = 0, stepIdx = 0, unitPos = 0, bar = 0, notes = 0, steps = 0;
  var gestured = false;

  function beatsOf(m) {
    var t = 0;
    for (var i = 0; i < m.melody.length; i++) t += m.melody[i][1];
    return t;
  }

  /* ---------------- 单独一个音 ---------------- */
  function note(freq, t, dur, type, gain) {
    if (!AC || !MASTER || !(freq > 20)) return;
    try {
      var o = AC.createOscillator(), g = AC.createGain();
      o.type = type || 'triangle';
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + Math.min(0.09, dur * 0.35));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(MASTER);
      o.start(t); o.stop(t + dur + 0.03);
    } catch (e) { /* 单个音失败不该拖垮整首曲子 */ }
  }

  /* ---------------- 调度器：一次只排一个音，靠 AC 时钟对齐 ---------------- */
  function tick() {
    timer = null;
    if (!playing || !AC) return;
    if (document.hidden) { timer = setTimeout(tick, 500); return; }

    var m = MOODS[moodName];
    var now = AC.currentTime;
    // 从后台切回来时，别把欠下的所有拍子一口气倒出来
    if (nextTime < now) nextTime = now + 0.05;

    var p = m.melody[stepIdx % m.melody.length];
    var units = p[1] || 1;
    var dur = m.unit * units;

    if (p[0] > 0) {
      note(hz(m.scale[p[0] - 1]), nextTime, Math.max(0.1, dur * 0.9),
        m.lead.type, m.lead.gain * (0.85 + Math.random() * 0.3));
    }

    if (m.bass && unitPos % m.bass.every === 0) {
      var root = m.bass.prog ? m.bass.prog[bar % m.bass.prog.length] : m.bass.idx;
      var bf = hz(m.scale[root - 1] + m.bass.oct);
      var bdur = m.unit * m.bass.every * 0.85;
      note(bf, nextTime, bdur, m.bass.type, m.bass.gain);
      if (m.bass.harm && bar % 2 === 1) {
        note(hz(m.scale[root - 1] + m.bass.oct + 7), nextTime, bdur * 0.78, m.bass.type, m.bass.gain * 0.5);
      }
      bar++;
    }

    notes++;
    steps++;
    unitPos += units;
    stepIdx++;
    nextTime += dur;

    var wait = (nextTime - AC.currentTime - 0.12) * 1000;
    timer = setTimeout(tick, Math.max(30, wait));
  }

  function stopTimer() { if (timer) { clearTimeout(timer); timer = null; } }

  function restart() {
    stopTimer();
    stepIdx = 0; unitPos = 0; bar = 0;
    nextTime = AC.currentTime + 0.08;
    tick();
  }

  /* ---------------- 第一次真实手势才建上下文 ---------------- */
  function onGesture() {
    if (gestured && AC) {
      if (AC.state === 'suspended') { try { AC.resume(); } catch (e) {} }
      return;
    }
    gestured = true;
    var C = global.AudioContext || global.webkitAudioContext;
    if (!C) return;
    try {
      AC = new C();
      MASTER = AC.createGain();
      MASTER.gain.value = muted ? 0 : vol;
      MASTER.connect(AC.destination);
    } catch (e) { AC = null; MASTER = null; return; }
    if (playing) restart();
  }

  function listen() {
    var evts = ['pointerdown', 'mousedown', 'touchstart', 'keydown'];
    for (var i = 0; i < evts.length; i++) {
      document.addEventListener(evts[i], onGesture, true);
    }
  }

  /* ---------------- 对外接口 ---------------- */
  var BGM = {
    moods: function () {
      var out = [];
      for (var k in MOODS) {
        if (!MOODS.hasOwnProperty(k)) continue;
        out.push({ key: k, label: MOODS[k].label, loop: +(beatsOf(MOODS[k]) * MOODS[k].unit).toFixed(1) });
      }
      return out;
    },

    play: function (name, opts) {
      if (opts && typeof opts.volume === 'number') BGM.setVolume(opts.volume);
      if (!MOODS[name]) name = 'heal';
      if (playing && moodName === name) return BGM;
      moodName = name;
      playing = true;
      stopTimer();
      if (!AC) { listen(); return BGM; }         // 等第一次点击
      if (AC.state === 'suspended') { try { AC.resume(); } catch (e) {} }
      restart();
      return BGM;
    },

    stop: function () { playing = false; stopTimer(); return BGM; },

    setMuted: function (b) {
      muted = !!b;
      if (AC && MASTER) {
        try { MASTER.gain.setTargetAtTime(muted ? 0 : vol, AC.currentTime, 0.04); } catch (e) { MASTER.gain.value = muted ? 0 : vol; }
      }
      return BGM;
    },

    toggle: function () { return BGM.setMuted(!muted); },
    isMuted: function () { return muted; },

    setVolume: function (v) {
      vol = Math.max(0, Math.min(1, +v || 0));
      if (AC && MASTER && !muted) {
        try { MASTER.gain.setTargetAtTime(vol, AC.currentTime, 0.04); } catch (e) { MASTER.gain.value = vol; }
      }
      return BGM;
    },

    /* 测试与排障用；游戏代码不需要碰 */
    state: function () {
      var m = MOODS[moodName];
      return {
        supported: !!(global.AudioContext || global.webkitAudioContext),
        mood: moodName, label: m.label, playing: playing, muted: muted,
        volume: vol, notes: notes, steps: steps, bar: bar,
        ctx: AC ? AC.state : 'none',
        gain: MASTER ? +MASTER.gain.value.toFixed(3) : null,
        loop: +(beatsOf(m) * m.unit).toFixed(1),
        melodyLen: m.melody.length,
        scaleLen: m.scale.length
      };
    }
  };

  global.BGM = BGM;
})(window);
