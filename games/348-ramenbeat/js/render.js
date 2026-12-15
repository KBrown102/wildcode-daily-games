// render.js — Canvas2D 世界渲染（浮世绘夜·深夜面馆）× 落料/汤纹效果
(function (root) {
  "use strict";
  const TAU = Math.PI * 2;

  // 夜面调色：靛蓝夜 + 灯笼暖光 + 朱柿碗（唯一暖点）
  const COL = {
    skyTop: "#1d2a44",
    skyBot: "#372a3c",
    lantern: "rgba(255,196,120,0.16)",
    laneA: "rgba(255,255,255,0.045)",
    laneB: "rgba(255,205,150,0.05)",
    sep: "rgba(255,255,255,0.12)",
    counter: "#8a5a3b",
    counterGlow: "rgba(255,180,110,0.35)",
    bowl: "#C4553B", // 朱柿碗
    broth: "#eec079",
    brothRim: "rgba(255,236,200,0.75)",
    miss: "#8f8b96",
    perfect: "#ffd98a",
    good: "#f2e2c4",
    text: "#f2e2c4",
  };
  // 每条轨一种配料：0 鱼板（鸣门卷）· 1 溏心蛋 · 2 青菜
  const TOPPINGS = [
    { base: "#f7f3ea", edge: "#e3d6c2", inner: "#ef8fa3" },
    { base: "#f5e8c8", edge: "#dcc79c", inner: "#f0a04b" },
    { base: "#7fb069", edge: "#5c8a4c", inner: "#cfe6b8" },
  ];

  let particles = [];
  let splashes = [];

  function reset() { particles = []; splashes = []; }

  function toppingFor(lane) { return TOPPINGS[lane % TOPPINGS.length]; }

  function spawnHit(view, lane, result) {
    const x = lane * view.laneW + view.laneW / 2;
    const y = view.hitLineY;
    splashes.push({ x: x, y: y, t: 0, life: 0.5, result: result, lane: lane });
    const t = toppingFor(lane);
    const n = result === "perfect" ? 16 : 9;
    const accent = result === "perfect" ? COL.perfect : COL.good;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.4;
      const sp = 70 + Math.random() * 160;
      particles.push({
        x: x, y: y - 4,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0.45 + Math.random() * 0.4, max: 0.85,
        size: 3.5 + Math.random() * 5.5,
        color: Math.random() < 0.35 ? accent : (Math.random() < 0.5 ? t.base : t.inner),
        rot: Math.random() * TAU, spin: (Math.random() - 0.5) * 8,
      });
    }
    // 落碗汤纹
    particles.push({ x: x, y: y, vx: 0, vy: 0, life: 0.55, max: 0.55, size: view.noteR, color: result === "perfect" ? COL.perfect : COL.brothRim, ring: true, rot: 0, spin: 0 });
  }

  function update(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      if (!p.ring) {
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt;
        p.vx *= 0.985; p.rot += p.spin * dt;
      }
    }
    for (let i = splashes.length - 1; i >= 0; i--) {
      splashes[i].t += dt;
      if (splashes[i].t >= splashes[i].life) splashes.splice(i, 1);
    }
  }

  function drawTopping(ctx, x, y, r, lane) {
    const t = toppingFor(lane);
    ctx.fillStyle = t.base; ctx.strokeStyle = t.edge; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.stroke();
    if (lane % 3 === 0) { // 鸣门卷螺旋
      ctx.strokeStyle = t.inner; ctx.lineWidth = Math.max(2, r * 0.28);
      ctx.beginPath(); ctx.arc(x, y, r * 0.45, 0.6, 0.6 + Math.PI * 1.5); ctx.stroke();
    } else if (lane % 3 === 1) { // 溏心蛋
      ctx.fillStyle = t.inner;
      ctx.beginPath(); ctx.arc(x, y, r * 0.48, 0, TAU); ctx.fill();
    } else { // 青菜叶脉
      ctx.strokeStyle = t.inner; ctx.lineWidth = Math.max(2, r * 0.16);
      ctx.beginPath(); ctx.moveTo(x - r * 0.5, y); ctx.lineTo(x + r * 0.5, y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, y - r * 0.5); ctx.lineTo(x, y + r * 0.5); ctx.stroke();
    }
  }

  function drawBg(ctx, view) {
    const grd = ctx.createLinearGradient(0, 0, 0, view.H);
    grd.addColorStop(0, COL.skyTop);
    grd.addColorStop(1, COL.skyBot);
    ctx.fillStyle = grd; ctx.fillRect(0, 0, view.W, view.H);
    // 灯笼暖光
    const rg = ctx.createRadialGradient(view.W * 0.5, view.H * 0.06, 10, view.W * 0.5, view.H * 0.06, view.W * 0.75);
    rg.addColorStop(0, COL.lantern); rg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = rg; ctx.fillRect(0, 0, view.W, view.H);
  }

  function drawLanes(ctx, view) {
    for (let l = 0; l < view.lanes; l++) {
      ctx.fillStyle = l % 2 === 0 ? COL.laneA : COL.laneB;
      ctx.fillRect(l * view.laneW, 0, view.laneW, view.H);
    }
    ctx.strokeStyle = COL.sep; ctx.lineWidth = 1;
    for (let l = 1; l < view.lanes; l++) {
      ctx.beginPath(); ctx.moveTo(l * view.laneW, 0); ctx.lineTo(l * view.laneW, view.H); ctx.stroke();
    }
  }

  function drawBowls(ctx, view) {
    // 台面
    ctx.save();
    ctx.shadowColor = COL.counterGlow; ctx.shadowBlur = 14;
    ctx.strokeStyle = COL.counter; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(0, view.hitLineY + 14); ctx.lineTo(view.W, view.hitLineY + 14); ctx.stroke();
    ctx.restore();
    // 每条轨一只朱柿碗（碗口即判定圈）
    for (let l = 0; l < view.lanes; l++) {
      const x = l * view.laneW + view.laneW / 2;
      const rx = view.noteR * 1.35, ry = view.noteR * 0.6;
      // 碗身
      ctx.fillStyle = COL.bowl;
      ctx.beginPath();
      ctx.moveTo(x - rx, view.hitLineY + 6);
      ctx.quadraticCurveTo(x - rx * 0.9, view.hitLineY + ry + 34, x, view.hitLineY + ry + 38);
      ctx.quadraticCurveTo(x + rx * 0.9, view.hitLineY + ry + 34, x + rx, view.hitLineY + 6);
      ctx.closePath(); ctx.fill();
      // 汤面
      ctx.fillStyle = COL.broth;
      ctx.beginPath(); ctx.ellipse(x, view.hitLineY + 6, rx * 0.92, ry * 0.62, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = COL.brothRim; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(x, view.hitLineY + 6, rx * 0.92, ry * 0.62, 0, 0, TAU); ctx.stroke();
    }
  }

  function drawNotes(ctx, g, view) {
    const tt = g.travelTime;
    for (let i = 0; i < g.notes.length; i++) {
      const n = g.notes[i];
      const p = (g.now - (n.hitTime - tt)) / tt;
      if (n.judged && n.result !== "miss") continue; // 命中后由 splash 表现
      if (p < -0.05 || p > 1.25) continue;
      const x = n.lane * view.laneW + view.laneW / 2;
      const y = view.spawnY + p * (view.hitLineY - view.spawnY);
      let alpha = 1;
      if (n.judged && n.result === "miss") alpha = Math.max(0, 1 - (p - 1) / 0.25);
      ctx.save(); ctx.globalAlpha = alpha;
      if (n.judged && n.result === "miss") {
        ctx.fillStyle = COL.miss;
        ctx.beginPath(); ctx.arc(x, y, view.noteR * 0.8, 0, TAU); ctx.fill();
      } else {
        drawTopping(ctx, x, y, view.noteR, n.lane);
      }
      ctx.restore();
    }
  }

  function drawEffects(ctx, view) {
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const a = Math.max(0, p.life / p.max);
      if (p.ring) {
        const rr = p.size * (1 + (1 - a) * 2.2);
        ctx.save(); ctx.globalAlpha = a * 0.75; ctx.strokeStyle = p.color; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, rr, rr * 0.5, 0, 0, TAU); ctx.stroke(); ctx.restore();
        continue;
      }
      ctx.save(); ctx.globalAlpha = a; ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.ellipse(0, 0, p.size, p.size * 0.6, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
    for (let i = 0; i < splashes.length; i++) {
      const s = splashes[i];
      const k = s.t / s.life;
      const alpha = 1 - k;
      ctx.save(); ctx.globalAlpha = alpha * 0.9;
      const col = s.result === "perfect" ? COL.perfect : COL.brothRim;
      ctx.strokeStyle = col; ctx.lineWidth = 3;
      const rr = view.noteR * (0.8 + k * 1.6);
      ctx.beginPath(); ctx.ellipse(s.x, s.y + 6, rr, rr * 0.5, 0, 0, TAU); ctx.stroke();
      if (s.result === "perfect") {
        // 正中：一道暖光柱轻闪
        const grd = ctx.createLinearGradient(s.x, s.y - view.noteR * 3, s.x, s.y);
        grd.addColorStop(0, "rgba(255,217,138,0)");
        grd.addColorStop(1, "rgba(255,217,138,0.5)");
        ctx.fillStyle = grd;
        ctx.fillRect(s.x - view.noteR * 0.35, s.y - view.noteR * 3, view.noteR * 0.7, view.noteR * 3);
      }
      ctx.restore();
    }
  }

  function draw(ctx, g, view, dt) {
    update(dt);
    drawBg(ctx, view);
    drawLanes(ctx, view);
    drawBowls(ctx, view);
    drawNotes(ctx, g, view);
    drawEffects(ctx, view);
  }

  // 结算页「本单出品」：把落进碗里的配料铺成一盘
  function drawGarden(ctx, garden, w, h, laneCount) {
    const grd = ctx.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, "#241f2c"); grd.addColorStop(1, "#312733");
    ctx.fillStyle = grd; ctx.fillRect(0, 0, w, h);
    const list = [];
    for (let i = 0; i < garden.full; i++) list.push({ lane: i % (laneCount || 1), good: false });
    for (let i = 0; i < garden.bud; i++) list.push({ lane: i % (laneCount || 1), good: true });
    const pad = 18;
    const cols = Math.max(1, Math.floor((w - pad * 2) / 52));
    const rows = Math.ceil(list.length / cols) || 1;
    const cw = (w - pad * 2) / cols, ch = Math.min(52, (h - pad * 2) / rows);
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      const cx = pad + cw * (i % cols) + cw / 2;
      const cy = pad + ch * Math.floor(i / cols) + ch / 2;
      if (it.good) ctx.globalAlpha = 0.75;
      drawTopping(ctx, cx, cy, 14, it.lane);
      ctx.globalAlpha = 1;
      if (!it.good) { // 正中的给一道朱柿细环
        ctx.strokeStyle = COL.bowl; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(cx, cy, 19, 0, TAU); ctx.stroke();
      }
    }
  }

  root.BBRender = { draw: draw, reset: reset, spawnHit: spawnHit, drawGarden: drawGarden, COL: COL, TOPPINGS: TOPPINGS };
})(window);
