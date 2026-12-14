/* 351-spiritpop · 渲染层（Canvas2D 世界 + 粒子特效，零依赖）
 * 世界用 Canvas 画，UI 用 DOM。DPR 上限 2.6，等比适配容器。
 */
(function (root) {
  "use strict";
  const G = root.Game351;
  const W = G.W, H = G.H, LAUNCHER = G.LAUNCHER;

  const Render = { canvas: null, ctx: null, dpr: 1, stars: [], parts: [], texts: [] };

  Render.init = function (canvas) {
    Render.canvas = canvas;
    Render.ctx = canvas.getContext("2d");
    // 预生成星点
    let s = 1234567;
    const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    Render.stars = [];
    for (let i = 0; i < 90; i++)
      Render.stars.push({ x: rnd() * W, y: rnd() * H * 0.85, r: rnd() * 1.4 + 0.3, a: rnd() * 0.5 + 0.15, p: rnd() * 6.28 });
    Render.fit();
    window.addEventListener("resize", Render.fit);
  };

  Render.fit = function () {
    const wrap = Render.canvas.parentElement;
    const pad = 8;
    const availW = wrap.clientWidth - pad * 2;
    const availH = wrap.clientHeight - pad * 2;
    const scale = Math.min(availW / W, availH / H);
    const cssW = Math.max(1, Math.round(W * scale));
    const cssH = Math.max(1, Math.round(H * scale));
    Render.canvas.style.width = cssW + "px";
    Render.canvas.style.height = cssH + "px";
    const dpr = Math.min(2.6, window.devicePixelRatio || 1);
    Render.dpr = dpr;
    Render.canvas.width = Math.round(W * dpr);
    Render.canvas.height = Math.round(H * dpr);
    Render.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  // —— 特效 ——
  Render.spawnHit = function (x, y, color, glow, big) {
    const n = big ? 22 : 14;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + Math.random();
      const sp = 60 + Math.random() * 180;
      Render.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 0.5 + Math.random() * 0.4, color: i % 2 ? color : glow, size: 2 + Math.random() * 2.5 });
    }
  };
  Render.spawnText = function (x, y, str, color) {
    Render.texts.push({ x, y, str, color, life: 0, max: 1.0 });
  };
  Render.spawnLaunch = function (x, y) {
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * 6.283, sp = 30 + Math.random() * 70;
      Render.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 0.35, color: "#E98A5E", size: 2 });
    }
  };
  Render.update = function (dt) {
    dt = Math.min(dt, 0.05);
    for (let i = Render.parts.length - 1; i >= 0; i--) {
      const p = Render.parts[i];
      p.life += dt;
      if (p.life >= p.max) { Render.parts.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94; p.vy = p.vy * 0.94 + 40 * dt;
    }
    for (let i = Render.texts.length - 1; i >= 0; i--) {
      const t = Render.texts[i];
      t.life += dt; t.y -= 26 * dt;
      if (t.life >= t.max) Render.texts.splice(i, 1);
    }
  };

  function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  function drawBackground(ctx, time) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#0c1020");
    g.addColorStop(0.55, "#0a0c16");
    g.addColorStop(1, "#06070d");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // 星点
    for (const st of Render.stars) {
      const tw = 0.6 + 0.4 * Math.sin(time * 1.2 + st.p);
      ctx.globalAlpha = st.a * tw;
      ctx.fillStyle = "#cdd6f5";
      ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // 底部暖晕
    const bg = ctx.createRadialGradient(LAUNCHER.x, LAUNCHER.y, 10, LAUNCHER.x, LAUNCHER.y, 220);
    bg.addColorStop(0, "rgba(196,85,59,.10)");
    bg.addColorStop(1, "rgba(196,85,59,0)");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    // 暗角
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.85);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0,.55)");
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  }

  function drawCreature(ctx, c, time) {
    const sp = G.SPECIES_BY_ID[c.species];
    const bob = Math.sin(c.bob) * 2.5;
    const x = c.x, y = c.y + bob, r = c.r;
    // 光晕
    const halo = ctx.createRadialGradient(x, y, 1, x, y, r * 2.4);
    halo.addColorStop(0, sp.glow);
    halo.addColorStop(0.35, sp.color);
    halo.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(x, y, r * 2.4, 0, 6.283); ctx.fill();
    ctx.globalAlpha = 1;
    // 核心
    const core = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r);
    core.addColorStop(0, "#ffffff");
    core.addColorStop(0.4, sp.glow);
    core.addColorStop(1, sp.color);
    ctx.fillStyle = core;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
    // 描边
    ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.stroke();
  }

  function drawLauncher(ctx) {
    const x = LAUNCHER.x, y = LAUNCHER.y;
    ctx.save();
    ctx.strokeStyle = "rgba(233,138,94,.9)"; ctx.lineWidth = 4; ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(x, y, 18, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    // 暖核座
    const g = ctx.createRadialGradient(x, y, 1, x, y, 12);
    g.addColorStop(0, "#fff"); g.addColorStop(0.5, "#E98A5E"); g.addColorStop(1, "#C4553B");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 9, 0, 6.283); ctx.fill();
    ctx.restore();
  }

  function drawAim(ctx, game) {
    const s = game.st;
    if (s.phase !== "playing" || !s.aim.active) return;
    const pts = game.previewTrajectory(40);
    ctx.save();
    ctx.fillStyle = "rgba(233,138,94,.7)";
    for (let i = 0; i < pts.length; i++) {
      const a = 1 - i / pts.length;
      ctx.globalAlpha = 0.15 + a * 0.55;
      ctx.beginPath(); ctx.arc(pts[i].x, pts[i].y, 2.6, 0, 6.283); ctx.fill();
    }
    ctx.restore();
  }

  function drawProjectile(ctx, p) {
    // 拖尾
    for (let i = 0; i < p.trail.length; i++) {
      const t = p.trail[i];
      const a = i / p.trail.length;
      ctx.globalAlpha = a * 0.5;
      ctx.fillStyle = "#E98A5E";
      ctx.beginPath(); ctx.arc(t.x, t.y, p.r * a * 0.9, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    const g = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.r * 2.2);
    g.addColorStop(0, "#fff"); g.addColorStop(0.4, "#E98A5E"); g.addColorStop(1, "rgba(196,85,59,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 2.2, 0, 6.283); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.6, 0, 6.283); ctx.fill();
  }

  function drawEffects(ctx) {
    for (const p of Render.parts) {
      const a = 1 - p.life / p.max;
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const t of Render.texts) {
      const a = 1 - t.life / t.max;
      ctx.globalAlpha = a;
      ctx.fillStyle = t.color;
      ctx.font = "700 18px system-ui,sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(t.str, t.x, t.y);
    }
    ctx.globalAlpha = 1; ctx.textAlign = "left";
  }

  Render.draw = function (game, time) {
    const ctx = Render.ctx;
    drawBackground(ctx, time);
    for (const c of game.st.creatures) if (c.alive) drawCreature(ctx, c, time);
    drawLauncher(ctx);
    drawAim(ctx, game);
    if (game.st.projectile) drawProjectile(ctx, game.st.projectile);
    drawEffects(ctx);
  };

  root.GameRender = Render;
})(typeof self !== "undefined" ? self : this);
