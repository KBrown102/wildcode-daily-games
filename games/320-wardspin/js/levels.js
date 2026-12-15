// 320-wardspin · 关卡生成（确定性，浏览器与 Node 共用）
// 用固定种子生成 8 关，保证同一关布局完全一致（错题本/公平重试）。
(function (global) {
  'use strict';
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function genLevel(i) {
    var rng = mulberry32(20260923 + i * 977);
    var integrity = [5, 5, 6, 6, 7, 8, 9, 10][i];
    var shieldW = [78, 72, 68, 62, 58, 54, 50, 46][i];      // 度
    var baseSpeed = [92, 104, 116, 128, 140, 152, 164, 176][i];
    var count = [8, 11, 14, 17, 20, 23, 26, 29][i];
    var interval = [1.5, 1.3, 1.15, 1.0, 0.9, 0.8, 0.72, 0.66][i];
    var burst = [0, 0, 0.10, 0.14, 0.18, 0.22, 0.26, 0.30][i];
    var events = [];
    var t = 1.3;
    for (var k = 0; k < count; k++) {
      var ang = rng() * Math.PI * 2;
      var speed = baseSpeed * (0.9 + rng() * 0.35);
      events.push({ t: t, ang: ang, speed: speed });
      if (rng() < burst) {
        // 错开 ~0.25s 的连发对：夹角小，盾可先弹一个再甩到另一个
        var ang2 = ang + (rng() < 0.5 ? -1 : 1) * (0.18 + rng() * 0.22);
        events.push({ t: t + 0.22 + rng() * 0.18, ang: ang2, speed: baseSpeed * (0.9 + rng() * 0.35) });
      }
      t += interval * (0.7 + rng() * 0.6);
    }
    return {
      name: '第 ' + (i + 1) + ' 关',
      integrity: integrity,
      shieldW: shieldW,
      speed: baseSpeed,
      count: count,
      events: events,
      duration: t + 1.6
    };
  }

  var LEVELS = [];
  for (var i = 0; i < 8; i++) LEVELS.push(genLevel(i));

  if (typeof window !== 'undefined') window.LEVELS = LEVELS;
  if (typeof module !== 'undefined' && module.exports) module.exports = LEVELS;
  global.LEVELS = LEVELS;
})(typeof window !== 'undefined' ? window : globalThis);
