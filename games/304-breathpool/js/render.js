/* 304-breathpool · render.js —— Canvas 2D 世界层 */
(function (root) {
  'use strict';
  var G = root.SC304;
  if (!G) return;
  var K = G.K, W = G.W, H = G.H;
  var TAU = Math.PI * 2;

  var C = {
    ink0: '#0C131A', ink1: '#14212C', ink2: '#1C2E3C',
    warm: '#F0C05A', warm2: '#FFD98A', warmDeep: '#C98A3C',
    cold: '#6A8CA8', cold2: '#9FBACB',
    pad: '#27423A', padRim: '#3C6353', padVe: '#33574A',
    lampOff: '#8FA1AE', lampRim: '#B9C8D2'
  };

  var bg = null, glowSpr = null, parts = [], rings = [], texts = [];

  function mkCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
    return c;
  }

  function bakeGlow() {
    var s = 128, c = mkCanvas(s, s), x = c.getContext('2d');
    var g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,224,160,0.95)');
    g.addColorStop(0.28, 'rgba(240,192,90,0.42)');
    g.addColorStop(0.62, 'rgba(200,138,60,0.13)');
    g.addColorStop(1, 'rgba(200,138,60,0)');
    x.fillStyle = g; x.fillRect(0, 0, s, s);
    return c;
  }

  function bakeBg(st) {
    var c = mkCanvas(W, H), x = c.getContext('2d');
    var g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, C.ink1); g.addColorStop(0.42, C.ink2); g.addColorStop(1, C.ink0);
    x.fillStyle = g; x.fillRect(0, 0, W, H);

    var m = x.createRadialGradient(W / 2, H * 0.34, 0, W / 2, H * 0.34, 420);
    m.addColorStop(0, 'rgba(90,124,152,0.34)');
    m.addColorStop(0.55, 'rgba(66,96,122,0.15)');
    m.addColorStop(1, 'rgba(40,60,80,0)');
    x.fillStyle = m; x.fillRect(0, 0, W, H);

    x.lineWidth = 1;
    for (var i = 0; i < 150; i++) {
      var y = (i / 150) * H + Math.sin(i * 1.7) * 3;
      var a = 0.020 + 0.026 * Math.abs(Math.sin(i * 0.9));
      x.strokeStyle = 'rgba(190,214,232,' + a.toFixed(3) + ')';
      x.beginPath();
      for (var px = 0; px <= W; px += 24) {
        var yy = y + Math.sin(px * 0.013 + i * 0.7) * 2.2;
        if (px === 0) x.moveTo(px, yy); else x.lineTo(px, yy);
      }
      x.stroke();
    }

    for (var p = 0; p < st.pads.length; p++) {
      var pd = st.pads[p];
      x.save();
      x.translate(pd.x, pd.y); x.rotate(pd.rot);
      var pg = x.createRadialGradient(-pd.r * 0.3, -pd.r * 0.35, pd.r * 0.1, 0, 0, pd.r);
      pg.addColorStop(0, C.padVe); pg.addColorStop(1, C.pad);
      x.fillStyle = pg;
      x.beginPath(); x.arc(0, 0, pd.r, 0.34, TAU - 0.34); x.lineTo(0, 0); x.closePath(); x.fill();
      x.strokeStyle = C.padRim; x.lineWidth = 1.6; x.stroke();
      x.strokeStyle = 'rgba(120,168,148,0.20)'; x.lineWidth = 1;
      for (var v = 0; v < 7; v++) {
        var a2 = 0.5 + v * (TAU - 1.0) / 6;
        x.beginPath(); x.moveTo(0, 0);
        x.lineTo(Math.cos(a2) * pd.r * 0.86, Math.sin(a2) * pd.r * 0.86);
        x.stroke();
      }
      x.restore();
    }

    for (var k = 0; k < 3400; k++) {
      x.fillStyle = 'rgba(220,236,246,' + (0.008 + Math.random() * 0.020).toFixed(3) + ')';
      x.fillRect(Math.random() * W, Math.random() * H, 1, 1);
    }

    var vg = x.createRadialGradient(W / 2, H / 2, H * 0.32, W / 2, H / 2, H * 0.95);
    vg.addColorStop(0, 'rgba(6,10,14,0)'); vg.addColorStop(1, 'rgba(6,10,14,0.62)');
    x.fillStyle = vg; x.fillRect(0, 0, W, H);
    return c;
  }

  function reset() { parts.length = 0; rings.length = 0; texts.length = 0; bg = null; if (!glowSpr) glowSpr = bakeGlow(); }
  function invalidate() { bg = null; }

  function spark(x, y, n, warm, spd) {
    for (var i = 0; i < n && parts.length < 260; i++) {
      var a = Math.random() * TAU, s = (spd || 46) * (0.4 + Math.random());
      parts.push({
        x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 12,
        life: 0.5 + Math.random() * 0.6, t: 0, warm: warm, r: 1 + Math.random() * 1.8
      });
    }
  }

  function consume(st) {
    for (var i = 0; i < st.events.length; i++) {
      var e = st.events[i];
      if (e.type === 'hit') {
        var big = Math.abs(e.delta) > 0.14;
        spark(e.x, e.y - 6, big ? 7 : 3, e.delta > 0, 40 + Math.abs(e.delta) * 130);
        if (big) texts.push({ x: e.x, y: e.y - 26, t: 0, life: 0.85, warm: e.delta > 0, s: (e.delta > 0 ? '+' : '') + e.delta.toFixed(2) });
      } else if (e.type === 'lit') {
        spark(e.x, e.y, 22, true, 96);
        rings.push({ x: e.x, y: e.y, t: 0, life: 0.9 });
      } else if (e.type === 'wave') {
        rings.push({ x: e.x, y: e.y, t: 0, life: 0.55, small: true });
      }
    }
    st.events.length = 0;
  }

  function drawWave(x, w) {
    var amp = G.ampAt(w.r);
    if (amp <= 0.001 || w.r <= 2) return;
    var seg = K.SEG, step = TAU / seg;
    var a0 = 0.32 * amp, lw = 3 + 9 * amp;
    x.save();
    x.lineCap = 'butt';
    for (var layer = 0; layer < 2; layer++) {
      var rr = w.r - layer * 13;
      if (rr <= 2) continue;
      x.lineWidth = layer ? lw * 0.45 : lw;
      x.strokeStyle = 'rgba(206,226,240,' + (layer ? a0 * 0.42 : a0).toFixed(3) + ')';
      var k = 0;
      while (k < seg) {
        if (w.mask[k]) { k++; continue; }
        var kk = k;
        while (kk < seg && !w.mask[kk]) kk++;
        x.beginPath();
        x.arc(w.x, w.y, rr, k * step, kk * step);
        x.stroke();
        k = kk;
      }
    }
    x.restore();
  }

  function drawLamp(x, st, l, now) {
    var ph = G.phaseAt(l, now);
    var cs = Math.cos(TAU * ph);
    var y = l.y + Math.sin(TAU * ph) * K.BOB_A;

    if (!l.lit && cs > 0) {
      var gr = K.LAMP_R + 30 + 16 * cs;
      x.globalAlpha = Math.min(0.62, cs * 0.70) * 0.55;
      x.drawImage(glowSpr, l.x - gr, y - gr, gr * 2, gr * 2);
      x.globalAlpha = 1;
    }

    if (l.lit) {
      var gr2 = K.LAMP_R + 46;
      x.globalAlpha = 0.85;
      x.drawImage(glowSpr, l.x - gr2, y - gr2, gr2 * 2, gr2 * 2);
      x.globalAlpha = 1;
      x.fillStyle = C.warm2;
      x.beginPath(); x.arc(l.x, y, K.LAMP_R * 0.86, 0, TAU); x.fill();
      x.strokeStyle = C.warmDeep; x.lineWidth = 2;
      x.beginPath(); x.arc(l.x, y, K.LAMP_R * 0.86, 0, TAU); x.stroke();
      x.strokeStyle = 'rgba(255,236,190,0.75)'; x.lineWidth = 1.6;
      for (var q = 0; q < 6; q++) {
        var aa = q * TAU / 6 + now * 0.25;
        x.beginPath(); x.ellipse(l.x, y, K.LAMP_R * 1.5, K.LAMP_R * 0.62, aa, 0, TAU); x.stroke();
      }
    } else {
      var lg = x.createLinearGradient(l.x, y - K.LAMP_R, l.x, y + K.LAMP_R);
      lg.addColorStop(0, C.lampRim); lg.addColorStop(1, C.lampOff);
      x.fillStyle = lg;
      x.beginPath(); x.ellipse(l.x, y, K.LAMP_R * 0.92, K.LAMP_R, 0, 0, TAU); x.fill();
      x.strokeStyle = 'rgba(232,240,246,0.55)'; x.lineWidth = 1.4;
      x.beginPath(); x.ellipse(l.x, y, K.LAMP_R * 0.92, K.LAMP_R, 0, 0, TAU); x.stroke();
      var wf = Math.max(0, l.e);
      if (wf > 0.02) {
        var cr = K.LAMP_R * (0.35 + 0.55 * wf);
        x.globalAlpha = 0.35 + 0.6 * wf;
        x.drawImage(glowSpr, l.x - cr, y - cr, cr * 2, cr * 2);
        x.globalAlpha = 1;
      }
    }

    if (!l.lit) {
      var rr = K.LAMP_R + 8;
      x.lineWidth = 3.2;
      x.strokeStyle = 'rgba(200,216,228,0.20)';
      x.beginPath(); x.arc(l.x, y, rr, 0, TAU); x.stroke();
      if (l.e > 0.001) {
        x.strokeStyle = C.warm;
        x.beginPath(); x.arc(l.x, y, rr, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, l.e)); x.stroke();
      } else if (l.e < -0.001) {
        x.strokeStyle = C.cold;
        x.beginPath(); x.arc(l.x, y, rr, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, -l.e)); x.stroke();
      }
      if (cs > 0.42) {
        var al = (cs - 0.42) / 0.58;
        x.globalAlpha = 0.30 + 0.55 * al;
        x.strokeStyle = C.warm; x.lineWidth = 2.2;
        var ay = y - K.LAMP_R - 15;
        x.beginPath(); x.moveTo(l.x - 6, ay + 6); x.lineTo(l.x, ay); x.lineTo(l.x + 6, ay + 6); x.stroke();
        x.globalAlpha = 1;
      }
    }
  }

  function drawPredict(x, st) {
    var from = Math.max(0, st.waves.length - 2);
    for (var i = from; i < st.waves.length; i++) {
      var w = st.waves[i];
      for (var j = 0; j < st.lamps.length; j++) {
        var l = st.lamps[j];
        if (l.lit || w.hit[l.id]) continue;
        var dx = l.x - w.x, dy = l.y - w.y;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d > K.R_MAX) continue;
        if (G.occluded(st, w.x, w.y, l.x, l.y)) continue;
        var amp = G.ampAt(d);
        var cs = Math.cos(TAU * G.phaseAt(l, w.t0 + d / K.WAVE_C));
        var mag = Math.abs(cs) * amp;
        if (mag < 0.10) continue;
        var up = cs > 0;
        var y = l.y + Math.sin(TAU * G.phaseAt(l, st.t)) * K.BOB_A;
        var py = up ? (y - K.LAMP_R - 25) : (y + K.LAMP_R + 20);
        x.globalAlpha = Math.min(0.85, 0.25 + mag * 1.5);
        x.fillStyle = up ? C.warm : C.cold;
        x.beginPath(); x.arc(l.x, py, 2.4 + mag * 3.4, 0, TAU); x.fill();
        x.globalAlpha = 1;
      }
    }
  }

  function drawCursor(x, st, now) {
    var cx = st.cursor.x, cy = st.cursor.y;
    x.save();
    x.setLineDash([5, 7]);
    x.strokeStyle = 'rgba(200,220,236,0.16)'; x.lineWidth = 1.2;
    x.beginPath(); x.arc(cx, cy, K.R_RAMP, 0, TAU); x.stroke();
    x.strokeStyle = 'rgba(200,220,236,0.07)';
    x.beginPath(); x.arc(cx, cy, K.R_MAX, 0, TAU); x.stroke();
    x.restore();
    var pr = 8 + Math.sin(now * 2.2) * 1.6;
    x.strokeStyle = 'rgba(226,238,246,0.62)'; x.lineWidth = 1.6;
    x.beginPath(); x.arc(cx, cy, pr, 0, TAU); x.stroke();
    x.fillStyle = 'rgba(226,238,246,0.30)';
    x.beginPath(); x.arc(cx, cy, 2.6, 0, TAU); x.fill();
  }

  function draw(ctx, st, dt) {
    if (!bg) bg = bakeBg(st);
    if (!glowSpr) glowSpr = bakeGlow();
    consume(st);

    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(bg, 0, 0);

    var i;
    for (i = 0; i < st.waves.length; i++) drawWave(ctx, st.waves[i]);

    for (i = rings.length - 1; i >= 0; i--) {
      var rg = rings[i]; rg.t += dt;
      if (rg.t >= rg.life) { rings.splice(i, 1); continue; }
      var u = rg.t / rg.life;
      var rad = (rg.small ? 26 : 60) * (0.25 + u * (rg.small ? 1.0 : 2.1));
      ctx.globalAlpha = (1 - u) * (rg.small ? 0.35 : 0.7);
      ctx.strokeStyle = rg.small ? 'rgba(214,232,244,0.9)' : C.warm2;
      ctx.lineWidth = rg.small ? 2 : 3 * (1 - u) + 0.6;
      ctx.beginPath(); ctx.arc(rg.x, rg.y, rad, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1;
    }

    drawPredict(ctx, st);
    for (i = 0; i < st.lamps.length; i++) drawLamp(ctx, st, st.lamps[i], st.t);

    for (i = parts.length - 1; i >= 0; i--) {
      var p = parts[i]; p.t += dt;
      if (p.t >= p.life) { parts.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 26 * dt; p.vx *= 0.97; p.vy *= 0.97;
      var a = 1 - p.t / p.life;
      ctx.globalAlpha = a * 0.9;
      ctx.fillStyle = p.warm ? C.warm2 : C.cold2;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.4 + a * 0.8), 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.textAlign = 'center';
    ctx.font = '600 13px ui-sans-serif, system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
    for (i = texts.length - 1; i >= 0; i--) {
      var tx = texts[i]; tx.t += dt; tx.y -= 22 * dt;
      if (tx.t >= tx.life) { texts.splice(i, 1); continue; }
      ctx.globalAlpha = (1 - tx.t / tx.life) * 0.95;
      ctx.fillStyle = tx.warm ? C.warm2 : C.cold2;
      ctx.fillText(tx.s, tx.x, tx.y);
    }
    ctx.globalAlpha = 1;

    if (!st.over) drawCursor(ctx, st, st.t);
  }

  root.SCR = { draw: draw, reset: reset, invalidate: invalidate, C: C };
})(typeof window !== 'undefined' ? window : this);
