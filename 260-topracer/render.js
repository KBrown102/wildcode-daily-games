/* 260-topracer · 渲染层（纯 Canvas 绘制，输入 game 快照、输出画面） */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.GameLib = Object.assign({}, window.GameLib || {}, api);
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';

function roundRect(ctx, x, y, w, h, r){
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function createRender(ctx, dims){
  const W = dims.W, H = dims.H;
  const ROAD_W = dims.ROAD_W;
  const LANE_W = dims.LANE_W;
  const ROAD_X = dims.ROAD_X;
  const CAR_W = dims.CAR_W, CAR_H = dims.CAR_H;
  const PLAYER_W = dims.PLAYER_W, PLAYER_H = dims.PLAYER_H;
  const PLAYER_Y = dims.PLAYER_Y;

  function drawRoad(roadOffset){
    ctx.fillStyle = '#0a0c10';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#161a22';
    ctx.fillRect(ROAD_X, 0, ROAD_W, H);
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.fillRect(ROAD_X, 0, 2, H);
    ctx.fillRect(ROAD_X + ROAD_W - 2, 0, 2, H);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    ctx.setLineDash([14, 18]);
    ctx.lineDashOffset = -roadOffset;
    for (let i=1;i<3;i++){
      const x = ROAD_X + LANE_W * i;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    const grad = ctx.createLinearGradient(0, 0, 0, 80);
    grad.addColorStop(0, 'rgba(10,12,16,0.85)');
    grad.addColorStop(1, 'rgba(10,12,16,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, 80);
  }

  function drawCar(x, y, color, gold){
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x + 4, y + CAR_H - 6, CAR_W - 8, 6);
    ctx.fillStyle = color;
    roundRect(ctx, x, y, CAR_W, CAR_H, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(ctx, x + 6, y + 6, CAR_W - 12, 18, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(140,200,255,0.55)';
    roundRect(ctx, x + 8, y + 14, CAR_W - 16, 22, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(231,76,60,0.6)';
    ctx.fillRect(x + 6, y + CAR_H - 8, 10, 4);
    ctx.fillRect(x + CAR_W - 16, y + CAR_H - 8, 10, 4);
    if (gold){
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2;
      roundRect(ctx, x - 1, y - 1, CAR_W + 2, CAR_H + 2, 9);
      ctx.stroke();
    }
  }

  function drawPlayer(x){
    const y = PLAYER_Y;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x + 4, y + PLAYER_H - 4, PLAYER_W - 8, 4);
    ctx.fillStyle = '#f4d35e';
    roundRect(ctx, x, y, PLAYER_W, PLAYER_H, 10);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    roundRect(ctx, x + 8, y + 8, PLAYER_W - 16, 14, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(140,200,255,0.7)';
    roundRect(ctx, x + 10, y + 16, PLAYER_W - 20, 26, 4);
    ctx.fill();
    ctx.fillStyle = '#fff5b1';
    ctx.fillRect(x + 8, y + PLAYER_H - 8, 8, 4);
    ctx.fillRect(x + PLAYER_W - 16, y + PLAYER_H - 8, 8, 4);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(x + PLAYER_W/2 - 2, y + 6, 4, PLAYER_H - 12);
  }

  function drawParticles(particles){
    for (const p of particles){
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.life / 40);
      ctx.fillRect(p.x - p.size/2, p.y - p.size/2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawFlash(flashT){
    if (flashT > 0){
      ctx.fillStyle = 'rgba(231,76,60,' + (flashT / 18 * 0.6) + ')';
      ctx.fillRect(0, 0, W, H);
    }
  }

  function render(game){
    ctx.save();
    const s = game.getState();
    if (s.shakeT > 0){
      const k = s.shakeT * 0.6;
      ctx.translate((Math.random()-0.5) * k, (Math.random()-0.5) * k);
    }
    drawRoad(s.roadOffset);
    for (const c of game.getCars()) drawCar(c.x, c.y, c.color, c.gold);
    drawParticles(game.getParticles());
    drawPlayer(s.playerX);
    drawFlash(s.flashT);
    ctx.restore();
  }

  return { render, drawRoad, drawCar, drawPlayer, drawParticles, drawFlash };
}

return { createRender };
});