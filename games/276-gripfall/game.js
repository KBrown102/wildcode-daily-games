/* 276-gripfall 《坠握》· game.js
 * 纯逻辑层：零 DOM、零 Canvas。Node 可直接 require 冒烟。
 * 导出 window.GripGame = { createGame, CFG }
 * 命名空间：GripGame
 */
(function (g) {
  'use strict';

  var CFG = {
    WALL_W: 380, MARGIN: 44, START_Y: 0,
    GRIP_MAX: 100, GRIP_DRAIN: 6.4, GRIP_DRAIN_GROW: 0.8,
    REACH: 172, REACH_FALL: 210, AIR_SPEED: 235, ROUTE_STEP: 40,
    IMPACT_BASE: 3.2, IMPACT_PER_DIST: 0.038,
    FALL_IMPACT_BASE: 7, FALL_IMPACT_PER_SPEED: 0.055,
    AUTOCATCH_R: 62, AUTOCATCH_PENALTY: 1.35, AIM_TOL: 130,
    GRAVITY: 1500, FALL_MAX: 1000,
    ARC: 16, SWING_SPEED: 340, SWING_MIN: 0.22, SWING_MAX: 0.44,
    GAP_MIN: 62, GAP_MAX: 104,
    LEDGE_EVERY: 1000, AHEAD: 1600, BEHIND: 1000,
    BRITTLE_DRAIN: 2.1, BRITTLE_FUSE: 1.3,
    CRYSTAL_P: 0.34, BIRD_FROM: 4000, BIRD_P: 0.06,
    BAG: 6, TIER_MAX: 6,
    MERGE_GAIN: [0, 0, 9, 16, 25, 36, 50],
    PURE_GAIN: 72, MERGE_CAP: 0.5, PURE_CAP: 2, LEDGE_HEAL: 0.65,
    FLOOR_DROP: 240, FALL_LIMIT: 1800,
    SLOWMO: 0.5, SLOWMO_TIME: 0.45,
    VIEW_H_CALM: 560, VIEW_H_TENSE: 380, VIEW_H_MIN: 330, VIEW_H_MAX: 800,
    CAMP_TIME: 1.9, IDLE_EGG: 4.0,
    VW: 224, VH: 384
  };

  var CAMP_LINES = [
    '歇一会儿。石头不会跑。',
    '风是从下边来的。',
    '你已经在云的上边了。',
    '手心有点汗，没关系的。',
    '往下看一眼，再往上抓。',
    '这段路，没有人催你。',
    '石头记得每一只握过它的手。',
    '再往上，风就更凉一点。'
  ];

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  // —— 生成 ——
  function pushHold(S, x, y, type, opt) {
    var h = {
      id: S.holdId++, x: x, y: y, w: 22, type: type,
      tier: 0, brittle: false, fuse: 0, broken: false, taken: false, born: S.t
    };
    if (type === 'ledge') h.w = 64;
    if (type === 'crystal') h.tier = opt && opt.tier || 1;
    if (opt && opt.brittle) { h.brittle = true; h.fuse = CFG.BRITTLE_FUSE; }
    S.holds.push(h);
    return h;
  }

  function genAhead(S) {
    var limit = S.player.y + CFG.AHEAD;
    var guard = 0;
    while (S.nextY < limit && guard++ < 300) {
      var y = S.nextY;
      var diff = clamp(y / 12000, 0, 1);
      var gap = lerp(CFG.GAP_MIN, CFG.GAP_MAX, diff);

      // 营地：用游标追踪，避免层距抖动导致整档错过
      if (S.nextLedge <= y + gap * 0.5) {
        var ly = S.nextLedge;
        var lx = clamp(S.refX + (S.rng() * 2 - 1) * 18, CFG.MARGIN + 20, CFG.WALL_W - CFG.MARGIN - 20);
        pushHold(S, lx, ly, 'ledge');
        S.nextLedge += CFG.LEDGE_EVERY;
        S.refX = clamp(S.refX + (S.rng() * 2 - 1) * CFG.ROUTE_STEP, CFG.MARGIN, CFG.WALL_W - CFG.MARGIN);
        S.nextY = Math.max(y + gap * 0.62, ly + gap * 0.62);
        continue;
      }

      // 路线走廊：岩点沿一条左右游走的路线生成，保证相邻层始终够得着
      var n = S.rng() < (0.80 - diff * 0.44) ? 2 : 1;
      var off1 = (S.rng() * 2 - 1) * 32;
      for (var i = 0; i < n; i++) {
        var off = i === 0 ? off1 : (off1 >= 0 ? -(20 + S.rng() * 14) : (20 + S.rng() * 14));
        var x = clamp(S.refX + off, CFG.MARGIN, CFG.WALL_W - CFG.MARGIN);
        if (y > CFG.BIRD_FROM && S.rng() < CFG.BIRD_P) { pushHold(S, x, y, 'bird'); continue; }
        if (S.rng() < CFG.CRYSTAL_P) {
          var tier = 1;
          if (S.rng() < clamp(y / 9000, 0, 0.6)) tier++;
          if (S.rng() < clamp((y - 4000) / 14000, 0, 0.35)) tier++;
          pushHold(S, x, y, 'crystal', { tier: clamp(tier, 1, 4) });
        } else {
          var brit = S.rng() < (0.04 + diff * 0.34) && y > 1200;
          pushHold(S, x, y, 'rock', { brittle: brit });
        }
      }
      S.refX = clamp(S.refX + (S.rng() * 2 - 1) * CFG.ROUTE_STEP, CFG.MARGIN, CFG.WALL_W - CFG.MARGIN);
      S.nextY = y + gap * (0.85 + S.rng() * 0.3);
    }
  }

  function prune(S) {
    var cut = S.player.y - CFG.BEHIND;
    if (S.holds.length && S.holds[0].y < cut) {
      var out = [];
      for (var i = 0; i < S.holds.length; i++) if (S.holds[i].y >= cut) out.push(S.holds[i]);
      S.holds = out;
    }
  }

  function getHold(S, id) {
    for (var i = 0; i < S.holds.length; i++) if (S.holds[i].id === id) return S.holds[i];
    return null;
  }

  // —— 背包 / 合成 ——
  function resolveMerge(S) {
    var guard = 0;
    while (guard++ < 24) {
      var a = -1, b = -1, i, j;
      for (i = 0; i < S.bag.length && a < 0; i++) {
        if (!S.bag[i]) continue;
        for (j = i + 1; j < S.bag.length; j++) {
          if (S.bag[j] === S.bag[i]) { a = i; b = j; break; }
        }
      }
      if (a < 0) break;
      var t = S.bag[a];
      S.bag[b] = 0;
      S.stats.merges++;
      if (t >= CFG.TIER_MAX) {
        S.bag[a] = 0;
        S.grip = Math.min(S.gripMax, S.grip + CFG.PURE_GAIN);
        S.gripMax += CFG.PURE_CAP;
        emit(S, { t: 'pure' });
      } else {
        S.bag[a] = t + 1;
        S.grip = Math.min(S.gripMax, S.grip + (CFG.MERGE_GAIN[t + 1] || 10));
        S.gripMax += CFG.MERGE_CAP;
        if (t + 1 > S.maxTier) S.maxTier = t + 1;
        emit(S, { t: 'merge', tier: t + 1, slot: a });
      }
    }
    // 左对齐压紧，背包始终好读
    var pack = [];
    for (var k = 0; k < S.bag.length; k++) if (S.bag[k]) pack.push(S.bag[k]);
    for (var m = 0; m < S.bag.length; m++) S.bag[m] = m < pack.length ? pack[m] : 0;
  }

  function pick(S, tier, x, y) {
    var i = S.bag.indexOf(0);
    if (i < 0) { emit(S, { t: 'bagfull' }); return false; }
    S.bag[i] = tier;
    S.stats.picks++;
    S.energy += tier * tier;
    if (tier > S.maxTier) S.maxTier = tier;
    emit(S, { t: 'pick', tier: tier, x: x, y: y, slot: i });
    resolveMerge(S);
    return true;
  }

  // —— 抓握 ——
  function swingImpact(d) { return CFG.IMPACT_BASE + d * CFG.IMPACT_PER_DIST; }
  function fallImpact(sp) { return CFG.FALL_IMPACT_BASE + sp * CFG.FALL_IMPACT_PER_SPEED; }

  function attach(S, h, quiet) {
    var P = S.player;
    P.mode = 'hang'; P.hold = h.id; P.x = h.x; P.y = h.y; P.vy = 0; P.vx = 0;
    S.stats.grabs++;
    S.banHold = 0;
    if (!quiet) emit(S, { t: 'grab', x: h.x, y: h.y, type: h.type });
    if (h.brittle) h.fuse = CFG.BRITTLE_FUSE;
    if (h.type === 'crystal' && !h.taken) { h.taken = true; pick(S, h.tier, h.x, h.y); }
    if (h.type === 'ledge' && !quiet) {
      S.grip = Math.min(S.gripMax, S.grip + S.gripMax * CFG.LEDGE_HEAL);
      S.camWide = CFG.CAMP_TIME;
      S.camp = { n: Math.round(h.y / CFG.LEDGE_EVERY), t: CFG.CAMP_TIME };
      emit(S, { t: 'ledge', y: h.y, n: Math.round(h.y / CFG.LEDGE_EVERY) });
    }
    if (h.type === 'bird') {
      S.grip = Math.min(S.gripMax, S.grip + 50);
      S.camWide = 2.4;
      if (!S.badges.wind) { S.badges.wind = true; emit(S, { t: 'egg', k: 'wind' }); }
      emit(S, { t: 'bird', x: h.x, y: h.y });
    }
    if (P.y > S.best) S.best = P.y;
  }

  function tryGrab(S, h, manual) {
    var P = S.player;
    var impact;
    if (P.mode === 'fall') {
      impact = fallImpact(Math.abs(P.vy)) * (manual ? 1 : CFG.AUTOCATCH_PENALTY);
    } else {
      impact = swingImpact(Math.hypot(h.x - P.x, h.y - P.y));
    }
    if (impact > S.grip) {
      emit(S, { t: 'slipfail', x: h.x, y: h.y });
      P.vy *= 0.86;
      return false;
    }
    S.grip -= impact;
    attach(S, h, false);
    return true;
  }

  function slip(S) {
    var P = S.player;
    if (P.mode === 'fall') return;
    S.banHold = P.hold;
    P.mode = 'fall'; P.hold = 0; P.vy = -20; P.vx = 0;
    S.fallFrom = P.y;
    S.slow = CFG.SLOWMO_TIME;
    S.stats.slips++;
    emit(S, { t: 'slip', x: P.x, y: P.y });
  }

  function commit(S, h) {
    var P = S.player;
    if (!h || h.broken) return false;
    if (P.mode === 'hang') {
      var d = Math.hypot(h.x - P.x, h.y - P.y);
      if (d > CFG.REACH) return false;
      P.mode = 'swing'; P.sx = P.x; P.sy = P.y; P.tx = h.x; P.ty = h.y; P.toId = h.id;
      P.st = 0; P.sdur = clamp(d / CFG.SWING_SPEED, CFG.SWING_MIN, CFG.SWING_MAX);
      P.face = h.x >= P.x ? 1 : -1;
      S.idleT = 0;
      return true;
    }
    if (P.mode === 'fall') {
      if (Math.hypot(h.x - P.x, h.y - P.y) > CFG.REACH_FALL) return false;
      return tryGrab(S, h, true);
    }
    return false;
  }

  // 指针选点：玩家可达 ∩ 离指针最近 ∩ 在容差内
  // 容差的意义：点远处＝主动取消（防止误触被强行荡出去），点近处＝容错吸附
  function pickByPointer(S, wx, wy) {
    var P = S.player;
    var reach = P.mode === 'fall' ? CFG.REACH_FALL : CFG.REACH;
    var best = null, bd = Infinity;
    for (var i = 0; i < S.holds.length; i++) {
      var h = S.holds[i];
      if (h.broken || h.id === P.hold) continue;
      if (Math.hypot(h.x - P.x, h.y - P.y) > reach) continue;
      var pd = Math.hypot(h.x - wx, h.y - wy);
      if (pd > CFG.AIM_TOL) continue;
      if (pd < bd) { bd = pd; best = h; }
    }
    return best;
  }

  // 键盘选点：dir 0=最优上方 -1=左 1=右
  function pickByDir(S, dir) {
    var P = S.player;
    var reach = P.mode === 'fall' ? CFG.REACH_FALL : CFG.REACH;
    var best = null, bs = -Infinity;
    for (var i = 0; i < S.holds.length; i++) {
      var h = S.holds[i];
      if (h.broken || h.id === P.hold) continue;
      var d = Math.hypot(h.x - P.x, h.y - P.y);
      if (d > reach) continue;
      var s;
      if (dir === 0) {
        if (P.mode === 'fall') {
          // 坠落中优先抓身下的岩点
          s = -Math.abs(h.y - (P.y - 46)) * 0.65 - d * 0.22 + (h.type === 'ledge' ? 26 : 0);
        } else {
          s = (h.y - P.y) * 1.0 - d * 0.22 + (h.type === 'crystal' ? 14 : 0) + (h.type === 'ledge' ? 20 : 0);
        }
      } else {
        var side = h.x - P.x;
        if (dir < 0 ? side > -12 : side < 12) continue;
        s = (h.y - P.y) * 0.5 - d * 0.3;
      }
      if (s > bs) { bs = s; best = h; }
    }
    return best;
  }

  // 坠落自动抢救：半径内最近的岩点（排除刚脱手的那块）
  function autoCatch(S) {
    var P = S.player;
    var best = null, bd = Infinity;
    for (var i = 0; i < S.holds.length; i++) {
      var h = S.holds[i];
      if (h.broken || h.id === S.banHold) continue;
      if (h.y > P.y + 24) continue;
      var d = Math.hypot(h.x - P.x, h.y - P.y);
      if (d > CFG.AUTOCATCH_R) continue;
      if (d < bd) { bd = d; best = h; }
    }
    return best;
  }

  function emit(S, e) { S.events.push(e); }

  function over(S, reason) {
    if (S.phase === 'over') return;
    S.phase = 'over';
    S.over = {
      reason: reason,
      height: Math.max(0, Math.round(S.best / 10)),
      merges: S.stats.merges,
      maxTier: S.maxTier,
      picks: S.stats.picks,
      slips: S.stats.slips,
      grabs: S.stats.grabs,
      time: Math.round(S.stats.time),
      energy: S.energy,
      badges: S.badges
    };
    emit(S, { t: 'over', reason: reason });
  }

  // —— 相机（「画框即情绪地理」：紧张→收紧，营地→拉开）——
  function tension(S) {
    var P = S.player;
    var low = 1 - clamp(S.grip / S.gripMax, 0, 1);
    var spd = P.mode === 'fall' ? clamp(-P.vy / 900, 0, 1) : 0;
    return clamp(low * 0.62 + spd * 0.55, 0, 1);
  }

  function updateCam(S, rdt) {
    var P = S.player, C = S.cam;
    var ten = tension(S);
    if (S.camWide > 0) { S.camWide -= rdt; ten = -0.85; }
    var th = CFG.VIEW_H_CALM + (CFG.VIEW_H_TENSE - CFG.VIEW_H_CALM) * ten;
    th = clamp(th, CFG.VIEW_H_MIN, CFG.VIEW_H_MAX);
    C.viewH += (th - C.viewH) * Math.min(1, rdt * 3.4);
    C.viewW = CFG.VW / (CFG.VH / C.viewH);

    var ty = P.y + C.viewH * 0.18;
    var half = C.viewW / 2;
    var tx = clamp(P.x, Math.min(half - 16, CFG.WALL_W / 2), Math.max(CFG.WALL_W - half + 16, CFG.WALL_W / 2));
    C.x += (tx - C.x) * Math.min(1, rdt * 5.2);
    C.y += (ty - C.y) * Math.min(1, rdt * 6.0);
    S.tension = tension(S);
  }

  // —— 主循环 ——
  function update(S, rdt) {
    rdt = Math.min(Math.max(rdt, 0), 0.05);
    if (S.phase !== 'play') { updateCam(S, rdt); return; }

    var dt = rdt;
    if (S.slow > 0) { S.slow -= rdt; dt = rdt * CFG.SLOWMO; }
    S.t += dt; S.stats.time += dt;
    if (S.camp) { S.camp.t -= rdt; if (S.camp.t <= 0) S.camp = null; }

    var P = S.player;

    if (P.mode === 'hang') {
      var h = getHold(S, P.hold);
      if (!h || h.broken) {
        if (h && h.broken) emit(S, { t: 'break', x: h.x, y: h.y });
        slip(S);
      } else {
        S.grip -= drainRate(S) * (h.brittle ? CFG.BRITTLE_DRAIN : 1) * dt;
        if (h.brittle) {
          h.fuse -= dt;
          if (h.fuse <= 0) { h.broken = true; emit(S, { t: 'break', x: h.x, y: h.y }); }
        }
        if (S.grip <= 0) { S.grip = 0; slip(S); }
        if (S.aiming) S.idleT = 0; else S.idleT += dt;
        if (S.idleT > CFG.IDLE_EGG && !S.badges.pause) {
          S.badges.pause = true; S.camWide = 2.8;
          emit(S, { t: 'egg', k: 'pause' });
        }
      }
    } else if (P.mode === 'swing') {
      P.st += dt / P.sdur;
      if (P.st >= 1) {
        P.st = 1;
        var th = getHold(S, P.toId);
        P.x = P.tx; P.y = P.ty;
        if (!th || th.broken) {
          slip(S);
        } else if (!tryGrab(S, th, true)) {
          // 荡到了但没抓住 = 滑手，同样进入坠落抢救
          P.hold = 0; slip(S); P.vy = -30;
        }
      } else {
        var e = P.st;
        P.x = lerp(P.sx, P.tx, e);
        P.y = lerp(P.sy, P.ty, e) + Math.sin(Math.PI * e) * CFG.ARC;
      }
    } else {
      P.vy -= CFG.GRAVITY * dt;
      if (-P.vy > CFG.FALL_MAX) P.vy = -CFG.FALL_MAX;
      // 坠落中的横向操控：拖到哪就往哪飘，这是「抢救」的操作空间
      var lo = CFG.MARGIN * 0.4, hi = CFG.WALL_W - CFG.MARGIN * 0.4;
      if (S.aiming) {
        var wantX = clamp(S.aim.x, lo, hi);
        var tvx = clamp((wantX - P.x) * 3.4, -CFG.AIR_SPEED, CFG.AIR_SPEED);
        P.vx += (tvx - P.vx) * Math.min(1, dt * 9);
      } else if (S.aimDir !== 0) {
        var tvx2 = S.aimDir * CFG.AIR_SPEED;
        P.vx += (tvx2 - P.vx) * Math.min(1, dt * 6);
      } else {
        P.vx *= Math.pow(0.05, dt);
      }
      P.y += P.vy * dt;
      P.x += P.vx * dt;
      if (P.x < lo) { P.x = lo; P.vx = 0; }
      if (P.x > hi) { P.x = hi; P.vx = 0; }
      var ac = autoCatch(S);
      if (ac) tryGrab(S, ac, false);
    }

    if (P.mode === 'hang' && P.y > S.best) S.best = P.y;
    if (P.y > S.best) S.best = P.y;

    S.floorY = Math.max(CFG.START_Y - CFG.FLOOR_DROP, S.best - CFG.FALL_LIMIT);
    if (P.y <= S.floorY) { P.y = S.floorY; over(S, 'floor'); }

    genAhead(S); prune(S);
    updateCam(S, rdt);
  }

  function drainRate(S) {
    return CFG.GRIP_DRAIN + (Math.max(0, S.best) / 1000) * CFG.GRIP_DRAIN_GROW;
  }

  function reset(S, seed) {
    S.seed = seed >>> 0;
    S.rng = mulberry32(S.seed);
    S.holds = []; S.holdId = 1; S.nextY = -900; S.nextLedge = 0;
    S.refX = CFG.WALL_W / 2; S.aimDir = 0;
    S.events.length = 0;
    S.phase = 'menu';
    S.t = 0;
    S.gripMax = CFG.GRIP_MAX + (S.gripBonus || 0);
    S.grip = S.gripMax;
    S.best = 0; S.energy = 0; S.maxTier = 0;
    S.bag = [0, 0, 0, 0, 0, 0];
    S.slow = 0; S.camWide = 0; S.camp = null; S.banHold = 0; S.idleT = 0;
    S.aim = { x: 0, y: 0 }; S.aiming = false; S.hoverId = 0;
    S.player = {
      x: CFG.WALL_W / 2, y: CFG.START_Y, vx: 0, vy: 0, mode: 'hang', hold: 0,
      sx: 0, sy: 0, tx: 0, ty: 0, st: 0, sdur: 1, toId: 0, face: 1
    };
    S.stats = { grabs: 0, slips: 0, picks: 0, merges: 0, time: 0 };
    S.badges = { pause: false, wind: false };
    S.over = null;
    S.tension = 0;
    S.floorY = CFG.START_Y - CFG.FLOOR_DROP;
    S.cam = { x: CFG.WALL_W / 2, y: CFG.START_Y + 100, viewW: CFG.VW / (CFG.VH / CFG.VIEW_H_CALM), viewH: CFG.VIEW_H_CALM };

    genAhead(S);
    // 起点营地：y=0 的 ledge
    var start = null, bd = Infinity;
    for (var i = 0; i < S.holds.length; i++) {
      var h = S.holds[i];
      if (h.type === 'ledge' && Math.abs(h.y) < bd) { bd = Math.abs(h.y); start = h; }
    }
    if (!start) start = pushHold(S, CFG.WALL_W / 2, CFG.START_Y, 'ledge');
    S.player.x = start.x; S.player.y = start.y;
    attach(S, start, true);
    S.cam.y = S.player.y + S.cam.viewH * 0.18;
    S.cam.x = CFG.WALL_W / 2;
    return S;
  }

  function createGame(opts) {
    opts = opts || {};
    var S = {
      gripBonus: opts.gripBonus || 0,
      events: [],
      CFG: CFG
    };
    reset(S, opts.seed !== undefined ? opts.seed : (Date.now() & 0x7fffffff));

    var API = {
      state: S,
      CFG: CFG,
      start: function () {
        if (S.phase === 'menu') S.phase = 'play';
        return S.phase === 'play';
      },
      restart: function (seed) { reset(S, seed !== undefined ? seed : (Date.now() & 0x7fffffff)); S.phase = 'play'; return true; },
      update: function (dt) { update(S, dt); return S; },
      pointerDown: function (wx, wy) {
        if (S.phase === 'menu') { S.phase = 'play'; return 'start'; }
        if (S.phase === 'over') return 'over';
        S.aiming = true; S.aim.x = wx; S.aim.y = wy;
        var h = pickByPointer(S, wx, wy);
        S.hoverId = h ? h.id : 0;
        return 'aim';
      },
      pointerMove: function (wx, wy) {
        if (!S.aiming) return null;
        S.aim.x = wx; S.aim.y = wy;
        var h = pickByPointer(S, wx, wy);
        S.hoverId = h ? h.id : 0;
        return h ? h.id : 0;
      },
      pointerUp: function (wx, wy) {
        if (!S.aiming) return false;
        S.aim.x = wx; S.aim.y = wy;
        var h = pickByPointer(S, wx, wy);
        S.aiming = false; S.hoverId = 0;
        return commit(S, h);
      },
      setAimDir: function (d) { S.aimDir = d < 0 ? -1 : (d > 0 ? 1 : 0); return S.aimDir; },
      cancelAim: function () { S.aiming = false; S.hoverId = 0; S.aimDir = 0; },
      keyGrab: function (dir) {
        if (S.phase === 'menu') { S.phase = 'play'; return 'start'; }
        if (S.phase === 'over') return 'over';
        return commit(S, pickByDir(S, dir || 0));
      },
      over: function () { over(S, 'quit'); },
      get reach() { return S.player.mode === 'fall' ? CFG.REACH_FALL : CFG.REACH; },
      _: {
        CFG: CFG, pick: pick, resolveMerge: resolveMerge, slip: slip,
        tryGrab: tryGrab, commit: commit, pickByPointer: pickByPointer,
        pickByDir: pickByDir, getHold: getHold, tension: tension, drainRate: drainRate,
        CAMP_LINES: CAMP_LINES, attach: attach
      }
    };
    return API;
  }

  g.GripGame = { createGame: createGame, CFG: CFG, CAMP_LINES: CAMP_LINES };
})(typeof globalThis !== 'undefined' ? globalThis : this);
