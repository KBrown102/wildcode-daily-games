/**
 * game/loot.js —— 经验珠 / 掉落物 / 粒子 / 飘字
 * 命名空间：EK.loot
 */
(function (g) {
  'use strict';
  var EK = g.EK = g.EK || {};
  var U = EK.util, cfg = EK.cfg;

  function spawnOrb(S, x, y, val) {
    if (S.orbs.length >= cfg.LIMITS.orbs) S.orbs.shift();
    S.orbs.push({ x: x, y: y, xp: val || 1, r: 3.4, magnet: false, life: 24, ph: Math.random() * 6.28 });
  }

  function updateOrbs(S, dt) {
    var P = S.player, pr = P.pickup;
    for (var i = S.orbs.length - 1; i >= 0; i--) {
      var o = S.orbs[i];
      o.life -= dt;
      var d = U.dist2(P.x, P.y, o.x, o.y);
      if (o.magnet || d < pr * pr) {
        var a = Math.atan2(P.y - o.y, P.x - o.x);
        var pull = o.magnet ? 900 : Math.min(620, 260 + (1 - Math.sqrt(d) / pr) * 700);
        o.x += Math.cos(a) * pull * dt;
        o.y += Math.sin(a) * pull * dt;
      }
      var rr = P.r + 8;
      if (U.dist2(P.x, P.y, o.x, o.y) < rr * rr) {
        EK.run.gainXP(S, o.xp);
        S.orbs.splice(i, 1);
        continue;
      }
      if (o.life <= 0) S.orbs.splice(i, 1);
    }
  }

  function pickItemDef(S) {
    var list = EK.data.items;
    if (S.onlyCache) {
      for (var i = 0; i < list.length; i++) if (list[i].id === 'cache') return list[i];
      return null;
    }
    var total = 0, i;
    for (i = 0; i < list.length; i++) total += list[i].weight;
    var x = Math.random() * total;
    for (i = 0; i < list.length; i++) {
      x -= list[i].weight;
      if (x <= 0) return list[i];
    }
    return list[0];
  }

  function maybeDrop(S, e) {
    if (e.isBoss) return;
    var chance = e.type === 'elite' ? cfg.DROP.elite : cfg.DROP.normal;
    if (Math.random() > chance) return;
    var def = pickItemDef(S);
    if (def) spawnItem(S, e.x, e.y, def);
  }

  function spawnItem(S, x, y, def) {
    if (!def) return;
    if (S.items.length >= cfg.LIMITS.items) S.items.shift();
    S.items.push({ x: x, y: y, def: def, life: 22, ph: Math.random() * 6.28, vy: -30, pop: 0.25 });
    if (EK.save) EK.save.markSeen('items', def.id);
  }

  function applyItem(S, def) {
    if (!def) return;
    def.apply(S);
    S.itemsGot += 1;
    var rar = EK.data.rarity[def.rarity] || EK.data.rarity.common;
    float(S, S.player.x, S.player.y - 26, def.name, { color: rar.color, big: true });
    EK.audio.sfx(def.rarity === 'epic' || def.rarity === 'legend' ? 'epic' : 'item');
    if (def.id === 'cache' && EK.ui && EK.ui.toast) EK.ui.toast('▣ 宝箱 · 额外三选一');
    if (def.id === 'pactstone' && EK.ui && EK.ui.toast) EK.ui.toast('❖ 契约石 · 以代价换力量');
  }

  function updateItems(S, dt) {
    var P = S.player;
    for (var i = S.items.length - 1; i >= 0; i--) {
      var it = S.items[i];
      it.life -= dt;
      it.ph += dt * 2.2;
      if (it.pop > 0) { it.pop -= dt; it.y += it.vy * dt; }
      var rr = P.r + 20;
      if (U.dist2(P.x, P.y, it.x, it.y) < rr * rr) {
        applyItem(S, it.def);
        S.items.splice(i, 1);
        continue;
      }
      if (it.life <= 0) S.items.splice(i, 1);
    }
  }

  /* ---------------- 粒子 / 飘字 ---------------- */

  function part(S, x, y, color, n) {
    n = n || 3;
    for (var i = 0; i < n; i++) {
      if (S.parts.length >= cfg.LIMITS.parts) S.parts.shift();
      var a = Math.random() * Math.PI * 2, sp = U.rand(30, 150);
      S.parts.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: U.rand(0.22, 0.5), max: 0.5, r: U.rand(1.2, 3), c: color || '#FFB267'
      });
    }
  }

  function float(S, x, y, text, opts) {
    opts = opts || {};
    if (S.floats.length >= cfg.LIMITS.floats) S.floats.shift();
    S.floats.push({
      x: x, y: y, vy: -46, life: opts.big ? 0.85 : 0.55, max: opts.big ? 0.85 : 0.55,
      text: String(text), crit: !!opts.crit, color: opts.color || (opts.crit ? '#FFE28A' : '#FFD9BE'),
      big: !!opts.big
    });
  }

  function updateFX(S, dt) {
    for (var i = S.parts.length - 1; i >= 0; i--) {
      var p = S.parts[i];
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.94; p.vy *= 0.94;
      p.life -= dt;
      if (p.life <= 0) S.parts.splice(i, 1);
    }
    for (var j = S.floats.length - 1; j >= 0; j--) {
      var f = S.floats[j];
      f.y += f.vy * dt; f.vy *= 0.94;
      f.life -= dt;
      if (f.life <= 0) S.floats.splice(j, 1);
    }
    for (var z = S.zaps.length - 1; z >= 0; z--) {
      S.zaps[z].life -= dt;
      if (S.zaps[z].life <= 0) S.zaps.splice(z, 1);
    }
  }

  EK.loot = {
    spawnOrb: spawnOrb,
    updateOrbs: updateOrbs,
    maybeDrop: maybeDrop,
    spawnItem: spawnItem,
    applyItem: applyItem,
    updateItems: updateItems,
    part: part,
    float: float,
    updateFX: updateFX
  };
})(typeof window !== 'undefined' ? window : this);
