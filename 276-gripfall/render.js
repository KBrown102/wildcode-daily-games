/* 276-gripfall 《坠握》· render.js
 * Canvas 2D 渲染层：只读 state，不改状态；消费 state.events 生成粒子/飘字。
 * 导出 window.GripRender
 * 风格：Eastward 风叙事像素 · 夕照峡谷（深靛岩影 → 暖橙营地光）· 限色板 · 硬边
 */
(function (g) {
  'use strict';

  var C = {
    SKY_TOP: '#0E1330', SKY_MID: '#241E44', SKY_LOW: '#3B2450',
    STAR: '#C9D4F2',
    FAR: '#2A2350', MID: '#211B42',
    WALL_D: '#171A33', WALL: '#232845', WALL_L: '#2E3457', WALL_EDGE: '#3A4270',
    ROCK: '#5C6182', ROCK_L: '#7C82A6', ROCK_D: '#3E4468',
    MOSS: '#6E8F5A', MOSS_L: '#8FB173',
    WARM: '#E8A15C', WARM_L: '#FFD9A0', WARM_HOT: '#FF9E5E',
    CY: ['#6FD8E8', '#79C6F0', '#A98CE8', '#F2A0D8', '#FFD97A', '#FFF4D6', '#FFFFFF'],
    INK: '#F3E9D8', DIM: '#8E93B8',
    GRIP_HI: '#8FD9A8', GRIP_MID: '#E8C46A', GRIP_LO: '#E86A5C',
    BODY: '#F2C078', BODY_L: '#FFE0A8', OUT: '#1A1526',
    BIRD: '#F0E2C8'
  };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function create(canvas, API) {
    var ctx = canvas.getContext('2d');
    var S = API.state, CFG = API.CFG;

    var W = 0, H = 0, dpr = 1;
    var parts = [], floats = [], sparks = [];
    var trauma = 0, shakeX = 0, shakeY = 0;
    var ledgeGlow = 0, pureGlow = 0, flashT = 0, flashCol = '#FFF';
    var t = 0;

    // 远景山影（一次性生成，视差用）
    var hills = [];
    (function () {
      var r = 0;
      for (var i = 0; i < 26; i++) { r = (r * 9301 + 49297) % 233280; hills.push(r / 233280); }
    })();

    function resize() {
      dpr = Math.min(g.devicePixelRatio || 1, 2);
      var r = canvas.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width));
      H = Math.max(1, Math.round(r.height));
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
    }

    // —— 世界 → 屏幕 ——
    var scale = 1, ox = 0, oy = 0;
    function camApply() {
      var cam = S.cam;
      scale = H / cam.viewH;
      ox = W / 2 - cam.x * scale;
      oy = H / 2 + cam.y * scale;
    }
    function sx(wx) { return ox + wx * scale; }
    function sy(wy) { return oy - wy * scale; }
    function sLen(v) { return v * scale; }

    // —— 屏幕 → 世界（输入用）——
    function toWorld(px, py) {
      camApply();
      return { x: (px - ox) / scale, y: (oy - py) / scale };
    }

    // —— 事件 → 视觉 ——
    function burst(x, y, n, col, spd, kind) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2;
        var s = spd * (0.35 + Math.random() * 0.9);
        parts.push({
          x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
          life: 0, max: 0.32 + Math.random() * 0.5, col: col,
          sz: kind === 'shard' ? (2 + Math.random() * 3) : (1.5 + Math.random() * 2.5),
          kind: kind || 'spark', g: kind === 'shard' ? -520 : -110
        });
      }
    }
    function floatTxt(x, y, txt, col, big) {
      floats.push({ x: x, y: y, txt: txt, col: col, life: 0, max: 0.95, big: !!big });
    }

    function consume() {
      var ev = S.events;
      for (var i = 0; i < ev.length; i++) {
        var e = ev[i];
        switch (e.t) {
          case 'grab':
            burst(e.x, e.y, 7, e.type === 'crystal' ? C.CY[0] : C.ROCK_L, 90);
            trauma = Math.max(trauma, 0.16);
            break;
          case 'pick':
            burst(e.x, e.y, 10, C.CY[Math.min(6, e.tier)], 130);
            floatTxt(e.x, e.y, '+' + e.tier, C.CY[Math.min(6, e.tier)], false);
            break;
          case 'merge':
            // 合成在背包里发生，视觉上给屏幕中下方一束光
            floatTxt(S.player.x, S.player.y + 26, '合 T' + e.tier, C.CY[Math.min(6, e.tier)], true);
            break;
          case 'pure':
            pureGlow = 1;
            burst(S.player.x, S.player.y, 26, C.CY[6], 210);
            floatTxt(S.player.x, S.player.y + 34, '净化', '#FFFFFF', true);
            flashT = 0.28; flashCol = 'rgba(255,255,255,';
            trauma = Math.max(trauma, 0.3);
            break;
          case 'break':
            burst(e.x, e.y, 16, C.ROCK_D, 160, 'shard');
            trauma = Math.max(trauma, 0.42);
            break;
          case 'slip':
            burst(e.x, e.y, 9, C.GRIP_LO, 120);
            floatTxt(e.x, e.y + 14, '脱手', C.GRIP_LO, true);
            trauma = Math.max(trauma, 0.34);
            break;
          case 'slipfail':
            floatTxt(e.x, e.y + 12, '抓空', C.DIM, false);
            break;
          case 'ledge':
            ledgeGlow = 1;
            burst(S.player.x, e.y, 18, C.WARM, 80, 'dust');
            trauma = Math.max(trauma, 0.1);
            break;
          case 'bird':
            burst(e.x, e.y, 14, C.BIRD, 150, 'dust');
            floatTxt(e.x, e.y + 16, '风', C.BIRD, false);
            break;
          case 'bagfull':
            floatTxt(S.player.x, S.player.y + 20, '手满了', C.DIM, false);
            break;
          case 'egg':
            flashT = 0.2; flashCol = 'rgba(255,217,160,';
            break;
          case 'over':
            trauma = Math.max(trauma, 0.5);
            break;
        }
      }
      ev.length = 0;
    }

    // —— 背景 ——
    function drawSky() {
      var gr = ctx.createLinearGradient(0, 0, 0, H);
      var alt = clamp(S.best / 14000, 0, 1);
      gr.addColorStop(0, C.SKY_TOP);
      gr.addColorStop(0.55, mix(C.SKY_MID, '#3A2450', alt));
      gr.addColorStop(1, mix(C.SKY_LOW, '#5C3552', alt));
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, W, H);

      // 星：越高越亮
      var sa = clamp((S.best - 1500) / 6000, 0, 1) * 0.9;
      if (sa > 0.02) {
        ctx.fillStyle = C.STAR;
        for (var i = 0; i < 46; i++) {
          var hx = (hills[i % 26] * 1.7 + i * 0.13) % 1;
          var hy = ((hills[(i * 7) % 26] * 0.9) + (S.cam.y * 0.00006)) % 1;
          ctx.globalAlpha = sa * (0.35 + hills[(i * 3) % 26] * 0.65);
          ctx.fillRect(Math.round(hx * W), Math.round(hy * H * 0.62), 2, 2);
        }
        ctx.globalAlpha = 1;
      }

      // 云带（视差 0.06）
      ctx.fillStyle = 'rgba(255,235,210,.05)';
      for (var c = 0; c < 5; c++) {
        var cy = ((hills[c * 5] * H * 1.4) - S.cam.y * 0.06) % (H * 1.4);
        if (cy < -60) cy += H * 1.4;
        var cw = 60 + hills[c * 3] * 120;
        ctx.fillRect(Math.round(hills[c * 2] * W), Math.round(cy), Math.round(cw), 8);
      }

      // 远山（视差 0.12 / 0.22）
      ridge(0.12, C.FAR, 0.34, 7);
      ridge(0.22, C.MID, 0.22, 11);
    }

    function mix(a, b, t) {
      var pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
      var r = Math.round(lerp((pa >> 16) & 255, (pb >> 16) & 255, t));
      var gg = Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, t));
      var bl = Math.round(lerp(pa & 255, pb & 255, t));
      return 'rgb(' + r + ',' + gg + ',' + bl + ')';
    }

    function ridge(par, col, amp, n) {
      ctx.fillStyle = col;
      var base = H * (0.72 + amp * 0.1);
      var off = -S.cam.y * par;
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (var i = 0; i <= n; i++) {
        var px = (i / n) * W;
        var k = hills[(i + n) % 26];
        var py = base - (k * H * amp * 0.16) + Math.sin((i + off * 0.01)) * 4;
        ctx.lineTo(px, py);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fill();
    }

    // —— 岩壁 ——
    function drawWall() {
      var L = sx(CFG.MARGIN - 26), R = sx(CFG.WALL_W - CFG.MARGIN + 26);
      var gr = ctx.createLinearGradient(L, 0, R, 0);
      gr.addColorStop(0, C.WALL_D);
      gr.addColorStop(0.42, C.WALL);
      gr.addColorStop(0.78, C.WALL_L);
      gr.addColorStop(1, C.WALL_D);
      ctx.fillStyle = gr;
      ctx.fillRect(L, 0, R - L, H);

      // 岩壁竖向纹理（每 64 世界单位一条，随相机滚动）
      ctx.fillStyle = 'rgba(0,0,0,.16)';
      var step = 64;
      var y0 = Math.floor((S.cam.y - S.cam.viewH) / step) * step;
      for (var wy = y0; wy < S.cam.y + S.cam.viewH; wy += step) {
        var px = sx(CFG.WALL_W / 2 - 30 + ((wy * 37) % 60));
        ctx.fillRect(Math.round(px), Math.round(sy(wy)), 3, Math.round(sLen(step)));
      }
      // 边缘高光
      ctx.fillStyle = C.WALL_EDGE;
      ctx.fillRect(Math.round(L), 0, 2, H);
      ctx.fillRect(Math.round(R) - 2, 0, 2, H);
    }

    // —— 岩点 ——
    function drawHolds() {
      var P = S.player;
      var reach = API.reach;
      for (var i = 0; i < S.holds.length; i++) {
        var h = S.holds[i];
        var y = sy(h.y);
        if (y < -60 || y > H + 60) continue;
        var x = sx(h.x);
        var d = Math.hypot(h.x - P.x, h.y - P.y);
        var inReach = d <= reach && h.id !== P.hold && !h.broken;
        var hov = S.hoverId === h.id;

        if (h.type === 'ledge') drawLedge(h, x, y);
        else if (h.type === 'crystal') drawCrystal(h, x, y);
        else if (h.type === 'bird') drawBird(h, x, y);
        else drawRock(h, x, y, inReach, hov);

        if (inReach && h.type !== 'ledge') ring(x, y, hov);
      }
    }

    function ring(x, y, hov) {
      var r = sLen(19);
      ctx.strokeStyle = hov ? C.WARM_L : 'rgba(232,161,92,.34)';
      ctx.lineWidth = hov ? 2 : 1;
      ctx.beginPath();
      ctx.arc(Math.round(x), Math.round(y), Math.round(r), 0, Math.PI * 2);
      ctx.stroke();
    }

    function drawRock(h, x, y, inReach, hov) {
      var w = Math.max(3, Math.round(sLen(h.w)));
      var ht = Math.max(3, Math.round(sLen(13)));
      var px = Math.round(x - w / 2), py = Math.round(y - ht / 2);
      if (h.broken) {
        ctx.fillStyle = 'rgba(62,68,104,.4)';
        ctx.fillRect(px, py + ht / 2, w, 3);
        return;
      }
      ctx.fillStyle = C.OUT; ctx.fillRect(px - 1, py - 1, w + 2, ht + 2);
      ctx.fillStyle = h.brittle ? mix(C.ROCK, C.GRIP_LO, 0.42) : C.ROCK;
      ctx.fillRect(px, py, w, ht);
      ctx.fillStyle = C.ROCK_L; ctx.fillRect(px, py, w, Math.max(1, (ht / 3) | 0));
      ctx.fillStyle = C.ROCK_D; ctx.fillRect(px, py + ht - Math.max(1, (ht / 4) | 0), w, Math.max(1, (ht / 4) | 0));
      // 苔藓
      ctx.fillStyle = C.MOSS;
      ctx.fillRect(px + 1, py + ht - 3, Math.max(1, (w * 0.3) | 0), 2);
      if (h.brittle) {
        // 引信裂纹：闪烁提示
        var f = clamp(h.fuse / CFG.BRITTLE_FUSE, 0, 1);
        ctx.fillStyle = f < 0.45 ? C.GRIP_LO : 'rgba(232,106,92,.5)';
        var blink = (f > 0.45 || (t * 8) % 1 < 0.5) ? 1 : 0;
        if (blink) {
          ctx.fillRect(px + ((w * 0.3) | 0), py + 2, 2, ht - 4);
          ctx.fillRect(px + ((w * 0.62) | 0), py + 3, 2, Math.max(1, (ht * 0.5) | 0));
        }
      }
      if (hov) {
        ctx.strokeStyle = C.WARM_L; ctx.lineWidth = 2;
        ctx.strokeRect(px - 2, py - 2, w + 4, ht + 4);
      }
    }

    function drawLedge(h, x, y) {
      var w = Math.max(6, Math.round(sLen(h.w)));
      var ht = Math.max(4, Math.round(sLen(11)));
      var px = Math.round(x - w / 2), py = Math.round(y - ht / 2);
      ctx.fillStyle = C.OUT; ctx.fillRect(px - 1, py - 1, w + 2, ht + 2);
      ctx.fillStyle = C.ROCK_D; ctx.fillRect(px, py, w, ht);
      // 暖橙营地光（呼吸）
      var pulse = 0.62 + Math.sin(t * 2.1) * 0.16 + ledgeGlow * 0.5;
      ctx.fillStyle = 'rgba(232,161,92,' + clamp(pulse, 0, 1).toFixed(3) + ')';
      ctx.fillRect(px, py - 2, w, 3);
      ctx.fillStyle = C.WARM_L;
      ctx.fillRect(px + 2, py - 3, Math.max(1, (w * 0.2) | 0), 2);
      // 小旗
      ctx.fillStyle = C.WARM_HOT;
      var fx = px + w - 6;
      ctx.fillRect(fx, py - 12, 2, 12);
      ctx.fillRect(fx + 2, py - 12, 6, 4);
    }

    function drawCrystal(h, x, y) {
      var s = Math.max(3, Math.round(sLen(8 + h.tier * 1.4)));
      var px = Math.round(x), py = Math.round(y);
      if (h.taken) {
        ctx.fillStyle = 'rgba(111,216,232,.22)';
        ctx.fillRect(px - s / 2, py - s / 2, s, s);
        return;
      }
      var col = C.CY[Math.min(6, h.tier)];
      var bob = Math.sin(t * 2.4 + h.id) * sLen(2);
      ctx.fillStyle = C.OUT;
      ctx.fillRect(px - s / 2 - 1, py - s / 2 - 1 + bob, s + 2, s + 2);
      ctx.fillStyle = col;
      ctx.fillRect(px - s / 2, py - s / 2 + bob, s, s);
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      ctx.fillRect(px - s / 2 + 1, py - s / 2 + 1 + bob, Math.max(1, (s / 3) | 0), Math.max(1, (s / 3) | 0));
      // 辉光
      ctx.globalAlpha = 0.16 + Math.sin(t * 3 + h.id) * 0.06;
      ctx.fillStyle = col;
      ctx.fillRect(px - s, py - s + bob, s * 2, s * 2);
      ctx.globalAlpha = 1;
    }

    function drawBird(h, x, y) {
      var s = Math.max(4, Math.round(sLen(9)));
      var px = Math.round(x), py = Math.round(y + Math.sin(t * 3 + h.id) * sLen(3));
      ctx.fillStyle = C.OUT;
      ctx.fillRect(px - s / 2 - 1, py - s / 4 - 1, s + 2, Math.max(3, (s / 2) | 0) + 2);
      ctx.fillStyle = C.BIRD;
      ctx.fillRect(px - s / 2, py - s / 4, s, Math.max(2, (s / 2) | 0));
      var flap = Math.sin(t * 6 + h.id) > 0 ? -1 : 1;
      ctx.fillRect(px - 1, py - s / 4 + flap, Math.max(2, (s / 3) | 0), 2);
    }

    // —— 玩家 ——
    function drawPlayer() {
      var P = S.player;
      var x = sx(P.x), y = sy(P.y);
      var u = Math.max(2, sLen(2));         // 像素单位
      var swinging = P.mode === 'swing';
      var falling = P.mode === 'fall';

      // 坠落拖影
      if (falling) {
        ctx.globalAlpha = 0.22;
        ctx.fillStyle = C.BODY;
        for (var k = 1; k <= 3; k++) {
          ctx.fillRect(Math.round(x - u * 1.5), Math.round(y - u * 3 + sLen(k * 14)), u * 3, u * 6);
        }
        ctx.globalAlpha = 1;
      }

      // 抓握冲击的紧张红边
      var low = 1 - clamp(S.grip / S.gripMax, 0, 1);
      if (low > 0.55 && P.mode === 'hang') {
        ctx.globalAlpha = ((low - 0.55) / 0.45) * (0.35 + Math.sin(t * 9) * 0.2);
        ctx.fillStyle = C.GRIP_LO;
        ctx.fillRect(Math.round(x - u * 4), Math.round(y - u * 6), u * 8, u * 13);
        ctx.globalAlpha = 1;
      }

      // 身体（3×6 单位像素小人）
      var bx = Math.round(x - u * 1.5), by = Math.round(y - u * 3);
      var bw = u * 3, bh = u * 6;
      ctx.fillStyle = C.OUT;
      ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = C.BODY;
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = C.BODY_L;
      ctx.fillRect(bx, by, bw, Math.max(1, (bh / 3) | 0));
      // 头
      ctx.fillStyle = C.OUT;
      ctx.fillRect(Math.round(x - u * 1.5) - 1, by - u * 2 - 1, u * 3 + 2, u * 2 + 2);
      ctx.fillStyle = C.BODY_L;
      ctx.fillRect(Math.round(x - u * 1.5), by - u * 2, u * 3, u * 2);

      // 四肢：hang 双手上举抓点；swing 朝目标伸展；fall 张开
      ctx.fillStyle = C.OUT;
      var hx, hy, hw, hh;
      if (swinging) {
        var ang = Math.atan2(P.ty - P.sy, P.tx - P.sx);
        var ax = x + Math.cos(ang) * sLen(16), ay = y - Math.sin(ang) * sLen(16) + sLen(6);
        ctx.strokeStyle = C.BODY; ctx.lineWidth = Math.max(2, u);
        ctx.beginPath(); ctx.moveTo(x, y - u * 2); ctx.lineTo(ax, ay); ctx.stroke();
        ctx.fillStyle = C.BODY_L;
        ctx.fillRect(Math.round(ax - u), Math.round(ay - u), u * 2, u * 2);
      } else if (falling) {
        ctx.fillStyle = C.BODY;
        ctx.fillRect(bx - u * 1.4, by - u * 1.2, u * 1.2, u * 3);
        ctx.fillRect(bx + bw + u * 0.2, by - u * 1.2, u * 1.2, u * 3);
      } else {
        // hang：手臂向上抓握点
        ctx.fillStyle = C.BODY;
        var armH = u * 4;
        ctx.fillRect(Math.round(x - u * 2.2), by - armH, Math.max(1, u), armH);
        ctx.fillRect(Math.round(x + u * 1.2), by - armH, Math.max(1, u), armH);
      }

      // 瞄准线
      if (S.aiming && !falling) {
        var hov = null;
        for (var i = 0; i < S.holds.length; i++) if (S.holds[i].id === S.hoverId) hov = S.holds[i];
        if (hov) {
          ctx.strokeStyle = C.WARM_L; ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(Math.round(x), Math.round(y));
          ctx.lineTo(Math.round(sx(hov.x)), Math.round(sy(hov.y)));
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          ctx.strokeStyle = 'rgba(243,233,216,.3)'; ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(Math.round(x), Math.round(y));
          ctx.lineTo(Math.round(sx(S.aim.x)), Math.round(sy(S.aim.y)));
          ctx.stroke();
        }
      }
    }

    // —— 可达范围提示（悬停时画整个 reach 圆）——
    function drawReachHint() {
      if (!S.aiming && S.player.mode !== 'fall') return;
      var P = S.player;
      ctx.strokeStyle = 'rgba(232,161,92,.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(Math.round(sx(P.x)), Math.round(sy(P.y)), Math.round(sLen(API.reach)), 0, Math.PI * 2);
      ctx.stroke();
    }

    // —— 粒子 / 飘字 ——
    function stepParts(dt) {
      var i, p;
      for (i = parts.length - 1; i >= 0; i--) {
        p = parts[i];
        p.life += dt;
        if (p.life >= p.max) { parts.splice(i, 1); continue; }
        p.vy -= p.g * dt * 0.28;
        p.x += p.vx * dt; p.y += p.vy * dt;
      }
      for (i = floats.length - 1; i >= 0; i--) {
        p = floats[i];
        p.life += dt;
        if (p.life >= p.max) { floats.splice(i, 1); continue; }
        p.y += sLen(26) * dt;
      }
    }

    function drawParts() {
      var i, p, a;
      for (i = 0; i < parts.length; i++) {
        p = parts[i];
        a = 1 - p.life / p.max;
        ctx.globalAlpha = a;
        ctx.fillStyle = p.col;
        var s = Math.max(1, Math.round(sLen(p.sz)));
        ctx.fillRect(Math.round(sx(p.x) - s / 2), Math.round(sy(p.y) - s / 2), s, s);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = 'center';
      for (i = 0; i < floats.length; i++) {
        p = floats[i];
        a = 1 - Math.pow(p.life / p.max, 2.2);
        ctx.globalAlpha = clamp(a, 0, 1);
        ctx.fillStyle = p.col;
        ctx.font = (p.big ? '700 ' : '600 ') + Math.round(p.big ? 17 : 13) + 'px system-ui,-apple-system,"PingFang SC",sans-serif';
        ctx.fillText(p.txt, Math.round(sx(p.x)), Math.round(sy(p.y)));
      }
      ctx.globalAlpha = 1;
    }

    // —— 暗角 / 闪白 ——
    function drawPost() {
      var ten = S.tension || 0;
      if (ten > 0.02) {
        var gr = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.28, W / 2, H / 2, Math.max(W, H) * 0.72);
        gr.addColorStop(0, 'rgba(0,0,0,0)');
        gr.addColorStop(1, 'rgba(10,6,20,' + (0.28 + ten * 0.42).toFixed(3) + ')');
        ctx.fillStyle = gr;
        ctx.fillRect(0, 0, W, H);
      }
      if (pureGlow > 0.01) {
        ctx.fillStyle = 'rgba(255,244,214,' + (pureGlow * 0.2).toFixed(3) + ')';
        ctx.fillRect(0, 0, W, H);
      }
      if (flashT > 0) {
        ctx.fillStyle = flashCol + (flashT * 0.55).toFixed(3) + ')';
        ctx.fillRect(0, 0, W, H);
      }
    }

    // —— 主绘制 ——
    function draw(dt) {
      t += dt;
      consume();
      stepParts(dt);

      trauma = Math.max(0, trauma - dt * 1.9);
      ledgeGlow = Math.max(0, ledgeGlow - dt * 1.4);
      pureGlow = Math.max(0, pureGlow - dt * 1.2);
      flashT = Math.max(0, flashT - dt * 3.2);
      var tr = trauma * trauma;
      shakeX = (Math.random() * 2 - 1) * tr * 9;
      shakeY = (Math.random() * 2 - 1) * tr * 9;

      camApply();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.translate(shakeX, shakeY);

      drawSky();
      drawWall();
      drawReachHint();
      drawHolds();
      drawPlayer();
      drawParts();
      drawPost();

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    return {
      draw: draw, resize: resize, toWorld: toWorld,
      get scale() { return scale; },
      get size() { return { w: W, h: H }; },
      clearFx: function () { parts.length = 0; floats.length = 0; trauma = 0; flashT = 0; }
    };
  }

  g.GripRender = { create: create, C: C };
})(typeof globalThis !== 'undefined' ? globalThis : this);
