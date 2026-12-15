/*
 * 星络 · 连星成座  —  render.js
 * 纯 Canvas2D 渲染（只读 game.state）。无外部依赖、零 CDN。
 */
(function (global) {
  'use strict';

  var BG_STARS = null;
  function genStars() {
    var arr = [];
    var n = 150;
    for (var i = 0; i < n; i++) {
      arr.push({
        x: Math.random(), y: Math.random() * 0.92,
        r: 0.4 + Math.random() * 1.3,
        a: 0.25 + Math.random() * 0.5,
        ph: Math.random() * Math.PI * 2,
        sp: 0.4 + Math.random() * 1.2
      });
    }
    return arr;
  }

  function padX(W) { return W * 0.12; }
  function padTop(H) { return H * 0.17; }
  function padBottom(H) { return H * 0.14; }
  function mapX(x, W) { return padX(W) + x * (W - 2 * padX(W)); }
  function mapY(y, H) { return padTop(H) + y * (H - padTop(H) - padBottom(H)); }

  function drawBackground(ctx, W, H, t) {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#080b24');
    g.addColorStop(0.5, '#0e1230');
    g.addColorStop(1, '#161d3f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    if (!BG_STARS) BG_STARS = genStars();
    for (var i = 0; i < BG_STARS.length; i++) {
      var s = BG_STARS[i];
      var tw = s.a + Math.sin(t * s.sp + s.ph) * 0.22;
      if (tw < 0) tw = 0;
      ctx.globalAlpha = tw;
      ctx.fillStyle = '#cdd8ff';
      ctx.beginPath();
      ctx.arc(s.x * W, s.y * H, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 远处地平线微光（留白）
    var hg = ctx.createLinearGradient(0, H * 0.82, 0, H);
    hg.addColorStop(0, 'rgba(40,55,110,0)');
    hg.addColorStop(1, 'rgba(70,90,160,0.18)');
    ctx.fillStyle = hg;
    ctx.fillRect(0, H * 0.82, W, H * 0.18);
  }

  function starScreen(game, W, H) {
    return game.state.order.map(function (s) {
      return { order: s.order, x: mapX(s.x, W), y: mapY(s.y, H), connected: s.connected, shake: s.shake };
    });
  }

  function draw(ctx, game, W, H, t) {
    var S = game.state;
    drawBackground(ctx, W, H, t);

    if (S.phase === 'menu' || S.order.length === 0) return;

    var pts = starScreen(game, W, H);
    var byOrder = [];
    pts.forEach(function (p) { byOrder[p.order] = p; });
    var connectedCount = S.order.filter(function (s) { return s.connected; }).length;

    // 1) 淡淡的完整轮廓（connect-the-dots 引导，降低门槛）
    ctx.save();
    ctx.setLineDash([3, 9]);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = 'rgba(170,195,255,0.14)';
    ctx.beginPath();
    for (var i = 1; i < byOrder.length; i++) {
      if (!byOrder[i]) continue;
      var a = byOrder[i], b = byOrder[i + 1];
      if (b) { ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); }
    }
    ctx.stroke();
    ctx.restore();

    // 2) 已连接的光链（发光实线）
    if (connectedCount >= 2) {
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.shadowColor = 'rgba(255,214,140,0.9)';
      ctx.shadowBlur = 16;
      ctx.strokeStyle = 'rgba(255,221,150,0.95)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      var started = false;
      for (var k = 1; k <= S.maxOrder; k++) {
        var p = byOrder[k];
        if (p && p.connected) {
          if (!started) { ctx.moveTo(p.x, p.y); started = true; }
          else ctx.lineTo(p.x, p.y);
        } else break;
      }
      ctx.stroke();
      ctx.restore();
    }

    // 3) 星点
    var baseR = Math.max(13, Math.min(W, H) * 0.022);
    for (var m = 0; m < pts.length; m++) {
      var st = pts[m];
      var dx = 0;
      if (st.shake > 0) dx = Math.sin(st.shake * 40) * 6 * st.shake;
      var cx = st.x + dx, cy = st.y;
      var isNext = (st.order === S.expected) && (S.phase === 'play');
      var glowR = st.connected ? baseR * 1.9 : baseR * (isNext ? 1.7 + Math.sin(t * 4) * 0.35 : 1.2);

      var rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, glowR);
      if (st.connected) {
        rg.addColorStop(0, 'rgba(255,236,180,1)');
        rg.addColorStop(0.4, 'rgba(255,205,120,0.85)');
        rg.addColorStop(1, 'rgba(255,200,110,0)');
      } else if (isNext) {
        rg.addColorStop(0, 'rgba(220,235,255,1)');
        rg.addColorStop(0.4, 'rgba(150,185,255,0.6)');
        rg.addColorStop(1, 'rgba(120,160,255,0)');
      } else {
        rg.addColorStop(0, 'rgba(235,242,255,0.95)');
        rg.addColorStop(0.4, 'rgba(150,170,220,0.45)');
        rg.addColorStop(1, 'rgba(120,140,200,0)');
      }
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(cx, cy, glowR, 0, Math.PI * 2);
      ctx.fill();

      // 核心点
      ctx.fillStyle = st.connected ? '#fff3d4' : (isNext ? '#eaf2ff' : '#dfe7ff');
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 0.42, 0, Math.PI * 2);
      ctx.fill();

      // 期望星：脉冲环
      if (isNext) {
        ctx.save();
        ctx.strokeStyle = 'rgba(190,215,255,' + (0.5 + Math.sin(t * 4) * 0.3) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, baseR * (1.3 + Math.sin(t * 4) * 0.18), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 编号（零门槛：永远可见顺序）
      ctx.fillStyle = st.connected ? 'rgba(255,240,200,0.9)' : 'rgba(210,225,255,0.75)';
      ctx.font = '600 ' + Math.round(baseR * 0.8) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(st.order), cx, cy - glowR - baseR * 0.5);
    }
  }

  var api = { draw: draw, mapX: mapX, mapY: mapY, starScreen: starScreen, padX: padX, padTop: padTop, padBottom: padBottom };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    global.StarLaceRender = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
