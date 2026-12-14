/*
 * 流光推台 · 推石成光  —  render.js
 * 纯 Canvas 渲染层（只读 game 状态，不写逻辑）。
 * 负责：峡谷暖光背景、推台与谷底辉光、光石与落崖粒子、HUD、菜单。
 */
(function (global) {
  'use strict';

  function createRender(canvas) {
    var ctx = canvas.getContext('2d');
    var DPR = 1, W = 0, H = 0;
    var tokens = {};     // id -> 视觉光石 {x,y,tx,ty,hue,r,phase,vx,vy,alpha}
    var particles = [];
    var ripples = [];
    var levelFlash = 0;
    var stars = [];

    function resize() {
      DPR = Math.min(2, (global.devicePixelRatio || 1));
      W = canvas.clientWidth || canvas.width || 360;
      H = canvas.clientHeight || canvas.height || 640;
      canvas.width = Math.round(W * DPR);
      canvas.height = Math.round(H * DPR);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      if (stars.length === 0) {
        for (var i = 0; i < 60; i++) stars.push({ x: Math.random(), y: Math.random() * 0.5, r: Math.random() * 1.2 + 0.3, p: Math.random() * 6.28 });
      }
    }

    function layout(state) {
      var marginX = Math.max(16, W * 0.06);
      var cols = state.cols;
      var laneW = (W - marginX * 2) / cols;
      var topY = H * 0.30;
      var ledgeY = H * 0.74;
      var depth = state.depth;
      var rowGap = (ledgeY - topY) / (depth - 1);
      var r = Math.min(laneW * 0.34, rowGap * 0.40, 30);
      return {
        marginX: marginX, laneW: laneW, topY: topY, ledgeY: ledgeY, rowGap: rowGap, r: r,
        colX: function (c) { return marginX + laneW * (c + 0.5); },
        rowY: function (rrow) { return ledgeY - rowGap * rrow - (r + 8); }
      };
    }

    function sync(state) {
      var L = layout(state);
      var present = {};
      var i, t, v;
      for (i = 0; i < state.tokens.length; i++) {
        t = state.tokens[i];
        present[t.id] = true;
        v = tokens[t.id];
        if (!v) { v = { x: L.colX(t.col), y: L.rowY(t.row) - 26, hue: t.hue, r: L.r, phase: 'idle', vx: 0, vy: 0, alpha: 1 }; tokens[t.id] = v; }
        v.tx = L.colX(t.col); v.ty = L.rowY(t.row); v.hue = t.hue; v.r = L.r;
      }
      for (var id in tokens) {
        if (!tokens.hasOwnProperty(id)) continue;
        v = tokens[id];
        if (!present[id] && v.phase === 'idle') { v.phase = 'fall'; v.vy = 0.2; }
      }
      return L;
    }

    function onCollect(evt, state) {
      var L = layout(state);
      var v = tokens[evt.id];
      if (!v) { v = { x: L.colX(evt.col), y: L.rowY(0), hue: evt.hue, r: L.r, phase: 'fall', vx: 0, vy: 0.2, alpha: 1 }; tokens[evt.id] = v; }
      v.phase = 'fall'; v.vy = 0.15; v.hue = evt.hue;
      var px = v.x, py = v.y;
      for (var i = 0; i < 14; i++) {
        var a = Math.random() * Math.PI * 2, sp = 0.6 + Math.random() * 2.2;
        particles.push({ x: px, y: py, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.6, life: 1, hue: evt.hue });
      }
      ripples.push({ x: px, y: L.ledgeY + 14, r: 4, life: 1, hue: evt.hue });
    }

    function onLevel() { levelFlash = 1; }

    function update(dt, state) {
      var L = layout(state);
      var id, v;
      for (id in tokens) {
        if (!tokens.hasOwnProperty(id)) continue;
        v = tokens[id];
        if (v.phase === 'idle') {
          var k = Math.min(1, dt / 90);
          v.x += (v.tx - v.x) * k;
          v.y += (v.ty - v.y) * k;
        } else {
          v.vy += dt * 0.004;
          v.y += v.vy * dt * 0.5 + 1.4;
          v.alpha -= dt / 720;
          if (v.alpha <= 0) delete tokens[id];
        }
      }
      for (var i = particles.length - 1; i >= 0; i--) {
        var p = particles[i];
        p.x += p.vx; p.y += p.vy; p.vy += 0.04; p.life -= dt / 650;
        if (p.life <= 0) particles.splice(i, 1);
      }
      for (var j = ripples.length - 1; j >= 0; j--) {
        var rp = ripples[j]; rp.r += dt * 0.06; rp.life -= dt / 900;
        if (rp.life <= 0) ripples.splice(j, 1);
      }
      if (levelFlash > 0) levelFlash = Math.max(0, levelFlash - dt / 600);
    }

    function drawBg(state, L) {
      var b = Math.min(1, (state.level - 1) / 9);
      var g = ctx.createLinearGradient(0, 0, 0, L.ledgeY);
      g.addColorStop(0, 'hsl(245,45%,' + (9 + b * 10) + '%)');
      g.addColorStop(1, 'hsl(' + (28 + b * 8) + ',55%,' + (20 + b * 16) + '%)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, L.ledgeY + 2);
      var starA = Math.max(0, 0.5 - b * 0.5);
      if (starA > 0.02) {
        ctx.fillStyle = 'rgba(255,255,255,' + starA + ')';
        for (var i = 0; i < stars.length; i++) {
          var s = stars[i];
          var tw = 0.6 + 0.4 * Math.sin(state.clock / 600 + s.p);
          ctx.globalAlpha = starA * tw;
          ctx.beginPath(); ctx.arc(s.x * W, s.y * L.ledgeY, s.r, 0, 7); ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      var bands = 6;
      var top = L.topY * 0.15;
      for (var k = 0; k < bands; k++) {
        var y0 = top + (L.ledgeY - top) * (k / bands);
        var y1 = top + (L.ledgeY - top) * ((k + 1) / bands);
        var hue = 22 + (k % 2) * 6;
        var light = 13 + k * 2 + b * 6;
        ctx.fillStyle = 'hsl(' + hue + ',38%,' + light + '%)';
        ctx.fillRect(0, y0, W, y1 - y0 + 1);
      }
    }

    function drawLedge(L) {
      ctx.fillStyle = 'hsl(28,30%,40%)';
      ctx.fillRect(0, L.ledgeY, W, 16);
      ctx.fillStyle = 'rgba(255,230,190,0.28)';
      ctx.fillRect(0, L.ledgeY, W, 3);
    }

    function drawValley(state, L) {
      var b = Math.min(1, (state.level - 1) / 9);
      var g = ctx.createLinearGradient(0, L.ledgeY + 16, 0, H);
      g.addColorStop(0, 'hsl(35,60%,' + (18 + b * 14) + '%)');
      g.addColorStop(0.5, 'hsl(200,45%,' + (10 + b * 10) + '%)');
      g.addColorStop(1, 'hsl(250,40%,' + (6 + b * 8) + '%)');
      ctx.fillStyle = g; ctx.fillRect(0, L.ledgeY + 16, W, H - (L.ledgeY + 16));
      var rg = ctx.createRadialGradient(W / 2, H * 0.93, 8, W / 2, H * 0.93, W * 0.55);
      rg.addColorStop(0, 'rgba(255,220,150,' + (0.16 + b * 0.22) + ')');
      rg.addColorStop(1, 'rgba(255,220,150,0)');
      ctx.fillStyle = rg; ctx.fillRect(0, L.ledgeY + 16, W, H - (L.ledgeY + 16));
    }

    function drawToken(v) {
      if (v.alpha <= 0) return;
      ctx.globalAlpha = Math.max(0, v.alpha);
      var r = v.r;
      var gg = ctx.createRadialGradient(v.x, v.y, r * 0.2, v.x, v.y, r * 1.9);
      gg.addColorStop(0, 'hsla(' + v.hue + ',85%,70%,0.9)');
      gg.addColorStop(1, 'hsla(' + v.hue + ',85%,60%,0)');
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(v.x, v.y, r * 1.9, 0, 7); ctx.fill();
      var bg = ctx.createRadialGradient(v.x - r * 0.3, v.y - r * 0.3, r * 0.2, v.x, v.y, r);
      bg.addColorStop(0, 'hsl(' + v.hue + ',90%,82%)');
      bg.addColorStop(1, 'hsl(' + v.hue + ',80%,55%)');
      ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(v.x, v.y, r, 0, 7); ctx.fill();
      ctx.globalAlpha = 1;
    }

    function drawHUD(state, L) {
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255,250,235,0.95)';
      ctx.font = '700 ' + Math.round(L.r * 1.05) + 'px system-ui,Segoe UI,Roboto,sans-serif';
      ctx.fillText('光量 ' + state.score, L.marginX, 14);
      ctx.font = '600 ' + Math.round(L.r * 0.62) + 'px system-ui,Segoe UI,Roboto,sans-serif';
      ctx.fillStyle = 'rgba(255,235,200,0.8)';
      ctx.fillText('最佳 ' + state.best, L.marginX, 14 + L.r * 1.15);
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255,250,235,0.92)';
      ctx.font = '700 ' + Math.round(L.r * 0.82) + 'px system-ui,Segoe UI,Roboto,sans-serif';
      ctx.fillText('第 ' + state.level + ' 谷', W - L.marginX, 14);
      var comboText = state.combo > 1 ? ('连击 ×' + state.mult + '  (' + state.combo + ')') : '';
      ctx.fillStyle = state.combo > 1 ? 'hsl(' + (48 - Math.min(40, state.combo)) + ',90%,72%)' : 'rgba(255,235,200,0.6)';
      ctx.font = '600 ' + Math.round(L.r * 0.7) + 'px system-ui,Segoe UI,Roboto,sans-serif';
      ctx.fillText(comboText, W - L.marginX, 14 + L.r * 1.0);

      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,245,225,0.5)';
      ctx.font = '500 ' + Math.round(L.r * 0.5) + 'px system-ui,Segoe UI,Roboto,sans-serif';
      ctx.fillText('点一列落下光石 · 推台把它们推下崖，收集光、连成旋律', W / 2, H - 18);
    }

    function drawMenu(state, L) {
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,250,235,0.96)';
      ctx.font = '800 ' + Math.round(Math.min(W * 0.12, 52)) + 'px system-ui,Segoe UI,Roboto,sans-serif';
      ctx.fillText('流光推台', W / 2, H * 0.34);
      ctx.fillStyle = 'rgba(255,238,205,0.78)';
      ctx.font = '500 ' + Math.round(Math.min(W * 0.045, 19)) + 'px system-ui,Segoe UI,Roboto,sans-serif';
      ctx.fillText('点一列，把发光石推下崖', W / 2, H * 0.34 + 60);
      ctx.fillText('收集光、连成一段旋律', W / 2, H * 0.34 + 86);
      ctx.fillStyle = 'rgba(255,250,235,' + (0.55 + 0.35 * Math.sin(state.clock / 360)) + ')';
      ctx.font = '700 ' + Math.round(Math.min(W * 0.05, 22)) + 'px system-ui,Segoe UI,Roboto,sans-serif';
      ctx.fillText('点击 / 按任意键  开始', W / 2, H * 0.62);
      ctx.fillStyle = 'rgba(255,245,225,0.5)';
      ctx.font = '500 ' + Math.round(Math.min(W * 0.038, 15)) + 'px system-ui,Segoe UI,Roboto,sans-serif';
      ctx.fillText('无倒计时 · 无惩罚 · 随时重来', W / 2, H * 0.62 + 34);
    }

    function draw(state) {
      var L = layout(state);
      drawBg(state, L);
      drawLedge(L);
      drawValley(state, L);

      if (state.phase === 'play') {
        var cx = L.colX(state.cursor);
        ctx.globalAlpha = 0.18 + 0.12 * Math.sin(state.clock / 200);
        ctx.fillStyle = 'rgba(255,240,200,0.16)';
        ctx.fillRect(cx - L.laneW / 2 + 3, L.topY - 26, L.laneW - 6, L.ledgeY - L.topY + 20);
        ctx.globalAlpha = 1;
      }

      for (var id in tokens) {
        if (tokens.hasOwnProperty(id)) drawToken(tokens[id]);
      }
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = 'hsl(' + p.hue + ',80%,65%)';
        ctx.beginPath(); ctx.arc(p.x, p.y, 2.2 * p.life + 0.6, 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;
      for (var j = 0; j < ripples.length; j++) {
        var rp = ripples[j];
        ctx.globalAlpha = Math.max(0, rp.life) * 0.5;
        ctx.strokeStyle = 'hsl(' + rp.hue + ',80%,72%)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(rp.x, rp.y, rp.r, 0, 7); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (levelFlash > 0) {
        ctx.globalAlpha = levelFlash * 0.22;
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1;
      }
      if (state.phase === 'play') drawHUD(state, L);
      else drawMenu(state, L);
    }

    function pointerToCol(px, state) {
      var L = layout(state);
      var c = Math.floor((px - L.marginX) / L.laneW);
      if (c < 0) c = 0; if (c >= state.cols) c = state.cols - 1;
      return c;
    }

    resize();

    return {
      resize: resize, draw: draw, update: update, sync: sync,
      onCollect: onCollect, onLevel: onLevel, pointerToCol: pointerToCol
    };
  }

  var mod = { createRender: createRender };
  if (typeof module !== 'undefined' && module.exports) module.exports = mod;
  else global.GlowPusherRender = mod;
})(typeof window !== 'undefined' ? window : globalThis);
