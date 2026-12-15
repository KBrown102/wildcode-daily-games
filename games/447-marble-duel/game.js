/* ============================================================
 * 玻璃弹珠 · Marble Duel —— 447
 * 童年水泥地弹珠对决：粉笔圈、弹射母珠、把对手的弹珠撞出圈收进玻璃罐。
 * 母珠留在圈内才能连着弹；AI 陪练自适应；5 轮递进；9 种弹珠图鉴。
 * 零依赖零外链，file:// 直开。核心模拟（CORE）与 DOM/渲染分层，
 * Node 无头环境只暴露 CORE 供 harness 驱动。
 * ============================================================ */
(function () {
  "use strict";

  var DOM_OK = (typeof document !== "undefined") && (typeof window !== "undefined");

  /* ==================== 常量表 ==================== */

  /* 弹珠十八型（值越高越稀有） */
  var TYPES = [
    { id: 1,  name: "明珠",   value: 10,  tier: 0, glass: "#eef2f4", inner: "#cfd8dc", pat: "clear"   },
    { id: 2,  name: "蓝波子", value: 10,  tier: 0, glass: "#dfeaf2", inner: "#4a86c0", pat: "swirl"   },
    { id: 3,  name: "橘瓣",   value: 15,  tier: 0, glass: "#fbeedd", inner: "#e08a3c", pat: "petal"   },
    { id: 4,  name: "绿芯",   value: 15,  tier: 0, glass: "#e6f0e2", inner: "#5f9e56", pat: "core"    },
    { id: 5,  name: "猫眼",   value: 25,  tier: 1, glass: "#f4f0d8", inner: "#b7a23c", pat: "catseye" },
    { id: 6,  name: "花芯",   value: 40,  tier: 2, glass: "#fbe4ec", inner: "#c85a7c", pat: "flower"  },
    { id: 7,  name: "彩虹层", value: 60,  tier: 2, glass: "#f2f0ea", inner: "#7a68b8", pat: "rainbow" },
    { id: 8,  name: "金箔珠", value: 80,  tier: 3, glass: "#f8ecd2", inner: "#c9971f", pat: "gold"    },
    { id: 9,  name: "龙鳞珠", value: 120, tier: 4, glass: "#d8e4e0", inner: "#2f6e5e", pat: "dragon"  },
    { id: 10, name: "螺旋珠", value: 20,  tier: 1, glass: "#e8e4f2", inner: "#6a5ab0", pat: "spiral"  },
    { id: 11, name: "水波珠", value: 30,  tier: 1, glass: "#e0ecf2", inner: "#3f8fb0", pat: "wave"    },
    { id: 12, name: "星星珠", value: 50,  tier: 2, glass: "#f6ecd8", inner: "#d0a13e", pat: "star"    },
    { id: 13, name: "西瓜珠", value: 35,  tier: 1, glass: "#e6f2e0", inner: "#3f9e56", pat: "melon"   },
    { id: 14, name: "糖霜珠", value: 45,  tier: 2, glass: "#fbe8ee", inner: "#e07a9e", pat: "sugar"   },
    { id: 15, name: "蓝猫眼", value: 55,  tier: 2, glass: "#e0e8f4", inner: "#3a6ea8", pat: "catseye" },
    { id: 16, name: "双芯珠", value: 70,  tier: 3, glass: "#f4e6e0", inner: "#c85a3c", pat: "twin"    },
    { id: 17, name: "雪花珠", value: 90,  tier: 3, glass: "#e8f0f4", inner: "#7aa8c0", pat: "snow"    },
    { id: 18, name: "琥珀珠", value: 150, tier: 4, glass: "#f6e2c4", inner: "#b06a20", pat: "amber"   }
  ];
  var T = {};
  TYPES.forEach(function (t) { T[t.id] = t; });

  /* 玩家/对手母珠（玩家母珠样式可在换弹珠面板里选，spec 运行时替换） */
  var SHOOTER_P_BASE = { name: "青花母珠", glass: "#e8eef4", inner: "#3a6ea8", pat: "porcelain" };
  var SHOOTER_A = { name: "虎纹母珠", glass: "#f4e6cc", inner: "#a8682c", pat: "tiger" };

  /* 五个对手（轻叙事：开战/输/赢各一句） */
  var RIVALS = [
    { name: "二狗子",   taunt: "就你？先输三颗再说！", lose: "嘿……手气不好，手气不好！", win: "哈哈！弹珠归我喽——" },
    { name: "小胖",     taunt: "我这颗西瓜珠可不好撞！", lose: "哎呀，我的西瓜珠——！", win: "君子报仇，十年不晚！" },
    { name: "铁蛋",     taunt: "我这准头，弹无虚发。",   lose: "……让你三分，让你三分。",   win: "铁蛋出品，必属精品。" },
    { name: "丫丫",     taunt: "巷子里我可是最准的。",   lose: "好啦好啦，算你厉害。",     win: "回家练练再来吧～" },
    { name: "巷口大王", taunt: "这圈粉笔线，是我的地盘。", lose: "……明天！明天再战！",     win: "大王我笑纳了！" }
  ];

  /* 物理常量（世界单位：粉笔圈半径 R=300） */
  var R = 300;            // 粉笔圈半径
  var MR = 24;            // 普通弹珠半径
  var SR = 30;            // 母珠半径
  var MASS_M = 1;         // 弹珠质量
  var MASS_S = 1.7;       // 母珠质量
  var FRICTION = 1.55;    // 速度指数衰减率 /s
  var STOP_V = 10;        // 低于此速度视为静止
  var REST = 0.72;        // 碰撞恢复系数
  var V_MIN = 140;        // 最小弹速
  var V_MAX = 1150;       // 最大弹速
  var FIXED_DT = 1 / 120; // 物理固定步长
  var AI_THINK = 1.05;    // AI 思考秒数

  /* 连击倍率：一杆撞出 n 颗 */
  function comboMult(n) {
    if (n >= 4) return 3.2;
    if (n === 3) return 2.4;
    if (n === 2) return 1.6;
    return 1;
  }

  /* 五轮配置：aiTypes/pTypes 为弹珠型号；sigma 弧度误差；jitter 力度抖动 */
  var ROUND_CFG = [
    { aiN: 4, aiTypes: [1, 2, 1, 3],       pN: 4, pTypes: [1, 2, 3, 2],     sigma: 0.160, jitter: 0.16 },
    { aiN: 5, aiTypes: [1, 2, 3, 4, 10],   pN: 4, pTypes: [1, 2, 3, 4],     sigma: 0.120, jitter: 0.13 },
    { aiN: 5, aiTypes: [2, 3, 4, 11, 6],   pN: 5, pTypes: [1, 2, 3, 4, 5],  sigma: 0.095, jitter: 0.11 },
    { aiN: 5, aiTypes: [3, 4, 5, 6, 8],    pN: 5, pTypes: [2, 3, 4, 5, 1],  sigma: 0.095, jitter: 0.09 },
    { aiN: 6, aiTypes: [4, 5, 15, 6, 7, 9], pN: 6, pTypes: [1, 2, 3, 4, 5, 13], sigma: 0.082, jitter: 0.07 }
  ];

  /* 星级杆数阈值（bot 标定 [t2, t3]：≤t3 三星、≤t2 两星、赢即一星；bot 六种子 max=5/7/7/9/8） */
  var SHOT_STARS = [[8, 6], [10, 8], [9, 7], [10, 8], [11, 9]];
  function setShotStars(arr) { for (var i = 0; i < 5; i++) if (arr[i]) SHOT_STARS[i] = arr[i].slice(); }

  /* ==================== 工具 ==================== */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 14)) >>> 0) / 4294967296;
      return t;
    };
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function dist2(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }
  function len(x, y) { return Math.sqrt(x * x + y * y); }

  /* 高斯（Box-Muller，用确定性 rng） */
  function gauss(rng) {
    var u = 0, v = 0;
    while (u < 1e-9) u = rng();
    while (v < 1e-9) v = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  /* ==================== 布阵 ==================== */
  /* 在圈内带状区域摆弹珠：带偏置（owner 侧）、最小间距、不压母珠 */
  function placeMarbles(rng, count, types, biasY, avoid) {
    var out = [];
    var tries = 0;
    while (out.length < count && tries < 4000) {
      tries++;
      var ang = rng() * Math.PI * 2;
      var rad = Math.sqrt(rng()) * (R - MR - 34);
      var x = Math.cos(ang) * rad;
      var y = Math.sin(ang) * rad * 0.86 + biasY; // 椭圆带 + 侧偏置
      if (dist2(x, y, 0, 0) > (R - MR - 26) * (R - MR - 26)) continue;
      if (y * (biasY > 0 ? 1 : -1) < -R * 0.25) continue; // 不许深入对面半区
      var ok = true;
      for (var i = 0; i < avoid.length; i++) {
        if (dist2(x, y, avoid[i].x, avoid[i].y) < (MR * 2.35) * (MR * 2.35)) { ok = false; break; }
      }
      if (ok) for (var j = 0; j < out.length; j++) {
        if (dist2(x, y, out[j].x, out[j].y) < (MR * 2.35) * (MR * 2.35)) { ok = false; break; }
      }
      if (!ok) continue;
      out.push({ x: x, y: y, type: types[out.length % types.length] });
    }
    /* 兜底：摆不满就沿弧补位 */
    while (out.length < count) {
      var a2 = (out.length / Math.max(count, 1)) * Math.PI + (biasY > 0 ? 0.15 : Math.PI + 0.15);
      var rr = R * 0.42;
      out.push({ x: Math.cos(a2) * rr, y: biasY * 0.52 + Math.sin(a2) * rr * 0.6, type: types[out.length % types.length] });
    }
    return out;
  }

  /* ==================== 核心模拟 ==================== */
  /* sim.phase: p_aim → physics → settle → p_aim / a_think → physics → … / won / lost */
  function makeSim(roundIdx, seed) {
    var cfg = ROUND_CFG[clamp(roundIdx, 0, 4)];
    var rng = mulberry32((seed * 2654435761 + roundIdx * 97 + 13) >>> 0);

    var sim = {
      round: roundIdx, seed: seed, cfg: cfg,
      phase: "p_aim", turn: "P", ticks: 0, thinkT: 0,
      shotsP: 0, shotsA: 0, scoreP: 0,
      outsLast: 0, chainP: 0,
      collectedP: [],          // 本轮玩家收走的弹珠（type id）
      events: [],
      marbles: [],
      aiEffSigma: cfg.sigma,
      foulFlash: 0
    };

    /* 摆位（roll：滚动弧长，渲染层翻滚用） */
    var pShooter = { id: "ps", owner: "P", shooter: true, type: -1, x: 0, y: R * 0.68, vx: 0, vy: 0, alive: true, out: false, preX: 0, preY: R * 0.68, roll: 0 };
    var aShooter = { id: "as", owner: "A", shooter: true, type: -1, x: 0, y: -R * 0.68, vx: 0, vy: 0, alive: true, out: false, preX: 0, preY: -R * 0.68, roll: 0 };
    sim.marbles.push(pShooter, aShooter);
    var pT = placeMarbles(rng, cfg.pN, cfg.pTypes, R * 0.16, [pShooter, aShooter]);
    var aT = placeMarbles(rng, cfg.aiN, cfg.aiTypes, -R * 0.16, [pShooter, aShooter].concat(pT));
    pT.forEach(function (p, i) {
      sim.marbles.push({ id: "p" + i, owner: "P", shooter: false, type: p.type, x: p.x, y: p.y, vx: 0, vy: 0, alive: true, out: false, preX: 0, preY: 0, roll: 0 });
    });
    aT.forEach(function (p, i) {
      sim.marbles.push({ id: "a" + i, owner: "A", shooter: false, type: p.type, x: p.x, y: p.y, vx: 0, vy: 0, alive: true, out: false, preX: 0, preY: 0, roll: 0 });
    });

    sim.pShooter = pShooter;
    sim.aShooter = aShooter;

    function marbleR(m) { return m.shooter ? SR : MR; }
    function marbleM(m) { return m.shooter ? MASS_S : MASS_M; }
    function targetsLeft(owner) {
      var n = 0;
      for (var i = 0; i < sim.marbles.length; i++) {
        var m = sim.marbles[i];
        if (m.owner === owner && !m.shooter && m.alive) n++;
      }
      return n;
    }
    sim.targetsLeft = targetsLeft;

    function typeOf(m) {
      if (m.shooter) return m.owner === "P" ? (sim.shooterPSpec || SHOOTER_P_BASE) : SHOOTER_A;
      return T[m.type] || TYPES[0];
    }
    sim.typeOf = typeOf;

    /* ---- 发射（owner: 'P'|'A'；angle 世界弧度；power 0~1） ---- */
    sim.shoot = function (owner, angle, power) {
      if ((sim.phase !== "p_aim" && sim.phase !== "a_think") || sim.turn !== owner) return false;
      var sh = owner === "P" ? pShooter : aShooter;
      if (!sh.alive) return false;
      var p = clamp(power, 0, 1);
      var v = V_MIN + p * (V_MAX - V_MIN);
      sh.vx = Math.cos(angle) * v;
      sh.vy = Math.sin(angle) * v;
      sh.preX = sh.x; sh.preY = sh.y;
      sim.outsLast = 0;
      sim.phase = "physics";
      sim.lastOwner = owner;
      if (owner === "P") sim.shotsP++; else sim.shotsA++;
      sim.events.push({ ev: "flick", owner: owner, power: p });
      return true;
    };

    /* ---- 物理一步（内部固定步进） ---- */
    var acc = 0;
    sim.tick = function (dt) {
      dt = clamp(dt, 0, 0.1);
      if (sim.phase === "a_think") {
        sim.thinkT -= dt;
        if (sim.thinkT <= 0) { aiAim(); }
        return;
      }
      if (sim.phase !== "physics") return;
      acc += dt;
      var guard = 0;
      while (acc >= FIXED_DT && guard < 40) { acc -= FIXED_DT; physStep(FIXED_DT); guard++; }
      if (allAsleep()) {
        acc = 0;
        settle();
      }
    };

    function allAsleep() {
      for (var i = 0; i < sim.marbles.length; i++) {
        var m = sim.marbles[i];
        if (m.alive && (m.vx !== 0 || m.vy !== 0)) return false;
      }
      return true;
    }

    function physStep(h) {
      var damp = Math.exp(-h * FRICTION);
      var list = sim.marbles;
      /* 积分 + 摩擦 */
      for (var i = 0; i < list.length; i++) {
        var m = list[i];
        if (!m.alive) continue;
        if (m.vx !== 0 || m.vy !== 0) {
          m.x += m.vx * h;
          m.y += m.vy * h;
          m.vx *= damp; m.vy *= damp;
          var sp = len(m.vx, m.vy);
          if (sp < STOP_V) { m.vx = 0; m.vy = 0; }
          /* 翻滚：滚动弧长按自身半径累积（渲染层换成花纹旋转） */
          if (sp > 0) m.roll = (m.roll || 0) + (sp * h) / marbleR(m);
        }
        /* 出圈检测：中心过粉笔线即出局 */
        if (m.alive && dist2(m.x, m.y, 0, 0) > R * R) {
          m.alive = false; m.out = true;
          if (!m.shooter) {
            sim.outsLast++;
            sim.events.push({ ev: "out", by: sim.lastOwner, owner: m.owner, type: m.type, x: m.x, y: m.y, id: m.id });
          } else {
            sim.events.push({ ev: "shooterOut", owner: m.owner, x: m.x, y: m.y });
          }
        }
      }
      /* 圆盘碰撞（两两） */
      for (var a = 0; a < list.length; a++) {
        var A = list[a];
        if (!A.alive) continue;
        for (var b = a + 1; b < list.length; b++) {
          var B = list[b];
          if (!B.alive) continue;
          var dx = B.x - A.x, dy = B.y - A.y;
          var rr = marbleR(A) + marbleR(B);
          var d2 = dx * dx + dy * dy;
          if (d2 >= rr * rr || d2 === 0) continue;
          var d = Math.sqrt(d2);
          var nx = dx / d, ny = dy / d;
          /* 位置修正 */
          var overlap = rr - d;
          var mA = marbleM(A), mB = marbleM(B);
          var tot = mA + mB;
          A.x -= nx * overlap * (mB / tot);
          A.y -= ny * overlap * (mB / tot);
          B.x += nx * overlap * (mA / tot);
          B.y += ny * overlap * (mA / tot);
          /* 冲量 */
          var rvx = B.vx - A.vx, rvy = B.vy - A.vy;
          var vn = rvx * nx + rvy * ny;
          if (vn >= 0) continue;
          var imp = -(1 + REST) * vn / (1 / mA + 1 / mB);
          A.vx -= imp * nx / mA; A.vy -= imp * ny / mA;
          B.vx += imp * nx / mB; B.vy += imp * ny / mB;
          sim.events.push({ ev: "clack", strength: clamp(-vn / 500, 0.15, 1), x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 });
        }
      }
    }

    /* ---- 结算（顺序：先收/还 → 判额外回合 → 判胜负） ---- */
    function settle() {
      var outs = sim.outsLast;
      var shooter = sim.lastOwner === "P" ? pShooter : aShooter;
      var shooterIn = dist2(shooter.x, shooter.y, 0, 0) <= R * R;

      if (outs > 0 && sim.lastOwner === "P") {
        /* 收分与收集 */
        var mult = comboMult(outs);
        for (var i = 0; i < sim.marbles.length; i++) {
          var m = sim.marbles[i];
          if (m.out && m.owner === "A" && !m.scored) {
            m.scored = true;
            sim.scoreP += Math.round(T[m.type] ? T[m.type].value * mult : 10);
            sim.collectedP.push(m.type);
          }
        }
        sim.events.push({ ev: "gain", outs: outs, mult: mult, score: sim.scoreP });
      } else if (outs > 0) {
        sim.events.push({ ev: "aiGain", outs: outs });
      }

      /* 母珠出圈（含被对方撞出）→ 各自送回杆前位置（低惩罚），并推开重叠 */
      var lastShooter = sim.lastOwner === "P" ? pShooter : aShooter;
      [pShooter, aShooter].forEach(function (s) {
        if (!s.alive || dist2(s.x, s.y, 0, 0) > R * R) {
          s.x = s.preX; s.y = s.preY;
          s.alive = true; s.out = false;
          for (var pass = 0; pass < 8; pass++) {
            var moved = false;
            for (var k = 0; k < sim.marbles.length; k++) {
              var o = sim.marbles[k];
              if (!o.alive || o === s) continue;
              var dx2 = s.x - o.x, dy2 = s.y - o.y;
              var rr2 = marbleR(s) + marbleR(o);
              var dd = len(dx2, dy2);
              if (dd < rr2 && dd > 0.001) {
                s.x += (dx2 / dd) * (rr2 - dd + 0.5);
                s.y += (dy2 / dd) * (rr2 - dd + 0.5);
                moved = true;
              }
            }
            if (!moved) break;
          }
          if (s === lastShooter) {
            sim.events.push({ ev: "foul", owner: s.owner });
            sim.foulFlash = 1;
          } else {
            sim.events.push({ ev: "shooterBack", owner: s.owner });
          }
        }
      });

      /* 额外回合：撞出珠且母珠留圈内且对面还有珠 */
      var won = false, lost = false;
      if (targetsLeft("A") === 0) won = true;
      else if (targetsLeft("P") === 0) lost = true;

      if (won) {
        sim.phase = "won";
        sim.events.push({ ev: "won", shots: sim.lastOwner === "P" ? sim.shotsP : sim.shotsA });
        return;
      }
      if (lost) {
        sim.phase = "lost";
        sim.events.push({ ev: "lost" });
        return;
      }

      if (outs > 0 && shooterIn) {
        /* 连着弹 */
        if (sim.lastOwner === "P") { sim.turn = "P"; sim.phase = "p_aim"; sim.chainP++; }
        else { sim.turn = "A"; sim.phase = "a_think"; sim.thinkT = AI_THINK * 0.7; }
        sim.events.push({ ev: "extra", owner: sim.lastOwner });
      } else {
        sim.chainP = 0;
        if (sim.lastOwner === "P") { sim.turn = "A"; sim.phase = "a_think"; sim.thinkT = AI_THINK; }
        else { sim.turn = "P"; sim.phase = "p_aim"; }
      }
    }

    /* ---- AI：陪练自适应瞄准 ---- */
    function aiAim() {
      /* 橡皮筋：玩家领先 → AI 收紧；玩家落后 → AI 放水 */
      var knockedA = cfg.aiN - targetsLeft("A");
      var knockedP = cfg.pN - targetsLeft("P");
      var playerAhead = knockedA - knockedP;
      sim.aiEffSigma = cfg.sigma * clamp(1 - playerAhead * 0.08, 0.72, 1.40);
      var aim = aiPlan(aShooter, pShooter, sim.aiEffSigma, cfg.jitter, rng, sim);
      sim.shoot("A", aim.angle, aim.power);
    }

    sim.aiPlan = aiPlan;
    sim.marbleR = marbleR;
    sim.settle = settle; // 暴露给 bot 复用
    sim.placeRng = rng;
    return sim;
  }

  /* AI 选目标 + 出杆（独立函数，bot 复用）
     评分 = 价值 / 出圈代价 × 走廊质量：
     · 目标前被挡 → 几乎打不到目标，重罚
     · 目标后延续走廊里的弹珠会被连带撞出：对面的算连击红利，自家的重罚 */
  function aiPlan(myShooter, oppShooter, sigma, jitter, rng, sim) {
    var mySide = myShooter.owner;
    var candidates = [];
    for (var i = 0; i < sim.marbles.length; i++) {
      var m = sim.marbles[i];
      if (!m.alive || m.shooter || m.owner === mySide) continue;
      var dx = m.x - myShooter.x, dy = m.y - myShooter.y;
      var d = len(dx, dy) || 1;
      var ux = dx / d, uy = dy / d;
      var b = m.x * ux + m.y * uy;
      var c = m.x * m.x + m.y * m.y - R * R;
      var disc = b * b - c;
      var exitDist = disc > 0 ? Math.sqrt(disc) - b : R;
      /* 目标前走廊 */
      var blocked = 0;
      /* 目标后延续走廊（到出圈点为止） */
      var contOwn = 0, contOpp = 0;
      for (var j = 0; j < sim.marbles.length; j++) {
        var o = sim.marbles[j];
        if (!o.alive || o === m || o === myShooter) continue;
        var px = o.x - myShooter.x, py = o.y - myShooter.y;
        var t = px * ux + py * uy;
        var perp = Math.abs(px * uy - py * ux);
        var radO = marbleRad(o);
        var inCorridor = perp < MR + radO * 0.8;
        if (!inCorridor) continue;
        if (t < 0 || t > d - MR) continue;
        blocked++;
        continue;
      }
      /* 延续走廊：从目标再往外走到出圈点 */
      for (var j2 = 0; j2 < sim.marbles.length; j2++) {
        var o2 = sim.marbles[j2];
        if (!o2.alive || o2 === m || o2 === myShooter) continue;
        var rx = o2.x - m.x, ry = o2.y - m.y;
        var t2 = rx * ux + ry * uy;
        if (t2 <= MR * 0.5 || t2 > exitDist + MR) continue;
        var perp2 = Math.abs(rx * uy - ry * ux);
        if (perp2 > MR + marbleRad(o2) * 0.7) continue;
        if (o2.owner === mySide || o2.shooter) contOwn++;
        else contOpp++;
      }
      var val = (T[m.type] ? T[m.type].value : 10);
      /* 出圈距离惩罚陡一些：稳打近珠优先，减少废杆（bot 与 AI 共用此评分） */
      var score = val / (1 + exitDist / 62) / (1 + blocked * 8) * Math.pow(0.22, contOwn) * (1 + contOpp * 0.8);
      candidates.push({ m: m, d: d, exitDist: exitDist, score: score, blocked: blocked, contOwn: contOwn });
    }
    if (!candidates.length) return { angle: rng() * Math.PI * 2, power: 0.5 };
    candidates.sort(function (a, b2) { return b2.score - a.score; });
    /* 有干净目标就不打被挡的；全被挡时，改打弹道上第一颗对方珠 */
    var best = candidates[0];
    if (best.blocked > 0) {
      var clean = candidates.filter(function (x) { return x.blocked === 0; });
      if (clean.length) {
        best = clean[0];
      } else {
        var baseAng = Math.atan2(best.m.y - myShooter.y, best.m.x - myShooter.x);
        var bux = Math.cos(baseAng), buy = Math.sin(baseAng);
        var firstBlocker = null, tMin = 1e9;
        for (var j3 = 0; j3 < sim.marbles.length; j3++) {
          var o3 = sim.marbles[j3];
          if (!o3.alive || o3 === best.m || o3 === myShooter || o3.shooter || o3.owner === mySide) continue;
          var qx = o3.x - myShooter.x, qy = o3.y - myShooter.y;
          var tAlong = qx * bux + qy * buy;
          var perp3 = Math.abs(qx * buy - qy * bux);
          if (tAlong > 0 && tAlong < best.d - MR && perp3 < MR + marbleRad(o3) * 0.8 && tAlong < tMin) {
            tMin = tAlong; firstBlocker = o3;
          }
        }
        if (firstBlocker) {
          var fb = firstBlocker;
          var bb = fb.x * bux + fb.y * buy;
          var cc = fb.x * fb.x + fb.y * fb.y - R * R;
          var dd2 = bb * bb - cc;
          var fbExit = dd2 > 0 ? Math.sqrt(dd2) - bb : R;
          best = { m: fb, d: len(fb.x - myShooter.x, fb.y - myShooter.y), exitDist: fbExit, blocked: 0, contOwn: 0 };
        }
      }
    }
    var tgt = best.m;
    var base = Math.atan2(tgt.y - myShooter.y, tgt.x - myShooter.x);
    var angle = base + gauss(rng) * sigma;
    /* 力度：v0 = 摩擦耗在（母珠行距 + 目标滑出圈距）上的总量，重母珠正向传递≈1.08 留余量按 1.0 */
    var need = FRICTION * (best.d + best.exitDist + 60);
    var power = clamp(((need * (1 + (rng() * 2 - 1) * jitter)) - V_MIN) / (V_MAX - V_MIN), 0.18, 1);
    return { angle: angle, power: power, target: tgt };
  }
  function marbleRad(m) { return m.shooter ? SR : MR; }

  /* ==================== bot（标定/自测用） ==================== */
  /* 贪心玩家 bot：零误差瞄最佳目标，力度按解析给足 */
  function botPlan(sim) {
    var plan = aiPlan(sim.pShooter, sim.aShooter, 0.008, 0.02, sim.placeRng, sim);
    return plan;
  }

  /* ==================== 导出（无头） ==================== */
  var CORE = {
    TYPES: TYPES, T: T, ROUND_CFG: ROUND_CFG, RIVALS: RIVALS,
    R: R, MR: MR, SR: SR, V_MIN: V_MIN, V_MAX: V_MAX,
    makeSim: makeSim, aiPlan: aiPlan, botPlan: botPlan,
    comboMult: comboMult, setShotStars: setShotStars, SHOT_STARS: SHOT_STARS,
    mulberry32: mulberry32
  };

  if (!DOM_OK) {
    if (typeof module !== "undefined" && module.exports) module.exports = CORE;
    return;
  }

  /* ================================================================
   *  以下为浏览器层：渲染 + 输入 + UI
   * ================================================================ */

  var cv = document.getElementById("cv");
  var ctx = cv.getContext("2d");
  if (!ctx) return;

  var $ = function (id) { return document.getElementById(id); };
  var ui = {
    roundV: $("roundV"), jarV: $("jarV"),
    oppName: $("oppName"), oppLeft: $("oppLeft"),
    btnMute: $("btnMute"), hint: $("hint"), btnPause: $("btnPause"),
    ovHome: $("ovHome"), ovPause: $("ovPause"), ovClear: $("ovClear"), ovLost: $("ovLost"), ovEnd: $("ovEnd"),
    ovJar: $("ovJar"), ovPick: $("ovPick"), ovSign: $("ovSign"),
    homeBest: $("homeBest"), homeColl: $("homeColl"), homeJar: $("homeJar"),
    btnStart: $("btnStart"), btnNext: $("btnNext"), btnReplay: $("btnReplay"),
    btnRetry: $("btnRetry"), btnAgain: $("btnAgain"), btnHome2: $("btnHome2"),
    btnResume: $("btnResume"), btnRestart: $("btnRestart"), btnHome: $("btnHome"),
    btnSign: $("btnSign"), btnSignTake: $("btnSignTake"), signRow: $("signRow"), signNote: $("signNote"),
    btnPick: $("btnPick"), btnPickClose: $("btnPickClose"), pickGrid: $("pickGrid"),
    jarChip: $("jarChip"), btnJar2: $("btnJar2"), btnJarClose: $("btnJarClose"),
    clearStars: $("clearStars"), clearScore: $("clearScore"), clearNote: $("clearNote"), clearSay: $("clearSay"),
    lostSay: $("lostSay"),
    endScore: $("endScore"), endStars: $("endStars"), endNote: $("endNote"), endColl: $("endColl"),
    jarGrid: $("jarGrid"), toast: $("toast")
  };

  var IS_AUTO = /[?&]auto=1/.test(location.search);
  if (IS_AUTO) document.documentElement.classList.add("autoshot");

  /* ---------- 存储 ---------- */
  var LS = { best: "md_best", stars: "md_stars", coll: "md_coll", inv: "md_inv", shType: "md_shtype", sign: "md_sign", mute: "md_muted", jarLegacy: "md_jar" };
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  var best = parseInt(lsGet(LS.best) || "0", 10) || 0;
  var stars = [0, 0, 0, 0, 0];
  try {
    var ss = JSON.parse(lsGet(LS.stars) || "[]");
    if (Array.isArray(ss)) for (var si = 0; si < 5; si++) stars[si] = ss[si] | 0;
  } catch (e) {}
  var collection = {};
  try {
    var cc = JSON.parse(lsGet(LS.coll) || "[]");
    if (Array.isArray(cc)) cc.forEach(function (t) { collection[t] = 1; });
  } catch (e) {}

  /* 库存（按型号计数）。老档迁移：旧 jar 总数折成型号1 */
  var inv = {};
  try {
    var iv = JSON.parse(lsGet(LS.inv) || "null");
    if (iv && typeof iv === "object" && !Array.isArray(iv)) {
      for (var ik in iv) { var n = parseInt(iv[ik], 10) || 0; if (n > 0) inv[ik] = n; }
    }
  } catch (e) {}
  if (!Object.keys(inv).length) {
    var legacy = parseInt(lsGet(LS.jarLegacy) || "0", 10) || 0;
    if (legacy > 0) inv[1] = legacy;
    else { inv[1] = 6; inv[2] = 4; inv[3] = 2; } // 新手包
    saveInv();
  }
  function saveInv() { try { lsSet(LS.inv, JSON.stringify(inv)); } catch (e) {} }
  function invSum() { var n = 0; for (var k in inv) n += inv[k]; return n; }
  function invAdd(type, n) { inv[type] = (inv[type] || 0) + n; if (inv[type] <= 0) delete inv[type]; saveInv(); }
  function invHas(type) { return (inv[type] || 0) > 0; }

  /* 母珠样式：0=经典青花，>0=用对应型号外观 */
  var shType = parseInt(lsGet(LS.shType) || "0", 10) || 0;
  function shooterSpec() {
    if (shType > 0 && T[shType]) {
      var t = T[shType];
      return { name: t.name + "母珠", glass: t.glass, inner: t.inner, pat: t.pat };
    }
    return SHOOTER_P_BASE;
  }

  /* 签到 */
  function todayStr() {
    var d = new Date();
    return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
  }
  function signReady() { return lsGet(LS.sign) !== todayStr(); }
  /* 签到随机珠（按稀有度权重） */
  function rollSignMarbles() {
    var seed = 0;
    var ds = todayStr();
    for (var i = 0; i < ds.length; i++) seed = (seed * 131 + ds.charCodeAt(i)) >>> 0;
    var rng = mulberry32(seed);
    var w = rng(), pool;
    if (w < 0.55) pool = [1, 2, 3, 4];
    else if (w < 0.80) pool = [5, 10, 11, 13];
    else if (w < 0.93) pool = [6, 7, 12, 14, 15];
    else if (w < 0.985) pool = [8, 16, 17];
    else pool = [9, 18];
    var out = [];
    for (var j = 0; j < 3; j++) out.push(pool[Math.floor(rng() * pool.length) % pool.length]);
    return out;
  }

  var muted = lsGet(LS.mute) === "1";

  /* ---------- 音效 ---------- */
  var AC = null, master = null;
  function ensureAC() {
    if (!AC) {
      try {
        var Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return;
        AC = new Ctor();
        master = AC.createGain();
        master.gain.value = 0.9;
        master.connect(AC.destination);
      } catch (e) { AC = null; }
    }
    if (AC && AC.state === "suspended") { try { AC.resume(); } catch (e) {} }
  }
  function tone(freq, dur, type, gain, when, slide) {
    if (!AC || muted) return;
    try {
      var t0 = AC.currentTime + (when || 0);
      var o = AC.createOscillator(), g = AC.createGain();
      o.type = type || "triangle";
      o.frequency.setValueAtTime(freq, t0);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t0 + dur);
      g.gain.setValueAtTime(gain || 0.1, t0);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
      o.connect(g); g.connect(master);
      o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) {}
  }
  function noise(dur, gain, freq, when) {
    if (!AC || muted) return;
    try {
      var t0 = AC.currentTime + (when || 0);
      var n = Math.max(1, Math.floor(AC.sampleRate * dur));
      var buf = AC.createBuffer(1, n, AC.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      var src = AC.createBufferSource();
      src.buffer = buf;
      var f = AC.createBiquadFilter();
      f.type = "bandpass"; f.frequency.value = freq || 2400; f.Q.value = 0.8;
      var g = AC.createGain(); g.gain.value = gain || 0.1;
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0);
    } catch (e) {}
  }
  var PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.7, 1318.5];
  var SFX = {
    flick: function (p) { noise(0.05, 0.10 + p * 0.10, 1800); tone(170, 0.09, "sine", 0.10, 0, 0.6); },
    clack: function (s) { tone(1200 + s * 900 + Math.random() * 220, 0.035, "triangle", 0.05 + s * 0.11); noise(0.02, 0.03 + s * 0.05, 4200); },
    puff: function () { noise(0.13, 0.09, 700); },
    ding: function (tier) {
      var base = PENTA[clamp(tier + 1, 0, PENTA.length - 1)];
      tone(base, 0.16, "triangle", 0.12);
      tone(base * 1.5, 0.22, "sine", 0.07, 0.05);
      noise(0.04, 0.05, 5200);
    },
    gain: function (n) { for (var i = 0; i < Math.min(n, 4); i++) tone(660 + i * 120, 0.1, "triangle", 0.08, i * 0.07); },
    win: function () { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.16, "triangle", 0.11, i * 0.09); }); },
    lose: function () { tone(392, 0.22, "triangle", 0.09); tone(330, 0.3, "triangle", 0.09, 0.18); },
    foul: function () { tone(240, 0.12, "square", 0.05); }
  };

  function setMute(m) {
    muted = m;
    lsSet(LS.mute, m ? "1" : "0");
    ui.btnMute.classList.toggle("off", m);
    ui.btnMute.setAttribute("aria-label", m ? "取消静音" : "静音");
    if (window.BGM) BGM.setMuted(m);
  }

  /* ---------- 布局 ---------- */
  var W = 0, H = 0, dpr = 1;
  var view = { cx: 0, cy: 0, S: 1 }; // 世界→屏幕
  var groundTile = null;

  function layout() {
    var vw = Math.max(280, window.innerWidth || 390);
    var vh = Math.max(360, window.innerHeight || 780);
    dpr = Math.min(window.devicePixelRatio || 1, 2.6);
    W = vw; H = vh;
    cv.width = Math.round(vw * dpr);
    cv.height = Math.round(vh * dpr);
    cv.style.width = vw + "px";
    cv.style.height = vh + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    view.cx = W / 2;
    view.cy = H * 0.46;
    /* 缩放按直径算：圈 + 余量要完整放进 min(W*0.92, H*0.58) 里 */
    view.S = Math.min(W * 0.92, H * 0.58) / (2 * (R + 30));
    buildGround();
    buildChalk();
  }

  function w2sx(x) { return view.cx + x * view.S; }
  function w2sy(y) { return view.cy + y * view.S; }

  /* ---------- 预渲染：水泥地 ---------- */
  function buildGround() {
    var t = document.createElement("canvas");
    t.width = Math.max(2, Math.round(W)); t.height = Math.max(2, Math.round(H));
    var g = t.getContext("2d");
    var grad = g.createLinearGradient(0, 0, W * 0.3, H);
    grad.addColorStop(0, "#dcc9a4");
    grad.addColorStop(0.5, "#d3bd94");
    grad.addColorStop(1, "#c4ab7c");
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    /* 水泥斑点 */
    var rng = mulberry32(20261129);
    for (var i = 0; i < 420; i++) {
      var x = rng() * W, y = rng() * H;
      var a = 0.03 + rng() * 0.05;
      g.fillStyle = rng() > 0.5 ? "rgba(255,248,232," + a + ")" : "rgba(96,74,48," + a + ")";
      var r = 0.6 + rng() * 2.2;
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    /* 午后暖光斜照 */
    var lg = g.createLinearGradient(0, 0, W * 0.9, H * 0.7);
    lg.addColorStop(0, "rgba(255,214,150,0.20)");
    lg.addColorStop(0.5, "rgba(255,214,150,0.05)");
    lg.addColorStop(1, "rgba(255,214,150,0)");
    g.fillStyle = lg;
    g.fillRect(0, 0, W, H);
    /* 边缘压暗 */
    var vg = g.createRadialGradient(W / 2, H * 0.46, Math.min(W, H) * 0.25, W / 2, H * 0.5, Math.max(W, H) * 0.75);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(70,48,26,0.30)");
    g.fillStyle = vg;
    g.fillRect(0, 0, W, H);
    groundTile = t;
  }

  /* ---------- 预渲染：粉笔圈 ---------- */
  var chalkCv = null, chalkW = 0, chalkH = 0, chalkS = 0;
  function buildChalk() {
    var pxR = (R + 8) * view.S * 2 + 30;
    chalkCv = document.createElement("canvas");
    chalkCv.width = chalkCv.height = Math.max(2, Math.round(pxR));
    chalkW = chalkCv.width; chalkH = chalkCv.height;
    chalkS = view.S;
    var g = chalkCv.getContext("2d");
    var c = chalkCv.width / 2;
    var rng = mulberry32(777);
    /* 三层粉笔描：主圈 + 抖动副圈 + 粉尘 */
    for (var layer = 0; layer < 2; layer++) {
      g.beginPath();
      var wobbleBase = rng() * 6.28;
      for (var a = 0; a <= 362; a += 2) {
        var rad = (a * Math.PI) / 180;
        var rr = R * view.S * (layer ? 1.006 : 1) + Math.sin(rad * 9 + wobbleBase) * 1.8 + (rng() - 0.5) * 1.6;
        var x = c + Math.cos(rad) * rr, y = c + Math.sin(rad) * rr;
        if (a === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.closePath();
      g.strokeStyle = layer ? "rgba(255,252,240,0.35)" : "rgba(255,252,240,0.82)";
      g.lineWidth = layer ? 2.2 : 4.2;
      g.lineCap = "round";
      g.stroke();
    }
    /* 粉笔小刻痕 */
    for (var i = 0; i < 46; i++) {
      var ang2 = rng() * Math.PI * 2;
      var rr2 = R * view.S + (rng() - 0.5) * 6;
      g.fillStyle = "rgba(255,252,240," + (0.15 + rng() * 0.2) + ")";
      g.fillRect(c + Math.cos(ang2) * rr2, c + Math.sin(ang2) * rr2, 1.5 + rng() * 2, 1.5 + rng() * 2);
    }
  }

  /* ---------- 预渲染：弹珠精灵（分层：玻璃底不转，花纹随翻滚旋转） ---------- */
  var SPRB = {}, SPRP = {}; // 底 / 花纹
  var SPR = {};             // 合成整图（图鉴/飞行珠用）
  var SPR_SIZE = 120;

  function drawMarbleBase(g, cx, cy, rad, spec) {
    /* 玻璃底 */
    var grad = g.createRadialGradient(cx - rad * 0.35, cy - rad * 0.4, rad * 0.1, cx, cy, rad);
    grad.addColorStop(0, "rgba(255,255,255,0.95)");
    grad.addColorStop(0.35, spec.glass);
    grad.addColorStop(0.85, shade(spec.glass, -14));
    grad.addColorStop(1, shade(spec.glass, -30));
    g.fillStyle = grad;
    g.beginPath(); g.arc(cx, cy, rad, 0, 7); g.fill();
    /* 底部反光 */
    g.beginPath();
    g.ellipse(cx, cy + rad * 0.55, rad * 0.55, rad * 0.3, 0, 0, 7);
    g.fillStyle = "rgba(255,255,255,0.18)";
    g.fill();
    /* 高光（属于光源，不随珠翻滚） */
    g.beginPath();
    g.ellipse(cx - rad * 0.38, cy - rad * 0.42, rad * 0.30, rad * 0.20, -0.7, 0, 7);
    g.fillStyle = "rgba(255,255,255,0.85)";
    g.fill();
    g.beginPath();
    g.arc(cx + rad * 0.2, cy - rad * 0.55, rad * 0.07, 0, 7);
    g.fillStyle = "rgba(255,255,255,0.6)";
    g.fill();
    /* 描边 */
    g.beginPath(); g.arc(cx, cy, rad, 0, 7);
    g.strokeStyle = "rgba(70,50,30,0.35)";
    g.lineWidth = 1.5;
    g.stroke();
  }
  function shade(hex, amt) {
    var n = parseInt(hex.slice(1), 16);
    var r = clamp((n >> 16) + amt, 0, 255), gg = clamp(((n >> 8) & 255) + amt, 0, 255), b = clamp((n & 255) + amt, 0, 255);
    return "rgb(" + r + "," + gg + "," + b + ")";
  }
  function drawPattern(g, cx, cy, rad, spec) {
    var p = spec.pat;
    g.globalAlpha = 0.85;
    if (p === "clear") {
      for (var i = 0; i < 5; i++) {
        g.beginPath(); g.arc(cx + (i - 2) * rad * 0.22, cy + Math.sin(i * 2.1) * rad * 0.3, rad * 0.09, 0, 7);
        g.fillStyle = "rgba(255,255,255,0.5)"; g.fill();
      }
    } else if (p === "swirl" || p === "porcelain") {
      g.strokeStyle = spec.inner; g.lineWidth = rad * 0.16; g.lineCap = "round";
      for (var s = 0; s < 3; s++) {
        g.beginPath();
        var a0 = s * 2.1 + 0.4;
        g.arc(cx, cy, rad * (0.28 + s * 0.2), a0, a0 + 2.4);
        g.stroke();
      }
    } else if (p === "tiger") {
      g.strokeStyle = spec.inner; g.lineWidth = rad * 0.17; g.lineCap = "round";
      for (var t2 = 0; t2 < 4; t2++) {
        var aa = t2 * 1.62 + 0.3;
        g.beginPath();
        g.moveTo(cx + Math.cos(aa) * rad * 0.2, cy + Math.sin(aa) * rad * 0.2);
        g.lineTo(cx + Math.cos(aa + 0.25) * rad * 0.8, cy + Math.sin(aa + 0.25) * rad * 0.8);
        g.stroke();
      }
    } else if (p === "petal") {
      g.fillStyle = spec.inner;
      for (var pi = 0; pi < 5; pi++) {
        var pa = pi * 1.257;
        g.beginPath();
        g.ellipse(cx + Math.cos(pa) * rad * 0.42, cy + Math.sin(pa) * rad * 0.42, rad * 0.30, rad * 0.16, pa, 0, 7);
        g.fill();
      }
    } else if (p === "core") {
      g.beginPath(); g.arc(cx, cy, rad * 0.42, 0, 7);
      g.fillStyle = spec.inner; g.fill();
      g.beginPath(); g.arc(cx - rad * 0.12, cy - rad * 0.12, rad * 0.18, 0, 7);
      g.fillStyle = "rgba(255,255,255,0.35)"; g.fill();
    } else if (p === "catseye") {
      g.strokeStyle = spec.inner; g.lineWidth = rad * 0.20; g.lineCap = "round";
      g.beginPath();
      g.moveTo(cx - rad * 0.62, cy - rad * 0.1);
      g.quadraticCurveTo(cx, cy + rad * 0.3, cx + rad * 0.62, cy - rad * 0.1);
      g.stroke();
      g.beginPath();
      g.moveTo(cx - rad * 0.5, cy + rad * 0.28);
      g.quadraticCurveTo(cx, cy + rad * 0.62, cx + rad * 0.5, cy + rad * 0.28);
      g.stroke();
    } else if (p === "flower") {
      g.fillStyle = spec.inner;
      for (var f = 0; f < 6; f++) {
        var fa = f * 1.047;
        g.beginPath();
        g.ellipse(cx + Math.cos(fa) * rad * 0.4, cy + Math.sin(fa) * rad * 0.4, rad * 0.24, rad * 0.13, fa, 0, 7);
        g.fill();
      }
      g.beginPath(); g.arc(cx, cy, rad * 0.16, 0, 7);
      g.fillStyle = "#f6d24a"; g.fill();
    } else if (p === "rainbow") {
      var cols = ["#e05a4e", "#e0a13e", "#e8d24a", "#5f9e56", "#4a86c0", "#7a68b8"];
      for (var rb = 0; rb < cols.length; rb++) {
        g.beginPath();
        g.arc(cx, cy + rad * 0.15, rad * (0.85 - rb * 0.13), Math.PI * 1.05, Math.PI * 1.95);
        g.strokeStyle = cols[rb]; g.lineWidth = rad * 0.14; g.stroke();
      }
    } else if (p === "gold") {
      var rngg = mulberry32(99);
      g.fillStyle = spec.inner;
      for (var gf = 0; gf < 14; gf++) {
        var gx = (rngg() * 2 - 1) * rad * 0.7, gy = (rngg() * 2 - 1) * rad * 0.7;
        if (gx * gx + gy * gy > rad * rad * 0.55) continue;
        g.save();
        g.translate(cx + gx, cy + gy);
        g.rotate(rngg() * 3);
        g.fillRect(-rad * 0.08, -rad * 0.05, rad * 0.16, rad * 0.10);
        g.restore();
      }
    } else if (p === "dragon") {
      g.strokeStyle = spec.inner; g.lineWidth = rad * 0.10;
      for (var row = 0; row < 3; row++) {
        for (var dsc = 0; dsc < 5; dsc++) {
          var dx2 = (dsc - 2) * rad * 0.36 + (row % 2) * rad * 0.18;
          var dy2 = -rad * 0.5 + row * rad * 0.42;
          if (dx2 * dx2 + dy2 * dy2 > rad * rad * 0.5) continue;
          g.beginPath();
          g.arc(cx + dx2, cy + dy2, rad * 0.15, 0.3, 2.8);
          g.stroke();
        }
      }
      g.beginPath(); g.arc(cx, cy, rad * 0.2, 0, 7);
      g.fillStyle = "rgba(255,255,255,0.25)"; g.fill();
    } else if (p === "spiral") {
      g.strokeStyle = spec.inner; g.lineWidth = rad * 0.12; g.lineCap = "round";
      g.beginPath();
      for (var sa = 0; sa < 12.6; sa += 0.15) {
        var sr = rad * 0.08 + sa * rad * 0.062;
        var sx2 = cx + Math.cos(sa) * sr, sy2 = cy + Math.sin(sa) * sr;
        if (sa === 0) g.moveTo(sx2, sy2); else g.lineTo(sx2, sy2);
      }
      g.stroke();
    } else if (p === "wave") {
      g.strokeStyle = spec.inner; g.lineWidth = rad * 0.11; g.lineCap = "round";
      for (var wv = 0; wv < 3; wv++) {
        g.beginPath();
        for (var wa = -rad * 0.75; wa <= rad * 0.75; wa += rad * 0.05) {
          var wy = cy + (wv - 1) * rad * 0.42 + Math.sin(wa / rad * 3.6) * rad * 0.12;
          var wx2 = cx + wa;
          if (wx2 === cx - rad * 0.75) g.moveTo(wx2, wy); else g.lineTo(wx2, wy);
        }
        g.stroke();
      }
    } else if (p === "star") {
      g.fillStyle = spec.inner;
      for (var st5 = 0; st5 < 5; st5++) {
        var sta = st5 * 1.2566 - 1.57;
        var s5x = cx + Math.cos(sta) * rad * 0.5, s5y = cy + Math.sin(sta) * rad * 0.5;
        g.beginPath();
        for (var sp5 = 0; sp5 < 10; sp5++) {
          var sa5 = sta + sp5 * Math.PI / 5;
          var rr5 = sp5 % 2 ? rad * 0.08 : rad * 0.17;
          var px5 = s5x + Math.cos(sa5) * rr5, py5 = s5y + Math.sin(sa5) * rr5;
          if (sp5 === 0) g.moveTo(px5, py5); else g.lineTo(px5, py5);
        }
        g.closePath(); g.fill();
      }
      g.beginPath(); g.arc(cx, cy, rad * 0.1, 0, 7); g.fill();
    } else if (p === "melon") {
      g.strokeStyle = spec.inner; g.lineWidth = rad * 0.10;
      for (var mg = 0; mg < 6; mg++) {
        var ma = mg * 1.047;
        g.beginPath();
        g.moveTo(cx + Math.cos(ma) * rad * 0.15, cy + Math.sin(ma) * rad * 0.15);
        g.lineTo(cx + Math.cos(ma) * rad * 0.85, cy + Math.sin(ma) * rad * 0.85);
        g.stroke();
      }
      g.beginPath(); g.arc(cx, cy, rad * 0.15, 0, 7);
      g.fillStyle = spec.inner; g.fill();
    } else if (p === "sugar") {
      var rngs = mulberry32(4242);
      var scols = [spec.inner, "#f0c25a", "#7aa8c0", "#e05a4e"];
      for (var sg = 0; sg < 16; sg++) {
        var gx2 = (rngs() * 2 - 1) * rad * 0.75, gy2 = (rngs() * 2 - 1) * rad * 0.75;
        if (gx2 * gx2 + gy2 * gy2 > rad * rad * 0.62) continue;
        g.beginPath(); g.arc(cx + gx2, cy + gy2, rad * (0.05 + rngs() * 0.06), 0, 7);
        g.fillStyle = scols[Math.floor(rngs() * scols.length)]; g.fill();
      }
    } else if (p === "twin") {
      g.fillStyle = spec.inner;
      g.beginPath(); g.arc(cx - rad * 0.3, cy - rad * 0.12, rad * 0.30, 0, 7); g.fill();
      g.beginPath(); g.arc(cx + rad * 0.3, cy + rad * 0.12, rad * 0.30, 0, 7); g.fill();
      g.beginPath(); g.arc(cx - rad * 0.36, cy - rad * 0.2, rad * 0.10, 0, 7);
      g.fillStyle = "rgba(255,255,255,0.5)"; g.fill();
      g.beginPath(); g.arc(cx + rad * 0.24, cy + 0.02, rad * 0.10, 0, 7); g.fill();
    } else if (p === "snow") {
      g.strokeStyle = spec.inner; g.lineWidth = rad * 0.08; g.lineCap = "round";
      for (var sn = 0; sn < 6; sn++) {
        var sa2 = sn * 1.047;
        var ux2 = Math.cos(sa2), uy2 = Math.sin(sa2);
        g.beginPath();
        g.moveTo(cx - ux2 * rad * 0.75, cy - uy2 * rad * 0.75);
        g.lineTo(cx + ux2 * rad * 0.75, cy + uy2 * rad * 0.75);
        g.stroke();
        for (var br = 0; br < 2; br++) {
          var bd = rad * (0.35 + br * 0.28);
          for (var bsign = -1; bsign <= 1; bsign += 2) {
            var ba = sa2 + bsign * 0.7;
            g.beginPath();
            g.moveTo(cx + ux2 * bd, cy + uy2 * bd);
            g.lineTo(cx + Math.cos(ba) * bd * 0.8, cy + Math.sin(ba) * bd * 0.8);
            g.stroke();
          }
        }
      }
    } else if (p === "amber") {
      var rnga = mulberry32(1899);
      g.fillStyle = "rgba(255,220,160,0.35)";
      for (var ab = 0; ab < 6; ab++) {
        var ax2 = (rnga() * 2 - 1) * rad * 0.5, ay2 = (rnga() * 2 - 1) * rad * 0.5;
        if (ax2 * ax2 + ay2 * ay2 > rad * rad * 0.4) continue;
        g.beginPath(); g.arc(cx + ax2, cy + ay2, rad * (0.05 + rnga() * 0.09), 0, 7); g.fill();
      }
      g.strokeStyle = spec.inner; g.lineWidth = rad * 0.13; g.lineCap = "round";
      g.beginPath();
      g.moveTo(cx - rad * 0.45, cy + rad * 0.3);
      g.quadraticCurveTo(cx - rad * 0.1, cy - rad * 0.55, cx + rad * 0.5, cy - rad * 0.05);
      g.stroke();
      g.beginPath(); g.arc(cx, cy, rad * 0.14, 0, 7);
      g.fillStyle = spec.inner; g.fill();
    }
    g.globalAlpha = 1;
  }
  function getBase(key, spec) {
    if (SPRB[key]) return SPRB[key];
    var c = document.createElement("canvas");
    c.width = c.height = SPR_SIZE;
    var g = c.getContext("2d");
    drawMarbleBase(g, SPR_SIZE / 2, SPR_SIZE / 2, SPR_SIZE / 2 - 5, spec);
    SPRB[key] = c;
    return c;
  }
  function getPat(key, spec) {
    if (SPRP[key]) return SPRP[key];
    var c = document.createElement("canvas");
    c.width = c.height = SPR_SIZE;
    var g = c.getContext("2d");
    var rad = SPR_SIZE / 2 - 5;
    var cx = SPR_SIZE / 2, cy = SPR_SIZE / 2;
    g.save();
    g.beginPath(); g.arc(cx, cy, rad * 0.94, 0, 7); g.clip();
    drawPattern(g, cx, cy, rad, spec);
    g.restore();
    SPRP[key] = c;
    return c;
  }
  function getSprite(key, spec) {
    if (SPR[key]) return SPR[key];
    var c = document.createElement("canvas");
    c.width = c.height = SPR_SIZE;
    var g = c.getContext("2d");
    g.drawImage(getBase(key, spec), 0, 0);
    g.drawImage(getPat(key, spec), 0, 0);
    SPR[key] = c;
    return c;
  }

  /* ---------- 游戏状态 ---------- */
  var st = {
    started: false, roundIdx: 0, totalScore: 0,
    sim: null, aim: null, drag: null,
    fly: [], sparks: [], floats: [],
    over: false, paused: false, autoT: 0, autoShotN: 0,
    roundScore: 0, roundColl: [],
    wager: []   // 本轮押注（startRound 时从库存扣的型号；0=免费兜底珠，归还时跳过）
  };

  /* 押注/归还：轮开始从库存扣上场珠，轮结束（或重开/回首页）归还存活账面 */
  function returnWager() {
    for (var i = 0; i < st.wager.length; i++) {
      if (st.wager[i] > 0) invAdd(st.wager[i], 1);
    }
    st.wager = [];
  }
  function placeWager() {
    var types = st.sim.cfg.pTypes;
    for (var i = 0; i < types.length; i++) {
      var want = types[i];
      if (invHas(want)) { invAdd(want, -1); st.wager.push(want); }
      else { st.wager.push(0); } // 库存不足：免费兜底珠上场
    }
    saveInv();
  }

  function startRound(idx, keepScore) {
    returnWager();          // 上一轮押注全部归还（真实损失只在被撞出瞬间发生）
    st.roundIdx = idx;
    if (!keepScore) { st.totalScore = 0; }
    st.sim = makeSim(idx, (Date.now() & 0xffff) | 1);
    st.sim.shooterPSpec = shooterSpec();
    placeWager();           // 扣本轮押注
    st.sim.events.length = 0;
    st.fly = []; st.sparks = []; st.floats = [];
    st.roundScore = 0; st.roundColl = [];
    st.over = false; st.paused = false;
    st.aim = null; st.drag = null;
    var rival = RIVALS[Math.min(idx, RIVALS.length - 1)];
    updateHUD();
    setHint(idx === 0
      ? "对手：" + rival.name + "「" + rival.taunt + "」——拖住屏幕往后拉，松手弹射！"
      : "对手：" + rival.name + "「" + rival.taunt + "」");
  }

  function setHint(s) { if (ui.hint) ui.hint.textContent = s; }

  function updateHUD() {
    ui.roundV.textContent = (st.roundIdx + 1) + "/5";
    ui.jarV.textContent = invSum();
    var rival = RIVALS[Math.min(st.roundIdx, RIVALS.length - 1)];
    ui.oppName.textContent = rival.name;
    ui.oppLeft.textContent = st.sim ? "剩 " + st.sim.targetsLeft("A") + " · " + st.sim.targetsLeft("P") + " 颗" : "剩 0";
  }

  function refreshHome() {
    ui.homeBest.textContent = best;
    ui.homeColl.textContent = Object.keys(collection).length + "/18";
    ui.homeJar.textContent = invSum();
    ui.btnSign.classList.toggle("ready", signReady());
  }

  /* ---------- 事件消费（模拟 → 表现） ---------- */
  function consumeEvents() {
    var evs = st.sim.events;
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.ev === "flick") {
        if (e.owner === "P") SFX.flick(e.power); else SFX.flick(e.power * 0.8);
      } else if (e.ev === "clack") {
        SFX.clack(e.strength);
        spawnSpark(e.x, e.y, e.strength);
      } else if (e.ev === "out") {
        SFX.puff();
        chalkPuff(e.x, e.y);
        if (e.by === "P" && e.owner === "A") {
          flyToJar(e.id, e.type);
          var t = T[e.type];
          if (t) addFloat(e.x, e.y, "+" + t.value, t);
        } else if (e.by === "A" && e.owner === "P") {
          /* 自己的珠被对面撞走——押注已扣，这里只是账面提示 */
          var lt = T[e.type];
          toast(lt ? "丢了一颗" + lt.name + "…" : "丢了一颗弹珠…");
        }
      } else if (e.ev === "gain") {
        if (e.outs >= 2) SFX.gain(e.outs);
        st.roundScore = st.sim.scoreP; // 与核心结算对齐（含连击倍率）
        updateHUD();
      } else if (e.ev === "foul") {
        SFX.foul();
        setHint(e.owner === "P" ? "母珠出圈了，放回原地 · 换对面" : "对面母珠出圈，放回 · 轮到你了");
        toast(e.owner === "P" ? "母珠出圈 · 送回原位" : "对面母珠出圈");
      } else if (e.ev === "extra") {
        if (e.owner === "P") { setHint("好球！母珠留圈内 · 连着弹"); toast("连着弹！"); }
      } else if (e.ev === "won") {
        onRoundWon();
      } else if (e.ev === "lost") {
        onRoundLost();
      }
    }
    evs.length = 0;
  }

  function chalkPuff(wx, wy) {
    var rng = mulberry32((wx * 1000 + wy) | 0);
    for (var i = 0; i < 10; i++) {
      var a = rng() * 6.28, sp2 = 20 + rng() * 60;
      st.sparks.push({
        x: w2sx(wx), y: w2sy(wy),
        vx: Math.cos(a) * sp2 * view.S / 300, vy: Math.sin(a) * sp2 * view.S / 300 - 20,
        life: 0.5 + rng() * 0.4, t: 0, chalk: true, r: 1.5 + rng() * 2.5
      });
    }
  }
  function spawnSpark(wx, wy, s) {
    for (var i = 0; i < Math.round(3 + s * 5); i++) {
      var a = Math.random() * 6.28;
      st.sparks.push({
        x: w2sx(wx), y: w2sy(wy),
        vx: Math.cos(a) * (40 + Math.random() * 120) * view.S / 300,
        vy: Math.sin(a) * (40 + Math.random() * 120) * view.S / 300,
        life: 0.25 + Math.random() * 0.25, t: 0, chalk: false, r: 1 + Math.random() * 2
      });
    }
  }
  function flyToJar(id, type) {
    /* 找屏幕上的落点：从出圈位置飞向右上罐子 */
    var m = null;
    for (var i = 0; i < st.sim.marbles.length; i++) if (st.sim.marbles[i].id === id) m = st.sim.marbles[i];
    if (!m) return;
    var t = T[type] || TYPES[0];
    var sprite = getSprite("t" + t.id, t);
    st.fly.push({
      sx: w2sx(m.x), sy: w2sy(m.y),
      tx: Math.min(W - 52, 340), ty: 30,
      sprite: sprite, t: 0, dur: 0.75, r: MR * view.S,
      jar: t, roll: 0
    });
    /* 落账：真归你 */
    invAdd(t.id, 1);
    if (!collection[t.id]) {
      collection[t.id] = 1;
      try {
        var arr = Object.keys(collection).map(Number);
        lsSet(LS.coll, JSON.stringify(arr));
      } catch (e) {}
      if (t.tier >= 2) toast("收进新弹珠：" + t.name + "！");
    }
    st.roundColl.push(type);
    updateHUD();
  }
  function addFloat(wx, wy, text, t) {
    st.floats.push({ x: w2sx(wx), y: w2sy(wy), text: text, t: 0, color: t ? t.inner : "#5a4232" });
  }

  /* ---------- 回合结束 ---------- */
  function rivalOf() { return RIVALS[Math.min(st.roundIdx, RIVALS.length - 1)]; }
  function onRoundWon() {
    st.over = true;
    SFX.win();
    var shots = st.sim.shotsP;
    var th = SHOT_STARS[st.roundIdx] || [99, 99];
    var nStar = shots <= th[1] ? 3 : (shots <= th[0] ? 2 : 1);
    if (nStar > stars[st.roundIdx]) stars[st.roundIdx] = nStar;
    lsSet(LS.stars, JSON.stringify(stars));
    st.totalScore += st.roundScore;
    if (st.totalScore > best) { best = st.totalScore; lsSet(LS.best, best); }
    ui.clearScore.textContent = st.totalScore;
    var starEls = ui.clearStars.children;
    for (var i = 0; i < 3; i++) starEls[i].className = i < nStar ? "on" : "";
    ui.clearNote.textContent = "用了 " + shots + " 杆 · 收走 " + st.roundColl.length + " 颗弹珠";
    ui.clearSay.innerHTML = "<b>" + rivalOf().name + "</b>：「" + rivalOf().lose + "」";
    setTimeout(function () { show(ui.ovClear); }, 650);
    updateHUD();
    setHint("");
  }
  function onRoundLost() {
    st.over = true;
    SFX.lose();
    st.totalScore += st.roundScore;
    if (st.totalScore > best) { best = st.totalScore; lsSet(LS.best, best); }
    ui.lostSay.innerHTML = "<b>" + rivalOf().name + "</b>：「" + rivalOf().win + "」";
    setTimeout(function () { show(ui.ovLost); }, 550);
    updateHUD();
    setHint("");
  }
  function onGameEnd() {
    var n = Object.keys(collection).length;
    ui.endScore.textContent = st.totalScore;
    var tot = 0; stars.forEach(function (s) { tot += s; });
    ui.endStars.textContent = "★ " + tot + " / 15";
    ui.endColl.textContent = "图鉴 " + n + " / 18" + (n >= 18 ? " · 十八颗全收了！" : "");
    ui.endNote.textContent = "玻璃罐里攒了 " + invSum() + " 颗弹珠——都是你从对面那儿赢来的";
    show(ui.ovEnd);
  }

  function show(el) { if (el) el.classList.add("show"); }
  function hide(el) { if (el) el.classList.remove("show"); }
  var toastT = null;
  function toast(s) {
    if (!ui.toast) return;
    ui.toast.textContent = s;
    ui.toast.classList.add("show");
    if (toastT) clearTimeout(toastT);
    toastT = setTimeout(function () { ui.toast.classList.remove("show"); }, 1400);
  }

  /* ---------- 输入：拉弓弹射 ---------- */
  var PULL_MAX = 260; // 屏幕像素
  function onDown(x, y) {
    ensureAC();
    if (!st.started || st.over) return;
    if (st.sim.phase !== "p_aim") return;
    st.drag = { x0: x, y0: y, x: x, y: y };
  }
  function onMove(x, y) {
    if (!st.drag) return;
    st.drag.x = x; st.drag.y = y;
  }
  function onUp() {
    if (!st.drag) return;
    var d = st.drag; st.drag = null;
    if (st.sim.phase !== "p_aim") return;
    var dx = d.x0 - d.x, dy = d.y0 - d.y; // 反向弹射
    var pull = len(dx, dy);
    if (pull < 18) return; // 太短视为取消
    var power = clamp((pull - 18) / (PULL_MAX - 18), 0, 1);
    var ang = Math.atan2(dy, dx);
    st.sim.shoot("P", ang, power);
  }

  cv.addEventListener("pointerdown", function (e) {
    if (e.isPrimary === false) return;
    onDown(e.clientX, e.clientY);
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    e.preventDefault();
  }, { passive: false });
  cv.addEventListener("pointermove", function (e) {
    onMove(e.clientX, e.clientY);
  }, { passive: true });
  cv.addEventListener("pointerup", function (e) { onUp(); }, { passive: true });
  cv.addEventListener("pointercancel", function () { st.drag = null; }, { passive: true });

  /* ---------- 图鉴面板（18 格，含拥有数） ---------- */
  function openJar() {
    var g = ui.jarGrid;
    g.innerHTML = "";
    TYPES.forEach(function (t) {
      var cell = document.createElement("div");
      cell.className = "jcell" + (collection[t.id] ? "" : " unknown");
      var c = document.createElement("canvas");
      c.width = c.height = 72;
      var cg = c.getContext("2d");
      if (collection[t.id]) {
        var sp = getSprite("t" + t.id, t);
        cg.drawImage(sp, 0, 0, 72, 72);
        var own = document.createElement("div");
        own.className = "jown";
        own.textContent = "×" + (inv[t.id] || 0);
        cell.appendChild(own);
      } else {
        cg.beginPath(); cg.arc(36, 36, 28, 0, 7);
        cg.fillStyle = "rgba(120,96,66,0.12)"; cg.fill();
        cg.fillStyle = "#a8896c"; cg.font = "20px sans-serif"; cg.textAlign = "center";
        cg.fillText("?", 36, 43);
      }
      cell.appendChild(c);
      var nm = document.createElement("div");
      nm.className = "jnm";
      nm.textContent = collection[t.id] ? t.name : "？？？";
      cell.appendChild(nm);
      var vl = document.createElement("div");
      vl.className = "jvl";
      vl.textContent = collection[t.id] ? t.value + " 分" : "还没赢到";
      cell.appendChild(vl);
      g.appendChild(cell);
    });
    show(ui.ovJar);
  }

  /* ---------- 换弹珠面板（选母珠样式） ---------- */
  function openPick() {
    var g = ui.pickGrid;
    g.innerHTML = "";
    /* 首格：经典青花 */
    var mkCell = function (typeId, spec, ownN) {
      var cell = document.createElement("div");
      cell.className = "jcell can" + ((shType || 0) === typeId ? " sel" : "");
      var c = document.createElement("canvas");
      c.width = c.height = 72;
      var cg = c.getContext("2d");
      cg.drawImage(getSprite(typeId === 0 ? "sp" : "t" + typeId, spec), 0, 0, 72, 72);
      cell.appendChild(c);
      var nm = document.createElement("div");
      nm.className = "jnm";
      nm.textContent = spec.name;
      cell.appendChild(nm);
      var vl = document.createElement("div");
      vl.className = "jvl";
      vl.textContent = typeId === 0 ? "经典款" : (ownN > 0 ? "有 " + ownN + " 颗" : "还没赢到");
      cell.appendChild(vl);
      cell.addEventListener("click", function () {
        shType = typeId;
        lsSet(LS.shType, shType);
        if (st.sim) st.sim.shooterPSpec = shooterSpec();
        openPick(); // 刷新选中态
        toast("母珠换成：" + spec.name);
      });
      g.appendChild(cell);
    };
    mkCell(0, SHOOTER_P_BASE, 1);
    TYPES.forEach(function (t) {
      var n = inv[t.id] || 0;
      if (!collection[t.id] && n <= 0) {
        /* 没见过的也展示灰格，勾起收集欲 */
        var cell = document.createElement("div");
        cell.className = "jcell";
        var c = document.createElement("canvas");
        c.width = c.height = 72;
        var cg = c.getContext("2d");
        cg.beginPath(); cg.arc(36, 36, 28, 0, 7);
        cg.fillStyle = "rgba(120,96,66,0.12)"; cg.fill();
        cg.fillStyle = "#a8896c"; cg.font = "20px sans-serif"; cg.textAlign = "center";
        cg.fillText("?", 36, 43);
        cell.appendChild(c);
        var nm = document.createElement("div");
        nm.className = "jnm"; nm.textContent = "？？？";
        cell.appendChild(nm);
        var vl = document.createElement("div");
        vl.className = "jvl"; vl.textContent = "还没赢到";
        cell.appendChild(vl);
        g.appendChild(cell);
      } else {
        mkCell(t.id, t, n);
      }
    });
    show(ui.ovPick);
  }

  /* ---------- 签到 ---------- */
  var signPicks = null;
  function openSign() {
    if (!signReady()) { toast("今天已经签过啦"); return; }
    signPicks = rollSignMarbles();
    var row = ui.signRow;
    row.innerHTML = "";
    signPicks.forEach(function (id) {
      var t = T[id];
      var box = document.createElement("div");
      box.className = "sg";
      var c = document.createElement("canvas");
      c.width = c.height = 72;
      c.getContext("2d").drawImage(getSprite("t" + id, t), 0, 0, 72, 72);
      box.appendChild(c);
      var nm = document.createElement("div");
      nm.className = "nm";
      nm.textContent = t.name;
      box.appendChild(nm);
      row.appendChild(box);
    });
    show(ui.ovSign);
  }
  function takeSign() {
    if (!signPicks) { hide(ui.ovSign); return; }
    signPicks.forEach(function (id) { invAdd(id, 1); });
    lsSet(LS.sign, todayStr());
    signPicks = null;
    hide(ui.ovSign);
    toast("收进玻璃罐啦 · 明天再来");
    refreshHome();
    updateHUD();
  }

  /* ---------- bot 自动玩（auto=1 缩略图 & 演示） ---------- */
  function autoStep(dt) {
    st.autoT -= dt;
    if (st.sim.phase === "p_aim" && st.autoT <= 0) {
      var plan = botPlan(st.sim);
      st.sim.shoot("P", plan.angle, plan.power);
      st.autoT = 0.4;
    }
  }

  /* ---------- 主循环 ---------- */
  var lastT = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!lastT) lastT = ts;
    var dt = Math.min(0.05, (ts - lastT) / 1000);
    lastT = ts;
    if (!st.started) { render(dt); return; }
    if (st.paused) { render(0); return; } // 暂停：物理与表现全冻结，画面保持

    if (IS_AUTO) autoStep(dt);
    if (st.sim) {
      st.sim.tick(dt);
      consumeEvents();
    }
    /* 粒子 */
    for (var i = st.sparks.length - 1; i >= 0; i--) {
      var p = st.sparks[i];
      p.t += dt;
      if (p.t > p.life) { st.sparks.splice(i, 1); continue; }
      p.x += p.vx * dt * 60 * 0.4; p.y += p.vy * dt * 60 * 0.4;
      p.vy += 130 * dt;
    }
    for (var f = st.floats.length - 1; f >= 0; f--) {
      var fl = st.floats[f];
      fl.t += dt;
      if (fl.t > 1.1) st.floats.splice(f, 1);
    }
    for (var fy = st.fly.length - 1; fy >= 0; fy--) {
      var fly = st.fly[fy];
      fly.t += dt;
      fly.roll = (fly.roll || 0) + dt * 9;
      if (fly.t > fly.dur) {
        st.fly.splice(fy, 1);
        SFX.ding(fly.jar ? fly.jar.tier : 0);
      }
    }
    render(dt);
  }

  /* ---------- 渲染 ---------- */
  function render(dt) {
    ctx.clearRect(0, 0, W, H);
    if (groundTile) ctx.drawImage(groundTile, 0, 0);
    drawChalkCircle();
    var sim = st.sim;
    if (!sim) { drawTitleGround(); return; }

    /* 母珠出圈闪红提示圈 */
    if (sim.foulFlash > 0) sim.foulFlash = Math.max(0, sim.foulFlash - dt * 1.6);

    /* 画弹珠（影子→珠） */
    var list = sim.marbles;
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (!m.alive) continue;
      drawShadow(m);
    }
    for (var j = 0; j < list.length; j++) {
      var m2 = list[j];
      if (!m2.alive) continue;
      drawMarble(m2);
    }

    /* 瞄准 */
    if (st.drag && sim.phase === "p_aim") drawAim();
    else if (sim.phase === "p_aim" && sim.turn === "P" && !st.over) drawRestGuide();

    /* AI 思考指示 */
    if (sim.phase === "a_think") drawAiThink();

    /* 粒子 */
    for (var p2 = 0; p2 < st.sparks.length; p2++) {
      var sp = st.sparks[p2];
      var a2 = 1 - sp.t / sp.life;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r * (sp.chalk ? 1 : a2 + 0.4), 0, 7);
      ctx.fillStyle = sp.chalk ? "rgba(255,252,240," + (a2 * 0.9) + ")" : "rgba(255,232,180," + (a2 * 0.8) + ")";
      ctx.fill();
    }
    /* 飞向罐子的弹珠 */
    for (var f2 = 0; f2 < st.fly.length; f2++) {
      var fly = st.fly[f2];
      var t = fly.t / fly.dur;
      var tt = t * t * (3 - 2 * t);
      var mx = fly.sx + (fly.tx - fly.sx) * tt;
      var my = fly.sy + (fly.ty - fly.sy) * tt - Math.sin(t * Math.PI) * 130;
      var rr = fly.r * (1 - t * 0.55);
      ctx.save();
      ctx.globalAlpha = 1 - t * t * 0.35;
      ctx.translate(mx, my);
      ctx.rotate(fly.roll || 0);
      ctx.drawImage(fly.sprite, -rr, -rr, rr * 2, rr * 2);
      ctx.restore();
    }
    /* 浮字 */
    ctx.textAlign = "center";
    for (var f3 = 0; f3 < st.floats.length; f3++) {
      var fo = st.floats[f3];
      var a3 = fo.t < 0.15 ? fo.t / 0.15 : Math.max(0, 1 - (fo.t - 0.15) / 0.95);
      ctx.font = "bold " + Math.round(15 + 4 * view.S / 1.6) + "px 'PingFang SC','Microsoft YaHei',sans-serif";
      ctx.fillStyle = "rgba(" + hexToRgb(fo.color) + "," + a3 + ")";
      ctx.strokeStyle = "rgba(255,250,238," + (a3 * 0.8) + ")";
      ctx.lineWidth = 3;
      var yy = fo.y - fo.t * 34;
      ctx.strokeText(fo.text, fo.x, yy);
      ctx.fillText(fo.text, fo.x, yy);
    }
  }
  function hexToRgb(hex) {
    if (hex && hex[0] === "#") {
      var n = parseInt(hex.slice(1), 16);
      return (n >> 16) + "," + ((n >> 8) & 255) + "," + (n & 255);
    }
    return "90,66,50";
  }

  function drawTitleGround() {
    /* 开场前画个静态粉笔圈 + 三颗演示珠 */
    var S = view.S;
    var demo = [[-60, 40, "t2"], [50, -30, "t3"], [10, 80, "t5"]];
    for (var i = 0; i < demo.length; i++) {
      var sp = getSprite(demo[i][2], T[parseInt(demo[i][2].slice(1), 10)]);
      var r = MR * S;
      ctx.drawImage(sp, w2sx(demo[i][0]) - r, w2sy(demo[i][1]) - r, r * 2, r * 2);
    }
  }

  function drawChalkCircle() {
    if (!chalkCv) return;
    var px = (R + 8) * view.S;
    ctx.drawImage(chalkCv, view.cx - chalkCv.width / 2, view.cy - chalkCv.height / 2);
    /* 罚闪 */
    if (st.sim && st.sim.foulFlash > 0) {
      ctx.beginPath();
      ctx.arc(view.cx, view.cy, R * view.S, 0, 7);
      ctx.strokeStyle = "rgba(224,90,78," + (st.sim.foulFlash * 0.55) + ")";
      ctx.lineWidth = 5;
      ctx.stroke();
    }
  }

  function drawShadow(m) {
    var r = (m.shooter ? SR : MR) * view.S;
    var x = w2sx(m.x) + r * 0.28, y = w2sy(m.y) + r * 0.34;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 0.92, r * 0.6, 0, 0, 7);
    ctx.fillStyle = "rgba(88,62,34,0.28)";
    ctx.fill();
  }
  function drawMarble(m) {
    var spec = st.sim.typeOf(m);
    var key = m.shooter ? (m.owner === "P" ? "sp" : "sa") : "t" + m.type;
    var base = getBase(key, spec), pat = getPat(key, spec);
    var r = (m.shooter ? SR : MR) * view.S;
    var x = w2sx(m.x), y = w2sy(m.y);
    ctx.drawImage(base, x - r, y - r, r * 2, r * 2);
    /* 翻滚：花纹层按滚动弧长旋转（高光在底层不动，光源恒定） */
    var roll = (m.roll || 0) * 0.85;
    if (roll) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(roll);
      ctx.drawImage(pat, -r, -r, r * 2, r * 2);
      ctx.restore();
    } else {
      ctx.drawImage(pat, x - r, y - r, r * 2, r * 2);
    }
    /* 对手弹珠记号：红粉笔弧 */
    if (m.owner === "A" && !m.shooter) {
      ctx.beginPath();
      ctx.arc(x, y, r * 0.72, -2.2, -0.9);
      ctx.strokeStyle = "rgba(224,90,78,0.62)";
      ctx.lineWidth = Math.max(2, r * 0.14);
      ctx.lineCap = "round";
      ctx.stroke();
    }
    /* 对手母珠名牌 */
    if (m.shooter && m.owner === "A") drawNameTag(m, r);
    /* 轮到谁的母珠：呼吸圈 */
    if (m.shooter && st.sim.phase === "p_aim" && m.owner === "P" && !st.over) {
      var pulse = 0.5 + 0.5 * Math.sin(performance.now() / 300);
      ctx.beginPath();
      ctx.arc(x, y, r + 7 + pulse * 4, 0, 7);
      ctx.strokeStyle = "rgba(255,252,240," + (0.35 + pulse * 0.35) + ")";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  /* 对手名牌：小木牌 + 系绳 */
  function drawNameTag(m, r) {
    var rival = rivalOf();
    var x = w2sx(m.x), y = w2sy(m.y) - r;
    var nm = rival.name;
    ctx.font = "bold 11px 'PingFang SC','Microsoft YaHei',sans-serif";
    var tw = Math.max(38, ctx.measureText(nm).width + 14);
    var bw = tw, bh = 17;
    var bx = x - bw / 2, by = y - r * 0.35 - bh - 12;
    /* 系绳 */
    ctx.beginPath();
    ctx.moveTo(x, y - r * 0.35);
    ctx.lineTo(x, by + bh);
    ctx.strokeStyle = "rgba(122,84,44,0.55)";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    /* 木牌 */
    ctx.beginPath();
    var rr = 6;
    ctx.moveTo(bx + rr, by);
    ctx.arcTo(bx + bw, by, bx + bw, by + bh, rr);
    ctx.arcTo(bx + bw, by + bh, bx, by + bh, rr);
    ctx.arcTo(bx, by + bh, bx, by, rr);
    ctx.arcTo(bx, by, bx + bw, by, rr);
    ctx.closePath();
    ctx.fillStyle = "rgba(122,84,44,0.88)";
    ctx.fill();
    ctx.fillStyle = "rgba(255,246,232,0.95)";
    ctx.textAlign = "center";
    ctx.fillText(nm, x, by + bh - 4.5);
  }

  function drawAim() {
    var d = st.drag;
    var sh = st.sim.pShooter;
    var dx = d.x0 - d.x, dy = d.y0 - d.y;
    var pull = len(dx, dy);
    if (pull < 6) return;
    var power = clamp((pull - 18) / (PULL_MAX - 18), 0, 1);
    var ang = Math.atan2(dy, dx);
    var ux = Math.cos(ang), uy = Math.sin(ang);
    var sx = w2sx(sh.x), sy = w2sy(sh.y);
    var L = (60 + power * 240) * view.S / 1.6;
    /* 瞄准虚线 */
    ctx.setLineDash([9, 8]);
    ctx.beginPath();
    ctx.moveTo(sx + ux * SR * view.S, sy + uy * SR * view.S);
    ctx.lineTo(sx + ux * (SR * view.S + L), sy + uy * (SR * view.S + L));
    ctx.strokeStyle = "rgba(255,252,240,0.9)";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.setLineDash([]);
    /* 箭头 */
    var ax = sx + ux * (SR * view.S + L + 10), ay = sy + uy * (SR * view.S + L + 10);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax - ux * 13 - uy * 7, ay - uy * 13 + ux * 7);
    ctx.lineTo(ax - ux * 13 + uy * 7, ay - uy * 13 - ux * 7);
    ctx.closePath();
    ctx.fillStyle = "rgba(255,252,240,0.9)";
    ctx.fill();
    /* 力度环 */
    ctx.beginPath();
    ctx.arc(sx, sy, SR * view.S + 13, -Math.PI / 2, -Math.PI / 2 + power * Math.PI * 2);
    ctx.strokeStyle = power > 0.85 ? "rgba(224,90,78,0.9)" : "rgba(240,194,90,0.9)";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.stroke();
    /* 拉弓皮筋 */
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(d.x, d.y);
    ctx.strokeStyle = "rgba(224,90,78,0.30)";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(d.x, d.y, 9, 0, 7);
    ctx.fillStyle = "rgba(224,90,78,0.5)";
    ctx.fill();
  }
  function drawRestGuide() {
    var sh = st.sim.pShooter;
    var x = w2sx(sh.x), y = w2sy(sh.y);
    var pulse = Math.sin(performance.now() / 380);
    ctx.beginPath();
    ctx.moveTo(x, y - 46 - pulse * 5);
    ctx.lineTo(x - 8, y - 58 - pulse * 5);
    ctx.lineTo(x + 8, y - 58 - pulse * 5);
    ctx.closePath();
    ctx.fillStyle = "rgba(255,252,240,0.85)";
    ctx.fill();
    ctx.font = "bold 13px 'PingFang SC','Microsoft YaHei',sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(255,252,240,0.9)";
    ctx.fillText("从这里弹出去", x, y - 66 - pulse * 5);
  }
  function drawAiThink() {
    var sh = st.sim.aShooter;
    var x = w2sx(sh.x), y = w2sy(sh.y);
    var t = 1 - st.sim.thinkT / AI_THINK;
    ctx.beginPath();
    ctx.arc(x, y, (st.sim.marbleR(sh) + 12) * view.S * 0.9, -Math.PI / 2, -Math.PI / 2 + t * Math.PI * 2);
    ctx.strokeStyle = "rgba(168,104,44,0.75)";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.font = "12px 'PingFang SC','Microsoft YaHei',sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(122,84,44,0.85)";
    ctx.fillText("对面瞄准中…", x, y - (SR * view.S) - 14);
  }

  /* ---------- UI 绑定 ---------- */
  function closeAllOv() {
    ["ovHome", "ovPause", "ovClear", "ovLost", "ovEnd", "ovJar", "ovPick", "ovSign"].forEach(function (id) { hide(ui[id]); });
  }
  function goHome() {
    closeAllOv();
    st.started = false;
    st.paused = false;
    st.sim = null;
    refreshHome();
    show(ui.ovHome);
    setHint("");
  }
  ui.btnStart.addEventListener("click", function () {
    ensureAC();
    st.started = true;
    hide(ui.ovHome);
    startRound(0, false);
  });
  ui.btnNext.addEventListener("click", function () {
    hide(ui.ovClear);
    if (st.roundIdx >= 4) { onGameEnd(); return; }
    startRound(st.roundIdx + 1, true);
  });
  ui.btnReplay.addEventListener("click", function () {
    hide(ui.ovClear);
    startRound(st.roundIdx, true);
  });
  ui.btnRetry.addEventListener("click", function () {
    hide(ui.ovLost);
    startRound(st.roundIdx, true);
  });
  ui.btnAgain.addEventListener("click", function () {
    hide(ui.ovEnd);
    startRound(0, false);
  });
  ui.btnHome2.addEventListener("click", goHome);
  ui.jarChip.addEventListener("click", openJar);
  ui.btnJar2.addEventListener("click", openJar);
  ui.btnJarClose.addEventListener("click", function () { hide(ui.ovJar); });
  ui.btnMute.addEventListener("click", function () { ensureAC(); setMute(!muted); });

  /* 暂停/继续/重弹/回首页 */
  ui.btnPause.addEventListener("click", function () {
    if (!st.started || st.over) return;
    st.paused = true;
    st.drag = null;
    show(ui.ovPause);
  });
  ui.btnResume.addEventListener("click", function () {
    hide(ui.ovPause);
    st.paused = false;
    lastT = 0;
  });
  ui.btnRestart.addEventListener("click", function () {
    hide(ui.ovPause);
    st.paused = false;
    startRound(st.roundIdx, true);
  });
  ui.btnHome.addEventListener("click", goHome);

  /* 换弹珠 / 签到 */
  ui.btnPick.addEventListener("click", openPick);
  ui.btnPickClose.addEventListener("click", function () { hide(ui.ovPick); });
  ui.btnSign.addEventListener("click", openSign);
  ui.btnSignTake.addEventListener("click", takeSign);

  window.addEventListener("resize", function () { layout(); });
  document.addEventListener("visibilitychange", function () { lastT = 0; });

  setMute(muted);
  layout();
  refreshHome();
  /* auto=1（截图/缩略图）：直接开局，bot 两侧对打保证画面非空且在动 */
  if (IS_AUTO) { st.started = true; startRound(0, false); }
  requestAnimationFrame(frame);

  /* 供冒烟测试用的最小钩子 */
  window.__md = {
    state: st,
    startRound: startRound,
    shoot: function (angle, power) { return st.sim && st.sim.shoot("P", angle, power); },
    botShot: function () {
      if (st.sim && st.sim.phase === "p_aim") {
        var plan = botPlan(st.sim);
        st.sim.shoot("P", plan.angle, plan.power);
        return true;
      }
      return false;
    }
  };
})();
