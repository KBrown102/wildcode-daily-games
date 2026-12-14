/*
 * 星守 · 守住微光  —  纯逻辑核心（无 DOM）
 * 可在浏览器 <script> 或 Node require 下使用。
 * 负责：模拟、碰撞、计分、波次、掉落、状态机；不含任何渲染/输入/声音。
 */
(function (global) {
  'use strict';

  function rand(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function dist2(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }

  function StarfallCore(opts) {
    opts = opts || {};
    this.W = opts.w || 480;
    this.H = opts.h || 800;
    this.input = { pointerX: null, usePointer: false, left: false, right: false };
    this.reset();
  }

  StarfallCore.prototype.reset = function () {
    var W = this.W, H = this.H;
    this.ship = { x: W / 2, y: H - 92, w: 46, h: 30, blink: 0 };
    this.bullets = [];
    this.enemies = [];
    this.particles = [];
    this.powerups = [];
    this.stars = [];
    for (var i = 0; i < 64; i++) {
      this.stars.push({ x: rand(0, W), y: rand(0, H), z: rand(0.3, 1), r: rand(0.5, 1.9) });
    }
    this.score = 0;
    this.best = this.best || 0;
    this.wave = 0;
    this.lives = 3;
    this.combo = 0;
    this.comboTimer = 0;
    this.fireTimer = 0;
    this.fireInterval = 0.26;
    this.spread = false;
    this.invuln = 0;
    this.over = false;
    this.started = false;
    this.spawnedThisWave = 0;
    this.quota = 0;
    this.spawnInterval = 1;
    this.spawnTimer = 0;
    this.enemySpeed = 50;
    this.banner = '';
    this.bannerTimer = 0;
    this.shake = 0;
    this.events = [];
    this.kills = 0;
  };

  StarfallCore.prototype.setBest = function (b) { this.best = b || 0; };

  StarfallCore.prototype.start = function () {
    if (this.started && !this.over) return;
    this.reset();
    this.started = true;
    this._nextWave();
  };

  StarfallCore.prototype._nextWave = function () {
    this.wave++;
    this.quota = Math.min(42, 8 + this.wave * 2);
    this.spawnedThisWave = 0;
    this.spawnInterval = Math.max(0.30, 1.05 - this.wave * 0.06);
    this.spawnTimer = 0.3;
    this.enemySpeed = 44 + this.wave * 7;
    this.banner = '第 ' + this.wave + ' 波';
    this.bannerTimer = 1.5;
    this.events.push({ t: 'wave', wave: this.wave });
  };

  StarfallCore.prototype._spawnEnemy = function () {
    var W = this.W, H = this.H;
    var heavy = Math.random() < 0.25;
    var r = heavy ? rand(24, 30) : rand(13, 19);
    var x = rand(r + 6, W - r - 6);
    this.enemies.push({
      x: x, y: -r - 4, r: r,
      vx: rand(-34, 34),
      vy: this.enemySpeed * (heavy ? 0.72 : 1),
      heavy: heavy, hp: heavy ? 2 : 1,
      phase: rand(0, 6.28), wob: rand(8, 22)
    });
    this.spawnedThisWave++;
  };

  StarfallCore.prototype._fire = function () {
    var sx = this.ship.x, sy = this.ship.y - this.ship.h / 2 - 2;
    if (this.spread) {
      var angs = [-0.2, 0, 0.2];
      for (var i = 0; i < 3; i++) {
        var a = angs[i];
        this.bullets.push({ x: sx, y: sy, vx: Math.sin(a) * 640, vy: Math.cos(a) * -640, r: 4 });
      }
    } else {
      this.bullets.push({ x: sx, y: sy, vx: 0, vy: -640, r: 4 });
    }
    this.events.push({ t: 'fire' });
  };

  StarfallCore.prototype._kill = function (e) {
    this.kills++;
    this.combo++;
    this.comboTimer = 2.6;
    var base = (e.heavy ? 25 : 10) + this.wave * 2;
    var mult = 1 + Math.floor(this.combo / 4) * 0.5;
    this.score += Math.round(base * mult);
    this._burst(e.x, e.y, e.heavy ? 16 : 10, e.heavy ? '#ffd27a' : '#9fe8ff');
    this.events.push({ t: 'pop', x: e.x, y: e.y, combo: this.combo });
    if (Math.random() < 0.09) this._dropPower(e.x, e.y);
  };

  StarfallCore.prototype._dropPower = function (x, y) {
    var r = Math.random();
    var type = r < 0.34 ? 'spread' : (r < 0.67 ? 'rapid' : 'life');
    if (type === 'life' && this.lives >= 5) type = 'rapid';
    this.powerups.push({ x: x, y: y, vy: 78, r: 12, type: type, spin: 0 });
  };

  StarfallCore.prototype._applyPower = function (p) {
    if (p.type === 'spread') { this.spread = true; }
    else if (p.type === 'rapid') { this.fireInterval = Math.max(0.12, this.fireInterval * 0.7); }
    else if (p.type === 'life') { this.lives = Math.min(5, this.lives + 1); }
    this.events.push({ t: 'power', kind: p.type });
    this._burst(p.x, p.y, 12, '#fff2a8');
  };

  StarfallCore.prototype._burst = function (x, y, n, color) {
    for (var i = 0; i < n; i++) {
      var a = rand(0, 6.283), sp = rand(40, 220);
      this.particles.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: rand(0.3, 0.8), max: 0.8, color: color, size: rand(1.5, 3.5)
      });
    }
  };

  StarfallCore.prototype._loseLife = function () {
    if (this.invuln > 0) return;
    this.lives--;
    this.invuln = 1.2;
    this.combo = 0;
    this.shake = 14;
    this.events.push({ t: 'hit' });
    if (this.lives <= 0) {
      this.over = true;
      var isBest = this.score > this.best;
      if (isBest) this.best = this.score;
      this.events.push({ t: 'over', score: this.score, best: this.best, isBest: isBest });
    }
  };

  StarfallCore.prototype.update = function (dt) {
    if (dt > 0.05) dt = 0.05; // 防卡顿大跳
    var W = this.W, H = this.H, i, j;
    // 背景星点始终流动
    for (i = 0; i < this.stars.length; i++) {
      var s = this.stars[i];
      s.y += (8 + s.z * 16) * dt;
      if (s.y > H) { s.y = -2; s.x = rand(0, W); }
    }
    // 粒子
    for (i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) { this.particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 60 * dt; p.vx *= 0.98;
    }
    if (this.bannerTimer > 0) this.bannerTimer -= dt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 40);

    if (!this.started || this.over) return;

    if (this.invuln > 0) this.invuln -= dt;
    if (this.comboTimer > 0) { this.comboTimer -= dt; if (this.comboTimer <= 0) this.combo = 0; }

    // 飞船移动
    var ship = this.ship;
    if (this.input.usePointer && this.input.pointerX != null) {
      var tx = clamp(this.input.pointerX, ship.w / 2, W - ship.w / 2);
      ship.x += (tx - ship.x) * clamp(dt * 22, 0, 1);
    } else {
      var dir = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
      if (dir !== 0) ship.x = clamp(ship.x + dir * 360 * dt, ship.w / 2, W - ship.w / 2);
    }

    // 射击
    this.fireTimer -= dt;
    if (this.fireTimer <= 0) { this._fire(); this.fireTimer = this.fireInterval; }

    // 生成敌人
    if (this.spawnedThisWave < this.quota) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) { this._spawnEnemy(); this.spawnTimer = this.spawnInterval; }
    }

    // 子弹
    for (i = this.bullets.length - 1; i >= 0; i--) {
      var b = this.bullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.y < -24 || b.x < -24 || b.x > W + 24) { this.bullets.splice(i, 1); }
    }

    // 敌人
    var loseY = H - 26;
    for (i = this.enemies.length - 1; i >= 0; i--) {
      var e = this.enemies[i];
      e.phase += dt * 2;
      e.y += e.vy * dt;
      e.x += (e.vx + Math.cos(e.phase) * e.wob) * dt;
      if (e.x < e.r + 2) { e.x = e.r + 2; e.vx = Math.abs(e.vx); }
      if (e.x > W - e.r - 2) { e.x = W - e.r - 2; e.vx = -Math.abs(e.vx); }
      if (e.y > loseY) {
        this.enemies.splice(i, 1);
        this._loseLife();
        this._burst(e.x, loseY, 8, '#ff9bb0');
        continue;
      }
      // 子弹碰撞
      for (j = this.bullets.length - 1; j >= 0; j--) {
        var bb = this.bullets[j];
        var rr = e.r + bb.r;
        if (dist2(bb.x, bb.y, e.x, e.y) <= rr * rr) {
          this.bullets.splice(j, 1);
          e.hp--;
          if (e.hp <= 0) { this.enemies.splice(i, 1); this._kill(e); }
          else { this._burst(bb.x, bb.y, 4, '#cfefff'); }
          break;
        }
      }
    }

    // 掉落物
    for (i = this.powerups.length - 1; i >= 0; i--) {
      var pu = this.powerups[i];
      pu.y += pu.vy * dt; pu.spin += dt * 3;
      if (pu.y > H + 20) { this.powerups.splice(i, 1); continue; }
      var pr = ship.w / 2 + pu.r;
      if (dist2(pu.x, pu.y, ship.x, ship.y) <= pr * pr) {
        this.powerups.splice(i, 1);
        this._applyPower(pu);
      }
    }

    // 波次结算
    if (this.spawnedThisWave >= this.quota && this.enemies.length === 0) {
      this._nextWave();
    }
  };

  // 导出（UMD）
  if (typeof module !== 'undefined' && module.exports) module.exports = StarfallCore;
  else global.StarfallCore = StarfallCore;
})(typeof window !== 'undefined' ? window : this);
