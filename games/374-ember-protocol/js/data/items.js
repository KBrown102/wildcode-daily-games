/**
 * data/items.js —— 掉落物（6 种）/ 稀有度 / 契约石的三选一
 */
(function (g) {
  'use strict';
  var EK = g.EK = g.EK || {};

  EK.data = EK.data || {};

  EK.data.rarity = {
    common: { name: '普通', color: '#E6ECFF', ring: 'rgba(230,236,255,0.75)', weight: 64 },
    rare:   { name: '稀有', color: '#7FD4FF', ring: 'rgba(127,212,255,0.85)', weight: 28 },
    epic:   { name: '史诗', color: '#C08BFF', ring: 'rgba(192,139,255,0.9)',  weight: 7 },
    legend: { name: '传说', color: '#FFB267', ring: 'rgba(255,178,103,0.95)', weight: 1 }
  };

  EK.data.items = [
    {
      id: 'heal', name: '复选药', glyph: '✚', art: 'heal', rarity: 'common', weight: 34,
      desc: '回复 30% 最大生命',
      apply: function (S) {
        S.player.hp = Math.min(S.player.maxHP, S.player.hp + S.player.maxHP * 0.3);
      }
    },
    {
      id: 'candy', name: '糖果', glyph: '◆', art: 'candy', rarity: 'common', weight: 30,
      desc: '立刻获得 25 经验',
      apply: function (S) { S.xp += 25; }
    },
    {
      id: 'magnet', name: '磁铁', glyph: '⌁', art: 'magnet', rarity: 'rare', weight: 16,
      desc: '吸附全场经验珠',
      apply: function (S) {
        for (var i = 0; i < S.orbs.length; i++) S.orbs[i].magnet = true;
      }
    },
    {
      id: 'hourglass', name: '时砂', glyph: '⧗', art: 'hourglass', rarity: 'rare', weight: 12,
      desc: '敌人减速 45%，持续 3.5 秒',
      apply: function (S) { S.slowT = Math.max(S.slowT, 3.5); }
    },
    {
      id: 'cache', name: '宝箱', glyph: '▣', art: 'cache', rarity: 'epic', weight: 7,
      desc: '立刻获得一次三选一',
      apply: function (S) { S.pendingLevels += 1; S.bonusLevels = (S.bonusLevels || 0) + 1; }
    },
    {
      id: 'pactstone', name: '契约石', glyph: '❖', art: 'pactstone', rarity: 'legend', weight: 1,
      desc: '三选一：以代价换取强大增益',
      apply: function (S) { S.pendingPacts = (S.pendingPacts || 0) + 1; }
    }
  ];

  EK.data.itemById = function (id) {
    var L = EK.data.items;
    for (var i = 0; i < L.length; i++) if (L[i].id === id) return L[i];
    return null;
  };

  /** 契约石三选一（局内 pacts，与局前 contracts 区分） */
  EK.data.pacts = [
    {
      id: 'p_fury', name: '灼心', glyph: '🔥',
      desc: '伤害 +30%；最大生命 −15%',
      apply: function (S) {
        S.dmgMul *= 1.30;
        S.player.maxHP = Math.round(S.player.maxHP * 0.85);
        S.player.hp = Math.min(S.player.hp, S.player.maxHP);
      }
    },
    {
      id: 'p_swift', name: '掠影', glyph: '➹',
      desc: '移速 +25%；受击伤害 +10%',
      apply: function (S) { S.player.speed *= 1.25; S.hurtMul = (S.hurtMul || 1) * 1.10; }
    },
    {
      id: 'p_ward', name: '守夜', glyph: '🛡',
      desc: '获得 2 枚复活币；攻速 −8%',
      apply: function (S) { S.reviveTokens += 2; S.rateMul *= 1.08; }
    }
  ];
})(typeof window !== 'undefined' ? window : this);
