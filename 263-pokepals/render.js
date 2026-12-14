/* 262-pokepals · Canvas 渲染层（只读 game 状态，零业务逻辑）
 * 夜园风：深靛蓝背景 + 柔光地洞，小怪从洞里钻出。DPR 适配 + 整体缩放适配。
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.RenderLib = api;
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';

function createRender(canvas, game){
  let ctx = null;
  let dpr = 1;
  let scale = 1;
  let cx = 0, cy = 0;

  function fitCanvas(){
    dpr = window.devicePixelRatio || 1;
    const cssW = Math.max(1, window.innerWidth);
    const cssH = Math.max(1, window.innerHeight);
    const fit = Math.min(cssW / game.W, cssH / game.H);
    scale = fit;
    const drawW = game.W * fit;
    const drawH = game.H * fit;
    canvas.style.width = drawW + 'px';
    canvas.style.height = drawH + 'px';
    canvas.width = Math.floor(drawW * dpr);
    canvas.height = Math.floor(drawH * dpr);
    ctx = canvas.getContext('2d');
    ctx.setTransform(dpr * fit, 0, 0, dpr * fit, 0, 0);
  }

  function roundRect(x, y, w, h, r){
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawBackground(W, H){
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#141a2e');
    bg.addColorStop(1, '#1d2746');
    ctx.fillStyle = bg;
    ctx.fillRect(-20, -20, W + 40, H + 40);
    // 顶部柔光
    const glow = ctx.createRadialGradient(W/2, 60, 10, W/2, 60, 300);
    glow.addColorStop(0, 'rgba(120,170,255,0.10)');
    glow.addColorStop(1, 'rgba(120,170,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-20, -20, W + 40, H + 40);
  }

  function drawHole(h){
    // 洞的椭圆阴影
    ctx.save();
    ctx.translate(h.x, h.y + 6);
    ctx.scale(1, 0.42);
    ctx.beginPath();
    ctx.arc(0, 0, h.r, 0, Math.PI * 2);
    ctx.fillStyle = '#0c1120';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(120,150,210,0.25)';
    ctx.stroke();
    ctx.restore();
  }

  function drawCritter(c, hole){
    const t = Math.min(1, c.popT / 8);        // 钻出动画 0..1
    const rise = (1 - t) * 26;                // 从洞里往上冒
    const x = hole.x;
    const y = hole.y + 4 - rise;
    const r = hole.r * 0.82;
    const col = game.TYPE_COLOR[c.type];

    // 身体
    ctx.save();
    ctx.translate(x, y);
    // 阴影
    ctx.save();
    ctx.translate(0, r * 0.9);
    ctx.scale(1, 0.4);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fill();
    ctx.restore();

    // 主体圆
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    const grad = ctx.createRadialGradient(-r*0.3, -r*0.3, r*0.2, 0, 0, r);
    grad.addColorStop(0, lighten(col, 0.25));
    grad.addColorStop(1, col);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.stroke();

    if (c.type === T_BOMB){
      // 引信
      ctx.strokeStyle = '#caa';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(r*0.5, -r*1.5, r*0.2, -r*1.7);
      ctx.stroke();
      // 火花
      const sp = 2 + Math.random()*2;
      ctx.beginPath();
      ctx.arc(r*0.2, -r*1.72, sp, 0, Math.PI*2);
      ctx.fillStyle = '#ffcf5c';
      ctx.fill();
      // 怒眉 + 眼
      ctx.fillStyle = '#201428';
      ctx.beginPath(); ctx.arc(-r*0.32, -r*0.1, r*0.16, 0, Math.PI*2); ctx.fill();
      ctx.beginPath(); ctx.arc( r*0.32, -r*0.1, r*0.16, 0, Math.PI*2); ctx.fill();
      ctx.strokeStyle = '#201428'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-r*0.5, -r*0.42); ctx.lineTo(-r*0.12, -r*0.22); ctx.stroke();
      ctx.beginPath(); ctx.moveTo( r*0.5, -r*0.42); ctx.lineTo( r*0.12, -r*0.22); ctx.stroke();
    } else {
      // 眼睛
      ctx.fillStyle = '#10202a';
      ctx.beginPath(); ctx.arc(-r*0.30, -r*0.08, r*0.15, 0, Math.PI*2); ctx.fill();
      ctx.beginPath(); ctx.arc( r*0.30, -r*0.08, r*0.15, 0, Math.PI*2); ctx.fill();
      // 高光
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.arc(-r*0.25, -r*0.14, r*0.05, 0, Math.PI*2); ctx.fill();
      ctx.beginPath(); ctx.arc( r*0.35, -r*0.14, r*0.05, 0, Math.PI*2); ctx.fill();
      // 嘴
      ctx.strokeStyle = '#10202a'; ctx.lineWidth = 2;
      if (c.type === T_GOLD){
        ctx.beginPath(); ctx.arc(0, r*0.18, r*0.28, 0.1*Math.PI, 0.9*Math.PI); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(0, r*0.30, r*0.18, 1.15*Math.PI, 1.85*Math.PI); ctx.stroke();
      }
      if (c.type === T_GOLD){
        // 闪星
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        drawStar(r*0.7, -r*0.6, 3, r*0.18, r*0.08);
      }
    }
    ctx.restore();

    // 耐心环
    const frac = Math.max(0, c.life / c.maxLife);
    const ringColor = frac > 0.5 ? '#7CFC9B' : (frac > 0.25 ? '#ffd54f' : '#ff6b6b');
    ctx.beginPath();
    ctx.arc(x, y, r + 7, -Math.PI/2, -Math.PI/2 + frac * Math.PI * 2);
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.lineCap = 'butt';
  }

  function drawStar(cx0, cy0, spikes, outer, inner){
    let rot = -Math.PI/2;
    const step = Math.PI / spikes;
    ctx.beginPath();
    ctx.moveTo(cx0, cy0 - outer);
    for (let i = 0; i < spikes; i++){
      ctx.lineTo(cx0 + Math.cos(rot) * outer, cy0 + Math.sin(rot) * outer);
      rot += step;
      ctx.lineTo(cx0 + Math.cos(rot) * inner, cy0 + Math.sin(rot) * inner);
      rot += step;
    }
    ctx.closePath();
    ctx.fill();
  }

  function lighten(hex, amt){
    const h = hex.replace('#','');
    let r = parseInt(h.substring(0,2),16);
    let g = parseInt(h.substring(2,4),16);
    let b = parseInt(h.substring(4,6),16);
    r = Math.min(255, Math.floor(r + (255 - r) * amt));
    g = Math.min(255, Math.floor(g + (255 - g) * amt));
    b = Math.min(255, Math.floor(b + (255 - b) * amt));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function drawHUD(){
    const s = game.state;
    const W = game.W;
    // 分数
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 40px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(String(s.score), 18, 52);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = '13px -apple-system, sans-serif';
    ctx.fillText('分数', 20, 70);

    // 最佳
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '14px -apple-system, sans-serif';
    ctx.fillText('最佳 ' + s.best, W - 18, 30);
    ctx.fillText('Lv.' + s.level, W - 18, 50);

    // 连击
    if (s.combo > 1){
      const mult = game.comboMult();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd54f';
      ctx.font = 'bold 18px -apple-system, sans-serif';
      ctx.fillText('连击 ' + s.combo + (mult > 1 ? '  ×' + mult : ''), W/2, 74);
    }

    // 时间条
    const barW = W - 36, barX = 18, barY = 86, barH = 8;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    roundRect(barX, barY, barW, barH, 4); ctx.fill();
    const tf = Math.max(0, s.timeLeft / game.ROUND_FRAMES);
    ctx.fillStyle = tf > 0.3 ? '#4dd0e1' : '#ff6b6b';
    roundRect(barX, barY, barW * tf, barH, 4); ctx.fill();
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '11px -apple-system, sans-serif';
    ctx.fillText(Math.ceil(s.timeLeft / 60) + 's', W - 20, 80);
  }

  function drawParticles(){
    for (const p of game.state.particles){
      ctx.globalAlpha = Math.max(0, p.life / 36);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI*2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawCenterText(title, sub, sub2){
    const W = game.W, H = game.H;
    ctx.fillStyle = 'rgba(8,12,24,0.55)';
    ctx.fillRect(-20, -20, W + 40, H + 40);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 30px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(title, W/2, H*0.40);
    if (sub){
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.font = '16px -apple-system, sans-serif';
      ctx.fillText(sub, W/2, H*0.40 + 36);
    }
    if (sub2){
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.font = '14px -apple-system, sans-serif';
      ctx.fillText(sub2, W/2, H*0.40 + 64);
    }
  }

  function render(){
    if (!ctx) return;
    const W = game.W, H = game.H, s = game.state;

    // 震屏
    if (s.shakeTime > 0){
      const m = s.shakeTime;
      cx = (Math.random() - 0.5) * m * 0.7;
      cy = (Math.random() - 0.5) * m * 0.7;
    } else if (s.flashTime > 12 && s.phase === 'result'){
      cx = (Math.random() - 0.5) * 5;
      cy = (Math.random() - 0.5) * 5;
    } else { cx = cy = 0; }

    ctx.save();
    ctx.translate(cx, cy);

    drawBackground(W, H);

    // 地洞 + 小怪
    for (const h of s.holes) drawHole(h);
    // 先画未冒出的底下，再画小怪
    for (const c of s.critters){
      const h = s.holes[c.holeIdx];
      drawCritter(c, h);
    }

    drawParticles();
    drawHUD();

    if (s.phase === 'idle'){
      drawCenterText('戳戳乐', '点一下 / 空格 开始', '戳中调皮小怪 · 别戳黑怪');
    } else if (s.phase === 'result'){
      const isNew = s.score >= s.best && s.score > 0;
      drawCenterText('时间到！', '本局 ' + s.score + ' 分' + (isNew ? ' · 新纪录！' : ''),
        '最佳 ' + s.best + ' · 最高连击 ' + s.maxCombo + '　点一下再来');
    }

    ctx.restore();
  }

  return {
    fitCanvas: fitCanvas,
    render: render
  };
}

return { createRender: createRender };
});
