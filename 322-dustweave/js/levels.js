// levels.js — 关卡配置（322-dustweave）
// 8 关递进：光尘目标、弹幕密度/速度、图案复杂度逐步上升。
// starH2 / starH3 为「受击数」上限，标定自强 AI 实测（见 _smoke322.cjs）。
(function (global) {
  'use strict';

  // 关卡生成：i = 0..7
  function makeLevel(i) {
    return {
      mot: 14 + i * 4,                       // 目标光尘 14..42
      bulletRate: 1.8 + i * 0.45,            // 弹幕发射速率（发/秒）
      bulletSpeed: 150 + i * 16,             // 弹幕速度 px/s 150..266
      pattern: i < 2 ? 1 : (i < 5 ? 2 : 3),  // 1 瞄准流 / 2 + 环 / 3 + 螺旋
      parT: 30 + i * 3,                      // 速通时间奖励基准（秒）
      dur: 45 + i * 6,                       // 关卡时间上限（秒），到点结算
      // 三星受击上限（数据驱动：强 AI 各关中位数受击 [0,0,1.5,2.5,2.5,1.5,1.5,2.0] 上浮构造，人类友好且单调可达）
      starH3: [2, 2, 4, 6, 6, 4, 4, 5][i],
      starH2: [5, 5, 8, 11, 11, 8, 8, 9][i],
    };
  }

  const LEVELS = [];
  for (let i = 0; i < 8; i++) LEVELS.push(makeLevel(i));

  const out = { LEVELS: LEVELS, COUNT: LEVELS.length };
  if (typeof module !== 'undefined' && module.exports) module.exports = out;
  if (typeof window !== 'undefined') window.LEVELS = LEVELS;
  if (typeof global !== 'undefined') global.LEVELS = LEVELS;
})(typeof window !== 'undefined' ? window : globalThis);
