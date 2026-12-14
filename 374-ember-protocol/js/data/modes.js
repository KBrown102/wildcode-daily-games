/**
 * data/modes.js —— 3 种模式 + 8 条契约（局前风险收益）
 */
(function (g) {
  'use strict';
  var EK = g.EK = g.EK || {};

  EK.data = EK.data || {};

  EK.data.modes = [
    {
      id: 'classic', name: '经典', glyph: '◆',
      tagline: '10 分钟 · 三区推进 · 三场 Boss',
      desc: '从浅潮打到烬渊，击败烬母即通关。适合第一次玩。',
      timeCap: 600, scoreMul: 1
    },
    {
      id: 'endless', name: '无尽夜', glyph: '∞',
      tagline: '没有终点 · 强度持续抬升',
      desc: '活多久算多久，每 150 秒一场 Boss。比拼存活时长。',
      timeCap: Infinity, scoreMul: 1.1
    },
    {
      id: 'daily', name: '每日契约', glyph: '☼',
      tagline: '固定种子 · 三条词条 · 今日最佳',
      desc: '每天同一套词条与出怪序列，公平比拼。',
      timeCap: 600, scoreMul: 1
    }
  ];

  EK.data.modeById = function (id) {
    var L = EK.data.modes;
    for (var i = 0; i < L.length; i++) if (L[i].id === id) return L[i];
    return L[0];
  };

  EK.data.contracts = [
    {
      id: 'tide', name: '疾潮', mul: 1.15, desc: '敌人移速 +20%',
      apply: function (S) { S.enemySpdMul *= 1.20; }
    },
    {
      id: 'anemia', name: '贫血', mul: 1.20, desc: '最大生命 −25%',
      apply: function (S) {
        S.player.maxHP = Math.round(S.player.maxHP * 0.75);
        S.player.hp = Math.min(S.player.hp, S.player.maxHP);
      }
    },
    {
      id: 'thin', name: '稀薄', mul: 1.10, desc: '拾取范围 −30%',
      apply: function (S) { S.player.pickup *= 0.70; }
    },
    {
      id: 'rage', name: '狂怒', mul: 1.20, desc: '敌人伤害 +25%',
      apply: function (S) { S.enemyDmgMul *= 1.25; }
    },
    {
      id: 'lone', name: '独行', mul: 1.25, desc: '无法复活',
      apply: function (S) { S.reviveTokens = 0; S.noRevive = true; }
    },
    {
      id: 'dense', name: '增密', mul: 1.25, desc: '敌人数量 +35%',
      apply: function (S) { S.spawnMul *= 1.35; }
    },
    {
      id: 'short', name: '短烛', mul: 1.15, desc: '升级所需经验 +30%',
      apply: function (S) { S.xpNeedMul *= 1.30; }
    },
    {
      id: 'silent', name: '静默', mul: 1.10, desc: '只掉宝箱，不掉其他物品',
      apply: function (S) { S.onlyCache = true; }
    }
  ];

  EK.data.contractById = function (id) {
    var L = EK.data.contracts;
    for (var i = 0; i < L.length; i++) if (L[i].id === id) return L[i];
    return null;
  };
  EK.data.contractSum = function (list) {
    var m = 1;
    for (var i = 0; i < (list || []).length; i++) m *= (list[i].mul || 1);
    return m;
  };
})(typeof window !== 'undefined' ? window : this);
