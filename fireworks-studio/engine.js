/* ============================================================================
 * engine.js — 烟花粒子与爆炸引擎（fireworks-studio）
 * 移植并参数化自 046-hanabi 的拖尾粒子系统。
 * 特性：渐变拖尾光束粒子 + 白芯头 + 中心 bloom 爆斑 + 烟雾系统
 *      + 多层套炸（层间延时） + 4 种场景背景 + 水面镜像倒影。
 * 用法：new FW(canvas) → 设置 scene → launch(recipe, xFrac, altFrac) →
 *      每帧 update(dt) + draw()。
 * 完全零依赖、零 CDN，file:// 可直接运行。
 * ==========================================================================*/
(function (global) {
  'use strict';

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function rgba(c, a) { return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a + ')'; }
  function mix(c1, c2, t) {
    return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
  }

  var SIZE = { '2': { r: 0.62, c: 0.55, lift: 0.9 }, '3': { r: 0.85, c: 0.85, lift: 1.0 }, '4': { r: 1.08, c: 1.15, lift: 1.12 }, '6': { r: 1.45, c: 1.7, lift: 1.28 } };

  function FW(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = Math.min(global.devicePixelRatio || 1, 2);
    this.W = 800; this.H = 600;
    this.horizon = this.H * 0.72;
    this.scene = 'night';
    this.particles = [];
    this.shells = [];
    this.flashes = [];
    this.smokes = [];
    this.ripples = [];
    this.stars = [];
    this.t = 0;
    this.muted = true;
    this._audio = null;
    this._nb = null; // 噪声缓冲缓存（爆炸声用）
    this._samples = null;        // 真实音频采样缓存（升空/爆炸/噼啪/小爆）
    this._samplesLoaded = false; // loadAudioSamples 是否已尝试加载
    this.miniBursts = []; // 二次小爆弹
    // 工坊场景（工作台可视化）
    this.workshop = false;
    this.fills = [];
    this.shellCol = [255, 200, 90];
    this.shellSize = '3';
    this.shellPulse = 0;
    this._shellPos = { x: 0, y: 0 };
    this._bucketPos = [];
    this.resize();
  }

  FW.prototype.resize = function () {
    var c = this.canvas;
    var w = c.clientWidth || c.width || 800;
    var h = c.clientHeight || c.height || 600;
    this.dpr = Math.min(global.devicePixelRatio || 1, 2);
    c.width = Math.round(w * this.dpr);
    c.height = Math.round(h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.W = w; this.H = h;
    this.horizon = this.H * 0.72;
    this._buildStars();
  };

  FW.prototype._buildStars = function () {
    this.stars = [];
    var n = Math.round(this.W * this.H / 9000);
    for (var i = 0; i < n; i++) {
      this.stars.push({ x: Math.random() * this.W, y: Math.random() * this.horizon * 0.95, r: rand(0.4, 1.4), p: rand(0, 6.28), s: rand(0.5, 1.5) });
    }
  };

  FW.prototype.setScene = function (s) {
    this.scene = s;
    if (s === 'water' || s === 'lake') this.horizon = this.H * 0.66;
    else if (s === 'city') this.horizon = this.H * 0.78;
    else this.horizon = this.H * 0.72;
  };

  /* ---------- 发射一朵配方烟花 ---------- */
  FW.prototype.launch = function (recipe, xFrac, altFrac) {
    if (this.shells.length >= 220) return; // 防御性上限：弹体过多时丢弃新发射，避免任何情况下卡死浏览器
    xFrac = (xFrac == null) ? rand(0.25, 0.75) : xFrac;
    altFrac = (altFrac == null) ? rand(0.16, 0.42) : altFrac;
    var sz = SIZE[recipe.size] || SIZE['3'];
    var x, startY, targetY;
    if (this.workshop) {
      // 从工桌正中升空，飞向桌面上方的夜空
      x = this.W * 0.5;
      startY = this.horizon - this.H * 0.04;
      targetY = clamp(this.H * (altFrac * 0.55 + 0.10), this.H * 0.08, this.horizon - this.H * 0.10);
    } else {
      x = clamp(xFrac * this.W, 30, this.W - 30);
      startY = this.H + 12;
      targetY = clamp(this.H * altFrac, this.H * 0.08, this.horizon - this.H * 0.05);
    }
    // 升空约 1.0~1.3s（lift 越大升得越快），用缓出曲线保证一定到达目标高度（不会悬停）
    var riseT = (1.0 + Math.random() * 0.3) / (recipe.lift || 1);
    this.shells.push({
      x: x, y: startY, startY: startY, targetY: targetY,
      recipe: recipe, sz: sz, noBurst: !!recipe.noBurst,
      t: 0, riseT: riseT, layer: 0, wait: 0, delay: (recipe.delay || 0),
      trail: [], alive: true
    });
    this._riseSfx(riseT);
  };

  /* ---------- 工坊可视化控制 ---------- */
  FW.prototype.setWorkshop = function (on) { this.workshop = !!on; };
  FW.prototype.setShell = function (col, size) {
    if (col) this.shellCol = col;
    if (size) this.shellSize = size;
  };
  // 往弹壳里加一种材料：col=rgb 数组，bucketIdx=材料桶序号(0-4)
  FW.prototype.addFill = function (col, bucketIdx) {
    this.fills.push({ col: col || this.shellCol, bucket: (bucketIdx == null ? 2 : bucketIdx), t: 0, dur: 0.8 });
    this.shellPulse = 1;
  };

  /* ---------- 单层爆炸 ---------- */
  FW.prototype._burst = function (layer, x, y, sz) {
    var col = layer.col || [255, 200, 120];
    var col2 = layer.col2 || col;
    var spread = layer.spread || 'radial';
    var trail = clamp(layer.trail == null ? 50 : layer.trail, 0, 100);
    var glitter = clamp(layer.glitter == null ? 20 : layer.glitter, 0, 100);
    var droop = clamp(layer.droop == null ? 10 : layer.droop, 0, 100);
    var persist = clamp(layer.persist == null ? 50 : layer.persist, 0, 100);
    var power = clamp(layer.power == null ? 55 : layer.power, 0, 100);
    var shift = !!layer.shift;

    var density = sz.c * (layer.density == null ? 1 : layer.density);
    var baseCount = Math.round(70 * density);
    var speed = (this.H * 0.16 + power / 100 * this.H * 0.20) * sz.r;
    var life = (0.85 + persist / 100 * 2.4);
    var grav = this.H * 0.05 * (1 + droop / 35);
    var drag = Math.pow(0.992, 1 + (100 - trail) / 60);
    var trailN = Math.round(4 + trail / 7);
    var width = (1.1 + trail / 60) * (0.8 + sz.r * 0.5);

    var pts = this._spreadPoints(spread, baseCount, speed);

    for (var i = 0; i < pts.length; i++) {
      var p = pts[i];
      var c = shift ? mix(col, col2, i / pts.length) : (Math.random() < 0.5 ? col : col2);
      var gl = glitter > 0 && Math.random() < glitter / 140;
      this.particles.push({
        x: x, y: y, px: x, py: y,
        vx: p.x, vy: p.y,
        life: life * rand(0.8, 1.12), max: life,
        w: width * rand(0.7, 1.2), drag: drag,
        grav: grav * (spread === 'willow' ? 1.5 : 1),
        col: c, glit: gl, shift: shift, col2: col2,
        tw: rand(0, 6.28), tf: rand(8, 20),
        hist: [], hn: trailN, fade: 1
      });
    }

    // 中心爆斑 + 闪光
    this.flashes.push({ x: x, y: y, r: speed * 0.10, max: speed * 0.5, life: 0.22, maxlife: 0.22, col: col });
    // 烟雾（柔晕场同源技法：径向渐变柔边 + 卫星小晕 + grow/hold/fade 生命周期 + 上升飘散）
    var sn = 5 + Math.round(sz.r * 4);
    var smokeCol = [150, 148, 142]; // 暖灰烟色（来自 bloom-field 的 smoke 预设）
    for (var s = 0; s < sn; s++) {
      var ss = [];
      for (var ks = 0; ks < 5; ks++) ss.push({ dx: rand(-0.62, 0.62), dy: rand(-0.62, 0.62), rs: rand(0.30, 0.66) });
      this.smokes.push({
        x: x + rand(-14, 14), y: y + rand(-14, 14),
        vx: rand(-7, 7), vy: rand(-30, -12),
        age: 0, grow: 0.7, hold: 0.5, fade: 3.4, expand: 1.1,
        r: rand(13, 24) * (0.8 + sz.r * 0.4),
        a: rand(0.12, 0.22), col: smokeCol, sats: ss
      });
    }
    // 水面涟漪
    if ((this.scene === 'water' || this.scene === 'lake') && y > this.horizon - 4) {
      this.ripples.push({ x: x, y: this.horizon + (y - this.horizon) * 0.4, r: 4, max: this.W * 0.22, life: 1.4, maxlife: 1.4, col: col });
    }
    // 距离系数：炸得越高（离观察者越远）声音越闷越轻
    var distFrac = clamp((y - this.H * 0.08) / (this.horizon - this.H * 0.08), 0, 1);
    this._burstSfx(layer, distFrac);
    // 高闪烁 → 二次小爆弹（视觉上的"噼啪"），对应 crackle 音
    if (glitter > 38) {
      var sub = 4 + Math.round((glitter - 38) / 14);
      for (var m = 0; m < sub; m++) {
        this.miniBursts.push({
          x: x + rand(-speed * 0.18, speed * 0.18),
          y: y + rand(-speed * 0.18, speed * 0.18),
          col: col2 || col, t: 0.12 + Math.random() * 0.5,
          r: speed * (0.14 + Math.random() * 0.10)
        });
      }
    }
  };

  /* ---------- 二次小爆弹（高闪烁配方的噼啪） ---------- */
  FW.prototype._miniBurst = function (mb) {
    var n = 10 + Math.floor(Math.random() * 8);
    for (var i = 0; i < n; i++) {
      var a = Math.random() * 6.2832, r = mb.r * Math.random();
      this.particles.push({
        x: mb.x, y: mb.y, px: mb.x, py: mb.y,
        vx: Math.cos(a) * r, vy: Math.sin(a) * r,
        life: 0.5, max: 0.5, w: 1.4, drag: 0.95,
        grav: this.H * 0.045, col: mb.col, glit: false, shift: false, col2: mb.col,
        tw: 0, tf: 0, hist: [], hn: 3, fade: 1
      });
    }
    this._burstSfxMini();
  };

  FW.prototype._spreadPoints = function (spread, count, speed) {
    var out = [], i, a, r;
    if (spread === 'ring') {
      for (i = 0; i < count; i++) { a = (i / count) * 6.2832; out.push({ x: Math.cos(a) * speed, y: Math.sin(a) * speed }); }
    } else if (spread === 'willow') {
      for (i = 0; i < count; i++) { a = Math.random() * 6.2832; r = Math.pow(Math.random(), 0.6) * speed; out.push({ x: Math.cos(a) * r, y: Math.sin(a) * r - speed * 0.15 }); }
    } else if (spread === 'heart') {
      for (i = 0; i < count; i++) {
        var t = (i / count) * 6.2832;
        var hx = 16 * Math.pow(Math.sin(t), 3);
        var hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
        out.push({ x: hx / 16 * speed, y: -hy / 16 * speed });
      }
    } else if (spread === 'star') {
      var spikes = 5;
      for (i = 0; i < count; i++) {
        a = (i / count) * 6.2832;
        var wave = Math.abs(Math.cos(a * spikes / 2));
        r = (0.35 + 0.65 * wave) * speed;
        out.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
      }
    } else { // radial
      for (i = 0; i < count; i++) { a = Math.random() * 6.2832; r = Math.pow(Math.random(), 0.5) * speed; out.push({ x: Math.cos(a) * r, y: Math.sin(a) * r }); }
    }
    return out;
  };

  /* ---------- 更新 ---------- */
  FW.prototype.update = function (dt) {
    dt = clamp(dt, 0, 0.05);
    this.t += dt;

    var i, sh;
    for (i = this.shells.length - 1; i >= 0; i--) {
      sh = this.shells[i];
      sh.t += dt;
      var p = sh.riseT > 0 ? sh.t / sh.riseT : 1;
      var ny;
      if (p >= 1) ny = sh.targetY;
      else { var e = p * (2 - p); ny = sh.startY + (sh.targetY - sh.startY) * e; } // 缓出：快起慢收
      sh.y = ny;
      sh.trail.push({ x: sh.x, y: sh.y }); if (sh.trail.length > 8) sh.trail.shift();
      if (p >= 1) {
        if (sh.noBurst) {
          // 彗星/拖尾型：不炸，只留一道尾迹便消失
          this.shells.splice(i, 1);
        } else if (sh.wait > 0) {
          sh.wait -= dt; // 层间延时（套环内外错开）
        } else if (sh.layer < sh.recipe.layers.length) {
          // 到达，开始逐层绽放
          this._burst(sh.recipe.layers[sh.layer], sh.x, sh.y, sh.sz);
          sh.layer++;
          sh.wait = (sh.layer < sh.recipe.layers.length) ? sh.delay : 0;
          if (sh.layer >= sh.recipe.layers.length) this.shells.splice(i, 1);
        } else {
          this.shells.splice(i, 1);
        }
      }
    }
    // 二次小爆弹：延迟后炸开
    for (i = this.miniBursts.length - 1; i >= 0; i--) {
      var mb = this.miniBursts[i];
      mb.t -= dt;
      if (mb.t <= 0) { this._miniBurst(mb); this.miniBursts.splice(i, 1); }
    }

    for (i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i];
      p.hist.push(p.x); p.hist.push(p.y);
      while (p.hist.length > p.hn * 2) p.hist.shift();
      p.vy += p.grav * dt;
      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy *= Math.pow(p.drag, dt * 60);
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    // 防御性上限：粒子超过阈值时丢弃最旧的，防止任何异常堆积导致浏览器卡死
    if (this.particles.length > 4500) this.particles.splice(0, this.particles.length - 4500);

    for (i = this.flashes.length - 1; i >= 0; i--) {
      var f = this.flashes[i]; f.life -= dt;
      f.r = lerp(f.r, f.max, dt * 6);
      if (f.life <= 0) this.flashes.splice(i, 1);
    }
    for (i = this.smokes.length - 1; i >= 0; i--) {
      var sm = this.smokes[i]; sm.age += dt;
      sm.x += sm.vx * dt; sm.y += sm.vy * dt; sm.vy *= 0.992;
      if (sm.age >= sm.grow + sm.hold + sm.fade) this.smokes.splice(i, 1);
    }
    for (i = this.ripples.length - 1; i >= 0; i--) {
      var rp = this.ripples[i]; rp.life -= dt; rp.r = lerp(rp.r, rp.max, dt * 2.2);
      if (rp.life <= 0) this.ripples.splice(i, 1);
    }

    // 工坊：加料流光动画推进
    for (i = this.fills.length - 1; i >= 0; i--) {
      this.fills[i].t += dt;
      if (this.fills[i].t >= this.fills[i].dur) this.fills.splice(i, 1);
    }
    this.shellPulse = Math.max(0, this.shellPulse - dt * 1.4);
  };

  /* ---------- 绘制 ---------- */
  FW.prototype.draw = function () {
    var ctx = this.ctx, W = this.W, H = this.H, hz = this.horizon;
    this._drawSky(); // 天空 + 地面/水面/城市（全屏填满，无残留）

    // 非工坊场景：补充山湖层次
    if (!this.workshop && this.scene === 'lake') this._drawHills();
    if (this.workshop) this._drawWorkshop();

    var water = !this.workshop && (this.scene === 'water' || this.scene === 'lake');
    if (water) {
      // 真实烟花：裁剪到地平线以上，绝不落入水中
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, hz); ctx.clip();
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      this._drawParticles(false);
      this._drawFlashes();
      this._drawShells();
      ctx.restore();
      this._drawSmokes(); // 柔烟用正常混合（不被 lighter 加成），仍裁在地平线以上
      ctx.restore();
      // 水面倒影：裁剪到地平线以下，随深度衰减（不超出水面范围）
      ctx.save();
      ctx.beginPath(); ctx.rect(0, hz, W, H - hz); ctx.clip();
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      this._drawParticles(true);
      ctx.restore();
      ctx.restore();
      this._drawRipples();
    } else {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      this._drawParticles(false);
      this._drawFlashes();
      this._drawShells();
      ctx.restore();
      this._drawSmokes();
      this._drawRipples();
    }
    if (this.workshop) this._drawFills();
  };

  /* ---------- 工坊场景：厂房 + 工桌 + 材料桶 + 弹壳 ---------- */
  FW.prototype._drawWorkshop = function () {
    var ctx = this.ctx, W = this.W, H = this.H, hz = this.horizon;
    // 厂房地面
    var fg = ctx.createLinearGradient(0, hz, 0, H);
    fg.addColorStop(0, '#0c111c'); fg.addColorStop(1, '#070a12');
    ctx.fillStyle = fg; ctx.fillRect(0, hz, W, H - hz);
    // 地面透视网格（轻）
    ctx.strokeStyle = 'rgba(255,255,255,0.04)'; ctx.lineWidth = 1;
    for (var gx = 0; gx <= W; gx += W / 12) { ctx.beginPath(); ctx.moveTo(gx, hz); ctx.lineTo(lerp(gx, W / 2, 0.4), H); ctx.stroke(); }
    for (var gy = 1; gy <= 6; gy++) { var yy = lerp(hz, H, gy / 6); ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke(); }

    // 后方货架（装饰，放几只瓶子）
    var shelfY = hz + (H - hz) * 0.06;
    ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(W * 0.06, shelfY, W * 0.88, 4);
    for (var b = 0; b < 9; b++) {
      var bx = W * 0.10 + b * (W * 0.82 / 8);
      var bh = 10 + (b % 3) * 6;
      ctx.fillStyle = ['rgba(255,120,90,0.18)', 'rgba(120,220,160,0.18)', 'rgba(120,170,255,0.18)', 'rgba(255,210,90,0.18)'][b % 4];
      ctx.fillRect(bx, shelfY - bh, 8, bh);
    }

    // 工桌
    var benchY = hz + (H - hz) * 0.40;
    var benchH = (H - hz) * 0.10;
    var benchW = Math.min(W * 0.5, 360);
    var bx0 = W / 2 - benchW / 2;
    ctx.fillStyle = '#161b27';
    this._roundRect(bx0, benchY, benchW, benchH, 8); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    this._roundRect(bx0, benchY, benchW, benchH * 0.32, 8); ctx.fill();
    // 桌腿
    ctx.fillStyle = '#0e131d';
    ctx.fillRect(bx0 + benchW * 0.08, benchY + benchH, 8, (H - hz) * 0.14);
    ctx.fillRect(bx0 + benchW * 0.92 - 8, benchY + benchH, 8, (H - hz) * 0.14);

    // 弹壳（落在桌面上，尺寸随配置变化）
    var szMap = { '2': 0.10, '3': 0.14, '4': 0.18, '6': 0.24 };
    var sh = szMap[this.shellSize] || 0.14;
    var shellW = benchW * sh, shellH = shellW * 2.0;
    var sx = W / 2, sy = benchY - shellH / 2 + 4;
    this._shellPos = { x: sx, y: sy };
    // 弹壳本体（圆角圆柱）
    var grad = ctx.createLinearGradient(sx - shellW / 2, 0, sx + shellW / 2, 0);
    grad.addColorStop(0, '#3a3f4d'); grad.addColorStop(0.5, '#6b7180'); grad.addColorStop(1, '#33384a');
    ctx.fillStyle = grad;
    this._roundRect(sx - shellW / 2, sy - shellH / 2, shellW, shellH, shellW * 0.4); ctx.fill();
    // 弹壳口
    ctx.fillStyle = '#23272f';
    this._roundRect(sx - shellW / 2, sy - shellH / 2 - 3, shellW, 6, 3); ctx.fill();
    // 当前配方色辉光（脉冲）
    var pulse = this.shellPulse;
    if (pulse > 0.01) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var gg = ctx.createRadialGradient(sx, sy, 0, sx, sy, shellW * (1.4 + pulse));
      gg.addColorStop(0, rgba(this.shellCol, 0.5 * pulse));
      gg.addColorStop(1, rgba(this.shellCol, 0));
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(sx, sy, shellW * (1.4 + pulse), 0, 6.2832); ctx.fill();
      ctx.restore();
    }
    // 弹壳内芯微光
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = rgba(this.shellCol, 0.18 + pulse * 0.4);
    ctx.beginPath(); ctx.arc(sx, sy, shellW * 0.32, 0, 6.2832); ctx.fill();
    ctx.restore();

    // 一排材料桶（5 类）
    var cats = ['氧化剂', '燃料', '发色剂', '特效粉', '粘合剂'];
    var catCol = [[255, 120, 90], [255, 200, 120], [120, 220, 160], [180, 200, 255], [200, 170, 140]];
    var n = cats.length;
    var bucketY = H - (H - hz) * 0.12;
    var gap = Math.min(W * 0.16, 120);
    var totalW = gap * (n - 1);
    this._bucketPos = [];
    for (var k = 0; k < n; k++) {
      var px = W / 2 - totalW / 2 + k * gap;
      this._bucketPos.push({ x: px, y: bucketY - 18 });
      var bw = 26, bh = 30;
      // 桶身
      ctx.fillStyle = '#1b2230';
      this._roundRect(px - bw / 2, bucketY - bh, bw, bh, 5); ctx.fill();
      // 桶内材料（顶部色块）
      ctx.fillStyle = rgba(catCol[k], 0.9);
      this._roundRect(px - bw / 2 + 3, bucketY - bh, bw - 6, 8, 3); ctx.fill();
      // 标签
      ctx.fillStyle = 'rgba(200,208,225,0.75)';
      ctx.font = '10px -apple-system, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(cats[k], px, bucketY + 12);
      ctx.textAlign = 'left';
    }
  };

  FW.prototype._drawFills = function () {
    var ctx = this.ctx;
    var sp = this._shellPos;
    if (!sp.x) return;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < this.fills.length; i++) {
      var f = this.fills[i];
      var bp = this._bucketPos[f.bucket] || { x: sp.x, y: sp.y };
      var p = clamp(f.t / f.dur, 0, 1);
      var dots = 7;
      for (var d = 0; d < dots; d++) {
        var fp = clamp(p * 1.25 - d * 0.10, 0, 1);
        if (fp <= 0 || fp >= 1) continue;
        var e = fp * fp * (3 - 2 * fp); // smoothstep
        var x = lerp(bp.x, sp.x, e);
        var y = lerp(bp.y, sp.y, e) - Math.sin(fp * Math.PI) * 26; // 上抛弧线
        var a = Math.sin(fp * Math.PI);
        ctx.fillStyle = rgba(f.col, 0.85 * a);
        ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 6.2832); ctx.fill();
      }
    }
    ctx.restore();
  };

  FW.prototype._roundRect = function (x, y, w, h, r) {
    var ctx = this.ctx;
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  /* ---------- 清空所有粒子/弹体/效果（切模式/新场景时调用） ---------- */
  FW.prototype.clear = function () {
    this.particles.length = 0;
    this.shells.length = 0;
    this.flashes.length = 0;
    this.smokes.length = 0;
    this.ripples.length = 0;
    this.fills.length = 0;
    this.miniBursts.length = 0;
  };

  FW.prototype._drawSky = function () {
    var ctx = this.ctx, W = this.W, H = this.H, hz = this.horizon;
    // 天空（地平线以上）
    var g = ctx.createLinearGradient(0, 0, 0, hz);
    if (this.scene === 'city') { g.addColorStop(0, '#070912'); g.addColorStop(1, '#0e1322'); }
    else if (this.scene === 'lake') { g.addColorStop(0, '#060a14'); g.addColorStop(1, '#0a1622'); }
    else { g.addColorStop(0, '#070912'); g.addColorStop(1, '#0c1020'); }
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, hz);
    // 地面/水面（地平线以下——每种场景都要填满，避免残留）
    if (this.workshop) {
      // 工坊模式由 _drawWorkshop 负责画地面，这里只填底色防透
      ctx.fillStyle = '#070a12'; ctx.fillRect(0, hz, W, H - hz);
    } else if (this.scene === 'water' || this.scene === 'lake') {
      this._drawWater(); // 水面自己处理到底
    } else if (this.scene === 'city') {
      this._drawCity(); // 城市自己处理到底
    } else {
      // night: 纯暗地面
      ctx.fillStyle = '#050810'; ctx.fillRect(0, hz, W, H - hz);
    }
    // 星星
    for (var i = 0; i < this.stars.length; i++) {
      var s = this.stars[i];
      var a = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(this.t * s.s + s.p));
      ctx.fillStyle = 'rgba(220,230,255,' + a.toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.2832); ctx.fill();
    }
    // 月亮
    if (this.scene !== 'city') {
      var mx = W * 0.8, my = hz * 0.28, mr = Math.min(W, H) * 0.045;
      var mg = ctx.createRadialGradient(mx, my, 0, mx, my, mr * 3);
      mg.addColorStop(0, 'rgba(255,245,220,0.9)'); mg.addColorStop(0.3, 'rgba(255,240,210,0.25)'); mg.addColorStop(1, 'rgba(255,240,210,0)');
      ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, mr * 3, 0, 6.2832); ctx.fill();
      ctx.fillStyle = 'rgba(255,248,230,0.95)'; ctx.beginPath(); ctx.arc(mx, my, mr, 0, 6.2832); ctx.fill();
    }
  };

  FW.prototype._drawWater = function () {
    var ctx = this.ctx, W = this.W, H = this.H, hz = this.horizon;
    var g = ctx.createLinearGradient(0, hz, 0, H);
    g.addColorStop(0, '#0a1220'); g.addColorStop(1, '#05080f');
    ctx.fillStyle = g; ctx.fillRect(0, hz, W, H - hz);
    // 月光倒影带
    var mx = W * 0.8;
    var mg = ctx.createLinearGradient(mx, hz, mx, H);
    mg.addColorStop(0, 'rgba(255,240,210,0.10)'); mg.addColorStop(1, 'rgba(255,240,210,0)');
    ctx.fillStyle = mg; ctx.fillRect(mx - W * 0.06, hz, W * 0.12, H - hz);
  };

  FW.prototype._drawHills = function () {
    var ctx = this.ctx, W = this.W, H = this.H, hz = this.horizon;
    ctx.fillStyle = '#0a1018';
    ctx.beginPath(); ctx.moveTo(0, hz);
    ctx.quadraticCurveTo(W * 0.25, hz - H * 0.06, W * 0.5, hz - H * 0.02);
    ctx.quadraticCurveTo(W * 0.75, hz + H * 0.03, W, hz - H * 0.04);
    ctx.lineTo(W, hz); ctx.closePath(); ctx.fill();
  };

  FW.prototype._drawCity = function () {
    var ctx = this.ctx, W = this.W, H = this.H, hz = this.horizon;
    ctx.fillStyle = '#05070d';
    ctx.fillRect(0, hz, W, H - hz);
    ctx.fillStyle = '#0b0f1a';
    var seed = 12345;
    function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    var x = 0;
    while (x < W) {
      var bw = 18 + rnd() * 46; var bh = 30 + rnd() * (hz * 0.5);
      ctx.fillStyle = '#0c111c';
      ctx.fillRect(x, hz - bh, bw, bh);
      // 窗灯
      for (var wy = hz - bh + 6; wy < hz - 6; wy += 9) {
        for (var wx = x + 4; wx < x + bw - 4; wx += 8) {
          if (rnd() < 0.35) { ctx.fillStyle = 'rgba(255,210,140,0.5)'; ctx.fillRect(wx, wy, 3, 4); }
        }
      }
      x += bw + 4;
    }
  };

  FW.prototype._drawParticles = function (mirror) {
    var ctx = this.ctx, W = this.W, H = this.H, hz = this.horizon;
    var alphaMul = mirror ? 0.30 : 1;
    var yy = mirror ? function (y) { return hz + (hz - y); } : function (y) { return y; };
    var i, p;
    for (i = 0; i < this.particles.length; i++) {
      p = this.particles[i];
      var a = clamp(p.life / p.max, 0, 1) * alphaMul;
      if (p.glit) { var tw = 0.5 + 0.5 * Math.sin(this.t * p.tf + p.tw); a *= (tw < 0.3 ? 0.15 : 1); }
      if (mirror) {
        // 倒影：离水面越远（烟花越高）倒影越深、越暗，避免"超出水面范围"
        var depth = (hz - p.y);
        a *= clamp(1 - depth / (H * 0.5), 0.16, 1);
      }
      if (a <= 0.01) continue;
      var hx = p.x, hy = yy(p.y);
      if (p.hist.length >= 4) {
        ctx.strokeStyle = rgba(p.col, a * 0.5);
        ctx.lineWidth = p.w; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.hist[0], yy(p.hist[1]));
        for (var k = 2; k < p.hist.length; k += 2) ctx.lineTo(p.hist[k], yy(p.hist[k + 1]));
        ctx.lineTo(hx, hy); ctx.stroke();
      }
      // 白芯头
      ctx.fillStyle = 'rgba(255,255,255,' + (a * 0.9).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(hx, hy, p.w * 0.7, 0, 6.2832); ctx.fill();
    }
  };

  FW.prototype._drawFlashes = function () {
    var ctx = this.ctx;
    for (var i = 0; i < this.flashes.length; i++) {
      var f = this.flashes[i];
      var a = clamp(f.life / f.maxlife, 0, 1);
      var g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
      g.addColorStop(0, rgba(f.col, 0.9 * a));
      g.addColorStop(0.4, rgba(f.col, 0.35 * a));
      g.addColorStop(1, rgba(f.col, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.2832); ctx.fill();
    }
  };

  FW.prototype._drawShells = function () {
    var ctx = this.ctx;
    ctx.fillStyle = 'rgba(255,240,200,0.9)';
    for (var i = 0; i < this.shells.length; i++) {
      var sh = this.shells[i];
      ctx.beginPath(); ctx.arc(sh.x, sh.y, 2.2, 0, 6.2832); ctx.fill();
      if (sh.trail.length > 1) {
        ctx.strokeStyle = 'rgba(255,220,160,0.5)'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(sh.trail[0].x, sh.trail[0].y);
        for (var k = 1; k < sh.trail.length; k++) ctx.lineTo(sh.trail[k].x, sh.trail[k].y);
        ctx.stroke();
      }
    }
  };

  FW.prototype._drawSmokes = function () {
    var ctx = this.ctx;
    for (var i = 0; i < this.smokes.length; i++) {
      var s = this.smokes[i];
      var age = s.age, scale, alpha;
      if (age < s.grow) { var p = s.grow > 0 ? age / s.grow : 1; scale = 1 - Math.pow(1 - p, 3); alpha = 1; }
      else if (age < s.grow + s.hold) { scale = 1; alpha = 1; }
      else { var q = s.fade > 0 ? (age - s.grow - s.hold) / s.fade : 1; scale = 1 + q * s.expand; alpha = 1 - q; }
      if (alpha <= 0.003) continue;
      var R = s.r * scale, a = s.a * alpha, c = s.col;
      var cs = (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0);
      // 主晕：径向渐变柔边
      var g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, R);
      g.addColorStop(0, 'rgba(' + cs + ',' + a.toFixed(3) + ')');
      g.addColorStop(0.55, 'rgba(' + cs + ',' + (a * 0.5).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(' + cs + ',0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x, s.y, R, 0, 6.2832); ctx.fill();
      // 卫星小晕（体积感）
      for (var k = 0; k < s.sats.length; k++) {
        var st = s.sats[k];
        var sx = s.x + st.dx * R, sy = s.y + st.dy * R, sr = R * st.rs;
        var gg = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
        gg.addColorStop(0, 'rgba(' + cs + ',' + (a * 0.7).toFixed(3) + ')');
        gg.addColorStop(1, 'rgba(' + cs + ',0)');
        ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(sx, sy, sr, 0, 6.2832); ctx.fill();
      }
    }
  };

  FW.prototype._drawRipples = function () {
    var ctx = this.ctx;
    for (var i = 0; i < this.ripples.length; i++) {
      var r = this.ripples[i];
      var a = clamp(r.life / r.maxlife, 0, 1) * 0.3;
      ctx.strokeStyle = rgba(r.col, a); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.32, 0, 0, 6.2832); ctx.stroke();
    }
  };

  /* ---------- 极轻声（默认静音） ---------- */
  FW.prototype._audioCtx = function () {
    if (this.muted) return null;
    if (!this._audio) {
      try { this._audio = new (global.AudioContext || global.webkitAudioContext)(); } catch (e) { return null; }
    }
    return this._audio;
  };
  FW.prototype._noiseBuf = function (ac) {
    if (this._nb) return this._nb;
    var len = Math.floor(ac.sampleRate * 0.6);
    var buf = ac.createBuffer(1, len, ac.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this._nb = buf; return buf;
  };
  /* ---------- 真实音频采样（素材优先，合成兜底） ----------
   * 用户可把真实录音放到 fireworks-studio/sfx/ 下：
   *   rise.wav    升空哨音（嗖~）
   *   boom.wav    爆炸（嘭）
   *   crackle.wav 高闪烁配方的二次噼啪
   *   mini.wav    二次小爆弹的轻"啵"
   * 部署到站点的 http 环境下会自动加载；本地 file:// 打开 fetch 受限则自动回退到下方合成音效。
   */
  FW.prototype.loadAudioSamples = function (base) {
    if (this._samplesLoaded) return;
    this._samplesLoaded = true;
    if (typeof fetch === 'undefined') return; // 非浏览器环境（如桩测试）跳过
    var ac = this._audioCtx(); if (!ac) return;
    base = base || 'sfx';
    var files = { rise: 'rise.wav', boom: 'boom.wav', crackle: 'crackle.wav', mini: 'mini.wav' };
    var self = this;
    Object.keys(files).forEach(function (k) {
      try {
        fetch(base + '/' + files[k])
          .then(function (r) { if (!r.ok) throw new Error('nf'); return r.arrayBuffer(); })
          .then(function (ab) { return ac.decodeAudioData(ab); })
          .then(function (dec) { self._samples = self._samples || {}; self._samples[k] = dec; })
          .catch(function () { /* 无素材则保留合成兜底，静默 */ });
      } catch (e) { /* file:// 下 fetch 可能同步抛错，忽略 */ }
    });
  };
  // 播放一段采样，并用电平/低通模拟"距离感"（越远越轻越闷）。无采样返回 false。
  FW.prototype._playSample = function (key, opts) {
    var ac = this._audioCtx();
    if (!ac || !this._samples || !this._samples[key]) return false;
    var buf = this._samples[key];
    var src = ac.createBufferSource(); src.buffer = buf;
    var f = ac.createBiquadFilter(); f.type = 'lowpass';
    var g = ac.createGain();
    var vol = opts.vol != null ? opts.vol : 0.1;
    var cut = opts.cut != null ? opts.cut : 1400;
    var t0 = ac.currentTime + (opts.delay || 0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol * 0.4), t0 + buf.duration * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + buf.duration);
    f.frequency.setValueAtTime(Math.max(200, cut), t0);
    src.connect(f); f.connect(g); g.connect(ac.destination);
    try { src.start(t0); } catch (e) {}
    return true;
  };

  // 升空哨音：近处清亮高亢"吱~"，升空越远越闷越低（低通关小 + 音量衰减），符合物理距离感
  FW.prototype._riseSfx = function (riseT) {
    var near = clamp(1 / (riseT || 1.1), 0.4, 1); // 升得越快（离观众越近）越响
    if (this._playSample('rise', { vol: 0.10 * (0.6 + 0.4 * near), cut: 5200 - 2600 * (1 - near) })) return;
    var ac = this._audioCtx(); if (!ac) return;
    var t0 = ac.currentTime;
    var dur = clamp(riseT || 1.1, 0.7, 1.6);
    var o = ac.createOscillator(); o.type = 'sine';
    var f = ac.createBiquadFilter(); f.type = 'lowpass';
    var g = ac.createGain();
    o.frequency.setValueAtTime(1650 + Math.random() * 250, t0);
    o.frequency.exponentialRampToValueAtTime(1050, t0 + dur);
    f.frequency.setValueAtTime(5200, t0);
    f.frequency.exponentialRampToValueAtTime(460, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.05, t0 + 0.10);
    g.gain.exponentialRampToValueAtTime(0.0035, t0 + dur);
    o.connect(f); f.connect(g); g.connect(ac.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
  };
  // 爆炸：按配方与高度给不同声音（闷爆 / 噼啪二次）
  FW.prototype._burstSfx = function (layer, distFrac) {
    var ac = this._audioCtx(); if (!ac) return;
    var vol = 0.11 * (1 - 0.55 * (distFrac || 0));
    var cut = 1500 - 950 * (distFrac || 0);
    // 真实采样优先：爆炸 + 高闪烁配方的延时二次噼啪
    if (this._playSample('boom', { vol: vol, cut: cut })) {
      if ((layer.glitter || 0) > 38) this._playSample('crackle', { vol: vol * 0.5, cut: 3200, delay: 0.18 });
      return;
    }
    // 兜底：合成
    this._boom(ac, ac.currentTime, vol, cut);
    if ((layer.glitter || 0) > 38) this._crackle(ac, ac.currentTime, vol, layer.glitter);
  };
  FW.prototype._boom = function (ac, t0, vol, cut) {
    var src = ac.createBufferSource(); src.buffer = this._noiseBuf(ac);
    var f = ac.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(Math.max(300, cut), t0);
    f.frequency.exponentialRampToValueAtTime(Math.max(180, cut * 0.4), t0 + 0.25);
    var g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.45);
    src.connect(f); f.connect(g); g.connect(ac.destination);
    src.start(t0); src.stop(t0 + 0.5);
    var o = ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(120, t0); o.frequency.exponentialRampToValueAtTime(52, t0 + 0.3);
    var g2 = ac.createGain(); g2.gain.setValueAtTime(vol * 0.8, t0); g2.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.4);
    o.connect(g2); g2.connect(ac.destination); o.start(t0); o.stop(t0 + 0.42);
  };
  // 高闪烁配方：爆炸后的"噼啪"二次小爆弹声
  FW.prototype._crackle = function (ac, t0, vol, glitter) {
    var n = 5 + Math.round((glitter - 38) / 12);
    for (var i = 0; i < n; i++) {
      var p = t0 + 0.18 + Math.random() * 0.5;
      var o = ac.createOscillator(); o.type = 'square';
      o.frequency.setValueAtTime(1700 + Math.random() * 1300, p);
      var g = ac.createGain();
      var pv = vol * 0.11 * (0.6 + 0.4 * Math.random());
      g.gain.setValueAtTime(0.0001, p);
      g.gain.exponentialRampToValueAtTime(pv, p + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, p + 0.05);
      o.connect(g); g.connect(ac.destination); o.start(p); o.stop(p + 0.06);
    }
  };
  // 二次小爆弹（视觉噼啪）的极轻"啵"
  FW.prototype._burstSfxMini = function () {
    if (this._playSample('mini', { vol: 0.05, cut: 2600 })) return;
    var ac = this._audioCtx(); if (!ac) return;
    var p = ac.currentTime + 0.001;
    var o = ac.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(1200 + Math.random() * 600, p);
    var g = ac.createGain(); g.gain.setValueAtTime(0.02, p); g.gain.exponentialRampToValueAtTime(0.0001, p + 0.04);
    o.connect(g); g.connect(ac.destination); o.start(p); o.stop(p + 0.05);
  };

  global.FW = FW;
})(typeof window !== 'undefined' ? window : this);
