/**
 * achievements.js — 成就判定（局外永久解锁，存档键 tidalleap_v1_ach）
 * ------------------------------------------------------------------
 * 纯函数式：输入 run 快照 + 当前 ach，返回新解锁列表。不制造焦虑，只记录走过的路。
 * @module game/achievements
 */
(function (root) {
  'use strict';
  var NS = root.TidalLeap || (root.TidalLeap = {});

  var RULES = [
    { id: 'first', test: function (s) { return s.maxGen >= 1; } },
    { id: 'combo10', test: function (s) { return s.maxCombo >= 10; } },
    { id: 'combo25', test: function (s) { return s.maxCombo >= 25; } },
    { id: 'perfect10', test: function (s) { return s.totalPerfect >= 10; }, cumulative: true },
    { id: 'dex6', test: function (s) { return s.dexTotal >= 6; } },
    { id: 'step50', test: function (s) { return s.maxGen >= 50; } }
  ];

  /** 结算时评估，返回本次新解锁的 id 数组（同时原地更新 ach） */
  function evaluate(ach, snapshot) {
    var unlocked = [];
    RULES.forEach(function (r) {
      if (!ach[r.id] && r.test(snapshot)) {
        ach[r.id] = true;
        unlocked.push(r.id);
      }
    });
    return unlocked;
  }

  NS.Achievements = { RULES: RULES, evaluate: evaluate };
})(typeof window !== 'undefined' ? window : globalThis);
