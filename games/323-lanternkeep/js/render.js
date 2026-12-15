// render.js — 《守巷》Canvas 渲染层（夜巷中国传统色 + 灯晕烘焙）
(function (global) {
  'use strict';
  var SC = global.SC323;
  var COLS = SC.COLS, ROWS = SC.ROWS, CS = SC.CS, TIER = SC.TIER;

  function hexRgb(h) {
    h = String(h).replace('#', '');
    if (h.length === 8) h = h.slice(0, 6);
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }

  var glowCache = {};
  // 柔和光晕精灵（中心含蓄、边缘全透 —— 是「晕」不是「盘」）
  function bakeGlow(color, size) {
    var key = color + '|' + size;
    if (glowCache[key]) return glowCache[key];
    var rgb = hexRgb(color), r = rgb[0], g = rgb[1], b = rgb[2];
    var c = document.createElement('canvas');
    c.width = c.height = size;
    var x = c.getContext('2d');
    var rad = size / 2;
    var grd = x.createRadialGradient(rad, rad, 0, rad, rad, rad);
    grd.addColorStop(0, 'rgba(' + r + ',' + g + ',' + b + ',0.55)');
    grd.addColorStop(0.25, 'rgba(' + r + ',' + g + ',' + b + ',0.30)');
    grd.addColorStop(0.55, 'rgba(' + r + ',' + g + ',' + b + ',0.10)');
    grd.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
    x.fillStyle = grd;
    x.beginPath(); x.arc(rad, rad, rad, 0, Math.PI * 2); x.fill();
    glowCache[key] = c;
    return c;
  }

  var bgCache = null, lastPathKey = '';
  function bakeBg(path) {
    var W = COLS * CS, H = ROWS * CS;
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var g = c.getContext('2d');
    var grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#1b2233');
    grd.addColorStop(0.55, '#141a28');
    grd.addColorStop(1, '#0d1119');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    var pts = path.pts;
    g.lineJoin = 'round'; g.lineCap = 'round';
    function strokePath(w, col) {
      g.strokeStyle = col; g.lineWidth = w; g.beginPath();
      g.moveTo(pts[0][0] * CS, pts[0][1] * CS);
      for (var i = 1; i < pts.length; i++) g.lineTo(pts[i][0] * CS, pts[i][1] * CS);
      g.stroke();
    }
    strokePath(48, 'rgba(38,44,60,0.95)');
    strokePath(40, 'rgba(54,60,80,0.92)');
    strokePath(28, 'rgba(72,78,100,0.5)');
    strokePath(13, 'rgba(96,102,126,0.28)');
    // 出口微光
    var ex = pts[pts.length - 1], en = pts[pts.length - 2];
    var ang = Math.atan2(ex[1] - en[1], ex[0] - en[0]);
    g.save(); g.translate(ex[0] * CS, ex[1] * CS); g.rotate(ang);
    g.fillStyle = 'rgba(226,192,68,0.55)';
    g.beginPath(); g.moveTo(0, -20); g.lineTo(30, 0); g.lineTo(0, 20); g.closePath(); g.fill();
    g.restore();
    bgCache = c;
  }

  function drawLantern(ctx, tx, ty, tier, id, t) {
    var T = TIER[tier];
    var pulse = 1 + 0.10 * Math.sin(t * 2.4 + id * 1.7);
    var gs = (24 + tier * 6) * pulse;
    var sp = bakeGlow(T.color, 128);
    ctx.drawImage(sp, tx - gs, ty - gs, gs * 2, gs * 2);
    // 灯身：暗描边圆 + 亮芯 + 高光
    ctx.fillStyle = 'rgba(20,24,34,0.9)';
    ctx.beginPath(); ctx.arc(tx, ty, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = T.color;
    ctx.beginPath(); ctx.arc(tx, ty, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,248,225,0.95)';
    ctx.beginPath(); ctx.arc(tx - 1.6, ty - 1.6, 3.2, 0, Math.PI * 2); ctx.fill();
    // 阶数环
    if (tier > 1) {
      ctx.strokeStyle = 'rgba(232,176,75,0.85)';
      ctx.lineWidth = 1.6;
      for (var k = 1; k < tier; k++) { ctx.beginPath(); ctx.arc(tx, ty, 11 + k * 3.2, 0, Math.PI * 2); ctx.stroke(); }
    }
  }

  function draw(ctx, st, view) {
    var W = COLS * CS, H = ROWS * CS;
    if (!bgCache || lastPathKey !== st.seed + '_' + st.level) { bakeBg(st.path); lastPathKey = st.seed + '_' + st.level; }

    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(bgCache, 0, 0);

    // 可建造格点（淡）
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (var i = 0; i < st.cells.length; i++) {
      var c = st.cells[i];
      ctx.beginPath(); ctx.arc(c.x * CS, c.y * CS, 2.2, 0, Math.PI * 2); ctx.fill();
    }

    // 选中 / 悬停 范围预览
    var sel = view.sel;
    if (sel) {
      var tw = SC.towerAt(st, sel.cx, sel.cy);
      var r = tw ? TIER[tw.tier].range : TIER[1].range;
      var cx = (tw ? tw.x : sel.x), cy = (tw ? tw.y : sel.y);
      ctx.fillStyle = tw ? 'rgba(232,176,75,0.10)' : 'rgba(255,255,255,0.05)';
      ctx.beginPath(); ctx.arc(cx * CS, cy * CS, r * CS, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = tw ? 'rgba(232,176,75,0.55)' : 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(cx * CS, cy * CS, r * CS, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.strokeRect(sel.cx * CS + 3, sel.cy * CS + 3, CS - 6, CS - 6);
    }

    // 敌人（暗影）
    for (var e = 0; e < st.enemies.length; e++) {
      var en = st.enemies[e];
      var col = en.type === 'you' ? '#6B90B8' : en.type === 'ji' ? '#7BA063' : '#A87A96';
      var bx = en.x * CS, by = en.y * CS;
      var ang = Math.atan2(en.dy, en.dx);
      ctx.save(); ctx.translate(bx, by); ctx.rotate(ang);
      ctx.fillStyle = (en.hitFlash > 0) ? 'rgba(255,244,220,0.95)' : col;
      ctx.globalAlpha = 0.5;
      ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(-10, -5); ctx.lineTo(-10, 5); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(2, 0, en.type === 'zhong' ? 9.5 : (en.type === 'ji' ? 5 : 6.5), 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      if (en.hp < en.maxhp) {
        var bw = en.type === 'zhong' ? 22 : 16;
        ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(bx - bw / 2, by - 15, bw, 3);
        ctx.fillStyle = '#C4553B'; ctx.fillRect(bx - bw / 2, by - 15, bw * Math.max(0, en.hp / en.maxhp), 3);
      }
    }

    // 子弹（灯芒）
    for (var b = 0; b < st.bullets.length; b++) {
      var bu = st.bullets[b];
      var bc = TIER[bu.tier].color;
      ctx.drawImage(bakeGlow(bc, 32), bu.x * CS - 13, bu.y * CS - 13, 26, 26);
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(bu.x * CS, bu.y * CS, 2.2, 0, Math.PI * 2); ctx.fill();
    }

    // 灯（塔）
    for (var t = 0; t < st.towers.length; t++) {
      var tw2 = st.towers[t];
      drawLantern(ctx, tw2.x * CS, tw2.y * CS, tw2.tier, tw2.id, view.t);
    }

    // 连击
    if (st.combo >= 2) {
      var a = Math.max(0, 1 - (st.time - st.lastKill) / SC.COMBO_WINDOW);
      if (a > 0.01) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, a);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#E8B04B';
        ctx.font = 'bold 26px system-ui, sans-serif';
        ctx.fillText('连击 ×' + st.combo, W / 2, 38);
        ctx.restore();
      }
    }
  }

  global.SCRender323 = { draw: draw, resetBg: function () { bgCache = null; } };
})(typeof window !== 'undefined' ? window : globalThis);
