// render.js — 322-dustweave 世界渲染（Canvas）
// 配色：深黛夜空底 + 朱柿(#C4553B)玩家唯一暖点 + 冷青(#7FD8D0)弹幕 + 琥珀(#E8B04B)光尘。
// 性能：背景与光晕 sprite 一次烘焙，逐帧 drawImage；dpr/缩放由 ui.js 控制（本模块只画逻辑坐标）。
(function (global) {
  'use strict';
  const G = global.Game322 || (typeof window !== 'undefined' ? window.Game322 : null);
  const W = G.W, H = G.H, PR = G.PR, MOTE_R = G.MOTE_R;

  let bg = null, sprMote = null, sprBullet = null, sprPlayer = null, sprPart = null;
  const trail = [];

  function makeGlow(r, inner, outer) {
    const c = document.createElement('canvas');
    c.width = c.height = Math.ceil(r * 2);
    const x = c.getContext('2d');
    const g = x.createRadialGradient(r, r, 0, r, r, r);
    g.addColorStop(0, inner);
    g.addColorStop(0.45, outer);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.beginPath(); x.arc(r, r, r, 0, 6.2832); x.fill();
    return c;
  }

  function bakeBg() {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#11172a');
    g.addColorStop(0.5, '#0c1120');
    g.addColorStop(1, '#080b15');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    // 中心柔光
    const rg = x.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.62);
    rg.addColorStop(0, 'rgba(40,58,82,0.42)');
    rg.addColorStop(1, 'rgba(40,58,82,0)');
    x.fillStyle = rg; x.fillRect(0, 0, W, H);
    // 烘焙颗粒
    let seed = 20260924;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 1500; i++) {
      const px = rnd() * W, py = rnd() * H, a = rnd() * 0.05;
      x.fillStyle = `rgba(180,200,220,${a})`;
      x.fillRect(px, py, 1, 1);
    }
    // 暗角
    const vg = x.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    x.fillStyle = vg; x.fillRect(0, 0, W, H);
    return c;
  }

  function init() {
    if (bg) return;
    bg = bakeBg();
    sprMote = makeGlow(MOTE_R + 11, 'rgba(232,176,75,0.95)', 'rgba(232,176,75,0.5)');
    sprBullet = makeGlow(10, 'rgba(127,216,208,0.95)', 'rgba(127,216,208,0.45)');
    sprPlayer = makeGlow(PR + 13, 'rgba(196,84,59,0.95)', 'rgba(196,84,59,0.5)');
    sprPart = makeGlow(7, 'rgba(255,240,210,0.95)', 'rgba(255,240,210,0.4)');
  }

  function frame(ctx, st) {
    if (!bg) init();
    ctx.save();
    if (st.shake > 0) {
      const s = st.shake * 14;
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }

    ctx.drawImage(bg, 0, 0);

    // 光尘
    for (const m of st.motes) {
      if (!m.alive) continue;
      const bob = Math.sin(m.ph) * 1.5;
      ctx.drawImage(sprMote, m.x - sprMote.width / 2, m.y - sprMote.height / 2 + bob);
    }

    // 弹幕
    for (const b of st.bullets) {
      if (!b.alive) continue;
      ctx.drawImage(sprBullet, b.x - sprBullet.width / 2, b.y - sprBullet.height / 2);
    }

    // 脉冲（共鸣清场）
    for (const pu of st.pulses) {
      const a = 1 - pu.t / pu.life;
      ctx.strokeStyle = `rgba(232,176,75,${0.55 * a})`;
      ctx.lineWidth = 4 * a + 1;
      ctx.beginPath(); ctx.arc(pu.x, pu.y, pu.r, 0, 6.2832); ctx.stroke();
    }

    // 粒子
    for (const pt of st.particles) {
      const a = 1 - pt.t / pt.life;
      ctx.globalAlpha = a;
      ctx.drawImage(sprPart, pt.x - sprPart.width / 2, pt.y - sprPart.height / 2);
    }
    ctx.globalAlpha = 1;

    // 玩家拖尾
    const p = st.player;
    trail.push({ x: p.x, y: p.y });
    if (trail.length > 12) trail.shift();
    if (trail.length > 1) {
      ctx.lineCap = 'round';
      for (let i = 1; i < trail.length; i++) {
        const a = i / trail.length * 0.5;
        ctx.strokeStyle = `rgba(196,84,59,${a})`;
        ctx.lineWidth = (i / trail.length) * PR * 1.4;
        ctx.beginPath(); ctx.moveTo(trail[i - 1].x, trail[i - 1].y); ctx.lineTo(trail[i].x, trail[i].y); ctx.stroke();
      }
    }

    // 玩家光点
    ctx.drawImage(sprPlayer, p.x - sprPlayer.width / 2, p.y - sprPlayer.height / 2);

    // 共鸣环
    if (st.resonance > 0) {
      ctx.strokeStyle = `rgba(232,176,75,${0.25 + st.resonance * 0.6})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, PR + 6 + st.resonance * 30, 0, 6.2832); ctx.stroke();
    }
    // 擦弹闪环
    if (st.grazeFlash > 0) {
      ctx.strokeStyle = `rgba(159,232,224,${st.grazeFlash * 2.2})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, PR + 16, 0, 6.2832); ctx.stroke();
    }
    // 受击红闪（命中只断连击，不扣血）
    if (st.flash > 0) {
      ctx.fillStyle = `rgba(196,84,59,${st.flash * 0.5})`;
      ctx.fillRect(0, 0, W, H);
    }

    ctx.restore();
  }

  const Render322 = { init: init, frame: frame, resetTrail: function () { trail.length = 0; } };
  if (typeof window !== 'undefined') window.Render322 = Render322;
  if (typeof module !== 'undefined' && module.exports) module.exports = Render322;
  if (typeof global !== 'undefined') global.Render322 = Render322;
})(typeof window !== 'undefined' ? window : globalThis);
