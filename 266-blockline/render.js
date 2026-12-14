/* 266-blockline · 渲染层（Canvas 绘制 + 布局 + 指针命中） */
(function (root) {
'use strict';

const Lib = root.GameLib;

function roundRect(ctx, x, y, w, h, r){
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function shade(hex, amt){
  // amt>0 提亮, <0 压暗
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  r = Math.max(0, Math.min(255, Math.round(r + 255 * amt)));
  g = Math.max(0, Math.min(255, Math.round(g + 255 * amt)));
  b = Math.max(0, Math.min(255, Math.round(b + 255 * amt)));
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

const R = {
  canvas: null, ctx: null, dpr: 1,
  W: 0, H: 0,
  L: null,

  init(canvas){
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  },

  resize(cssW, cssH, dpr){
    this.dpr = dpr;
    this.W = cssW; this.H = cssH;
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    this.canvas.style.width = cssW + 'px';
    this.canvas.style.height = cssH + 'px';
    this.computeLayout();
  },

  computeLayout(){
    const p = Math.round(Math.min(this.W, this.H) * 0.03) + 6;
    const gap = Math.round(Math.min(this.W, this.H) * 0.04) + 10;
    // 底部托盘区高度
    const trayH = Math.round(Math.min(this.W * 0.42, this.H * 0.30));
    let boardSize = Math.min(this.W - 2 * p, this.H - trayH - 2 * p - gap);
    boardSize = Math.floor(boardSize);
    const cell = Math.floor(boardSize / Lib.COLS);
    // 用整数 cell 反推 board 实际尺寸，保证对齐
    const board = cell * Lib.COLS;
    const boardX = Math.floor((this.W - board) / 2);
    const boardY = p;
    const trayY = boardY + board + gap;
    this.L = {
      p, gap, cell, boardX, boardY, board, trayY, trayH,
      slotW: this.W / 3
    };
  },

  cellAtPoint(px, py){
    const L = this.L;
    if (!L) return null;
    if (px < L.boardX || px >= L.boardX + L.board || py < L.boardY || py >= L.boardY + L.board) return null;
    const c = Math.floor((px - L.boardX) / L.cell);
    const r = Math.floor((py - L.boardY) / L.cell);
    if (r < 0 || r >= Lib.ROWS || c < 0 || c >= Lib.COLS) return null;
    return { r, c };
  },

  trayAtPoint(px, py){
    const L = this.L;
    if (!L) return -1;
    if (py < L.trayY || py >= L.trayY + L.trayH) return -1;
    if (px < 0 || px >= this.W) return -1;
    const idx = Math.floor(px / L.slotW);
    return (idx >= 0 && idx < 3) ? idx : -1;
  },

  // 计算托盘里某块在其 slot 中的绘制原点
  trayPieceOrigin(slotIdx, shape){
    const L = this.L;
    const sz = Lib.shapeSize(shape);
    const pw = sz.w * L.cell, ph = sz.h * L.cell;
    const cx = L.slotW * (slotIdx + 0.5);
    const cy = L.trayY + L.trayH / 2;
    return { x: Math.round(cx - pw / 2), y: Math.round(cy - ph / 2), pw, ph };
  },

  // 由「有效指针坐标」反推落点左上角 anchor（含抓取偏移）
  anchorFromPoint(shape, grabR, grabC, effPx, effPy){
    const L = this.L;
    const c = Math.round((effPx - L.boardX) / L.cell) - grabC;
    const r = Math.round((effPy - L.boardY) / L.cell) - grabR;
    return { r, c };
  },

  drawCell(ctx, x, y, size, color, alpha){
    alpha = (alpha == null) ? 1 : alpha;
    ctx.save();
    ctx.globalAlpha = alpha;
    roundRect(ctx, x + 1.5, y + 1.5, size - 3, size - 3, Math.max(4, size * 0.18));
    ctx.fillStyle = color;
    ctx.fill();
    // 顶部高光
    ctx.globalAlpha = alpha * 0.28;
    roundRect(ctx, x + 1.5, y + 1.5, size - 3, (size - 3) * 0.42, Math.max(4, size * 0.18));
    ctx.fillStyle = shade(color, 0.45);
    ctx.fill();
    // 描边
    ctx.globalAlpha = alpha;
    roundRect(ctx, x + 1.5, y + 1.5, size - 3, size - 3, Math.max(4, size * 0.18));
    ctx.lineWidth = Math.max(1, size * 0.05);
    ctx.strokeStyle = shade(color, -0.25);
    ctx.stroke();
    ctx.restore();
  },

  draw(game, ui){
    const ctx = this.ctx, L = this.L;
    if (!ctx || !L) return;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.clearRect(0, 0, this.W, this.H);

    const bgGrad = ctx.createLinearGradient(0, 0, 0, this.H);
    bgGrad.addColorStop(0, '#1b2138');
    bgGrad.addColorStop(1, '#11162a');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, this.W, this.H);

    // 棋盘底格
    const board = game.getBoard();
    // 棋盘底板
    roundRect(ctx, L.boardX - 4, L.boardY - 4, L.board + 8, L.board + 8, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.fill();

    // 落点高亮（拖拽中且合法）
    if (ui.ghost && ui.ghost.valid){
      const g = ui.ghost;
      for (const [dr, dc] of Lib.SHAPES[g.shapeIdx]){
        const rr = g.anchorR + dr, cc = g.anchorC + dc;
        if (rr < 0 || rr >= Lib.ROWS || cc < 0 || cc >= Lib.COLS) continue;
        roundRect(ctx, L.boardX + cc * L.cell + 2, L.boardY + rr * L.cell + 2, L.cell - 4, L.cell - 4, 6);
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fill();
      }
    }

    for (let r = 0; r < Lib.ROWS; r++){
      for (let c = 0; c < Lib.COLS; c++){
        const x = L.boardX + c * L.cell, y = L.boardY + r * L.cell;
        if (board[r][c] === 0){
          roundRect(ctx, x + 2, y + 2, L.cell - 4, L.cell - 4, 4);
          ctx.fillStyle = 'rgba(255,255,255,0.05)';
          ctx.fill();
        } else {
          this.drawCell(ctx, x, y, L.cell, Lib.PALETTE[board[r][c] - 1]);
        }
      }
    }

    // 消除特效（在被清掉的位置闪一下）
    if (ui.effects){
      for (const fx of ui.effects){
        const a = 1 - fx.t;
        for (const cell of fx.cells){
          if (cell.r < 0 || cell.r >= Lib.ROWS || cell.c < 0 || cell.c >= Lib.COLS) continue;
          const x = L.boardX + cell.c * L.cell, y = L.boardY + cell.r * L.cell;
          this.drawCell(ctx, x, y, L.cell, Lib.PALETTE[cell.color - 1], a);
        }
      }
    }

    // 拖拽中的幽灵块（红=不合法，彩=合法）
    if (ui.ghost){
      const g = ui.ghost;
      const shape = Lib.SHAPES[g.shapeIdx];
      const color = g.valid ? Lib.PALETTE[g.colorIdx - 1] : '#e74c3c';
      for (const [dr, dc] of shape){
        const rr = g.anchorR + dr, cc = g.anchorC + dc;
        if (rr < -0.5 || rr >= Lib.ROWS || cc < -0.5 || cc >= Lib.COLS) continue;
        const x = L.boardX + cc * L.cell, y = L.boardY + rr * L.cell;
        this.drawCell(ctx, x, y, L.cell, color, 0.85);
        if (!g.valid){
          ctx.save();
          ctx.globalAlpha = 0.5;
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          const cx = x + L.cell / 2, cy = y + L.cell / 2;
          ctx.moveTo(cx - L.cell * 0.2, cy - L.cell * 0.2);
          ctx.lineTo(cx + L.cell * 0.2, cy + L.cell * 0.2);
          ctx.moveTo(cx + L.cell * 0.2, cy - L.cell * 0.2);
          ctx.lineTo(cx - L.cell * 0.2, cy + L.cell * 0.2);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // 托盘
    const tray = game.getTray();
    for (let i = 0; i < 3; i++){
      const t = tray[i];
      // slot 背景
      const sx = L.slotW * i;
      roundRect(ctx, sx + 8, L.trayY + 4, L.slotW - 16, L.trayH - 8, 14);
      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      ctx.fill();
      if (!t) continue;
      if (ui.dragging && ui.dragTray === i) continue; // 正在拖的这格不画原样
      const shape = Lib.SHAPES[t.shapeIdx];
      const o = this.trayPieceOrigin(i, shape);
      for (const [dr, dc] of shape){
        this.drawCell(ctx, o.x + dc * L.cell, o.y + dr * L.cell, L.cell, Lib.PALETTE[t.color - 1]);
      }
    }

    ctx.restore();
  }
};

root.BlockRender = R;
})(typeof window !== 'undefined' ? window : this);
