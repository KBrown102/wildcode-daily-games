/**
 * game/run.js —— 局内状态机（生成导演 / 经验升级 / 分区 Boss / 倒地复活 / 结算）
 * 命名空间：EK.run
 *
 * 单帧推进顺序见 docs/03-TDD-开发文档.md §4，不得随意调整。
 */
(function (g) {
  'use strict';
  var EK = g.EK = g.EK || {};
  var U = EK.util, cfg = EK.cfg;

  var S = null;
  var EID = 1;
  var hudAcc = 0;

  function nextBossAt(st) {
    if (st.mode === 'endless') return 150 * (st.bossIdx + 1);
    var T = cfg.BOSS_TIMES.classic;
    return (T[st.bossIdx] != null) ? T[st.bossIdx] : Infinity;
  }

  /* ---------------- 初始化 ---------------- */

  function newRun(opts) {
    opts = opts || {};
    var mode = opts.mode || 'classic';
    var pdef = EK.data.partnerById(opts.partnerId);
    var contracts = opts.contracts || [];
    var rng = (typeof opts.seed === 'number') ? U.mulberry32(opts.seed) : Math.random;
    var stage = cfg.stageById(opts.stageId);

    var st = {
      state: 'play',
      mode: mode,
      modeDef: EK.data.modeById(mode),
      stage: stage,
      theme: stage.theme,
      t: 0,
      zone: 1,
      rng: rng,
      seed: (typeof opts.seed === 'number') ? opts.seed : 0,

      cam: { x: cfg.WORLD.w / 2, y: cfg.WORLD.h / 2 },

      player: {
        x: cfg.WORLD.w / 2, y: cfg.WORLD.h / 2, r: cfg.P.r, hp: cfg.P.hp, maxHP: cfg.P.hp,
        armor: 0, shield: 0, inv: 0, regen: 0,
        speed: cfg.P.speed, pickup: cfg.P.pickup,
        dashCD: 0, dashT: 0, dashDX: 0, dashDY: 0, facing: -Math.PI / 2
      },

      partner: {
        def: pdef, id: pdef.id, lvl: 1, evolved: false,
        timer: 0, ang: 0, blades: pdef.base.blades || 0
      },

      weapons: [],
      weaponSlots: 2,

      passives: {},
      enemies: [], projs: [], bullets: [], orbs: [], items: [],
      parts: [], floats: [], zaps: [], novas: [], turrets: [], fires: [],

      kills: 0, bossKills: 0, itemsGot: 0,
      level: 1, xp: 0, xpNext: cfg.xpNext(1),
      pendingLevels: 0, pendingPacts: 0,
      cards: [], rerolls: 0, rerollLeft: 0,

      ult: { charge: 0, active: false, t: 0, pulseT: 0 },
      ultDur: cfg.ULT.duration,
      ultGainMul: 1,

      reviveTokens: 0, noRevive: false, reviveFull: false, downedT: 0,

      dmgMul: 1, rateMul: 1, crit: 0, hurtMul: 1,
      enemySpdMul: 1, enemyDmgMul: 1,
      spawnMul: 1, xpNeedMul: 1, xpBonus: 0,
      leech: 0, echoN: 0, echoDmg: 0, _echoing: false,
      startLevel: 1, crystal: false,

      contracts: contracts,
      scoreMul: 1, score: 0,
      spawnAcc: 0, nextElite: EK.data.elite.first,
      bossIdx: 0, bossRef: null,
      slowT: 0, shakeT: 0, flash: 0,
      bonusLevels: 0, hitFlash: 0,
      ended: false, result: null
    };

    /* 实验室永久加成 */
    var lab = (EK.save && EK.save.P && EK.save.P.lab) || {};
    for (var i = 0; i < EK.data.lab.length; i++) {
      var node = EK.data.lab[i];
      if (lab[node.id]) node.apply(st);
    }

    /* 契约 */
    for (var c = 0; c < contracts.length; c++) contracts[c].apply(st);
    st.scoreMul = EK.data.contractSum(contracts) * (st.modeDef.scoreMul || 1) * (stage.mul || 1);

    /* 开局等级（实验室 G2） */
    if (st.startLevel > 1) {
      st.level = st.startLevel;
      st.xpNext = Math.round(cfg.xpNext(st.level) * st.xpNeedMul);
      st.pendingLevels += st.startLevel - 1;
    }

    st.player.hp = st.player.maxHP;
    st.score = 0;
    return st;
  }

  function start(opts) {
    S = newRun(opts);
    S._opts = opts;
    S.ultDur = cfg.ULT.duration;

    /* 图鉴 */
    if (EK.save) EK.save.markSeen('partners', S.partner.id);

    if (S.pendingLevels > 0) openCards();
    EK.audio.sfx('ui');
    return S;
  }

  /* ---------------- 实体生成 ---------------- */

  function spawnEnemy(typeId, x, y) {
    var def = EK.data.enemies[typeId] || EK.data.enemies.mote;
    var W = g.innerWidth || 900, H = g.innerHeight || 600;
    if (typeof x !== 'number') {
      /* 从相机视口外圈随机涌入（正常幸存者式） */
      var cam = S.cam || { x: cfg.WORLD.w / 2, y: cfg.WORLD.h / 2 };
      var R = Math.max(W, H) * 0.62 + 30;
      var ang = U.rand(0, Math.PI * 2);
      x = cam.x + Math.cos(ang) * R;
      y = cam.y + Math.sin(ang) * R;
      x = U.clamp(x, 8, cfg.WORLD.w - 8);
      y = U.clamp(y, 8, cfg.WORLD.h - 8);
    }
    if (S.enemies.length >= cfg.LIMITS.enemies) return null;
    var hpMul = cfg.hpMul(S.t);
    var e = {
      id: EID++, type: def.id, def: def,
      x: x, y: y, vx: 0, vy: 0,
      r: def.r, dmg: def.dmg * S.enemyDmgMul,
      spd: def.spd * cfg.spdMul(S.t) * S.enemySpdMul,
      hp: def.hp * hpMul, maxhp: def.hp * hpMul,
      xp: def.xp, shape: def.shape, color: def.color, art: def.art,
      behavior: def.behavior, shootT: U.rand(1, 2.4), contactCD: 0,
      burn: 0, burnDps: 0, slow: 0, slowT: 0, stunT: 0,
      dead: false, flash: 0, hitT: 0
    };
    if (EK.save) EK.save.markSeen('enemies', def.id);
    S.enemies.push(e);
    return e;
  }

  function spawnBoss() {
    var idx = S.bossIdx;
    var rot = (S.stage && S.stage.bossRot) || [];
    var bid = rot[idx] || EK.data.bosses[idx % EK.data.bosses.length].id;
    var def = EK.data.bossById(bid);
    var hp = cfg.bossHp(S.mode, idx, S.t);
    var cam = S.cam || { x: cfg.WORLD.w / 2, y: cfg.WORLD.h / 2 };
    var baseY = cam.y - Math.max(g.innerHeight || 600, cfg.WORLD.h) * 0.45;

    function mk(offX, share) {
      return {
        id: EID++, type: 'boss', def: def, boss: def, isBoss: true,
        x: cam.x + offX, y: baseY,
        r: def.r, dmg: def.dmg * S.enemyDmgMul,
        spd: def.spd * S.enemySpdMul,
        hp: hp * share, maxhp: hp * share,
        xp: def.xp, shape: def.shape, color: def.color, art: def.art,
        behavior: 'boss', shootT: 2.5, summonT: 3, contactCD: 0,
        burn: 0, burnDps: 0, slow: 0, slowT: 0, stunT: 0,
        dead: false, flash: 0, hitT: 0, enraged: false, spinA: 0
      };
    }
    if (def.twin) {
      S.enemies.push(mk(-90, 0.5));
      S.enemies.push(mk(90, 0.5));
    } else {
      S.enemies.push(mk(0, 1));
    }
    S.bossIdx++;
    S.bossRef = def.id;
    S.flash = 0.5;
    EK.audio.sfx('boss');
    if (EK.ui && EK.ui.toast) EK.ui.toast('◆ ' + def.name + ' 出现');
    if (EK.save) EK.save.markSeen('enemies', def.id);
  }

  /* ---------------- 玩家 ---------------- */

  function hurtPlayer(st, amount) {
    st = st || S;
    if (!st || st.state !== 'play') return;
    if (st.player.inv > 0) return;

    var v = amount * (st.hurtMul || 1);
    if (st.player.shield > 0) {
      var absorbed = Math.min(st.player.shield, v);
      st.player.shield -= absorbed;
      v -= absorbed;
    }
    if (v > 0) {
      var reduce = st.player.armor / (st.player.armor + cfg.P.armorSoft);
      v = v * (1 - reduce);
      st.player.hp -= v;
    }
    st.player.inv = cfg.P.iframe;
    st.hitFlash = 0.35;
    st.flash = Math.max(st.flash, 0.18);
    if (st.shake) st.shake.add(0.3);
    EK.audio.sfx('hurt');

    /* 潮甲反击 */
    var rep = st.partner.riposte;
    if (rep && (st.player.repCD || 0) <= 0) {
      st.player.repCD = rep.cd;
      for (var i = 0; i < st.enemies.length; i++) {
        var e = st.enemies[i];
        if (U.dist2(st.player.x, st.player.y, e.x, e.y) < rep.r * rep.r) {
          EK.combat.damageEnemy(st, e, rep.dmg, { source: 'riposte' });
        }
      }
      st.novas.push({ x: st.player.x, y: st.player.y, r: 12, maxR: rep.r, dmg: 0, life: 0.35, hit: {}, knock: 0, delay: 0 });
    }

    if (st.player.hp <= 0) {
      st.player.hp = 0;
      if (st.reviveTokens > 0 && !st.noRevive) revive(st);
      else gameOver(st, false);
    }
  }

  function revive(st) {
    st.reviveTokens -= 1;
    st.player.hp = st.reviveFull ? st.player.maxHP : Math.round(st.player.maxHP * 0.5);
    st.player.inv = st.reviveFull ? 3.5 : 2.0;
    st.downedT = 0.9;
    st.flash = 0.6;
    st.pendingReviveFx = true;
    EK.audio.sfx('revive');
    /* 起身冲击波清场 */
    st.novas.push({ x: st.player.x, y: st.player.y, r: 16, maxR: 170, dmg: 40, life: 0.5, hit: {}, knock: 150, delay: 0 });
    if (EK.ui && EK.ui.toast) EK.ui.toast('余烬未熄 · 复活');
  }

  /* ---------------- 成长 ---------------- */

  function gainXP(st, v) {
    st.xp += v * (1 + (st.xpBonus || 0));
  }

  function levelUp(st) {
    st.level++;
    st.xp -= st.xpNext;
    if (st.xp < 0) st.xp = 0;
    st.xpNext = Math.max(1, Math.round(cfg.xpNext(st.level) * st.xpNeedMul));
    st.pendingLevels += 1;
    EK.audio.sfx('level');
  }

  /* ---------------- 卡池 ---------------- */

  function passiveLv(st, id) { return st.passives[id] || 0; }

  function buildPool(st) {
    var pool = [], i, W;

    /* 新武器 */
    if (st.weapons.length < st.weaponSlots) {
      for (i = 0; i < EK.data.weapons.length; i++) {
        var wd = EK.data.weapons[i], owned = false;
        for (var j = 0; j < st.weapons.length; j++) if (st.weapons[j].def.id === wd.id) owned = true;
        if (owned) continue;
        pool.push({
          kind: 'weapon', wid: wd.id, lvl: 1, w: 10,
          title: wd.name, desc: '新武器 · ' + wd.desc, glyph: wd.glyph,
          tag: '新', color: wd.color
        });
        if (EK.save) EK.save.markSeen('weapons', wd.id);
      }
    }

    /* 武器升级 / 进化 */
    for (i = 0; i < st.weapons.length; i++) {
      W = st.weapons[i];
      var def = W.def;
      if (W.lvl < def.maxLv) {
        pool.push({
          kind: 'weapon', wid: def.id, lvl: W.lvl + 1, w: 12,
          title: def.name + ' · ' + ['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ'][W.lvl],
          desc: '升级到 Lv' + (W.lvl + 1) + '：' + upgradeHint(def, W.lvl + 1), glyph: def.glyph,
          tag: 'Lv' + (W.lvl + 1), color: def.color
        });
      } else if (!W.evolved && def.evolveReq && st.level >= 12 &&
                 passiveLv(st, def.evolveReq.passive) >= def.evolveReq.lv) {
        pool.push({
          kind: 'evolve', wid: def.id, w: 30, cls: 'gold',
          title: '进化 · ' + def.evolveName, desc: def.evolveDesc, glyph: '✵',
          tag: '质变', color: '#FFD08A'
        });
      }
    }

    /* 伙伴进化 */
    if (!st.partner.evolved && st.level >= 8) {
      pool.push({
        kind: 'partner', w: 22, cls: 'gold',
        title: '进化 · ' + st.partner.def.evolve.name,
        desc: st.partner.def.evolve.desc, glyph: st.partner.def.evolve.glyph,
        tag: '伙伴', color: st.partner.def.color
      });
    }

    /* 被动 */
    for (i = 0; i < EK.data.passives.length; i++) {
      var p = EK.data.passives[i];
      if (passiveLv(st, p.id) >= p.max) continue;
      var clv = passiveLv(st, p.id);
      pool.push({
        kind: 'passive', pid: p.id, w: 11,
        title: p.name, desc: p.desc,
        glyph: p.glyph, tag: '强化', color: '#E6ECFF',
        curLv: clv, maxLv: p.max
      });
    }

    /* 治疗（残血时） */
    if (st.player.hp < st.player.maxHP * 0.7) {
      pool.push({
        kind: 'heal', w: 9, title: '回火', desc: '立刻回复 40% 最大生命',
        glyph: '✚', tag: '急救', color: '#FF9B9B'
      });
    }

    return pool;
  }

  function upgradeHint(def, lv) {
    var L = def.lvls[lv - 1], parts = [];
    if (L.dmg) parts.push('伤害 ' + L.dmg);
    if (L.dps) parts.push('DPS ' + L.dps);
    if (L.blades) parts.push(L.blades + ' 刃');
    if (L.chain) parts.push('连 ' + L.chain);
    if (L.count) parts.push(L.count + ' 座');
    if (L.radius) parts.push('范围 ' + L.radius);
    return parts.join(' · ') || '强化';
  }

  /** 按权重抽 n 张不重复 */
  function pickCards(pool, n, rng) {
    var copy = pool.slice(), out = [];
    while (out.length < n && copy.length) {
      var total = 0, i;
      for (i = 0; i < copy.length; i++) total += (copy[i].w || 1);
      var x = rng() * total, idx = 0;
      for (i = 0; i < copy.length; i++) {
        x -= (copy[i].w || 1);
        if (x <= 0) { idx = i; break; }
        idx = i;
      }
      out.push(copy.splice(idx, 1)[0]);
    }
    return out;
  }

  function openCards() {
    if (!S) return;
    S.state = 'levelup';
    S.rerollLeft = S.rerolls;

    if (S.pendingPacts > 0) {
      S.pendingPacts--;
      var pacts = pickCards(EK.data.pacts.map(function (p) {
        return { kind: 'pact', pact: p, title: p.name, desc: p.desc, glyph: p.glyph, tag: '契约', color: '#FFB267', cls: 'pact', w: 1 };
      }), 3, S.rng);
      S.cards = pacts;
      S.cardTitle = '契约石 · 以代价换力量';
    } else {
      var pool = buildPool(S);
      S.cards = pickCards(pool, 3, S.rng);
      if (!S.cards.length) {
        S.cards = [{ kind: 'heal', title: '回火', desc: '回复 40% 最大生命', glyph: '✚', tag: '急救', color: '#FF9B9B', w: 1 }];
      }
      S.cardTitle = '余烬升腾 · 三选一';
    }

    if (EK.ui && EK.ui.showLevelUp) EK.ui.showLevelUp(S.cards, { title: S.cardTitle, rerolls: S.rerollLeft });
  }

  function applyCard(st, card) {
    if (!card) return;
    if (card.kind === 'weapon') {
      var existed = null;
      for (var i = 0; i < st.weapons.length; i++) if (st.weapons[i].def.id === card.wid) existed = st.weapons[i];
      if (existed) {
        existed.lvl = Math.min(existed.def.maxLv, card.lvl);
      } else {
        var def = EK.data.weaponById(card.wid);
        if (def) {
          st.weapons.push({ def: def, lvl: 1, evolved: false, timer: 0, ang: 0, hitT: {} });
          if (EK.save) EK.save.markSeen('weapons', def.id);
        }
      }
    } else if (card.kind === 'evolve') {
      for (var k = 0; k < st.weapons.length; k++) {
        if (st.weapons[k].def.id === card.wid) {
          st.weapons[k].evolved = true;
          st.flash = 0.5;
          EK.audio.sfx('evolve');
        }
      }
    } else if (card.kind === 'partner') {
      st.partner.evolved = true;
      st.partner.def.evolve.apply(st);
      if (st.partner.def.evolve.id) {
        for (var q = 0; q < st.weapons.length; q++) { /* noop */ }
      }
      st.flash = 0.55;
      EK.audio.sfx('evolve');
    } else if (card.kind === 'passive') {
      var p = EK.data.passiveById(card.pid);
      if (p) {
        st.passives[p.id] = (st.passives[p.id] || 0) + 1;
        p.apply(st);
      }
    } else if (card.kind === 'heal') {
      st.player.hp = Math.min(st.player.maxHP, st.player.hp + st.player.maxHP * 0.4);
    } else if (card.kind === 'pact') {
      if (card.pact && card.pact.apply) card.pact.apply(st);
      st.flash = 0.4;
    }
    st.cards = [];
    st.state = 'play';
  }

  function chooseCard(idx) {
    if (!S || S.state !== 'levelup') return false;
    var card = S.cards[idx];
    if (!card) return false;
    applyCard(S, card);
    if (S.pendingLevels > 0) { S.pendingLevels--; openCards(); }
    else if (S.pendingPacts > 0) { openCards(); }
    else { S.state = 'play'; if (EK.ui && EK.ui.hideLevelUp) EK.ui.hideLevelUp(); }
    return true;
  }

  function reroll() {
    if (!S || S.state !== 'levelup' || S.rerollLeft <= 0) return false;
    S.rerollLeft -= 1;
    if (S.cards.length && S.cards[0].kind === 'pact') {
      S.pendingPacts += 1;
    } else {
      S.pendingLevels += 1;
    }
    /* 不扣经验：直接重开当前这组 */
    if (S.cards.length && S.cards[0].kind === 'pact') S.pendingPacts -= 1;
    else S.pendingLevels -= 1;

    var pool = S.cards.length && S.cards[0].kind === 'pact'
      ? EK.data.pacts.map(function (p) {
          return { kind: 'pact', pact: p, title: p.name, desc: p.desc, glyph: p.glyph, tag: '契约', color: '#FFB267', cls: 'pact', w: 1 };
        })
      : buildPool(S);
    S.cards = pickCards(pool, 3, Math.random);
    if (EK.ui && EK.ui.showLevelUp) EK.ui.showLevelUp(S.cards, { title: S.cardTitle, rerolls: S.rerollLeft });
    EK.audio.sfx('ui');
    return true;
  }

  /* ---------------- 终极技 ---------------- */

  function addCharge(st, v) {
    if (!st || st.ult.active) return;
    st.ult.charge = Math.min(cfg.ULT.need, st.ult.charge + v * st.ultGainMul);
  }

  function activateUlt() {
    if (!S || S.state !== 'play') return false;
    if (S.ult.charge < cfg.ULT.need || S.ult.active) return false;
    S.ult.charge = 0;
    S.ult.active = true;
    S.ult.t = S.ultDur;
    S.ult.pulseT = 0;
    S.flash = 0.45;
    EK.audio.sfx('ult');
    return true;
  }

  /* ---------------- 结算 ---------------- */

  function finalScore(st) {
    var sc = cfg.SCORE;
    return Math.floor((st.t * sc.perSec + st.kills * sc.perKill + st.level * sc.perLevel +
      st.bossKills * sc.perBoss + st.itemsGot * sc.perItem) * st.scoreMul);
  }

  function gameOver(st, won) {
    if (st.ended) return;
    st.ended = true;
    st.state = won ? 'win' : 'over';
    st.result = buildResult(st, won);
    EK.audio.sfx(won ? 'win' : 'over');
    if (EK.save) {
      var r = EK.save.recordRun(st.mode, {
        score: st.result.score, time: st.result.time, kills: st.kills,
        level: st.level, won: won
      });
      st.result.isBest = r.isBest;
      st.result.bestScore = r.best.score;
    }
    st.result.ec = cfg.ecGain(st.result.score, st.bossKills, won, st.crystal);
    if (st.result.ec > 0 && EK.save) EK.save.addEC(st.result.ec);
    if (EK.ui && EK.ui.showResults) EK.ui.showResults(st.result);
  }

  function buildResult(st, won) {
    return {
      mode: st.mode,
      won: !!won,
      score: finalScore(st),
      time: Math.floor(st.t),
      kills: st.kills,
      level: st.level,
      bossKills: st.bossKills,
      items: st.itemsGot,
      stars: cfg.star(st.t, won),
      grade: cfg.grade(finalScore(st)),
      ec: 0,
      isBest: false,
      bestScore: 0,
      cause: st.cause || (won ? '烬母已灭' : '余烬散尽')
    };
  }

  function quit() {
    if (!S) return;
    S.state = 'menu';
    S = null;
  }

  /* ---------------- 主更新 ---------------- */

  function update(dt) {
    if (!S) return;
    var st = S;

    if (st.state !== 'play') {
      EK.loot.updateFX(st, dt);
      if (st.shake) st.shake.update(dt);
      st.flash = Math.max(0, st.flash - dt);
      if (st.hitFlash > 0) st.hitFlash = Math.max(0, st.hitFlash - dt);
      return;
    }

    st.t += dt;

    /* 分区 */
    var z = cfg.zoneAt(st.t);
    if (z !== st.zone) {
      st.zone = z;
      st.flash = 0.45;
      if (EK.ui && EK.ui.toast) EK.ui.toast('第 ' + z + ' 区 · ' + cfg.zoneInfo(z).name);
    }

    /* 玩家移动 */
    var P = st.player;
    var dir = EK.input.dir();
    if (dir.x || dir.y) P.facing = Math.atan2(dir.y, dir.x);

    if (P.dashT > 0) {
      P.dashT -= dt;
      P.x += P.dashDX * cfg.DASH.speed * dt;
      P.y += P.dashDY * cfg.DASH.speed * dt;
    } else {
      P.x += dir.x * P.speed * dt;
      P.y += dir.y * P.speed * dt;
    }
    if (EK.input.peek('dash') && P.dashCD <= 0 && P.dashT <= 0) {
      var d = (dir.x || dir.y) ? dir : { x: Math.cos(P.facing), y: Math.sin(P.facing) };
      var n = U.norm(d.x, d.y);
      P.dashDX = n.x; P.dashDY = n.y;
      P.dashT = cfg.DASH.time;
      P.dashCD = cfg.DASH.cd;
      P.inv = Math.max(P.inv, cfg.DASH.iframe);
      EK.audio.sfx('dash');
      for (var pt = 0; pt < 6; pt++) {
        EK.loot.part(st, P.x, P.y, '#FFB267', 1);
      }
    }
    EK.input.consume('dash');

    /* 世界边界夹取（大场景位移空间） */
    var WW = cfg.WORLD.w, WH = cfg.WORLD.h, PAD = cfg.WORLD.pad;
    P.x = U.clamp(P.x, PAD, WW - PAD);
    P.y = U.clamp(P.y, PAD, WH - PAD);
    P.dashCD = Math.max(0, P.dashCD - dt);
    P.inv = Math.max(0, P.inv - dt);
    P.repCD = Math.max(0, (P.repCD || 0) - dt);
    if (P.regen > 0 && P.hp < P.maxHP) P.hp = Math.min(P.maxHP, P.hp + P.regen * dt);

    /* 相机平滑跟随 + 夹取（视口不越界） */
    var vw = g.innerWidth || 900, vh = g.innerHeight || 600;
    var tx = (WW <= vw) ? WW / 2 : U.clamp(P.x, vw / 2, WW - vw / 2);
    var ty = (WH <= vh) ? WH / 2 : U.clamp(P.y, vh / 2, WH - vh / 2);
    var k = 1 - Math.pow(0.001, dt);
    st.cam.x += (tx - st.cam.x) * k;
    st.cam.y += (ty - st.cam.y) * k;

    /* 终极技输入 */
    if (EK.input.peek('ult')) { activateUlt(); }
    EK.input.consume('ult');
    if (st.ult.active) {
      st.ult.t -= dt;
      st.ult.pulseT -= dt;
      if (st.ult.pulseT <= 0) {
        st.ult.pulseT = cfg.ULT.pulseCd;
        st.novas.push({
          x: P.x, y: P.y, r: 20, maxR: cfg.ULT.pulseR,
          dmg: cfg.ULT.pulseDmg * st.dmgMul, life: 0.4, hit: {}, knock: 30, delay: 0
        });
      }
      if (st.ult.t <= 0) { st.ult.active = false; st.ult.t = 0; }
    } else {
      addCharge(st, cfg.ULT.perSec * dt);
    }

    /* 生成导演 */
    st.spawnAcc += dt;
    var interval = cfg.spawnInterval(st.t) / Math.max(0.4, st.spawnMul);
    var batch = Math.max(1, Math.round(cfg.spawnBatch(st.t) * Math.min(2, st.spawnMul)));
    var weights = (st.stage && st.stage.enemies) || EK.data.zoneWeights[st.zone] || EK.data.zoneWeights[1];
    var guard = 0;
    while (st.spawnAcc >= interval && st.enemies.length < cfg.LIMITS.enemies && guard++ < 12) {
      st.spawnAcc -= interval;
      for (var b = 0; b < batch; b++) spawnEnemy(U.weighted(weights, st.rng));
    }

    /* 精英 */
    if (st.t >= st.nextElite) {
      spawnEnemy('elite');
      st.nextElite = st.t + (EK.data.elite.every[st.zone] || 60);
    }

    /* Boss */
    if (st.t >= nextBossAt(st) && st.bossIdx < 12) spawnBoss();

    /* 战斗 */
    EK.combat.tickPartner(st, dt);
    EK.combat.tickWeapons(st, dt);
    EK.combat.updateProjectiles(st, dt);
    EK.combat.updateNovas(st, dt);
    EK.combat.updateTurrets(st, dt);
    EK.combat.updateEnemies(st, dt);
    EK.combat.updateBullets(st, dt);

    /* 拾取与特效 */
    EK.loot.updateOrbs(st, dt);
    EK.loot.updateItems(st, dt);
    EK.loot.updateFX(st, dt);

    /* 计时类状态 */
    st.slowT = Math.max(0, st.slowT - dt);
    if (st.shake) st.shake.update(dt);
    st.flash = Math.max(0, st.flash - dt);
    st.hitFlash = Math.max(0, st.hitFlash - dt);
    st.downedT = Math.max(0, st.downedT - dt);

    /* 分数 */
    st.score = finalScore(st);

    /* 升级判定 */
    if (st.pendingLevels <= 0 && st.pendingPacts <= 0) {
      var guardLv = 0;
      while (st.xp >= st.xpNext && guardLv++ < 8) levelUp(st);
      if (st.pendingLevels > 0 || st.pendingPacts > 0) openCards();
    }

    /* 胜利判定（经典 / 每日） */
    if (st.mode !== 'endless' && st.bossKills >= 3) gameOver(st, true);

    /* HUD */
    hudAcc += dt;
    if (hudAcc >= 0.1) {
      hudAcc = 0;
      if (EK.hud && EK.hud.update) EK.hud.update(st);
    }
  }

  EK.run = {
    get S() { return S; },
    set S(v) { S = v; },
    newRun: newRun,
    start: start,
    update: update,
    quit: quit,
    spawnEnemy: spawnEnemy,
    spawnBoss: spawnBoss,
    gainXP: gainXP,
    levelUp: levelUp,
    openCards: openCards,
    buildPool: buildPool,
    chooseCard: chooseCard,
    reroll: reroll,
    activateUlt: activateUlt,
    addCharge: addCharge,
    hurtPlayer: hurtPlayer,
    revive: revive,
    gameOver: gameOver,
    finalScore: finalScore,
    nextBossAt: nextBossAt,
    pause: function () { if (S && S.state === 'play') { S.prevState = 'play'; S.state = 'pause'; } },
    resume: function () { if (S && S.state === 'pause') S.state = 'play'; },
    stats: function () { return S ? { t: S.t, kills: S.kills, level: S.level, score: S.score, bossKills: S.bossKills } : null; }
  };
})(typeof window !== 'undefined' ? window : this);
