/*
 * 340-marblestar · 游戏核心逻辑（纯逻辑 UMD，可在 Node 直接 require 跑冒烟）
 * 设计骨架：试菜(瞄准+轨迹预览) + 收集驱动；机制元=生成→放置→位移→侦测→标量调整→合并
 * 视觉基调：蓝绿夜空留白 × 朱柿唯一暖点
 * 坐标系：逻辑空间 720×960（竖屏），渲染层再做缩放适配，保证模拟与目标无关、可复现。
 */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) module.exports = factory();
  else (typeof self !== "undefined" ? self : this).Game = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // —— 逻辑常量（与渲染解耦）——
  var LW = 720, LH = 960;
  var LAUNCHER = { x: LW / 2, y: LH - 64 };
  var ORB_R = 14, MOTE_R = 16;
  var TAU = 1.6;          // 速度衰减时间常数（秒）
  var WALL_E = 0.985;     // 墙壁回弹系数
  var STOP_SPEED = 36;    // 低于此速判定停止
  var MAX_FLIGHT = 6.0;   // 单次飞行安全上限（秒）
  var PREVIEW_DT = 1 / 90;

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 只读弹道模拟：从 (sx,sy) 以 angle/power 发射，返回沿途收集到的 mote id 列表（不修改 motes）
  function simulate(motes, sx, sy, angle, power, maxT) {
    var speed = 380 + power * 640;
    var x = sx, y = sy, vx = Math.cos(angle) * speed, vy = Math.sin(angle) * speed;
    var dt = 1 / 120, t = 0, collected = [];
    var limit = maxT || MAX_FLIGHT;
    while (t < limit) {
      var f = Math.exp(-dt / TAU);
      vx *= f; vy *= f;
      x += vx * dt; y += vy * dt;
      if (x < ORB_R) { x = ORB_R; vx = -vx * WALL_E; }
      else if (x > LW - ORB_R) { x = LW - ORB_R; vx = -vx * WALL_E; }
      if (y < ORB_R) { y = ORB_R; vy = -vy * WALL_E; }
      else if (y > LH - ORB_R) { y = LH - ORB_R; vy = -vy * WALL_E; }
      for (var i = 0; i < motes.length; i++) {
        var m = motes[i];
        if (m.got) continue;
        var dx = x - m.x, dy = y - m.y;
        var rr = ORB_R + MOTE_R;
        if (dx * dx + dy * dy <= rr * rr) collected.push(m.id);
      }
      t += dt;
      if (Math.hypot(vx, vy) < STOP_SPEED) break;
    }
    return collected;
  }

  // 贪心求解器：从发射台反复选「单发收集最多」的角度/力度，验证关卡可解（用于关卡生成与冒烟）
  function greedySolve(motes, budget) {
    var works = motes.map(function (m) { return { id: m.id, x: m.x, y: m.y, got: false }; });
    var launches = 0;
    var powers = [0.5, 0.72, 1.0];
    while (works.some(function (m) { return !m.got; }) && launches < budget) {
      var best = null;
      for (var pi = 0; pi < powers.length; pi++) {
        for (var a = 0; a < 720; a++) {
          var ang = (a / 720) * Math.PI * 2;
          var c = simulate(works, LAUNCHER.x, LAUNCHER.y, ang, powers[pi]);
          if (!best || c.length > best.c.length) best = { ang: ang, p: powers[pi], c: c };
        }
      }
      if (!best || best.c.length === 0) break;
      best.c.forEach(function (id) {
        for (var i = 0; i < works.length; i++) if (works[i].id === id) works[i].got = true;
      });
      launches++;
    }
    var cleared = !works.some(function (m) { return !m.got; });
    return { cleared: cleared, launchesUsed: launches };
  }

  function genLevels() {
    var Ns = [4, 5, 6, 7, 9, 11, 12, 14];
    var levels = [];
    var seed = 20261003;
    for (var li = 0; li < Ns.length; li++) {
      var N = Ns[li];
      var def = null;
      for (var attempt = 0; attempt < 600; attempt++) {
        var rng = mulberry32(seed + li * 1313 + attempt * 17);
        var motes = [];
        var mx = 70, top = 130, bot = LH - 150;
        var ok = true;
        for (var k = 0; k < N; k++) {
          var x, y, tries = 0;
          do {
            x = mx + rng() * (LW - 2 * mx);
            y = top + rng() * (bot - top);
            tries++;
          } while (tries < 80 && motes.some(function (m) { return Math.hypot(m.x - x, m.y - y) < 72; }));
          motes.push({ id: k, x: x, y: y, got: false });
        }
        var budget = N + 1;
        var res = greedySolve(motes, budget);
        if (res.cleared) {
          def = { id: li, N: N, budget: budget, motes: motes.map(function (m) { return { id: m.id, x: m.x, y: m.y, got: false }; }), bestStars: 0, bestLaunches: 0 };
          break;
        }
      }
      if (!def) {
        // 兜底：理论上不会走到（600 次重试足够）
        def = { id: li, N: N, budget: N + 2, motes: motes.map(function (m) { return { id: m.id, x: m.x, y: m.y, got: false }; }), bestStars: 0, bestLaunches: 0 };
      }
      levels.push(def);
    }
    return levels;
  }

  var LEVELS = genLevels();

  function Game() {
    this.trail = [];
    this.events = [];
    this.orb = { x: LAUNCHER.x, y: LAUNCHER.y, vx: 0, vy: 0, active: false };
    this.loadLevel(0);
  }

  Game.LEVELS = LEVELS;
  Game.LW = LW; Game.LH = LH; Game.LAUNCHER = LAUNCHER;
  Game.ORB_R = ORB_R; Game.MOTE_R = MOTE_R;
  Game.simulate = simulate;
  Game.greedySolve = greedySolve;

  Game.prototype.loadLevel = function (i) {
    if (i < 0) i = 0;
    if (i >= LEVELS.length) i = LEVELS.length - 1;
    this.levelIndex = i;
    var def = LEVELS[i];
    this.level = def;
    this.N = def.N;
    this.motes = def.motes.map(function (m) { return { id: m.id, x: m.x, y: m.y, got: false }; });
    this.launchesLeft = def.budget;
    this.score = 0;
    this.collected = 0;
    this.comboShot = 0;
    this.collectOrder = [];
    this.stars = 0;
    this.orb = { x: LAUNCHER.x, y: LAUNCHER.y, vx: 0, vy: 0, active: false };
    this.trail.length = 0;
    this.events.length = 0;
    this.status = "aim";
    return this;
  };

  Game.prototype.reset = function () { return this.loadLevel(this.levelIndex); };

  Game.prototype.next = function () {
    if (this.levelIndex < LEVELS.length - 1) return this.loadLevel(this.levelIndex + 1);
    return this.loadLevel(this.levelIndex);
  };

  Game.prototype.launchesUsed = function () { return this.level.budget - this.launchesLeft; };

  Game.prototype.fire = function (angle, power) {
    if (this.status !== "aim") return false;
    if (this.launchesLeft <= 0) return false;
    if (power < 0) power = 0; if (power > 1) power = 1;
    this.launchesLeft--;
    var speed = 380 + power * 640;
    this.orb = { x: LAUNCHER.x, y: LAUNCHER.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, active: true };
    this.comboShot = 0;
    this.status = "flying";
    return true;
  };

  Game.prototype._substep = function (dt) {
    var o = this.orb;
    var f = Math.exp(-dt / TAU);
    o.vx *= f; o.vy *= f;
    o.x += o.vx * dt; o.y += o.vy * dt;
    if (o.x < ORB_R) { o.x = ORB_R; o.vx = -o.vx * WALL_E; }
    else if (o.x > LW - ORB_R) { o.x = LW - ORB_R; o.vx = -o.vx * WALL_E; }
    if (o.y < ORB_R) { o.y = ORB_R; o.vy = -o.vy * WALL_E; }
    else if (o.y > LH - ORB_R) { o.y = LH - ORB_R; o.vy = -o.vy * WALL_E; }
    this.trail.push({ x: o.x, y: o.y });
    if (this.trail.length > 28) this.trail.shift();
    for (var i = 0; i < this.motes.length; i++) {
      var m = this.motes[i];
      if (m.got) continue;
      var dx = o.x - m.x, dy = o.y - m.y, rr = ORB_R + MOTE_R;
      if (dx * dx + dy * dy <= rr * rr) {
        m.got = true;
        this.comboShot++;
        this.collected++;
        this.score += 100 * this.comboShot;
        this.collectOrder.push({ x: m.x, y: m.y });
        this.events.push({ type: "collect", x: m.x, y: m.y, combo: this.comboShot, idx: m.id });
      }
    }
    if (Math.hypot(o.vx, o.vy) < STOP_SPEED) this._endShot();
  };

  Game.prototype._endShot = function () {
    this.orb.active = false;
    this.trail.length = 0;
    if (this.motes.every(function (m) { return m.got; })) {
      this.status = "won";
      this._computeStars();
      this.events.push({ type: "won" });
    } else if (this.launchesLeft <= 0) {
      this.status = "lost";
      this.events.push({ type: "lost" });
    } else {
      this.status = "aim";
    }
  };

  Game.prototype._computeStars = function () {
    var eff = this.N / this.launchesUsed();
    var stars = 1;
    if (eff >= 1.6) stars = 3;
    else if (eff >= 1.1) stars = 2;
    this.stars = stars;
  };

  Game.prototype.update = function (dt) {
    if (this.status !== "flying") return;
    if (dt <= 0) return;
    var steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    var sdt = dt / steps;
    for (var s = 0; s < steps; s++) {
      this._substep(sdt);
      if (this.status !== "flying") break;
    }
  };

  // 轨迹预览：从发射台以 angle/power 发射，返回采样点与预测收集数（只读）
  Game.prototype.preview = function (angle, power) {
    var speed = 380 + power * 640;
    var x = LAUNCHER.x, y = LAUNCHER.y, vx = Math.cos(angle) * speed, vy = Math.sin(angle) * speed;
    var pts = [{ x: x, y: y }], t = 0, collected = 0;
    while (t < MAX_FLIGHT && pts.length < 150) {
      var f = Math.exp(-PREVIEW_DT / TAU);
      vx *= f; vy *= f;
      x += vx * PREVIEW_DT; y += vy * PREVIEW_DT;
      if (x < ORB_R) { x = ORB_R; vx = -vx * WALL_E; }
      else if (x > LW - ORB_R) { x = LW - ORB_R; vx = -vx * WALL_E; }
      if (y < ORB_R) { y = ORB_R; vy = -vy * WALL_E; }
      else if (y > LH - ORB_R) { y = LH - ORB_R; vy = -vy * WALL_E; }
      for (var i = 0; i < this.motes.length; i++) {
        var m = this.motes[i]; if (m.got) continue;
        var dx = x - m.x, dy = y - m.y, rr = ORB_R + MOTE_R;
        if (dx * dx + dy * dy <= rr * rr) collected++;
      }
      pts.push({ x: x, y: y }); t += PREVIEW_DT;
      if (Math.hypot(vx, vy) < STOP_SPEED) break;
    }
    return { points: pts, collectCount: collected };
  };

  return Game;
});
