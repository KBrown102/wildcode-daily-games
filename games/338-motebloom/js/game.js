/*
 * 338-motebloom · 拾光 · 一脉生
 * 纯逻辑层（零 DOM / 零 Canvas）：可在 Node 直接 require 跑冒烟，也可在浏览器挂 window.Game338。
 *
 * 玩法：移动光皿接住飘过的光尘攒「生机」，连击增益、金尘更高；
 *       生机跨 6 阶阈值即「绽放」，中央种子由青灰渐变为朱柿暖花；攒满即完全绽放（通关）。
 * 设计铁律：计分/通关全部来自「主动接取」=> 不操作(no-op)光皿停在中央，几乎接不到光尘，恒弱。
 */
(function (global) {
  'use strict';

  // 6 阶成长的能量阈值（index = 阶，stage 0=种子，stage 6=完全绽放）
  var STAGE_ENERGY = [0, 45, 105, 185, 285, 405, 545];
  var FINAL_ENERGY = STAGE_ENERGY[6]; // 545
  var PAR3 = 64;  // <=64 光尘 => 3 星（高效通关）
  var PAR2 = 80;  // <=80 光尘 => 2 星
  var VESSEL_R = 28;
  var MAX_DT = 0.05;

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function create(opts) {
    opts = opts || {};
    var W = opts.W || 820, H = opts.H || 560;
    var seed = (opts.seed != null) ? opts.seed : 12345;
    var s = {
      W: W, H: H, t: 0,
      over: false, won: false, stage: 0,
      energy: 0,
      motes: [],
      vessel: { x: W / 2, y: H / 2 },
      input: { x: W / 2, y: H / 2, active: false },
      aiTarget: null,
      caught: 0, goldCaught: 0,
      combo: 0, comboTimer: 0,
      spawnAcc: 0, nextId: 1,
      fx: [], rng: mulberry32(seed),
      best: opts.best || 0,
      par3: PAR3, par2: PAR2,
      finalEnergy: FINAL_ENERGY,
      stars: 0
    };
    return s;
  }

  function spawnMote(s) {
    var W = s.W, H = s.H, rng = s.rng;
    var edge = Math.floor(rng() * 4);
    var x, y;
    if (edge === 0) { x = 30 + rng() * (W - 60); y = -18; }
    else if (edge === 1) { x = W + 18; y = 30 + rng() * (H - 60); }
    else if (edge === 2) { x = 30 + rng() * (W - 60); y = H + 18; }
    else { x = -18; y = 30 + rng() * (H - 60); }
    // 入场方向：朝场内、带随机角，之后靠软墙反弹在场上徘徊。
    // 没有固定「交叉路口」=> 静止守点接不到几颗，必须主动追（保证不操作恒弱）。
    var speed = 42 + rng() * 44;
    var ang;
    if (edge === 0) ang = Math.PI / 2 + (rng() * 2 - 1) * 1.15;
    else if (edge === 1) ang = Math.PI + (rng() * 2 - 1) * 1.15;
    else if (edge === 2) ang = -Math.PI / 2 + (rng() * 2 - 1) * 1.15;
    else ang = (rng() * 2 - 1) * 1.15;
    var gold = rng() < 0.13;
    var maxLife = 7 + rng() * 4;
    s.motes.push({
      id: s.nextId++, x: x, y: y,
      vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
      r: gold ? 9 : 6.5,
      val: gold ? 15 : 6,
      gold: gold, life: maxLife, maxLife: maxLife,
      caught: false, wob: rng() * 6.28
    });
  }

  function step(s, dt, input) {
    if (s.over) return;
    if (!(dt >= 0)) dt = 0;
    if (dt > MAX_DT) dt = MAX_DT;
    if (input) {
      if (input.x != null) s.input.x = input.x;
      if (input.y != null) s.input.y = input.y;
      if (input.active !== undefined) s.input.active = input.active;
    }
    s.t += dt;

    // 光皿朝目标移动（限速）
    var v = s.vessel, tx = s.input.x, ty = s.input.y;
    var dx = tx - v.x, dy = ty - v.y, d = Math.hypot(dx, dy);
    var sp = 720 * dt;
    if (d > sp) { v.x += dx / d * sp; v.y += dy / d * sp; }
    else { v.x = tx; v.y = ty; }

    // 生成：间隔随时间收紧
    var interval = Math.max(0.42, 0.85 - s.t * 0.009);
    s.spawnAcc += dt;
    while (s.spawnAcc >= interval) {
      s.spawnAcc -= interval;
      spawnMote(s);
      if (s.rng() < 0.35) spawnMote(s);
    }

    // 光尘漂移 + 软墙反弹（在场上徘徊）+ 寿命
    for (var i = 0; i < s.motes.length; i++) {
      var m = s.motes[i];
      m.wob += dt * 1.4;
      m.x += (m.vx + Math.cos(m.wob) * 6) * dt;
      m.y += (m.vy + Math.sin(m.wob) * 6) * dt;
      if (m.x < 8) { m.x = 8; m.vx = Math.abs(m.vx); }
      else if (m.x > s.W - 8) { m.x = s.W - 8; m.vx = -Math.abs(m.vx); }
      if (m.y < 8) { m.y = 8; m.vy = Math.abs(m.vy); }
      else if (m.y > s.H - 8) { m.y = s.H - 8; m.vy = -Math.abs(m.vy); }
      m.life -= dt;
    }

    // 接取
    for (var j = 0; j < s.motes.length; j++) {
      var mm = s.motes[j];
      if (mm.caught) continue;
      var ex = mm.x - v.x, ey = mm.y - v.y;
      var rr = VESSEL_R + mm.r;
      if (ex * ex + ey * ey < rr * rr) {
        mm.caught = true;
        s.caught++;
        if (mm.gold) s.goldCaught++;
        s.combo = s.comboTimer > 0 ? s.combo + 1 : 1;
        s.comboTimer = 1.3;
        var bonus = 1 + Math.min(s.combo - 1, 10) * 0.05; // 最高 +50%
        s.energy += mm.val * bonus;
        s.fx.push({ type: 'catch', x: mm.x, y: mm.y, gold: mm.gold, combo: s.combo });
      }
    }

    // 移除被接 / 消亡 / 飘出场地（存在的缺席：没接住就静静退场）
    var M = 60;
    s.motes = s.motes.filter(function (m) {
      return !m.caught && m.life > 0 &&
        m.x > -M && m.x < s.W + M && m.y > -M && m.y < s.H + M;
    });

    if (s.energy > s.finalEnergy) s.energy = s.finalEnergy;

    if (s.comboTimer > 0) { s.comboTimer -= dt; if (s.comboTimer <= 0) s.combo = 0; }

    // 绽放（进化）
    while (s.stage < 6 && s.energy >= STAGE_ENERGY[s.stage + 1]) {
      s.stage++;
      s.fx.push({ type: 'evolve', stage: s.stage });
    }

    if (s.stage >= 6 && !s.over) {
      s.over = true; s.won = true;
      s.stars = s.caught <= s.par3 ? 3 : (s.caught <= s.par2 ? 2 : 1);
    }
  }

  // —— AI 目标（供冒烟对照）——
  // 最近邻 + 拦截预判（切光尘未来位置，而非追当前点）+ 到点即换最近。
  function aiStrongTarget(s) {
    var best = null, bd = 1e9;
    var vx0 = s.vessel.x, vy0 = s.vessel.y;
    for (var i = 0; i < s.motes.length; i++) {
      var m = s.motes[i];
      if (m.caught) continue;
      var dx = m.x - vx0, dy = m.y - vy0;
      var dist = Math.hypot(dx, dy);
      // 预判：光尘以自身速度移动，光皿 720px/s 去切点
      var leadT = dist / 720;
      var px = m.x + m.vx * leadT, py = m.y + m.vy * leadT;
      var d2 = Math.hypot(px - vx0, py - vy0);
      var score = d2 - (m.gold ? 90 : 0) - (m.life < 2.5 ? (2.5 - m.life) * 50 : 0);
      if (score < bd) { bd = score; best = m; }
    }
    if (best) {
      var lt = Math.hypot(best.x - vx0, best.y - vy0) / 720;
      s.aiTarget = best.id;
      return { x: best.x + best.vx * lt, y: best.y + best.vy * lt, active: true };
    }
    s.aiTarget = null;
    return { x: vx0, y: vy0, active: true };
  }

  function aiRandomTarget(s) {
    return { x: s.rng() * s.W, y: s.rng() * s.H, active: true };
  }

  var Game = {
    create: create,
    step: step,
    spawnMote: spawnMote,
    aiStrongTarget: aiStrongTarget,
    aiRandomTarget: aiRandomTarget,
    STAGE_ENERGY: STAGE_ENERGY,
    FINAL_ENERGY: FINAL_ENERGY,
    PAR3: PAR3,
    PAR2: PAR2,
    VESSEL_R: VESSEL_R
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Game;
  else global.Game338 = Game;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
