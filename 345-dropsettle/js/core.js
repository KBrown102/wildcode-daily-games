/*
 * 落安 · 一隅静 (DropSettle) — 核心物理与游戏逻辑（UMD，可被 Node 冒烟复用）
 * 纯逻辑：不含任何 DOM / Canvas / WebAudio。
 */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) module.exports = factory();
  else root.DropSettle = factory();
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  // —— 设计坐标系（竖屏）——
  const W = 760, H = 1120;
  const SPAWN_Y = 120;          // 落点生成高度（在容器顶之上）
  const G = 2400;               // 重力加速度 px/s^2
  const REST = 0.08;            // 碰撞回弹（低，安静）
  const FR = 0.05;              // 切向摩擦
  const SUB = 5;                // 子步
  const ITER = 8;               // 每子步松弛迭代
  const PACK = 0.72;            // 圆堆积效率（算 par 用）
  const SETTLE_V = 26;          // 视为静止的速度阈值

  // 果冻冷色调（去饱和海玻璃）
  const PALETTE = [
    "#7FB8C9", "#9CC9B8", "#A9B6D6", "#86C2B0",
    "#B7C2D9", "#8FBCAE", "#C2B6CF", "#7FB0C4",
  ];

  // —— 确定性随机 ——
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // —— 几何工具 ——
  function pointInPoly(x, y, verts) {
    let inside = false;
    for (let i = 0, j = verts.length - 1; i < verts.length; j = i++) {
      const xi = verts[i].x, yi = verts[i].y, xj = verts[j].x, yj = verts[j].y;
      if (((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }
  function closestOnSeg(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const len2 = dx * dx + dy * dy || 1e-6;
    let t = ((px - x1) * dx + (py - y1) * dy) / len2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return { x: x1 + t * dx, y: y1 + t * dy };
  }
  function polyArea(verts) {
    let a = 0;
    for (let i = 0, j = verts.length - 1; i < verts.length; j = i++) {
      a += (verts[j].x + verts[i].x) * (verts[j].y - verts[i].y);
    }
    return Math.abs(a / 2);
  }

  // —— 容器构造 ——
  // verts 顺时针；自动识别最上方那条边为开口（rim），其余边参与碰撞。
  function makeVessel(opts) {
    const verts = opts.verts;
    // 找 rim：平均 y 最小的那条边
    let rimIdx = 0, rimY = Infinity;
    for (let i = 0; i < verts.length; i++) {
      const a = verts[i], b = verts[(i + 1) % verts.length];
      const ay = (a.y + b.y) / 2;
      if (ay < rimY) { rimY = ay; rimIdx = i; }
    }
    const walls = [];
    for (let i = 0; i < verts.length; i++) {
      if (i === rimIdx) continue;
      const a = verts[i], b = verts[(i + 1) % verts.length];
      walls.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
    }
    const rimA = verts[rimIdx], rimB = verts[(rimIdx + 1) % verts.length];
    let bottomY = -Infinity, xMin = Infinity, xMax = -Infinity;
    verts.forEach(v => {
      if (v.y > bottomY) bottomY = v.y;
      if (v.x < xMin) xMin = v.x;
      if (v.x > xMax) xMax = v.x;
    });
    const fillY = opts.fillFrac != null ? (bottomY - (bottomY - rimY) * opts.fillFrac) : opts.fillY;
    return {
      verts, walls,
      rim: { xL: Math.min(rimA.x, rimB.x), xR: Math.max(rimA.x, rimB.x), y: rimY },
      bottomY, xMin, xMax, fillY,
      pegs: opts.pegs || [],
    };
  }

  // 形状原型（返回 verts）
  function shapeCup(cx, topY, botY, topH, botH) {
    return [
      { x: cx - topH, y: topY }, { x: cx + topH, y: topY },
      { x: cx + botH, y: botY }, { x: cx - botH, y: botY },
    ];
  }
  function shapeBowl(cx, topY, botY, topH, botH) {
    // 上宽下窄的圆底碗
    return [
      { x: cx - topH, y: topY }, { x: cx + topH, y: topY },
      { x: cx + botH, y: botY - botH * 0.5 }, { x: cx, y: botY },
      { x: cx - botH, y: botY - botH * 0.5 },
    ];
  }
  function shapeBottle(cx, topY, botY, neckH, bodyH, bodyTop) {
    const neckBot = bodyTop;
    return [
      { x: cx - neckH, y: topY }, { x: cx + neckH, y: topY },
      { x: cx + neckH, y: neckBot }, { x: cx + bodyH, y: botY - 30 },
      { x: cx + bodyH, y: botY }, { x: cx - bodyH, y: botY },
      { x: cx - bodyH, y: botY - 30 }, { x: cx - neckH, y: neckBot },
    ];
  }
  function shapeFunnel(cx, topY, botY, topH, botH) {
    return [
      { x: cx - topH, y: topY }, { x: cx + topH, y: topY },
      { x: cx + botH, y: botY }, { x: cx - botH, y: botY },
    ];
  }
  function shapeVase(cx, topY, botY, neckH, midH, botH) {
    const neckBot = topY + (botY - topY) * 0.28;
    const midY = topY + (botY - topY) * 0.62;
    return [
      { x: cx - neckH, y: topY }, { x: cx + neckH, y: topY },
      { x: cx + neckH, y: neckBot }, { x: cx + midH, y: midY },
      { x: cx + botH, y: botY }, { x: cx - botH, y: botY },
      { x: cx - midH, y: midY }, { x: cx - neckH, y: neckBot },
    ];
  }
  function shapeHull(cx, topY, botY, topH, botH) {
    // 船形：上窄下宽再收
    const midY = topY + (botY - topY) * 0.5;
    return [
      { x: cx - topH, y: topY }, { x: cx + topH, y: topY },
      { x: cx + botH, y: midY }, { x: cx + botH * 0.7, y: botY },
      { x: cx - botH * 0.7, y: botY }, { x: cx - botH, y: midY },
    ];
  }

  // —— 关卡定义 ——
  // 12 关，宽口造型（杯/碗/漏斗变体）保证可从顶部铺满；blobR 决定单次体量。
  function buildLevels() {
    const cx = W / 2;
    const defs = [
      { name: "杯", type: "cup", topY: 250, botY: 760, topH: 150, botH: 120, fill: 0.5, r: 40 },
      { name: "高杯", type: "cup", topY: 220, botY: 880, topH: 120, botH: 100, fill: 0.46, r: 36 },
      { name: "宽碗", type: "bowl", topY: 300, botY: 820, topH: 220, botH: 90, fill: 0.52, r: 42 },
      { name: "直罐", type: "cup", topY: 240, botY: 880, topH: 135, botH: 135, fill: 0.5, r: 38 },
      { name: "漏斗", type: "funnel", topY: 240, botY: 860, topH: 230, botH: 70, fill: 0.55, r: 38 },
      { name: "宽口锥", type: "cup", topY: 250, botY: 820, topH: 205, botH: 120, fill: 0.52, r: 40 },
      { name: "浅盆", type: "bowl", topY: 360, botY: 700, topH: 245, botH: 95, fill: 0.55, r: 42 },
      { name: "杯·中柱", type: "cup", topY: 250, botY: 820, topH: 175, botH: 150, fill: 0.52, r: 38, peg: { x: cx, y: 560, r: 46 } },
      { name: "罐·双珠", type: "cup", topY: 240, botY: 900, topH: 150, botH: 150, fill: 0.52, r: 38, peg: { x: cx - 95, y: 640, r: 40 }, peg2: { x: cx + 95, y: 720, r: 40 } },
      { name: "碗·偏柱", type: "bowl", topY: 300, botY: 860, topH: 230, botH: 95, fill: 0.54, r: 40, peg: { x: cx + 70, y: 600, r: 44 } },
      { name: "高杯·细", type: "cup", topY: 210, botY: 940, topH: 100, botH: 86, fill: 0.5, r: 33 },
      { name: "深锥", type: "funnel", topY: 220, botY: 940, topH: 245, botH: 80, fill: 0.56, r: 38 },
    ];
    const levels = defs.map((d, i) => {
      let verts;
      if (d.type === "cup") verts = shapeCup(cx, d.topY, d.botY, d.topH, d.botH);
      else if (d.type === "bowl") verts = shapeBowl(cx, d.topY, d.botY, d.topH, d.botH);
      else if (d.type === "bottle") verts = shapeBottle(cx, d.topY, d.botY, d.neckH, d.bodyH, d.bodyTop);
      else if (d.type === "funnel") verts = shapeFunnel(cx, d.topY, d.botY, d.topH, d.botH);
      else if (d.type === "vase") verts = shapeVase(cx, d.topY, d.botY, d.neckH, d.midH, d.botH);
      else verts = shapeHull(cx, d.topY, d.botY, d.topH, d.botH);
      const pegs = [];
      if (d.peg) pegs.push(d.peg);
      if (d.peg2) pegs.push(d.peg2);
      const v = makeVessel({ verts, fillFrac: d.fill, pegs });
      // 计算 needed（填充区面积 / 单球面积 / 堆积效率）
      const stepG = 6;
      let fillArea = 0;
      for (let gx = v.xMin; gx <= v.xMax; gx += stepG) {
        for (let gy = v.fillY; gy <= v.bottomY; gy += stepG) {
          if (pointInPoly(gx, gy, v.verts)) fillArea += stepG * stepG;
        }
      }
      const blobArea = Math.PI * d.r * d.r;
      const needed = Math.max(3, Math.ceil(fillArea / (blobArea * PACK)));
      return {
        id: i + 1, name: d.name, type: d.type, vessel: v, r: d.r,
        needed, topY: d.topY,
        par3: Math.round(needed * 1.25), par2: Math.round(needed * 1.85),
      };
    });
    return levels;
  }

  const LEVELS = buildLevels();

  // —— 游戏实例 ——
  function Game(levelIndex, seed) {
    this.levelIndex = levelIndex;
    this.level = LEVELS[levelIndex];
    this.rng = mulberry32((seed || 1) * 2654435761 + levelIndex * 40503);
    this.blobs = [];
    this.drops = 0;
    this.status = "playing"; // playing | won
    this.finalStars = 0;
    this.finalDrops = 0;
    this.t = 0;
    this.aimX = (this.level.vessel.rim.xL + this.level.vessel.rim.xR) / 2;
    this.winDelay = 0;
  }
  Game.prototype.setAim = function (x) {
    const r = this.level.r;
    const lo = this.level.vessel.rim.xL + r, hi = this.level.vessel.rim.xR - r;
    this.aimX = x < lo ? lo : x > hi ? hi : x;
  };
  Game.prototype.drop = function () {
    if (this.status !== "playing") return null;
    const r = this.level.r;
    const b = {
      x: this.aimX, y: SPAWN_Y, vx: 0, vy: 60, r,
      color: PALETTE[Math.floor(this.rng() * PALETTE.length)],
      id: this.blobs.length,
    };
    this.blobs.push(b);
    this.drops++;
    return b;
  };
  Game.prototype._resolvePair = function (a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    let d = Math.sqrt(dx * dx + dy * dy);
    const min = a.r + b.r;
    if (d >= min) return;
    if (d < 1e-4) { d = 1e-4; }
    const nx = dx / d, ny = dy / d;
    const overlap = min - d;
    a.x -= nx * overlap * 0.5; a.y -= ny * overlap * 0.5;
    b.x += nx * overlap * 0.5; b.y += ny * overlap * 0.5;
  };
  Game.prototype._resolveSeg = function (b, s) {
    const c = closestOnSeg(b.x, b.y, s.x1, s.y1, s.x2, s.y2);
    const dx = b.x - c.x, dy = b.y - c.y;
    let d = Math.sqrt(dx * dx + dy * dy);
    if (d >= b.r) return;
    if (d < 1e-4) { d = 1e-4; }
    const nx = dx / d, ny = dy / d;
    const overlap = b.r - d;
    b.x += nx * overlap; b.y += ny * overlap;
  };
  Game.prototype._resolvePeg = function (b, p) {
    const dx = b.x - p.x, dy = b.y - p.y;
    let d = Math.sqrt(dx * dx + dy * dy);
    const min = b.r + p.r;
    if (d >= min) return;
    if (d < 1e-4) { d = 1e-4; }
    const nx = dx / d, ny = dy / d;
    const overlap = min - d;
    b.x += nx * overlap; b.y += ny * overlap;
  };
  Game.prototype.step = function (dt) {
    if (this.status === "won") return;
    if (dt > 1 / 30) dt = 1 / 30;
    this.t += dt;
    const blobs = this.blobs, v = this.level.vessel;
    // 积分（带空气阻尼）
    for (let i = 0; i < blobs.length; i++) {
      const b = blobs[i];
      b.px = b.x; b.py = b.y;
      b.vy += G * dt;
      b.vx *= 0.999; b.vy *= 0.999;
      b.x += b.vx * dt; b.y += b.vy * dt;
    }
    // 位置约束迭代（PBD）
    for (let it = 0; it < ITER; it++) {
      for (let i = 0; i < blobs.length; i++) {
        for (let j = i + 1; j < blobs.length; j++) this._resolvePair(blobs[i], blobs[j]);
      }
      for (let i = 0; i < blobs.length; i++) {
        const b = blobs[i];
        for (let k = 0; k < v.walls.length; k++) this._resolveSeg(b, v.walls[k]);
        for (let k = 0; k < v.pegs.length; k++) this._resolvePeg(b, v.pegs[k]);
      }
    }
    // 由位移反推速度 + 位移钳制（防求解器把球弹飞）+ 阻尼 + 限速
    for (let i = 0; i < blobs.length; i++) {
      const b = blobs[i];
      let mvx = b.x - b.px, mvy = b.y - b.py;
      const maxMove = b.r * 0.6;
      const mlen = Math.sqrt(mvx * mvx + mvy * mvy);
      if (mlen > maxMove) { mvx *= maxMove / mlen; mvy *= maxMove / mlen; }
      b.vx = mvx / dt * 0.985;
      b.vy = mvy / dt * 0.985;
      const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
      if (sp > 1400) { b.vx *= 1400 / sp; b.vy *= 1400 / sp; }
    }
    // 移除掉到容器外、落到画面外的球（自清洁）
    this.blobs = this.blobs.filter(b => b.y < H + 120 && b.x > -120 && b.x < W + 120);
    // 胜利判定：填充线以下球数达标且基本静止
    if (this._checkWin()) {
      this.winDelay += dt;
      if (this.winDelay > 0.4) this._win();
    } else {
      this.winDelay = 0;
    }
  };
  Game.prototype._columnSurface = function () {
    // 采样各列在容器内最高球的 y（越小越高）—— 仅用于提示
    const v = this.level.vessel;
    const r = this.level.r;
    const cols = 13;
    const x0 = v.xMin + r, x1 = v.xMax - r;
    const surfs = [];
    for (let c = 0; c < cols; c++) {
      const x = x0 + (x1 - x0) * (c / (cols - 1));
      let topY = v.bottomY; // 默认底部
      for (let i = 0; i < this.blobs.length; i++) {
        const b = this.blobs[i];
        if (Math.abs(b.x - x) <= r && pointInPoly(b.x, b.y, v.verts)) {
          if (b.y < topY) topY = b.y;
        }
      }
      surfs.push(v.bottomY - topY); // 高度
    }
    return surfs;
  };
  // 落在容器内的球数量（圆球落下会堆成丘而非铺平，故以「容器内球数达标」判定，
  // 堆太高溢出开口会被清掉，逼玩家铺开——与 needed 一致）
  Game.prototype.countInside = function () {
    const v = this.level.vessel;
    let c = 0;
    for (let i = 0; i < this.blobs.length; i++) {
      const b = this.blobs[i];
      if (pointInPoly(b.x, b.y, v.verts)) c++;
    }
    return c;
  };
  Game.prototype._checkWin = function () {
    const need = this.level.needed;
    if (this.countInside() < Math.max(3, Math.round(need * 0.9))) return false;
    // 静止判定
    let maxV = 0;
    for (let i = 0; i < this.blobs.length; i++) {
      const b = this.blobs[i];
      const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
      if (sp > maxV) maxV = sp;
    }
    return maxV < SETTLE_V;
  };
  Game.prototype._win = function () {
    this.status = "won";
    this.finalDrops = this.drops;
    const need = this.level.needed;
    if (this.drops <= this.level.par3) this.finalStars = 3;
    else if (this.drops <= this.level.par2) this.finalStars = 2;
    else this.finalStars = 1;
  };
  Game.prototype.suggestX = function () {
    // 提示：填充最少的列（帮助均匀填满）
    const v = this.level.vessel;
    const r = this.level.r;
    const cols = 11;
    const x0 = v.xMin + r, x1 = v.xMax - r;
    let bestX = (x0 + x1) / 2, bestH = Infinity;
    for (let c = 0; c < cols; c++) {
      const x = x0 + (x1 - x0) * (c / (cols - 1));
      let topY = v.bottomY;
      for (let i = 0; i < this.blobs.length; i++) {
        const b = this.blobs[i];
        if (Math.abs(b.x - x) <= r && pointInPoly(b.x, b.y, v.verts)) {
          if (b.y < topY) topY = b.y;
        }
      }
      const hgt = v.bottomY - topY;
      if (hgt < bestH) { bestH = hgt; bestX = x; }
    }
    return bestX;
  };
  Game.prototype.progress = function () {
    return Math.min(1, this.countInside() / this.level.needed);
  };

  return {
    W, H, SPAWN_Y, G, LEVELS, PALETTE,
    Game, makeVessel, pointInPoly, mulberry32,
  };
});
