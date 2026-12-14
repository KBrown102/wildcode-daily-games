/**
 * data/weapons.js —— 5 把副武器（各 5 级 + 1 次进化）
 * 每把武器自带 tick(S, W, dt, L)：L 为当前等级数值（已合并进化覆盖）。
 * combat.js 只负责"按 tick 分发"，新增武器不需要改战斗逻辑。
 */
(function (g) {
  'use strict';
  var EK = g.EK = g.EK || {};
  var U = EK.util;

  function nearestEnemy(S, x, y, maxR, exclude) {
    var best = null, bd = (maxR || 1e9) * (maxR || 1e9);
    for (var i = 0; i < S.enemies.length; i++) {
      var e = S.enemies[i];
      if (e.dead) continue;
      if (exclude && exclude[e.id]) continue;
      var d = U.dist2(x, y, e.x, e.y);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
  EK.data.nearestEnemy = nearestEnemy;

  EK.data.weapons = [
    {
      id: 'orbit', name: '轨道光刃', glyph: '◍', color: '#FFD08A',
      desc: '两枚光刃环绕贴身切割，越升越多。',
      maxLv: 5,
      evolveReq: { passive: 'crit', lv: 3 },
      evolveName: '日冕', evolveDesc: '六刃环绕，刃锋留下灼痕。',
      lvls: [
        { dmg: 8, blades: 2, radius: 70, spin: 2.2, hitCd: 0.40 },
        { dmg: 11, blades: 2, radius: 72, spin: 2.2, hitCd: 0.38 },
        { dmg: 14, blades: 3, radius: 74, spin: 2.4, hitCd: 0.36 },
        { dmg: 18, blades: 3, radius: 76, spin: 2.4, hitCd: 0.34 },
        { dmg: 22, blades: 4, radius: 80, spin: 2.6, hitCd: 0.32 }
      ],
      evolvedStats: { dmg: 30, blades: 6, radius: 88, spin: 2.8, hitCd: 0.28, burn: { dps: 4, dur: 2 } },
      tick: function (S, W, dt, L) {
        W.ang = (W.ang || 0) + L.spin * dt;
        W.timer -= dt;
        if (W.timer > 0) return;
        W.timer = L.hitCd;
        for (var b = 0; b < L.blades; b++) {
          var a = W.ang + b * (Math.PI * 2 / L.blades);
          var bx = S.player.x + Math.cos(a) * L.radius;
          var by = S.player.y + Math.sin(a) * L.radius;
          for (var i = 0; i < S.enemies.length; i++) {
            var e = S.enemies[i];
            if (e.dead) continue;
            var rr = e.r + 9;
            if (U.dist2(bx, by, e.x, e.y) < rr * rr) {
              EK.combat.damageEnemy(S, e, L.dmg * S.dmgMul, { source: 'orbit' });
              if (L.burn) EK.combat.applyStatus(e, { burnDps: L.burn.dps, burnT: L.burn.dur });
            }
          }
        }
      }
    },

    {
      id: 'chain', name: '链雷', glyph: '⚡', color: '#9ADCFF',
      desc: '定时电击最近的敌人，并向附近跳跃。',
      maxLv: 5,
      evolveReq: { passive: 'rate', lv: 3 },
      evolveName: '雷网', evolveDesc: '跳跃 8 次，命中麻痹 0.4 秒。',
      lvls: [
        { dmg: 12, chain: 2, cd: 1.6, range: 420, jump: 220 },
        { dmg: 16, chain: 3, cd: 1.5, range: 440, jump: 230 },
        { dmg: 21, chain: 3, cd: 1.4, range: 460, jump: 240 },
        { dmg: 27, chain: 4, cd: 1.3, range: 480, jump: 250 },
        { dmg: 34, chain: 5, cd: 1.1, range: 520, jump: 270 }
      ],
      evolvedStats: { dmg: 46, chain: 8, cd: 0.95, range: 560, jump: 300, stun: 0.4 },
      tick: function (S, W, dt, L) {
        W.timer -= dt;
        if (W.timer > 0) return;
        var first = nearestEnemy(S, S.player.x, S.player.y, L.range);
        if (!first) return;
        W.timer = L.cd;
        var hit = {}, cur = first, x = S.player.x, y = S.player.y, mult = 1;
        for (var c = 0; c < L.chain && cur; c++) {
          S.zaps.push({ x1: x, y1: y, x2: cur.x, y2: cur.y, life: 0.16, max: 0.16 });
          EK.combat.damageEnemy(S, cur, L.dmg * mult * S.dmgMul, { source: 'chain' });
          if (L.stun) EK.combat.applyStatus(cur, { stun: L.stun });
          hit[cur.id] = true;
          x = cur.x; y = cur.y;
          mult *= 0.86;
          cur = nearestEnemy(S, x, y, L.jump, hit);
        }
        EK.audio.sfx('hit');
      }
    },

    {
      id: 'aura', name: '灼环', glyph: '☀', color: '#FF9B5C',
      desc: '常驻灼烧光环，持续伤害靠近的敌人。',
      maxLv: 5,
      evolveReq: { passive: 'hp', lv: 3 },
      evolveName: '灼界', evolveDesc: '范围更大、伤害更高，环内敌人减速 30%。',
      lvls: [
        { dps: 8, radius: 74 },
        { dps: 12, radius: 84 },
        { dps: 17, radius: 96 },
        { dps: 23, radius: 108 },
        { dps: 30, radius: 120 }
      ],
      evolvedStats: { dps: 42, radius: 132, slow: 0.3 },
      tick: function (S, W, dt, L) {
        W.timer -= dt;
        if (W.timer > 0) return;
        var step = 0.25;
        W.timer = step;
        var r2 = L.radius * L.radius;
        for (var i = 0; i < S.enemies.length; i++) {
          var e = S.enemies[i];
          if (e.dead) continue;
          if (U.dist2(S.player.x, S.player.y, e.x, e.y) < r2 + e.r * e.r) {
            EK.combat.damageEnemy(S, e, L.dps * step * S.dmgMul, { source: 'aura', silent: true });
            if (L.slow) EK.combat.applyStatus(e, { slow: L.slow, slowT: 0.6 });
          }
        }
      }
    },

    {
      id: 'turret', name: '哨戒炮', glyph: '▣', color: '#B9C6FF',
      desc: '在原地架起自动炮台，替你守住一个方向。',
      maxLv: 5,
      evolveReq: { passive: 'pick', lv: 2 },
      evolveName: '双生炮台', evolveDesc: '炮台常驻不消失，子弹可穿透。',
      lvls: [
        { dmg: 9, cd: 1.1, life: 8, count: 1 },
        { dmg: 12, cd: 1.0, life: 9, count: 1 },
        { dmg: 16, cd: 0.9, life: 10, count: 1 },
        { dmg: 20, cd: 0.85, life: 11, count: 2 },
        { dmg: 26, cd: 0.8, life: 12, count: 2 }
      ],
      evolvedStats: { dmg: 34, cd: 0.7, life: 999, count: 2, pierce: 1 },
      tick: function (S, W, dt, L) {
        W.timer -= dt;
        if (W.timer > 0) return;
        W.timer = 7.5;
        if (S.turrets.length >= (L.count || 1) * 2) return;
        var n = L.count || 1;
        for (var k = 0; k < n; k++) {
          var a = (k / n) * Math.PI * 2 + Math.PI / 2;
          S.turrets.push({
            x: S.player.x + Math.cos(a) * 40,
            y: S.player.y + Math.sin(a) * 40,
            life: L.life, cd: 0, dmg: L.dmg, interval: L.cd, pierce: L.pierce || 0,
            color: '#B9C6FF'
          });
        }
      }
    },

    {
      id: 'nova', name: '冲击波', glyph: '◎', color: '#C9A0FF',
      desc: '周期性释放扩散冲击环，把贴近的敌人推开。',
      maxLv: 5,
      evolveReq: { passive: 'armor', lv: 3 },
      evolveName: '震核', evolveDesc: '三段脉冲，末段重击并击退。',
      lvls: [
        { dmg: 18, cd: 3.2, radius: 150 },
        { dmg: 23, cd: 3.0, radius: 165 },
        { dmg: 28, cd: 2.8, radius: 180 },
        { dmg: 34, cd: 2.6, radius: 200 },
        { dmg: 42, cd: 2.4, radius: 220 }
      ],
      evolvedStats: { dmg: 56, cd: 2.2, radius: 240, pulses: 3, knock: 140 },
      tick: function (S, W, dt, L) {
        W.timer -= dt;
        if (W.timer > 0) return;
        W.timer = L.cd;
        var pulses = L.pulses || 1;
        for (var p = 0; p < pulses; p++) {
          S.novas.push({
            x: S.player.x, y: S.player.y, r: 20, maxR: L.radius + p * 26,
            dmg: (L.dmg / pulses) * S.dmgMul, life: 0.42 + p * 0.14,
            hit: {}, knock: p === pulses - 1 ? (L.knock || 0) : 0, delay: p * 0.14
          });
        }
        EK.audio.sfx('kill');
      }
    }
  ];

  EK.data.weaponById = function (id) {
    var L = EK.data.weapons;
    for (var i = 0; i < L.length; i++) if (L[i].id === id) return L[i];
    return null;
  };

  /** 取当前等级数值（合并进化覆盖） */
  EK.data.weaponStats = function (W) {
    var def = W.def, L = def.lvls[U.clamp(W.lvl, 1, def.lvls.length) - 1];
    var out = {}, k;
    for (k in L) out[k] = L[k];
    if (W.evolved && def.evolvedStats) for (k in def.evolvedStats) out[k] = def.evolvedStats[k];
    return out;
  };
})(typeof window !== 'undefined' ? window : this);
