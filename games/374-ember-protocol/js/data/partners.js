/**
 * data/partners.js —— 三名伙伴（= 主武器 + 初始护甲）
 * 每种是不同"攻击几何"，不是数值三档。
 * applyEvolve(S) 在进化时调用；tick(S,dt) 由 combat.js 调度。
 */
(function (g) {
  'use strict';
  var EK = g.EK = g.EK || {};

  EK.data = EK.data || {};
  EK.data.partners = [
    {
      id: 'moss', name: '苔守', glyph: '❦', role: '续航',
      color: '#8CE0B0',
      desc: '藤种追踪，穿透 1，附加腐蚀。稳、能磨、越打越回。',
      tag: '腐蚀 / 穿透',
      base: { dmg: 10, interval: 0.55, speed: 380, pierce: 1, r: 5 },
      dot: { dps: 3, dur: 3 },
      evolve: {
        id: 'moss_evo', name: '共生藤', glyph: '❧',
        desc: '三向散射；腐蚀可叠 3 层；击杀回 1 HP。',
        apply: function (S) { S.partner.spread = 0.22; S.partner.dotStack = 3; S.partner.lifeOnKill = 1; }
      }
    },
    {
      id: 'ember', name: '炽牙', glyph: '✦', role: '清群',
      color: '#FFB267',
      desc: '直线火球，命中炸开 46 半径溅射。慢、重、一炸一片。',
      tag: '溅射 / 群伤',
      base: { dmg: 14, interval: 0.85, speed: 340, pierce: 0, r: 7 },
      splash: { r: 46, pct: 0.6 },
      evolve: {
        id: 'ember_evo', name: '燎原', glyph: '✸',
        desc: '火球落点留下 2 秒地火（半径 52，8/s）。',
        apply: function (S) { S.partner.leaveFire = { r: 52, dps: 8, dur: 2 }; }
      }
    },
    {
      id: 'shell', name: '甲守', glyph: '◉', role: '容错',
      color: '#7FD4FF',
      desc: '两枚环绕水刃贴身切割；额外 +15 护甲 / +20 护盾。新手友好。',
      tag: '环绕 / 护甲',
      base: { dmg: 8, interval: 0.35, radius: 62, spin: 2.0, blades: 2 },
      armor: 15, shield: 20,
      evolve: {
        id: 'shell_evo', name: '潮甲', glyph: '❂',
        desc: '水刃 4 枚；受击时反击水浪（半径 90，30 伤害，CD 2s）。',
        apply: function (S) { S.partner.blades = 4; S.partner.riposte = { r: 90, dmg: 30, cd: 2 }; }
      }
    }
  ];

  EK.data.partnerById = function (id) {
    var L = EK.data.partners;
    for (var i = 0; i < L.length; i++) if (L[i].id === id) return L[i];
    return L[0];
  };
})(typeof window !== 'undefined' ? window : this);
