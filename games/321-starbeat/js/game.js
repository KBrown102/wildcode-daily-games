/*
 * 碎星 · 一拍共鸣 (321-starbeat)
 * 纯逻辑核心：状态、物理、关卡生成、计分。可在 Node 下 require 做冒烟，
 * 也可在浏览器里挂到 window.Game321。
 * 渲染/音频/UI 全部外置，本文件零 DOM 依赖。
 */
(function (global) {
  "use strict";

  // —— 逻辑舞台尺寸（CSS 像素，渲染层再按 dpr/scale 放大）——
  const W = 900, H = 600;
  const PADDLE_W = 120, PADDLE_H = 16, PADDLE_Y = H - 42;
  const ORB_R = 9;
  const TOP = 64;            // 砖块区上边距
  const SIDE = 40;           // 砖块区左右边距
  const GAP = 6;             // 砖缝
  const BEAT = 1.1;          // 节拍周期（秒）
  const BEAT_WIN = 0.17;     // 踩拍窗口（秒）
  const ENERGY_MAX = 100;
  const LIVES = 3;

  // 8 关配置（speed 提一档让节奏更利落，前期砖数略减）
  const LEVELS = [
    { rows: 3, cols: 11, tough: 0.00, star: 2, speed: 380 },
    { rows: 4, cols: 11, tough: 0.16, star: 2, speed: 404 },
    { rows: 4, cols: 11, tough: 0.28, star: 3, speed: 428 },
    { rows: 5, cols: 11, tough: 0.38, star: 3, speed: 452 },
    { rows: 5, cols: 11, tough: 0.44, star: 3, speed: 476 },
    { rows: 6, cols: 13, tough: 0.50, star: 3, speed: 500 },
    { rows: 7, cols: 13, tough: 0.56, star: 4, speed: 524 },
    { rows: 8, cols: 13, tough: 0.62, star: 4, speed: 552 },
  ];

  // —— 可复现随机数（LCG）——
  function makeRng(seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function lvlConfig(n) { return LEVELS[Math.max(0, Math.min(LEVELS.length - 1, n))]; }

  // 生成一关的砖块
  function genLevel(n) {
    const cfg = lvlConfig(n);
    const rng = makeRng(1000 + n * 97 + 7);
    const cols = cfg.cols, rows = cfg.rows;
    const bw = (W - SIDE * 2 - GAP * (cols - 1)) / cols;
    const bh = 22;
    const bricks = [];
    let id = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        let hp = 1, type = "normal";
        if (rng() < cfg.tough) { hp = 2 + (rng() < 0.4 ? 1 : 0); type = "tough"; }
        bricks.push({
          id: id++, col: c, row: r,
          x: SIDE + c * (bw + GAP), y: TOP + r * (bh + GAP),
          w: bw, h: bh, hp: hp, maxHp: hp, type: type, alive: true,
        });
      }
    }
    // 选 star 砖（优先上排、互不相邻太近）
    const flat = bricks.slice();
    const starN = Math.min(cfg.star, bricks.length);
    let placed = 0, guard = 0;
    const chosen = [];
    while (placed < starN && guard < 500) {
      guard++;
      const b = flat[(rng() * flat.length) | 0];
      if (b.type === "star") continue;
      if (chosen.some((o) => Math.abs(o.col - b.col) + Math.abs(o.row - b.row) <= 1)) continue;
      b.type = "star"; b.hp = 1; b.maxHp = 1;
      chosen.push(b); placed++;
    }
    return { bricks, bw, bh, starBricks: chosen.length, starTotal: chosen.length };
  }

  function createState(seed) {
    const st = {
      version: 1,
      rng: makeRng((seed >>> 0) || 12345),
      time: 0,
      state: "aim",            // aim | play | levelclear | win
      level: 0,
      lives: LIVES,
      livesLostThisLevel: 0,
      score: 0,               // 会话累计
      levelScore: 0,
      totalStars: 0,          // 跨关累计已接星
      levelStars: 0,          // 本关已接星
      starTotalThisLevel: 0,
      combo: 0,
      maxCombo: 0,
      energy: 0,
      charged: false,
      aimAngle: -Math.PI / 2, // 0=右, -PI/2=上
      paddle: { x: W / 2, w: PADDLE_W, h: PADDLE_H, y: PADDLE_Y, vx: 0 },
      orb: { x: W / 2, y: PADDLE_Y - ORB_R - 1, vx: 0, vy: 0, r: ORB_R, live: false, charged: false, trail: [] },
      bricks: [],
      stars: [],               // 掉落中的星
      blasts: [],              // 脉冲爆炸特效
      pops: [],                // 碎裂粒子
      cleared: false,
      rating: 0,
      cfg: null,
    };
    loadLevel(st, 0, true);
    return st;
  }

  function loadLevel(st, n, keepMeta) {
    const L = genLevel(n);
    st.level = n;
    st.cfg = lvlConfig(n);
    st.bricks = L.bricks;
    st.starTotalThisLevel = L.starTotal;
    st.levelStars = 0;
    st.livesLostThisLevel = 0;
    st.levelScore = 0;
    st.combo = 0;
    st.maxCombo = 0;
    st.energy = 0;
    st.charged = false;
    st.stars = [];
    st.blasts = [];
    st.pops = [];
    st.lives = LIVES;
    st.cleared = false;
    st.state = "aim";
    resetOrbToPaddle(st);
    if (!keepMeta) { /* 重试时 meta 保留 */ }
  }

  function resetOrbToPaddle(st) {
    const p = st.paddle;
    st.orb.x = p.x;
    st.orb.y = p.y - st.orb.r - 1;
    st.orb.vx = 0; st.orb.vy = 0;
    st.orb.live = false;
    st.orb.charged = false;
    st.orb.trail = [];
    st.state = "aim";
  }

  function aliveBricks(st) {
    let n = 0;
    for (const b of st.bricks) if (b.alive) n++;
    return n;
  }

  function aliveSolid(st) {
    let n = 0;
    for (const b of st.bricks) if (b.alive) n++;
    return n;
  }

  // —— 玩家动作 ——
  function setPaddleTarget(st, x) {
    st.paddle.x = Math.max(st.paddle.w / 2, Math.min(W - st.paddle.w / 2, x));
  }

  function nudgeAim(st, d) {
    // d: -1 左 / +1 右，单位弧度
    const lim = Math.PI / 2 - 0.30;
    let a = st.aimAngle + d;
    // 限制在上半锥 [-PI+lim, -lim]
    a = Math.max(-Math.PI + lim, Math.min(-lim, a));
    st.aimAngle = a;
  }

  function launch(st) {
    if (st.state !== "aim") return false;
    const sp = st.cfg.speed;
    st.orb.vx = Math.cos(st.aimAngle) * sp;
    st.orb.vy = Math.sin(st.aimAngle) * sp;
    st.orb.live = true;
    st.state = "play";
    return true;
  }

  function triggerPulse(st) {
    if (!st.charged) return false;
    // 在下一次击砖时引爆；这里直接标记，由 breakBrick 处理
    st.orb.charged = true;
    return true;
  }

  // —— 击砖 ——
  function breakBrick(st, b, perfect) {
    b.hp -= 1;
    const hitX = b.x + b.w / 2, hitY = b.y + b.h / 2;
    if (b.hp <= 0) {
      b.alive = false;
      st.combo += 1;
      if (st.combo > st.maxCombo) st.maxCombo = st.combo;
      const base = 10 * b.maxHp;
      const mult = 1 + Math.min(st.combo, 60) * 0.05;
      let pts = base * mult * (perfect ? 1.5 : 1);
      pts = Math.round(pts);
      st.score += pts; st.levelScore += pts;
      // 脉冲能量
      st.energy = Math.min(ENERGY_MAX, st.energy + 4);
      if (st.energy >= ENERGY_MAX) st.charged = true;
      // 粒子
      spawnPops(st, hitX, hitY, b.type);
      // 星砖掉星
      if (b.type === "star") {
        st.stars.push({ x: hitX, y: hitY, vy: 60, r: 9, life: 6 });
      }
      // 脉冲引爆
      if (st.orb.charged) {
        st.orb.charged = false;
        st.charged = false;
        st.energy = 0;
        doBlast(st, st.orb.x, st.orb.y);
      }
    }
    return true;
  }

  function doBlast(st, cx, cy) {
    const R = 120;
    st.blasts.push({ x: cx, y: cy, r: 8, max: R, life: 0.35 });
    for (const b of st.bricks) {
      if (!b.alive) continue;
      const bx = b.x + b.w / 2, by = b.y + b.h / 2;
      const dx = bx - cx, dy = by - cy;
      if (dx * dx + dy * dy <= R * R) {
        b.alive = false;
        st.combo += 1;
        if (st.combo > st.maxCombo) st.maxCombo = st.combo;
        const pts = Math.round(10 * b.maxHp * (1 + Math.min(st.combo, 60) * 0.05));
        st.score += pts; st.levelScore += pts;
        spawnPops(st, bx, by, b.type);
        if (b.type === "star") st.stars.push({ x: bx, y: by, vy: 60, r: 9, life: 6 });
      }
    }
  }

  function spawnPops(st, x, y, type) {
    let col = "#7fd0ff";
    if (type === "star") col = "#ffce54";
    else if (type === "tough") col = "#ff7eb6";
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 90;
      st.pops.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.5, col });
    }
  }

  // 圆-矩形碰撞，返回法线或 null
  function circleRect(cx, cy, r, rx, ry, rw, rh) {
    const nx = Math.max(rx, Math.min(cx, rx + rw));
    const ny = Math.max(ry, Math.min(cy, ry + rh));
    const dx = cx - nx, dy = cy - ny;
    const d2 = dx * dx + dy * dy;
    if (d2 > r * r) return null;
    // 法线：若圆心在矩形内则取最小穿透轴
    if (d2 > 1e-9) {
      const d = Math.sqrt(d2);
      return { nx: dx / d, ny: dy / d, pen: r - d };
    }
    const left = cx - rx, right = rx + rw - cx, top = cy - ry, bot = ry + rh - cy;
    const m = Math.min(left, right, top, bot);
    if (m === left) return { nx: -1, ny: 0, pen: r + left };
    if (m === right) return { nx: 1, ny: 0, pen: r + right };
    if (m === top) return { nx: 0, ny: -1, pen: r + top };
    return { nx: 0, ny: 1, pen: r + bot };
  }

  function reflect(st, nx, ny) {
    const o = st.orb;
    const dot = o.vx * nx + o.vy * ny;
    o.vx -= 2 * dot * nx;
    o.vy -= 2 * dot * ny;
    // 归一化回恒定速度
    const sp = st.cfg.speed;
    const m = Math.hypot(o.vx, o.vy) || 1;
    o.vx = o.vx / m * sp; o.vy = o.vy / m * sp;
  }

  function beatPhase(t) {
    let p = t % BEAT; if (p < 0) p += BEAT;
    const d = Math.min(p, BEAT - p);
    return d;
  }

  // —— 主步进 ——
  // input: { paddleX?, paddleVX?, aimDelta?, launch?, pulse? }
  function step(st, dt, input) {
    input = input || {};
    dt = Math.min(0.05, dt); // 防卡顿大跳
    st.time += dt;

    // 输入：瞄准
    if (input.aimDelta) nudgeAim(st, input.aimDelta);
    if (typeof input.paddleX === "number") setPaddleTarget(st, input.paddleX);
    else if (input.paddleVX) {
      st.paddle.x = Math.max(st.paddle.w / 2, Math.min(W - st.paddle.w / 2, st.paddle.x + input.paddleVX * dt));
    }
    if (input.launch) launch(st);
    if (input.pulse) triggerPulse(st);

    // 粒子 / 特效始终推进
    for (const p of st.pops) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
    st.pops = st.pops.filter((p) => p.life > 0);
    for (const b of st.blasts) { b.r += (b.max - b.r) * Math.min(1, dt * 10); b.life -= dt; }
    st.blasts = st.blasts.filter((b) => b.life > 0);

    if (st.state === "aim") {
      // 球停在挡板上
      st.orb.x = st.paddle.x;
      st.orb.y = st.paddle.y - st.orb.r - 1;
      return;
    }
    if (st.state !== "play") return;

    const o = st.orb;
    const sp = st.cfg.speed;
    // 子步防穿透：每步位移不超过半径
    const dist = sp * dt;
    const steps = Math.max(1, Math.ceil(dist / (o.r * 0.8)));
    const sdt = dt / steps;

    for (let s = 0; s < steps; s++) {
      o.x += o.vx * sdt;
      o.y += o.vy * sdt;

      // 墙壁
      if (o.x - o.r < 0) { o.x = o.r; o.vx = Math.abs(o.vx); }
      if (o.x + o.r > W) { o.x = W - o.r; o.vx = -Math.abs(o.vx); }
      if (o.y - o.r < 0) { o.y = o.r; o.vy = Math.abs(o.vy); }

      // 挡板
      const p = st.paddle;
      if (o.vy > 0 && o.y + o.r >= p.y && o.y - o.r <= p.y + p.h &&
          o.x >= p.x - p.w / 2 - o.r && o.x <= p.x + p.w / 2 + o.r) {
        const off = (o.x - p.x) / (p.w / 2); // [-1,1]
        const ang = off * (Math.PI / 3); // 最大 60°
        o.vx = Math.sin(ang) * sp;
        o.vy = -Math.cos(ang) * sp;
        o.y = p.y - o.r - 0.5;
      }

      // 砖块
      for (const b of st.bricks) {
        if (!b.alive) continue;
        const hit = circleRect(o.x, o.y, o.r, b.x, b.y, b.w, b.h);
        if (hit) {
          // 推出
          o.x += hit.nx * (hit.pen + 0.5);
          o.y += hit.ny * (hit.pen + 0.5);
          reflect(st, hit.nx, hit.ny);
          const perfect = beatPhase(st.time) <= BEAT_WIN;
          breakBrick(st, b, perfect);
          break; // 每子步最多处理一块，避免连环误判
        }
      }

      // 落底
      if (o.y - o.r > H) { loseBall(st); break; }
    }

    // 轨迹
    o.trail.push({ x: o.x, y: o.y });
    if (o.trail.length > 14) o.trail.shift();

    // 掉落星
    for (const s of st.stars) {
      s.y += s.vy * dt;
      s.life -= dt;
      // 接住
      const p = st.paddle;
      if (s.y + s.r >= p.y && s.y - s.r <= p.y + p.h &&
          s.x >= p.x - p.w / 2 - s.r && s.x <= p.x + p.w / 2 + s.r) {
        s.caught = true;
        st.levelStars += 1; st.totalStars += 1;
        st.score += 50; st.levelScore += 50;
      }
    }
    st.stars = st.stars.filter((s) => !s.caught && s.life > 0 && s.y - s.r <= H + 20);

    // 过关判定
    if (aliveBricks(st) === 0 && st.state === "play") {
      winLevel(st);
    }
  }

  function loseBall(st) {
    st.lives -= 1;
    st.livesLostThisLevel += 1;
    st.combo = 0;
    st.energy = 0;
    st.charged = false;
    if (st.lives > 0) {
      resetOrbToPaddle(st);
    } else {
      // 本关失败：重试（零惩罚，低焦虑）
      loadLevel(st, st.level, true);
      st.totalStars -= st.levelStars; if (st.totalStars < 0) st.totalStars = 0;
    }
  }

  function winLevel(st) {
    // 评级
    let r = 1;
    const halfStar = Math.ceil(st.starTotalThisLevel / 2);
    if (st.levelStars >= halfStar && st.livesLostThisLevel <= 1) r = 2;
    if (st.starTotalThisLevel > 0 && st.levelStars >= st.starTotalThisLevel && st.livesLostThisLevel === 0) r = 3;
    else if (st.starTotalThisLevel === 0 && st.livesLostThisLevel === 0) r = 3;
    st.rating = r;
    st.cleared = true;
    if (st.level >= LEVELS.length - 1) {
      st.state = "win";
    } else {
      st.state = "levelclear";
    }
  }

  function nextLevel(st) {
    if (st.level >= LEVELS.length - 1) { st.state = "win"; return; }
    loadLevel(st, st.level + 1, true);
  }

  const API = {
    W, H, PADDLE_W, PADDLE_H, PADDLE_Y, ORB_R, BEAT, BEAT_WIN, ENERGY_MAX, LIVES,
    LEVELS,
    createState, loadLevel, genLevel,
    setPaddleTarget, nudgeAim, launch, triggerPulse,
    step, aliveBricks, aliveSolid, beatPhase, nextLevel,
  };

  if (typeof module !== "undefined" && module.exports) module.exports = API;
  global.Game321 = API;
})(typeof window !== "undefined" ? window : globalThis);
