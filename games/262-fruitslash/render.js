/* 262-fruitslash · Canvas 渲染层（只读 game 状态，零业务逻辑）
 * 设计：深色背景 + 弹起的水果 + 刀痕白线 + 果汁粒子；UI 顶部分数/最佳/生命。
 *       DPR 适配、整体缩放适配，并暴露 clientToGame 供输入层把指针映射到游戏坐标。
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.RenderLib = api;
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';

function createRender(canvas, game) {
  let ctx = null;
  let dpr = 1;
  let scale = 1;

  function fitCanvas() {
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

  // 把屏幕 client 坐标映射到游戏逻辑坐标
  function clientToGame(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left) / scale,
      y: (clientY - rect.top) / scale
    };
  }

  function render() {
    if (!ctx) return;
    const W = game.W, H = game.H;

    // 屏幕震动
    let sx = 0, sy = 0;
    if (game.state.shake > 0) {
      const s = game.state.shake;
      sx = (Math.random() - 0.5) * s;
      sy = (Math.random() - 0.5) * s;
    }

    ctx.save();
    ctx.translate(sx, sy);

    // 背景渐变
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#10131f');
    bg.addColorStop(1, '#1b2133');
    ctx.fillStyle = bg;
    ctx.fillRect(-30, -30, W + 60, H + 60);

    // 水果 / 炸弹
    for (const f of game.state.fruits) {
      if (f.isBomb) drawBomb(f); else drawFruit(f);
    }
    // 两半
    for (const h of game.state.halves) drawHalf(h);
    // 粒子
    for (const p of game.state.particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 30));
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // 飘字
    for (const fl of game.state.floats) {
      ctx.globalAlpha = Math.max(0, fl.t / 32);
      ctx.fillStyle = fl.color;
      ctx.font = 'bold 16px -apple-system, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(fl.text, fl.x, fl.y);
    }
    ctx.globalAlpha = 1;
    // 刀痕
    drawBlade();

    // 死亡红闪
    if (game.state.flashTime > 0 && game.state.flashTime % 3 < 2) {
      ctx.fillStyle = 'rgba(255,80,80,0.30)';
      ctx.fillStyle = 'rgba(255,90,90,0.28)';
      ctx.fillRect(-30, -30, W + 60, H + 60);
    }

    drawUI();
    ctx.restore();
  }

  function drawFruit(f) {
    ctx.save();
    ctx.translate(f.x, f.y);
    // 本体径向渐变
    const grd = ctx.createRadialGradient(-f.r * 0.3, -f.r * 0.3, f.r * 0.2, 0, 0, f.r);
    grd.addColorStop(0, f.color);
    grd.addColorStop(1, f.dark);
    ctx.beginPath();
    ctx.arc(0, 0, f.r, 0, Math.PI * 2);
    ctx.fillStyle = grd;
    ctx.fill();
    // 高光
    ctx.beginPath();
    ctx.arc(-f.r * 0.32, -f.r * 0.34, f.r * 0.28, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fill();
    // 金果描边
    if (f.gold) {
      ctx.beginPath();
      ctx.arc(0, 0, f.r + 2, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,240,170,0.9)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    // 叶子（顶部）
    ctx.save();
    ctx.rotate(-0.6);
    ctx.fillStyle = '#4ca13a';
    ctx.beginPath();
    ctx.ellipse(f.r * 0.18, -f.r * 0.95, f.r * 0.28, f.r * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  function drawBomb(f) {
    ctx.save();
    ctx.translate(f.x, f.y);
    const grd = ctx.createRadialGradient(-f.r * 0.3, -f.r * 0.3, f.r * 0.2, 0, 0, f.r);
    grd.addColorStop(0, '#444');
    grd.addColorStop(1, '#0a0a0c');
    ctx.beginPath();
    ctx.arc(0, 0, f.r, 0, Math.PI * 2);
    ctx.fillStyle = grd;
    ctx.fill();
    // 引线
    ctx.strokeStyle = '#caa11f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -f.r);
    ctx.quadraticCurveTo(f.r * 0.6, -f.r * 1.4, f.r * 0.3, -f.r * 1.7);
    ctx.stroke();
    // 火花
    ctx.fillStyle = '#ffcf4a';
    ctx.beginPath();
    ctx.arc(f.r * 0.3, -f.r * 1.7, 2.4, 0, Math.PI * 2);
    ctx.fill();
    // 高光
    ctx.beginPath();
    ctx.arc(-f.r * 0.32, -f.r * 0.32, f.r * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fill();
    ctx.restore();
  }

  function drawHalf(h) {
    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.rotate(h.rot);
    const a0 = h.side > 0 ? h.cut : h.cut + Math.PI;
    ctx.beginPath();
    ctx.arc(0, 0, h.r, a0, a0 + Math.PI);
    ctx.closePath();
    const grd = ctx.createRadialGradient(-h.r * 0.3, -h.r * 0.3, h.r * 0.2, 0, 0, h.r);
    grd.addColorStop(0, h.color);
    grd.addColorStop(1, h.dark);
    ctx.fillStyle = grd;
    ctx.fill();
    // 切面
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a0) * h.r, Math.sin(a0) * h.r);
    ctx.lineTo(Math.cos(a0 + Math.PI) * h.r, Math.sin(a0 + Math.PI) * h.r);
    ctx.stroke();
    ctx.restore();
  }

  function drawBlade() {
    const b = game.state.blade;
    if (b.length < 2) return;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 1; i < b.length; i++) {
      const a = b[i - 1], c = b[i];
      const age = (game.state.elapsed - c.t);
      const alpha = Math.max(0, 1 - age / 12);
      ctx.strokeStyle = 'rgba(255,255,255,' + (alpha * 0.9) + ')';
      ctx.lineWidth = 6 * alpha + 1;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(c.x, c.y);
      ctx.stroke();
    }
  }

  function drawUI() {
    const W = game.W, H = game.H;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    // 分数
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 40px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(String(game.state.score), W / 2, 46);

    // 最佳
    ctx.font = '11px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.textAlign = 'right';
    ctx.fillText('BEST ' + game.state.best, W - 16, 24);
    ctx.textAlign = 'left';
    ctx.fillText('果刃', 16, 24);

    // 生命（爱心）
    for (let i = 0; i < game.LIVES; i++) {
      const x = W - 18 - i * 22;
      const y = 44;
      ctx.fillStyle = i < game.state.lives ? '#ff5d7a' : 'rgba(255,255,255,0.15)';
      drawHeart(x, y, 7);
    }

    // Combo 弹窗
    if (game.state.comboPopup) {
      const a = Math.min(1, game.state.comboPopup.t / 20);
      ctx.globalAlpha = a;
      ctx.fillStyle = '#ffd54a';
      ctx.font = 'bold 22px -apple-system, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(game.state.comboPopup.text, W / 2, H * 0.30);
      ctx.globalAlpha = 1;
    }

    // 开始屏
    if (game.state.phase === 'idle') {
      ctx.fillStyle = 'rgba(8,10,18,0.66)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.font = 'bold 34px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText('果刃', W / 2, H / 2 - 70);
      ctx.font = '14px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillText('滑动出刀，把水果一刀两断', W / 2, H / 2 - 26);
      ctx.fillText('一刀连切多颗触发 COMBO', W / 2, H / 2 - 4);
      ctx.fillText('躲开炸弹 · 别让果子落地', W / 2, H / 2 + 18);
      ctx.font = 'bold 15px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = '#fff';
      ctx.fillText('点击 / 滑动 开始', W / 2, H / 2 + 70);
    }

    // 死亡屏
    if (game.state.phase === 'dead') {
      ctx.fillStyle = 'rgba(8,10,18,0.74)';
      ctx.fillRect(0, 0, W, H);
      const cy = H * 0.62;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.font = 'bold 16px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText('game over', W / 2, cy - 40);
      ctx.font = '11px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillText('score', W / 2, cy - 6);
      ctx.font = 'bold 52px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = '#fff';
      ctx.fillText(String(game.state.score), W / 2, cy + 8);
      if (game.state.score === game.state.best && game.state.best > 0) {
        ctx.font = 'bold 13px -apple-system, "PingFang SC", sans-serif';
        ctx.fillStyle = '#ffd54a';
        ctx.fillText('★ new best', W / 2, cy + 76);
      } else {
        ctx.font = '11px -apple-system, "PingFang SC", sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.fillText('best ' + game.state.best, W / 2, cy + 76);
      }
      if (game.state.maxCombo >= 3) {
        ctx.font = '11px -apple-system, "PingFang SC", sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.fillText('max combo ×' + game.state.maxCombo, W / 2, cy + 96);
      }
      ctx.font = 'bold 14px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = '#fff';
      if (game.state.elapsed - game.state.deadAt > 25) {
        ctx.fillText('点击重来', W / 2, cy + 128);
      }
    }
  }

  function drawHeart(cx, cy, s) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + s * 0.7);
    ctx.bezierCurveTo(cx - s, cy - s * 0.4, cx - s * 0.5, cy - s, cx, cy - s * 0.3);
    ctx.bezierCurveTo(cx + s * 0.5, cy - s, cx + s, cy - s * 0.4, cx, cy + s * 0.7);
    ctx.closePath();
    ctx.fill();
  }

  return {
    render: render,
    fitCanvas: fitCanvas,
    clientToGame: clientToGame
  };
}

return { createRender: createRender };
});
