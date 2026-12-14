/* 滚墨 · 渲染层 —— 只读 state，不改 state；消费 state.events 生成粒子/飘字/墨迹
 * 世界用 Canvas 画（宣纸/齿轮/墨滴/笔/墨迹），HUD 交给 DOM。
 */
(function (g) {
  'use strict';

  var K = g.InkGame.K;
  var W = K.W, H = K.H;

  function hexA(hex, a) {
    var n = parseInt(hex.replace('#', ''), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function rnd(seed) {
    var a = seed | 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function rr(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  function createRenderer(canvas) {
    var eff = Math.min(Math.max(g.devicePixelRatio || 1, 1), 2);
    canvas.width = Math.round(W * eff);
    canvas.height = Math.round(H * eff);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    var ctx = canvas.getContext('2d');
    ctx.setTransform(eff, 0, 0, eff, 0, 0);

    // 宣纸层：纤维纹理一次性烘焙，之后墨迹累加在这上面
    var paper = document.createElement('canvas');
    paper.width = Math.round(W * eff);
    paper.height = Math.round(H * eff);
    var pctx = paper.getContext('2d');
    pctx.setTransform(eff, 0, 0, eff, 0, 0);

    var ripples = [], parts = [], floats = [];
    var R = {
      ctx: ctx,
      paper: paper,
      resetPaper: function () { pctx.setTransform(eff, 0, 0, eff, 0, 0); bakePaper(pctx); clearFx(); },
      snapshot: function () { return paper.toDataURL('image/png'); },
      consume: consume,
      draw: draw,
      busy: function () { return ripples.length + parts.length + floats.length; }
    };

    function clearFx() { ripples.length = 0; parts.length = 0; floats.length = 0; }

    // —— 事件消费 ——
    function consume(evs, st) {
      for (var i = 0; i < evs.length; i++) {
        var e = evs[i];
        switch (e.type) {
          case 'catch': onCatch(e); break;
          case 'wash': onWash(e); break;
          case 'miss': onMiss(e); break;
          case 'splat': onSplat(e); break;
          case 'end': stampSeal(st); break;
        }
      }
    }

    function onCatch(e) {
      var hex = g.InkGame.shade(e.color).color;
      ripples.push({ x: e.x, y: K.LINE_Y - 4, r: 8, mr: 44, life: 0.5, tot: 0.5, col: hex, w: 2.4 });
      floats.push({
        x: e.x, y: K.LINE_Y - 46, life: 0.75, tot: 0.75,
        text: '+' + e.chain, size: 19, col: hex
      });
      g.InkAudio.catchNote(e.chain, e.color);
    }

    function onWash(e) {
      var hex = g.InkGame.shade(e.color).color;
      ripples.push({ x: e.x, y: K.LINE_Y - 4, r: 10, mr: 68, life: 0.75, tot: 0.75, col: '#6d7f86', w: 3 });
      ripples.push({ x: e.x, y: K.LINE_Y - 4, r: 4, mr: 40, life: 0.55, tot: 0.55, col: hex, w: 2 });
      if (e.lost > 0) {
        floats.push({ x: e.x, y: K.LINE_Y - 54, life: 0.95, tot: 0.95, text: '洗笔', size: 22, col: '#6d7f86' });
      }
      g.InkAudio.wash();
    }

    function onMiss(e) {
      var hex = g.InkGame.shade(e.color).color;
      bakeDot(pctx, e.x + (Math.random() - 0.5) * 8, K.LINE_Y - 6 - Math.random() * 6,
        2 + Math.random() * 3, hex, 0.10 + Math.random() * 0.06);
      g.InkAudio.miss();
    }

    function onSplat(e) {
      var hex = g.InkGame.shade(e.color).color;
      drawSplat(pctx, e, hex);
      ripples.push({ x: e.x, y: e.y, r: e.r * 0.4, mr: e.r * 1.9, life: 0.6, tot: 0.6, col: hex, w: 2 });
      var n = 16 + Math.min(e.chain, 10);
      for (var i = 0; i < n; i++) {
        var a = Math.random() * 6.2832;
        var sp = 40 + Math.random() * 150 * (0.5 + Math.min(e.chain, 10) / 10);
        parts.push({
          x: e.x, y: e.y,
          vx: Math.cos(a) * sp * 1.5, vy: Math.sin(a) * sp * 0.9 - 20,
          r: 1 + Math.random() * 2.6, col: hex,
          life: 0.35 + Math.random() * 0.35, tot: 0.7, settle: true
        });
      }
      floats.push({
        x: e.x, y: e.y - e.r * 0.6, life: 1.1, tot: 1.1,
        text: '+' + e.gain, size: 24 + Math.min(e.chain, 8), col: hex
      });
      g.InkAudio.splat(e.chain);
    }

    function stampSeal(st) {
      var x = W - 62, y = 566, s = 30;
      pctx.save();
      pctx.globalAlpha = 0.86;
      pctx.fillStyle = '#a8382c';
      rr(pctx, x - s / 2, y - s / 2, s, s, 4); pctx.fill();
      pctx.globalAlpha = 1;
      pctx.fillStyle = 'rgba(245,240,229,0.92)';
      pctx.font = '600 19px "Songti SC","STSong","SimSun",serif';
      pctx.textAlign = 'center';
      pctx.textBaseline = 'middle';
      pctx.fillText('墨', x, y + 1);
      pctx.restore();
    }

    // —— 每帧绘制 ——
    function draw(st, dt) {
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(paper, 0, 0, W, H);

      drawGears(st);
      drawDrops(st);
      drawFx(dt);
      drawInkstone(st);
      drawBrush(st);
      drawFloats(dt);
      return R;
    }

    function drawGears(st) {
      for (var i = 0; i < st.gears.length; i++) {
        var gr = st.gears[i];
        ctx.save();
        ctx.translate(gr.x, gr.y);

        // 轮盘 + 齿
        ctx.save();
        ctx.rotate(gr.dir * (st.turn + gr.offset) * Math.PI / 180);
        ctx.fillStyle = 'rgba(60,56,49,0.42)';
        for (var t = 0; t < 12; t++) {
          ctx.save();
          ctx.rotate(t / 12 * 6.2832);
          ctx.beginPath();
          ctx.moveTo(-6, -gr.r - 1); ctx.lineTo(6, -gr.r - 1);
          ctx.lineTo(3.4, -gr.r - 9); ctx.lineTo(-3.4, -gr.r - 9);
          ctx.closePath(); ctx.fill();
          ctx.restore();
        }
        ctx.strokeStyle = 'rgba(60,56,49,0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, gr.r, 0, 6.2832); ctx.stroke();
        ctx.restore();

        // 轮心
        ctx.fillStyle = 'rgba(60,56,49,0.14)';
        ctx.beginPath(); ctx.arc(0, 0, 11, 0, 6.2832); ctx.fill();
        ctx.strokeStyle = 'rgba(60,56,49,0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(0, 0, 11, 0, 6.2832); ctx.stroke();

        // 三枚墨腔（相位绝对定位，不随轮体旋转叠加）
        for (var k = 0; k < 3; k++) {
          var ch = gr.chambers[k];
          var p = (st.turn + gr.offset + k * 120) * Math.PI / 180;
          var ca = gr.dir * p;
          var cx = Math.cos(ca) * 32, cy = Math.sin(ca) * 32;
          var col = g.InkGame.shade(ch.color).color;
          ctx.fillStyle = 'rgba(247,243,235,0.92)';
          ctx.beginPath(); ctx.arc(cx, cy, 14.5, 0, 6.2832); ctx.fill();
          ctx.strokeStyle = 'rgba(60,56,49,0.38)';
          ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.arc(cx, cy, 14.5, 0, 6.2832); ctx.stroke();
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.arc(cx, cy, 10, 0, 6.2832); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.18)';
          ctx.beginPath(); ctx.arc(cx - 3, cy - 3.4, 3.2, 0, 6.2832); ctx.fill();
        }
        ctx.restore();
      }
    }

    function drawDrops(st) {
      for (var i = 0; i < st.drops.length; i++) {
        var d = st.drops[i];
        var col = g.InkGame.shade(d.color).color;
        var tail = 26;
        var gd = ctx.createLinearGradient(0, d.y - tail, 0, d.y + 8);
        gd.addColorStop(0, hexA(col, 0));
        gd.addColorStop(1, hexA(col, 0.34));
        ctx.fillStyle = gd;
        ctx.beginPath();
        ctx.moveTo(d.x - 2.2, d.y - tail);
        ctx.quadraticCurveTo(d.x - 8, d.y - 6, d.x - 8.5, d.y - 1);
        ctx.quadraticCurveTo(d.x, d.y + 8, d.x + 8.5, d.y - 1);
        ctx.quadraticCurveTo(d.x + 8, d.y - 6, d.x + 2.2, d.y - tail);
        ctx.closePath(); ctx.fill();

        ctx.fillStyle = col;
        ctx.beginPath(); ctx.ellipse(d.x, d.y, 8.6, 10.6, 0, 0, 6.2832); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.beginPath(); ctx.ellipse(d.x - 2.8, d.y - 3.8, 2.7, 3.3, 0, 0, 6.2832); ctx.fill();
      }
    }

    function drawInkstone(st) {
      var y = K.LINE_Y;
      ctx.save();
      ctx.strokeStyle = 'rgba(60,56,49,0.30)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(26, y);
      for (var x = 26; x <= W - 26; x += 8) {
        ctx.lineTo(x, y + Math.sin(x * 0.045) * 1.1);
      }
      ctx.stroke();
      var gd = ctx.createLinearGradient(0, y, 0, y + 30);
      gd.addColorStop(0, 'rgba(60,56,49,0.10)');
      gd.addColorStop(1, 'rgba(60,56,49,0)');
      ctx.fillStyle = gd;
      ctx.fillRect(26, y, W - 52, 30);

      // 落点标记：让「会飘的墨」可读 —— 越近越实，玩家据此决定站哪儿
      for (var i = 0; i < st.drops.length; i++) {
        var d = st.drops[i];
        var p = 1 - Math.max(0, Math.min(1, (K.LINE_Y - d.y) / (K.LINE_Y - K.SPAWN_Y)));
        var hex = g.InkGame.shade(d.color).color;
        ctx.globalAlpha = 0.16 + p * 0.5;
        ctx.strokeStyle = hex;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(d.landX - 11, y + 9 + Math.sin(d.landX * 0.045) * 1.1);
        ctx.lineTo(d.landX + 11, y + 9 + Math.sin(d.landX * 0.045) * 1.1);
        ctx.stroke();
        ctx.globalAlpha = 0.10 + p * 0.38;
        ctx.beginPath();
        ctx.arc(d.landX, y + 9, 3 + p * 3, 0, 6.2832);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawBrush(st) {
      var b = st.brush, x = b.x, y = K.LINE_Y;
      var chain = st.chain;
      var col = st.chainColor ? g.InkGame.shade(st.chainColor).color : 'rgba(150,144,132,0.72)';

      ctx.save();
      // 笔杆
      ctx.fillStyle = '#c3ab7c';
      rr(ctx, x - 4.5, y - 96, 9, 72, 4); ctx.fill();
      ctx.strokeStyle = 'rgba(72,62,46,0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(x - 2.6, y - 94, 1.8, 68);
      // 笔箍
      ctx.fillStyle = '#7d7364';
      rr(ctx, x - 6.5, y - 26, 13, 10, 2.5); ctx.fill();
      // 笔头（随串长变粗变长）
      var hw = 5.4 + Math.min(chain, 12) * 0.62;
      var len = 22 + Math.min(chain, 12) * 1.2;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(x - hw, y - len);
      ctx.quadraticCurveTo(x - hw * 0.92, y - len * 0.34, x, y + 3);
      ctx.quadraticCurveTo(x + hw * 0.92, y - len * 0.34, x + hw, y - len);
      ctx.closePath(); ctx.fill();
      // 悬墨
      if (chain > 0) {
        var dr = 3 + Math.min(chain, 12) * 0.72;
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(x, y + 3 + dr * 0.35, dr, 0, 6.2832); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.20)';
        ctx.beginPath(); ctx.arc(x - dr * 0.32, y + 2, dr * 0.3, 0, 6.2832); ctx.fill();
      }
      ctx.restore();
    }

    function drawFx(dt) {
      var i;
      for (i = ripples.length - 1; i >= 0; i--) {
        var p = ripples[i];
        p.life -= dt;
        if (p.life <= 0) { ripples.splice(i, 1); continue; }
        var t = 1 - p.life / p.tot;
        ctx.save();
        ctx.globalAlpha = (1 - t) * 0.55;
        ctx.strokeStyle = p.col;
        ctx.lineWidth = p.w * (1 - t * 0.6);
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.r + (p.mr - p.r) * t, (p.r + (p.mr - p.r) * t) * 0.42, 0, 0, 6.2832);
        ctx.stroke();
        ctx.restore();
      }
      for (i = parts.length - 1; i >= 0; i--) {
        var q = parts[i];
        q.life -= dt;
        if (q.life <= 0) {
          if (q.settle) bakeDot(pctx, q.x, q.y, q.r, q.col, 0.30);
          parts.splice(i, 1);
          continue;
        }
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        q.vy += 260 * dt;
        q.vx *= (1 - 1.8 * dt);
        ctx.save();
        ctx.globalAlpha = Math.min(1, q.life / q.tot * 1.6) * 0.8;
        ctx.fillStyle = q.col;
        ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 6.2832); ctx.fill();
        ctx.restore();
      }
      if (ripples.length > 60) ripples.splice(0, ripples.length - 60);
      if (parts.length > 260) parts.splice(0, parts.length - 260);
    }

    function drawFloats(dt) {
      for (var i = floats.length - 1; i >= 0; i--) {
        var f = floats[i];
        f.life -= dt;
        if (f.life <= 0) { floats.splice(i, 1); continue; }
        var t = 1 - f.life / f.tot;
        ctx.save();
        ctx.globalAlpha = t < 0.2 ? t / 0.2 : (1 - (t - 0.2) / 0.8) * 0.9;
        ctx.fillStyle = f.col;
        ctx.font = '600 ' + f.size + 'px "Songti SC","STSong","SimSun",serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(f.text, f.x, f.y - 30 * t);
        ctx.restore();
      }
      if (floats.length > 30) floats.splice(0, floats.length - 30);
    }

    // —— 纸与墨 ——
    function bakeDot(c, x, y, r, hex, a) {
      c.save();
      c.globalCompositeOperation = 'multiply';
      var gd = c.createRadialGradient(x, y, 0, x, y, r * 2.2);
      gd.addColorStop(0, hexA(hex, a));
      gd.addColorStop(1, hexA(hex, 0));
      c.fillStyle = gd;
      c.beginPath(); c.arc(x, y, r * 2.2, 0, 6.2832); c.fill();
      c.restore();
    }

    function drawSplat(c, e, hex) {
      var r = rnd(((e.x * 7919 + e.y * 104729 + e.chain * 31) | 0) + 1);
      var R = e.r;
      c.save();
      c.globalCompositeOperation = 'multiply';
      c.translate(e.x, e.y);
      c.rotate(e.angle);
      var n = 10 + Math.min(e.chain, 10);
      var i, ang, dist, bx, by, br, gd;
      for (i = 0; i < n; i++) {
        ang = r() * 6.2832;
        dist = Math.pow(r(), 0.7) * R * 0.55;
        bx = Math.cos(ang) * dist * 1.55;
        by = Math.sin(ang) * dist * 0.82;
        br = R * (0.30 + r() * 0.42);
        gd = c.createRadialGradient(bx, by, 0, bx, by, br);
        gd.addColorStop(0, hexA(hex, 0.46));
        gd.addColorStop(0.55, hexA(hex, 0.24));
        gd.addColorStop(1, hexA(hex, 0));
        c.fillStyle = gd;
        c.beginPath(); c.arc(bx, by, br, 0, 6.2832); c.fill();
      }
      // 飞白
      for (i = 0; i < 7; i++) {
        var a2 = (r() - 0.5) * 1.0;
        var len = R * (0.7 + r() * 1.2);
        c.strokeStyle = hexA(hex, 0.14 + r() * 0.16);
        c.lineWidth = 0.8 + r() * 2.4;
        c.beginPath();
        c.moveTo(Math.cos(a2) * R * 0.18, Math.sin(a2) * R * 0.18);
        c.lineTo(Math.cos(a2) * len * 1.5, Math.sin(a2) * len * 0.9);
        c.stroke();
      }
      c.restore();
    }

    function bakePaper(c) {
      var r = rnd(20260902);
      c.setTransform(eff, 0, 0, eff, 0, 0);
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = '#f5f0e5';
      c.fillRect(0, 0, W, H);
      var i, x, y, rad, gd;
      for (i = 0; i < 26; i++) {
        x = r() * W; y = r() * H; rad = 60 + r() * 190;
        gd = c.createRadialGradient(x, y, 0, x, y, rad);
        gd.addColorStop(0, 'rgba(190,175,145,' + (0.012 + r() * 0.022).toFixed(4) + ')');
        gd.addColorStop(1, 'rgba(190,175,145,0)');
        c.fillStyle = gd;
        c.beginPath(); c.arc(x, y, rad, 0, 6.2832); c.fill();
      }
      for (i = 0; i < 5200; i++) {
        c.fillStyle = 'rgba(120,105,80,' + (0.02 + r() * 0.05).toFixed(3) + ')';
        c.fillRect((r() * W) | 0, (r() * H) | 0, 1, 1);
      }
      var vg = c.createRadialGradient(W / 2, H / 2, H * 0.28, W / 2, H / 2, H * 0.74);
      vg.addColorStop(0, 'rgba(120,100,70,0)');
      vg.addColorStop(1, 'rgba(120,100,70,0.13)');
      c.fillStyle = vg;
      c.fillRect(0, 0, W, H);
    }

    R.resetPaper();
    return R;
  }

  g.InkRender = { createRenderer: createRenderer };
})(typeof globalThis !== 'undefined' ? globalThis : this);
