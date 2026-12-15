/* 303 鲸落 · 渲染层（Canvas 2D 画世界；UI 由 DOM/CSS 排）
 * 视觉纪律：HIROSTOPTIME 单色叙事 —— 全作霜紫冷色（覆盖 ≥70%），唯一暖点 = 住客。
 * 骨白是主角的中性色，海是背景，住客是唯一亮起来的东西。
 */
(function (g) {
  'use strict';
  var K = null, G = null;
  var cv = null, ctx = null, W = 520, H = 720;

  // 深海主色：海面霜青 → 中层霜紫 → 深渊墨紫
  var SEA = [
    [0.00, [126, 150, 156]],
    [0.14, [88, 100, 126]],
    [0.34, [70, 68, 100]],
    [0.58, [52, 48, 78]],
    [0.80, [35, 32, 56]],
    [1.00, [22, 20, 36]]
  ];
  // 住客 = 唯一暖点（桃夭系，四个带靠明度/色温区分）
  var WARM = ['#E8B49A', '#E0A0A8', '#D9A441', '#D4787C'];
  var RARE = '#F2CC62';
  var BONE = '#EAE6DC';

  var bgTex = null, vigL = null, vigT = null, glowS = null, dotS = null, whalePath = null, ribPath = null;
  var snow = [], bokeh = [], floats = [];

  function lerp(a, b, t) { return a + (b - a) * t; }
  function seaColor(p) {
    p = p < 0 ? 0 : p > 1 ? 1 : p;
    for (var i = 0; i < SEA.length - 1; i++) {
      if (p <= SEA[i + 1][0]) {
        var a = SEA[i], b = SEA[i + 1];
        var t = (p - a[0]) / Math.max(1e-6, b[0] - a[0]);
        return [Math.round(lerp(a[1][0], b[1][0], t)), Math.round(lerp(a[1][1], b[1][1], t)), Math.round(lerp(a[1][2], b[1][2], t))];
      }
    }
    return SEA[SEA.length - 1][1];
  }
  function rgb(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (a === undefined ? 1 : a) + ')'; }

  function mkCanvas(w, h) {
    var c = document.createElement('canvas'); c.width = w; c.height = h; return c;
  }

  // ---------- 烘焙（每个关卡一次） ----------
  function bake(st) {
    K = G.K; W = K.W; H = K.H;
    // 1) 世界渐变：1 × 512 的竖条，随 camY 取子段拉伸（避免每帧 createLinearGradient）
    var N = 512;
    bgTex = mkCanvas(1, N);
    var bx = bgTex.getContext('2d');
    for (var i = 0; i < N; i++) {
      var c = seaColor(i / (N - 1));
      bx.fillStyle = 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
      bx.fillRect(0, i, 1, 1);
    }
    // 2) 暗角：左右 + 上下四条软边（4 张小图，比整屏叠加便宜得多）
    vigL = mkCanvas(72, 8); var vx = vigL.getContext('2d');
    var lg = vx.createLinearGradient(0, 0, 72, 0);
    lg.addColorStop(0, 'rgba(8,7,14,0.55)'); lg.addColorStop(1, 'rgba(8,7,14,0)');
    vx.fillStyle = lg; vx.fillRect(0, 0, 72, 8);
    vigT = mkCanvas(8, 96); var vt = vigT.getContext('2d');
    var tg = vt.createLinearGradient(0, 0, 0, 96);
    tg.addColorStop(0, 'rgba(8,7,14,0.5)'); tg.addColorStop(1, 'rgba(8,7,14,0)');
    vt.fillStyle = tg; vt.fillRect(0, 0, 8, 96);
    // 3) 柔光斑 / 光点精灵
    glowS = mkCanvas(48, 48); var gx = glowS.getContext('2d');
    var rg = gx.createRadialGradient(24, 24, 0, 24, 24, 24);
    rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(0.35, 'rgba(255,255,255,0.42)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    gx.fillStyle = rg; gx.fillRect(0, 0, 48, 48);
    dotS = mkCanvas(10, 10); var dx2 = dotS.getContext('2d');
    var dg = dx2.createRadialGradient(5, 5, 0, 5, 5, 5);
    dg.addColorStop(0, 'rgba(255,255,255,0.95)'); dg.addColorStop(0.5, 'rgba(255,255,255,0.35)');
    dg.addColorStop(1, 'rgba(255,255,255,0)');
    dx2.fillStyle = dg; dx2.fillRect(0, 0, 10, 10);

    buildWhale(st);
    snow.length = 0;
    for (var s = 0; s < 96; s++) {
      snow.push({ x: Math.random() * W, y: Math.random() * H, r: 0.5 + Math.random() * 1.7, a: 0.12 + Math.random() * 0.4, sp: 8 + Math.random() * 22 });
    }
    bokeh.length = 0;
    for (var b = 0; b < 7; b++) {
      bokeh.push({ x: Math.random() * W, y: Math.random() * H, r: 26 + Math.random() * 46, a: 0.035 + Math.random() * 0.05, ph: Math.random() * 6.28 });
    }
  }

  // 鲸体轮廓（局部坐标，原点 = 鲸心）：钝头、前半最厚、收成细尾柄 —— 是鲸不是鱼
  function bodyH(t) {
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return 21 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(t, 0.5))), 0.9);
  }
  function buildWhale(st) {
    var HL = K.HALF_L;
    whalePath = new Path2D();
    var pts = [], i, t, x, h;
    for (i = 0; i <= 24; i++) { t = i / 24; x = -HL + 2 * HL * t; pts.push([x, -bodyH(t)]); }
    for (i = 24; i >= 0; i--) { t = i / 24; x = -HL + 2 * HL * t; pts.push([x, bodyH(t)]); }
    whalePath.moveTo(pts[0][0], pts[0][1]);
    for (i = 1; i < pts.length; i++) whalePath.lineTo(pts[i][0], pts[i][1]);
    whalePath.closePath();
    // 肋骨
    ribPath = new Path2D();
    for (i = 1; i <= 9; i++) {
      t = i / 10.5; x = -HL + 2 * HL * t; h = bodyH(t) * 0.82;
      ribPath.moveTo(x, -h); ribPath.quadraticCurveTo(x + 7, 0, x, h);
    }
  }

  // ---------- 每帧 ----------
  function draw(st, dt, T) {
    if (!ctx) return;
    var camY = st.camY, wh = st.lv.wh;
    ctx.clearRect(0, 0, W, H);

    // 1) 背景（世界渐变取子段）
    var sy = (camY / wh) * 511, sh = Math.max(1, (H / wh) * 511);
    ctx.imageSmoothingEnabled = true;
    if (sy + sh > 512) sh = 512 - sy;
    ctx.drawImage(bgTex, 0, sy, 1, Math.max(1, sh), 0, 0, W, H);

    // 2) 海面透下来的光柱（越深越淡）
    var deepFade = Math.max(0, 1 - camY / (wh * 0.55));
    if (deepFade > 0.01) {
      ctx.save();
      for (var i = 0; i < 4; i++) {
        var bx = 68 + i * 128 + Math.sin(T * 0.22 + i) * 12;
        var w0 = 26 + i * 6, w1 = w0 + 96;
        var top = -camY + 20;
        if (top > H) continue;
        var gg = ctx.createLinearGradient(0, top, 0, top + 640);
        gg.addColorStop(0, 'rgba(196,214,224,' + (0.11 * deepFade) + ')');
        gg.addColorStop(1, 'rgba(196,214,224,0)');
        ctx.fillStyle = gg;
        ctx.beginPath();
        ctx.moveTo(bx - w0 / 2, top); ctx.lineTo(bx + w0 / 2, top);
        ctx.lineTo(bx + w1 / 2 + 46, top + 640); ctx.lineTo(bx - w1 / 2 + 46, top + 640);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
    // 海面（只在很浅时可见）
    if (camY < 220) {
      var a0 = 1 - camY / 220;
      ctx.fillStyle = 'rgba(150,178,186,' + (0.30 * a0) + ')';
      ctx.fillRect(0, -camY - 40, W, 78);
      ctx.fillStyle = 'rgba(206,226,230,' + (0.22 * a0) + ')';
      ctx.fillRect(0, -camY - 40, W, 5);
    }

    // 3) 深度带（极淡的横向区分 + 边界虚线）
    ctx.save();
    for (var b = 0; b < st.lv.bands; b++) {
      var y0 = st.lv.bandTop + b * st.lv.bandH, y1 = y0 + st.lv.bandH;
      var s0 = y0 - camY, s1 = y1 - camY;
      if (s1 < -20 || s0 > H + 20) continue;
      ctx.fillStyle = 'rgba(255,255,255,0.012)';
      ctx.fillRect(0, s0, W, s1 - s0);
      ctx.strokeStyle = 'rgba(226,232,238,0.09)';
      ctx.setLineDash([3, 9]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, s0 + 0.5); ctx.lineTo(W, s0 + 0.5); ctx.stroke();
    }
    ctx.restore();

    // 4) 海底
    var fy = wh - 40 - camY;
    if (fy < H + 60) {
      ctx.fillStyle = 'rgba(16,14,26,0.96)';
      ctx.beginPath(); ctx.moveTo(0, fy + 10);
      for (var fx = 0; fx <= W; fx += 40) ctx.lineTo(fx, fy + 10 + Math.sin(fx * 0.021 + 1.3) * 6);
      ctx.lineTo(W, H + 80); ctx.lineTo(0, H + 80); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(180,190,206,0.10)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, fy + 10);
      for (var fx2 = 0; fx2 <= W; fx2 += 40) ctx.lineTo(fx2, fy + 10 + Math.sin(fx2 * 0.021 + 1.3) * 6);
      ctx.stroke();
    }

    // 5) 幼体
    drawLarvae(st, T);

    // 6) 鲸
    drawWhale(st, T);

    // 7) 沉降扰流环（不平静 = 幼体进不来）—— 把核心机制直接画出来
    var calm = G.calmOf(st.vs);
    if (calm < 0.97 && !st.over) {
      var al = (1 - calm) * 0.55;
      ctx.save();
      ctx.translate(st.wx, st.wy - camY);
      ctx.strokeStyle = 'rgba(150,170,196,' + al + ')';
      ctx.lineWidth = 1.4; ctx.setLineDash([7, 10]);
      ctx.beginPath(); ctx.ellipse(0, 0, K.HALF_L + 30, K.BODY_H * 0.9 + 22, 0, 0, 6.2832); ctx.stroke();
      ctx.setLineDash([]);
      var rr = K.HALF_L + 30 + (1 - calm) * 16 + Math.sin(T * 5) * 4;
      ctx.strokeStyle = 'rgba(150,170,196,' + (al * 0.5) + ')';
      ctx.beginPath(); ctx.ellipse(0, 0, rr, (K.BODY_H * 0.9 + 22) * (rr / (K.HALF_L + 30)), 0, 0, 6.2832); ctx.stroke();
      ctx.restore();
    }

    // 8) marine snow（世界静止、屏幕上向上跑 = 一眼看出你在沉）
    var rise = -(st.vs * 0.55) + (st.over && st.win ? -34 : 0);
    ctx.save();
    for (var s = 0; s < snow.length; s++) {
      var p = snow[s];
      p.y += (rise + p.sp * 0.35) * dt;
      if (p.y < -8) p.y += H + 16; else if (p.y > H + 8) p.y -= H + 16;
      ctx.globalAlpha = p.a * (st.over && st.win ? 1.5 : 1);
      var sz = p.r * 5.5;
      ctx.drawImage(dotS, p.x - sz / 2, p.y - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // 9) 柔光斑（少女心 bokeh）
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var k = 0; k < bokeh.length; k++) {
      var q = bokeh[k];
      var by = q.y - (camY * 0.12) % (H + 160);
      if (by < -80) by += H + 160;
      ctx.globalAlpha = q.a;
      ctx.drawImage(glowS, q.x - q.r / 2 + Math.sin(T * 0.3 + q.ph) * 12, by - q.r / 2, q.r, q.r);
    }
    ctx.restore();

    // 10) 飘字（附着时冒出的住客名）
    ctx.save();
    ctx.textAlign = 'center';
    for (var f = floats.length - 1; f >= 0; f--) {
      var o = floats[f]; o.life -= dt;
      if (o.life <= 0) { floats.splice(f, 1); continue; }
      var pr = 1 - o.life / o.max;
      ctx.globalAlpha = Math.min(1, o.life * 2.2);
      ctx.fillStyle = o.col;
      ctx.font = '600 ' + (o.big ? 15 : 12) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.fillText(o.txt, o.x, o.y - pr * 34 - camY * 0);
    }
    ctx.restore();

    // 11) 暗角（四条软边）
    ctx.drawImage(vigL, 0, 0, 72, 8, 0, 0, 72, H);
    ctx.save(); ctx.translate(W, 0); ctx.scale(-1, 1);
    ctx.drawImage(vigL, 0, 0, 72, 8, 0, 0, 72, H); ctx.restore();
    ctx.drawImage(vigT, 0, 0, 8, 96, 0, 0, W, 96);
    ctx.save(); ctx.translate(0, H); ctx.scale(1, -1);
    ctx.drawImage(vigT, 0, 0, 8, 96, 0, 0, W, 96); ctx.restore();
  }

  function drawLarvae(st, T) {
    var camY = st.camY;
    ctx.save();
    for (var i = 0; i < st.larvae.length; i++) {
      var l = st.larvae[i];
      if (l.on >= 0) continue;
      var sy = l.y - camY;
      if (sy < -30 || sy > H + 30) continue;
      var col = l.rare ? RARE : WARM[l.band];
      var wob = Math.sin(T * 1.7 + l.ph) * 2.2;
      ctx.save();
      ctx.translate(l.x + wob, sy);
      // 充能进度环：一眼看出「还差多少」
      if (l.charge > 0.004) {
        ctx.strokeStyle = col; ctx.lineWidth = 1.8; ctx.globalAlpha = 0.85;
        ctx.beginPath(); ctx.arc(0, 0, 13, -Math.PI / 2, -Math.PI / 2 + 6.2832 * Math.min(1, l.charge)); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (l.rare) { ctx.globalAlpha = 0.5 + 0.32 * Math.sin(T * 3 + l.ph); ctx.drawImage(glowS, -17, -17, 34, 34); ctx.globalAlpha = 1; }
      ctx.fillStyle = col; ctx.strokeStyle = col;
      shape(l.band, l.rare);
      ctx.restore();
    }
    ctx.restore();
  }

  function shape(band, rare) {
    var s = rare ? 1.28 : 1;
    ctx.save(); ctx.scale(s, s);
    if (band === 0) {           // 盲鳗 / 睡鲨：细长梭形
      ctx.beginPath(); ctx.ellipse(0, 0, 7.4, 2.5, 0, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(-12, -3); ctx.lineTo(-12, 3); ctx.closePath(); ctx.fill();
    } else if (band === 1) {    // 食骨虫 / 多毛虫：分节
      for (var i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(-4.5 + i * 4.5, Math.sin(i) * 1.2, 2.5, 0, 6.2832); ctx.fill(); }
      ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-7, 3); ctx.lineTo(7, 3.6); ctx.stroke();
    } else if (band === 2) {    // 贻贝 / 管虫：扇形
      ctx.beginPath(); ctx.moveTo(0, 5); ctx.lineTo(-6.2, -4); ctx.quadraticCurveTo(0, -7.4, 6.2, -4); ctx.closePath(); ctx.fill();
      ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(0, 5); ctx.lineTo(0, -2); ctx.stroke();
    } else {                    // 海绵 / 珊瑚：星枝
      ctx.lineWidth = 1.9; ctx.lineCap = 'round';
      for (var k = 0; k < 5; k++) {
        var a = -Math.PI / 2 + k * 1.2566;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 6.6, Math.sin(a) * 6.6); ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(0, 0, 2.2, 0, 6.2832); ctx.fill();
    }
    ctx.restore();
  }

  function drawWhale(st, T) {
    var camY = st.camY, HL = K.HALF_L;
    ctx.save();
    ctx.translate(st.wx, st.wy - camY);
    // 尾鳍
    ctx.fillStyle = 'rgba(234,230,220,0.80)';
    ctx.beginPath();
    ctx.moveTo(HL - 6, 0); ctx.lineTo(HL + 22, -19); ctx.quadraticCurveTo(HL + 12, 0, HL + 22, 19);
    ctx.closePath(); ctx.fill();
    // 躯干
    ctx.fillStyle = 'rgba(232,228,218,0.13)';
    ctx.fill(whalePath);
    ctx.strokeStyle = 'rgba(234,230,220,0.62)'; ctx.lineWidth = 1.5;
    ctx.stroke(whalePath);
    // 肋骨
    ctx.strokeStyle = 'rgba(234,230,220,0.28)'; ctx.lineWidth = 1.1;
    ctx.stroke(ribPath);
    // 脊椎
    ctx.strokeStyle = 'rgba(234,230,220,0.5)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-HL + 4, 0); ctx.lineTo(HL - 4, 0); ctx.stroke();
    // 头骨（鲸的钝方头）
    ctx.fillStyle = 'rgba(234,230,220,0.74)';
    ctx.beginPath(); ctx.ellipse(-HL + 13, -1.5, 16, 13.5, -0.08, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = 'rgba(234,230,220,0.5)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-HL + 22, -8); ctx.lineTo(-HL + 30, -6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-HL + 22, 5); ctx.lineTo(-HL + 30, 4); ctx.stroke();
    ctx.fillStyle = 'rgba(26,24,40,0.85)';
    ctx.beginPath(); ctx.arc(-HL + 17, -4, 2.4, 0, 6.2832); ctx.fill();

    // 节点与住客
    for (var i = 0; i < st.nodes.length; i++) {
      var n = st.nodes[i];
      if (n.who < 0) {
        ctx.fillStyle = 'rgba(234,230,220,0.42)';
        ctx.beginPath(); ctx.arc(n.lx, n.ly, 2.1, 0, 6.2832); ctx.fill();
      } else {
        var l = null;
        for (var j = 0; j < st.larvae.length; j++) if (st.larvae[j].id === n.who) { l = st.larvae[j]; break; }
        if (!l) continue;
        var col = l.rare ? RARE : WARM[l.band];
        ctx.save();
        ctx.globalAlpha = 0.55 + 0.2 * Math.sin(T * 2 + i);
        ctx.drawImage(glowS, n.lx - 13, n.ly - 13, 26, 26);
        ctx.restore();
        ctx.save(); ctx.translate(n.lx, n.ly); ctx.scale(0.72, 0.72);
        ctx.fillStyle = col; ctx.strokeStyle = col; shape(l.band, l.rare); ctx.restore();
      }
    }
    ctx.restore();
  }

  function popFloat(x, y, txt, col, big) {
    floats.push({ x: x, y: y, txt: txt, col: col, life: 1.5, max: 1.5, big: !!big });
    if (floats.length > 14) floats.shift();
  }
  function resetFx() { floats.length = 0; }

  function init(canvas, game) {
    cv = canvas; ctx = cv.getContext('2d'); G = game; K = game.K;
    W = K.W; H = K.H;
  }

  g.SC303R = {
    init: init, bake: bake, draw: draw, popFloat: popFloat, resetFx: resetFx,
    WARM: WARM, RARE: RARE, BONE: BONE,
    seaColor: seaColor,
    size: function () { return { W: W, H: H }; }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
