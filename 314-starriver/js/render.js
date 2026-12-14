// 星河·一灯引 —— 渲染层（Canvas2D 世界；DOM 负责 HUD）
(function () {
  'use strict';
  const SC = window.SC314;
  const R = {};
  let cv, ctx, bg, bgctx, W, H;
  let stars = [], dust = [];

  R.init = function (canvas) {
    cv = canvas; ctx = canvas.getContext('2d');
    W = SC.W; H = SC.H;
    R._dpr = (cv.width && W) ? cv.width / W : 1;
    bg = document.createElement('canvas'); bg.width = W; bg.height = H; bgctx = bg.getContext('2d');
    const g = bgctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0A0D18'); g.addColorStop(0.55, '#10142A'); g.addColorStop(1, '#181D36');
    bgctx.fillStyle = g; bgctx.fillRect(0, 0, W, H);
    // 远处星点（烘焙进背景，闪烁在 frame 里做）
    const rng = SC.mulberry32(20260920);
    for (let i = 0; i < 170; i++) stars.push({ x: rng() * W, y: rng() * H * 0.94, r: rng() * 1.3 + 0.3, p: rng() * 6.28, s: rng() * 0.6 + 0.4 });
    // 星河带底光（烘焙）
    const bt = H * SC.BAND_TOP, bb = H * SC.BAND_BOT;
    const rg = bgctx.createLinearGradient(0, bt, 0, bb);
    rg.addColorStop(0, 'rgba(46,56,98,0)'); rg.addColorStop(0.5, 'rgba(70,84,134,0.30)'); rg.addColorStop(1, 'rgba(46,56,98,0)');
    bgctx.fillStyle = rg; bgctx.fillRect(0, bt, W, bb - bt);
    // 星尘粒子（星河current 的可见流动）
    for (let i = 0; i < 46; i++) dust.push({ x: rng() * W, y: bt + rng() * (bb - bt), len: 8 + rng() * 26, sp: 30 + rng() * 50, a: 0.10 + rng() * 0.22 });
  };

  function drawAurora(t) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const bands = [
      { y: H * 0.16, amp: 26, f: 0.006, sp: 0.25, col: '110,224,176', w: 30, a: 0.10 },
      { y: H * 0.26, amp: 20, f: 0.008, sp: -0.18, col: '154,123,224', w: 26, a: 0.09 }
    ];
    for (const b of bands) {
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        for (let x = 0; x <= W; x += 12) {
          const y = b.y + b.amp * Math.sin(x * b.f + t * b.sp + k * 0.7);
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = 'rgba(' + b.col + ',' + (b.a * (1 - k * 0.28)) + ')';
        ctx.lineWidth = b.w * (1 - k * 0.22);
        ctx.lineCap = 'round';
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawRiver(t) {
    ctx.save();
    for (const d of dust) {
      let x = ((d.x - t * d.sp) % (W + 60)); if (x < -30) x += W + 60;
      ctx.globalAlpha = d.a;
      const grd = ctx.createLinearGradient(x, 0, x + d.len, 0);
      grd.addColorStop(0, 'rgba(150,170,220,0)'); grd.addColorStop(1, 'rgba(170,190,235,1)');
      ctx.strokeStyle = grd; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(x, d.y); ctx.lineTo(x + d.len, d.y); ctx.stroke();
    }
    ctx.restore();
  }

  function drawMotes(st, t) {
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i < st.motes.length; i++) {
      const m = st.motes[i];
      if (!m.spawned || m.exited) continue;
      if (m.lit) {
        const halo = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, 26);
        halo.addColorStop(0, 'rgba(232,162,74,0.55)'); halo.addColorStop(1, 'rgba(232,162,74,0)');
        ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(m.x, m.y, 26, 0, 6.283); ctx.fill();
        ctx.fillStyle = '#F0D79A'; ctx.font = '21px "STKaiti","KaiTi","SimSun",serif';
        ctx.fillText(m.verse, m.x, m.y);
      } else {
        ctx.fillStyle = 'rgba(126,156,155,0.85)';
        ctx.beginPath(); ctx.arc(m.x, m.y, 4.5, 0, 6.283); ctx.fill();
        ctx.fillStyle = 'rgba(160,184,182,0.34)'; ctx.font = '15px "STKaiti","KaiTi",serif';
        ctx.fillText(m.verse, m.x, m.y - 14);
      }
    }
    ctx.restore();
  }

  function drawLantern(L, t) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const halo = ctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, 30);
    halo.addColorStop(0, 'rgba(232,162,74,0.5)'); halo.addColorStop(1, 'rgba(232,162,74,0)');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(L.x, L.y, 30, 0, 6.283); ctx.fill();
    ctx.restore();
    // 尾迹（向右渐隐，因灯向左漂）
    ctx.save();
    const tg = ctx.createLinearGradient(L.x, L.y, L.x + 46, L.y);
    tg.addColorStop(0, 'rgba(196,85,59,0.5)'); tg.addColorStop(1, 'rgba(196,85,59,0)');
    ctx.strokeStyle = tg; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(L.x, L.y); ctx.lineTo(L.x + 46, L.y); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#C4553B'; ctx.beginPath(); ctx.arc(L.x, L.y, 7, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#F4C58A'; ctx.beginPath(); ctx.arc(L.x - 1.5, L.y - 1.5, 3, 0, 6.283); ctx.fill();
  }

  function drawPreview(st, pointer) {
    const y = (pointer && pointer.y != null) ? pointer.y : H * 0.5;
    ctx.save();
    ctx.setLineDash([6, 7]); ctx.strokeStyle = 'rgba(196,85,59,0.45)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(40, y); ctx.lineTo(W - 50, y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(196,85,59,0.7)'; ctx.beginPath(); ctx.arc(W - 40, y, 7, 0, 6.283); ctx.fill();
    // 左向流箭头
    ctx.strokeStyle = 'rgba(196,85,59,0.5)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(W - 18, y); ctx.lineTo(W - 30, y - 5); ctx.moveTo(W - 18, y); ctx.lineTo(W - 30, y + 5); ctx.stroke();
    ctx.restore();
  }

  R.frame = function (st, t, pointer) {
    ctx.setTransform(R._dpr || 1, 0, 0, R._dpr || 1, 0, 0);
    ctx.drawImage(bg, 0, 0);
    for (const s of stars) {
      const a = 0.30 + 0.45 * (0.5 + 0.5 * Math.sin(t * 1.3 + s.p)) * s.s;
      ctx.globalAlpha = Math.max(0, a); ctx.fillStyle = '#C9D6FF';
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawAurora(t);
    drawRiver(t);
    // 星河带上下缘淡线
    ctx.strokeStyle = 'rgba(120,140,200,0.18)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, H * SC.BAND_TOP); ctx.lineTo(W, H * SC.BAND_TOP);
    ctx.moveTo(0, H * SC.BAND_BOT); ctx.lineTo(W, H * SC.BAND_BOT); ctx.stroke();
    drawMotes(st, t);
    if (st.lantern) drawLantern(st.lantern, t);
    if (!st.lantern && st.budget > 0 && scene === 'playing') drawPreview(st, pointer);
    if (st.over) drawMotes(st, t);
  };

  let scene = 'menu';
  R.setScene = function (s) { scene = s; };

  window.SC314.render = R;
})();
