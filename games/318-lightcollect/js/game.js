/*
 * game.js — 《拾光 · 一弹星图》纯逻辑层（浏览器 + Node 双用）
 * 不依赖 DOM / Canvas，可被 Node require 跑冒烟与 AI 对照。
 *
 * 核心循环（试菜 + 错题本）：
 *   瞄准(揭示轨迹+收集预览) → 调角度/力度(标量调整) → 弹射(位移) → 反弹(耦合位移) → 扫集光点(合并)
 *   零惩罚：无限发射、光点收集后永久保留，读布局、多杆导航。
 *   重力弹射物理 + 收集光环 + 连击节奏；收集所有光点即过关，发射越少星越高。
 */
(function (global) {
  'use strict';

  // —— 物理常量（逻辑场 960×600）——
  var W = 960, H = 600;
  var PR = 10;            // 探针半径
  var REST = 0.72;        // 墙/障碍反弹保留
  var PEG_REST = 0.86;    // 反射柱反弹保留（更弹）
  var DRAG = 0.5;         // 空气阻尼（线性，保证收敛）
  var V_MIN = 20;         // 静止阈值
  var MAX_FLIGHT = 7;     // 单次发射最长飞行秒
  var MINV = 260, MAXV = 1050; // 力度 0→1 映射初速度
  var MAXPULL = 170;      // 拖拽满力对应屏幕像素（UI）
  var R_COL = 34;         // 收集光环半径
  var MR = 13;            // 光点半径
  var HIT = R_COL + MR;   // 收集判定距离
  var COMBO_WINDOW = 0.7; // 连击窗口（秒）—— 节奏层
  var BASE = 100;         // 每颗光点基础分

  // —— 关卡（确定性生成，par 由强 AI 实测回填）——
  var LEVELS = [{"launcher":{"x":130,"y":300},"motes":[{"x":117.6,"y":70.3},{"x":291.4,"y":304.2},{"x":486.4,"y":308.5},{"x":551.1,"y":338.6}],"obstacles":[],"pegs":[],"gravity":480,"par":2},{"launcher":{"x":480,"y":520},"motes":[{"x":825.3,"y":359.6},{"x":647.2,"y":411.4},{"x":212.9,"y":375.3},{"x":727.6,"y":479},{"x":856,"y":492.1}],"obstacles":[{"x":352.2,"y":327.4,"w":212.1,"h":128.6}],"pegs":[],"gravity":500,"par":2},{"launcher":{"x":130,"y":300},"motes":[{"x":180,"y":103.8},{"x":126.2,"y":402.6},{"x":252.4,"y":244.7},{"x":734.9,"y":273.2},{"x":481,"y":353.4},{"x":154.2,"y":170.3}],"obstacles":[{"x":337.4,"y":134.1,"w":197.1,"h":57.1}],"pegs":[{"x":260.8,"y":380.1,"r":32.2}],"gravity":520,"par":3},{"launcher":{"x":480,"y":520},"motes":[{"x":831.4,"y":453.9},{"x":344.5,"y":247},{"x":132.8,"y":378},{"x":160.2,"y":175.3},{"x":839.3,"y":204.1},{"x":369.8,"y":487.2},{"x":865.9,"y":310}],"obstacles":[{"x":454.6,"y":158.1,"w":182.2,"h":155.6},{"x":402.1,"y":242.9,"w":209.7,"h":143}],"pegs":[{"x":282.4,"y":228.3,"r":27}],"gravity":540,"par":5},{"launcher":{"x":130,"y":300},"motes":[{"x":248.8,"y":79.5},{"x":626.2,"y":158.6},{"x":505.9,"y":136.8},{"x":669,"y":307.5},{"x":790.5,"y":217.5},{"x":146.4,"y":176.7},{"x":732.6,"y":246.2},{"x":203.9,"y":228.9}],"obstacles":[{"x":442.2,"y":295.3,"w":167.2,"h":84.1},{"x":474.1,"y":372.7,"w":133.3,"h":62.8}],"pegs":[{"x":404.6,"y":164.4,"r":30.4},{"x":375.9,"y":181.7,"r":23.9}],"gravity":560,"par":2},{"launcher":{"x":480,"y":520},"motes":[{"x":190.9,"y":368.4},{"x":660.4,"y":351.4},{"x":317.4,"y":474.9},{"x":105,"y":475.4},{"x":123.4,"y":345},{"x":814.2,"y":328.4},{"x":735.4,"y":333},{"x":824.8,"y":392.9},{"x":585.3,"y":501.5}],"obstacles":[{"x":247.4,"y":237.8,"w":152.3,"h":182.5},{"x":400.8,"y":346.4,"w":176,"h":94.3},{"x":452.9,"y":232,"w":96.5,"h":104.6}],"pegs":[{"x":284.5,"y":99.7,"r":31.5},{"x":613.4,"y":203.2,"r":32.4}],"gravity":580,"par":2},{"launcher":{"x":130,"y":300},"motes":[{"x":383.4,"y":410.2},{"x":183.2,"y":186.8},{"x":265.7,"y":253.1},{"x":664.7,"y":223.6},{"x":479.2,"y":484.9},{"x":215.4,"y":91.5},{"x":717.5,"y":487.2},{"x":585,"y":74.7},{"x":217.1,"y":376.6},{"x":330.4,"y":481.2},{"x":468.8,"y":313.3}],"obstacles":[{"x":299.5,"y":211.9,"w":137.3,"h":111},{"x":383.4,"y":174.1,"w":192.6,"h":94.5},{"x":252.4,"y":102.1,"w":96.8,"h":96.2}],"pegs":[{"x":524.8,"y":382.7,"r":23.8},{"x":651.7,"y":94.9,"r":23.4},{"x":464,"y":381.8,"r":23.5}],"gravity":600,"par":4},{"launcher":{"x":480,"y":520},"motes":[{"x":779.8,"y":459.1},{"x":685.1,"y":317.6},{"x":420.6,"y":359.1},{"x":142.6,"y":441.4},{"x":432.8,"y":430.5},{"x":831.2,"y":508.7},{"x":309.7,"y":495.5},{"x":874.7,"y":385},{"x":740.9,"y":397.6},{"x":643,"y":459.8},{"x":195.6,"y":291.8},{"x":796.3,"y":315.5},{"x":117.1,"y":328.6}],"obstacles":[{"x":356.1,"y":103.6,"w":122.4,"h":39.5},{"x":446,"y":149.7,"w":124,"h":113.8},{"x":270,"y":154.3,"w":201.8,"h":140.2},{"x":271.4,"y":268.6,"w":105.8,"h":85.1}],"pegs":[{"x":636.4,"y":369.8,"r":23.5},{"x":555.8,"y":380.6,"r":26.1},{"x":277.9,"y":91.6,"r":22.6}],"gravity":620,"par":4}];

  // —— 状态 ——
  function makeLevel(i) {
    var L = LEVELS[i] || LEVELS[LEVELS.length - 1];
    return {
      launcher: { x: L.launcher.x, y: L.launcher.y },
      gravity: L.gravity, par: L.par,
      obstacles: L.obstacles.map(function (o) { return { x: o.x, y: o.y, w: o.w, h: o.h }; }),
      pegs: L.pegs.map(function (p) { return { x: p.x, y: p.y, r: p.r }; }),
      motes: L.motes.map(function (m) { return { x: m.x, y: m.y, collected: false, fly: 0, fx: 0, fy: 0 }; })
    };
  }

  function createState(levelIdx, opt) {
    opt = opt || {};
    var L = makeLevel(levelIdx);
    return {
      level: levelIdx,
      launcher: L.launcher, gravity: L.gravity, par: L.par,
      obstacles: L.obstacles, pegs: L.pegs, motes: L.motes,
      ball: { x: L.launcher.x, y: L.launcher.y, vx: 0, vy: 0 },
      total: L.motes.length, collectedCount: 0,
      strokes: 0, score: 0, combo: 0, _lastCollT: -999, _ft: 0,
      status: 'ready', over: false, win: false, stars: 0,
      seed: opt.seed != null ? opt.seed : 1, _rng: opt.seed != null ? opt.seed : 1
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
    return { W: W, H: H, obs: st.obstacles, pegs: st.pegs, g: st.gravity };
  }

  // 反弹：边界 + 障碍矩形 + 反射柱；原地修改 b；返回是否反弹
  function collide(b, env) {
    var bounced = false;
    if (b.x < PR) { b.x = PR; if (b.vx < 0) { b.vx = -b.vx * REST; bounced = true; } }
    else if (b.x > env.W - PR) { b.x = env.W - PR; if (b.vx > 0) { b.vx = -b.vx * REST; bounced = true; } }
    if (b.y < PR) { b.y = PR; if (b.vy < 0) { b.vy = -b.vy * REST; bounced = true; } }
    else if (b.y > env.H - PR) { b.y = env.H - PR; if (b.vy > 0) { b.vy = -b.vy * REST; bounced = true; } }
    for (var i = 0; i < env.obs.length; i++) {
      var o = env.obs[i];
      var cx = Math.max(o.x, Math.min(b.x, o.x + o.w));
      var cy = Math.max(o.y, Math.min(b.y, o.y + o.h));
      var dx = b.x - cx, dy = b.y - cy, d2 = dx * dx + dy * dy;
      if (d2 < PR * PR) {
        if (d2 > 1e-6) {
          var d = Math.sqrt(d2), nx = dx / d, ny = dy / d, pen = PR - d;
          b.x += nx * pen; b.y += ny * pen;
          var vn = b.vx * nx + b.vy * ny;
          if (vn < 0) { b.vx -= (1 + REST) * vn * nx; b.vy -= (1 + REST) * vn * ny; bounced = true; }
        } else {
          var left = b.x - o.x, right = o.x + o.w - b.x, top = b.y - o.y, bot = o.y + o.h - b.y;
          var m = Math.min(left, right, top, bot);
          if (m === left) { b.x = o.x - PR; b.vx = -Math.abs(b.vx) * REST; }
          else if (m === right) { b.x = o.x + o.w + PR; b.vx = Math.abs(b.vx) * REST; }
          else if (m === top) { b.y = o.y - PR; b.vy = -Math.abs(b.vy) * REST; }
          else { b.y = o.y + o.h + PR; b.vy = Math.abs(b.vy) * REST; }
          bounced = true;
        }
      }
    }
    for (var j = 0; j < env.pegs.length; j++) {
      var p = env.pegs[j], pdx = b.x - p.x, pdy = b.y - p.y, pr = PR + p.r, pd2 = pdx * pdx + pdy * pdy;
      if (pd2 < pr * pr && pd2 > 1e-6) {
        var pd = Math.sqrt(pd2), pnx = pdx / pd, pny = pdy / pd, ppen = pr - pd;
        b.x += pnx * ppen; b.y += pny * ppen;
        var pvn = b.vx * pnx + b.vy * pny;
        if (pvn < 0) { b.vx -= (1 + PEG_REST) * pvn * pnx; b.vy -= (1 + PEG_REST) * pvn * pny; bounced = true; }
      }
    }
    return bounced;
  }

  function substep(b, env, dt) {
    var sp = Math.hypot(b.vx, b.vy);
    if (sp > 0) { var k = Math.max(0, 1 - DRAG * dt); b.vx *= k; b.vy *= k; }
    b.vy += env.g * dt;
    b.x += b.vx * dt; b.y += b.vy * dt;
    return collide(b, env);
  }

  // 主推进：dt 秒，子步 1/240 防穿墙；返回事件串
  function update(st, dt) {
    if (st.status !== 'rolling') return [];
    var env = buildEnv(st);
    var events = [], bounced = false;
    var steps = Math.max(1, Math.ceil(dt / (1 / 240)));
    var sdt = dt / steps;
    for (var s = 0; s < steps; s++) {
      if (substep(st.ball, env, sdt)) bounced = true;
      // 收集
      for (var i = 0; i < st.motes.length; i++) {
        var m = st.motes[i];
        if (m.collected) continue;
        var dx = st.ball.x - m.x, dy = st.ball.y - m.y;
        if (dx * dx + dy * dy < HIT * HIT) {
          m.collected = true; m.fly = 1; m.fx = st.ball.x; m.fy = st.ball.y;
          st.collectedCount++;
          if (st._ft - st._lastCollT <= COMBO_WINDOW) st.combo++; else st.combo = 1;
          st._lastCollT = st._ft;
          var mult = 1 + 0.6 * Math.min(st.combo - 1, 10);
          st.score += Math.round(BASE * mult);
          events.push({ type: 'collect', x: m.x, y: m.y, combo: st.combo, mult: mult });
          if (st.collectedCount >= st.total) {
            st.status = 'ready'; st.over = true; st.win = true;
            st.stars = starsFor(st.strokes, st.par);
            st.score += Math.max(0, (st.par * 4 - st.strokes)) * 150; // 效率奖励（挂 win）
            events.push({ type: 'win' });
            return events;
          }
        }
      }
      st._ft += sdt;
      if (Math.hypot(st.ball.vx, st.ball.vy) < V_MIN) {
        endShot(st); events.push({ type: 'stop' }); if (bounced) events.push({ type: 'wall' }); return events;
      }
      if (st._ft > MAX_FLIGHT) {
        endShot(st); events.push({ type: 'timeout' }); if (bounced) events.push({ type: 'wall' }); return events;
      }
    }
    if (bounced) events.push({ type: 'wall' });
    return events;
  }

  function endShot(st) {
    st.ball.x = st.launcher.x; st.ball.y = st.launcher.y;
    st.ball.vx = 0; st.ball.vy = 0; st.status = 'ready';
  }

  // 弹射
  function shoot(st, angle, power) {
    if (st.over || st.status !== 'ready') return { ok: false };
    power = Math.max(0, Math.min(1, power));
    if (power < 0.04) return { ok: false, why: 'weak' };
    var v0 = MINV + (MAXV - MINV) * power;
    st.ball.x = st.launcher.x; st.ball.y = st.launcher.y;
    st.ball.vx = Math.cos(angle) * v0; st.ball.vy = Math.sin(angle) * v0;
    st.strokes++; st.status = 'rolling'; st._ft = 0; st.combo = 0; st._lastCollT = -999;
    return { ok: true };
  }

  function settle(st, maxT) {
    var t = 0, dt = 1 / 120;
    while (st.status === 'rolling' && t < (maxT || 4)) { update(st, dt); t += dt; }
    return st;
  }

  // 轨迹模拟（揭示 + 预览共用，不收集）
  // 注意：必须用与真实 update 相同的 1/240 子步积分，否则反弹附近轨迹会漂。
  function simulate(st, angle, power, maxT) {
    var env = buildEnv(st);
    var v0 = MINV + (MAXV - MINV) * Math.max(0, Math.min(1, power));
    var b = { x: st.launcher.x, y: st.launcher.y, vx: Math.cos(angle) * v0, vy: Math.sin(angle) * v0 };
    var points = [{ x: b.x, y: b.y }], t = 0, acc = 0, dt = 1 / 240;
    while (t < (maxT || 2)) {
      substep(b, env, dt); t += dt; acc += dt;
      if (acc >= 0.05) { points.push({ x: b.x, y: b.y }); acc = 0; }
      if (Math.hypot(b.vx, b.vy) < V_MIN) break;
    }
    return { points: points };
  }

  // 预测一次发射能收集到的「未收集」光点下标（强 AI 评估）
  // 必须与真实 update 同积分步（1/240），且每颗光点只计一次（去重），否则会出现 n 虚高导致 AI 死循环。
  function predictShot(st, angle, power) {
    var env = buildEnv(st);
    var v0 = MINV + (MAXV - MINV) * Math.max(0, Math.min(1, power));
    var b = { x: st.launcher.x, y: st.launcher.y, vx: Math.cos(angle) * v0, vy: Math.sin(angle) * v0 };
    var collected = [], t = 0, dt = 1 / 240;
    while (t < MAX_FLIGHT) {
      substep(b, env, dt); t += dt;
      for (var i = 0; i < st.motes.length; i++) {
        var m = st.motes[i];
        if (m.collected || m._pd) continue;
        var dx = b.x - m.x, dy = b.y - m.y;
        if (dx * dx + dy * dy < HIT * HIT) { collected.push(i); m._pd = true; }
      }
      if (Math.hypot(b.vx, b.vy) < V_MIN) break;
    }
    // 还原（predict 不污染真实状态）
    for (var k = 0; k < collected.length; k++) st.motes[collected[k]]._pd = false;
    return { collected: collected };
  }

  function starsFor(strokes, par) {
    if (strokes <= par) return 3;
    if (strokes <= par + Math.ceil(par * 0.7)) return 2;
    return 1;
  }

  // —— AI 对照 ——
  // 强 AI：贪心，每杆选「当前未收集里能一次扫到最多」的 (angle,power)。
  // 若没有直接命中的发射，退而求其次选「离未收集光点最近」的发射持续推进。
  function bestLaunch(st) {
    var angles = [], powers = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0];
    for (var a = 0; a < Math.PI * 2 - 1e-6; a += Math.PI / 40) angles.push(a);
    var bestN = -1, bestA = 0, bestP = 0.6;
    var bestD = Infinity, bestDA = 0, bestDP = 0.6;
    for (var ci = 0; ci < angles.length; ci++) {
      for (var pi = 0; pi < powers.length; pi++) {
        var r = predictShot(st, angles[ci], powers[pi]);
        if (r.collected.length > bestN) { bestN = r.collected.length; bestA = angles[ci]; bestP = powers[pi]; }
        // 记录最近逼近（兜底）
        var sim = simulate(st, angles[ci], powers[pi]);
        var pts = sim.points, md = Infinity;
        for (var k = 0; k < st.motes.length; k++) {
          var m = st.motes[k]; if (m.collected) continue;
          for (var q = 0; q < pts.length; q++) {
            var dd = Math.hypot(pts[q].x - m.x, pts[q].y - m.y);
            if (dd < md) md = dd;
          }
        }
        if (md < bestD) { bestD = md; bestDA = angles[ci]; bestDP = powers[pi]; }
      }
    }
    if (bestN > 0) return { angle: bestA, power: bestP, n: bestN };
    return { angle: bestDA, power: bestDP, n: 0 };
  }

  function aiStep(st, kind) {
    if (st.over) return { type: 'done' };
    if (kind === 'noop') return { type: 'noop' };
    if (kind === 'random') return { type: 'shoot', angle: rng(st) * Math.PI * 2, power: 0.4 + rng(st) * 0.6 };
    if (kind === 'strong') {
      var b = bestLaunch(st);
      if (b.n <= 0) return { type: 'noop' };
      return { type: 'shoot', angle: b.angle, power: b.power };
    }
    return { type: 'noop' };
  }

  function runAI(st, kind, maxLaunches) {
    var s = 0;
    while (!st.over && s < (maxLaunches || 80)) {
      var act = aiStep(st, kind);
      if (act.type === 'shoot') { shoot(st, act.angle, act.power); settle(st, 8); }
      else break;
      s++;
    }
    return st;
  }

  // 收集进度（浏览器探针用）
  function collectedRatio(st) { return st.total ? st.collectedCount / st.total : 0; }

  var API = {
    W: W, H: H, PR: PR, REST: REST, PEG_REST: PEG_REST, DRAG: DRAG, V_MIN: V_MIN,
    MAX_FLIGHT: MAX_FLIGHT, MINV: MINV, MAXV: MAXV, MAXPULL: MAXPULL,
    R_COL: R_COL, MR: MR, HIT: HIT, COMBO_WINDOW: COMBO_WINDOW, BASE: BASE,
    LEVELS: LEVELS,
    makeLevel: makeLevel, createState: createState, rng: rng, inRect: inRect,
    buildEnv: buildEnv, collide: collide, substep: substep, update: update,
    shoot: shoot, settle: settle, simulate: simulate, predictShot: predictShot,
    starsFor: starsFor, bestLaunch: bestLaunch, aiStep: aiStep, runAI: runAI,
    collectedRatio: collectedRatio
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  global.SC318_GAME = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
