/*
 * 溪畔合成 · Streamside Merge — 渲染层（Canvas2D，只读状态绘制 + 轻量粒子系统）
 * 不持有游戏逻辑，所有状态来自 game.js 的 state。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.STREAMMERGE = root.STREAMMERGE || {}; root.STREAMMERGE.Render = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const COLS = 6, ROWS = 6;

  const TIER = {
    1: { base: '#8b969c', dark: '#6f7a80', light: '#aeb8bd', accent: '#7fae6e' },
    2: { base: '#e8b14a', dark: '#c8902f', light: '#f6d488', accent: '#fff0c8' },
    3: { base: '#a8957f', dark: '#87755f', light: '#c7b6a0', accent: '#d9c7ad' },
    4: { base: '#6f9bc4', dark: '#517ea3', light: '#9cc0e0', accent: '#cfe6f5' },
    5: { base: '#cf729f', dark: '#a95382', light: '#e9a3c4', accent: '#ffd6ea' },
    6: { base: '#6fae8f', dark: '#4f8b6e', light: '#9bd2b3', accent: '#d4f0e0' },
    7: { base: '#b9c6e8', dark: '#94a6d2', light: '#dde6f7', accent: '#ffffff' }
  };

  let particles = [];
  let ripples = [];
  let floats = [];
  let t = 0; // 全局时间（秒），用于背景缓动

  function rnd(a, b) { return a + Math.random() * (b - a); }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function computeLayout(W, H) {
    const pad = 16;
    const topBar = 60;
    const bottomBar = 108;
    const availW = W - pad * 2;
    const availH = H - topBar - bottomBar;
    const board = Math.max(180, Math.min(availW, availH));
    const gap = Math.max(4, Math.floor(board * 0.02));
    const cell = Math.floor((board - gap * (COLS + 1)) / COLS);
    const boardPx = cell * COLS + gap * (COLS + 1);
    const bx = (W - boardPx) / 2;
    const by = topBar + Math.max(0, (availH - boardPx) / 2);
    const srcR = Math.min(40, boardPx * 0.1);
    const srcX = W / 2, srcY = H - bottomBar / 2 - 10;
    const rzW = Math.min(132, W * 0.34), rzH = 46;
    const rzX = pad, rzY = H - bottomBar / 2 - rzH / 2 - 10;
    const muteR = 16, muteX = W - pad - muteR, muteY = pad + muteR + 6;
    return { W, H, pad, topBar, bottomBar, boardPx, cell, gap, bx, by, srcR, srcX, srcY, rzW, rzH, rzX, rzY, muteR, muteX, muteY, cols: COLS, rows: ROWS };
  }

  function cellRect(L, i) {
    const r = Math.floor(i / COLS), c = i % COLS;
    const x = L.bx + L.gap + c * (L.cell + L.gap);
    const y = L.by + L.gap + r * (L.cell + L.gap);
    return { x, y, w: L.cell, h: L.cell };
  }
  function cellCenter(L, i) {
    const rc = cellRect(L, i);
    return { x: rc.x + rc.w / 2, y: rc.y + rc.h / 2 };
  }
  function cellAt(L, px, py) {
    if (px < L.bx || py < L.by) return -1;
    const c = Math.floor((px - L.bx - L.gap / 2) / (L.cell + L.gap));
    const r = Math.floor((py - L.by - L.gap / 2) / (L.cell + L.gap));
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return -1;
    const rect = cellRect(L, r * COLS + c);
    if (px > rect.x + L.cell + L.gap / 2 || py > rect.y + L.cell + L.gap / 2) return -1;
    return r * COLS + c;
  }
  function hitSource(L, px, py) {
    const dx = px - L.srcX, dy = py - L.srcY;
    return dx * dx + dy * dy <= (L.srcR + 6) * (L.srcR + 6);
  }
  function hitRelease(L, px, py) {
    return px >= L.rzX && px <= L.rzX + L.rzW && py >= L.rzY && py <= L.rzY + L.rzH;
  }
  function hitMute(L, px, py) {
    const dx = px - L.muteX, dy = py - L.muteY;
    return dx * dx + dy * dy <= (L.muteR + 6) * (L.muteR + 6);
  }

  // ---- 特效 ----
  function fxMerge(L, i, tier) {
    const p = cellCenter(L, i);
    const col = TIER[tier] ? TIER[tier].light : '#cfe6f5';
    ripples.push({ x: p.x, y: p.y, r: L.cell * 0.2, max: L.cell * 0.95, life: 1, color: col });
    for (let k = 0; k < 14; k++) {
      const a = rnd(0, Math.PI * 2), sp = rnd(40, 160);
      particles.push({ x: p.x, y: p.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, max: rnd(0.5, 0.9), size: rnd(2, 5), color: col });
    }
  }
  function fxSpawn(L, i) {
    const p = cellCenter(L, i);
    ripples.push({ x: p.x, y: p.y, r: 2, max: L.cell * 0.6, life: 1, color: '#bfe0e8' });
  }
  function fxDiscover(L, tier, score) {
    const col = TIER[tier] ? TIER[tier].light : '#fff';
    floats.push({ x: L.W / 2, y: L.by + L.boardPx * 0.4, text: '新 · ' + (require_names(tier)), life: 1, color: col, vy: -22 });
  }
  function require_names(tier) { return ['', '苔石', '溪灯', '石阶', '拱桥', '荷塘', '听溪亭', '月川'][tier] || ''; }

  function update(dt) {
    t += dt;
    for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 60 * dt; p.life -= dt / p.max; }
    particles = particles.filter(p => p.life > 0);
    for (const r of ripples) { r.r += (r.max - r.r) * Math.min(1, dt * 6); r.life -= dt * 1.4; }
    ripples = ripples.filter(r => r.life > 0);
    for (const f of floats) { f.y += f.vy * dt; f.life -= dt * 0.5; }
    floats = floats.filter(f => f.life > 0);
  }

  // ---- 绘制 ----
  function drawBackground(ctx, L) {
    const g = ctx.createLinearGradient(0, 0, 0, L.H);
    g.addColorStop(0, '#dff0f1');
    g.addColorStop(0.45, '#cfe6ec');
    g.addColorStop(1, '#bcd8e0');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, L.W, L.H);
    // 远山剪影（留白）
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#7fa8b4';
    const baseY = L.by - 8;
    ctx.beginPath();
    ctx.moveTo(0, baseY);
    ctx.lineTo(L.W * 0.18, baseY - 46);
    ctx.lineTo(L.W * 0.34, baseY - 14);
    ctx.lineTo(L.W * 0.55, baseY - 60);
    ctx.lineTo(L.W * 0.74, baseY - 20);
    ctx.lineTo(L.W * 0.9, baseY - 50);
    ctx.lineTo(L.W, baseY - 10);
    ctx.lineTo(L.W, L.H); ctx.lineTo(0, L.H); ctx.closePath();
    ctx.fill();
    ctx.restore();
    // 缓动水波
    ctx.save();
    ctx.globalAlpha = 0.10;
    ctx.strokeStyle = '#5f93a4';
    ctx.lineWidth = 1.5;
    for (let k = 0; k < 3; k++) {
      const yy = L.H * 0.62 + k * 26;
      ctx.beginPath();
      for (let x = 0; x <= L.W; x += 12) {
        const yy2 = yy + Math.sin((x * 0.02) + t * 0.6 + k) * 4;
        if (x === 0) ctx.moveTo(x, yy2); else ctx.lineTo(x, yy2);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawItem(ctx, cx, cy, size, tier, alpha) {
    const col = TIER[tier] || TIER[1];
    const s = size * 0.82;
    const x = cx - s / 2, y = cy - s / 2;
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    // 柔光块
    const g = ctx.createLinearGradient(x, y, x, y + s);
    g.addColorStop(0, col.light);
    g.addColorStop(1, col.base);
    roundRect(ctx, x, y, s, s, s * 0.22);
    ctx.fillStyle = g; ctx.fill();
    // 顶部高光带
    ctx.globalAlpha = (alpha == null ? 1 : alpha) * 0.45;
    roundRect(ctx, x + s * 0.1, y + s * 0.08, s * 0.8, s * 0.26, s * 0.13);
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    // 描边
    roundRect(ctx, x, y, s, s, s * 0.22);
    ctx.lineWidth = Math.max(1, s * 0.03);
    ctx.strokeStyle = col.dark; ctx.stroke();
    // 徽记
    drawEmblem(ctx, cx, cy - s * 0.02, s * 0.46, tier, col);
    ctx.restore();
  }

  function drawEmblem(ctx, cx, cy, R, tier, col) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = col.dark;
    ctx.strokeStyle = col.dark;
    ctx.lineWidth = Math.max(1.5, R * 0.09);
    if (tier === 1) { // 苔叶石
      ctx.fillStyle = col.accent;
      for (const o of [[-R*0.18,-R*0.1],[R*0.16,R*0.12],[R*0.02,R*0.24]]) {
        ctx.beginPath(); ctx.arc(o[0], o[1], R*0.1, 0, 7); ctx.fill();
      }
    } else if (tier === 2) { // 溪灯
      roundRect(ctx, -R*0.22, -R*0.1, R*0.44, R*0.6, R*0.12); ctx.fill();
      ctx.beginPath(); ctx.arc(0, -R*0.28, R*0.12, 0, 7); ctx.fill();
    } else if (tier === 3) { // 石阶
      for (let i = 0; i < 3; i++) {
        const w = R*(0.7 - i*0.18);
        roundRect(ctx, -w/2, -R*0.3 + i*R*0.32, w, R*0.2, R*0.06); ctx.fill();
      }
    } else if (tier === 4) { // 拱桥
      ctx.beginPath();
      ctx.arc(0, R*0.2, R*0.5, Math.PI, 0);
      ctx.lineWidth = R*0.16; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-R*0.5, R*0.2); ctx.lineTo(-R*0.5, R*0.4);
      ctx.moveTo(R*0.5, R*0.2); ctx.lineTo(R*0.5, R*0.4); ctx.stroke();
    } else if (tier === 5) { // 荷塘
      ctx.fillStyle = col.accent;
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI/2 + i*(Math.PI*2/5);
        ctx.beginPath(); ctx.ellipse(Math.cos(a)*R*0.32, Math.sin(a)*R*0.32, R*0.2, R*0.12, a, 0, 7); ctx.fill();
      }
      ctx.fillStyle = col.dark;
      ctx.beginPath(); ctx.arc(0, 0, R*0.16, 0, 7); ctx.fill();
    } else if (tier === 6) { // 听溪亭
      ctx.beginPath();
      ctx.moveTo(-R*0.42, -R*0.18); ctx.lineTo(0, -R*0.5); ctx.lineTo(R*0.42, -R*0.18); ctx.closePath(); ctx.fill();
      ctx.fillRect(-R*0.3, -R*0.18, R*0.6, R*0.1);
      ctx.fillRect(-R*0.26, -R*0.08, R*0.1, R*0.42);
      ctx.fillRect(R*0.16, -R*0.08, R*0.1, R*0.42);
    } else if (tier === 7) { // 月川
      ctx.beginPath(); ctx.arc(-R*0.05, -R*0.05, R*0.42, 0, 7); ctx.fillStyle = col.light; ctx.fill();
      ctx.beginPath(); ctx.arc(R*0.12, -R*0.12, R*0.42, 0, 7); ctx.fillStyle = '#cfe6ec'; ctx.fill();
      ctx.strokeStyle = col.dark; ctx.lineWidth = R*0.08;
      ctx.beginPath(); ctx.arc(0, R*0.28, R*0.42, Math.PI*0.15, Math.PI*0.85); ctx.stroke();
    }
    ctx.restore();
  }

  function draw(ctx, state, L, view) {
    drawBackground(ctx, L);
    // 棋盘底板
    roundRect(ctx, L.bx - L.gap, L.by - L.gap, L.boardPx + L.gap * 2, L.boardPx + L.gap * 2, L.cell * 0.18);
    ctx.fillStyle = 'rgba(255,255,255,0.42)'; ctx.fill();
    ctx.strokeStyle = 'rgba(120,150,160,0.5)'; ctx.lineWidth = 1.5; ctx.stroke();
    // 格子
    for (let i = 0; i < state.grid.length; i++) {
      const rc = cellRect(L, i);
      roundRect(ctx, rc.x, rc.y, rc.w, rc.h, rc.w * 0.18);
      ctx.fillStyle = 'rgba(255,255,255,0.30)'; ctx.fill();
      ctx.strokeStyle = 'rgba(150,175,185,0.35)'; ctx.lineWidth = 1; ctx.stroke();
    }
    // 拖拽目标高亮
    if (view.drag && view.drag.active && view.drag.target >= 0) {
      const rc = cellRect(L, view.drag.target);
      const fromTier = state.grid[view.drag.from];
      const toTier = state.grid[view.drag.target];
      const ok = (toTier === 0) || (toTier === fromTier && fromTier < state.maxTier);
      roundRect(ctx, rc.x, rc.y, rc.w, rc.h, rc.w * 0.18);
      ctx.fillStyle = ok ? 'rgba(120,200,150,0.45)' : 'rgba(220,140,140,0.40)';
      ctx.fill();
    }
    // 物品
    for (let i = 0; i < state.grid.length; i++) {
      const tier = state.grid[i];
      if (tier === 0) continue;
      if (view.drag && view.drag.active && view.drag.from === i) continue; // 拖起的源格留空
      const center = cellCenter(L, i);
      drawItem(ctx, center.x, center.y, L.cell, tier, 1);
    }
    // 放流区高亮
    if (view.drag && view.drag.active && view.drag.overRelease) {
      roundRect(ctx, L.rzX, L.rzY, L.rzW, L.rzH, 12);
      ctx.fillStyle = 'rgba(120,200,150,0.5)'; ctx.fill();
    }
    // 拖拽中的物品
    if (view.drag && view.drag.active) {
      drawItem(ctx, view.drag.x, view.drag.y, L.cell, state.grid[view.drag.from], 0.92);
    }
    // 粒子
    for (const r of ripples) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, r.life) * 0.5;
      ctx.strokeStyle = r.color; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, 7); ctx.stroke();
      ctx.restore();
    }
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
      ctx.restore();
    }
    for (const f of floats) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life * 1.4));
      ctx.fillStyle = f.color;
      ctx.font = '600 22px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
    drawTopBar(ctx, state, L, view);
    drawSource(ctx, L, view);
    drawReleaseZone(ctx, L);
    drawMute(ctx, L, view);
    drawReveal(ctx, state, L, view);
  }

  function drawTopBar(ctx, state, L, view) {
    ctx.save();
    ctx.fillStyle = '#33505a';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = '700 18px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillText('溪畔合成', L.pad, L.pad + 14);
    ctx.font = '500 13px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillStyle = '#4a6b75';
    ctx.fillText('分 ' + state.score + '   最佳 ' + (view.best || 0), L.pad, L.pad + 36);
    // 中：诗卷进度
    ctx.textAlign = 'center';
    ctx.fillStyle = '#2f5560';
    ctx.font = '600 15px "PingFang SC","Microsoft YaHei",sans-serif';
    const poems = view.poems || 0;
    ctx.fillText('拾得诗 ' + poems + '/' + state.maxTier, L.W / 2, L.pad + 16);
    if (poems >= state.maxTier) {
      ctx.fillStyle = '#2f8f6a';
      ctx.font = '600 12px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.fillText('· 诗卷已成 ·', L.W / 2, L.pad + 38);
    }
    ctx.restore();
  }

  function drawSource(ctx, L, view) {
    const pulse = 1 + Math.sin(t * 3) * 0.04;
    ctx.save();
    ctx.translate(L.srcX, L.srcY);
    ctx.scale(pulse, pulse);
    const g = ctx.createRadialGradient(0, -L.srcR * 0.3, L.srcR * 0.2, 0, 0, L.srcR);
    g.addColorStop(0, '#bfe9f2'); g.addColorStop(1, '#6fb6c9');
    ctx.beginPath(); ctx.arc(0, 0, L.srcR, 0, 7);
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = '#4f93a6'; ctx.lineWidth = 2; ctx.stroke();
    // 水滴
    ctx.fillStyle = '#eaffff';
    ctx.beginPath();
    ctx.moveTo(0, -L.srcR * 0.5);
    ctx.quadraticCurveTo(L.srcR * 0.4, -L.srcR * 0.05, 0, L.srcR * 0.5);
    ctx.quadraticCurveTo(-L.srcR * 0.4, -L.srcR * 0.05, 0, -L.srcR * 0.5);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.fillStyle = '#33505a';
    ctx.font = '500 12px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('点溪眼 · 滴落石头', L.srcX, L.srcY + L.srcR + 14);
    ctx.restore();
  }

  function drawReleaseZone(ctx, L) {
    roundRect(ctx, L.rzX, L.rzY, L.rzW, L.rzH, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,160,170,0.6)'; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5; ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#4a6b75';
    ctx.font = '500 13px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('放流 · 拖石入此', L.rzX + L.rzW / 2, L.rzY + L.rzH / 2);
  }

  function drawMute(ctx, L, view) {
    ctx.save();
    ctx.beginPath(); ctx.arc(L.muteX, L.muteY, L.muteR, 0, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fill();
    ctx.strokeStyle = 'rgba(120,160,170,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#33505a';
    ctx.strokeStyle = '#33505a'; ctx.lineWidth = 1.6;
    const x = L.muteX, y = L.muteY, s = L.muteR * 0.42;
    ctx.beginPath();
    ctx.moveTo(x - s, y - s * 0.6); ctx.lineTo(x - s * 0.4, y - s * 0.6);
    ctx.lineTo(x + s * 0.1, y - s); ctx.lineTo(x + s * 0.1, y + s);
    ctx.lineTo(x - s * 0.4, y + s * 0.6); ctx.lineTo(x - s, y + s * 0.6); ctx.closePath();
    ctx.fill();
    if (view.muted) {
      ctx.beginPath(); ctx.moveTo(x + s * 0.3, y - s * 0.5); ctx.lineTo(x + s, y + s * 0.5);
      ctx.moveTo(x + s, y - s * 0.5); ctx.lineTo(x + s * 0.3, y + s * 0.5); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(x + s * 0.35, y, s * 0.5, -0.7, 0.7); ctx.stroke();
    }
    ctx.restore();
  }

  function drawReveal(ctx, state, L, view) {
    if (!state.reveal) return;
    const age = Date.now() - state.reveal.t;
    const dur = 4600;
    if (age > dur) return;
    let a = 1;
    if (age < 400) a = age / 400;
    else if (age > dur - 800) a = (dur - age) / 800;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, a));
    // 暗化遮罩（轻）
    ctx.fillStyle = 'rgba(40,70,80,0.28)';
    ctx.fillRect(0, 0, L.W, L.H);
    const cw = Math.min(L.W * 0.86, 420), ch = 120;
    const cx = L.W / 2 - cw / 2, cy = L.by + L.boardPx * 0.5 - ch / 2;
    roundRect(ctx, cx, cy, cw, ch, 18);
    ctx.fillStyle = 'rgba(255,255,255,0.94)'; ctx.fill();
    ctx.strokeStyle = '#8fc3cf'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#3a6b76';
    ctx.font = '700 16px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const name = ['', '苔石', '溪灯', '石阶', '拱桥', '荷塘', '听溪亭', '月川'][state.reveal.tier] || '';
    ctx.fillText('拾得一句 · ' + name, cx + cw / 2, cy + 30);
    ctx.fillStyle = '#274850';
    ctx.font = '500 17px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillText(state.reveal.line, cx + cw / 2, cy + 74);
    ctx.restore();
  }

  return {
    computeLayout, cellRect, cellCenter, cellAt, hitSource, hitRelease, hitMute,
    fxMerge, fxSpawn, fxDiscover, update, draw, TIER, COLS, ROWS
  };
});
