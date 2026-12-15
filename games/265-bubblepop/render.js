/* 265-bubblepop · Canvas 渲染层（只读 game 状态，零业务逻辑） */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.RenderLib = api;
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';

function createRender(canvas, game){
  let ctx = null;
  let dpr = 1, scale = 1;

  function fitCanvas(){
    dpr = window.devicePixelRatio || 1;
    const cssW = Math.max(1, window.innerWidth);
    const cssH = Math.max(1, window.innerHeight);
    const fit = Math.min(cssW / game.W, cssH / game.H);
    scale = fit;
    const drawW = game.W * fit, drawH = game.H * fit;
    canvas.style.width = drawW + 'px';
    canvas.style.height = drawH + 'px';
    canvas.width = Math.floor(drawW * dpr);
    canvas.height = Math.floor(drawH * dpr);
    ctx = canvas.getContext('2d');
    ctx.setTransform(dpr * fit, 0, 0, dpr * fit, 0, 0);
  }

  function drawBubble(x, y, color, r){
    const grd = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    grd.addColorStop(0, '#ffffff');
    grd.addColorStop(0.25, color);
    grd.addColorStop(1, shade(color, -0.25));
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // 高光点
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.arc(x - r * 0.32, y - r * 0.32, r * 0.18, 0, Math.PI * 2);
    ctx.fill();
  }

  function shade(hex, amt){
    const c = hex.replace('#', '');
    let r = parseInt(c.substr(0, 2), 16);
    let g = parseInt(c.substr(2, 2), 16);
    let b = parseInt(c.substr(4, 2), 16);
    r = Math.max(0, Math.min(255, Math.round(r * (1 + amt))));
    g = Math.max(0, Math.min(255, Math.round(g * (1 + amt))));
    b = Math.max(0, Math.min(255, Math.round(b * (1 + amt))));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function render(){
    if (!ctx) return;
    const W = game.W, H = game.H, S = game.state;
    const sh = S.shake > 0 ? (Math.random() - 0.5) * S.shake : 0;
    const sv = S.shake > 0 ? (Math.random() - 0.5) * S.shake : 0;

    ctx.save();
    ctx.translate(sh, sv);

    // 背景
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0e1430');
    bg.addColorStop(1, '#1a1130');
    ctx.fillStyle = bg;
    ctx.fillRect(-20, -20, W + 40, H + 40);

    // 死亡线（淡）
    ctx.strokeStyle = 'rgba(255,93,115,0.22)';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, game.DEAD_Y);
    ctx.lineTo(W, game.DEAD_Y);
    ctx.stroke();
    ctx.setLineDash([]);

    // 网格泡泡
    for (let r = 0; r < game.ROWS; r++){
      for (let c = 0; c <= game.maxCol(r); c++){
        const col = S.grid[r][c];
        if (col === null) continue;
        drawBubble(game.cellX(r, c), game.cellY(r), game.PALETTE[col].fill, game.R - 0.6);
      }
    }

    // 瞄准预览
    if (S.phase === 'play' && S.balls.length === 0){
      const path = game.getAimPath();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      for (let i = 0; i < path.length; i += 1){
        const p = path[i];
        ctx.globalAlpha = Math.max(0.15, 1 - i / path.length);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // 飞行中的泡泡
    for (const b of S.balls){
      drawBubble(b.x, b.y, game.PALETTE[b.color].fill, game.R - 0.6);
    }

    // 发射台
    if (S.phase === 'play' || S.phase === 'idle'){
      // 下一发（小，左侧）
      ctx.globalAlpha = 0.85;
      drawBubble(game.SHOOTER_X - 26, game.SHOOTER_Y + 18, game.PALETTE[S.nextColor].fill, game.R * 0.62);
      ctx.globalAlpha = 1;
      // 当前发（大，台心）
      drawBubble(game.SHOOTER_X, game.SHOOTER_Y, game.PALETTE[S.currentColor].fill, game.R - 0.6);
      // 台座
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.arc(game.SHOOTER_X, game.SHOOTER_Y, game.R + 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // 粒子
    for (const p of S.particles){
      ctx.globalAlpha = Math.max(0, p.life / 36);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 飘分
    for (const t of S.popups){
      ctx.globalAlpha = Math.max(0, t.life / 40);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.font = 'bold 16px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;

    drawHUD();

    ctx.restore();
  }

  function drawHUD(){
    const W = game.W, H = game.H, S = game.state;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(String(S.score), 14, 12);

    ctx.textAlign = 'right';
    ctx.font = '11px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillText('BEST ' + S.best, W - 14, 14);

    ctx.textAlign = 'center';
    ctx.font = 'bold 13px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillText('LV ' + S.level, W / 2, 16);

    if (S.phase === 'idle'){
      overlay();
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.font = 'bold 30px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText('泡泡碰碰', W / 2, H / 2 - 70);
      ctx.font = '13px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillText('瞄准并发射，三个同色连成串就炸开', W / 2, H / 2 - 28);
      ctx.fillText('点 / 拖 瞄准，松手或点一下发射', W / 2, H / 2 - 8);
      ctx.fillText('把整屏清空进下一关', W / 2, H / 2 + 12);
      ctx.font = 'bold 15px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = '#fff';
      ctx.fillText('click to start', W / 2, H / 2 + 54);
    }

    if (S.phase === 'dead'){
      overlay();
      const cy = H * 0.5;
      ctx.fillStyle = 'rgba(255,93,115,0.85)';
      ctx.textAlign = 'center';
      ctx.font = 'bold 18px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText('泡泡堆到线啦', W / 2, cy - 40);
      ctx.font = '11px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fillText('score', W / 2, cy - 6);
      ctx.font = 'bold 50px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = '#fff';
      ctx.fillText(String(S.score), W / 2, cy + 18);
      if (isNewBest()){
        ctx.font = 'bold 12px -apple-system, "PingFang SC", sans-serif';
        ctx.fillStyle = '#ffd166';
        ctx.fillText('★ new best', W / 2, cy + 78);
      }
      ctx.font = 'bold 13px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = '#fff';
      ctx.fillText('click to retry', W / 2, cy + 110);
    }

    if (S.phase === 'levelclear'){
      ctx.fillStyle = 'rgba(6,214,160,0.9)';
      ctx.textAlign = 'center';
      ctx.font = 'bold 34px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText('LV ' + S.level + ' CLEAR', W / 2, H / 2 - 16);
    }
  }

  function overlay(){
    ctx.fillStyle = 'rgba(8,10,24,0.7)';
    ctx.fillRect(-20, -20, game.W + 40, game.H + 40);
  }
  function isNewBest(){
    return game.state.score > 0 && game.state.score === game.state.best && game.state.best > 0;
  }

  return { render: render, fitCanvas: fitCanvas };
}

return { createRender: createRender };
});
