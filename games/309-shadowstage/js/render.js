// 灯影 · 一台戏 —— 渲染层（Canvas 画世界，DOM 排 UI）
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SC309 = Object.assign(root.SC309 || {}, { R: factory() });
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const C = {
    paper: '#F2ECDF', curtain: '#E9E0CC', curtainLine: '#D8CCB2',
    ink: '#33302C', ink2: '#6B655C', ink3: '#9A9284',
    zhu: '#C4553B',   // 朱柿：唯一暖点，戏位与目标
    xiang: '#E0A93B', // 缃色：灯焰
    bi: '#8FB4AC',    // 天水碧：台面淡染
    qun: '#3C5A7A'    // 群青：暗部
  };

  // ── 偶的剪影（生/旦/净/末/丑），画进归一化坐标 (0..w, 0..h) ──
  function pupPath(ctx, kind, w, h) {
    const cx = w / 2;
    ctx.beginPath();
    if (kind === '旦') {
      ctx.moveTo(cx, h * 0.10);                          // 发髻
      ctx.quadraticCurveTo(cx + w * 0.30, h * 0.03, cx + w * 0.20, h * 0.17);
      ctx.quadraticCurveTo(cx + w * 0.34, h * 0.30, cx + w * 0.44, h * 0.52); // 长袖
      ctx.lineTo(cx + w * 0.20, h * 0.62);
      ctx.lineTo(cx + w * 0.16, h);
      ctx.lineTo(cx - w * 0.16, h);
      ctx.lineTo(cx - w * 0.20, h * 0.62);
      ctx.lineTo(cx - w * 0.44, h * 0.52);
      ctx.quadraticCurveTo(cx - w * 0.34, h * 0.30, cx - w * 0.20, h * 0.17);
      ctx.quadraticCurveTo(cx - w * 0.30, h * 0.03, cx, h * 0.10);
    } else if (kind === '净') {
      ctx.moveTo(cx - w * 0.34, h * 0.20);               // 宽肩
      ctx.lineTo(cx + w * 0.34, h * 0.20);
      ctx.lineTo(cx + w * 0.50, h * 0.46);
      ctx.lineTo(cx + w * 0.26, h * 0.50);
      ctx.lineTo(cx + w * 0.22, h * 0.72);
      ctx.lineTo(cx + w * 0.20, h);
      ctx.lineTo(cx - w * 0.20, h);
      ctx.lineTo(cx - w * 0.22, h * 0.72);
      ctx.lineTo(cx - w * 0.26, h * 0.50);
      ctx.lineTo(cx - w * 0.50, h * 0.46);
    } else if (kind === '末') {
      ctx.moveTo(cx, h * 0.16);                          // 拄杖老生
      ctx.quadraticCurveTo(cx + w * 0.22, h * 0.16, cx + w * 0.22, h * 0.34);
      ctx.lineTo(cx + w * 0.30, h * 0.56);
      ctx.lineTo(cx + w * 0.18, h * 0.60);
      ctx.lineTo(cx + w * 0.17, h);
      ctx.lineTo(cx - w * 0.17, h);
      ctx.lineTo(cx - w * 0.18, h * 0.60);
      ctx.lineTo(cx - w * 0.34, h * 0.62);
      ctx.lineTo(cx - w * 0.36, h);
      ctx.lineTo(cx - w * 0.28, h);
      ctx.lineTo(cx - w * 0.24, h * 0.44);
      ctx.quadraticCurveTo(cx - w * 0.22, h * 0.20, cx, h * 0.16);
    } else if (kind === '丑') {
      ctx.moveTo(cx, 0);                                 // 尖帽矮胖
      ctx.lineTo(cx + w * 0.26, h * 0.26);
      ctx.lineTo(cx + w * 0.42, h * 0.46);
      ctx.lineTo(cx + w * 0.30, h * 0.58);
      ctx.lineTo(cx + w * 0.26, h);
      ctx.lineTo(cx - w * 0.26, h);
      ctx.lineTo(cx - w * 0.30, h * 0.58);
      ctx.lineTo(cx - w * 0.42, h * 0.46);
      ctx.lineTo(cx - w * 0.26, h * 0.26);
    } else {                                             // 生
      ctx.moveTo(cx - w * 0.24, h * 0.18);               // 方巾
      ctx.lineTo(cx + w * 0.24, h * 0.18);
      ctx.lineTo(cx + w * 0.22, h * 0.28);
      ctx.lineTo(cx + w * 0.34, h * 0.50);
      ctx.lineTo(cx + w * 0.18, h * 0.54);
      ctx.lineTo(cx + w * 0.16, h);
      ctx.lineTo(cx - w * 0.16, h);
      ctx.lineTo(cx - w * 0.18, h * 0.54);
      ctx.lineTo(cx - w * 0.34, h * 0.50);
      ctx.lineTo(cx - w * 0.22, h * 0.28);
    }
    ctx.closePath();
  }

  function mk(w, h) {
    const c = (typeof document !== 'undefined')
      ? document.createElement('canvas') : { width: w, height: h, getContext: function () { return null; } };
    c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
    return c;
  }

  function createCache() { return { bg: null, pups: {}, glow: null, key: '' }; }

  // 背景：宣纸 + 幕布 + 颗粒，一次烘焙
  function bakeBg(G) {
    const W = G.W, H = G.H, WY = G.WALL_Y;
    const c = mk(W, H), x = c.getContext('2d');
    if (!x) return c;
    x.fillStyle = C.paper; x.fillRect(0, 0, W, H);
    // 幕布
    const g = x.createLinearGradient(0, 0, 0, WY);
    g.addColorStop(0, '#DED3BA'); g.addColorStop(1, C.curtain);
    x.fillStyle = g; x.fillRect(0, 0, W, WY);
    // 织纹
    x.strokeStyle = 'rgba(150,138,112,0.10)'; x.lineWidth = 1;
    for (let px = 0; px < W; px += 7) { x.beginPath(); x.moveTo(px + 0.5, 0); x.lineTo(px + 0.5, WY); x.stroke(); }
    // 台面：天水碧淡染
    const g2 = x.createLinearGradient(0, WY, 0, H);
    g2.addColorStop(0, 'rgba(143,180,172,0.16)'); g2.addColorStop(1, 'rgba(143,180,172,0.02)');
    x.fillStyle = g2; x.fillRect(0, WY, W, H - WY);
    // 墙脚线
    x.strokeStyle = 'rgba(60,90,122,0.42)'; x.lineWidth = 2.5;
    x.beginPath(); x.moveTo(0, WY + 1); x.lineTo(W, WY + 1); x.stroke();
    // 台面边框
    x.strokeStyle = 'rgba(107,101,92,0.22)'; x.lineWidth = 1.5;
    x.strokeRect(G.FLOOR.x0 - 8.5, G.FLOOR.y0 - 8.5, G.FLOOR.x1 - G.FLOOR.x0 + 17, G.FLOOR.y1 - G.FLOOR.y0 + 17);
    // 颗粒（一次性）
    const pc = mk(96, 96), px2 = pc.getContext('2d');
    if (px2) {
      const img = px2.createImageData(96, 96);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = 128 + (Math.random() * 2 - 1) * 26;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 15;
      }
      px2.putImageData(img, 0, 0);
      const pat = x.createPattern(pc, 'repeat');
      if (pat) { x.fillStyle = pat; x.fillRect(0, 0, W, H); }
    }
    return c;
  }

  // 偶的剪影精灵
  function bakePup(p) {
    const w = p.r * 2 + 6, h = p.h + 6;
    const c = mk(w, h), x = c.getContext('2d');
    if (!x) return c;
    x.fillStyle = C.ink;
    pupPath(x, p.kind, p.r * 2, p.h);
    x.translate(3, 3); x.fill();
    return c;
  }

  // 灯光晕
  function bakeGlow(rad) {
    const c = mk(rad * 2, rad * 2), x = c.getContext('2d');
    if (!x) return c;
    const g = x.createRadialGradient(rad, rad, 0, rad, rad, rad);
    g.addColorStop(0, 'rgba(224,169,59,0.52)');
    g.addColorStop(0.35, 'rgba(224,169,59,0.20)');
    g.addColorStop(1, 'rgba(224,169,59,0)');
    x.fillStyle = g; x.fillRect(0, 0, rad * 2, rad * 2);
    return c;
  }

  function ensure(cache, G, lv) {
    const key = lv.idx + '_' + lv.seed + '_' + G.W + 'x' + G.H;
    if (cache.key === key && cache.bg) return;
    cache.bg = bakeBg(G);
    cache.pups = {};
    for (const p of lv.pups) cache.pups[p.id] = bakePup(p);
    cache.glow = bakeGlow(126);
    cache.key = key;
  }

  // 三个吻合度量条：位置 / 大小 / 通透 —— 把「看不见的量」画出来
  function meter(x, bx, by, w, h, v, col) {
    x.fillStyle = 'rgba(107,101,92,0.20)';
    x.fillRect(bx, by, w, h);
    x.fillStyle = col;
    x.fillRect(bx, by, w * Math.max(0, Math.min(1, v)), h);
  }

  function draw(ctx, G, st, cache, opts) {
    opts = opts || {};
    const lv = st.lv, W = G.W, H = G.H, WY = G.WALL_Y;
    ensure(cache, G, lv);
    if (cache.bg) ctx.drawImage(cache.bg, 0, 0, W, H);

    const L = st.lamp;
    // ── 光路：灯 → 偶 → 墙 ──────────────────────────────
    for (let i = 0; i < lv.pups.length; i++) {
      const p = lv.pups[i];
      const sh = G.shadowAt(p, L);
      const occ = G.occTotal(lv.pups, i, L);
      const done = st.lit[lv.eyes.findIndex(function (e) { return e.p === i; })];
      ctx.save();
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = done ? 'rgba(196,85,59,0.16)' : (occ > 0.30 ? 'rgba(196,85,59,0.42)' : 'rgba(224,169,59,0.30)');
      ctx.beginPath(); ctx.moveTo(L.x, L.y); ctx.lineTo(p.x, p.y);
      if (sh) { ctx.lineTo(sh.sx, WY); }
      ctx.stroke();
      ctx.setLineDash([]);
      if (sh && occ > 0.30 && !done) {
        // 挡点：画一个叉
        ctx.strokeStyle = 'rgba(196,85,59,0.75)'; ctx.lineWidth = 2;
        const mx = (p.x + sh.sx) / 2, my = (p.y + WY) / 2;
        ctx.beginPath();
        ctx.moveTo(mx - 6, my - 6); ctx.lineTo(mx + 6, my + 6);
        ctx.moveTo(mx + 6, my - 6); ctx.lineTo(mx - 6, my + 6);
        ctx.stroke();
      }
      ctx.restore();
    }

    // ── 墙上的影子 ──────────────────────────────────────
    for (let i = 0; i < lv.pups.length; i++) {
      const p = lv.pups[i];
      const sh = G.shadowAt(p, L);
      if (!sh) continue;
      const sp = cache.pups[p.id];
      if (!sp) continue;
      const occ = G.occTotal(lv.pups, i, L);
      const ei = lv.eyes.findIndex(function (e) { return e.p === i; });
      const done = ei >= 0 && st.lit[ei];
      // 越放大越淡越糊（灯离偶近 → 半影大）
      const soft = Math.max(0, (sh.t - 1.2) / 1.4);
      const alpha = (done ? 0.80 : 0.62) * (1 - soft * 0.34) * (1 - occ * 0.55);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, G.CURTAIN_TOP, W, WY - G.CURTAIN_TOP);
      ctx.clip();
      ctx.globalAlpha = Math.max(0.08, alpha);
      ctx.translate(sh.sx, WY);
      ctx.scale(sh.t, sh.t);
      if (soft > 0.1) { ctx.filter = 'blur(' + (soft * 2.2).toFixed(1) + 'px)'; }
      ctx.drawImage(sp, -p.r - 3, -p.h - 6, p.r * 2 + 6, p.h + 6);
      if (occ > 0.05 && !done) {   // 被挡：剪影缺一块
        ctx.globalAlpha = Math.min(0.85, occ) * 0.5;
        ctx.fillStyle = C.curtain;
        ctx.fillRect(-p.r - 4, -p.h * (1 - occ) - 8, p.r * 2 + 8, p.h * occ + 10);
      }
      ctx.restore();
    }

    // ── 戏位 ────────────────────────────────────────────
    for (let i = 0; i < lv.eyes.length; i++) {
      const e = lv.eyes[i];
      const p = lv.pups[e.p];
      const done = st.lit[i];
      const pr = G.evalEye(lv, e, L, st.shx[i], 0);
      const cx = e.x;
      ctx.save();
      if (done) {
        // 已点亮：暖色实底 + 光晕
        const g = ctx.createLinearGradient(0, WY, 0, WY - e.h0 * 1.1);
        g.addColorStop(0, 'rgba(224,169,59,0.30)'); g.addColorStop(1, 'rgba(224,169,59,0)');
        ctx.fillStyle = g;
        ctx.fillRect(cx - e.w0 * 0.8, WY - e.h0 * 1.1, e.w0 * 1.6, e.h0 * 1.1);
        ctx.strokeStyle = 'rgba(196,85,59,0.55)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(cx, WY - e.h0 * 0.5, 15, 0, 6.2832); ctx.stroke();
      } else {
        // 目标轮廓（虚线）：告诉你要多大的影子落在哪
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(196,85,59,' + (0.30 + 0.35 * pr.q) + ')';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(cx - e.w0 / 2, WY - e.h0, e.w0, e.h0);
        ctx.setLineDash([]);
        // 容差圈
        ctx.strokeStyle = 'rgba(196,85,59,0.22)';
        ctx.beginPath(); ctx.arc(cx, WY, e.rEye, Math.PI, 0); ctx.stroke();
        // 三度量条：位置 / 大小 / 通透
        const bw = 13, bh = 4, gap = 3, total = bw * 3 + gap * 2;
        const bx = cx - total / 2, by = WY - e.h0 - 15;
        meter(ctx, bx, by, bw, bh, pr.posQ, pr.posQ > 0.8 ? '#6E8B5B' : C.ink2);
        meter(ctx, bx + bw + gap, by, bw, bh, pr.scQ, pr.scQ > 0.8 ? '#6E8B5B' : C.ink2);
        meter(ctx, bx + (bw + gap) * 2, by, bw, bh, 1 - pr.occ, pr.occ < 0.2 ? '#6E8B5B' : C.zhu);
        // 充能环
        if (st.e[i] > 0.001) {
          ctx.strokeStyle = 'rgba(224,169,59,0.85)'; ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(cx, WY - 8, 11, -Math.PI / 2, -Math.PI / 2 + 6.2832 * st.e[i]);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // ── 台面：偶 ────────────────────────────────────────
    for (let i = 0; i < lv.pups.length; i++) {
      const p = lv.pups[i];
      const sp = cache.pups[p.id];
      const ei = lv.eyes.findIndex(function (e) { return e.p === i; });
      const done = ei >= 0 && st.lit[ei];
      ctx.save();
      ctx.globalAlpha = done ? 0.9 : 0.78;
      if (sp) ctx.drawImage(sp, p.x - p.r - 3, p.y - p.h * 0.92, p.r * 2 + 6, p.h + 6);
      // 偶脚下的影（朝北，反着光）
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = C.qun;
      ctx.beginPath(); ctx.ellipse(p.x, p.y + 5, p.r * 0.9, p.r * 0.34, 0, 0, 6.2832); ctx.fill();
      ctx.restore();
      // 角色名
      ctx.save();
      ctx.fillStyle = done ? 'rgba(110,139,91,0.9)' : 'rgba(107,101,92,0.75)';
      ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(p.kind, p.x, p.y + 17);
      ctx.restore();
    }

    // ── 灯 ──────────────────────────────────────────────
    ctx.save();
    if (cache.glow) {
      ctx.globalAlpha = 0.9;
      ctx.drawImage(cache.glow, L.x - 126, L.y - 126, 252, 252);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = C.xiang;
    ctx.beginPath(); ctx.arc(L.x, L.y, G.LAMP_R, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#FFF3D6';
    ctx.beginPath(); ctx.arc(L.x, L.y - 1.5, G.LAMP_R * 0.52, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = 'rgba(196,85,59,0.55)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(L.x, L.y, G.LAMP_R + 4, 0, 6.2832); ctx.stroke();
    ctx.restore();

    // ── 指针目标（触摸/鼠标时）──────────────────────────
    if (opts.target) {
      ctx.save();
      ctx.strokeStyle = 'rgba(224,169,59,0.5)'; ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.arc(opts.target.x, opts.target.y, 9, 0, 6.2832); ctx.stroke();
      ctx.restore();
    }
  }

  return { draw: draw, createCache: createCache, pupPath: pupPath, C: C };
});
