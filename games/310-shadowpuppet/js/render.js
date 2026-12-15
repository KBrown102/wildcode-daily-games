/* render.js — 皮影·一窗戏 渲染层（Canvas2D 世界；UI 在 DOM） */
(function (root) {
  "use strict";
  let G = (typeof window !== "undefined" && window.G) || (typeof module !== "undefined" && module.exports);
  if (!G) { try { G = require("./game.js"); } catch (e) {} }

  const { OX, OY, PW, PH, CW, CH } = G;
  let grain = null;

  function makeGrain() {
    const c = document.createElement("canvas");
    c.width = PW; c.height = PH;
    const g = c.getContext("2d");
    const img = g.createImageData(PW, PH);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = 226 + (Math.random() * 26 - 13);
      d[i] = v; d[i + 1] = v - 8; d[i + 2] = v - 22; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    // 轻微斑驳（几缕茶渍）
    for (let k = 0; k < 26; k++) {
      const x = Math.random() * PW, y = Math.random() * PH, r = 20 + Math.random() * 60;
      const rg = g.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, "rgba(150,120,80,0.05)"); rg.addColorStop(1, "rgba(150,120,80,0)");
      g.fillStyle = rg; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    return c;
  }

  function polyPath(ctx, poly) {
    ctx.beginPath();
    ctx.moveTo(OX + poly[0].x, OY + poly[0].y);
    for (let i = 1; i < poly.length; i++) ctx.lineTo(OX + poly[i].x, OY + poly[i].y);
    ctx.closePath();
  }

  function drawBackground(ctx, t) {
    const bg = ctx.createLinearGradient(0, 0, 0, CH);
    bg.addColorStop(0, "#221913"); bg.addColorStop(0.55, "#150f0a"); bg.addColorStop(1, "#0c0805");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, CW, CH);
    // 灯在窗后（底部暖光晕）
    const flick = 0.92 + 0.08 * Math.sin(t * 2.3);
    const lamp = ctx.createRadialGradient(OX + PW / 2, OY + PH + 30, 40, OX + PW / 2, OY + PH + 30, PW * 0.95);
    lamp.addColorStop(0, "rgba(217,164,65," + (0.20 * flick) + ")");
    lamp.addColorStop(0.5, "rgba(170,110,50,0.07)");
    lamp.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = lamp; ctx.fillRect(0, 0, CW, CH);
  }

  function drawPaper(ctx, t) {
    // 窗纸底
    const pg = ctx.createLinearGradient(OX, OY, OX, OY + PH);
    pg.addColorStop(0, "#f3ead6"); pg.addColorStop(0.5, "#ece0c6"); pg.addColorStop(1, "#e3d4b3");
    ctx.fillStyle = pg; ctx.fillRect(OX, OY, PW, PH);
    if (!grain) grain = makeGrain();
    ctx.globalAlpha = 0.5; ctx.drawImage(grain, OX, OY); ctx.globalAlpha = 1;
    // 窗棂（lattice）
    ctx.strokeStyle = "rgba(120,92,58,0.22)"; ctx.lineWidth = 3;
    const vx = [0.34, 0.66], hy = [0.34, 0.66];
    for (const f of vx) { ctx.beginPath(); ctx.moveTo(OX + PW * f, OY); ctx.lineTo(OX + PW * f, OY + PH); ctx.stroke(); }
    for (const f of hy) { ctx.beginPath(); ctx.moveTo(OX, OY + PH * f); ctx.lineTo(OX + PW, OY + PH * f); ctx.stroke(); }
    // 外框
    ctx.strokeStyle = "rgba(90,66,40,0.5)"; ctx.lineWidth = 5; ctx.strokeRect(OX + 2, OY + 2, PW - 4, PH - 4);
    // 内阴影（纸面微微凹进窗框）
    const vg = ctx.createLinearGradient(OX, OY, OX, OY + 60);
    vg.addColorStop(0, "rgba(60,40,20,0.20)"); vg.addColorStop(1, "rgba(60,40,20,0)");
    ctx.fillStyle = vg; ctx.fillRect(OX, OY, PW, 60);
  }

  function drawTargetGhost(ctx, st) {
    if (!st.targetPolys) return;
    for (const poly of st.targetPolys) {
      polyPath(ctx, poly);
      ctx.fillStyle = "rgba(150,108,76,0.10)"; ctx.fill();
      ctx.save();
      ctx.setLineDash([6, 6]); ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(150,108,76,0.42)"; ctx.stroke();
      ctx.restore();
    }
  }

  function drawShadows(ctx, st, t) {
    for (let k = 0; k < st.pieces.length; k++) {
      const p = st.pieces[k];
      const poly = G.worldPoly(p);
      polyPath(ctx, poly);
      // 磁吸微光
      if (p.snapped) {
        const cxp = OX + p.pos.x, cyp = OY + p.pos.y;
        const halo = ctx.createRadialGradient(cxp, cyp, 4, cxp, cyp, 70);
        halo.addColorStop(0, "rgba(217,164,65,0.22)"); halo.addColorStop(1, "rgba(217,164,65,0)");
        ctx.save(); ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cxp, cyp, 70, 0, 7); ctx.fill(); ctx.restore();
      }
      ctx.save();
      ctx.shadowColor = "rgba(20,12,10,0.55)"; ctx.shadowBlur = 7; ctx.shadowOffsetY = 2;
      ctx.fillStyle = "rgba(40,28,32,0.84)"; ctx.fill();
      ctx.restore();
    }
    // 选中描边 + 旋转把手
    if (st.selected >= 0 && st.selected < st.pieces.length) {
      const p = st.pieces[st.selected];
      const poly = G.worldPoly(p);
      polyPath(ctx, poly);
      ctx.lineWidth = 2; ctx.strokeStyle = "#C4553B"; ctx.stroke();
      const h = G.rotateHandle(st, st.selected);
      ctx.beginPath(); ctx.arc(OX + h.x, OY + h.y, h.R, 0, 7);
      ctx.strokeStyle = "rgba(196,85,59,0.35)"; ctx.lineWidth = 1.5; ctx.stroke();
      const kx = OX + p.pos.x + Math.cos(p.pos.rot) * h.R, ky = OY + p.pos.y + Math.sin(p.pos.rot) * h.R;
      ctx.beginPath(); ctx.arc(kx, ky, 9, 0, 7); ctx.fillStyle = "#C4553B"; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255,255,255,0.7)"; ctx.stroke();
      // 连接线
      ctx.beginPath(); ctx.moveTo(OX + p.pos.x, OY + p.pos.y); ctx.lineTo(kx, ky);
      ctx.strokeStyle = "rgba(196,85,59,0.5)"; ctx.lineWidth = 1.5; ctx.stroke();
    }
  }

  function drawVignette(ctx) {
    const v = ctx.createRadialGradient(CW / 2, CH / 2, CH * 0.35, CW / 2, CH / 2, CH * 0.8);
    v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,0.45)");
    ctx.fillStyle = v; ctx.fillRect(0, 0, CW, CH);
  }

  function drawScene(ctx, st, t) {
    drawBackground(ctx, t);
    drawPaper(ctx, t);
    drawTargetGhost(ctx, st);
    drawShadows(ctx, st, t);
    drawVignette(ctx);
  }

  const R = { drawScene, makeGrain };
  if (typeof window !== "undefined") window.R = R;
  if (typeof module !== "undefined" && module.exports) module.exports = R;
})(typeof globalThis !== "undefined" ? globalThis : this);
