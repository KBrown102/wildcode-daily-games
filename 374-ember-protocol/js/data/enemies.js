/**
 * data/enemies.js —— 敌人 / 小怪 / Boss 定义与分区权重
 * behavior: chase（直线追）| ranged（保持距离射击）| split（死亡分裂）
 */
(function (g) {
  'use strict';
  var EK = g.EK = g.EK || {};

  EK.data = EK.data || {};

  EK.data.enemies = {
    mote:   { id: 'mote',   name: '浮游', art: 'mote', hp: 20, spd: 62,  r: 12, dmg: 10, xp: 2, shape: 'circle',  color: '#5AA9FF', behavior: 'chase' },
    swift:  { id: 'swift',  name: '疾走', art: 'swift', hp: 12, spd: 128, r: 8,  dmg: 6,  xp: 1, shape: 'diamond', color: '#7FD4FF', behavior: 'chase' },
    brute:  { id: 'brute',  name: '重甲', art: 'brute', hp: 70, spd: 40,  r: 22, dmg: 20, xp: 5, shape: 'hex',     color: '#4C7BD9', behavior: 'chase' },
    spitter:{ id: 'spitter',name: '吐息者', art: 'spitter', hp: 34, spd: 55, r: 13, dmg: 9, xp: 3, shape: 'tri',     color: '#9A7BFF', behavior: 'ranged',
              keep: 220, shootCd: 2.2, bullet: { dmg: 8, spd: 210, r: 6, color: '#C0A8FF' } },
    splitter:{id: 'splitter',name:'分裂体', art: 'splitter', hp: 26, spd: 70, r: 15, dmg: 12, xp: 2, shape: 'ring',   color: '#FF6BA8', behavior: 'split',
              splitInto: { type: 'shard', n: 2 } },
    shard:  { id: 'shard',  name: '碎屑', art: 'shard', hp: 8,  spd: 110, r: 7,  dmg: 5,  xp: 1, shape: 'circle',  color: '#FF9AC4', behavior: 'chase' },
    elite:  { id: 'elite',  name: '精英', art: 'elite', hp: 380,spd: 48,  r: 30, dmg: 18, xp: 14,shape: 'star',    color: '#B06BFF', behavior: 'chase',
              shootCd: 5, bullet: { dmg: 10, spd: 190, r: 7, color: '#D8B0FF', n: 3, spread: 0.32 } }
  };

  /* 分区权重（影响生成构成） */
  EK.data.zoneWeights = {
    1: { mote: 70, swift: 30 },
    2: { mote: 45, swift: 22, brute: 20, spitter: 13 },
    3: { mote: 30, swift: 20, brute: 22, spitter: 15, splitter: 13 }
  };

  /* 精英节奏：首只 90s，之后按区间隔 */
  EK.data.elite = { first: 90, every: { 1: 60, 2: 50, 3: 40 } };

  /* Boss（经典模式三场；无尽循环使用） */
  EK.data.bosses = [
    {
      id: 'reaver', name: '裂壳兽', art: 'reaver', hp: 2600, spd: 42, r: 52, dmg: 24, xp: 80,
      color: '#B06BFF', shape: 'bossReaver',
      summon: { cd: 6, n: 6, type: 'mote' },
      shoot: { cd: 5, n: 3, spread: 0.30, dmg: 12, spd: 180, ring: false }
    },
    {
      id: 'twin', name: '双生裂壳', art: 'twin', hp: 8000, spd: 46, r: 46, dmg: 24, xp: 120,
      color: '#7B6BFF', shape: 'bossTwin', twin: true,
      summon: { cd: 5, n: 4, type: 'swift' },
      shoot: { cd: 4, n: 8, spread: 0, dmg: 12, spd: 190, ring: true }
    },
    {
      id: 'embermother', name: '烬母', art: 'mother', hp: 14000, spd: 38, r: 62, dmg: 30, xp: 200,
      color: '#FF6BA8', shape: 'bossMother',
      summon: { cd: 8, n: 2, type: 'elite' },
      shoot: { cd: 3.5, n: 16, spread: 0, dmg: 14, spd: 200, ring: true, spin: 0.35 },
      enrage: { hpPct: 0.5, spdMul: 1.3, cdMul: 0.7 }
    }
  ];

  EK.data.bossById = function (id) {
    var L = EK.data.bosses;
    for (var i = 0; i < L.length; i++) if (L[i].id === id) return L[i];
    return L[0];
  };
})(typeof window !== 'undefined' ? window : this);
