/* render.js — 藤守 · 一墙青绿 · Canvas 2D 渲染层
 * 只读游戏状态，不改状态。一次性事件（合成/净化/漏灰…）在这里变成粒子与飘字。
 * 视觉基调：梵高厚涂短笔触 × 那不勒斯绿，深靛夜色，低饱和。
 */
(function (g) {
  "use strict";

  var VINE = [
    null,
    { stem: "#6E9151", leaf: "#7BA05B", dark: "#4E6B3A" }, // 1 嫩芽
    { stem: "#7B9C58", leaf: "#8CB165", dark: "#55743F" }, // 2 藤苗
    { stem: "#88A95F", leaf: "#9CC26F", dark: "#5C7E45" }, // 3 藤蔓
    { stem: "#96B766", leaf: "#ADD37C", dark: "#64884B" }, // 4 花藤
    { stem: "#A6C56F", leaf: "#C0E08C", dark: "#6E9452" }  // 5 老藤
  ];
  var SKY0 = "#0E1428", SKY1 = "#1A2340";
  var WALL_A = "#2B3453", WALL_B = "#222A45", WALL_E = "#39456B";
  var SOIL = "#3B3225", SOIL2 = "#4A3F2E";
  var MIST = ["#6E6685", "#7C7494", "#8A82A2"];
  var PETAL = "#F7EFD8", HEART = "#F0D68C";
  var ASH_COL = "#565065";
  var BLOOMT = 1.5; // 与 game.js 的 BLOOM_TIME 保持一致

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 梵高式短笔触：略弯的粗线，圆头
  function stroke(ctx, x, y, len, ang, w, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
    var cx = x + Math.cos(ang) * len * 0.5 - Math.sin(ang) * len * 0.18;
    var cy = y + Math.sin(ang) * len * 0.5 + Math.cos(ang) * len * 0.18;
    ctx.quadraticCurveTo(cx, cy, x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
    ctx.restore();
  }

  function createRenderer(canvas, api) {
    var ctx = canvas.getContext("2d");
    var COLS = api.COLS, ROWS = api.ROWS, MAXLV = api.MAXLV;
    var W = 0, H = 0, dpr = 1, cell = 40, ox = 0, oy = 0, yard = 0;
    var wallTex = null, skyTex = null;
    var parts = [], floats = [], rings = [];
    var shake = 0, t = 0;
    var rnd = mulberry32(97531);

    function layout() {
      var cw = canvas.clientWidth || 360, ch = canvas.clientHeight || 560;
      dpr = Math.min(g.devicePixelRatio || 1, 2);
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
      W = cw; H = ch;
      // 7:9 棋盘 + 底部一条院子带
      var padX = 10, padY = 10;
      var yardRatio = 0.72;
      cell = Math.floor(Math.min((W - padX * 2) / COLS, (H - padY * 2) / (ROWS + yardRatio)));
      if (cell < 18) cell = 18;
      var bw = cell * COLS, bh = cell * (ROWS + yardRatio);
      ox = Math.round((W - bw) / 2);
      oy = Math.round((H - bh) / 2);
      yard = Math.round(cell * yardRatio);
      buildTextures();
    }

    function cx(c) { return ox + c * cell + cell / 2; }
    function cy(r) { return oy + r * cell + cell / 2; }

    // —— 预渲染：夜空 + 石墙（每帧重画笔触太贵，只画一次）——
    function buildTextures() {
      var bw = cell * COLS, bh = cell * ROWS;

      skyTex = g.document.createElement("canvas");
      skyTex.width = Math.max(1, Math.round(bw * dpr));
      skyTex.height = Math.max(1, Math.round((bh + yard) * dpr));
      var sc = skyTex.getContext("2d");
      sc.scale(dpr, dpr);
      var grd = sc.createLinearGradient(0, 0, bw * 0.4, bh + yard);
      grd.addColorStop(0, SKY1); grd.addColorStop(1, SKY0);
      sc.fillStyle = grd; sc.fillRect(0, 0, bw, bh + yard);
      // 旋转星云：几笔极淡的弧，别抢戏
      var sr = mulberry32(4242);
      for (var i = 0; i < 26; i++) {
        var px = sr() * bw, py = sr() * (bh * 0.75);
        var len = 26 + sr() * 70, ang = sr() * 6.28;
        stroke(sc, px, py, len, ang, 3 + sr() * 6, i % 3 === 0 ? "#33406B" : "#28325A", 0.28 + sr() * 0.2);
      }
      for (var s = 0; s < 34; s++) {
        var sx = sr() * bw, sy = sr() * bh * 0.8, rr = sr() * 1.3 + 0.4;
        sc.globalAlpha = 0.18 + sr() * 0.35;
        sc.fillStyle = "#C9D4F2";
        sc.beginPath(); sc.arc(sx, sy, rr, 0, 6.2832); sc.fill();
      }
      sc.globalAlpha = 1;

      wallTex = g.document.createElement("canvas");
      wallTex.width = Math.max(1, Math.round(bw * dpr));
      wallTex.height = Math.max(1, Math.round(bh * dpr));
      var wc = wallTex.getContext("2d");
      wc.scale(dpr, dpr);
      wc.fillStyle = WALL_B; wc.fillRect(0, 0, bw, bh);
      var wr = mulberry32(1337);
      // 砖缝
      for (var rr = 0; rr < ROWS; rr++) {
        var by = rr * cell;
        wc.globalAlpha = 0.5;
        wc.strokeStyle = "#1A2037"; wc.lineWidth = 1;
        wc.beginPath(); wc.moveTo(0, by + 0.5); wc.lineTo(bw, by + 0.5); wc.stroke();
      }
      // 厚涂短笔触砖面
      for (var k = 0; k < 380; k++) {
        var bx = wr() * bw, by2 = wr() * bh;
        var bl = 8 + wr() * 22, ba = (wr() - 0.5) * 0.6 + (wr() < 0.5 ? 0 : Math.PI / 2);
        var col = wr() < 0.5 ? WALL_A : WALL_E;
        stroke(wc, bx, by2, bl, ba, 2.2 + wr() * 3.4, col, 0.10 + wr() * 0.16);
      }
      wc.globalAlpha = 1;
    }

    // —— 粒子 ——
    function burst(x, y, n, opt) {
      opt = opt || {};
      for (var i = 0; i < n; i++) {
        if (parts.length > 420) break;
        var a = opt.ang == null ? rnd() * 6.2832 : opt.ang + (rnd() - 0.5) * (opt.spread || 1.2);
        var sp = (opt.spd || 60) * (0.4 + rnd() * 0.9);
        parts.push({
          x: x, y: y,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (opt.up || 0),
          g: opt.g == null ? 120 : opt.g,
          life: 0, max: (opt.life || 0.7) * (0.6 + rnd() * 0.7),
          r: (opt.r || 3) * (0.5 + rnd()),
          col: Array.isArray(opt.col) ? opt.col[(rnd() * opt.col.length) | 0] : (opt.col || PETAL),
          drag: opt.drag == null ? 1.6 : opt.drag,
          spin: (rnd() - 0.5) * 8, rot: rnd() * 6.28,
          shape: opt.shape || "dot"
        });
      }
    }
    function ring(x, y, r0, r1, col, life) {
      rings.push({ x: x, y: y, r0: r0, r1: r1, col: col, life: 0, max: life || 0.5 });
    }
    function float(x, y, text, col, size) {
      floats.push({ x: x, y: y, text: text, col: col || PETAL, size: size || 15, life: 0, max: 0.95 });
    }

    // —— 事件 → 视听反馈 ——
    function consume(S) {
      for (var i = 0; i < S.events.length; i++) {
        var e = S.events[i];
        var x = e.c >= 0 ? cx(e.c) : W / 2, y = e.r >= 0 ? cy(e.r) : H / 2;
        if (e.type === "place") {
          burst(x, y + cell * 0.3, 8, { col: [VINE[e.lv].leaf, VINE[e.lv].dark], spd: 46, r: 2.4, life: 0.5, up: 30 });
          ring(x, y, cell * 0.15, cell * 0.5, "rgba(150,200,120,0.5)", 0.4);
        } else if (e.type === "merge") {
          burst(x, y, 22, { col: [VINE[e.lv].leaf, VINE[e.lv].stem, PETAL], spd: 105, r: 3.2, life: 0.85, up: 40 });
          ring(x, y, cell * 0.2, cell * 0.95, "rgba(190,225,140,0.65)", 0.55);
          float(x, y - cell * 0.42, "Lv" + e.lv, "#CBE39A", 17);
          if (e.combo >= 3) float(x, y - cell * 0.78, "连 " + e.combo, "#F0D68C", 14);
        } else if (e.type === "bloom") {
          burst(x, y, 20, { col: [PETAL, HEART, "#FFFDF2"], spd: 88, r: 3, life: 1.0, up: 34, shape: "petal" });
          ring(x, y, cell * 0.15, cell * 1.05, "rgba(247,239,216,0.6)", 0.6);
          float(x, y - cell * 0.4, "+" + (10 + S.wave * 3), "#F7EFD8", 15);
        } else if (e.type === "bite") {
          burst(x, y, 6, { col: [MIST[0], MIST[1], "#4E4660"], spd: 52, r: 2.2, life: 0.45 });
        } else if (e.type === "leak") {
          burst(x, oy + ROWS * cell + yard * 0.5, 16, { col: [ASH_COL, "#3E384C", "#6A627E"], spd: 70, r: 3, life: 0.9, up: 44 });
          shake = Math.min(9, shake + 5);
        } else if (e.type === "degrade") {
          burst(x, y, 10, { col: [VINE[e.lv].dark, "#3F5230"], spd: 54, r: 2.4, life: 0.6 });
        } else if (e.type === "wither") {
          burst(x, y, 12, { col: ["#3F5230", "#2C3A22"], spd: 46, r: 2.2, life: 0.7 });
        } else if (e.type === "sprout") {
          burst(x, y, 7, { col: [VINE[1].leaf, VINE[1].stem], spd: 40, r: 2, life: 0.55, up: 26 });
        } else if (e.type === "wave") {
          ring(W / 2, oy + ROWS * cell * 0.5, 10, Math.max(W, H) * 0.7, "rgba(180,210,255,0.22)", 0.9);
        } else if (e.type === "invalid") {
          ring(x, y, cell * 0.42, cell * 0.24, "rgba(160,150,180,0.45)", 0.3);
        }
      }
      S.events.length = 0;
    }

    function stepFx(dt) {
      for (var i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.life += dt;
        if (p.life >= p.max) { parts.splice(i, 1); continue; }
        p.vy += p.g * dt;
        var k = Math.max(0, 1 - p.drag * dt);
        p.vx *= k; p.vy *= k;
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.rot += p.spin * dt;
      }
      for (var j = floats.length - 1; j >= 0; j--) {
        var f = floats[j];
        f.life += dt; f.y -= 26 * dt;
        if (f.life >= f.max) floats.splice(j, 1);
      }
      for (var m = rings.length - 1; m >= 0; m--) {
        rings[m].life += dt;
        if (rings[m].life >= rings[m].max) rings.splice(m, 1);
      }
      if (shake > 0) { shake -= dt * 26; if (shake < 0) shake = 0; }
    }

    // —— 画一株藤 ——
    function drawVine(r, c, cell_, lv, digest, bloom, sel, grow) {
      var x = cx(c), yb = oy + (r + 1) * cell - cell * 0.08;
      var pal = VINE[lv] || VINE[1];
      var h = cell * (0.5 + lv * 0.085);
      var w = 1.8 + lv * 1.5;
      var dim = digest > 0 ? 0.45 : 1;

      ctx.save();
      ctx.globalAlpha = dim;

      // 主干：一段带弯的粗笔触
      var sway = Math.sin(t * 1.1 + r * 0.7 + c * 1.3) * cell * 0.055 * grow;
      ctx.strokeStyle = pal.stem;
      ctx.lineWidth = w; ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x, yb);
      ctx.quadraticCurveTo(x + sway * 2 + (c % 2 ? 3 : -3), yb - h * 0.55, x + sway, yb - h);
      ctx.stroke();

      // 叶：沿主干错落
      var leaves = 2 + lv * 1.6;
      for (var i = 0; i < leaves; i++) {
        var f = (i + 1) / (leaves + 1);
        var ly = yb - h * f + Math.sin(t * 1.3 + i) * 0.6;
        var lx = x + sway * f + (i % 2 ? 1 : -1) * cell * (0.12 + 0.03 * lv) * (0.6 + 0.5 * Math.sin(i * 2.1 + c));
        var lr = cell * (0.055 + lv * 0.012) * (0.85 + 0.3 * ((i * 7) % 3) / 3);
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate((i % 2 ? 0.6 : -0.6) + Math.sin(t * 0.9 + i) * 0.08);
        ctx.fillStyle = pal.leaf;
        ctx.globalAlpha = dim * 0.92;
        ctx.beginPath();
        ctx.ellipse(0, 0, lr * 1.7, lr, 0, 0, 6.2832);
        ctx.fill();
        ctx.globalAlpha = dim * 0.35;
        ctx.fillStyle = pal.dark;
        ctx.beginPath();
        ctx.ellipse(lr * 0.5, 0, lr * 0.8, lr * 0.5, 0, 0, 6.2832);
        ctx.fill();
        ctx.restore();
      }

      // 老藤自带几朵花；开过花的也会短暂挂一朵
      var showBloom = bloom > 0;
      var nf = (lv >= 4 ? (lv - 3) : 0) + (showBloom ? 1 : 0);
      for (var q = 0; q < nf; q++) {
        var fx = x + sway * 0.9 + (q % 2 ? 1 : -1) * cell * 0.16;
        var fy = yb - h * (0.78 + q * 0.12);
        var fr = cell * 0.075 * (showBloom && q === nf - 1 ? (1 + (BLOOMT - bloom) * 1.2) : 1);
        drawFlower(fx, fy, fr, showBloom && q === nf - 1 ? 1 : 0.85);
      }

      if (sel) {
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = "#E6F0C8"; ctx.lineWidth = 2;
        roundRect(x - cell * 0.44, oy + r * cell + cell * 0.06, cell * 0.88, cell * 0.88, 8);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawFlower(x, y, r, a) {
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = PETAL;
      for (var i = 0; i < 5; i++) {
        var ang = i * 1.2566 + Math.sin(t * 1.2 + x) * 0.05;
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(ang) * r * 0.62, y + Math.sin(ang) * r * 0.62, r * 0.62, r * 0.42, ang, 0, 6.2832);
        ctx.fill();
      }
      ctx.fillStyle = HEART;
      ctx.beginPath(); ctx.arc(x, y, r * 0.34, 0, 6.2832); ctx.fill();
      ctx.restore();
    }

    function roundRect(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    // —— 灰雾 ——
    function drawMote(m) {
      var x = cx(m.col) + Math.sin(m.wob) * cell * 0.07;
      var y = oy + (m.y + 0.5) * cell;
      var rad = cell * (0.2 + m.thick * 0.075);
      ctx.save();
      for (var i = 0; i < 4; i++) {
        var a = m.wob * 0.5 + i * 1.7;
        var px = x + Math.cos(a) * rad * 0.42;
        var py = y + Math.sin(a) * rad * 0.42;
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = MIST[Math.min(2, m.thick - 1)] || MIST[0];
        ctx.beginPath(); ctx.arc(px, py, rad * (0.62 + 0.14 * Math.sin(m.wob + i)), 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = "#B7AFCC";
      ctx.beginPath(); ctx.arc(x - rad * 0.22, y - rad * 0.24, rad * 0.3, 0, 6.2832); ctx.fill();
      // 厚度刻痕
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = "#D8D2E8";
      ctx.font = "600 " + Math.round(cell * 0.26) + "px system-ui,sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(String(m.thick), x, y);
      ctx.restore();
    }

    function draw(dt, S) {
      if (!W || !H) layout();
      t += dt;
      consume(S);
      stepFx(dt);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (shake > 0.05) {
        ctx.translate((rnd() - 0.5) * shake, (rnd() - 0.5) * shake);
      }

      // 夜空
      if (skyTex) ctx.drawImage(skyTex, ox, oy, cell * COLS, cell * ROWS + yard);
      // 石墙
      if (wallTex) ctx.drawImage(wallTex, ox, oy, cell * COLS, cell * ROWS);

      // 地面土壤行
      ctx.fillStyle = SOIL;
      ctx.fillRect(ox, oy + (ROWS - 1) * cell, cell * COLS, cell);
      ctx.globalAlpha = 0.5; ctx.fillStyle = SOIL2;
      for (var s = 0; s < COLS * 3; s++) {
        var sx = ox + ((s * 37) % (cell * COLS)), sy = oy + (ROWS - 1) * cell + ((s * 13) % cell);
        ctx.fillRect(sx, sy, 4, 3);
      }
      ctx.globalAlpha = 1;

      // 可放置提示（呼吸的淡框）—— 深色主题里把亮度拉高，否则玩家看不出哪里能点
      if (S.phase === "playing") {
        var pulse = S.dew >= 1
          ? (0.42 + 0.18 * (0.5 + 0.5 * Math.sin(t * 2.2)))
          : (0.22 + 0.08 * (0.5 + 0.5 * Math.sin(t * 2.2)));
        for (var r = 0; r < ROWS; r++) {
          for (var c = 0; c < COLS; c++) {
            if (S.grid[r * COLS + c]) continue;
            if (!api.canPlace(r, c)) continue;
            ctx.save();
            ctx.globalAlpha = pulse;
            ctx.strokeStyle = S.dew >= 1 ? "#C2E6A2" : "#8B84A0";
            ctx.lineWidth = 2;
            ctx.setLineDash([4, 4]);
            roundRect(cx(c) - cell * 0.4, cy(r) - cell * 0.4, cell * 0.8, cell * 0.8, 7);
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      // 选中藤的势力范围
      if (S.sel >= 0 && S.grid[S.sel]) {
        var sr = (S.sel / COLS) | 0, sc = S.sel % COLS;
        var gcells = api.guardCells(sr, sc, S.grid[S.sel].lv);
        ctx.save();
        ctx.globalAlpha = 0.14 + 0.07 * Math.sin(t * 3.4);
        ctx.fillStyle = "#BFE08C";
        for (var q = 0; q < gcells.length; q++) {
          var gr2 = gcells[q][0], gc2 = gcells[q][1];
          roundRect(cx(gc2) - cell * 0.44, cy(gr2) - cell * 0.44, cell * 0.88, cell * 0.88, 8);
          ctx.fill();
        }
        ctx.restore();
      }

      // 藤
      for (var r2 = 0; r2 < ROWS; r2++) {
        for (var c2 = 0; c2 < COLS; c2++) {
          var i = r2 * COLS + c2;
          var cellv = S.grid[i];
          if (!cellv) continue;
          var grow = Math.min(1, (S.time - cellv.born) * 3.2);
          if (grow <= 0) grow = 1;
          drawVine(r2, c2, cell, cellv.lv, cellv.digest, cellv.bloom, S.sel === i, grow);
        }
      }

      // 灰雾
      for (var mi = 0; mi < S.motes.length; mi++) drawMote(S.motes[mi]);

      // 粒子
      ctx.save();
      for (var pi = 0; pi < parts.length; pi++) {
        var p = parts[pi];
        var k = 1 - p.life / p.max;
        ctx.globalAlpha = Math.max(0, Math.min(1, k * 1.2));
        ctx.fillStyle = p.col;
        if (p.shape === "petal") {
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.beginPath(); ctx.ellipse(0, 0, p.r * 1.6, p.r * 0.8, 0, 0, 6.2832); ctx.fill();
          ctx.restore();
        } else {
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.4 + k * 0.8), 0, 6.2832); ctx.fill();
        }
      }
      ctx.restore();

      // 光环
      ctx.save();
      for (var ri = 0; ri < rings.length; ri++) {
        var rg = rings[ri];
        var fk = rg.life / rg.max;
        ctx.globalAlpha = Math.max(0, (1 - fk) * 0.85);
        ctx.strokeStyle = rg.col;
        ctx.lineWidth = 2 + (1 - fk) * 2.5;
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, rg.r0 + (rg.r1 - rg.r0) * fk, 0, 6.2832);
        ctx.stroke();
      }
      ctx.restore();

      // 飘字
      ctx.save();
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      for (var fi = 0; fi < floats.length; fi++) {
        var fl = floats[fi];
        var fkk = 1 - fl.life / fl.max;
        ctx.globalAlpha = Math.max(0, fkk);
        ctx.fillStyle = fl.col;
        ctx.font = "700 " + fl.size + "px system-ui,-apple-system,sans-serif";
        ctx.fillText(fl.text, fl.x, fl.y);
      }
      ctx.restore();

      // 院子里的积灰
      var yTop = oy + ROWS * cell;
      ctx.save();
      ctx.fillStyle = "#191E33";
      ctx.fillRect(ox, yTop, cell * COLS, yard);
      for (var a2 = 0; a2 < S.ash; a2++) {
        var ax = ox + cell * (0.6 + a2 * ((COLS - 1.2) / Math.max(1, S.ashMax - 1)));
        var ay = yTop + yard * 0.62;
        var ar = cell * 0.17;
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = ASH_COL;
        ctx.beginPath();
        ctx.ellipse(ax, ay, ar * 1.35, ar * 0.72, 0, Math.PI, 0);
        ctx.fill();
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = "#807994";
        ctx.beginPath(); ctx.arc(ax - ar * 0.3, ay - ar * 0.3, ar * 0.3, 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha = 1;
      // 屋檐线
      ctx.strokeStyle = "rgba(255,255,255,0.07)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(ox, yTop + 0.5); ctx.lineTo(ox + cell * COLS, yTop + 0.5); ctx.stroke();
      ctx.restore();

      // 墙边框
      ctx.save();
      ctx.strokeStyle = "rgba(255,255,255,0.10)"; ctx.lineWidth = 1.5;
      roundRect(ox - 0.75, oy - 0.75, cell * COLS + 1.5, cell * ROWS + yard + 1.5, 10);
      ctx.stroke();
      ctx.restore();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }

    // 屏幕坐标 → 格
    function hitTest(px, py) {
      var c = Math.floor((px - ox) / cell);
      var r = Math.floor((py - oy) / cell);
      if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return null;
      return { r: r, c: c };
    }

    return { layout: layout, draw: draw, hitTest: hitTest, burst: burst, get cell() { return cell; } };
  }

  g.VineRender = { createRenderer: createRenderer, VINE: VINE };
})(typeof globalThis !== "undefined" ? globalThis : this);
