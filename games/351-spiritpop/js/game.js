/* 351-spiritpop · 弹灵 · 一筐星
 * 纯逻辑层（零 DOM / 零 Canvas），UMD 包装，可被 Node require 做冒烟。
 * 设计：暗夜竞技场里弹射朱柿暖核，命中飘动的各族灵体收入图鉴；连击越长分越高。
 *   循环：行李箱（收集·图鉴留存）+ 陪练（回合越高灵体越快）
 *   机制元：生成→位移→侦测→标量调整→揭示（跨 建立·改写·转流·重构 4 类）
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Game351 = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // —— 物理常量 ——
  const W = 760, H = 480;            // 逻辑画布尺寸
  const LAUNCHER = { x: W / 2, y: H - 38 };
  const G = 1100;                   // 重力 px/s^2
  const WALL_E = 0.55;              // 墙体回弹（低反弹→弹道接近真实抛射，命中靠瞄准）
  const MAX_SPEED = 980;            // 满力初速
  const MIN_SPEED = 330;            // 最小出射速度
  const PROJ_R = 11;
  const SETTLE_SPEED = 70;          // 低于此速且贴地视为停下
  const LIFETIME = 3.6;             // 单发最长存活（短→不横扫全场，命中靠真瞄准）
  const COMBO_CAP = 36;
  const COMBO_STEP = 0.26;          // 每连击 +26%（连击越长分越高，拉大技巧梯度）

  // —— 物种表（收集·图鉴） ——
  const SPECIES = [
    { id: "ember", name: "焰灵", color: "#C4553B", glow: "#E98A5E", base: 100, note: "性子急，撞上来就认了。" },
    { id: "frost", name: "霜灵", color: "#8FD3E8", glow: "#BDEBF6", base: 100, note: "慢半拍，但从不走丢。" },
    { id: "breeze", name: "风灵", color: "#9BE8A0", glow: "#C8F5CC", base: 100, note: "来去都没声，你差点就错过了。" },
    { id: "tide", name: "潮灵", color: "#6FA8E0", glow: "#A6CCF2", base: 160, note: "贴着边走，却最记得回家的路。" },
    { id: "volt", name: "雷灵", color: "#C79BF0", glow: "#E0C8F8", base: 160, note: "一闪就不见，留一道余光给你。" },
    { id: "star", name: "星灵", color: "#F0CE6B", glow: "#F8E59A", base: 260, note: "难得，所以你记了好久。" },
    { id: "stone", name: "岩灵", color: "#C9A88A", glow: "#E2C9AF", base: 100, note: "笨重，但踩实了就不动。" },
    { id: "moon", name: "月灵", color: "#E8EAF0", glow: "#FFFFFF", base: 260, note: "最稀，只在你静下来时才显形。" },
  ];
  const SPECIES_BY_ID = {};
  SPECIES.forEach((s) => (SPECIES_BY_ID[s.id] = s));

  // —— 波次配置（递进：数量↑ 速度↑） ——
  const WAVES = [
    { count: 6, ammo: 7, speed: 46, time: 22 },
    { count: 7, ammo: 8, speed: 56, time: 22 },
    { count: 8, ammo: 9, speed: 68, time: 22 },
    { count: 9, ammo: 10, speed: 82, time: 22 },
    { count: 10, ammo: 11, speed: 98, time: 22 },
  ];

  // —— 种子 RNG（mulberry32） ——
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function Game(opts) {
    opts = opts || {};
    this.seed = opts.seed != null ? opts.seed >>> 0 : (Date.now() >>> 0);
    this.rng = mulberry32(this.seed);
    this.best = opts.best || 0;
    this.persistCodex = opts.codex ? opts.codex.slice() : []; // 跨局已发现物种
    this._events = [];
    this.st = null;
    this.reset();
  }

  Game.prototype.reset = function () {
    this.st = {
      phase: "menu",            // menu | playing | wavebreak | over
      wave: 0,
      maxWave: WAVES.length,
      ammo: 0,
      maxAmmo: 0,
      score: 0,
      combo: 0,
      bestCombo: 0,
      comboPeak: 0,
      creatures: [],
      projectile: null,
      aim: { angle: 0, power: 0, active: false },
      launcher: { x: LAUNCHER.x, y: LAUNCHER.y },
      collectedBySpecies: {},
      totalSpawned: 0,
      totalCollected: 0,
      totalAvailable: 0,
      codex: {},                // id -> true（本局发现）
      waveTime: 0,
      waveBreakT: 0,
      waveBreakNext: 0,
      stats: { shots: 0, hits: 0, misses: 0 },
      result: null,
      stars: 0,
      best: this.best,
      launchHits: 0,           // 当前这一发已命中数
      lastUnlock: null,
    };
    return this;
  };

  Game.prototype.drainEvents = function () {
    const e = this._events; this._events = []; return e;
  };
  Game.prototype._emit = function (ev) { this._events.push(ev); };

  Game.prototype.start = function () {
    this.reset();
    this.st.phase = "playing";
    this._spawnWave(1);
    this._emit({ type: "wave", wave: 1, total: WAVES.length });
    return this;
  };

  Game.prototype._rand = function (a, b) { return a + (b - a) * this.rng(); };

  Game.prototype._spawnWave = function (n) {
    const cfg = WAVES[n - 1];
    const s = this.st;
    s.wave = n;
    s.maxAmmo = cfg.ammo;
    s.ammo = cfg.ammo;
    s.waveTime = cfg.time;
    s.creatures = [];
    s.projectile = null;
    const margin = 70;
    for (let i = 0; i < cfg.count; i++) {
      const sp = SPECIES[(this.rng() * SPECIES.length) | 0];
      const ang = this._rand(0, Math.PI * 2);
      const x = this._rand(margin, W - margin);
      const y = this._rand(70, H - margin - 40);
      s.creatures.push({
        id: i,
        x, y,
        vx: Math.cos(ang) * cfg.speed,
        vy: Math.sin(ang) * cfg.speed,
        r: 13,
        species: sp.id,
        alive: true,
        phase: this._rand(0, Math.PI * 2),
        bob: this._rand(0, Math.PI * 2),
        steerT: this._rand(0.2, 0.7),
        speed: cfg.speed,
      });
    }
    s.totalSpawned += cfg.count;
    s.totalAvailable += cfg.count;
  };

  // 瞄准：angle 自正上方起，正为右；power∈[0,1]
  Game.prototype.setAim = function (angle, power) {
    this.st.aim.angle = angle;
    this.st.aim.power = clamp(power, 0, 1);
  };
  Game.prototype.setAimActive = function (on) { this.st.aim.active = !!on; };

  Game.prototype.launch = function () {
    const s = this.st;
    if (s.phase !== "playing") return false;
    if (s.ammo <= 0 || s.projectile) return false;
    const speed = MIN_SPEED + s.aim.power * (MAX_SPEED - MIN_SPEED);
    const a = s.aim.angle;
    const vx = Math.sin(a) * speed;
    const vy = -Math.cos(a) * speed;
    s.projectile = {
      x: s.launcher.x, y: s.launcher.y,
      vx, vy, r: PROJ_R, age: 0, trail: [],
    };
    s.ammo--;
    s.launchHits = 0;
    s.stats.shots++;
    this._emit({ type: "launch", x: s.launcher.x, y: s.launcher.y, vx, vy, power: s.aim.power });
    return true;
  };

  // 物理积分（纯函数式，用于轨迹预测与真实步进）
  function integrate(p, dt) {
    p.vy += G * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    // 墙
    if (p.x < p.r) { p.x = p.r; p.vx = -p.vx * WALL_E; }
    else if (p.x > W - p.r) { p.x = W - p.r; p.vx = -p.vx * WALL_E; }
    if (p.y < p.r) { p.y = p.r; p.vy = -p.vy * WALL_E; }
    else if (p.y > H - p.r) { p.y = H - p.r; p.vy = -p.vy * WALL_E; }
  }

  Game.prototype._stepProjectile = function (dt) {
    const s = this.st;
    const p = s.projectile;
    if (!p) return;
    p.age += dt;
    p.trail.push({ x: p.x, y: p.y });
    if (p.trail.length > 18) p.trail.shift();
    // 子步进防穿透
    const steps = 3;
    const h = dt / steps;
    for (let k = 0; k < steps; k++) {
      integrate(p, h);
      // 命中检测
      for (const c of s.creatures) {
        if (!c.alive) continue;
        const dx = c.x - p.x, dy = c.y - p.y;
        const rr = c.r + p.r;
        if (dx * dx + dy * dy <= rr * rr) {
          this._collect(c);
        }
      }
      if (!s.projectile) break; // 已被收尾清除
    }
    // 收尾判定
    const speed = Math.hypot(p.vx, p.vy);
    const settled = p.age >= LIFETIME || (p.y > H - p.r - 6 && speed < SETTLE_SPEED);
    if (settled) this._settleProjectile();
  };

  Game.prototype._collect = function (c) {
    const s = this.st;
    c.alive = false;
    const sp = SPECIES_BY_ID[c.species];
    const mult = 1 + COMBO_STEP * Math.min(s.combo, COMBO_CAP);
    const gained = Math.round(sp.base * mult);
    s.score += gained;
    s.combo++;
    if (s.combo > s.comboPeak) s.comboPeak = s.combo;
    s.collectedBySpecies[c.species] = (s.collectedBySpecies[c.species] || 0) + 1;
    s.totalCollected++;
    s.stats.hits++;
    s.launchHits++;
    let unlocked = false;
    if (!s.codex[c.species]) { s.codex[c.species] = true; unlocked = true; }
    this._emit({ type: "hit", x: c.x, y: c.y, species: c.species, color: sp.color, glow: sp.glow, gained, combo: s.combo, mult, unlocked });
    if (unlocked) this._emit({ type: "unlock", species: c.species, name: sp.name, note: sp.note });
    s.lastUnlock = unlocked ? c.species : s.lastUnlock;
  };

  Game.prototype._settleProjectile = function () {
    const s = this.st;
    if (!s.projectile) return;
    const hadHits = s.launchHits > 0;
    s.projectile = null;
    if (!hadHits) {
      s.combo = 0;
      s.stats.misses++;
      this._emit({ type: "miss" });
    }
    // 波次收尾
    const alive = s.creatures.filter((c) => c.alive).length;
    if (s.ammo <= 0 || alive === 0) this._endWave();
  };

  Game.prototype._endWave = function () {
    const s = this.st;
    if (s.wave >= s.maxWave) {
      this._over();
    } else {
      s.phase = "wavebreak";
      s.waveBreakT = 1.5;
      s.waveBreakNext = s.wave + 1;
      this._emit({ type: "wavebreak", next: s.waveBreakNext });
    }
  };

  Game.prototype._over = function () {
    const s = this.st;
    s.phase = "over";
    const ratio = s.totalAvailable > 0 ? s.totalCollected / s.totalAvailable : 0;
    let stars = 1;
    if (ratio >= 0.9) stars = 3;
    else if (ratio >= 0.6) stars = 2;
    s.stars = stars;
    if (s.score > s.best) s.best = s.score;
    const discovered = Object.keys(s.codex);
    s.result = {
      score: s.score, best: s.best, ratio, stars,
      collected: s.totalCollected, available: s.totalAvailable,
      comboPeak: s.comboPeak, discovered, newCount: discovered.length,
      shots: s.stats.shots, hits: s.stats.hits,
    };
    this._emit({ type: "over", result: s.result });
  };

  Game.prototype._stepCreatures = function (dt) {
    const s = this.st;
    for (const c of s.creatures) {
      if (!c.alive) continue;
      c.bob += dt * 2.2;
      c.steerT -= dt;
      if (c.steerT <= 0) {
        c.steerT = this._rand(0.4, 1.1);
        const a = this._rand(0, Math.PI * 2);
        c.vx = Math.cos(a) * c.speed;
        c.vy = Math.sin(a) * c.speed;
      }
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      const m = 40;
      if (c.x < m) { c.x = m; c.vx = Math.abs(c.vx); }
      else if (c.x > W - m) { c.x = W - m; c.vx = -Math.abs(c.vx); }
      if (c.y < m) { c.y = m; c.vy = Math.abs(c.vy); }
      else if (c.y > H - m) { c.y = H - m; c.vy = -Math.abs(c.vy); }
    }
  };

  Game.prototype.step = function (dt) {
    dt = clamp(dt, 0, 1 / 20);
    const s = this.st;
    if (s.phase === "playing") {
      s.waveTime -= dt;
      this._stepCreatures(dt);
      if (s.projectile) this._stepProjectile(dt);
      if (s.waveTime <= 0 && !s.projectile) {
        // 时间到强制收尾（noop 也能推进波次）
        const alive = s.creatures.filter((c) => c.alive).length;
        if (alive > 0 || s.ammo > 0) this._endWave();
      }
    } else if (s.phase === "wavebreak") {
      s.waveBreakT -= dt;
      if (s.waveBreakT <= 0) {
        this._spawnWave(s.waveBreakNext);
        s.phase = "playing";
        this._emit({ type: "wave", wave: s.waveBreakNext, total: s.maxWave });
      }
    }
  };

  // —— 轨迹预测（与真实积分同源） ——
  Game.prototype.previewTrajectory = function (maxPoints) {
    const s = this.st;
    const speed = MIN_SPEED + s.aim.power * (MAX_SPEED - MIN_SPEED);
    const a = s.aim.angle;
    const p = { x: s.launcher.x, y: s.launcher.y, vx: Math.sin(a) * speed, vy: -Math.cos(a) * speed, r: PROJ_R };
    const pts = [];
    const dt = 1 / 90;
    for (let i = 0; i < 150; i++) {
      integrate(p, dt);
      if (i % 3 === 0) pts.push({ x: p.x, y: p.y });
      if (p.age >= LIFETIME || (p.y > H - p.r - 6 && Math.hypot(p.vx, p.vy) < SETTLE_SPEED)) break;
      p.age += dt;
    }
    if (maxPoints && pts.length > maxPoints) return pts.slice(0, maxPoints);
    return pts;
  };

  // —— 自动瞄准（供强 AI / 探针） ——
  Game.prototype.autoAim = function (target) {
    const s = this.st;
    const lx = s.launcher.x, ly = s.launcher.y;
    // 预判提前量
    const dist = Math.hypot(target.x - lx, target.y - ly);
    const tEst = dist / 600;
    const px = target.x + target.vx * tEst;
    const py = target.y + target.vy * tEst;
    const a0 = Math.atan2(px - lx, ly - py); // 自正上方起，右为正
    let best = null;
    const tryAngle = (ang, power) => {
      const speed = MIN_SPEED + power * (MAX_SPEED - MIN_SPEED);
      const p = { x: lx, y: ly, vx: Math.sin(ang) * speed, vy: -Math.cos(ang) * speed, r: PROJ_R };
      let minD = 1e9;
      const dt = 1 / 90;
      for (let i = 0; i < 150; i++) {
        integrate(p, dt);
        const d = Math.hypot(p.x - target.x, p.y - target.y);
        if (d < minD) minD = d;
        if (p.age >= LIFETIME) break;
        p.age += dt;
      }
      if (!best || minD < best.d) best = { angle: ang, power, d: minD };
    };
    const powers = [0.65, 0.8, 0.92, 1.0];
    for (let pi = 0; pi < powers.length; pi++)
      for (let da = -0.30; da <= 0.30; da += 0.04) tryAngle(a0 + da, powers[pi]);
    return best;
  };

  Game.prototype.aiStrongLaunch = function () {
    const s = this.st;
    if (s.phase !== "playing" || s.projectile || s.ammo <= 0) return false;
    let nearest = null, nd = 1e9;
    for (const c of s.creatures) {
      if (!c.alive) continue;
      const d = Math.hypot(c.x - s.launcher.x, c.y - s.launcher.y);
      if (d < nd) { nd = d; nearest = c; }
    }
    if (!nearest) return false;
    const aim = this.autoAim(nearest);
    if (!aim) return false;
    this.setAim(aim.angle, aim.power);
    return this.launch();
  };

  Game.prototype.aiRandomLaunch = function () {
    const s = this.st;
    if (s.phase !== "playing" || s.projectile || s.ammo <= 0) return false;
    // 模拟“乱打的玩家”：角度大幅乱扫（含大量无效方向），力度忽高忽低
    const a = this._rand(-1.4, 1.4);
    const p = this._rand(0.3, 1.0);
    this.setAim(a, p);
    return this.launch();
  };

  // 暴露常量给渲染层
  Game.W = W; Game.H = H; Game.LAUNCHER = LAUNCHER;
  Game.SPECIES = SPECIES; Game.SPECIES_BY_ID = SPECIES_BY_ID;
  Game.WAVES = WAVES;

  return { Game, SPECIES, SPECIES_BY_ID, WAVES, W, H, LAUNCHER };
});
