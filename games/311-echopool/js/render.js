// 回响 · 一池磬 —— 渲染（夜雾冷调 + 去饱和记忆 + 唯一暖点朱柿）
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SC311 = Object.assign(root.SC311 || {}, { R: factory() });
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const C = {
    bg0: '#1D242D', bg1: '#2B3541', bg2: '#161C23',
    stone: '#3A444F', stoneLit: '#4A5663',
    jade: '#7E9C9B',        // 磬：看得清的时候
    faded: '#565E66',       // 记忆褪去：去饱和
    zhu: '#C4553B',         // 唯一暖点
    xiang: '#D9A441',
    moon: '#D6DEE5',
    mist: '#93A3B2'
  };

  function createCache() { return { bg: null, blob: null, sc: 0 }; }

  function bake(cache, G) {
    if (typeof document === 'undefined') return;
    const W = G.W, H = G.H;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, C.bg0); g.addColorStop(0.55, C.bg1); g.addColorStop(1, C.bg2);
    x.fillStyle = g; x.fillRect(0, 0, W, H);

    // 池：内凹的水面
    const P = G.POOL;
    x.save();
    x.beginPath();
    roundRect(x, P.x0 - 16, P.y0 - 16, P.x1 - P.x0 + 32, P.y1 - P.y0 + 32, 10);
    x.fillStyle = 'rgba(12,17,22,.55)'; x.fill();
    x.restore();
    x.save();
    x.beginPath();
    roundRect(x, P.x0, P.y0, P.x1 - P.x0, P.y1 - P.y0, 6);
    const wg = x.createLinearGradient(0, P.y0, 0, P.y1);
    wg.addColorStop(0, '#232C36'); wg.addColorStop(0.5, '#2A343F'); wg.addColorStop(1, '#1E262F');
    x.fillStyle = wg; x.fill();
    x.strokeStyle = 'rgba(147,163,178,.20)'; x.lineWidth = 1.4; x.stroke();
    x.restore();

    // 池底同心纹（很淡，给纵深）
    x.save();
    x.strokeStyle = 'rgba(147,163,178,.055)'; x.lineWidth = 1;
    for (let r = 60; r < 620; r += 46) {
      x.beginPath();
      x.ellipse((P.x0 + P.x1) / 2, (P.y0 + P.y1) / 2, r, r * 0.62, 0, 0, Math.PI * 2);
      x.stroke();
    }
    x.restore();

    // 颗粒
    x.save();
    x.globalAlpha = 0.05;
    const rnd = G.mulberry32(20260919);
    for (let i = 0; i < 2600; i++) {
      const px = rnd() * W, py = rnd() * H;
      x.fillStyle = rnd() > 0.5 ? '#FFFFFF' : '#000000';
      x.fillRect(px, py, 1.3, 1.3);
    }
    x.restore();

    // 暗角
    x.save();
    const vg = x.createRadialGradient(W / 2, H / 2, H * 0.28, W / 2, H / 2, H * 0.86);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(6,9,13,.62)');
    x.fillStyle = vg; x.fillRect(0, 0, W, H);
    x.restore();

    cache.bg = c;

    // 雾斑 sprite
    const bc = document.createElement('canvas');
    bc.width = 260; bc.height = 260;
    const bx = bc.getContext('2d');
    const mg = bx.createRadialGradient(130, 130, 4, 130, 130, 128);
    mg.addColorStop(0, 'rgba(190,206,220,.42)');
    mg.addColorStop(0.45, 'rgba(160,180,196,.16)');
    mg.addColorStop(1, 'rgba(150,172,190,0)');
    bx.fillStyle = mg; bx.fillRect(0, 0, 260, 260);
    cache.blob = bc;
  }

  function roundRect(x, px, py, w, h, r) {
    x.moveTo(px + r, py);
    x.lineTo(px + w - r, py); x.quadraticCurveTo(px + w, py, px + w, py + r);
    x.lineTo(px + w, py + h - r); x.quadraticCurveTo(px + w, py + h, px + w - r, py + h);
    x.lineTo(px + r, py + h); x.quadraticCurveTo(px, py + h, px, py + h - r);
    x.lineTo(px, py + r); x.quadraticCurveTo(px, py, px + r, py);
  }

  function lerp(a, b, t) { return a + (b - a) * t; }
  function hex2rgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
  function mix(h1, h2, t) {
    const a = hex2rgb(h1), b = hex2rgb(h2);
    return 'rgb(' + Math.round(lerp(a[0], b[0], t)) + ',' + Math.round(lerp(a[1], b[1], t)) + ',' + Math.round(lerp(a[2], b[2], t)) + ')';
  }

  // ── 主绘制 ──────────────────────────────────────────────
  function draw(ctx, G, st, cache, opts) {
    opts = opts || {};
    if (!cache.bg) bake(cache, G);
    if (cache.bg) ctx.drawImage(cache.bg, 0, 0);
    else { ctx.fillStyle = C.bg1; ctx.fillRect(0, 0, G.W, G.H); }

    const t = st ? st.t : 0;

    // 雾
    if (cache.blob) {
      const P = G.POOL;
      const spots = [
        { x: 0.26, y: 0.30, s: 1.35, sp: 0.055 },
        { x: 0.72, y: 0.24, s: 1.10, sp: -0.040 },
        { x: 0.50, y: 0.72, s: 1.50, sp: 0.032 },
        { x: 0.86, y: 0.66, s: 0.95, sp: -0.062 }
      ];
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < spots.length; i++) {
        const s = spots[i];
        const dx = Math.sin(t * s.sp * 6 + i * 1.7) * 60;
        const dy = Math.cos(t * s.sp * 5 + i * 2.3) * 34;
        const px = P.x0 + s.x * (P.x1 - P.x0) + dx;
        const py = P.y0 + s.y * (P.y1 - P.y0) + dy;
        const w = 260 * s.s;
        ctx.globalAlpha = 0.5;
        ctx.drawImage(cache.blob, px - w / 2, py - w / 2, w, w);
      }
      ctx.restore();
    }

    if (!st) return;

    // 磬
    for (let i = 0; i < st.chimes.length; i++) paintChime(ctx, G, st, st.chimes[i]);

    // 波
    for (let i = 0; i < st.waves.length; i++) {
      const w = st.waves[i];
      const a = 0.55 * (1 - w.r / G.R_ECHO);
      if (a <= 0.01) continue;
      ctx.save();
      ctx.strokeStyle = C.moon; ctx.globalAlpha = clamp01(a); ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = clamp01(a * 0.4); ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    // 回声（回来的那一圈：颜色=音）
    for (let i = 0; i < st.echoes.length; i++) {
      const e = st.echoes[i];
      ctx.save();
      ctx.strokeStyle = noteColor(e.note);
      ctx.globalAlpha = clamp01(0.42 * (1 - e.r / Math.max(1, e.d)) + 0.10);
      ctx.lineWidth = 1.6; ctx.setLineDash([5, 7]);
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    // 落到击点的音名浮标
    for (let i = 0; i < st.marks.length; i++) {
      const m = st.marks[i];
      const k = 1 - m.t / m.life;
      ctx.save();
      ctx.globalAlpha = clamp01(k);
      ctx.fillStyle = noteColor(m.note);
      ctx.font = '600 20px "Songti SC","STSong","Noto Serif SC",serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(G.NOTES[m.note], m.x, m.y - 26 - (1 - k) * 14);
      ctx.restore();
    }

    // 击点 / 起手
    const ax = st.wu > 0 ? st.wuX : (opts.aim ? opts.aim.x : st.aim.x);
    const ay = st.wu > 0 ? st.wuY : (opts.aim ? opts.aim.y : st.aim.y);
    paintAim(ctx, G, st, ax, ay);
  }

  function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }

  function noteColor(n) {
    return ['#D6DEE5', '#9FBFC0', '#8FA9C4', '#A79BC4', '#C0B6A8'][n] || C.moon;
  }

  // ── 磬：显形=玉青带 halation，褪去=去饱和融进雾 ──────────
  function paintChime(ctx, G, st, c) {
    const v = clamp01(c.vis);
    if (c.done) { /* 已定音：始终可见 */ } else if (v < 0.012) return;
    const a = c.done ? 1 : v;
    const body = c.done ? C.xiang : mix(C.faded, C.jade, Math.min(1, v * 1.25));
    ctx.save();
    // halation 外晕
    if (a > 0.06) {
      ctx.globalAlpha = a * (c.done ? 0.42 : 0.34) + c.ring * 0.22;
      const gg = ctx.createRadialGradient(c.x, c.y, 1, c.x, c.y, c.r * 2.9);
      gg.addColorStop(0, c.done ? 'rgba(217,164,65,.55)' : 'rgba(126,156,155,.50)');
      gg.addColorStop(1, 'rgba(126,156,155,0)');
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.arc(c.x, c.y, c.r * 2.9, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = a;
    // 磬身：石磬片（上收尖、两侧外扩、底平） + 悬挂孔
    const r = c.r;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y - r * 0.70);
    ctx.lineTo(c.x + r * 0.92, c.y - r * 0.14);
    ctx.lineTo(c.x + r * 0.70, c.y + r * 0.58);
    ctx.lineTo(c.x - r * 0.70, c.y + r * 0.58);
    ctx.lineTo(c.x - r * 0.92, c.y - r * 0.14);
    ctx.closePath();
    ctx.fillStyle = body; ctx.fill();
    ctx.strokeStyle = c.done ? 'rgba(217,164,65,.85)' : 'rgba(214,222,229,' + (0.30 + 0.45 * v).toFixed(3) + ')';
    ctx.lineWidth = 1.5; ctx.stroke();
    // 悬挂孔
    ctx.globalAlpha = a * 0.55;
    ctx.beginPath(); ctx.arc(c.x, c.y - r * 0.40, Math.max(1.6, r * 0.11), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(14,19,24,.9)'; ctx.fill();
    // 音名：磬身够亮时用深字，褪到淡处改用浅字（雾里剩下的那一点印子）
    ctx.globalAlpha = a * 0.96;
    ctx.fillStyle = a > 0.45 ? (c.done ? '#2A2620' : '#141A21') : '#B9C6D2';
    ctx.font = '700 ' + Math.max(13, Math.round(r * 0.80)) + 'px "Songti SC","STSong","Noto Serif SC",serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(G.NOTES[c.note], c.x, c.y + r * 0.13);
    // 漂移矢量（教提前量）
    if (!c.done && a > 0.22) {
      const sp = G.speedOf(st, c);
      const L = clamp01(sp / 210) * 46 + 10;
      ctx.globalAlpha = a * 0.5;
      ctx.strokeStyle = C.moon; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y + r * 0.74);
      ctx.lineTo(c.x + c.dx * L, c.y + r * 0.74 + c.dy * L);
      ctx.stroke();
      const ex = c.x + c.dx * L, ey = c.y + r * 0.74 + c.dy * L;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex - c.dx * 6 - c.dy * 4, ey - c.dy * 6 + c.dx * 4);
      ctx.lineTo(ex - c.dx * 6 + c.dy * 4, ey - c.dy * 6 - c.dx * 4);
      ctx.closePath(); ctx.fillStyle = C.moon; ctx.fill();
    }
    ctx.restore();
  }

  // ── 击点：朱柿十字 + 敲响圈 + 回响圈 + 起手动画 ──────────
  function paintAim(ctx, G, st, ax, ay) {
    ctx.save();
    // 回响圈（远）：淡虚线
    ctx.strokeStyle = 'rgba(214,222,229,.16)'; ctx.lineWidth = 1; ctx.setLineDash([3, 9]);
    ctx.beginPath(); ctx.arc(ax, ay, st.lv.rVis, 0, Math.PI * 2); ctx.stroke();
    // 敲响圈（近）：这个圈内才敲得响
    ctx.setLineDash([]);
    ctx.strokeStyle = C.zhu; ctx.globalAlpha = 0.62; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(ax, ay, st.lv.rStrike, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;

    if (st.wu > 0) {
      // 起手：槌抬起，落点圈从大收到敲响圈
      const k = 1 - st.wu / st.wuT;
      const rr = st.lv.rStrike + (1 - k) * 78;
      ctx.strokeStyle = C.zhu; ctx.globalAlpha = 0.30 + 0.45 * k; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(ax, ay, rr, 0, Math.PI * 2); ctx.stroke();
      // 槌
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = C.zhu;
      ctx.beginPath(); ctx.arc(ax, ay - 30 - (1 - k) * 26, 6.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = C.zhu; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(ax, ay - 24 - (1 - k) * 26); ctx.lineTo(ax, ay - 4); ctx.stroke();
    } else {
      ctx.strokeStyle = C.zhu; ctx.globalAlpha = 0.9; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(ax - 11, ay); ctx.lineTo(ax + 11, ay);
      ctx.moveTo(ax, ay - 11); ctx.lineTo(ax, ay + 11);
      ctx.stroke();
    }
    ctx.restore();
  }

  return { createCache: createCache, bake: bake, draw: draw, C: C, noteColor: noteColor };
});
