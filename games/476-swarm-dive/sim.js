/* 476 蜂阵 · Swarm Dive — 纯逻辑内核（UMD：Node 直测 / 浏览器挂 window.SwarmSim）
   固定步长 1/120s，所有随机走 seeded RNG：同 seed 同输入 = 同结果。
   经典固定编队俯冲射击：编队左右摆荡 → 敌机随机离队俯冲（弧线追人）→ 打空编队进下一波。
   核心循环：陪练（pressure 随表现上下调俯冲频率/弹速/同时在空俯冲数）+ 充电宝（击落旗蜂/蜂后掉护盾电池，存最多 2 枚挡一击）。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SwarmSim = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var W = 480, H = 720;
  var PLAYER_Y = 640;
  var P_HALF_W = 15, P_HALF_H = 12;
  var SHOT_SPEED = 680, SHOT_CD = 0.24, MAX_PBULLETS = 2;
  var MOVE_SPEED = 330, FOLLOW_SPEED = 640;
  var STEP = 1 / 120;

  var FORM = { cols: 8, dx: 48, dy: 40, topY: 196, swayAmp: 46, swaySpeed: 0.9 };

  var BUNKER_Y = 552;
  var BUNKER_CENTERS = [92, 240, 388];
  var B_CELL = 6, B_COLS = 9, B_ROWS = 6;
  var B_SHAPE = [
    '..#####..',
    '.#######.',
    '#########',
    '#########',
    '###...###',
    '##.....##'
  ];

  var TYPES = {
    drone:    { hp: 1, score: 10,  halfW: 12, halfH: 10, fireCd: 2.4, weight: 1.0, color: '#ffd24a' },
    soldier:  { hp: 1, score: 20,  halfW: 12, halfH: 10, fireCd: 1.2, weight: 1.7, color: '#ff5fa8' },
    escort:   { hp: 1, score: 30,  halfW: 12, halfH: 10, fireCd: 1.0, weight: 0.7, color: '#ff8a3d' },
    flagship: { hp: 3, score: 100, halfW: 18, halfH: 12, fireCd: 1.1, weight: 0.45, color: '#ffe066' }
  };
  var QUEEN_HALF_W = 23, QUEEN_HALF_H = 15;
  var MAX_CHAIN = 20, CHAIN_WINDOW = 2.3;

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function rngFrom(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function chainMult(chain) { return 1 + Math.min(Math.max(0, chain - 1), 12) * 0.1; }

  function emit(w, k) { if (w.events.length < 64) w.events.push(k); }

  function addFloat(w, x, y, k, vars, color) {
    w.floats.push({ x: x, y: y, k: k, vars: vars || null, life: 0.9, max: 0.9, color: color || '#fff6c9' });
  }

  function burst(w, x, y, color, n) {
    for (var i = 0; i < n; i++) {
      var a = w.rng() * Math.PI * 2, sp = 40 + w.rng() * 190;
      w.particles.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30,
        life: 0.28 + w.rng() * 0.34, max: 0.62, color: color, size: w.rng() < 0.45 ? 3 : 2
      });
    }
  }

  function makeBunker(cx) {
    var cells = new Uint8Array(B_COLS * B_ROWS);
    for (var r = 0; r < B_ROWS; r++) for (var c = 0; c < B_COLS; c++) {
      cells[r * B_COLS + c] = B_SHAPE[r][c] === '#' ? 1 : 0;
    }
    return { x: cx - (B_COLS * B_CELL) / 2, y: BUNKER_Y, cols: B_COLS, rows: B_ROWS, cell: B_CELL, cells: cells };
  }

  function bunkerCellsLeft(b) {
    var n = 0;
    for (var i = 0; i < b.cells.length; i++) if (b.cells[i]) n++;
    return n;
  }

  function createWorld(seed) {
    var w = {
      rng: rngFrom(seed == null ? 476 : seed),
      t: 0, state: 'ready', wave: 0, rows: 2, topY: FORM.topY,
      score: 0, chain: 0, chainT: 0, lives: 3, shields: 0,
      pressure: 0.3,
      player: { x: W / 2, y: PLAYER_Y, invuln: 0, shotCd: 0, flash: 0 },
      input: { firing: false, left: false, right: false, targetX: null },
      enemies: [], bullets: [], ebullets: [], pickups: [], particles: [], floats: [],
      bunkers: [], queen: null,
      diveTimer: 2.2, waveTimer: 0, clearT: 0, shake: 0, overT: 0,
      stats: { kills: 0, dives: 0, shots: 0, bestChain: 0, wavesCleared: 0 },
      killsByType: {}, events: []
    };
    w.bunkers = BUNKER_CENTERS.map(makeBunker);
    return w;
  }

  /* ---------- 编队 ---------- */
  function formSway(w) { return Math.sin(w.t * FORM.swaySpeed) * FORM.swayAmp; }
  function slotX(w, e) { return W / 2 + (e.col - (FORM.cols - 1) / 2) * FORM.dx + formSway(w); }
  function slotY(w, e) { return w.topY + e.row * FORM.dy; }

  function updateFormation(w) {
    for (var i = 0; i < w.enemies.length; i++) {
      var e = w.enemies[i];
      if (e.alive && e.state === 'formation') { e.x = slotX(w, e); e.y = slotY(w, e); }
    }
  }

  function waveRows(n) { return Math.min(2 + Math.floor((n - 1) / 3), 5); }

  function startWave(w, n) {
    w.wave = n;
    w.state = 'playing';
    w.waveTimer = 1.4;
    w.rows = waveRows(n);
    w.topY = FORM.topY + (5 - w.rows) * 10;
    w.enemies = [];
    w.bullets = []; w.ebullets = []; w.pickups = [];
    w.queen = null;
    w.clearT = 0;
    for (var r = 0; r < w.rows; r++) {
      for (var c = 0; c < FORM.cols; c++) {
        var type = (r % 2 === 0) ? 'drone' : 'soldier';
        if (r === 0 && c === 3) type = 'flagship';
        else if (r === 0 && (c === 2 || c === 4)) type = 'escort';
        w.enemies.push({
          type: type, row: r, col: c, x: 0, y: 0,
          hp: TYPES[type].hp, maxHp: TYPES[type].hp,
          state: 'formation', diveT: 0, divePhase: 0, fireT: 1, alive: true, flash: 0
        });
      }
    }
    updateFormation(w);
    if (n % 3 === 0) {
      var hp = 8 + 2 * Math.floor(n / 3);
      w.queen = { x: W / 2, y: 150, hp: hp, maxHp: hp, fireT: 2.0, flash: 0, t: 0, alive: true };
    }
    w.diveTimer = Math.max(0.7, 2.0 - w.pressure * 0.8 - n * 0.05);
  }

  function startRun(w) {
    w.score = 0; w.chain = 0; w.chainT = 0; w.lives = 3; w.shields = 0;
    w.pressure = 0.3; w.t = 0; w.shake = 0;
    w.stats = { kills: 0, dives: 0, shots: 0, bestChain: 0, wavesCleared: 0 };
    w.killsByType = {}; w.particles = []; w.floats = []; w.pickups = [];
    w.bullets = []; w.ebullets = []; w.events = [];
    w.player.x = W / 2; w.player.invuln = 0; w.player.shotCd = 0; w.player.flash = 0;
    w.input.targetX = null; w.input.firing = false; w.input.left = false; w.input.right = false;
    w.bunkers = BUNKER_CENTERS.map(makeBunker);
    startWave(w, 1);
  }

  /* ---------- 俯冲 ---------- */
  function diveInterval(w) {
    var base = Math.max(0.5, 2.15 - w.pressure * 1.05 - w.wave * 0.05);
    return base * (0.75 + w.rng() * 0.5);
  }

  function maxDivers(w) { return 2 + Math.floor(w.pressure * 1.6) + (w.wave >= 4 ? 1 : 0); }

  function pickDiver(w) {
    var pool = [], i, e;
    for (i = 0; i < w.enemies.length; i++) { e = w.enemies[i]; if (e.alive && e.state === 'formation') pool.push(e); }
    if (!pool.length) return null;
    var diving = 0;
    for (i = 0; i < w.enemies.length; i++) if (w.enemies[i].alive && w.enemies[i].state === 'dive') diving++;
    if (diving >= maxDivers(w)) return null;
    var total = 0;
    for (i = 0; i < pool.length; i++) total += TYPES[pool[i].type].weight;
    var r = w.rng() * total;
    for (i = 0; i < pool.length; i++) { r -= TYPES[pool[i].type].weight; if (r <= 0) return pool[i]; }
    return pool[pool.length - 1];
  }

  function startDive(w, e) {
    e.state = 'dive';
    e.diveT = 0;
    e.divePhase = w.rng() * Math.PI * 2;
    e.fireT = 0.45 + w.rng() * 0.5;
    w.stats.dives++;
  }

  function fireAimed(w, x, y, speed) {
    var p = w.player;
    var dx = p.x - x, dy = p.y - y;
    var d = Math.hypot(dx, dy) || 1;
    w.ebullets.push({ x: x, y: y + 10, vx: dx / d * speed, vy: dy / d * speed });
  }

  function stepDive(w, dt) {
    var p = w.player;
    var baseVy = 128 + w.wave * 7 + w.pressure * 55;
    for (var i = 0; i < w.enemies.length; i++) {
      var e = w.enemies[i];
      if (!e.alive) continue;
      if (e.state === 'dive') {
        e.diveT += dt;
        var pullX = clamp((p.x - e.x) * 1.4, -150, 150);
        var weave = Math.sin(e.diveT * 5.4 + e.divePhase) * (70 + 30 * w.pressure);
        var vx = pullX + weave;
        var vy = Math.min(360, baseVy + e.diveT * 150);
        e.x += vx * dt; e.y += vy * dt;
        e.x = clamp(e.x, 14, W - 14);
        e.fireT -= dt;
        if (e.fireT <= 0) {
          var t = TYPES[e.type];
          e.fireT = (t.fireCd || 2) * (0.8 + w.rng() * 0.4);
          if (e.type !== 'drone' || w.rng() < 0.5) fireAimed(w, e.x, e.y, 175 + w.wave * 6 + w.pressure * 40);
        }
        if (e.y > H + 24) {
          e.state = 'return';
          e.x = clamp(slotX(w, e), 24, W - 24);
          e.y = -24;
        }
      } else if (e.state === 'return') {
        var tx = slotX(w, e), ty = slotY(w, e);
        var dx = tx - e.x, dy = ty - e.y;
        var d = Math.hypot(dx, dy);
        var sp = 300 * dt;
        if (d <= sp + 2) { e.x = tx; e.y = ty; e.state = 'formation'; }
        else { e.x += dx / d * sp; e.y += dy / d * sp; }
      }
    }
  }

  /* ---------- 蜂后（每三波） ---------- */
  function stepQueen(w, dt) {
    var q = w.queen;
    if (!q || !q.alive) return;
    q.t += dt;
    q.x = W / 2 + Math.sin(q.t * 0.8) * 130;
    if (q.flash > 0) q.flash = Math.max(0, q.flash - dt);
    q.fireT -= dt;
    if (q.fireT <= 0) {
      q.fireT = Math.max(1.1, 2.0 - w.pressure * 0.5);
      var p = w.player;
      var base = Math.atan2(p.y - q.y, p.x - q.x);
      var sp = 165 + w.wave * 5;
      var spread = [-0.3, 0, 0.3];
      for (var i = 0; i < spread.length; i++) {
        var a = base + spread[i];
        w.ebullets.push({ x: q.x, y: q.y + 18, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp });
      }
      emit(w, 'qfire');
    }
  }

  /* ---------- 玩家 ---------- */
  function countPB(w) { return w.bullets.length; }

  function stepPlayer(w, dt) {
    var p = w.player, inp = w.input;
    if (inp.targetX != null) {
      var d = inp.targetX - p.x, cap = FOLLOW_SPEED * dt;
      p.x += clamp(d, -cap, cap);
    }
    if (inp.left) p.x -= MOVE_SPEED * dt;
    if (inp.right) p.x += MOVE_SPEED * dt;
    p.x = clamp(p.x, 18, W - 18);
    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    if (p.flash > 0) p.flash = Math.max(0, p.flash - dt);
    p.shotCd -= dt;
    if (p.shotCd < 0) p.shotCd = 0;
    if (inp.firing && p.shotCd <= 0 && countPB(w) < MAX_PBULLETS) {
      w.bullets.push({ x: p.x, y: p.y - 20, vy: -SHOT_SPEED });
      p.shotCd = SHOT_CD;
      w.stats.shots++;
      emit(w, 'shoot');
    }
  }

  /* ---------- 掩体 ---------- */
  function bunkerCellAt(w, x, y) {
    for (var i = 0; i < w.bunkers.length; i++) {
      var b = w.bunkers[i];
      var c = Math.floor((x - b.x) / b.cell), r = Math.floor((y - b.y) / b.cell);
      if (c >= 0 && c < b.cols && r >= 0 && r < b.rows && b.cells[r * b.cols + c]) return { b: b, c: c, r: r };
    }
    return null;
  }

  function damageBunker(w, hit, radius) {
    var b = hit.b;
    for (var dr = -radius; dr <= radius; dr++) {
      for (var dc = -radius; dc <= radius; dc++) {
        if (Math.abs(dr) + Math.abs(dc) > radius) continue;
        var c = hit.c + dc, r = hit.r + dr;
        if (c < 0 || c >= b.cols || r < 0 || r >= b.rows) continue;
        var k = r * b.cols + c;
        if (!b.cells[k]) continue;
        if ((dr === 0 && dc === 0) || w.rng() < 0.7) b.cells[k] = 0;
      }
    }
  }

  /* ---------- 受击与计分 ---------- */
  function hurtPlayer(w) {
    var p = w.player;
    if (p.invuln > 0 || w.state !== 'playing') return;
    w.chain = 0; w.chainT = 0;
    w.shake = 0.4;
    w.pressure = Math.max(0.12, w.pressure - 0.2);
    if (w.shields > 0) {
      w.shields--; p.invuln = 1.5; p.flash = 0.35;
      burst(w, p.x, p.y, '#5fe3ff', 14);
      addFloat(w, p.x, p.y - 34, 'shieldBreak', null, '#5fe3ff');
      emit(w, 'shield');
    } else {
      w.lives--; p.invuln = 2.2; p.flash = 0.45;
      burst(w, p.x, p.y, '#5fe3ff', 18);
      burst(w, p.x, p.y, '#fff6c9', 10);
      emit(w, 'hit');
      if (w.lives <= 0) {
        w.lives = 0; w.state = 'over'; w.overT = 0;
        w.ebullets.length = 0;
        emit(w, 'over');
      }
    }
  }

  function hitEnemy(w, e, dmg, bx, by) {
    e.hp -= dmg; e.flash = 0.12;
    if (e.hp > 0) { burst(w, bx, by, '#fff6c9', 3); emit(w, 'tick'); return; }
    e.alive = false;
    killEnemy(w, e);
  }

  function killEnemy(w, e) {
    var t = TYPES[e.type];
    w.chain = Math.min(MAX_CHAIN, w.chain + 1); w.chainT = CHAIN_WINDOW;
    if (w.chain > w.stats.bestChain) w.stats.bestChain = w.chain;
    var mult = chainMult(w.chain);
    var pts = t.score;
    if (e.type === 'flagship') {
      var esc = 0;
      for (var i = 0; i < w.enemies.length; i++) if (w.enemies[i].alive && w.enemies[i].type === 'escort') esc++;
      pts *= esc >= 2 ? 3 : esc === 1 ? 2 : 1;
    }
    pts = Math.round(pts * mult);
    w.score += pts;
    w.pressure = Math.min(1, w.pressure + 0.016);
    w.stats.kills++;
    w.killsByType[e.type] = (w.killsByType[e.type] || 0) + 1;
    burst(w, e.x, e.y, t.color, 12);
    addFloat(w, e.x, e.y - 10, 'pts', { n: pts }, '#fff6c9');
    if (e.type === 'flagship') {
      w.pickups.push({ x: e.x, y: e.y, vy: 76, t: 0 });
      emit(w, 'flag');
    } else emit(w, 'kill');
  }

  function hitQueen(w, q, dmg, bx, by) {
    q.hp -= dmg; q.flash = 0.12;
    if (q.hp > 0) { burst(w, bx, by, '#fff6c9', 3); emit(w, 'tick'); return; }
    q.alive = false;
    w.chain = Math.min(MAX_CHAIN, w.chain + 1); w.chainT = CHAIN_WINDOW;
    if (w.chain > w.stats.bestChain) w.stats.bestChain = w.chain;
    var pts = Math.round(500 * chainMult(w.chain));
    w.score += pts;
    w.pressure = Math.min(1, w.pressure + 0.05);
    w.stats.kills++;
    w.killsByType.queen = (w.killsByType.queen || 0) + 1;
    burst(w, q.x, q.y, '#c86bff', 26);
    burst(w, q.x, q.y, '#ffd24a', 14);
    addFloat(w, q.x, q.y - 12, 'pts', { n: pts }, '#fff6c9');
    w.pickups.push({ x: q.x - 18, y: q.y, vy: 70, t: 0 });
    w.pickups.push({ x: q.x + 18, y: q.y, vy: 70, t: 0 });
    w.shake = 0.45;
    emit(w, 'queen');
  }

  /* ---------- 子弹 / 拾取 / 碰撞 ---------- */
  function stepBullets(w, dt) {
    var i, k, b, e, t, hb, hit;
    // 玩家子弹
    for (i = w.bullets.length - 1; i >= 0; i--) {
      b = w.bullets[i];
      b.y += b.vy * dt;
      if (b.y < -14) { w.bullets.splice(i, 1); continue; }
      hb = bunkerCellAt(w, b.x, b.y);
      if (hb) { damageBunker(w, hb, 1); burst(w, b.x, b.y, '#5fe38a', 3); w.bullets.splice(i, 1); continue; }
      hit = false;
      for (k = 0; k < w.enemies.length; k++) {
        e = w.enemies[k];
        if (!e.alive) continue;
        t = TYPES[e.type];
        if (Math.abs(b.x - e.x) <= t.halfW + 3 && Math.abs(b.y - e.y) <= t.halfH + 5) {
          hitEnemy(w, e, 1, b.x, b.y); hit = true; break;
        }
      }
      if (hit) { w.bullets.splice(i, 1); continue; }
      if (w.queen && w.queen.alive && Math.abs(b.x - w.queen.x) <= QUEEN_HALF_W + 3 && Math.abs(b.y - w.queen.y) <= QUEEN_HALF_H + 5) {
        hitQueen(w, w.queen, 1, b.x, b.y);
        w.bullets.splice(i, 1); continue;
      }
    }
    // 敌弹
    for (i = w.ebullets.length - 1; i >= 0; i--) {
      b = w.ebullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.y > H + 16 || b.y < -24 || b.x < -16 || b.x > W + 16) { w.ebullets.splice(i, 1); continue; }
      hb = bunkerCellAt(w, b.x, b.y);
      if (hb) { damageBunker(w, hb, 1); burst(w, b.x, b.y, '#5fe38a', 4); w.ebullets.splice(i, 1); continue; }
      if (w.player.invuln <= 0 && Math.abs(b.x - w.player.x) <= P_HALF_W && Math.abs(b.y - w.player.y) <= P_HALF_H + 2) {
        w.ebullets.splice(i, 1); hurtPlayer(w);
        if (w.state !== 'playing') break;
        continue;
      }
    }
  }

  function stepPickups(w, dt) {
    var p = w.player;
    for (var i = w.pickups.length - 1; i >= 0; i--) {
      var k = w.pickups[i];
      k.t += dt; k.y += k.vy * dt;
      if (k.vy < 120) k.vy += 20 * dt;
      if (k.y > H + 16) { w.pickups.splice(i, 1); continue; }
      if (Math.abs(k.x - p.x) < 22 && Math.abs(k.y - p.y) < 22) {
        w.pickups.splice(i, 1);
        if (w.shields < 2) { w.shields++; addFloat(w, p.x, p.y - 26, 'shieldGain', null, '#5fe3ff'); emit(w, 'pick'); }
        else { w.score += 50; addFloat(w, p.x, p.y - 26, 'pts', { n: 50 }, '#5fe3ff'); emit(w, 'pick'); }
      }
    }
  }

  function stepRam(w) {
    var p = w.player;
    if (p.invuln > 0) return;
    for (var i = 0; i < w.enemies.length; i++) {
      var e = w.enemies[i];
      if (!e.alive || e.state !== 'dive') continue;
      var t = TYPES[e.type];
      if (Math.abs(e.x - p.x) < P_HALF_W + t.halfW - 4 && Math.abs(e.y - p.y) < P_HALF_H + t.halfH - 2) {
        e.alive = false;
        burst(w, e.x, e.y, t.color, 14);
        emit(w, 'ram');
        hurtPlayer(w);
        break;
      }
    }
  }

  function stepFx(w, dt) {
    var i, p;
    for (i = w.particles.length - 1; i >= 0; i--) {
      p = w.particles[i];
      p.life -= dt;
      if (p.life <= 0) { w.particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 240 * dt; p.vx *= 0.98;
    }
    for (i = w.floats.length - 1; i >= 0; i--) {
      var f = w.floats[i];
      f.life -= dt; f.y -= 34 * dt;
      if (f.life <= 0) w.floats.splice(i, 1);
    }
    for (i = 0; i < w.enemies.length; i++) if (w.enemies[i].flash > 0) w.enemies[i].flash = Math.max(0, w.enemies[i].flash - dt);
    var dead = false;
    for (i = 0; i < w.enemies.length; i++) if (!w.enemies[i].alive) { dead = true; break; }
    if (dead) {
      var keep = [];
      for (i = 0; i < w.enemies.length; i++) if (w.enemies[i].alive) keep.push(w.enemies[i]);
      w.enemies = keep;
    }
  }

  function checkWave(w) {
    if (w.state !== 'playing' || w.waveTimer > 0) return;
    for (var i = 0; i < w.enemies.length; i++) if (w.enemies[i].alive) return;
    if (w.queen && w.queen.alive) return;
    var bonus = 100 * w.wave;
    w.score += bonus;
    w.stats.wavesCleared = w.wave;
    w.pressure = Math.min(1, w.pressure + 0.06);
    w.state = 'waveclear'; w.clearT = 1.6;
    w.bullets.length = 0; w.ebullets.length = 0;
    addFloat(w, W / 2, 330, 'clear', { n: bonus }, '#ffe066');
    emit(w, 'clear');
  }

  function step(w, dt) {
    if (w.state === 'ready') return;
    w.t += dt;
    if (w.state === 'over') { stepFx(w, dt); return; }
    if (w.state === 'waveclear') {
      stepFx(w, dt);
      w.clearT -= dt;
      if (w.clearT <= 0) startWave(w, w.wave + 1);
      return;
    }
    if (w.waveTimer > 0) w.waveTimer -= dt;
    if (w.shake > 0) w.shake = Math.max(0, w.shake - dt);
    if (w.chainT > 0) { w.chainT -= dt; if (w.chainT <= 0) w.chain = 0; }

    stepPlayer(w, dt);
    updateFormation(w);

    w.diveTimer -= dt;
    if (w.diveTimer <= 0) {
      w.diveTimer = diveInterval(w);
      var cand = pickDiver(w);
      if (cand) startDive(w, cand);
    }
    stepDive(w, dt);
    stepQueen(w, dt);
    stepBullets(w, dt);
    stepPickups(w, dt);
    stepRam(w);
    stepFx(w, dt);
    checkWave(w);
  }

  return {
    W: W, H: H, STEP: STEP, PLAYER_Y: PLAYER_Y, P_HALF_W: P_HALF_W, P_HALF_H: P_HALF_H,
    SHOT_CD: SHOT_CD, MAX_PBULLETS: MAX_PBULLETS, MAX_CHAIN: MAX_CHAIN, CHAIN_WINDOW: CHAIN_WINDOW,
    FORM: FORM, BUNKER_Y: BUNKER_Y, BUNKER_CENTERS: BUNKER_CENTERS, B_CELL: B_CELL, B_COLS: B_COLS, B_ROWS: B_ROWS,
    TYPES: TYPES, QUEEN_HALF_W: QUEEN_HALF_W, QUEEN_HALF_H: QUEEN_HALF_H,
    createWorld: createWorld, startRun: startRun, startWave: startWave, step: step,
    startDive: startDive, pickDiver: pickDiver, diveInterval: diveInterval, maxDivers: maxDivers,
    chainMult: chainMult, bunkerCellsLeft: bunkerCellsLeft,
    formSway: formSway, slotX: slotX, slotY: slotY
  };
});
