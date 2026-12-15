/* 232-breakout · 打砖块 — 纯逻辑（UMD，可在 node 直接 require 测试）
 * 不触碰任何 DOM / window / document。所有坐标使用固定逻辑画布 W×H。
 */
(function (global) {
  'use strict';

  var W = 400;
  var H = 640;

  var PADDLE_Y = H - 46;
  var PADDLE_W0 = 76;
  var PADDLE_W_MAX = 128;
  var PADDLE_H = 13;
  var BALL_R = 7;

  var SIDE_PAD = 16;     // 砖块区左右留白
  var BRICK_TOP = 56;    // 第一行砖顶部
  var BRICK_H = 22;
  var BRICK_GAP = 4;
  var BRICK_COLS = 10;

  var SPEED_BASE = 252;  // 第 1 关球速
  var SPEED_PER = 13;    // 每关递增
  var SPEED_MAX = 432;
  var SPEED_SLOW_FLOOR = 150;

  var LIVES_START = 3;
  var CLEAR_FLASH = 1.1;  // 过关闪屏时长（秒）

  // 道具类型与权重
  var PU_TYPES = ['expand', 'multi', 'slow', 'life'];
  var PU_WEIGHT = { expand: 34, multi: 26, slow: 22, life: 18 };
  var PU_DROP_CHANCE = 0.17; // 每打碎一块砖的掉落概率

  // 五行（柔）音阶频率，combo 越高音越亮
  var PENTA = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  // 可注入的随机源（测试用种子），默认 Math.random
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function Breakout(opts) {
    opts = opts || {};
    this.rng = opts.rng || Math.random;
    this.best = opts.best || 0;
    this.reset();
  }

  Breakout.prototype.reset = function () {
    this.score = 0;
    this.lives = LIVES_START;
    this.combo = 0;
    this.level = 1;
    this.paddle = { x: W / 2, w: PADDLE_W0, h: PADDLE_H, y: PADDLE_Y };
    this.balls = [];
    this.powerups = [];
    this.particles = [];
    this.clearTimer = 0;
    this.flash = 0;            // 过关/受击的视觉闪烁
    this.shake = 0;
    this.genLevel(1);
    this.attachBall();
    this.state = 'ready';      // ready | playing | levelclear | gameover
  };

  Breakout.prototype.aliveBricks = function () {
    var n = 0;
    for (var i = 0; i < this.bricks.length; i++) if (this.bricks[i].hp > 0) n++;
    return n;
  };

  Breakout.prototype.genLevel = function (n) {
    this.level = n;
    this.bricks = [];
    var rows = Math.min(8, 3 + n);
    var bw = (W - 2 * SIDE_PAD - (BRICK_COLS - 1) * BRICK_GAP) / BRICK_COLS;
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < BRICK_COLS; c++) {
        // 越高关、越靠上的行越可能出现 2 血金属砖
        var hp = (n >= 3 && r < 2 && this.rng() < 0.55) ? 2 : 1;
        this.bricks.push({
          x: SIDE_PAD + c * (bw + BRICK_GAP),
          y: BRICK_TOP + r * (BRICK_H + BRICK_GAP),
          w: bw, h: BRICK_H,
          hp: hp, maxhp: hp,
          row: r,
          color: rowColor(r)
        });
      }
    }
    this.ballSpeed = Math.min(SPEED_MAX, SPEED_BASE + (n - 1) * SPEED_PER);
  };

  function rowColor(r) {
    // 上暖下冷的一串颜色，纯视觉分层
    var palette = ['#ff7a8a', '#ffa14a', '#ffd24a', '#7ed957', '#4ad0c0', '#4aa8ff', '#9b7bff', '#ff6fcf'];
    return palette[r % palette.length];
  }

  Breakout.prototype.attachBall = function () {
    this.balls = [{ x: this.paddle.x, y: this.paddle.y - BALL_R - 1, vx: 0, vy: 0, r: BALL_R, stuck: true }];
    this.state = 'ready';
  };

  Breakout.prototype.launch = function () {
    if (this.state !== 'ready') return;
    var b = this.balls[0];
    var ang = (this.rng() * 0.5 - 0.25); // 轻微随机偏角，避免每次一样
    b.vx = Math.sin(ang) * this.ballSpeed;
    b.vy = -Math.cos(ang) * this.ballSpeed;
    b.stuck = false;
    this.state = 'playing';
  };

  Breakout.prototype.setPaddle = function (x) {
    var half = this.paddle.w / 2;
    this.paddle.x = clamp(x, half, W - half);
    if (this.state === 'ready' && this.balls[0]) this.balls[0].x = this.paddle.x;
  };

  Breakout.prototype.movePaddle = function (dx) { this.setPaddle(this.paddle.x + dx); };

  // 主步进；dt 单位秒
  Breakout.prototype.update = function (dt) {
    dt = Math.min(dt, 0.033);

    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 60);

    // 道具下落（始终更新）
    for (var p = this.powerups.length - 1; p >= 0; p--) {
      var pu = this.powerups[p];
      pu.y += 95 * dt;
      // 接住
      if (pu.y + 9 >= this.paddle.y && pu.y - 9 <= this.paddle.y + this.paddle.h &&
          Math.abs(pu.x - this.paddle.x) <= this.paddle.w / 2 + 9) {
        this.applyPowerup(pu.type);
        this.powerups.splice(p, 1);
        continue;
      }
      if (pu.y - 9 > H) this.powerups.splice(p, 1);
    }

    // 粒子衰减
    for (var i = this.particles.length - 1; i >= 0; i--) {
      var pt = this.particles[i];
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 320 * dt; pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    if (this.state === 'levelclear') {
      this.clearTimer -= dt;
      if (this.clearTimer <= 0) this.nextLevel();
      return;
    }
    if (this.state !== 'playing') return;

    // 球
    for (var bi = this.balls.length - 1; bi >= 0; bi--) {
      var b = this.balls[bi];
      if (b.stuck) { b.x = this.paddle.x; continue; }

      // 子步进，防穿透
      var steps = 3;
      var sdt = dt / steps;
      for (var s = 0; s < steps; s++) {
        b.x += b.vx * sdt;
        b.y += b.vy * sdt;
        this.collideWalls(b);
        this.collideBricks(b);
        this.collidePaddle(b);
      }

      // 掉出底
      if (b.y - b.r > H) {
        this.balls.splice(bi, 1);
      }
    }

    if (this.balls.length === 0) this.loseLife();

    // 通关判定
    if (this.state === 'playing' && this.aliveBricks() === 0) {
      this.state = 'levelclear';
      this.clearTimer = CLEAR_FLASH;
      this.flash = CLEAR_FLASH;
    }
  };

  Breakout.prototype.collideWalls = function (b) {
    if (b.x - b.r < 0) { b.x = b.r; b.vx = Math.abs(b.vx); }
    else if (b.x + b.r > W) { b.x = W - b.r; b.vx = -Math.abs(b.vx); }
    if (b.y - b.r < 0) { b.y = b.r; b.vy = Math.abs(b.vy); }
  };

  Breakout.prototype.collidePaddle = function (b) {
    var p = this.paddle;
    if (b.vy > 0 && b.y + b.r >= p.y && b.y - b.r <= p.y + p.h &&
        Math.abs(b.x - p.x) <= p.w / 2 + b.r) {
      var offset = clamp((b.x - p.x) / (p.w / 2), -1, 1);
      var maxA = Math.PI * 60 / 180;
      var ang = offset * maxA;
      b.vx = Math.sin(ang) * this.ballSpeed;
      b.vy = -Math.cos(ang) * this.ballSpeed;
      b.y = p.y - b.r - 0.5;
      this.combo = 0; // 触板重置连击
    }
  };

  Breakout.prototype.collideBricks = function (b) {
    for (var i = 0; i < this.bricks.length; i++) {
      var br = this.bricks[i];
      if (br.hp <= 0) continue;
      var bxc = br.x + br.w / 2, byc = br.y + br.h / 2;
      if (b.x + b.r < br.x || b.x - b.r > br.x + br.w ||
          b.y + b.r < br.y || b.y - b.r > br.y + br.h) continue;

      // 判定反弹轴：看圆心相对砖块中心更偏向横还是纵
      var dx = Math.abs(b.x - bxc) / (br.w / 2 + b.r);
      var dy = Math.abs(b.y - byc) / (br.h / 2 + b.r);
      if (dx > dy) {
        b.vx = -b.vx;
        b.x = (b.x < bxc) ? br.x - b.r : br.x + br.w + b.r;
      } else {
        b.vy = -b.vy;
        b.y = (b.y < byc) ? br.y - b.r : br.y + br.h + b.r;
      }
      this.hitBrick(br, b.x, b.y, bxc, byc);
      return; // 每帧每球只处理一次砖块碰撞
    }
  };

  Breakout.prototype.hitBrick = function (br, hx, hy, bxc, byc) {
    br.hp -= 1;
    this.combo += 1;
    if (br.hp > 0) {
      // 金属砖只减血，不掉分不掉道具
      this.spawnParticles(hx, hy, br.color, 4);
      return;
    }
    var gain = 10 * this.level + (this.combo - 1) * 2;
    this.score += gain;
    this.spawnParticles(hx, hy, br.color, 8);
    // 掉落道具
    if (this.rng() < PU_DROP_CHANCE) this.spawnPowerup(bxc, br.y + br.h / 2);
  };

  Breakout.prototype.spawnParticles = function (x, y, color, n) {
    for (var i = 0; i < n; i++) {
      var a = this.rng() * Math.PI * 2, sp = 40 + this.rng() * 120;
      this.particles.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: 0.4 + this.rng() * 0.3, color: color });
    }
  };

  Breakout.prototype.spawnPowerup = function (x, y) {
    // 按权重抽类型
    var total = 0, k;
    for (k = 0; k < PU_TYPES.length; k++) total += PU_WEIGHT[PU_TYPES[k]];
    var r = this.rng() * total, acc = 0, type = PU_TYPES[0];
    for (k = 0; k < PU_TYPES.length; k++) { acc += PU_WEIGHT[PU_TYPES[k]]; if (r <= acc) { type = PU_TYPES[k]; break; } }
    this.powerups.push({ x: x, y: y, type: type });
  };

  Breakout.prototype.applyPowerup = function (type) {
    if (type === 'expand') {
      this.paddle.w = Math.min(PADDLE_W_MAX, this.paddle.w * 1.4);
    } else if (type === 'life') {
      this.lives = Math.min(5, this.lives + 1);
    } else if (type === 'slow') {
      this.ballSpeed = Math.max(SPEED_SLOW_FLOOR, this.ballSpeed * 0.78);
      for (var i = 0; i < this.balls.length; i++) {
        var b = this.balls[i], m = Math.hypot(b.vx, b.vy) || 1;
        b.vx = b.vx / m * this.ballSpeed * 0.9;
        b.vy = b.vy / m * this.ballSpeed * 0.9;
      }
    } else if (type === 'multi') {
      var extra = [];
      for (var j = 0; j < this.balls.length; j++) {
        var ball = this.balls[j];
        if (ball.stuck) continue;
        for (var d = -1; d <= 1; d += 2) {
          var ang = Math.atan2(ball.vy, ball.vx) + d * 0.4;
          extra.push({ x: ball.x, y: ball.y, vx: Math.cos(ang) * this.ballSpeed, vy: Math.sin(ang) * this.ballSpeed, r: BALL_R, stuck: false });
        }
      }
      for (var e = 0; e < extra.length; e++) this.balls.push(extra[e]);
    }
  };

  Breakout.prototype.loseLife = function () {
    this.lives -= 1;
    this.paddle.w = PADDLE_W0; // 复位挡板
    this.powerups.length = 0;
    if (this.lives <= 0) {
      this.state = 'gameover';
      if (this.score > this.best) this.best = this.score;
    } else {
      this.attachBall();
      this.shake = 8;
    }
  };

  Breakout.prototype.nextLevel = function () {
    this.genLevel(this.level + 1);
    this.paddle.w = PADDLE_W0;
    this.powerups.length = 0;
    this.attachBall();
  };

  // 供音频层用的五声音阶索引（combo 越高越亮）
  Breakout.prototype.toneForCombo = function () {
    var idx = clamp(this.combo - 1, 0, PENTA.length - 1);
    return PENTA[idx];
  };

  Breakout.PENTA = PENTA;
  Breakout.W = W;
  Breakout.H = H;
  Breakout.mulberry32 = mulberry32;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Breakout;
  } else {
    global.Breakout = Breakout;
  }
})(typeof window !== 'undefined' ? window : this);
