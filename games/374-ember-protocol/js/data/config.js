/**
 * data/config.js —— 全部数值曲线与常量（唯一数值来源）
 * 命名空间：EK.cfg
 * 对应 docs/04-BALANCE-数值文档.md，改这里必须同步文档。
 */
(function (g) {
  'use strict';
  var EK = g.EK = g.EK || {};
  var U = EK.util;

  var cfg = EK.cfg = {
    /* 玩家基线 */
    P: {
      r: 13,
      speed: 210,
      hp: 100,
      iframe: 0.45,        // 受击无敌
      pickup: 62,
      armorSoft: 60         // 减伤公式分母：dmg*(1-armor/(armor+60))
    },

    DASH: { speed: 620, time: 0.16, cd: 2.2, iframe: 0.4 },

    /* 经验 */
    XP: { base: 8, growth: 1.22 },
    xpNext: function (lvl) { return Math.round(8 * Math.pow(1.22, Math.max(0, lvl - 1))); },

    /* 难度曲线 */
    hpMul: function (t) { return 1 + t * 0.020 + Math.pow(t / 60, 1.7) * 0.05; },
    spdMul: function (t) { return 1 + Math.min(0.45, t * 0.0007); },
    spawnInterval: function (t) { return Math.max(0.22, 0.90 - t * 0.0011); },
    spawnBatch: function (t) { return 1 + Math.floor(t / 55); },

    /* 分区 */
    ZONES: [
      { id: 1, name: '浅潮', from: 0, tint: '#5AA9FF', accent: '#7FD4FF' },
      { id: 2, name: '深潮', from: 180, tint: '#9A7BFF', accent: '#C0A8FF' },
      { id: 3, name: '烬渊', from: 390, tint: '#FF6BA8', accent: '#FFA0C8' }
    ],
    zoneAt: function (t) {
      if (t >= 390) return 3;
      if (t >= 180) return 2;
      return 1;
    },
    zoneInfo: function (z) { return cfg.ZONES[Math.max(0, Math.min(2, z - 1))]; },

    /* Boss 日程 */
    BOSS_TIMES: { classic: [180, 390, 600], endless: [150] },
    bossHp: function (mode, idx, t) {
      if (mode === 'classic') {
        var cls = [2600, 8000, 14000];
        return cls[Math.min(cls.length - 1, idx)];
      }
      return Math.round(2200 * (1 + 0.55 * idx));
    },

    /* 终极技 */
    ULT: {
      need: 100,
      perDamage: 0.06,
      perSec: 0.8,
      perKill: 0.5,
      perBoss: 8,
      duration: 8,
      dmgMul: 1.6,
      rateMul: 1.5,
      speedMul: 1.15,
      pulseCd: 0.5,
      pulseDmg: 6,
      pulseR: 110
    },

    /* 实体上限（性能与稳定） */
    LIMITS: { enemies: 320, projs: 240, bullets: 200, orbs: 400, parts: 300, floats: 64, items: 24 },

    /* 掉落 */
    DROP: { normal: 0.035, elite: 1.0 },

    /* 分数 */
    SCORE: { perSec: 12, perKill: 8, perLevel: 40, perBoss: 250, perItem: 15 },
    ecGain: function (score, bossKills, won, crystalNode) {
      var mul = crystalNode ? 1.25 : 1;
      return Math.floor(score / 100 * mul) + (bossKills || 0) * 15 + (won ? 150 : 0);
    },
    star: function (t, won) {
      if (won) return 3;
      if (t >= 390) return 2;
      if (t >= 180) return 1;
      return 0;
    },
    grade: function (score) {
      if (score >= 24000) return 'S';
      if (score >= 15000) return 'A';
      if (score >= 8000) return 'B';
      return 'C';
    },

    /* 视觉（默认主题；关卡可覆盖） */
    VIS: {
      dprMax: 2.2,
      bg0: '#0a0c14',
      bg1: '#141a2c',
      warm: '#FF7A3C',
      warm2: '#FFB267',
      cold: '#5AA9FF',
      grid: 'rgba(120,160,255,0.045)',
      tint: '#5AA9FF',
      accent: '#7FD4FF',
      boss: '#FF7A3C'
    },

    /* 世界（v2 大场景位移空间） */
    WORLD: { w: 3200, h: 2200, pad: 40 },

    /* 主题关卡（v2 选关卡页；不同场景） */
    stages: [
      {
        id: 'tide', name: '浅潮绿洲', glyph: '🌊', tagline: '均衡 · 入门',
        desc: '潮水初退的滩涂。出怪均衡，适合熟悉走位。',
        theme: { bg0: '#0a0c14', bg1: '#13203a', warm: '#FF7A3C', warm2: '#FFB267', cold: '#5AA9FF', grid: 'rgba(120,160,255,0.05)', tint: '#5AA9FF', accent: '#7FD4FF', boss: '#FF7A3C' },
        enemies: { mote: 64, swift: 30, brute: 6, spitter: 8, splitter: 4 },
        bossRot: ['reaver', 'twin', 'embermother'],
        mul: 1.00, diff: 2, lengthTag: '约 10 分钟'
      },
      {
        id: 'deep', name: '深潮回廊', glyph: '🌀', tagline: '远程密集 · 中难',
        desc: '幽蓝回廊里吐息者成群。注意走位躲弹。',
        theme: { bg0: '#0b0a16', bg1: '#1b1740', warm: '#FF7A3C', warm2: '#FFB267', cold: '#9A7BFF', grid: 'rgba(150,120,255,0.05)', tint: '#9A7BFF', accent: '#C0A8FF', boss: '#B06BFF' },
        enemies: { mote: 40, swift: 24, brute: 12, spitter: 24, splitter: 8 },
        bossRot: ['twin', 'embermother', 'reaver'],
        mul: 1.15, diff: 3, lengthTag: '约 10 分钟'
      },
      {
        id: 'ember', name: '烬渊熔窟', glyph: '🔥', tagline: '重甲成群 · 高难',
        desc: '赤红熔窟，重甲与分裂体压境。硬碰硬。',
        theme: { bg0: '#160a10', bg1: '#3a1622', warm: '#FF7A3C', warm2: '#FFB267', cold: '#FF6BA8', grid: 'rgba(255,120,170,0.05)', tint: '#FF6BA8', accent: '#FFA0C8', boss: '#FF6BA8' },
        enemies: { mote: 30, swift: 18, brute: 26, spitter: 12, splitter: 20 },
        bossRot: ['embermother', 'reaver', 'twin'],
        mul: 1.30, diff: 4, lengthTag: '约 10 分钟'
      },
      {
        id: 'void', name: '虚空裂隙', glyph: '⚡', tagline: '高速混编 · 极限',
        desc: '青绿裂隙，万物高速。反应即生命。',
        theme: { bg0: '#06120f', bg1: '#0e2e2a', warm: '#FF7A3C', warm2: '#FFB267', cold: '#3FE0C8', grid: 'rgba(80,224,200,0.05)', tint: '#3FE0C8', accent: '#7FF0E0', boss: '#FF7A3C' },
        enemies: { mote: 36, swift: 36, brute: 14, spitter: 14, splitter: 14 },
        bossRot: ['embermother', 'embermother', 'embermother'],
        mul: 1.45, diff: 5, lengthTag: '约 10 分钟'
      }
    ],

    stageById: function (id) {
      var L = cfg.stages;
      for (var i = 0; i < L.length; i++) if (L[i].id === id) return L[i];
      return L[0];
    }
  };
})(typeof window !== 'undefined' ? window : this);
