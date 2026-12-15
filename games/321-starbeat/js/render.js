/*
 * 321-starbeat 渲染层（Canvas 2D）。只负责画，不改状态。
 * 视觉：深空底（HIROSTOPTIME 单色叙事）+ 青/品红/金三专色光砖 + 朱柿唯一暖点（球/脉冲）。
 */
(function (global) {
  "use strict";
  const G = global.Game321;
  const W = G.W, H = G.H;

  let cv, ctx, dpr = 1;
  let bgGrad = null, stars = [];

  function init(canvas) {
    cv = canvas;
    ctx = cv.getContext("2d");
  }

  // sc = 舞台 CSS 缩放（由 ui.layout 传入），保证 backing = 逻辑尺寸 × sc × dpr，
  // 即 density(backing/显示宽) = dpr，移动端 retina 也不糊。
  function resize(sc) {
    if (typeof sc !== "number" || !isFinite(sc) || sc <= 0) sc = 1;
    dpr = Math.min(global.devicePixelRatio || 1, 2.6);
    const scale = sc * dpr;
    cv.width = Math.max(1, Math.round(W * scale));
    cv.height = Math.max(1, Math.round(H * scale));
    cv.style.width = W + "px";
    cv.style.height = H + "px";
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    // 背景星点
    stars = [];
    let rng = 12345;
    for (let i = 0; i < 90; i++) {
      rng = (rng * 1664525 + 1013904223) >>> 0;
      stars.push({ x: (rng / 4294967296) * W, y: (rng / 4294967296) * H, r: 0.4 + (rng % 10) / 8, a: 0.15 + (rng % 30) / 80 });
    }
    bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, "#0a0e1a");
    bgGrad.addColorStop(0.55, "#0c1020");
    bgGrad.addColorStop(1, "#070a14");
  }

  function roundRect(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  const COLORS = {
    normal: { fill: "#2a4a6e", edge: "#7fd0ff", glow: "rgba(127,208,255,0.55)" },
    tough: { fill: "#5a2a4e", edge: "#ff7eb6", glow: "rgba(255,126,182,0.55)" },
    star: { fill: "#6e5a1e", edge: "#ffce54", glow: "rgba(255,206,84,0.6)" },
  };

  function drawBricks(st) {
    for (const b of st.bricks) {
      if (!b.alive) continue;
      const c = COLORS[b.type] || COLORS.normal;
      const dmg = 1 - b.hp / b.maxHp;
      ctx.save();
      ctx.shadowColor = c.glow;
      ctx.shadowBlur = 10;
      ctx.fillStyle = c.fill;
      roundRect(b.x, b.y, b.w, b.h, 5); ctx.fill();
      ctx.shadowBlur = 0;
      // 边框亮度随损伤提升
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = c.edge;
      ctx.globalAlpha = 0.6 + 0.4 * dmg;
      roundRect(b.x + 0.8, b.y + 0.8, b.w - 1.6, b.h - 1.6, 4); ctx.stroke();
      ctx.globalAlpha = 1;
      // 高光
      ctx.fillStyle = "rgba(255,255,255,0.10)";
      roundRect(b.x + 3, b.y + 2, b.w - 6, 3, 2); ctx.fill();
      ctx.restore();
    }
  }

  function drawPaddle(st) {
    const p = st.paddle;
    const x = p.x - p.w / 2, y = p.y;
    ctx.save();
    const g = ctx.createLinearGradient(x, 0, x + p.w, 0);
    g.addColorStop(0, "#7fd0ff");
    g.addColorStop(0.5, "#cfeaff");
    g.addColorStop(1, "#7fd0ff");
    ctx.shadowColor = "rgba(127,208,255,0.7)";
    ctx.shadowBlur = 14;
    ctx.fillStyle = g;
    roundRect(x, y, p.w, p.h, p.h / 2); ctx.fill();
    ctx.restore();
  }

  function drawOrb(st) {
    const o = st.orb;
    if (!o.live && st.state !== "aim") return;
    // 拖尾
    for (let i = 0; i < o.trail.length; i++) {
      const t = o.trail[i];
      const a = (i / o.trail.length) * 0.4;
      ctx.fillStyle = "rgba(196,85,59," + a.toFixed(3) + ")"; // 朱柿暖点
      ctx.beginPath();
      ctx.arc(t.x, t.y, o.r * (0.3 + i / o.trail.length * 0.7), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.save();
    ctx.shadowColor = st.charged ? "rgba(255,206,84,0.9)" : "rgba(196,85,59,0.9)";
    ctx.shadowBlur = 16;
    ctx.fillStyle = st.charged ? "#ffce54" : "#e8744f";
    ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawStars(st) {
    for (const s of st.stars) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.fillStyle = "#ffce54";
      ctx.shadowColor = "rgba(255,206,84,0.8)"; ctx.shadowBlur = 10;
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + i * (Math.PI * 2 / 5);
        const a2 = a + Math.PI / 5;
        ctx.lineTo(Math.cos(a) * s.r, Math.sin(a) * s.r);
        ctx.lineTo(Math.cos(a2) * s.r * 0.45, Math.sin(a2) * s.r * 0.45);
      }
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  function drawPops(st) {
    for (const p of st.pops) {
      ctx.globalAlpha = Math.max(0, p.life / 0.5);
      ctx.fillStyle = p.col;
      ctx.beginPath(); ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawBlasts(st) {
    for (const b of st.blasts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, b.life / 0.35);
      ctx.strokeStyle = "#ffce54";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawAim(st) {
    if (st.state !== "aim") return;
    const o = st.orb;
    const len = 120;
    const ex = o.x + Math.cos(st.aimAngle) * len;
    const ey = o.y + Math.sin(st.aimAngle) * len;
    ctx.save();
    ctx.strokeStyle = "rgba(207,234,255,0.5)";
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawBeat(st) {
    // 顶部节拍脉冲点
    const phase = G.beatPhase(st.time);
    const on = phase <= G.BEAT_WIN;
    const cx = W / 2, cy = 30;
    ctx.save();
    ctx.globalAlpha = on ? 1 : 0.35;
    ctx.fillStyle = on ? "#ffce54" : "#5a6a82";
    ctx.beginPath(); ctx.arc(cx, cy, on ? 7 : 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function draw(st) {
    if (!ctx) return;
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);
    // 星点
    for (const s of stars) {
      ctx.globalAlpha = s.a;
      ctx.fillStyle = "#9fb4d6";
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawBeat(st);
    drawBricks(st);
    drawStars(st);
    drawAim(st);
    drawPaddle(st);
    drawOrb(st);
    drawPops(st);
    drawBlasts(st);
  }

  global.Game321Render = { init, resize, draw };
})(typeof window !== "undefined" ? window : globalThis);
