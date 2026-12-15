/**
 * data/lab.js —— 实验室：3 分支 × 4 节点（永久养成）
 * req: 前置节点 id；cost: 余烬晶；apply(S): 开局时应用
 */
(function (g) {
  'use strict';
  var EK = g.EK = g.EK || {};

  EK.data = EK.data || {};

  EK.data.labBranches = [
    { id: 'S', name: '生存', glyph: '🛡', color: '#7FD4FF', desc: '活得更久，容错更高' },
    { id: 'F', name: '输出', glyph: '⚔', color: '#FFB267', desc: '清得更快，杀得更狠' },
    { id: 'G', name: '成长', glyph: '🌱', color: '#8CE0B0', desc: '发育更快，收益更多' }
  ];

  EK.data.lab = [
    {
      id: 'S1', branch: 'S', name: '灰烬皮膜', cost: 60, req: [],
      desc: '最大生命 +15',
      apply: function (S) { S.player.maxHP += 15; S.player.hp += 15; }
    },
    {
      id: 'S2', branch: 'S', name: '余温', cost: 120, req: ['S1'],
      desc: '开局多 1 枚复活币',
      apply: function (S) { S.reviveTokens += 1; }
    },
    {
      id: 'S3', branch: 'S', name: '不灭', cost: 220, req: ['S2'],
      desc: '最大生命 +25；开局护盾 30；副武器槽 +1',
      apply: function (S) { S.player.maxHP += 25; S.player.hp += 25; S.player.shield += 30; S.weaponSlots += 1; }
    },
    {
      id: 'S4', branch: 'S', name: '回响', cost: 360, req: ['S3'],
      desc: '复活时回满生命 + 3 秒无敌；再多 1 枚复活币',
      apply: function (S) { S.reviveTokens += 1; S.reviveFull = true; }
    },
    {
      id: 'F1', branch: 'F', name: '磨刃', cost: 60, req: [],
      desc: '全局伤害 +8%',
      apply: function (S) { S.dmgMul *= 1.08; }
    },
    {
      id: 'F2', branch: 'F', name: '疾燃', cost: 120, req: ['F1'],
      desc: '全局攻击间隔 −8%',
      apply: function (S) { S.rateMul *= 0.92; }
    },
    {
      id: 'F3', branch: 'F', name: '锐目', cost: 220, req: ['F2'],
      desc: '暴击率 +6%',
      apply: function (S) { S.crit += 0.06; }
    },
    {
      id: 'F4', branch: 'F', name: '超载核心', cost: 360, req: ['F3'],
      desc: '超载充能效率 +30%；超载持续 +2 秒',
      apply: function (S) { S.ultGainMul *= 1.3; S.ultDur += 2; }
    },
    {
      id: 'G1', branch: 'G', name: '拾荒者', cost: 60, req: [],
      desc: '拾取半径 +30%',
      apply: function (S) { S.player.pickup *= 1.3; }
    },
    {
      id: 'G2', branch: 'G', name: '学徒', cost: 120, req: ['G1'],
      desc: '开局等级 +1',
      apply: function (S) { S.startLevel += 1; }
    },
    {
      id: 'G3', branch: 'G', name: '晶脉', cost: 220, req: ['G2'],
      desc: '余烬晶收益 +25%',
      apply: function (S) { S.crystal = true; }   // 结算时读取
    },
    {
      id: 'G4', branch: 'G', name: '重抽', cost: 360, req: ['G3'],
      desc: '每次升级可重抽 1 次',
      apply: function (S) { S.rerolls += 1; }
    }
  ];

  EK.data.labById = function (id) {
    var L = EK.data.lab;
    for (var i = 0; i < L.length; i++) if (L[i].id === id) return L[i];
    return null;
  };
  EK.data.labOfBranch = function (b) {
    var out = [];
    for (var i = 0; i < EK.data.lab.length; i++) if (EK.data.lab[i].branch === b) out.push(EK.data.lab[i]);
    return out;
  };
  EK.data.labTotalCost = function () {
    var n = 0;
    for (var i = 0; i < EK.data.lab.length; i++) n += EK.data.lab[i].cost;
    return n;
  };
})(typeof window !== 'undefined' ? window : this);
