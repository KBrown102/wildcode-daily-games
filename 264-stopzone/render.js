/*
 * 定格 · 卡准绿区  —  渲染层（纯 Canvas2D，只画，不改状态）
 * 输入：draw(ctx, st, W, H)  —— st 为 game.js 的 state（归一化坐标）
 */
(function () {
  'use strict';

  var bgGrad = null, bgKey = '';
  var stars = null, starKey = '';

  function roundedRect(ctx, x, y, w, h, r) {
    if (w < 2 * r) r = w / 2;
    if (h < 2 * r) r = h / 2;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function getStars(W, H) {
    var key = W + 'x' + H;
    if (starKey === key && stars) return stars;
    starKey = key;
    stars = [];
    var n = Math.round((W * H) / 9000);
    if (n > 140) n = 140;
    for (var i = 0; i < n; i++) {
      stars.push({ x: Math.random() * W, y: Math.random() * H * 0.85, r: Math.random() * 1.4 + 0.3, a: Math.random() * 0.5 + 0.15 });
    }
    return stars;
  }

  function draw(ctx, st, W, H) {
    // 背景渐变（深靛蓝 → 近黑）
    var key = W + 'x' + H;
    if (bgKey !== key) {
      bgGrad = ctx.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, '#101a33');
      bgGrad.addColorStop(0.55, '#0b1226');
      bgGrad.addColorStop(1, '#070a16');
      bgKey = key;
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 星点
    var s = getStars(W, H);
    ctx.save();
    for (var i = 0; i < s.length; i++) {
      ctx.globalAlpha = s[i].a;
      ctx.fillStyle = '#cdd8ff';
      ctx.beginPath();
      ctx.arc(s[i].x, s[i].y, s[i].r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 屏震偏移
    var sx = 0, sy = 0;
    if (st.shake > 0) {
      var amp = st.shake * 9;
      sx = (Math.random() * 2 - 1) * amp;
      sy = (Math.random() * 2 - 1) * amp;
    }
    ctx.save();
    ctx.translate(sx, sy);

    // 横条几何
    var barX = W * 0.08;
    var barW = W * 0.84;
    var barH = Math.max(16, Math.min(34, H * 0.04));
    var barY = H * 0.52 - barH / 2;
    function px(nx) { return barX + nx * barW; }

    // 标题区柔和提示
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#8fa3d8';
    ctx.font = '600 ' + Math.max(13, Math.min(18, W * 0.022)) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('指针滑进绿区那一刻 · 点一下 / 空格 定格', W / 2, barY - 26);
    ctx.restore();

    // 轨道底
    ctx.save();
    roundedRect(ctx, barX, barY, barW, barH, barH / 2);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    // 绿区
    var zx = px(st.zoneStart);
    var zw = px(st.zoneEnd) - zx;
    ctx.save();
    roundedRect(ctx, zx, barY, zw, barH, barH / 2);
    var zg = ctx.createLinearGradient(zx, 0, zx + zw, 0);
    zg.addColorStop(0, '#2fbf6b');
    zg.addColorStop(0.5, '#57e08c');
    zg.addColorStop(1, '#2fbf6b');
    ctx.fillStyle = zg;
    ctx.shadowColor = 'rgba(87,224,140,0.6)';
    ctx.shadowBlur = 18;
    ctx.fill();
    ctx.restore();

    // 完美子区
    var ph = st.perfectHalf;
    var px0 = px((st.zoneStart + st.zoneEnd) / 2 - ph);
    var pw = px((st.zoneStart + st.zoneEnd) / 2 + ph) - px0;
    ctx.save();
    roundedRect(ctx, px0, barY + 2, pw, barH - 4, (barH - 4) / 2);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fill();
    ctx.restore();

    // 指针
    var mx = px(st.marker);
    ctx.save();
    ctx.shadowColor = 'rgba(255,255,255,0.9)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(mx - 2, barY - 10, 4, barH + 20);
    ctx.beginPath();
    ctx.moveTo(mx, barY - 18);
    ctx.lineTo(mx - 6, barY - 28);
    ctx.lineTo(mx + 6, barY - 28);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 粒子 / 飘字
    for (var e = 0; e < st.effects.length; e++) {
      var ef = st.effects[e];
      var a = 1 - ef.t / ef.life;
      if (a < 0) a = 0;
      if (ef.type === 'spark') {
        var ex = px(ef.x);
        var ey = barY + barH / 2 + (ef.y - 0.5) * H * 0.5;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = ef.color;
        ctx.beginPath();
        ctx.arc(ex, ey, 2.4 + a * 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (ef.type === 'float') {
        var fx = px(ef.x);
        var fy = barY - 40 + (ef.y - 0.42) * H * 0.4;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = ef.color;
        ctx.font = '700 ' + Math.max(16, Math.min(26, W * 0.03)) + 'px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(ef.text, fx, fy);
        ctx.restore();
      }
    }

    // HUD
    ctx.save();
    ctx.textBaseline = 'top';
    var fs = Math.max(14, Math.min(22, W * 0.026));
    ctx.font = '700 ' + fs + 'px system-ui, sans-serif';

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText('分数 ' + st.score, barX, 18);

    ctx.fillStyle = '#8fa3d8';
    ctx.textAlign = 'right';
    ctx.fillText('最佳 ' + st.best.score, barX + barW, 18);

    ctx.textAlign = 'center';
    if (st.streak > 1) {
      ctx.fillStyle = '#fff6a8';
      ctx.font = '700 ' + Math.max(15, Math.min(24, W * 0.03)) + 'px system-ui, sans-serif';
      ctx.fillText('连击 ×' + st.streak + '  (' + st.comboMult.toFixed(1) + '倍)', W / 2, 18);
    } else {
      ctx.fillStyle = '#8fa3d8';
      ctx.font = '600 ' + Math.max(12, Math.min(18, W * 0.022)) + 'px system-ui, sans-serif';
      ctx.fillText('第 ' + st.level + ' 关', W / 2, 22);
    }
    ctx.restore();

    ctx.restore(); // shake

    // 失误红闪
    if (st.flash > 0) {
      ctx.save();
      ctx.globalAlpha = st.flash * 0.42;
      ctx.fillStyle = '#ff3b3b';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    // 命中绿脉冲
    if (st.green > 0) {
      ctx.save();
      ctx.globalAlpha = st.green * 0.14;
      ctx.fillStyle = '#57e08c';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  window.StopRender = { draw: draw };
})();
