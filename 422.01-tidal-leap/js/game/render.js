/**
 * render.js — 《踏汐·跃》Canvas2D 渲染层
 * ------------------------------------------------------------------
 * 只负责"画"，不碰状态逻辑。世界是画出来的用 Canvas，界面是排出来的用 DOM。
 * 画风延续 422：深靛海夜 + 极光帷幕 + 发光浮冰 + 暖灯水母（唯一暖点）。
 * v1.1：全色板走皮肤(skin)；冰面加靶心点圈；指引线按模式显隐；角色站真实落点。
 * @module game/render
 */
(function (root) {
  'use strict';
  var NS = root.TidalLeap || (root.TidalLeap = {});
  var C = NS.Config;

  function lerpCol(a, b, t) {
    var ar = parseInt(a.slice(1, 3), 16), ag = parseInt(a.slice(3, 5), 16), ab = parseInt(a.slice(5, 7), 16);
    var br = parseInt(b.slice(1, 3), 16), bg = parseInt(b.slice(3, 5), 16), bb = parseInt(b.slice(5, 7), 16);
    return 'rgb(' + Math.round(ar + (br - ar) * t) + ',' + Math.round(ag + (bg - ag) * t) + ',' + Math.round(ab + (bb - ab) * t) + ')';
  }
  function roundRect(c, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rr, y); c.lineTo(x + w - rr, y); c.quadraticCurveTo(x + w, y, x + w, y + rr);
    c.lineTo(x + w, y + h - rr); c.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    c.lineTo(x + rr, y + h); c.quadraticCurveTo(x, y + h, x, y + h - rr);
    c.lineTo(x, y + rr); c.quadraticCurveTo(x, y, x + rr, y); c.closePath();
  }

  function Renderer(canvas, run) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.run = run;
    this.skin = C.SKINS[0];
    this.view = { sc: 1, ox: 0, oy: 0 };
    this.particles = [];
    this.resize();
  }

  Renderer.prototype.setSkin = function (skin) { if (skin) this.skin = skin; };

  Renderer.prototype.resize = function () {
    var cv = this.cv, W = C.WORLD.W, H = C.WORLD.H;
    var cw = root.innerWidth || W, ch = root.innerHeight || H;
    var dpr = Math.min(root.devicePixelRatio || 1, 2.6);
    cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    var sc = Math.min(cw / W, ch / H);
    this.view.sc = sc * dpr;
    this.view.ox = (cv.width - W * this.view.sc) / 2;
    this.view.oy = (cv.height - H * this.view.sc) / 2;
  };

  Renderer.prototype.burst = function (x, y, n, col) {
    for (var i = 0; i < n; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 40, y: y + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * 100, vy: -40 - Math.random() * 90,
        life: 0.5 + Math.random() * 0.5, max: 1, col: col, r: 1.5 + Math.random() * 2
      });
    }
  };

  Renderer.prototype.step = function (dt) {
    if (dt > 0.05) dt = 0.05;
    for (var i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) { this.particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 160 * dt;
    }
  };

  Renderer.prototype.draw = function (chargeMs, isCharging) {
    var c = this.ctx, W = C.WORLD.W, H = C.WORLD.H, v = this.view;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.cv.width, this.cv.height);
    c.save();                                   // save[1] 全局
    c.translate(v.ox, v.oy); c.scale(v.sc, v.sc);
    this._sky(c, W, H);
    this._aurora(c, W, H);
    this._water(c, W, H);
    this._islands(c, W, H);
    this._player(c);
    // 指引线：蓄力中 + 当前模式允许（简单全程 / 冒险仅前三块）
    if (isCharging && this.run.guideEnabled()) this._predict(c, chargeMs);
    this._particles(c);
    c.restore();                                // restore[1] 全局
  };

  Renderer.prototype._sky = function (c, W, H) {
    var r = this.run, sk = this.skin;
    var chs = sk.chapters, ch = chs[r.chapter];
    var next = chs[Math.min(chs.length - 1, r.chapter + 1)];
    var local = r.chapter === chs.length - 1 ? 0 :
      Math.max(0, Math.min(1, (r.maxGen - C.CHAPTERS[r.chapter].from) / Math.max(1, C.CHAPTERS[Math.min(C.CHAPTERS.length - 1, r.chapter + 1)].from - C.CHAPTERS[r.chapter].from)));
    var c1 = lerpCol(ch.sky[0], next.sky[0], local);
    var c2 = lerpCol(ch.sky[1], next.sky[1], local);
    var g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, c1); g.addColorStop(0.62, c2); g.addColorStop(1, '#050f1e');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // 星尘随章节渐显
    var starA = ch.star;
    c.save(); c.globalAlpha = starA;            // save 星
    for (var i = 0; i < 70; i++) {
      var sx = (i * 97.13) % W, sy = (i * 53.7) % (H * 0.72);
      var tw = 0.5 + 0.5 * Math.sin(r.t * 1.6 + i);
      c.fillStyle = i % 7 === 0 ? sk.warm : sk.star;
      c.fillRect(sx, sy, 1 + tw * 1.4, 1 + tw * 1.4);
    }
    c.restore();                                // restore 星
  };

  Renderer.prototype._aurora = function (c, W, H) {
    var r = this.run, cam = this.camX(), aur = this.skin.aurora;
    c.save(); c.globalCompositeOperation = 'lighter';   // save 极光
    for (var band = 0; band < 3; band++) {
      var col = aur[band];
      var amp = 26 + band * 12, base = 90 + band * 38, speed = 0.35 + band * 0.12;
      c.beginPath();
      for (var x = -40; x <= W + 40; x += 16) {
        var yy = base + Math.sin((x + cam * 0.15) * 0.008 + r.t * speed + band) * amp
          + Math.sin(x * 0.019 - r.t * 0.5) * amp * 0.35;
        x === -40 ? c.moveTo(x, yy) : c.lineTo(x, yy);
      }
      for (var x2 = W + 40; x2 >= -40; x2 -= 16) {
        var yy2 = base + 62 + Math.sin((x2 + cam * 0.15) * 0.008 + r.t * speed + band) * amp;
        c.lineTo(x2, yy2);
      }
      c.closePath();
      var g = c.createLinearGradient(0, base - 40, 0, base + 80);
      g.addColorStop(0, col + '0)');
      g.addColorStop(0.5, col + (band === 2 ? '0.10)' : '0.14)'));
      g.addColorStop(1, col + '0)');
      c.fillStyle = g; c.fill();
    }
    c.restore();                                // restore 极光
  };

  Renderer.prototype._water = function (c, W, H) {
    var Y = C.WORLD.WATER_Y, r = this.run, wt = this.skin.water;
    var g = c.createLinearGradient(0, Y, 0, H);
    g.addColorStop(0, wt[0]); g.addColorStop(1, wt[1]);
    c.fillStyle = g; c.fillRect(0, Y, W, H - Y);
    c.save(); c.globalAlpha = 0.5; c.strokeStyle = this.skin.aurora[0] + '.28)'; c.lineWidth = 1.5;  // save 水
    for (var row = 0; row < 4; row++) {
      c.beginPath();
      for (var x = 0; x <= W; x += 20) {
        var yy = Y + 18 + row * 26 + Math.sin(x * 0.02 + r.t * 1.3 + row) * 4;
        x === 0 ? c.moveTo(x, yy) : c.lineTo(x, yy);
      }
      c.stroke();
    }
    c.restore();                                // restore 水
  };

  Renderer.prototype.camX = function () {
    var p = this.run.playerPos();
    return p.x - C.WORLD.W * C.WORLD.CAM_ANCHOR;
  };

  Renderer.prototype._islands = function (c, W, H) {
    var r = this.run, cam = this.camX(), Y = C.WORLD.WATER_Y, ice = this.skin.ice;
    // v1.2：身后多留一块（TAIL_KEEP=2）——站3号台仍看得到1号，站4号台才裁掉1号
    var start = Math.max(0, r.gen - C.WORLD.TAIL_KEEP), end = Math.min(r.islands.length, r.gen + 10);
    for (var i = start; i < end; i++) {
      var isl = r.islands[i];
      var x = r.islandX(isl) - cam, half = r.islandHalf(isl);
      if (x < -200 || x > W + 200) continue;
      // 水下影
      c.save(); c.globalAlpha = 0.22; c.fillStyle = '#000';    // save 影
      c.beginPath(); c.ellipse(x, Y + 26, half, 10, 0, 0, Math.PI * 2); c.fill(); c.restore();  // restore 影
      // 冰体（漂移台偏青、呼吸台偏紫、普通台偏白蓝）
      var pal = isl.drift ? ice.drift : isl.pulse ? ice.pulse : ice.normal;
      var c1 = pal[0], c2 = pal[1], c3 = pal[2];
      var g = c.createLinearGradient(0, Y - 14, 0, Y + 16);
      g.addColorStop(0, c1); g.addColorStop(0.5, c2); g.addColorStop(1, c3);
      c.save();                                 // save 冰
      c.fillStyle = g; roundRect(c, x - half, Y - 13, half * 2, 26, 10); c.fill();
      c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 2;
      roundRect(c, x - half, Y - 13, half * 2, 26, 10); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(x - half + 10, Y - 9, Math.max(4, half * 2 - 20), 2);
      c.restore();                              // restore 冰
      // 🞐 靶心点圈：标记完美落点区（半径=PERFECT_R），命中给高分+专属音效
      this._bullseye(c, x, Y - 13, isl);
      // 漂移台的呼吸提示环（可预测轨迹感）
      if (isl.drift && isl.drift.active && !isl.drift.frozen) {
        c.save(); c.globalAlpha = 0.35; c.strokeStyle = this.skin.aurora[2] + ')'; c.lineWidth = 1;  // save 漂移
        c.setLineDash([4, 6]);
        c.beginPath(); c.moveTo(x - isl.drift.amplitude, Y + 20); c.lineTo(x + isl.drift.amplitude, Y + 20); c.stroke();
        c.setLineDash([]); c.restore();           // restore 漂移
      }
      // 物种微光
      if (isl.sp >= 0 && !r.dex[isl.sp]) {
        var col = C.SPECIES[isl.sp][1], pulse = 0.6 + 0.4 * Math.sin(r.t * 3 + isl.sp);
        c.save(); c.globalAlpha = pulse; c.fillStyle = col;   // save 物种
        c.shadowColor = col; c.shadowBlur = 16;
        c.beginPath(); c.arc(x, Y - 24, 5, 0, Math.PI * 2); c.fill();
        c.shadowBlur = 0; c.globalAlpha = 0.9; c.strokeStyle = col; c.lineWidth = 1.4;
        c.beginPath(); c.arc(x, Y - 24, 9 + 2 * Math.sin(r.t * 2 + isl.sp), 0, Math.PI * 2); c.stroke();
        c.restore();                              // restore 物种
      }
    }
  };

  /** 靶心：冰面顶部的同心点圈，中心即完美落点（error ≤ PERFECT_R） */
  Renderer.prototype._bullseye = function (c, x, topY, isl) {
    var R = C.WORLD.PERFECT_R;
    var beat = 0.75 + 0.25 * Math.sin(this.run.t * 2.4 + isl.id * 0.6);
    c.save();                                    // save 靶心
    c.translate(x, topY - 1);
    c.globalAlpha = 0.9;
    c.strokeStyle = this.skin.warm; c.lineWidth = 1.4;
    c.beginPath(); c.ellipse(0, 0, R, R * 0.42, 0, 0, Math.PI * 2); c.stroke();
    c.globalAlpha = 0.5 * beat;
    c.beginPath(); c.ellipse(0, 0, R * 0.55, R * 0.24, 0, 0, Math.PI * 2); c.stroke();
    c.globalAlpha = 0.95; c.fillStyle = this.skin.warm;
    c.beginPath(); c.arc(0, 0, 1.8, 0, Math.PI * 2); c.fill();
    c.restore();                                 // restore 靶心
  };

  Renderer.prototype._player = function () {
    var r = this.run, p = r.playerPos(), cam = this.camX();
    var x = p.x - cam, y = p.y;
    var ch = this.skin.chapters[r.chapter], glow = this.skin.warm;
    var c = this.ctx;
    c.save();                                    // save 角色
    c.shadowColor = glow; c.shadowBlur = 20;
    var g = c.createRadialGradient(x, y - 6, 1, x, y - 6, 20);
    g.addColorStop(0, '#fff3d8'); g.addColorStop(0.55, glow); g.addColorStop(1, 'rgba(255,180,110,0)');
    c.fillStyle = g;
    c.beginPath(); c.ellipse(x, y - 6, 15, 12, 0, Math.PI, Math.PI * 2); c.fill();
    c.shadowBlur = 0;
    c.strokeStyle = glow; c.lineWidth = 2;
    c.beginPath(); c.ellipse(x, y - 6, 15, 12, 0, Math.PI, Math.PI * 2); c.stroke();
    c.strokeStyle = 'rgba(255,208,138,.75)'; c.lineWidth = 2;
    for (var i = -2; i <= 2; i++) {
      var tx = x + i * 5;
      c.beginPath(); c.moveTo(tx, y - 6);
      c.quadraticCurveTo(tx + Math.sin(r.t * 4 + i) * 4, y + 8, tx + Math.sin(r.t * 4 + i + 1) * 3, y + 18);
      c.stroke();
    }
    c.fillStyle = '#4a2e1a';
    c.beginPath(); c.arc(x - 5, y - 8, 1.8, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(x + 5, y - 8, 1.8, 0, Math.PI * 2); c.fill();
    c.restore();                                 // restore 角色
  };

  /** 蓄力落点预测：把"还没发生的事"画出来（竞品灵魂——落点可视化） */
  Renderer.prototype._predict = function (c, chargeMs) {
    var r = this.run, cam = this.camX(), Y = C.WORLD.WATER_Y;
    var pr = r.predict(chargeMs);
    var px = pr.x - cam;
    c.save();                                    // save 预测
    // 飞行弧线预测（虚线抛物线）——起点/终点基于站立线 STAND_Y
    var T = 2 * C.WORLD.JUMP_VY / C.WORLD.GRAVITY;
    c.setLineDash([4, 6]); c.strokeStyle = 'rgba(255,208,138,.35)'; c.lineWidth = 1.5;
    c.beginPath();
    var sx = r.currentX() - cam, SY = C.WORLD.STAND_Y;
    for (var t = 0; t <= T; t += T / 20) {
      var x = sx + (pr.x - r.currentX()) * (t / T);
      var y = SY - C.WORLD.JUMP_VY * t + 0.5 * C.WORLD.GRAVITY * t * t;
      t === 0 ? c.moveTo(x, y) : c.lineTo(x, y);
    }
    c.stroke(); c.setLineDash([]);
    // 落点圈：命中绿、完美金、失手红
    c.strokeStyle = pr.hit ? (pr.perfect ? this.skin.warm : '#6fe3c4') : '#ff7a8a';
    c.lineWidth = 2.5;
    c.beginPath(); c.ellipse(px, Y - 13, 13, 5.5, 0, 0, Math.PI * 2); c.stroke();
    if (pr.perfect) {
      c.beginPath(); c.ellipse(px, Y - 13, 6, 2.6, 0, 0, Math.PI * 2); c.stroke();
    }
    c.fillStyle = 'rgba(255,255,255,.9)'; c.font = 'bold 11px sans-serif'; c.textAlign = 'center';
    c.fillText(Math.round(chargeMs) + 'ms', px, Y - 30);
    c.restore();                                 // restore 预测
  };

  Renderer.prototype._particles = function (c) {
    var cam = this.camX();
    c.save(); c.globalCompositeOperation = 'lighter';   // save 粒子
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i], a = Math.max(0, p.life / p.max);
      c.globalAlpha = a; c.fillStyle = p.col;
      c.beginPath(); c.arc(p.x - cam, p.y, p.r, 0, Math.PI * 2); c.fill();
    }
    c.restore();                                 // restore 粒子
  };

  NS.Renderer = Renderer;
})(typeof window !== 'undefined' ? window : globalThis);
