// render.js — 《锻光》Canvas 绘制层（暗底留白 · 锻光唯一暖点 · 节奏光环 · 落锤光爆）
(function (global) {
  "use strict";

  var EMBER = "232,162,75";      // 锻光金橙（唯一暖点）
  var EMBER_CORE = "255,217,160";
  var THUNDER = "196,85,59";     // 雷霆拍暖红（朱柿系）
  var COOL = "150,170,200";      // 偏拍冷灰蓝

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function Renderer(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.W = 0; this.H = 0; this.dpr = 1;
    this.particles = [];
    this.embers = [];
    this.t = 0;
    this.blade = null;
    this.forgeT = -1;
    this.ringPulse = 0;
    this.shake = 0;
    this._initEmbers();
  }

  Renderer.prototype._initEmbers = function () {
    this.embers = [];
    var r = mulberry32(20260928);
    for (var i = 0; i < 26; i++) {
      this.embers.push({
        x: r(), y: r(), s: 0.2 + r() * 0.6,
        vy: -(0.004 + r() * 0.01), a: 0.05 + r() * 0.18, ph: r() * 6.28
      });
    }
  };

  Renderer.prototype.resize = function () {
    var rect = this.canvas.getBoundingClientRect();
    var w = Math.max(1, Math.floor(rect.width));
    var h = Math.max(1, Math.floor(rect.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.6);
    this.canvas.width = Math.floor(w * this.dpr);
    this.canvas.height = Math.floor(h * this.dpr);
    this.W = w; this.H = h;
  };

  Renderer.prototype.center = function () { return { x: this.W / 2, y: this.H * 0.46 }; };

  Renderer.prototype.geom = function () {
    var c = this.center();
    var base = Math.min(this.W, this.H);
    return { cx: c.x, cy: c.y, RT: base * 0.20, AMP: base * 0.26, ingot: base * 0.012 };
  };

  Renderer.prototype.consume = function (events) {
    var self = this;
    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      if (ev.type === "strike") self._spawnBurst(ev);
      else if (ev.type === "forge") { self.blade = self._makeBlade(ev.bladeSeed); self.forgeT = self.t; self.shake = 14; self._bigBloom(); }
    }
  };

  Renderer.prototype._spawnBurst = function (ev) {
    var g = this.geom();
    var col = ev.grade === "perfect" ? EMBER_CORE : (ev.grade === "good" ? EMBER : COOL);
    var n = ev.grade === "miss" ? 6 : Math.round(10 + ev.burst * 22);
    var spd = (ev.grade === "miss" ? 1.2 : 2.4 + ev.burst * 3.2) * (Math.min(this.W, this.H) / 720);
    for (var i = 0; i < n; i++) {
      var ang = Math.random() * Math.PI * 2;
      var v = spd * (0.4 + Math.random() * 0.8);
      this.particles.push({
        x: g.cx, y: g.cy, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - 0.6,
        life: 1, decay: 0.012 + Math.random() * 0.02,
        r: (ev.grade === "miss" ? 1.2 : 1.6 + ev.burst * 2.2) * (Math.min(this.W, this.H) / 720),
        col: col, heat: ev.grade !== "miss"
      });
    }
    this.particles.push({ ring: true, x: g.cx, y: g.cy, life: 1, decay: 0.045, r: g.RT * 0.5, R: g.RT * (1.4 + ev.burst), col: col });
    if (ev.grade !== "miss") this.ringPulse = 1;
    if (ev.heavy) this.shake = Math.max(this.shake, 8);
    if (ev.auto) this.ringPulse = 1;
  };

  Renderer.prototype._bigBloom = function () {
    var g = this.geom();
    for (var i = 0; i < 60; i++) {
      var ang = Math.random() * Math.PI * 2, v = (2 + Math.random() * 6) * (Math.min(this.W, this.H) / 720);
      this.particles.push({ x: g.cx, y: g.cy, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, life: 1, decay: 0.008 + Math.random() * 0.01, r: (2 + Math.random() * 3) * (Math.min(this.W, this.H) / 720), col: EMBER_CORE, heat: true });
    }
    this.particles.push({ ring: true, x: g.cx, y: g.cy, life: 1, decay: 0.02, r: g.RT * 0.4, R: g.RT * 3.4, col: EMBER_CORE });
  };

  Renderer.prototype._makeBlade = function (seed) {
    var r = mulberry32(seed >>> 0);
    var curve = (r() - 0.5) * 0.5;
    var len = 0.7 + r() * 0.5;
    var taper = 0.4 + r() * 0.5;
    var guard = 0.5 + r() * 0.5;
    return { curve: curve, len: len, taper: taper, guard: guard, hue: r() };
  };

  Renderer.prototype.frame = function (game, dt) {
    this.t += dt;
    var ctx = this.ctx, W = this.W, H = this.H;
    if (!W || !H) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // 背景：暗底 + 中心微亮（留白负空间）
    var bg = ctx.createRadialGradient(W / 2, H * 0.46, 0, W / 2, H * 0.46, Math.max(W, H) * 0.72);
    bg.addColorStop(0, "#12121a");
    bg.addColorStop(0.55, "#0a0a10");
    bg.addColorStop(1, "#050507");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

    this._drawEmbers(ctx, dt);
    this._drawAnvil(ctx);
    this._drawRings(ctx, game);
    this._drawIngot(ctx, game);
    this._drawResonance(ctx, game);
    this._drawParticles(ctx, dt);
  };

  Renderer.prototype._drawEmbers = function (ctx, dt) {
    for (var i = 0; i < this.embers.length; i++) {
      var e = this.embers[i];
      e.y += e.vy * dt * 60;
      if (e.y < -0.05) { e.y = 1.05; e.x = Math.random(); }
      var x = e.x * this.W, y = e.y * this.H;
      var a = e.a * (0.6 + 0.4 * Math.sin(this.t * 1.5 + e.ph));
      ctx.beginPath();
      ctx.fillStyle = "rgba(" + EMBER + "," + a.toFixed(3) + ")";
      ctx.arc(x, y, e.s * (Math.min(this.W, this.H) / 720) * 1.4, 0, 6.2832);
      ctx.fill();
    }
  };

  Renderer.prototype._drawAnvil = function (ctx) {
    var g = this.geom();
    var w = g.RT * 1.7, top = g.cy + g.RT * 0.95;
    ctx.save();
    ctx.fillStyle = "rgba(18,18,24,0.92)";
    ctx.strokeStyle = "rgba(60,60,72,0.5)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(g.cx - w * 0.5, top);
    ctx.lineTo(g.cx + w * 0.5, top);
    ctx.lineTo(g.cx + w * 0.32, top + w * 0.22);
    ctx.lineTo(g.cx + w * 0.18, top + w * 0.22);
    ctx.lineTo(g.cx + w * 0.18, top + w * 0.5);
    ctx.lineTo(g.cx - w * 0.18, top + w * 0.5);
    ctx.lineTo(g.cx - w * 0.18, top + w * 0.22);
    ctx.lineTo(g.cx - w * 0.32, top + w * 0.22);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  };

  Renderer.prototype._drawRings = function (ctx, game) {
    var g = this.geom();
    var st = game.getState();
    var phase = st.phase;
    var approach = g.RT + (1 - phase) * g.AMP;  // 由外向内扫到 RT 时落锤
    var heavyNow = st.heavy && (phase > 0.82 || phase < 0.05);

    // 目标环（静态，暗）
    ctx.beginPath();
    ctx.strokeStyle = "rgba(" + (heavyNow ? THUNDER : EMBER) + ",0.18)";
    ctx.lineWidth = 2;
    ctx.arc(g.cx, g.cy, g.RT, 0, 6.2832);
    ctx.stroke();

    // 逼近环
    var near = 1 - Math.min(1, Math.abs(approach - g.RT) / g.AMP); // 越近越亮
    ctx.beginPath();
    ctx.strokeStyle = "rgba(" + (heavyNow ? THUNDER : EMBER) + "," + (0.25 + near * 0.65).toFixed(3) + ")";
    ctx.lineWidth = 2 + near * 3;
    ctx.arc(g.cx, g.cy, approach, 0, 6.2832);
    ctx.stroke();

    // 拍点脉冲
    if (this.ringPulse > 0.01) {
      ctx.beginPath();
      ctx.strokeStyle = "rgba(" + EMBER_CORE + "," + (this.ringPulse * 0.5).toFixed(3) + ")";
      ctx.lineWidth = 1.5;
      ctx.arc(g.cx, g.cy, g.RT * (1 + (1 - this.ringPulse) * 0.5), 0, 6.2832);
      ctx.stroke();
      this.ringPulse *= 0.9;
    }

    if (heavyNow) {
      ctx.fillStyle = "rgba(" + THUNDER + ",0.9)";
      ctx.font = "600 " + Math.round(g.RT * 0.22) + "px system-ui,sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("雷", g.cx, g.cy - g.RT - g.AMP * 0.5);
    }
  };

  Renderer.prototype._drawIngot = function (ctx, game) {
    var g = this.geom();
    var st = game.getState();
    var base = Math.min(this.W, this.H);
    var heat = st.heat;
    var prog = st.progress;
    ctx.save();
    var sx = 0, sy = 0;
    if (this.shake > 0.2) { sx = (Math.random() - 0.5) * this.shake; sy = (Math.random() - 0.5) * this.shake; this.shake *= 0.86; }
    ctx.translate(g.cx + sx, g.cy + sy);

    if (st.forged && this.blade) {
      this._drawBlade(ctx, base, heat);
    } else {
      // 铁坯：随进度长高、随热度发亮
      var hgt = g.RT * (0.5 + prog * 1.4);
      var wdt = g.ingot * (1 + prog * 0.6);
      var glow = 0.4 + heat * 0.6;
      // 外晕
      var rg = ctx.createRadialGradient(0, 0, 0, 0, 0, g.RT * (1.1 + heat * 0.6));
      rg.addColorStop(0, "rgba(" + EMBER_CORE + "," + (0.5 * glow).toFixed(3) + ")");
      rg.addColorStop(0.4, "rgba(" + EMBER + "," + (0.32 * glow).toFixed(3) + ")");
      rg.addColorStop(1, "rgba(" + EMBER + ",0)");
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(0, 0, g.RT * (1.1 + heat * 0.6), 0, 6.2832); ctx.fill();
      // 坯体
      ctx.fillStyle = "rgba(" + EMBER_CORE + "," + (0.55 + heat * 0.4).toFixed(3) + ")";
      this._roundRect(ctx, -wdt, -hgt, wdt * 2, hgt * 2, wdt);
      ctx.fill();
      // 顶部亮芯
      ctx.fillStyle = "rgba(255,255,245," + (0.3 + heat * 0.5).toFixed(3) + ")";
      ctx.beginPath(); ctx.arc(0, -hgt * 0.6, wdt * 0.6, 0, 6.2832); ctx.fill();
    }
    ctx.restore();
  };

  Renderer.prototype._drawBlade = function (ctx, base, heat) {
    var b = this.blade;
    var L = base * 0.30 * b.len;
    var bladeGlow = 0.6 + heat * 0.4;
    // 刃身光晕
    var rg = ctx.createRadialGradient(0, 0, 0, 0, 0, L * 1.6);
    rg.addColorStop(0, "rgba(" + EMBER_CORE + "," + (0.6 * bladeGlow).toFixed(3) + ")");
    rg.addColorStop(0.5, "rgba(" + EMBER + "," + (0.28 * bladeGlow).toFixed(3) + ")");
    rg.addColorStop(1, "rgba(" + EMBER + ",0)");
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(0, 0, L * 1.6, 0, 6.2832); ctx.fill();

    ctx.save();
    ctx.rotate(b.curve * 0.5);
    // 刃身（细长三角 + 弧度）
    ctx.beginPath();
    ctx.moveTo(0, -L);
    ctx.quadraticCurveTo(L * 0.10 * b.taper, -L * 0.3, 0, L * 0.12);
    ctx.quadraticCurveTo(-L * 0.06, -L * 0.3, 0, -L);
    ctx.closePath();
    var bg2 = ctx.createLinearGradient(0, -L, 0, L * 0.12);
    bg2.addColorStop(0, "rgba(255,240,220," + (0.85 * bladeGlow).toFixed(3) + ")");
    bg2.addColorStop(1, "rgba(" + EMBER + "," + (0.7 * bladeGlow).toFixed(3) + ")");
    ctx.fillStyle = bg2; ctx.fill();
    // 刃线高光
    ctx.strokeStyle = "rgba(255,255,250," + (0.7 * bladeGlow).toFixed(3) + ")";
    ctx.lineWidth = Math.max(1, base * 0.004);
    ctx.beginPath(); ctx.moveTo(0, -L); ctx.lineTo(0, L * 0.1); ctx.stroke();
    // 护手
    ctx.fillStyle = "rgba(" + EMBER + "," + (0.8 * bladeGlow).toFixed(3) + ")";
    this._roundRect(ctx, -L * 0.14 * b.guard, L * 0.12, L * 0.28 * b.guard, L * 0.05, L * 0.02);
    ctx.fill();
    // 柄
    ctx.fillStyle = "rgba(" + EMBER_CORE + "," + (0.5 * bladeGlow).toFixed(3) + ")";
    this._roundRect(ctx, -L * 0.04, L * 0.17, L * 0.08, L * 0.22, L * 0.02);
    ctx.fill();
    ctx.restore();
  };

  Renderer.prototype._drawResonance = function (ctx, game) {
    var g = this.geom();
    var st = game.getState();
    var r = g.RT * 1.32;
    var a0 = -Math.PI / 2;
    var a1 = a0 + st.resonance * Math.PI * 2;
    ctx.beginPath();
    ctx.strokeStyle = "rgba(80,80,95,0.4)";
    ctx.lineWidth = 3;
    ctx.arc(g.cx, g.cy, r, 0, 6.2832); ctx.stroke();
    if (st.resonance > 0.001) {
      ctx.beginPath();
      ctx.strokeStyle = "rgba(" + EMBER_CORE + ",0.9)";
      ctx.lineWidth = 3;
      ctx.arc(g.cx, g.cy, r, a0, a1); ctx.stroke();
    }
  };

  Renderer.prototype._drawParticles = function (ctx, dt) {
    var arr = this.particles;
    for (var i = arr.length - 1; i >= 0; i--) {
      var p = arr[i];
      if (p.ring) {
        p.life -= p.decay;
        if (p.life <= 0) { arr.splice(i, 1); continue; }
        var rr = p.r + (p.R - p.r) * (1 - p.life);
        ctx.beginPath();
        ctx.strokeStyle = "rgba(" + p.col + "," + (p.life * 0.5).toFixed(3) + ")";
        ctx.lineWidth = 2 * p.life + 0.5;
        ctx.arc(p.x, p.y, rr, 0, 6.2832); ctx.stroke();
        continue;
      }
      p.x += p.vx; p.y += p.vy; p.vy += 0.04; p.life -= p.decay;
      if (p.life <= 0) { arr.splice(i, 1); continue; }
      var a = p.life * (p.heat ? 0.95 : 0.5);
      ctx.beginPath();
      ctx.fillStyle = "rgba(" + p.col + "," + a.toFixed(3) + ")";
      ctx.arc(p.x, p.y, p.r * (0.4 + p.life * 0.6), 0, 6.2832); ctx.fill();
    }
  };

  Renderer.prototype._roundRect = function (ctx, x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  if (typeof module !== "undefined" && module.exports) module.exports = Renderer;
  else global.ForgeRender = Renderer;
})(typeof window !== "undefined" ? window : this);
