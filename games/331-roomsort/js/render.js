// roomsort · 渲染（Canvas2D · 柔和留白 · 朱柿唯一暖点）
(function (global) {
  "use strict";
  var R = global.RoomSort;

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // —— 矢量图标 ——
  function icon(ctx, type, x, y, s, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.lineWidth = Math.max(2, s * 0.12);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (type === "leaf") {
      ctx.beginPath();
      ctx.moveTo(0, s); ctx.quadraticCurveTo(-s, 0, 0, -s);
      ctx.quadraticCurveTo(s, 0, 0, s); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, s); ctx.lineTo(0, -s); ctx.stroke();
    } else if (type === "book") {
      rr(ctx, -s * 0.7, -s, s * 1.4, s * 2, s * 0.18); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(0, s); ctx.stroke();
    } else if (type === "cup") {
      ctx.beginPath();
      ctx.moveTo(-s * 0.7, -s * 0.6); ctx.lineTo(s * 0.7, -s * 0.6);
      ctx.lineTo(s * 0.45, s); ctx.lineTo(-s * 0.45, s); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.arc(s * 0.7, -s * 0.1, s * 0.35, -1.2, 1.2); ctx.stroke();
    } else if (type === "stone") {
      ctx.beginPath();
      ctx.moveTo(-s * 0.8, s * 0.4);
      ctx.quadraticCurveTo(-s, -s * 0.6, 0, -s * 0.7);
      ctx.quadraticCurveTo(s, -s * 0.8, s * 0.8, s * 0.2);
      ctx.quadraticCurveTo(s * 0.6, s, -s * 0.8, s * 0.4); ctx.closePath(); ctx.fill();
    } else if (type === "star") {
      ctx.beginPath();
      for (var i = 0; i < 10; i++) {
        var ang = -Math.PI / 2 + i * Math.PI / 5;
        var rad = i % 2 ? s * 0.45 : s;
        ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      ctx.closePath(); ctx.fill();
    } else if (type === "drop") {
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.quadraticCurveTo(s * 0.8, 0, 0, s);
      ctx.quadraticCurveTo(-s * 0.8, 0, 0, -s); ctx.fill();
    }
    ctx.restore();
  }

  function drawBg(ctx, w, h, now) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#f7f3ea");
    g.addColorStop(1, "#efe7d8");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // 极淡墨点肌理（一次性感）
    ctx.save();
    ctx.globalAlpha = 0.05;
    ctx.fillStyle = "#9a8c74";
    for (var i = 0; i < 26; i++) {
      var x = (i * 137.5) % w, y = (i * 89.3) % h;
      ctx.beginPath(); ctx.arc(x, y, 1.5, 0, 7); ctx.fill();
    }
    ctx.restore();
  }

  function drawRoom(ctx, w, h) {
    ctx.save();
    ctx.strokeStyle = "rgba(120,105,82,0.35)";
    ctx.lineWidth = 2;
    rr(ctx, 24, 26, w - 48, h - 52, 22); ctx.stroke();
    ctx.restore();
  }

  function trayLayout(G) {
    var n = G.trays.length, pad = R.TRAY.pad;
    var tw = (R.LOGW - pad * 2) / n;
    return { n: n, pad: pad, tw: tw, y: R.TRAY.y, h: R.TRAY.h };
  }

  function drawTrays(ctx, G, now) {
    var L = trayLayout(G);
    for (var t = 0; t < G.trays.length; t++) {
      var tr = G.trays[t], x = L.pad + t * L.tw;
      var ix = x + 10, iw = L.tw - 20;
      // 托盘底
      ctx.save();
      rr(ctx, ix, L.y, iw, L.h - 16, 16);
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.fill();
      ctx.strokeStyle = tr.color; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.restore();
      // 标头圆点 + 名称
      ctx.save();
      ctx.fillStyle = tr.color;
      ctx.beginPath(); ctx.arc(ix + 18, L.y + 18, 8, 0, 7); ctx.fill();
      icon(ctx, tr.icon, ix + 40, L.y + 18, 9, tr.color);
      ctx.fillStyle = "#6b5d48";
      ctx.font = "600 16px 'PingFang SC','Microsoft YaHei',sans-serif";
      ctx.textBaseline = "middle";
      ctx.fillText(tr.name + " · " + tr.count + "/" + countCat(G, tr.cat), ix + 56, L.y + 18);
      ctx.restore();
      // 已归位物品（小圆点汇聚）
      var placed = G.items.filter(function (it) { return it.placed && it.cat === tr.cat; });
      var bs = Math.min(20, (iw - 30) / Math.max(1, placed.length));
      for (var p = 0; p < placed.length; p++) {
        var bx = ix + 22 + p * (bs + 4), by = L.y + 52;
        ctx.save();
        ctx.fillStyle = tr.color; ctx.globalAlpha = 0.9;
        ctx.beginPath(); ctx.arc(bx, by, bs * 0.5, 0, 7); ctx.fill();
        ctx.restore();
        icon(ctx, tr.icon, bx, by, bs * 0.32, "#fff");
      }
    }
  }
  function countCat(G, cat) {
    var n = 0; for (var i = 0; i < G.items.length; i++) if (G.items[i].cat === cat) n++; return n;
  }

  function drawItems(ctx, G, now) {
    for (var i = 0; i < G.items.length; i++) {
      var it = G.items[i];
      if (it.placed) continue;
      var bob = it.picked ? 0 : Math.sin(now / 700 + it.id) * 2;
      var sz = 26;
      ctx.save();
      ctx.shadowColor = "rgba(90,75,55,0.25)";
      ctx.shadowBlur = it.picked ? 16 : 8;
      ctx.shadowOffsetY = it.picked ? 6 : 3;
      rr(ctx, it.x - sz, it.y - sz + bob, sz * 2, sz * 2, 12);
      ctx.fillStyle = it.color; ctx.globalAlpha = 0.92; ctx.fill();
      ctx.restore();
      icon(ctx, it.icon, it.x, it.y + bob, sz * 0.55, "#fff");
    }
  }

  function drawBloom(ctx, G, now) {
    var cx = R.LOGW - 70, cy = R.TRAY.y - 70;
    var prog = G.total ? G.placedCount / G.total : 0;
    ctx.save();
    // 盆
    ctx.fillStyle = "#b9a07e";
    rr(ctx, cx - 22, cy + 36, 44, 22, 6); ctx.fill();
    // 茎
    var sh = 18 + prog * 46;
    ctx.strokeStyle = "#7c9a5e"; ctx.lineWidth = 4; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(cx, cy + 36); ctx.lineTo(cx, cy + 36 - sh); ctx.stroke();
    // 叶
    ctx.fillStyle = "#8aa66b";
    ctx.beginPath(); ctx.ellipse(cx - 12, cy + 36 - sh * 0.5, 12, 6, -0.6, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + 12, cy + 36 - sh * 0.7, 12, 6, 0.6, 0, 7); ctx.fill();
    // 花（朱柿唯一暖点，通关绽放）
    var bloom = G.status === "won" ? 1 : prog * 0.6;
    if (bloom > 0.02) {
      ctx.fillStyle = "#C4553B";
      ctx.shadowColor = "rgba(196,85,59,0.5)"; ctx.shadowBlur = 14;
      for (var k = 0; k < 6; k++) {
        var a = k * Math.PI / 3 + now / 3000;
        var fx = cx + Math.cos(a) * 9 * bloom, fy = cy + 36 - sh + Math.sin(a) * 9 * bloom;
        ctx.beginPath(); ctx.arc(fx, fy, 7 * bloom, 0, 7); ctx.fill();
      }
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#f4d35e";
      ctx.beginPath(); ctx.arc(cx, cy + 36 - sh, 6 * bloom, 0, 7); ctx.fill();
    }
    ctx.restore();
  }

  global.RoomRender = {
    draw: function (ctx, G, w, h, now) {
      drawBg(ctx, w, h, now);
      drawRoom(ctx, w, h);
      drawTrays(ctx, G, now);
      drawItems(ctx, G, now);
      drawBloom(ctx, G, now);
    },
    trayLayout: trayLayout,
    icon: icon
  };
})(typeof window !== "undefined" ? window : globalThis);
