// game.js — 322-dustweave 核心逻辑（纯逻辑，无 DOM，可在 Node 跑冒烟）
// 玩家：朱柿光点；弹幕：冷青子弹（命中只断连击+短无敌，零死亡零扣血）；
// 光尘：暖色漂浮物，移动中擦过即收集，攒连击+共鸣；共鸣满放清场脉冲。
(function (global) {
  'use strict';

  // —— 常量 ——
  const W = 900, H = 600;
  const PR = 9;            // 玩家半径
  const MOTE_R = 7;        // 光尘半径
  const GRAZE_BAND = 14;   // 擦弹带
  const MIN_SCOOP = 12;    // 收集所需最小玩家速度（防 noop 蹭分）
  const SPD = 322;         // 键盘速度 px/s
  const POINTER_GAIN = 9;  // 指针跟随增益
  const MAX_BULLETS = 150;

  function dist2(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function comboMult(c) { return 1 + Math.min(c, 120) * 0.13; }
  // 光尘得分：连击倍率指数级加价——维持高连击的指数级回报，乱晃者连击常清零 → 价值碾压
  function moteScore(c) { return Math.round(8 * Math.pow(comboMult(c), 1.8)); }

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  const LEVELS = (typeof require !== 'undefined') ? require('./levels.js').LEVELS : global.LEVELS;

  function makeRNG(seed) { return mulberry32((seed >>> 0) || 1); }

  function createState(levelIdx, seed) {
    levelIdx = clamp(levelIdx | 0, 0, LEVELS.length - 1);
    const L = LEVELS[levelIdx];
    const rng = makeRNG((seed | 0) ^ Math.imul(levelIdx + 1, 2654435761));
    const st = {
      levelIdx: levelIdx, L: L, rng: rng, seed: (seed | 0),
      t: 0, over: false, won: false,
      player: { x: W / 2, y: H / 2, vx: 0, vy: 0, speed: 0, inv: 0 },
      bullets: [], motes: [], particles: [], pulses: [],
      score: 0, combo: 0, maxCombo: 0, resonance: 0, burstReady: false,
      collected: 0, hits: 0, grazes: 0,
      spawnTimer: 0.4,
      flash: 0, grazeFlash: 0, shake: 0,
      _nextId: 1, _toneIdx: 0,
      events: [], // 供渲染/音频消费：{type:'collect'|'graze'|'hit'|'burst'|'mote', x,y,...}
    };
    // 初始光尘：避开玩家起点中心
    for (let i = 0; i < L.mot; i++) {
      let x, y, tr = 0;
      do { x = 24 + rng() * (W - 48); y = 24 + rng() * (H - 48); tr++; }
      while (dist2(x, y, W / 2, H / 2) < 160 * 160 && tr < 40);
      const ang = rng() * Math.PI * 2, sp = 42 + rng() * 34;
      st.motes.push({ id: st._nextId++, x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, ph: rng() * 6.28, alive: true });
    }
    return st;
  }

  function pushBullet(st, x, y, vx, vy, r) {
    if (st.bullets.length >= MAX_BULLETS) return;
    st.bullets.push({ id: st._nextId++, x: x, y: y, vx: vx, vy: vy, r: r, grazed: false, alive: true });
  }

  function spawnWave(st) {
    const L = st.L, rng = st.rng;
    const sp = L.bulletSpeed * (0.85 + rng() * 0.3);
    const r = 6 + rng() * 3;
    // 主威胁：预判提前量瞄准（朝玩家当前位置+速度×飞行时间打，只顾收光尘不躲者必被削连击）
    const edge = rng() * 4 | 0; let x, y;
    if (edge === 0) { x = rng() * W; y = -12; }
    else if (edge === 1) { x = W + 12; y = rng() * H; }
    else if (edge === 2) { x = rng() * W; y = H + 12; }
    else { x = -12; y = rng() * H; }
    const dist = Math.hypot(st.player.x - x, st.player.y - y);
    const lead = dist / Math.max(sp, 1) * 0.6;
    const tx = st.player.x + st.player.vx * lead;
    const ty = st.player.y + st.player.vy * lead;
    const base = Math.atan2(ty - y, tx - x);
    const fan = 3, spread = 0.16; // 3 发扇面：运动目标也会被罩住，逼出走位
    for (let f = 0; f < fan; f++) {
      const a = base + (f - (fan - 1) / 2) * spread + (rng() - 0.5) * 0.04;
      pushBullet(st, x, y, Math.cos(a) * sp, Math.sin(a) * sp, r);
    }
    // 图案附加（环 / 螺旋），仅作花纹与密度
    if (L.pattern >= 2) {
      const cx = clamp(st.player.x + (rng() - 0.5) * 220, 40, W - 40);
      const cy = clamp(st.player.y + (rng() - 0.5) * 220, 40, H - 40);
      const n = 5 + (st.levelIdx % 3);
      const a0 = rng() * 6.28;
      for (let k = 0; k < n; k++) { const a = a0 + k / n * 6.28; pushBullet(st, cx, cy, Math.cos(a) * sp * 0.92, Math.sin(a) * sp * 0.92, r); }
    }
    if (L.pattern >= 3) {
      const a = rng() * 6.28;
      const cx = W / 2 + Math.cos(a) * (W * 0.43), cy = H / 2 + Math.sin(a) * (H * 0.43);
      const dir = rng() * 6.28;
      for (let k = 0; k < 4; k++) { const aa = dir + k * 0.5; pushBullet(st, cx, cy, Math.cos(aa) * sp, Math.sin(aa) * sp, r); }
    }
  }

  function spawnParticles(st, x, y, n, col, spd) {
    for (let i = 0; i < n; i++) {
      const a = st.rng() * 6.28, s = spd * (0.4 + st.rng() * 0.8);
      st.particles.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.4 + st.rng() * 0.4, t: 0, col: col });
    }
  }

  // 主步进。input: {left,right,up,down,burst,pointer:{active,x,y}}
  function step(st, dt, input) {
    if (st.over) return;
    if (!(dt > 0) || dt !== dt) dt = 1 / 60;
    if (dt > 0.05) dt = 0.05;
    st.t += dt;
    const p = st.player;
    const inp = input || {};

    // —— 玩家移动 ——
    let usingPointer = !!(inp.pointer && inp.pointer.active);
    if (usingPointer) {
      let dx = inp.pointer.x - p.x, dy = inp.pointer.y - p.y;
      let vx = dx * POINTER_GAIN, vy = dy * POINTER_GAIN;
      const sp = Math.hypot(vx, vy), MAX = 360;
      if (sp > MAX) { vx *= MAX / sp; vy *= MAX / sp; }
      p.vx = vx; p.vy = vy;
    } else {
      let vx = 0, vy = 0;
      if (inp.left) vx -= 1; if (inp.right) vx += 1;
      if (inp.up) vy -= 1; if (inp.down) vy += 1;
      const m = Math.hypot(vx, vy);
      if (m > 0) { vx = vx / m * SPD; vy = vy / m * SPD; }
      p.vx = vx; p.vy = vy;
    }
    p.x = clamp(p.x + p.vx * dt, 14, W - 14);
    p.y = clamp(p.y + p.vy * dt, 14, H - 14);
    p.speed = Math.hypot(p.vx, p.vy);
    if (p.inv > 0) p.inv -= dt;
    if (st.flash > 0) st.flash -= dt;
    if (st.grazeFlash > 0) st.grazeFlash -= dt;
    if (st.shake > 0) st.shake -= dt;

    // —— 光尘漂浮（撞墙反弹，永不离场）——
    for (const m of st.motes) {
      if (!m.alive) continue;
      m.x += m.vx * dt; m.y += m.vy * dt; m.ph += dt * 3;
      if (m.x < 16) { m.x = 16; m.vx = Math.abs(m.vx); }
      else if (m.x > W - 16) { m.x = W - 16; m.vx = -Math.abs(m.vx); }
      if (m.y < 16) { m.y = 16; m.vy = Math.abs(m.vy); }
      else if (m.y > H - 16) { m.y = H - 16; m.vy = -Math.abs(m.vy); }
    }

    // —— 弹幕生成 ——
    st.spawnTimer -= dt;
    if (st.spawnTimer <= 0) { st.spawnTimer += 1 / st.L.bulletRate; spawnWave(st); }

    // —— 弹幕推进 ——
    for (const b of st.bullets) {
      if (!b.alive) continue;
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.x < -50 || b.x > W + 50 || b.y < -50 || b.y > H + 50) b.alive = false;
    }

    // —— 碰撞 ——
    const px = p.x, py = p.y;
    const moving = p.speed > MIN_SCOOP;
    for (const b of st.bullets) {
      if (!b.alive) continue;
      const d2 = dist2(px, py, b.x, b.y);
      const rr = PR + b.r;
      if (d2 < rr * rr) {
        if (p.inv <= 0) {
          st.hits++; st.combo = 0; st.resonance *= 0.4; p.inv = 0.7; st.flash = 0.32; st.shake = 0.25;
          spawnParticles(st, px, py, 10, '#C4553B', 160);
          st.events.push({ type: 'hit', x: px, y: py });
        }
      } else if (!b.grazed && moving && d2 < (rr + GRAZE_BAND) * (rr + GRAZE_BAND)) {
        b.grazed = true; st.grazes++;
        const pts = Math.round(3 * comboMult(st.combo));
        st.score += pts; st.resonance = Math.min(1, st.resonance + 0.01);
        st.grazeFlash = 0.22;
        spawnParticles(st, b.x, b.y, 3, '#9FE8E0', 90);
        st.events.push({ type: 'graze', x: b.x, y: b.y });
      }
    }
    // 收集光尘（需移动）
    for (const m of st.motes) {
      if (!m.alive) continue;
      const d2 = dist2(px, py, m.x, m.y);
      const rr = PR + MOTE_R + 3;
      if (d2 < rr * rr && moving) {
        m.alive = false; st.collected++; st.combo++;
        if (st.combo > st.maxCombo) st.maxCombo = st.combo;
        st.score += moteScore(st.combo);
        st.resonance = Math.min(1, st.resonance + 0.06);
        st._toneIdx++;
        spawnParticles(st, m.x, m.y, 7, '#E8B04B', 120);
        st.events.push({ type: 'collect', x: m.x, y: m.y, tone: st._toneIdx % 5 });
      }
    }

    // —— 共鸣衰减 + 脉冲 ——
    if (st.resonance > 0) st.resonance = Math.max(0, st.resonance - 0.03 * dt);
    st.burstReady = st.resonance >= 1;
    if (inp.burst && st.resonance >= 1) {
      st.resonance = 0; st.burstReady = false; st.shake = 0.3;
      st.pulses.push({ x: px, y: py, r: 0, life: 0.6, t: 0 });
      let cleared = 0, grabbed = 0;
      for (const b of st.bullets) { if (b.alive) { b.alive = false; cleared++; st.score += Math.round(2 * comboMult(st.combo)); } }
      const BR = 170;
      for (const m of st.motes) {
        if (m.alive && dist2(px, py, m.x, m.y) < BR * BR) {
          m.alive = false; st.collected++; grabbed++;
          st.combo++; if (st.combo > st.maxCombo) st.maxCombo = st.combo;
          st.score += moteScore(st.combo);
        }
      }
      st.combo += 2; if (st.combo > st.maxCombo) st.maxCombo = st.combo;
      spawnParticles(st, px, py, 26, '#E8B04B', 240);
      st.events.push({ type: 'burst', x: px, y: py, cleared: cleared, grabbed: grabbed });
    }

    // —— 粒子 / 脉冲 ——
    for (const pt of st.particles) { pt.t += dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vx *= 0.94; pt.vy *= 0.94; }
    st.particles = st.particles.filter(pt => pt.t < pt.life);
    for (const pu of st.pulses) { pu.t += dt; pu.r = pu.life > 0 ? pu.t / pu.life * 200 : 200; }
    st.pulses = st.pulses.filter(pu => pu.t < pu.life);

    // —— 胜负 ——
    if (st.collected >= st.L.mot) {
      st.over = true; st.won = true;
      const tb = Math.max(0, (st.L.parT - st.t)) * 12; // 速通效率奖励：干净速通明显高分
      st.score += Math.round(tb);
      st.timeBonus = Math.round(tb);
      // 干净通关大奖：零挨打拿满，挨打按收集数比例衰减（与运行时长解耦，只看干净度）
      const clean = Math.max(0, 1 - st.hits / (st.L.mot * 0.4));
      const cb = Math.round(st.L.mot * 22 * clean);
      st.score += cb; st.cleanBonus = cb;
    } else if (st.t >= st.L.dur) {
      st.over = true; st.won = false; // 时间到：结算（不强判失败，仅评星按收集比例）
    }
  }

  // —— 强 AI：追最近光尘 + 躲避近弹 + 共鸣满则脉冲 ——
  function aiInput(st) {
    const p = st.player;
    const inp = { left: false, right: false, up: false, down: false, burst: false, pointer: { active: false } };
    let best = null, bd = 1e18;
    for (const m of st.motes) { if (!m.alive) continue; const d = dist2(p.x, p.y, m.x, m.y); if (d < bd) { bd = d; best = m; } }
    let dx = 0, dy = 0;
    if (best) { dx = best.x - p.x; dy = best.y - p.y; }
    let rx = 0, ry = 0;
    for (const b of st.bullets) {
      if (!b.alive) continue;
      const bx = b.x - p.x, by = b.y - p.y, d2 = bx * bx + by * by;
      if (d2 < 95 * 95) { const d = Math.sqrt(d2) || 1; const w = (95 - d) / 95; rx -= bx / d * w; ry -= by / d * w; }
    }
    const dl = Math.hypot(dx, dy) || 1;
    const vx = dx / dl * 130 + rx * 320;
    const vy = dy / dl * 130 + ry * 320;
    if (vx > 6) inp.right = true; else if (vx < -6) inp.left = true;
    if (vy > 6) inp.down = true; else if (vy < -6) inp.up = true;
    if (st.resonance >= 1) {
      let threat = 0, near = 0;
      for (const b of st.bullets) if (b.alive && dist2(p.x, p.y, b.x, b.y) < 140 * 140) threat++;
      for (const m of st.motes) if (m.alive && dist2(p.x, p.y, m.x, m.y) < 120 * 120) near++;
      if (threat >= 3 || near >= 2) inp.burst = true;
    }
    return inp;
  }

  // —— 随机 AI（对照用，混沌乱晃）——
  function makeRandomAI() {
    let t = 0, cur = { left: false, right: false, up: false, down: false, burst: false, pointer: { active: false } };
    return function (st) {
      t -= 1 / 60;
      if (t <= 0) {
        t = 0.2 + st.rng() * 0.3;
        cur = { left: st.rng() < 0.5, right: st.rng() < 0.5, up: st.rng() < 0.5, down: st.rng() < 0.5, burst: st.rng() < 0.15, pointer: { active: false } };
      }
      return cur;
    };
  }

  // —— 贪心 AI（低水平玩家代理：只追光尘、完全不躲弹）——
  function makeGreedyAI() {
    return function (st) {
      const p = st.player;
      let best = null, bd = 1e18;
      for (const m of st.motes) { if (!m.alive) continue; const d = dist2(p.x, p.y, m.x, m.y); if (d < bd) { bd = d; best = m; } }
      const inp = { left: false, right: false, up: false, down: false, burst: false, pointer: { active: false } };
      if (!best) return inp;
      const dx = best.x - p.x, dy = best.y - p.y;
      if (dx > 6) inp.right = true; else if (dx < -6) inp.left = true;
      if (dy > 6) inp.down = true; else if (dy < -6) inp.up = true;
      if (st.resonance >= 1) inp.burst = true;
      return inp;
    };
  }

  // 评星：1★ 通关；2★ 受击≤H2；3★ 受击≤H3
  function stars(st) {
    if (!st.won) return 0;
    if (st.hits <= st.L.starH3) return 3;
    if (st.hits <= st.L.starH2) return 2;
    return 1;
  }

  const Game322 = {
    W: W, H: H, PR: PR, MOTE_R: MOTE_R, GRAZE_BAND: GRAZE_BAND,
    LEVELS: LEVELS, createState: createState, step: step,
    aiInput: aiInput, makeRandomAI: makeRandomAI, makeGreedyAI: makeGreedyAI, stars: stars,
    comboMult: comboMult, clamp: clamp,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Game322;
  if (typeof window !== 'undefined') window.Game322 = Game322;
  if (typeof global !== 'undefined') global.Game322 = Game322;
})(typeof window !== 'undefined' ? window : globalThis);
