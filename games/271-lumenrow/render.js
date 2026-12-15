/*
 * 灯阵 · Lumen Row — 渲染层（Canvas 只读状态，全部坐标/命中在此计算）
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.LUMENROW = root.LUMENROW || {}; root.LUMENROW.Render = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // 5 色柔光（琥珀 / 桃粉 / 苔绿 / 天青 / 紫藤）
  const COLORS = [
    [255, 200, 110],
    [255, 150, 175],
    [150, 225, 170],
    [130, 205, 245],
    [200, 170, 245]
  ];
  const LANTERN_NAMES = ['琥珀', '桃粉', '苔绿', '天青', '紫藤'];

  // 星尘（一次生成，按布局缩放）
  let STARS = null;
  function ensureStars() {
    if (STARS) return;
    STARS = [];
    for (let i = 0; i < 90; i++) {
      STARS.push({ x: Math.random(), y: Math.random() * 0.85, r: Math.random() * 1.4 + 0.3, a: Math.random() * 0.5 + 0.2, p: Math.random() * 6.28 });
    }
  }

  let fx = [];       // 特效（涟漪/粒子）
  let pulse = 0;     // 脉动相位

  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }

  function computeLayout(W, H) {
    const gap = Math.max(6, W * 0.012);
    const avail = W * 0.96;
    const sourceW = 0, releaseW = 0; // 占位，真正值下算
    // 预留 source(0.8 slot) + release(1.5 slot) + 2 gap
    let slot = Math.min(76, (avail - (0.8 + 1.5) * 70 - 2 * gap) / (9 + 8 * (gap / 70 || 0.14)));
    // 直接稳妥算：以两档候选取小
    slot = Math.min(76, (avail - 0.8 * 70 - 1.5 * 70 - 2 * gap) / 9);
    if (slot < 30) slot = 30;
    const sGap = slot * 0.14;
    const shelfW = 9 * slot + 8 * sGap;
    const sourceR = slot * 0.4;
    const relW = slot * 1.5, relH = slot;
    const total = sourceR * 2 + gap + shelfW + gap + relW;
    let x0 = (W - total) / 2;
    const shelfY = H * 0.42;
    const source = { x: x0 + sourceR, y: shelfY + slot / 2, r: sourceR };
    const shelfX = x0 + sourceR * 2 + gap;
    const shelfRects = [];
    for (let i = 0; i < 9; i++) shelfRects.push({ x: shelfX + i * (slot + sGap), y: shelfY, w: slot, h: slot });
    const release = { x: shelfX + shelfW + gap, y: shelfY + (slot - relH) / 2, w: relW, h: relH };
    // 托盘（居中，置于灯架下方）
    const tSlot = Math.min(slot * 0.9, 64);
    const tGap = tSlot * 0.14;
    const trayW = 7 * tSlot + 6 * tGap;
    const trayX = (W - trayW) / 2;
    const trayY = shelfY + slot * 2.0;
    const trayRects = [];
    for (let i = 0; i < 7; i++) trayRects.push({ x: trayX + i * (tSlot + tGap), y: trayY, w: tSlot, h: tSlot });
    const mute = { x: W - 26, y: 26, r: 16 };
    return {
      W: W, H: H, slot: slot, sGap: sGap, shelfY: shelfY, shelfRects: shelfRects,
      trayRects: trayRects, source: source, release: release, mute: mute,
      topH: H * 0.14
    };
  }

  function inRect(r, x, y) { return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }

  function cellAt(L, x, y) {
    for (let i = 0; i < L.shelfRects.length; i++) if (inRect(L.shelfRects[i], x, y)) return { z: 'shelf', i: i };
    for (let i = 0; i < L.trayRects.length; i++) if (inRect(L.trayRects[i], x, y)) return { z: 'tray', i: i };
    if (inRect(L.release, x, y)) return { z: 'release', i: 0 };
    return -1;
  }
  function hitSource(L, x, y) {
    const dx = x - L.source.x, dy = y - L.source.y;
    return dx * dx + dy * dy <= (L.source.r * 1.4) * (L.source.r * 1.4);
  }
  function hitMute(L, x, y) {
    const dx = x - L.mute.x, dy = y - L.mute.y;
    return dx * dx + dy * dy <= (L.mute.r * 1.5) * (L.mute.r * 1.5);
  }

  // ---- FX ----
  function addRipple(x, y, color, r0, r1, life) { fx.push({ kind: 'ripple', x: x, y: y, color: color, r0: r0, r1: r1, t: 0, life: life || 0.6 }); }
  function addBurst(x, y, color, n) {
    for (let i = 0; i < (n || 10); i++) {
      const a = Math.random() * 6.28, sp = Math.random() * 60 + 30;
      fx.push({ kind: 'particle', x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, color: color, t: 0, life: 0.6 + Math.random() * 0.3 });
    }
  }
  function fxSpawn(L, loc) {
    if (!loc) return;
    const r = loc.z === 'shelf' ? L.shelfRects[loc.i] : L.trayRects[loc.i];
    if (!r) return;
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    addRipple(cx, cy, [200, 220, 255], r.w * 0.2, r.w * 0.7, 0.5);
  }
  function fxResonate(L, slots, color, tier) {
    const c = COLORS[color] || [255, 255, 255];
    slots.forEach(function (i) {
      const r = L.shelfRects[i];
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      addRipple(cx, cy, c, r.w * 0.25, r.w * (1.1 + tier * 0.2), 0.7);
      addBurst(cx, cy, c, 8 + tier * 3);
    });
  }
  function fxDiscover(L) { addRipple(L.W / 2, L.H * 0.3, [255, 240, 200], 10, L.W * 0.5, 1.0); }

  function update(dt) {
    pulse += dt;
    for (let i = fx.length - 1; i >= 0; i--) {
      const e = fx[i];
      e.t += dt;
      if (e.kind === 'particle') { e.x += e.vx * dt; e.y += e.vy * dt; e.vy += 40 * dt; }
      if (e.t >= e.life) fx.splice(i, 1);
    }
  }

  function drawLantern(ctx, x, y, r, colorIdx, tier, glow) {
    const c = COLORS[colorIdx] || [255, 255, 255];
    const rr = r * (0.78 + 0.05 * (tier || 1));
    // 外晕
    const halo = ctx.createRadialGradient(x, y, rr * 0.2, x, y, rr * (1.6 + (tier || 1) * 0.18));
    halo.addColorStop(0, rgba(c, 0.55 * (glow || 1)));
    halo.addColorStop(0.5, rgba(c, 0.18 * (glow || 1)));
    halo.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(x, y, rr * (1.6 + (tier || 1) * 0.18), 0, 6.2832); ctx.fill();
    // 灯体
    const g = ctx.createRadialGradient(x - rr * 0.3, y - rr * 0.3, rr * 0.1, x, y, rr);
    g.addColorStop(0, rgba([Math.min(255, c[0] + 40), Math.min(255, c[1] + 40), Math.min(255, c[2] + 40)], 1));
    g.addColorStop(0.6, rgba(c, 0.96));
    g.addColorStop(1, rgba(c, 0.7));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, rr, 0, 6.2832); ctx.fill();
    // 高光芯
    ctx.fillStyle = 'rgba(255,255,255,' + (0.5 * (glow || 1)) + ')';
    ctx.beginPath(); ctx.arc(x - rr * 0.28, y - rr * 0.28, rr * 0.22, 0, 6.2832); ctx.fill();
    // 高阶环
    if (tier && tier > 1) {
      ctx.strokeStyle = rgba([255, 255, 255], 0.5);
      ctx.lineWidth = 1.2;
      for (let k = 1; k < tier; k++) {
        ctx.beginPath(); ctx.arc(x, y, rr * (1.05 + k * 0.12), 0, 6.2832); ctx.stroke();
      }
    }
  }

  function draw(ctx, state, L, opts) {
    opts = opts || {};
    const W = L.W, H = L.H;
    ensureStars();
    // 背景
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0a0f24');
    bg.addColorStop(1, '#161d3a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    // 星尘
    for (let i = 0; i < STARS.length; i++) {
      const s = STARS[i];
      const tw = 0.5 + 0.5 * Math.sin(pulse * 1.5 + s.p);
      ctx.fillStyle = 'rgba(220,230,255,' + (s.a * tw * 0.8) + ')';
      ctx.beginPath(); ctx.arc(s.x * W, s.y * H, s.r, 0, 6.2832); ctx.fill();
    }

    // HUD
    ctx.fillStyle = 'rgba(235,240,255,0.92)';
    ctx.font = '600 ' + Math.max(16, L.slot * 0.36) + 'px system-ui, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('灯阵  ' + state.score, 18, L.topH * 0.5);
    if (opts.best) {
      ctx.fillStyle = 'rgba(235,240,255,0.5)';
      ctx.font = '500 ' + Math.max(11, L.slot * 0.24) + 'px system-ui, sans-serif';
      ctx.fillText('最佳 ' + opts.best, 18, L.topH * 0.5 + L.slot * 0.34);
    }
    // 连击
    if (state.combo > 1) {
      ctx.fillStyle = 'rgba(255,210,140,0.95)';
      ctx.font = '700 ' + Math.max(14, L.slot * 0.32) + 'px system-ui, sans-serif';
      ctx.fillText('连击 ×' + state.combo, 18, L.topH * 0.5 + L.slot * 0.66);
    }
    // 和谐度条（顶部居中）
    const bw = Math.min(W * 0.4, 220), bh = 8;
    const bx = (W - bw) / 2, by = L.topH * 0.5 - bh / 2;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    roundRect(ctx, bx, by, bw, bh, 4); ctx.fill();
    const hp = Math.max(0, Math.min(1, state.harmony / 100));
    const hg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    hg.addColorStop(0, 'rgba(255,200,110,0.9)'); hg.addColorStop(1, 'rgba(200,170,245,0.9)');
    ctx.fillStyle = hg; roundRect(ctx, bx, by, bw * hp, bh, 4); ctx.fill();
    ctx.fillStyle = 'rgba(235,240,255,0.55)';
    ctx.font = '500 ' + Math.max(10, L.slot * 0.2) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('和谐 ' + Math.floor(state.harmony) + (opts.poems ? '  诗 ' + opts.poems + '/' + 7 : ''), W / 2, by + bh + 12);
    ctx.textAlign = 'left';

    // 灯架底板
    drawPlank(ctx, L.shelfRects, L.slot);
    drawPlank(ctx, L.trayRects, L.trayRects[0].w);

    // 灯架格 + 灯
    for (let i = 0; i < L.shelfRects.length; i++) {
      const r = L.shelfRects[i];
      const v = state.shelf[i];
      drawSlot(ctx, r, !!v);
      if (v && !(opts.drag && opts.drag.active && opts.drag.from && opts.drag.from.z === 'shelf' && opts.drag.from.i === i)) {
        drawLantern(ctx, r.x + r.w / 2, r.y + r.h / 2, r.w * 0.40, v.c, v.t, 1);
      }
    }
    // 托盘格 + 灯
    for (let i = 0; i < L.trayRects.length; i++) {
      const r = L.trayRects[i];
      const v = state.tray[i];
      drawSlot(ctx, r, !!v, true);
      if (v && !(opts.drag && opts.drag.active && opts.drag.from && opts.drag.from.z === 'tray' && opts.drag.from.i === i)) {
        drawLantern(ctx, r.x + r.w / 2, r.y + r.h / 2, r.w * 0.40, v.c, v.t, 0.92);
      }
    }

    // 溪眼（补灯源）
    const src = L.source;
    const sp = 0.5 + 0.5 * Math.sin(pulse * 2.2);
    const sg = ctx.createRadialGradient(src.x, src.y, 1, src.x, src.y, src.r * 1.6);
    sg.addColorStop(0, 'rgba(255,235,180,' + (0.9) + ')');
    sg.addColorStop(1, 'rgba(255,210,140,0)');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(src.x, src.y, src.r * (1.3 + sp * 0.2), 0, 6.2832); ctx.fill();
    ctx.strokeStyle = 'rgba(255,235,190,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(src.x, src.y, src.r, 0, 6.2832); ctx.stroke();
    ctx.fillStyle = 'rgba(255,245,220,0.95)';
    ctx.font = '700 ' + (src.r * 1.1) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('+', src.x, src.y + 1);

    // 放流区
    const rel = L.release;
    const hl = opts.drag && opts.drag.active && opts.drag.overRelease;
    ctx.fillStyle = hl ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.06)';
    roundRect(ctx, rel.x, rel.y, rel.w, rel.h, 10); ctx.fill();
    ctx.strokeStyle = hl ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5; roundRect(ctx, rel.x, rel.y, rel.w, rel.h, 10); ctx.stroke();
    ctx.fillStyle = 'rgba(235,240,255,0.7)';
    ctx.font = '500 ' + Math.max(11, rel.h * 0.3) + 'px system-ui, sans-serif';
    ctx.fillText('放流', rel.x + rel.w / 2, rel.y + rel.h / 2);

    // 静音
    const m = L.mute;
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = 'rgba(235,240,255,0.8)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(m.x - 3, m.y, 4, -1.2, 1.2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(m.x - 1, m.y); ctx.lineTo(m.x + 2, m.y - 4); ctx.lineTo(m.x + 2, m.y + 4); ctx.closePath(); ctx.fillStyle = 'rgba(235,240,255,0.8)'; ctx.fill();
    if (opts.muted) {
      ctx.strokeStyle = 'rgba(255,120,120,0.9)'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(m.x + 4, m.y - 5); ctx.lineTo(m.x + 11, m.y + 5); ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(235,240,255,0.8)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(m.x + 5, m.y, 5, -0.8, 0.8); ctx.stroke();
    }

    // 拖动中的灯
    if (opts.drag && opts.drag.active && opts.dragVal) {
      const r = L.slot * 0.40;
      drawLantern(ctx, opts.drag.x, opts.drag.y, r, opts.dragVal.c, opts.dragVal.t, 1.1);
      // 目标高亮
      if (opts.drag.target && opts.drag.target !== -1 && opts.drag.target.z !== 'release') {
        const tr = opts.drag.target.z === 'shelf' ? L.shelfRects[opts.drag.target.i] : L.trayRects[opts.drag.target.i];
        if (tr) { ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2.5; roundRect(ctx, tr.x, tr.y, tr.w, tr.h, 10); ctx.stroke(); }
      }
    }

    // FX
    for (let i = 0; i < fx.length; i++) {
      const e = fx[i];
      const k = e.t / e.life;
      if (e.kind === 'ripple') {
        const rad = e.r0 + (e.r1 - e.r0) * k;
        ctx.strokeStyle = rgba(e.color, (1 - k) * 0.8);
        ctx.lineWidth = 2.5 * (1 - k) + 0.5;
        ctx.beginPath(); ctx.arc(e.x, e.y, rad, 0, 6.2832); ctx.stroke();
      } else if (e.kind === 'particle') {
        ctx.fillStyle = rgba(e.color, (1 - k));
        ctx.beginPath(); ctx.arc(e.x, e.y, 2.2 * (1 - k) + 0.5, 0, 6.2832); ctx.fill();
      }
    }

    // 微诗浮现
    if (state.reveal) {
      const age = (Date.now() - state.reveal.t) / 1000;
      if (age < 4.2) {
        const a = age < 0.4 ? age / 0.4 : (age > 3.2 ? (4.2 - age) / 1.0 : 1);
        ctx.fillStyle = 'rgba(255,244,210,' + (a * 0.95) + ')';
        ctx.font = '500 ' + Math.max(15, L.slot * 0.34) + 'px system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(state.reveal.line, W / 2, H * 0.80);
        ctx.textAlign = 'left';
      }
    }
  }

  function drawPlank(ctx, rects, slot) {
    if (!rects.length) return;
    const pad = slot * 0.35;
    const x = rects[0].x - pad, y = rects[0].y - pad * 0.6;
    const w = (rects[rects.length - 1].x + rects[rects.length - 1].w + pad) - x;
    const h = rects[0].h + pad * 1.2;
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, 'rgba(40,46,78,0.9)');
    g.addColorStop(1, 'rgba(26,30,56,0.9)');
    ctx.fillStyle = g; roundRect(ctx, x, y, w, h, 12); ctx.fill();
  }
  function drawSlot(ctx, r, filled, tray) {
    ctx.fillStyle = filled ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.05)';
    roundRect(ctx, r.x, r.y, r.w, r.h, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 1;
    roundRect(ctx, r.x, r.y, r.w, r.h, 10); ctx.stroke();
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  return {
    COLORS, LANTERN_NAMES,
    computeLayout, cellAt, hitSource, hitMute,
    fxSpawn, fxResonate, fxDiscover, update, draw
  };
});
