/*
 * 334-cairn · render.js
 * Canvas2D 绘制层：留白暖陶底色 + 朱柿(#C4553B)唯一暖点 + 落点预测可读性武器。
 * 依赖 window.CairnGame 提供的常量。纯绘制，不修改 state。
 */
(function (root) {
  'use strict';
  const G = root.CairnGame;
  const W = G.W, H = G.H, SH = G.SH, ASY = G.ACTIVE_SCREEN_Y;

  let bgGrad = null;

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); return; }
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawSlab(ctx, st, slab, wb, glowOverride) {
    const y = ASY - (wb + SH - st.camBase);
    const w = slab.w, x = slab.x - w / 2;
    // 软阴影
    ctx.save();
    ctx.fillStyle = 'rgba(70,50,30,0.12)';
    roundRect(ctx, x + 2, y + 4, w, SH, 9); ctx.fill();
    ctx.restore();
    // 主体渐变
    const g = ctx.createLinearGradient(0, y, 0, y + SH);
    g.addColorStop(0, '#DDCAB0');
    g.addColorStop(1, '#C6B18F');
    ctx.fillStyle = g;
    roundRect(ctx, x, y, w, SH, 9); ctx.fill();
    // 描边
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(96,74,54,0.22)';
    roundRect(ctx, x + 0.5, y + 0.5, w - 1, SH - 1, 9); ctx.stroke();
    // 顶面高光
    ctx.fillStyle = 'rgba(255,250,240,0.25)';
    roundRect(ctx, x + 4, y + 3, w - 8, 4, 3); ctx.fill();
    // 朱柿辉光（完美/落定）
    const glow = glowOverride != null ? glowOverride : slab.glow;
    if (glow > 0.01) {
      const rg = ctx.createRadialGradient(slab.x, y + SH / 2, 2, slab.x, y + SH / 2, w * 0.75 + 18);
      rg.addColorStop(0, 'rgba(196,85,59,' + (0.45 * glow) + ')');
      rg.addColorStop(1, 'rgba(196,85,59,0)');
      ctx.save();
      ctx.fillStyle = rg;
      roundRect(ctx, x - 16, y - 12, w + 32, SH + 24, 14); ctx.fill();
      ctx.restore();
      // 顶缘朱柿细线
      ctx.strokeStyle = 'rgba(196,85,59,' + (0.7 * glow) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x + 6, y + 2); ctx.lineTo(x + w - 6, y + 2); ctx.stroke();
    }
  }

  function draw(ctx, st) {
    // 背景
    if (!bgGrad) {
      bgGrad = ctx.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, '#F4ECDD');
      bgGrad.addColorStop(1, '#E8DAC4');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 飘落微粒（HIROSTOPTIME「飘落」基因）
    ctx.save();
    st.motes.forEach(function (m) {
      ctx.fillStyle = 'rgba(150,110,80,' + m.a + ')';
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, 6.283); ctx.fill();
    });
    ctx.restore();

    // 当前塔顶中心引导线（帮助瞄准）
    const top = st.tower[st.tower.length - 1];
    ctx.save();
    ctx.strokeStyle = 'rgba(150,110,80,0.16)';
    ctx.setLineDash([4, 6]); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(top.x, ASY - (st.tower.length * SH - st.camBase)); ctx.lineTo(top.x, ASY - (st.camBase + G.HOVER_GAP - st.camBase)); ctx.stroke();
    ctx.restore();

    // 塔身（只画可见区间）
    for (let i = 0; i < st.tower.length; i++) {
      const s = st.tower[i];
      const wb = i * SH;
      const y = ASY - (wb + SH - st.camBase);
      if (y > H + SH || y + SH < -SH) continue;
      drawSlab(ctx, st, s, wb);
    }

    // 落点预测（idle：把滑动块投影到塔顶，按对齐质量着色）
    if (st.phase === 'idle' && st.status === 'play') {
      const m = st.moving, t = top;
      const left = Math.max(m.x - m.w / 2, t.x - t.w / 2);
      const right = Math.min(m.x + m.w / 2, t.x + t.w / 2);
      const overlap = right - left;
      const perfect = Math.abs(m.x - t.x) <= G.PERFECT_TOL;
      const yTop = ASY - (st.tower.length * SH + SH - st.camBase);
      let col = 'rgba(120,96,70,0.20)';
      if (perfect) col = 'rgba(196,85,59,0.30)';
      else if (overlap <= G.MIN_OVERLAP) col = 'rgba(120,96,70,0.10)';
      ctx.save();
      ctx.fillStyle = col;
      roundRect(ctx, m.x - m.w / 2, yTop, m.w, SH, 9); ctx.fill();
      ctx.restore();
    }

    // 滑动中的石块
    if (st.phase === 'idle' && st.status === 'play') {
      const m = st.moving;
      const wb = st.camBase + G.HOVER_GAP;
      const y = ASY - (wb + SH - st.camBase);
      ctx.save();
      ctx.fillStyle = '#E7D7BD';
      roundRect(ctx, m.x - m.w / 2, y, m.w, SH, 9); ctx.fill();
      ctx.setLineDash([5, 5]); ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(150,110,80,0.55)';
      roundRect(ctx, m.x - m.w / 2, y, m.w, SH, 9); ctx.stroke();
      ctx.restore();
    }

    // 下落中的石块
    if (st.phase === 'falling' && st.falling) {
      const f = st.falling;
      const y = ASY - (f.wb + SH - st.camBase);
      ctx.save();
      ctx.fillStyle = '#E7D7BD';
      roundRect(ctx, f.x - f.w / 2, y, f.w, SH, 9); ctx.fill();
      ctx.strokeStyle = 'rgba(150,110,80,0.5)'; ctx.lineWidth = 1.5;
      roundRect(ctx, f.x - f.w / 2, y, f.w, SH, 9); ctx.stroke();
      ctx.restore();
    }

    // 落空飞出的石块
    if (st.missSlab) {
      const f = st.missSlab;
      const y = ASY - (f.wb + SH - st.camBase);
      ctx.save(); ctx.globalAlpha = 0.6;
      ctx.fillStyle = '#C6B18F';
      roundRect(ctx, f.x - f.w / 2, y, f.w, SH, 9); ctx.fill();
      ctx.restore();
    }

    // 碎石粒子
    ctx.save();
    st.particles.forEach(function (p) {
      const y = ASY - (p.wy - st.camBase);
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.translate(p.x, y); ctx.rotate(p.rot);
      ctx.fillStyle = '#B89C78';
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    });
    ctx.restore();
  }

  root.CairnRender = { draw: draw };
})(typeof self !== 'undefined' ? self : this);
