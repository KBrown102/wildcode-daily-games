/*
 * game.js — 《推杆 · 一隅青》纯逻辑层（浏览器 + Node 双用）
 * 不依赖 DOM / Canvas，可被 Node require 跑冒烟与 AI 对照。
 *
 * 核心循环（试菜 + 充电宝）：
 *   瞄准(揭示轨迹) → 调力度/角度(标量调整) → 推杆(位移) → 撞墙反弹(耦合位移) → 进洞计杆(消耗)
 *   无限杆数、无失败态、落水只回原位（这一杆白费）= 安全垫式零惩罚。
 *   物理：线性摩擦减速 + 圆-矩形碰撞反弹 + 洞口低速捕获。
 */
(function (global) {
  'use strict';

  // —— 物理常量（逻辑场 960×600）——
  var W = 960, H = 600;
  var BALL_R = 11;
  var HOLE_R = 15;
  var CAPTURE_DIST = 12;     // 球心距洞 < 此值且速度够慢 → 进洞
  var CAPTURE_SPEED = 430;   // 进洞的最大速度（过快会溜边）
  var FRICTION = 560;        // 草地减速 px/s^2
  var SAND_FRICTION = 1700;  // 沙坑减速
  var REST = 0.70;           // 反弹保留系数
  var V_MIN = 16;            // 低于此速度视为静止
  var MINV = 240, MAXV = 1000; // 力度 0→1 映射的初速度
  var MAXPULL = 170;         // 拖拽满力对应的屏幕像素（UI 用，逻辑用 1.0）

  // 关卡配置（par 由冒烟 AI 实测回填；障碍/沙/水单位为逻辑场坐标）
  // 每块：ball{x,y} hole{x,y} obstacles[] sand[] water[] par
  var LEVELS = [
    { ball: { x: 150, y: 300 }, hole: { x: 810, y: 300 }, obstacles: [], sand: [], water: [], par: 2 },
    { ball: { x: 150, y: 300 }, hole: { x: 810, y: 300 },
      obstacles: [{ x: 462, y: 190, w: 36, h: 220 }], sand: [], water: [], par: 2 },
    { ball: { x: 150, y: 130 }, hole: { x: 810, y: 470 },
      obstacles: [{ x: 430, y: 0, w: 36, h: 300 }], sand: [], water: [], par: 3 },
    { ball: { x: 150, y: 300 }, hole: { x: 810, y: 300 },
      obstacles: [], sand: [{ x: 430, y: 120, w: 130, h: 360 }], water: [], par: 3 },
    { ball: { x: 150, y: 300 }, hole: { x: 810, y: 300 },
      obstacles: [], sand: [], water: [{ x: 440, y: 372, w: 96, h: 228 }], par: 2 },
    { ball: { x: 150, y: 130 }, hole: { x: 810, y: 470 },
      obstacles: [{ x: 420, y: 0, w: 34, h: 300 }, { x: 420, y: 300, w: 300, h: 34 }],
      sand: [], water: [], par: 3 },
    { ball: { x: 150, y: 300 }, hole: { x: 810, y: 300 },
      obstacles: [{ x: 470, y: 150, w: 34, h: 300 }],
      sand: [{ x: 250, y: 430, w: 170, h: 120 }], water: [{ x: 640, y: 60, w: 120, h: 170 }], par: 4 },
    { ball: { x: 150, y: 140 }, hole: { x: 830, y: 500 },
      obstacles: [{ x: 480, y: 170, w: 34, h: 300 }],
      sand: [{ x: 250, y: 430, w: 160, h: 120 }], water: [{ x: 660, y: 60, w: 120, h: 170 }], par: 4 }
  ];

  function makeLevel(i) {
    var L = LEVELS[i] || LEVELS[LEVELS.length - 1];
    return {
      ball: { x: L.ball.x, y: L.ball.y },
      hole: { x: L.hole.x, y: L.hole.y },
      obstacles: L.obstacles.map(function (o) { return { x: o.x, y: o.y, w: o.w, h: o.h }; }),
      sand: L.sand.map(function (o) { return { x: o.x, y: o.y, w: o.w, h: o.h }; }),
      water: L.water.map(function (o) { return { x: o.x, y: o.y, w: o.w, h: o.h }; }),
      par: L.par
    };
  }

  function createState(levelIdx, opt) {
    opt = opt || {};
    var L = makeLevel(levelIdx);
    return {
      level: levelIdx,
      ball: { x: L.ball.x, y: L.ball.y, vx: 0, vy: 0 },
      hole: L.hole,
      obstacles: L.obstacles, sand: L.sand, water: L.water,
      par: L.par,
      strokes: 0,
      shotStart: { x: L.ball.x, y: L.ball.y },
      status: 'ready',          // ready | rolling | sunk
      over: false, win: false, stars: 0,
      seed: opt.seed != null ? opt.seed : 1,
      _rng: opt.seed != null ? opt.seed : 1
    };
  }

  // 确定性 RNG（冒烟可复现）
  function rng(st) {
    st._rng = (st._rng * 1103515245 + 12345) & 0x7fffffff;
    return st._rng / 0x7fffffff;
  }

  function inRect(p, r) {
    return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  }

  function buildEnv(st) {
    return {
      W: W, H: H, R: BALL_R, FRICTION: FRICTION, SAND_FRICTION: SAND_FRICTION,
      REST: REST, V_MIN: V_MIN, hole: st.hole,
      CAPTURE_DIST: CAPTURE_DIST, CAPTURE_SPEED: CAPTURE_SPEED,
      obstacles: st.obstacles, sand: st.sand, water: st.water
    };
  }

  // 反弹：边界 + 障碍矩形；原地修改 ball；返回是否发生反弹
  function tryCollide(ball, env) {
    var bounced = false;
    if (ball.x < env.R) { ball.x = env.R; if (ball.vx < 0) { ball.vx = -ball.vx * env.REST; bounced = true; } }
    else if (ball.x > env.W - env.R) { ball.x = env.W - env.R; if (ball.vx > 0) { ball.vx = -ball.vx * env.REST; bounced = true; } }
    if (ball.y < env.R) { ball.y = env.R; if (ball.vy < 0) { ball.vy = -ball.vy * env.REST; bounced = true; } }
    else if (ball.y > env.H - env.R) { ball.y = env.H - env.R; if (ball.vy > 0) { ball.vy = -ball.vy * env.REST; bounced = true; } }
    for (var i = 0; i < env.obstacles.length; i++) {
      var o = env.obstacles[i];
      var cx = Math.max(o.x, Math.min(ball.x, o.x + o.w));
      var cy = Math.max(o.y, Math.min(ball.y, o.y + o.h));
      var dx = ball.x - cx, dy = ball.y - cy, d2 = dx * dx + dy * dy;
      if (d2 < env.R * env.R) {
        if (d2 > 1e-6) {
          var d = Math.sqrt(d2), nx = dx / d, ny = dy / d, pen = env.R - d;
          ball.x += nx * pen; ball.y += ny * pen;
          var vn = ball.vx * nx + ball.vy * ny;
          if (vn < 0) { ball.vx -= (1 + env.REST) * vn * nx; ball.vy -= (1 + env.REST) * vn * ny; bounced = true; }
        } else {
          var left = ball.x - o.x, right = o.x + o.w - ball.x, top = ball.y - o.y, bot = o.y + o.h - ball.y;
          var m = Math.min(left, right, top, bot);
          if (m === left) { ball.x = o.x - env.R; ball.vx = -Math.abs(ball.vx) * env.REST; }
          else if (m === right) { ball.x = o.x + o.w + env.R; ball.vx = Math.abs(ball.vx) * env.REST; }
          else if (m === top) { ball.y = o.y - env.R; ball.vy = -Math.abs(ball.vy) * env.REST; }
          else { ball.y = o.y + o.h + env.R; ball.vy = Math.abs(ball.vy) * env.REST; }
          bounced = true;
        }
      }
    }
    return bounced;
  }

  // 单个子步（含摩擦 + 位移 + 反弹）；返回是否发生反弹
  function substep(ball, env, dt) {
    var fr = env.FRICTION;
    for (var i = 0; i < env.sand.length; i++) { if (inRect(ball, env.sand[i])) { fr = env.SAND_FRICTION; break; } }
    var sp = Math.hypot(ball.vx, ball.vy);
    if (sp > 0) {
      var ns = sp - fr * dt;
      if (ns <= 0) { ball.vx = 0; ball.vy = 0; }
      else { var k = ns / sp; ball.vx *= k; ball.vy *= k; }
    }
    ball.x += ball.vx * dt; ball.y += ball.vy * dt;
    return tryCollide(ball, env);
  }

  // 进洞判定（子步后调用）；返回 'sink' | 'water' | 'stop' | null
  function checkState(st, env, ball) {
    for (var i = 0; i < env.water.length; i++) {
      if (inRect(ball, env.water[i])) return 'water';
    }
    var dh = Math.hypot(ball.x - env.hole.x, ball.y - env.hole.y);
    if (dh < env.CAPTURE_DIST) {
      var sp = Math.hypot(ball.vx, ball.vy);
      if (sp < env.CAPTURE_SPEED) return 'sink';
    }
    if (Math.hypot(ball.vx, ball.vy) < env.V_MIN) return 'stop';
    return null;
  }

  // 主推进：dt 秒，子步 1/240 防穿墙；返回事件串
  function update(st, dt) {
    if (st.status !== 'rolling') return [];
    var env = buildEnv(st);
    var events = [];
    var bounced = false, inSand = false;
    for (var i = 0; i < env.sand.length; i++) { if (inRect(st.ball, env.sand[i])) { inSand = true; break; } }
    if (inSand && !st._inSand) events.push('sand');
    st._inSand = inSand;
    var steps = Math.max(1, Math.ceil(dt / (1 / 240)));
    var sdt = dt / steps;
    for (var j = 0; j < steps; j++) {
      if (substep(st.ball, env, sdt)) bounced = true;
      var s = checkState(st, env, st.ball);
      if (s === 'water') {
        st.ball.x = st.shotStart.x; st.ball.y = st.shotStart.y;
        st.ball.vx = 0; st.ball.vy = 0; st.status = 'ready'; st._inSand = false;
        events.push('water'); return events;
      }
      if (s === 'sink') {
        st.ball.vx = 0; st.ball.vy = 0; st.status = 'sunk';
        st.over = true; st.win = true; st.stars = starsFor(st.strokes, st.par);
        events.push('sink'); return events;
      }
      if (s === 'stop') {
        st.ball.vx = 0; st.ball.vy = 0; st.status = 'ready'; st._inSand = false;
        events.push('stop'); return events;
      }
    }
    if (bounced) events.push('wall');
    return events;
  }

  // 推一杆
  function shoot(st, angle, power) {
    if (st.over || st.status !== 'ready') return { ok: false };
    power = Math.max(0, Math.min(1, power));
    if (power < 0.04) return { ok: false, why: 'weak' };
    var v0 = MINV + (MAXV - MINV) * power;
    st.ball.vx = Math.cos(angle) * v0;
    st.ball.vy = Math.sin(angle) * v0;
    st.shotStart = { x: st.ball.x, y: st.ball.y };
    st.strokes++;
    st.status = 'rolling';
    return { ok: true };
  }

  // 把球推进到静止/进洞（Node 冒烟与 AI 用，无 rAF）
  function settle(st, maxT) {
    var t = 0, dt = 1 / 120;
    while (st.status === 'rolling' && t < (maxT || 4)) {
      update(st, dt); t += dt;
    }
    return st;
  }

  // 轨迹模拟（揭示机制 + AI 评估共用）。返回 {points, minDist, sunk, hitWater}
  function simulate(st, angle, power, maxT) {
    var ball = { x: st.ball.x, y: st.ball.y, vx: 0, vy: 0 };
    var v0 = MINV + (MAXV - MINV) * Math.max(0, Math.min(1, power));
    ball.vx = Math.cos(angle) * v0; ball.vy = Math.sin(angle) * v0;
    var env = buildEnv(st);
    var points = [{ x: ball.x, y: ball.y }];
    var minDist = Math.hypot(ball.x - env.hole.x, ball.y - env.hole.y);
    var t = 0, dt = 1 / 120, acc = 0;
    while (t < (maxT || 2)) {
      substep(ball, env, dt);
      t += dt; acc += dt;
      for (var i = 0; i < env.water.length; i++) { if (inRect(ball, env.water[i])) return { points: points, minDist: Infinity, sunk: false, hitWater: true }; }
      var dh = Math.hypot(ball.x - env.hole.x, ball.y - env.hole.y);
      if (dh < minDist) minDist = dh;
      if (dh < env.CAPTURE_DIST) {
        var sp = Math.hypot(ball.vx, ball.vy);
        if (sp < env.CAPTURE_SPEED) { points.push({ x: ball.x, y: ball.y }); return { points: points, minDist: 0, sunk: true, hitWater: false }; }
      }
      if (acc >= 0.045) { points.push({ x: ball.x, y: ball.y }); acc = 0; }
      if (Math.hypot(ball.vx, ball.vy) < env.V_MIN) break;
    }
    return { points: points, minDist: minDist, sunk: false, hitWater: false };
  }

  function starsFor(strokes, par) {
    if (strokes <= par) return 3;
    if (strokes <= par + 2) return 2;
    return 1;
  }

  // —— AI 对照 ——
  // 强 AI：枚举角度×力度，模拟整杆，按「落点距洞最近 / 进洞最优 / 落水最差」选下一杆。
  // 这样每杆都把球送到离洞更近处，自然绕开墙与沙坑（多杆导航）。
  function aimStrong(st) {
    var angles = [], powers = [0.32, 0.5, 0.68, 0.85, 1.0];
    for (var a = 0; a < Math.PI * 2 - 1e-6; a += Math.PI / 36) angles.push(a);
    var bestScore = Infinity, bestAngle = 0, bestPow = 1;
    for (var ci = 0; ci < angles.length; ci++) {
      for (var pi = 0; pi < powers.length; pi++) {
        var sim = simulate(st, angles[ci], powers[pi], 2.5);
        var score;
        if (sim.sunk) score = -1;
        else if (sim.hitWater) score = 1e9;
        else {
          var end = sim.points[sim.points.length - 1];
          score = Math.hypot(end.x - st.hole.x, end.y - st.hole.y);
        }
        if (score < bestScore) { bestScore = score; bestAngle = angles[ci]; bestPow = powers[pi]; }
      }
    }
    return { angle: bestAngle, power: bestPow };
  }

  function aiStep(st, kind) {
    if (st.over) return { type: 'done' };
    if (kind === 'noop') return { type: 'noop' };
    if (kind === 'random') return { type: 'shoot', angle: rng(st) * Math.PI * 2, power: 0.4 + rng(st) * 0.6 };
    if (kind === 'strong') { var a = aimStrong(st); return { type: 'shoot', angle: a.angle, power: a.power }; }
    return { type: 'noop' };
  }

  function runAI(st, kind, maxStrokes) {
    var s = 0;
    while (!st.over && s < (maxStrokes || 60)) {
      var act = aiStep(st, kind);
      if (act.type === 'shoot') { shoot(st, act.angle, act.power); settle(st, 4); }
      else if (act.type === 'noop' || act.type === 'done') break;
      s++;
    }
    return st;
  }

  var API = {
    W: W, H: H, BALL_R: BALL_R, HOLE_R: HOLE_R, FRICTION: FRICTION, REST: REST,
    MINV: MINV, MAXV: MAXV, MAXPULL: MAXPULL, CAPTURE_SPEED: CAPTURE_SPEED,
    LEVELS: LEVELS,
    makeLevel: makeLevel, createState: createState, rng: rng,
    inRect: inRect, buildEnv: buildEnv, tryCollide: tryCollide, substep: substep,
    update: update, shoot: shoot, settle: settle, simulate: simulate,
    starsFor: starsFor, aimStrong: aimStrong, aiStep: aiStep, runAI: runAI
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  global.SC317_GAME = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
