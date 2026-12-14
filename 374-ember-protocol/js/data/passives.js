/**
 * data/passives.js —— 8 种被动（可叠级，有上限；到顶后不再进池）
 * apply(S) 会直接改 S.player / S.mul 等；数值全部加/乘算，不产生随机。
 */
(function (g) {
  'use strict';
  var EK = g.EK = g.EK || {};

  EK.data = EK.data || {};
  EK.data.passives = [
    {
      id: 'dmg', name: '火花强化', glyph: '🔥', max: 8,
      desc: '所有伤害 +18%',
      apply: function (S) { S.dmgMul *= 1.18; }
    },
    {
      id: 'rate', name: '疾射', glyph: '⚡', max: 8,
      desc: '攻击间隔 −8%',
      apply: function (S) { S.rateMul *= 0.92; }
    },
    {
      id: 'speed', name: '疾行', glyph: '🜂', max: 6,
      desc: '移动速度 +8%',
      apply: function (S) { S.player.speed *= 1.08; }
    },
    {
      id: 'hp', name: '余烬之躯', glyph: '❤', max: 8,
      desc: '最大生命 +18，并立即回复 18',
      apply: function (S) { S.player.maxHP += 18; S.player.hp = Math.min(S.player.maxHP, S.player.hp + 18); }
    },
    {
      id: 'pick', name: '聚光', glyph: '◎', max: 4,
      desc: '拾取半径 +25%',
      apply: function (S) { S.player.pickup *= 1.25; }
    },
    {
      id: 'crit', name: '暴烈', glyph: '✸', max: 6,
      desc: '暴击率 +8%（暴击 2 倍）',
      apply: function (S) { S.crit = Math.min(0.48, S.crit + 0.08); }
    },
    {
      id: 'regen', name: '回春', glyph: '🌿', max: 5,
      desc: '每秒回复 +0.8 生命',
      apply: function (S) { S.player.regen += 0.8; }
    },
    {
      id: 'armor', name: '护甲', glyph: '🛡', max: 6,
      desc: '护甲 +3（减伤）',
      apply: function (S) { S.player.armor += 3; }
    },
    {
      id: 'leech', name: '噬烬', glyph: '🩸', max: 5,
      desc: '造成伤害时回复该伤害的 7%（吸血，上限 35%）',
      apply: function (S) { S.leech = Math.min(0.35, (S.leech || 0) + 0.07); }
    },
    {
      id: 'echo', name: '余烬共鸣', glyph: '✺', max: 5,
      desc: '击杀时向邻近敌人迸发余烬（每级 +1 目标 / +16 伤害）',
      apply: function (S) {
        S.echoN = Math.min(6, (S.echoN || 0) + 1);
        S.echoDmg = (S.echoDmg || 0) + 16;
      }
    }
  ];

  EK.data.passiveById = function (id) {
    var L = EK.data.passives;
    for (var i = 0; i < L.length; i++) if (L[i].id === id) return L[i];
    return null;
  };
})(typeof window !== 'undefined' ? window : this);
