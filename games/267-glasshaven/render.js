/* 267-glasshaven · 渲染层（只读 GameLib 状态，零 DOM 依赖）
 * 在 index.html 中通过 window.RenderLib.render(ctx, G) 调用。
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.RenderLib = api;
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';

var W = 400, H = 720;
var CAB_X0 = 40, CAB_X1 = 360, CAB_Y0 = 96, CAB_Y1 = 432;
var SHELF_X0 = 50, SHELF_X1 = 350, SHELF_H = 44;
var TRAY_Y0 = 472, TRAY_Y1 = 706;
var TRAY_VIEW_X0 = 40, TRAY_VIEW_X1 = 360, TRAY_VIEW_W = TRAY_VIEW_X1 - TRAY_VIEW_X0;
var TRAY_ROWS = 2, TRAY_CELL_W = 78, TRAY_ROW_H = 76;
var TRAY_Y_CENTER = (TRAY_Y0 + TRAY_Y1) / 2;
var TRAY_ROW0_Y = TRAY_Y_CENTER - TRAY_ROW_H / 2;
var TRAY_ROW1_Y = TRAY_Y_CENTER + TRAY_ROW_H / 2;
var ITEM_R = 30;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBackground(ctx) {
  var g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#f6f3e9');
  g.addColorStop(0.55, '#eef3ea');
  g.addColorStop(1, '#e6efe6');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // 柔和光晕
  var rg = ctx.createRadialGradient(W / 2, 230, 40, W / 2, 230, 360);
  rg.addColorStop(0, 'rgba(255,255,255,0.55)');
  rg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, W, H);
}

function drawCabinet(ctx, G) {
  // 柜体玻璃
  ctx.save();
  roundRect(ctx, CAB_X0, CAB_Y0 - 18, CAB_X1 - CAB_X0, (CAB_Y1 - CAB_Y0) + 36, 18);
  var cg = ctx.createLinearGradient(0, CAB_Y0, 0, CAB_Y1);
  cg.addColorStop(0, 'rgba(214,232,228,0.55)');
  cg.addColorStop(1, 'rgba(190,214,210,0.35)');
  ctx.fillStyle = cg;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(120,150,140,0.55)';
  ctx.stroke();
  // 高光
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(CAB_X0 + 8, CAB_Y0 - 10, 26, CAB_Y1 - CAB_Y0 + 20);
  ctx.restore();
}

function drawShelf(ctx, shelf, G, level) {
  var cap = G.perCatFor(level);
  var sx = SHELF_X0, sy = shelf.cy - SHELF_H / 2, sw = SHELF_X1 - SHELF_X0, sh = SHELF_H;
  var ox = shelf.shake > 0 ? Math.sin(shelf.shake * 30) * 3 : 0;
  ctx.save();
  ctx.translate(ox, 0);
  // 玻璃格条
  roundRect(ctx, sx, sy, sw, sh, 10);
  var sg = ctx.createLinearGradient(0, sy, 0, sy + sh);
  sg.addColorStop(0, 'rgba(255,255,255,0.60)');
  sg.addColorStop(1, 'rgba(225,238,235,0.35)');
  ctx.fillStyle = sg;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.stroke();
  // 折射辉光
  if (shelf.glow > 0) {
    ctx.save();
    ctx.shadowColor = shelf.color;
    ctx.shadowBlur = 26 * shelf.glow;
    roundRect(ctx, sx, sy, sw, sh, 10);
    ctx.strokeStyle = shelf.color;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // 类别标签 + 色点（左侧）
  ctx.save();
  ctx.translate(ox, 0);
  ctx.fillStyle = shelf.color;
  ctx.beginPath();
  ctx.arc(sx - 14, shelf.cy, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5c6b63';
  ctx.font = '13px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(shelf.name, sx - 24, shelf.cy);
  // 容量点
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(92,107,99,0.5)';
  ctx.fillText(shelf.items.length + '/' + cap, SHELF_X1 + 8, shelf.cy);
  ctx.restore();

  // 已放置物品
  for (var i = 0; i < shelf.items.length; i++) {
    var it = G.getItem(shelf.items[i]);
    if (it) drawItem(ctx, it.cat, it.x, it.y, 1, 1);
  }
}

function drawItem(ctx, cat, x, y, scale, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha == null ? 1 : alpha;
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  var r = ITEM_R;
  if (cat === 'succ') {
    // 多肉：陶盆 + 莲座绿叶
    ctx.fillStyle = '#d98b5f';
    roundRect(ctx, -14, 6, 28, 16, 5); ctx.fill();
    ctx.fillStyle = '#7bbf6a';
    for (var a = 0; a < 7; a++) {
      var ang = -Math.PI / 2 + (a - 3) * 0.42;
      ctx.save();
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.ellipse(0, -6, 6, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#9ed68c';
    ctx.beginPath(); ctx.arc(0, -6, 5, 0, Math.PI * 2); ctx.fill();
  } else if (cat === 'vine') {
    ctx.fillStyle = '#c7a07a';
    roundRect(ctx, -13, 8, 26, 14, 4); ctx.fill();
    ctx.strokeStyle = '#3fae8f'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 8); ctx.quadraticCurveTo(-12, -6, -4, -16); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 8); ctx.quadraticCurveTo(12, -4, 6, -18); ctx.stroke();
    ctx.fillStyle = '#5fd0a8';
    ctx.beginPath(); ctx.ellipse(-4, -16, 5, 3, -0.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(6, -18, 5, 3, 0.6, 0, Math.PI * 2); ctx.fill();
  } else if (cat === 'jar') {
    // 玻璃瓶 + 暖光
    ctx.fillStyle = 'rgba(232,176,75,0.85)';
    roundRect(ctx, -12, -14, 24, 30, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,236,180,0.9)';
    roundRect(ctx, -7, -10, 14, 22, 5); ctx.fill();
    ctx.fillStyle = '#fff4cf';
    ctx.beginPath(); ctx.arc(0, -2, 4, 0, Math.PI * 2); ctx.fill();
  } else if (cat === 'stone') {
    ctx.fillStyle = '#9aa0a6';
    ctx.beginPath(); ctx.ellipse(0, 4, 16, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7f868c';
    ctx.beginPath(); ctx.ellipse(-3, 2, 9, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8fbf7a';
    ctx.beginPath(); ctx.ellipse(6, -4, 5, 3, 0, 0, Math.PI * 2); ctx.fill();
  } else if (cat === 'lamp') {
    ctx.fillStyle = '#8a6a4a';
    roundRect(ctx, -8, 8, 16, 10, 3); ctx.fill();
    ctx.strokeStyle = '#8a6a4a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(0, -8); ctx.stroke();
    ctx.fillStyle = 'rgba(240,163,94,0.9)';
    ctx.beginPath(); ctx.arc(0, -10, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,224,170,0.9)';
    ctx.beginPath(); ctx.arc(0, -10, 5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawTrayBase(ctx, G) {
  // 托盘容器底板
  ctx.save();
  roundRect(ctx, TRAY_VIEW_X0, TRAY_Y0, TRAY_VIEW_W, TRAY_Y1 - TRAY_Y0, 18);
  var bg = ctx.createLinearGradient(0, TRAY_Y0, 0, TRAY_Y1);
  bg.addColorStop(0, 'rgba(246,243,233,0.55)');
  bg.addColorStop(1, 'rgba(235,242,233,0.45)');
  ctx.fillStyle = bg; ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(120,150,140,0.35)';
  ctx.stroke();
  ctx.restore();
}

function drawTrayItems(ctx, G) {
  ctx.save();
  // 用容器形状裁剪，只显示边界内的物品
  roundRect(ctx, TRAY_VIEW_X0, TRAY_Y0, TRAY_VIEW_W, TRAY_Y1 - TRAY_Y0, 18);
  ctx.clip();
  ctx.translate(G.trayScrollX || 0, 0);
  for (var i = 0; i < G.items.length; i++) {
    var it = G.items[i];
    if (it.placed) continue;
    if (G.drag && G.drag.id === it.id) continue; // 拖动中的单独画
    var bob = Math.sin(it.bob) * 2;
    drawItem(ctx, it.cat, it.x, it.y + bob, 1, 1);
  }
  ctx.restore();
}

function drawTrayEdges(ctx, G) {
  // 左右边界线
  ctx.save();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.moveTo(TRAY_VIEW_X0 + 1, TRAY_Y0 + 12); ctx.lineTo(TRAY_VIEW_X0 + 1, TRAY_Y1 - 12); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(TRAY_VIEW_X1 - 1, TRAY_Y0 + 12); ctx.lineTo(TRAY_VIEW_X1 - 1, TRAY_Y1 - 12); ctx.stroke();

  // 可滚动提示箭头
  var cw = (typeof G.trayContentWidth === 'function') ? G.trayContentWidth() : 0;
  if (cw > TRAY_VIEW_W) {
    ctx.fillStyle = 'rgba(92,107,99,0.45)';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if ((G.trayScrollX || 0) < 0) ctx.fillText('<', TRAY_VIEW_X0 + 16, TRAY_Y_CENTER);
    if ((G.trayScrollX || 0) > -(cw - TRAY_VIEW_W)) ctx.fillText('>', TRAY_VIEW_X1 - 16, TRAY_Y_CENTER);
  }
  ctx.restore();
}

function drawDrag(ctx, G) {
  if (!G.drag) return;
  var it = G.getItem(G.drag.id);
  if (!it) return;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.25)';
  ctx.shadowBlur = 14; ctx.shadowOffsetY = 6;
  drawItem(ctx, it.cat, G.drag.x, G.drag.y, 1.12, 1);
  ctx.restore();
}

function drawParticles(ctx, G) {
  for (var i = 0; i < G.particles.length; i++) {
    var p = G.particles[i];
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = 'hsl(' + p.hue + ',80%,62%)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawHUD(ctx, G) {
  ctx.fillStyle = '#46554c';
  ctx.font = 'bold 18px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('第 ' + G.level + ' 关', 24, 40);
  ctx.textAlign = 'center';
  ctx.fillText('和谐度 ' + G.score, W / 2, 40);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#8a978d';
  ctx.font = '14px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.fillText('最佳 ' + G.best, W - 24, 39);
  if (G.combo > 1) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e08a3c';
    ctx.font = 'bold 14px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillText('连击 ×' + G.combo, W / 2, 60);
  }
}

function drawHint(ctx, G) {
  if (G.phase !== 'play') return;
  ctx.fillStyle = 'rgba(92,107,99,0.65)';
  ctx.font = '14px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('拖动绿意，放进同色玻璃格 · 时间停在此刻', W / 2, 450);
}

function drawClearSweep(ctx, G) {
  // 柜内彩虹折射扫光
  ctx.save();
  roundRect(ctx, CAB_X0, CAB_Y0 - 18, CAB_X1 - CAB_X0, (CAB_Y1 - CAB_Y0) + 36, 18);
  ctx.clip();
  var bandX = CAB_X0 + (CAB_X1 - CAB_X0) * G.clearT;
  var grd = ctx.createLinearGradient(bandX - 60, 0, bandX + 60, 0);
  grd.addColorStop(0, 'rgba(255,80,80,0)');
  grd.addColorStop(0.5, 'rgba(120,200,255,0.35)');
  grd.addColorStop(1, 'rgba(120,255,180,0)');
  ctx.fillStyle = grd;
  ctx.fillRect(bandX - 60, CAB_Y0 - 20, 120, CAB_Y1 - CAB_Y0 + 40);
  ctx.restore();
}

function drawMenu(ctx, G) {
  ctx.fillStyle = 'rgba(246,243,233,0.82)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#3f5a48';
  ctx.font = 'bold 34px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.fillText('玻璃苗圃', W / 2, 220);
  ctx.fillStyle = '#6b7a70';
  ctx.font = '15px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.fillText('把散落的绿意，摆回它的玻璃格', W / 2, 256);
  ctx.fillStyle = '#8a978d';
  ctx.font = '13px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.fillText('光会穿过玻璃，散成一小段彩虹', W / 2, 282);
  // 开始按钮
  var bx = W / 2 - 80, by = 360, bw = 160, bh = 52;
  roundRect(ctx, bx, by, bw, bh, 26);
  var bg = ctx.createLinearGradient(0, by, 0, by + bh);
  bg.addColorStop(0, '#8fce8a'); bg.addColorStop(1, '#5fb37f');
  ctx.fillStyle = bg; ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('开始整理', W / 2, by + bh / 2);
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#8a978d';
  ctx.font = '13px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.fillText('最佳和谐度 ' + G.best, W / 2, 450);
  ctx.fillText('（点击/触摸任意处开始）', W / 2, 474);
}

function drawLevelClear(ctx, G) {
  ctx.fillStyle = 'rgba(238,243,238,0.9)';
  ctx.fillRect(0, 0, W, H);
  // 彩虹顶饰
  var rg = ctx.createLinearGradient(0, 150, W, 150);
  rg.addColorStop(0, '#ff8a8a'); rg.addColorStop(0.3, '#ffd27a');
  rg.addColorStop(0.6, '#8fe39a'); rg.addColorStop(1, '#8ab8ff');
  ctx.strokeStyle = rg; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(60, 170); ctx.quadraticCurveTo(W / 2, 120, W - 60, 170); ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#3f5a48';
  ctx.font = 'bold 26px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.fillText('这一面，亮了', W / 2, 250);
  ctx.fillStyle = '#5c6b63';
  ctx.font = '17px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.fillText('第 ' + G.level + ' 关 · 和谐度 ' + G.score, W / 2, 290);
  // 微诗
  ctx.fillStyle = '#46604e';
  ctx.font = '16px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.fillText(G.poem, W / 2, 340);
  if (G.errorsThisLevel === 0) {
    ctx.fillStyle = '#e08a3c';
    ctx.font = '14px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillText('✦ 完美归位 +50', W / 2, 372);
  }
  ctx.fillStyle = '#8a978d';
  ctx.font = '14px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.fillText('点击 / 触摸，摆下一面', W / 2, 430);
}

function render(ctx, G) {
  drawBackground(ctx);
  drawCabinet(ctx, G);
  for (var i = 0; i < G.shelves.length; i++) drawShelf(ctx, G.shelves[i], G, G.level);
  drawTrayBase(ctx, G);
  drawTrayItems(ctx, G);
  drawTrayEdges(ctx, G);
  drawDrag(ctx, G);
  drawParticles(ctx, G);
  if (G.phase === 'levelclear') drawClearSweep(ctx, G);
  drawHUD(ctx, G);
  drawHint(ctx, G);
  if (G.phase === 'menu') drawMenu(ctx, G);
  if (G.phase === 'levelclear') drawLevelClear(ctx, G);
}

return { render: render, drawItem: drawItem };
});
