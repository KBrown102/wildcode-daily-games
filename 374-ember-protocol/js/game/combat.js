/**
 * game/combat.js —— 武器开火 / 弹道 / 敌人 AI / 伤害与状态
 * 命名空间：EK.combat
 *
 * 规则：所有伤害必须走 damageEnemy（充能、飘字、暴击、死亡判定都在里面）。
 */
(function (g) {
  'use strict';
  var EK = g.EK = g.EK || {};
  var U = EK.util, cfg = EK.cfg;

  function enemyById(S, id) {
    for (var i = 0; i < S.enemies.length; i++) if (S.enemies[i].id === id) return S.enemies[i];
    return null;
  }

  function nearest(S, x, y, maxR) {
    var best = null, bd = 1e18, lim = (maxR || 1e9) * (maxR || 1e9);
    for (var i = 0; i < S.enemies.length; i++) {
      var e = S.enemies[i];
      if (e.dead) continue;
      var d = U.dist2(x, y, e.x, e.y);
      if (d < bd && d < lim) { bd = d; best = e; }
    }
    return best;
  }

  /* ---------------- 伤害入口 ---------------- */

  function damageEnemy(S, e, amount, opts) {
    if (!S || !e || e.dead || !(amount > 0)) return;
    if (!isFinite(amount)) amount = 0;
    opts = opts || {};
    var dmg = amount, crit = false;

    if (!opts.noCrit && S.crit > 0 && Math.random() < S.crit) {
      dmg *= 2; crit = true;
    }
    if (e.isBoss && e.def && e.def.twin && e.enraged) dmg *= 1;

    e.hp -= dmg;
    e.flash = 0.12;
    e.hitT = 0.1;

    /* 噬烬（吸血）：仅直接伤害回血，持续伤害（燃烧/地火/冲击环）不触发 */
    if (S.leech > 0 && !opts.silent && S.player.hp < S.player.maxHP) {
      S.player.hp = Math.min(S.player.maxHP, S.player.hp + dmg * S.leech);
    }

    EK.run.addCharge(S, dmg * cfg.ULT.perDamage);

    if (!opts.silent) {
      EK.loot.float(S, e.x + U.rand(-6, 6), e.y - e.r * 0.6, Math.round(dmg), { crit: crit });
      if (Math.random() < 0.5) EK.audio.sfx('hit');
    }
    if (e.hp <= 0) killEnemy(S, e);
  }

  function killEnemy(S, e) {
    if (e.dead) return;
    e.dead = true;
    S.kills += 1;

    if (e.isBoss) {
      S.bossKills += 1;
      S.flash = 0.7;
      if (S.shake) S.shake.add(0.8);
      EK.loot.part(S, e.x, e.y, e.color, 26);
      EK.loot.spawnItem(S, e.x, e.y, EK.data.itemById('cache'));
      S.itemsGot += 1;
      if (EK.ui && EK.ui.toast) EK.ui.toast('◇ ' + (e.def ? e.def.name : 'Boss') + ' 已灭');
      /* 清场：Boss 倒下时真正清空全场非 Boss 实体（仅造成 60 伤害无法清掉高血量后期怪）。
         直接标记 dead 并结算击杀/掉落，但不触发分裂，避免清场反而刷出更多怪。 */
      var sweep = S.enemies.slice();
      for (var i = 0; i < sweep.length; i++) {
        var o = sweep[i];
        if (!o.dead && !o.isBoss) {
          o.dead = true;
          S.kills += 1;
          EK.loot.spawnOrb(S, o.x, o.y, o.xp);
          EK.loot.part(S, o.x, o.y, o.color, 4);
        }
      }
    } else {
      EK.aiDeathSplit(S, e);
    }

    /* 余烬共鸣：击杀迸发（单向环，避免死循环） */
    if (S.echoN > 0 && !e.isBoss && !S._echoing) {
      S._echoing = true;
      var ex = e.x, ey = e.y, R2 = 170 * 170;
      var cand = [];
      for (var ci = 0; ci < S.enemies.length; ci++) {
        var ce = S.enemies[ci];
        if (ce.dead || ce === e) continue;
        var cd = U.dist2(ex, ey, ce.x, ce.y);
        if (cd < R2) cand.push({ e: ce, d: cd });
      }
      cand.sort(function (a, b) { return a.d - b.d; });
      var echit = Math.min(S.echoN, cand.length);
      var echdmg = S.echoDmg * S.dmgMul;
      for (var hi = 0; hi < echit; hi++) damageEnemy(S, cand[hi].e, echdmg, { source: 'echo' });
      S._echoing = false;
    }

    /* 掉落 */
    EK.loot.spawnOrb(S, e.x, e.y, e.xp);
    EK.loot.maybeDrop(S, e);
    EK.loot.part(S, e.x, e.y, e.color, e.isBoss ? 0 : 5);
    if (!e.isBoss) EK.audio.sfx('kill');
  }

  /** 分裂体：死亡裂开（由 data 表驱动，不属于战斗规则） */
  EK.aiDeathSplit = function (S, e) {
    var def = e.def;
    if (!def || !def.splitInto) return;
    for (var i = 0; i < def.splitInto.n; i++) {
      var a = Math.random() * Math.PI * 2;
      EK.run.spawnEnemy(def.splitInto.type, e.x + Math.cos(a) * 12, e.y + Math.sin(a) * 12);
    }
  };

  /* ---------------- 伙伴 ---------------- */

  function tickPartner(S, dt) {
    var P = S.partner, def = P.def;
    var rate = S.rateMul / (S.ult.active ? cfg.ULT.rateMul : 1);
    var fireInterval = (def.base.interval || 0.6) * rate;

    if (def.id === 'shell') {
      /* 环绕水刃 */
      P.ang = (P.ang || 0) + (def.base.spin || 2) * dt;
      P.timer -= dt;
      var blades = P.blades || def.base.blades || 2;
      P.bladePos = [];
      for (var b = 0; b < blades; b++) {
        var a = P.ang + b * (Math.PI * 2 / blades);
        P.bladePos.push({ x: S.player.x + Math.cos(a) * def.base.radius, y: S.player.y + Math.sin(a) * def.base.radius, a: a });
      }
      if (P.timer <= 0) {
        P.timer = (def.base.interval || 0.35) * S.rateMul;
        var dmg = def.base.dmg * (1 + 0.06 * (S.level - 1)) * S.dmgMul;
        if (S.ult.active) dmg *= cfg.ULT.dmgMul;
        for (var k = 0; k < P.bladePos.length; k++) {
          var bp = P.bladePos[k];
          for (var i = 0; i < S.enemies.length; i++) {
            var e = S.enemies[i];
            if (e.dead) continue;
            var rr = e.r + 13;
            if (U.dist2(bp.x, bp.y, e.x, e.y) < rr * rr) damageEnemy(S, e, dmg, { source: 'shell' });
          }
        }
      }
      return;
    }

    P.timer -= dt;
    if (P.timer > 0) return;
    var target = nearest(S, S.player.x, S.player.y, 720);
    if (!target) { P.timer = 0.12; return; }
    P.timer = fireInterval;

    var dmg2 = def.base.dmg * (1 + 0.06 * (S.level - 1)) * S.dmgMul;
    if (S.ult.active) dmg2 *= cfg.ULT.dmgMul;

    var ang = Math.atan2(target.y - S.player.y, target.x - S.player.x);
    var spread = P.spread || 0;
    var shots = spread ? [-spread, 0, spread] : [0];

    for (var s = 0; s < shots.length; s++) {
      var a2 = ang + shots[s];
      var proj = {
        x: S.player.x, y: S.player.y,
        vx: Math.cos(a2) * def.base.speed, vy: Math.sin(a2) * def.base.speed,
        r: def.base.r || 5, dmg: dmg2, life: 1.6,
        pierce: P.evolved ? Math.max(1, def.base.pierce || 0) : (def.base.pierce || 0),
        hits: {}, kind: def.id, color: def.color || '#FFB267',
        homing: def.id === 'moss' ? 2.2 : 0
      };
      if (def.dot) proj.dot = { dps: def.dot.dps * (P.dotStack ? 1 : 1), dur: def.dot.dur, stack: P.dotStack || 1 };
      if (def.splash) proj.splash = def.splash;
      if (P.leaveFire) proj.leaveFire = P.leaveFire;
      S.projs.push(proj);
      if (S.projs.length > cfg.LIMITS.projs) S.projs.shift();
    }
    EK.audio.sfx('shoot');
  }

  /* ---------------- 副武器 ---------------- */

  function tickWeapons(S, dt) {
    for (var i = 0; i < S.weapons.length; i++) {
      var W = S.weapons[i];
      var L = EK.data.weaponStats(W);
      if (W.def.tick) W.def.tick(S, W, dt, L);
    }
  }

  /* ---------------- 我方弹丸 ---------------- */

  function updateProjectiles(S, dt) {
    for (var i = S.projs.length - 1; i >= 0; i--) {
      var p = S.projs[i];
      if (p.homing) {
        var t = nearest(S, p.x, p.y, 420);
        if (t) {
          var want = Math.atan2(t.y - p.y, t.x - p.x);
          var cur = Math.atan2(p.vy, p.vx);
          var diff = ((want - cur + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
          var turn = U.clamp(diff, -p.homing * dt, p.homing * dt);
          var na = cur + turn, sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
          p.vx = Math.cos(na) * sp; p.vy = Math.sin(na) * sp;
        }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;

      var dead = p.life <= 0 || p.x < -40 || p.y < -40 || p.x > (g.innerWidth || 900) + 40 || p.y > (g.innerHeight || 600) + 40;

      if (!dead) {
        for (var k = 0; k < S.enemies.length; k++) {
          var e = S.enemies[k];
          if (e.dead || p.hits[e.id]) continue;
          var rr = e.r + p.r;
          if (U.dist2(p.x, p.y, e.x, e.y) < rr * rr) {
            p.hits[e.id] = true;
            damageEnemy(S, e, p.dmg, { source: p.kind });
            if (p.dot) applyStatus(e, { burnDps: p.dot.dps, burnT: p.dot.dur });
            if (p.splash) {
              var sr2 = p.splash.r * p.splash.r;
              for (var q = 0; q < S.enemies.length; q++) {
                var o = S.enemies[q];
                if (o.dead || o === e) continue;
                if (U.dist2(p.x, p.y, o.x, o.y) < sr2) {
                  damageEnemy(S, o, p.dmg * p.splash.pct, { source: p.kind });
                }
              }
              S.novas.push({ x: p.x, y: p.y, r: 10, maxR: p.splash.r, dmg: 0, life: 0.28, hit: {}, knock: 0, delay: 0, color: '#FFB267' });
            }
            if (p.leaveFire) {
              S.fires.push({ x: p.x, y: p.y, r: p.leaveFire.r, dps: p.leaveFire.dps * S.dmgMul, life: p.leaveFire.dur, max: p.leaveFire.dur });
            }
            if (p.pierce > 0) { p.pierce -= 1; }
            else { dead = true; break; }
          }
        }
      }
      if (dead) S.projs.splice(i, 1);
    }
  }

  /* ---------------- 地火 ---------------- */

  function updateFires(S, dt) {
    for (var i = S.fires.length - 1; i >= 0; i--) {
      var f = S.fires[i];
      f.life -= dt;
      if (f.life <= 0) { S.fires.splice(i, 1); continue; }
      var r2 = f.r * f.r;
      for (var k = 0; k < S.enemies.length; k++) {
        var e = S.enemies[k];
        if (e.dead) continue;
        if (U.dist2(f.x, f.y, e.x, e.y) < r2) damageEnemy(S, e, f.dps * dt, { source: 'fire', silent: true, noCrit: true });
      }
    }
  }

  /* ---------------- 冲击环 ---------------- */

  function updateNovas(S, dt) {
    for (var i = S.novas.length - 1; i >= 0; i--) {
      var n = S.novas[i];
      if (n.delay > 0) { n.delay -= dt; continue; }
      n.life -= dt;
      var k = 1 - Math.max(0, n.life) / 0.5;
      n.r = U.lerp(18, n.maxR, U.clamp(k, 0, 1));
      if (n.life <= 0) { S.novas.splice(i, 1); continue; }
      if (n.dmg <= 0) continue;
      for (var e2 = 0; e2 < S.enemies.length; e2++) {
        var e = S.enemies[e2];
        if (e.dead || n.hit[e.id]) continue;
        var d = Math.sqrt(U.dist2(n.x, n.y, e.x, e.y));
        if (d < n.r + e.r) {
          n.hit[e.id] = true;
          damageEnemy(S, e, n.dmg, { source: 'nova', silent: true });
          if (n.knock && !e.isBoss) {
            var an = Math.atan2(e.y - n.y, e.x - n.x);
            e.x += Math.cos(an) * n.knock * 0.5;
            e.y += Math.sin(an) * n.knock * 0.5;
          }
        }
      }
    }
  }

  /* ---------------- 哨戒炮 ---------------- */

  function updateTurrets(S, dt) {
    for (var i = S.turrets.length - 1; i >= 0; i--) {
      var t = S.turrets[i];
      t.life -= dt;
      if (t.life <= 0) { S.turrets.splice(i, 1); continue; }
      t.cd -= dt;
      if (t.cd > 0) continue;
      var e = nearest(S, t.x, t.y, 460);
      if (!e) { t.cd = 0.15; continue; }
      t.cd = t.interval;
      var a = Math.atan2(e.y - t.y, e.x - t.x);
      S.projs.push({
        x: t.x, y: t.y, vx: Math.cos(a) * 460, vy: Math.sin(a) * 460,
        r: 6, dmg: t.dmg * S.dmgMul, life: 1.0, pierce: t.pierce || 0,
        hits: {}, kind: 'turret', color: '#B9C6FF'
      });
      if (S.projs.length > cfg.LIMITS.projs) S.projs.shift();
    }
  }

  /* ---------------- 敌人 ---------------- */

  function applyStatus(e, st) {
    if (st.burnDps) {
      e.burnDps = Math.max(e.burnDps || 0, st.burnDps);
      e.burn = Math.max(e.burn || 0, st.burnT || 3);
    }
    if (st.slow) {
      e.slow = Math.max(e.slow || 0, st.slow);
      e.slowT = Math.max(e.slowT || 0, st.slowT || 1);
    }
    if (st.stun) e.stunT = Math.max(e.stunT || 0, st.stun);
  }

  function updateEnemies(S, dt) {
    var P = S.player;
    var slowField = S.slowT > 0 ? 0.55 : 1;

    for (var i = 0; i < S.enemies.length; i++) {
      var e = S.enemies[i];
      if (e.dead) continue;

      if (e.burn > 0) {
        e.burn -= dt;
        damageEnemy(S, e, (e.burnDps || 0) * dt, { silent: true, noCrit: true, source: 'burn' });
        if (e.dead) continue;
      }
      if (e.slowT > 0) { e.slowT -= dt; if (e.slowT <= 0) e.slow = 0; }
      if (e.stunT > 0) { e.stunT -= dt; continue; }
      if (e.flash > 0) e.flash -= dt;

      var dx = P.x - e.x, dy = P.y - e.y;
      var d = Math.sqrt(dx * dx + dy * dy) || 1;
      var ang = Math.atan2(dy, dx);
      var spd = e.spd * slowField * (1 - (e.slow || 0));

      if (e.isBoss) {
        var def = e.def || {};
        /* 半血狂暴 */
        if (def.enrage && !e.enraged && e.hp < e.maxhp * def.enrage.hpPct) {
          e.enraged = true;
          e.spd *= def.enrage.spdMul;
          S.flash = 0.4;
          if (EK.ui && EK.ui.toast) EK.ui.toast('⚠ ' + def.name + ' 狂暴');
        }
        if (d > 130) { e.x += Math.cos(ang) * spd * dt; e.y += Math.sin(ang) * spd * dt; }
        else { e.x += Math.cos(ang + Math.PI / 2) * spd * 0.5 * dt; e.y += Math.sin(ang + Math.PI / 2) * spd * 0.5 * dt; }

        /* 射击 */
        e.shootT -= dt;
        if (e.shootT <= 0) {
          var sh = def.shoot;
          var cdMul = (e.enraged && def.enrage) ? def.enrage.cdMul : 1;
          e.shootT = (sh.cd || 4) * cdMul;
          var base = Math.atan2(P.y - e.y, P.x - e.x);
          for (var b = 0; b < (sh.n || 8); b++) {
            var ba = sh.ring ? (Math.PI * 2 / sh.n) * b + (e.spinA = (e.spinA || 0) + (sh.spin || 0.3))
                              : base + (b - (sh.n - 1) / 2) * (sh.spread || 0.2);
            S.bullets.push({
              x: e.x, y: e.y, vx: Math.cos(ba) * (sh.spd || 190), vy: Math.sin(ba) * (sh.spd || 190),
              r: 7, dmg: sh.dmg * S.enemyDmgMul, life: 6, color: e.color
            });
          }
          if (S.bullets.length > cfg.LIMITS.bullets) S.bullets.splice(0, S.bullets.length - cfg.LIMITS.bullets);
          EK.audio.sfx('hit');
        }

        /* 召唤 */
        if (def.summon) {
          e.summonT -= dt;
          if (e.summonT <= 0) {
            e.summonT = def.summon.cd;
            for (var s = 0; s < def.summon.n; s++) {
              var sa = Math.random() * Math.PI * 2;
              EK.run.spawnEnemy(def.summon.type, e.x + Math.cos(sa) * 52, e.y + Math.sin(sa) * 52);
            }
          }
        }
      } else if (e.behavior === 'ranged') {
        var keep = e.def.keep || 220;
        if (d > keep + 30) { e.x += Math.cos(ang) * spd * dt; e.y += Math.sin(ang) * spd * dt; }
        else if (d < keep - 40) { e.x -= Math.cos(ang) * spd * 0.8 * dt; e.y -= Math.sin(ang) * spd * 0.8 * dt; }
        else {
          /* 侧移，避免站桩 */
          e.x += Math.cos(ang + Math.PI / 2) * spd * 0.35 * dt;
          e.y += Math.sin(ang + Math.PI / 2) * spd * 0.35 * dt;
        }
        e.shootT -= dt;
        if (e.shootT <= 0 && d < 520) {
          e.shootT = e.def.shootCd || 2.2;
          var bl = e.def.bullet || { dmg: 8, spd: 210, r: 6, color: e.color };
          S.bullets.push({
            x: e.x, y: e.y, vx: Math.cos(ang) * bl.spd, vy: Math.sin(ang) * bl.spd,
            r: bl.r, dmg: bl.dmg * S.enemyDmgMul, life: 5, color: bl.color
          });
        }
      } else {
        e.x += Math.cos(ang) * spd * dt;
        e.y += Math.sin(ang) * spd * dt;
        if (e.type === 'elite') {
          e.shootT -= dt;
          if (e.shootT <= 0) {
            e.shootT = e.def.shootCd || 5;
            var sb = e.def.bullet || { dmg: 10, spd: 190, r: 7, n: 3, spread: 0.3, color: e.color };
            for (var j = 0; j < (sb.n || 3); j++) {
              var a2 = ang + (j - (sb.n - 1) / 2) * (sb.spread || 0.3);
              S.bullets.push({
                x: e.x, y: e.y, vx: Math.cos(a2) * sb.spd, vy: Math.sin(a2) * sb.spd,
                r: sb.r, dmg: sb.dmg * S.enemyDmgMul, life: 5, color: sb.color
              });
            }
          }
        }
      }

      /* 接触伤害 */
      e.contactCD -= dt;
      var pr = e.r + P.r;
      if (U.dist2(P.x, P.y, e.x, e.y) < pr * pr && e.contactCD <= 0) {
        e.contactCD = 0.62;
        EK.run.hurtPlayer(S, e.dmg);
      }
    }

    /* 清理死亡 */
    for (var k = S.enemies.length - 1; k >= 0; k--) {
      if (S.enemies[k].dead) S.enemies.splice(k, 1);
    }
  }

  /* ---------------- 敌方弹丸 ---------------- */

  function updateBullets(S, dt) {
    var P = S.player;
    for (var i = S.bullets.length - 1; i >= 0; i--) {
      var b = S.bullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      var dead = b.life <= 0 ||
        b.x < -40 || b.y < -40 ||
        b.x > (g.innerWidth || 900) + 40 || b.y > (g.innerHeight || 600) + 40;
      if (!dead) {
        var rr = b.r + P.r;
        if (U.dist2(b.x, b.y, P.x, P.y) < rr * rr) {
          EK.run.hurtPlayer(S, b.dmg);
          dead = true;
        }
      }
      if (dead) S.bullets.splice(i, 1);
    }
  }

  EK.combat = {
    tickPartner: tickPartner,
    tickWeapons: tickWeapons,
    updateProjectiles: updateProjectiles,
    updateFires: updateFires,
    updateNovas: updateNovas,
    updateTurrets: updateTurrets,
    updateEnemies: updateEnemies,
    updateBullets: updateBullets,
    damageEnemy: damageEnemy,
    killEnemy: killEnemy,
    applyStatus: applyStatus,
    nearest: nearest,
    enemyById: enemyById
  };
})(typeof window !== 'undefined' ? window : this);
