/* ============================================================
 * 玻璃弹珠 · 立体清台 3D / Marble Sweep 3D —— 447.1（447 衍生）
 * 与 447 的差异：
 *  ① 渲染换 Three.js 真 3D 玻璃球（正交相机近俯视，看成平面但球有体积/受光/真翻滚）
 *  ② 结算改「清台制」：圈内中立珠全部弹出圈后才结算，不再按某一方数量判胜负
 *  ③ 经济改「抢收→入库」：谁撞出圈那颗归谁，玩家收的进玻璃罐
 * 继承：18 型弹珠 / 五对手轻叙事+名牌 / 全套 UI / 换弹珠 / 签到 / 图鉴 / BGM
 * CORE 与渲染分层，Node 无头只暴露 CORE 供 harness 驱动；零外链 file:// 直开。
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
    { id: 14, name: "糖霜珠", value: 45,  tier: 2, glass: "#fbe8ee", inner: "#e07a9e", pat: "sugar"  },
    { id: 15, name: "蓝猫眼", value: 55,  tier: 2, glass: "#e0e8f4", inner: "#3a6ea8", pat: "catseye" },
    { id: 16, name: "双芯珠", value: 70,  tier: 3, glass: "#f4e6e0", inner: "#c85a3c", pat: "twin"    },
    { id: 17, name: "雪花珠", value: 90,  tier: 3, glass: "#e8f0f4", inner: "#7aa8c0", pat: "snow"    },
    { id: 18, name: "琥珀珠", value: 150, tier: 4, glass: "#f6e2c4", inner: "#b06a20", pat: "amber"   }
  ];
  var T = {};
  TYPES.forEach(function (t) { T[t.id] = t; });

  var SHOOTER_P_BASE = { name: "青花母珠", glass: "#e8eef4", inner: "#3a6ea8", pat: "porcelain" };
  var SHOOTER_A = { name: "虎纹母珠", glass: "#f4e6cc", inner: "#a8682c", pat: "tiger" };

  /* 五个对手（轻叙事：开战 / 玩家收得多 / 对手抢得多 各一句） */
  var RIVALS = [
    { name: "二狗子",   taunt: "这一圈我来清，你别跟我抢！", yield: "嘿……手气不好，手气不好！", grab: "哈哈！这几颗归我喽——" },
    { name: "小胖",     taunt: "我这颗西瓜珠可不好撞！",   yield: "哎呀，又被你抢先了——！", grab: "西瓜珠我抱走啦！" },
    { name: "铁蛋",     taunt: "我这准头，弹无虚发。",     yield: "……让你三分，让你三分。",   grab: "铁蛋出品，必属精品。" },
    { name: "丫丫",     taunt: "巷子里我可是最准的。",     yield: "好啦好啦，算你厉害。",     grab: "这几颗我收下咯～" },
    { name: "巷口大王", taunt: "这圈粉笔线，是我的地盘。", yield: "……明天！明天再战！",     grab: "大王我笑纳了！" }
  ];

  /* 物理常量（世界单位：粉笔圈半径 R=300；3D 渲染按 U=0.005 换成米制） */
  var R = 300, MR = 24, SR = 30;
  var MASS_M = 1, MASS_S = 1.7;
  var FRICTION = 1.55, STOP_V = 10, REST = 0.72;
  var V_MIN = 140, V_MAX = 1150, FIXED_DT = 1 / 120, AI_THINK = 1.05;
  var U = 0.005; // 逻辑单位 → 米：圈 1.5m、珠 0.12m、母珠 0.15m

  function comboMult(n) { if (n >= 4) return 3.2; if (n === 3) return 2.4; if (n === 2) return 1.6; return 1; }

  /* 五轮配置：n 中立目标珠、types 型号池、sigma 弧度误差、jitter 力度抖动 */
  var ROUND_CFG = [
    { n: 6,  types: [1, 2, 3, 4, 1, 2],           sigma: 0.155, jitter: 0.16 },
    { n: 7,  types: [1, 2, 3, 4, 10, 5, 2],       sigma: 0.125, jitter: 0.13 },
    { n: 8,  types: [2, 3, 4, 11, 5, 6, 13, 3],   sigma: 0.100, jitter: 0.11 },
    { n: 9,  types: [3, 4, 5, 6, 8, 12, 14, 2, 7],sigma: 0.090, jitter: 0.09 },
    { n: 10, types: [4, 5, 15, 6, 7, 9, 16, 17, 8, 18], sigma: 0.078, jitter: 0.07 }
  ];

  /* 星级杆数阈值（清台后按玩家用杆数；bot 六种子 max=6/7/9/9/10，两星线=三星线+3 留真人余量） */
  var SHOT_STARS = [[9, 6], [10, 7], [12, 9], [12, 9], [13, 10]];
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
  function gauss(rng) {
    var u = 0, v = 0;
    while (u < 1e-9) u = rng();
    while (v < 1e-9) v = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  /* ==================== 布阵：整圈中立珠，避开两颗母珠 ==================== */
  function placeNeutral(rng, count, types, avoid) {
    var out = [], tries = 0;
    while (out.length < count && tries < 5000) {
      tries++;
      var ang = rng() * Math.PI * 2;
      var rad = Math.sqrt(rng()) * (R - MR - 40);
      var x = Math.cos(ang) * rad;
      var y = Math.sin(ang) * rad * 0.92;
      if (dist2(x, y, 0, 0) > (R - MR - 26) * (R - MR - 26)) continue;
      var ok = true;
      for (var i = 0; i < avoid.length; i++) {
        if (dist2(x, y, avoid[i].x, avoid[i].y) < (MR * 2.5) * (MR * 2.5)) { ok = false; break; }
      }
      if (ok) for (var j = 0; j < out.length; j++) {
        if (dist2(x, y, out[j].x, out[j].y) < (MR * 2.4) * (MR * 2.4)) { ok = false; break; }
      }
      if (!ok) continue;
      out.push({ x: x, y: y, type: types[out.length % types.length] });
    }
    /* 兜底：沿内弧补位 */
    while (out.length < count) {
      var a2 = (out.length / Math.max(count, 1)) * Math.PI * 2 + 0.2;
      var rr = R * 0.44;
      out.push({ x: Math.cos(a2) * rr, y: Math.sin(a2) * rr * 0.9, type: types[out.length % types.length] });
    }
    return out;
  }

  /* ==================== 核心模拟（清台制） ==================== */
  /* sim.phase: p_aim → physics → settle → p_aim / a_think → … → cleared */
  function makeSim(roundIdx, seed) {
    var cfg = ROUND_CFG[clamp(roundIdx, 0, 4)];
    var rng = mulberry32((seed * 2654435761 + roundIdx * 97 + 13) >>> 0);

    var sim = {
      round: roundIdx, seed: seed, cfg: cfg, nTotal: cfg.n,
      phase: "p_aim", turn: "P", ticks: 0, thinkT: 0,
      shotsP: 0, shotsA: 0, scoreP: 0,
      outsLast: 0, chainP: 0,
      collectedP: [], collectedA: [],   // 本轮各自抢收的弹珠（type id）
      events: [], marbles: [],
      aiEffSigma: cfg.sigma, foulFlash: 0
    };

    var pShooter = { id: "ps", owner: "P", shooter: true, type: -1, x: 0, y: R * 0.72, vx: 0, vy: 0, alive: true, out: false, preX: 0, preY: R * 0.72, roll: 0 };
    var aShooter = { id: "as", owner: "A", shooter: true, type: -1, x: 0, y: -R * 0.72, vx: 0, vy: 0, alive: true, out: false, preX: 0, preY: -R * 0.72, roll: 0 };
    sim.marbles.push(pShooter, aShooter);
    var nT = placeNeutral(rng, cfg.n, cfg.types, [pShooter, aShooter]);
    nT.forEach(function (p, i) {
      sim.marbles.push({ id: "n" + i, owner: "N", shooter: false, type: p.type, x: p.x, y: p.y,
        vx: 0, vy: 0, alive: true, out: false, scored: false, takenBy: null, preX: 0, preY: 0, roll: 0 });
    });
    sim.pShooter = pShooter;
    sim.aShooter = aShooter;

    function marbleR(m) { return m.shooter ? SR : MR; }
    function marbleM(m) { return m.shooter ? MASS_S : MASS_M; }

    /* 圈内还剩几颗中立目标珠（清台判据） */
    function targetsLeft() {
      var n = 0;
      for (var i = 0; i < sim.marbles.length; i++) {
        var m = sim.marbles[i];
        if (!m.shooter && m.alive) n++;
      }
      return n;
    }
    sim.targetsLeft = targetsLeft;

    function typeOf(m) {
      if (m.shooter) return m.owner === "P" ? (sim.shooterPSpec || SHOOTER_P_BASE) : SHOOTER_A;
      return T[m.type] || TYPES[0];
    }
    sim.typeOf = typeOf;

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

    var acc = 0;
    sim.tick = function (dt) {
      dt = clamp(dt, 0, 0.1);
      if (sim.phase === "a_think") {
        sim.thinkT -= dt;
        if (sim.thinkT <= 0) aiAim();
        return;
      }
      if (sim.phase !== "physics") return;
      acc += dt;
      var guard = 0;
      while (acc >= FIXED_DT && guard < 40) { acc -= FIXED_DT; physStep(FIXED_DT); guard++; }
      if (allAsleep()) { acc = 0; settle(); }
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
      for (var i = 0; i < list.length; i++) {
        var m = list[i];
        if (!m.alive) continue;
        if (m.vx !== 0 || m.vy !== 0) {
          m.x += m.vx * h; m.y += m.vy * h;
          m.vx *= damp; m.vy *= damp;
          var sp = len(m.vx, m.vy);
          if (sp < STOP_V) { m.vx = 0; m.vy = 0; }
          /* 翻滚弧长（按自身半径归一）→ 3D 层驱动真实球体自转 */
          if (sp > 0) m.roll = (m.roll || 0) + (sp * h) / marbleR(m);
        }
        /* 中心过粉笔线即出局 */
        if (m.alive && dist2(m.x, m.y, 0, 0) > R * R) {
          m.alive = false; m.out = true;
          /* 出圈即停：alive=false 会让 allAsleep() 跳过它，若不清速度，
             复活后仍会带着残余速度自己滑动（表现为「没碰到却动了」） */
          m.vx = 0; m.vy = 0;
          if (!m.shooter) {
            sim.outsLast++;
            sim.events.push({ ev: "out", by: sim.lastOwner, type: m.type, x: m.x, y: m.y, id: m.id });
          } else {
            sim.events.push({ ev: "shooterOut", owner: m.owner, x: m.x, y: m.y });
          }
        }
      }
      /* 圆盘弹性碰撞 */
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
          var overlap = rr - d;
          var mA = marbleM(A), mB = marbleM(B), tot = mA + mB;
          A.x -= nx * overlap * (mB / tot); A.y -= ny * overlap * (mB / tot);
          B.x += nx * overlap * (mA / tot); B.y += ny * overlap * (mA / tot);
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

    /* ---- 结算：先抢收分账 → 母珠送回 → 判清台 → 判轮转 ---- */
    function settle() {
      var outs = sim.outsLast;
      var shooter = sim.lastOwner === "P" ? pShooter : aShooter;
      var shooterIn = dist2(shooter.x, shooter.y, 0, 0) <= R * R;

      /* 本杆撞出的珠全部归出杆者（谁弹出去归谁），带连击倍率 */
      if (outs > 0) {
        var mult = comboMult(outs);
        for (var i = 0; i < sim.marbles.length; i++) {
          var m = sim.marbles[i];
          if (m.out && !m.shooter && !m.scored) {
            m.scored = true;
            m.takenBy = sim.lastOwner;
            var val = T[m.type] ? T[m.type].value : 10;
            if (sim.lastOwner === "P") {
              sim.scoreP += Math.round(val * mult);
              sim.collectedP.push(m.type);
            } else {
              sim.collectedA.push(m.type);
            }
          }
        }
        sim.events.push({
          ev: sim.lastOwner === "P" ? "gain" : "snatch",
          outs: outs, mult: mult, score: sim.scoreP, by: sim.lastOwner
        });
      }

      /* 母珠出圈（含被对方撞出）→ 各自送回杆前位置，零惩罚 */
      var lastShooter = sim.lastOwner === "P" ? pShooter : aShooter;
      [pShooter, aShooter].forEach(function (s) {
        if (!s.alive || dist2(s.x, s.y, 0, 0) > R * R) {
          s.x = s.preX; s.y = s.preY;
          s.vx = 0; s.vy = 0;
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
          }
        }
      });

      /* ★ 清台判据：圈内一颗中立珠都不剩，才结算（不按数量提前判胜负） */
      if (targetsLeft() === 0) {
        sim.phase = "cleared";
        sim.events.push({
          ev: "cleared", shots: sim.shotsP, shotsA: sim.shotsA,
          takenP: sim.collectedP.length, takenA: sim.collectedA.length,
          score: sim.scoreP
        });
        return;
      }

      /* 连着弹：撞出珠且母珠留圈内 */
      if (outs > 0 && shooterIn) {
        if (sim.lastOwner === "P") { sim.turn = "P"; sim.phase = "p_aim"; sim.chainP++; }
        else { sim.turn = "A"; sim.phase = "a_think"; sim.thinkT = AI_THINK * 0.7; }
        sim.events.push({ ev: "extra", owner: sim.lastOwner });
      } else {
        sim.chainP = 0;
        if (sim.lastOwner === "P") { sim.turn = "A"; sim.phase = "a_think"; sim.thinkT = AI_THINK; }
        else { sim.turn = "P"; sim.phase = "p_aim"; }
      }
    }

    /* ---- AI：陪练自适应瞄准（抢收橡皮筋） ---- */
    function aiAim() {
      var playerAhead = sim.collectedP.length - sim.collectedA.length;
      sim.aiEffSigma = cfg.sigma * clamp(1 - playerAhead * 0.08, 0.72, 1.40);
      var aim = aiPlan(aShooter, pShooter, sim.aiEffSigma, cfg.jitter, rng, sim);
      sim.shoot("A", aim.angle, aim.power);
    }

    sim.aiPlan = aiPlan;
    sim.marbleR = marbleR;
    sim.settle = settle;
    sim.placeRng = rng;
    return sim;
  }

  /* AI/bot 选目标 + 出杆：所有中立珠都是可抢目标
     评分 = 价值 / 出圈代价 × 走廊质量（被挡重罚、延续走廊连带撞出算红利） */
  function aiPlan(myShooter, oppShooter, sigma, jitter, rng, sim) {
    var candidates = [];
    for (var i = 0; i < sim.marbles.length; i++) {
      var m = sim.marbles[i];
      if (!m.alive || m.shooter) continue;
      var dx = m.x - myShooter.x, dy = m.y - myShooter.y;
      var d = len(dx, dy) || 1;
      var ux = dx / d, uy = dy / d;
      var b = m.x * ux + m.y * uy;
      var c = m.x * m.x + m.y * m.y - R * R;
      var disc = b * b - c;
      var exitDist = disc > 0 ? Math.sqrt(disc) - b : R;
      var blocked = 0, cont = 0;
      for (var j = 0; j < sim.marbles.length; j++) {
        var o = sim.marbles[j];
        if (!o.alive || o === m || o === myShooter) continue;
        var px = o.x - myShooter.x, py = o.y - myShooter.y;
        var t = px * ux + py * uy;
        var perp = Math.abs(px * uy - py * ux);
        var radO = marbleRad(o);
        if (perp >= MR + radO * 0.8) continue;
        if (t > 0 && t < d - MR) { blocked++; continue; }
        /* 延续走廊：目标再往外到出圈点之间的珠会被连带撞出 → 连击红利 */
        if (t >= d - MR && t < d + exitDist + MR && !o.shooter) cont++;
      }
      var val = (T[m.type] ? T[m.type].value : 10);
      var score = val / (1 + exitDist / 62) / (1 + blocked * 8) * (1 + cont * 0.8);
      candidates.push({ m: m, d: d, exitDist: exitDist, score: score, blocked: blocked });
    }
    if (!candidates.length) return { angle: rng() * Math.PI * 2, power: 0.5 };
    candidates.sort(function (a, b2) { return b2.score - a.score; });
    var best = candidates[0];
    if (best.blocked > 0) {
      var clean = candidates.filter(function (x) { return x.blocked === 0; });
      if (clean.length) best = clean[0];
      else {
        /* 全被挡：改打弹道上第一颗中立珠 */
        var baseAng = Math.atan2(best.m.y - myShooter.y, best.m.x - myShooter.x);
        var bux = Math.cos(baseAng), buy = Math.sin(baseAng);
        var fb = null, tMin = 1e9;
        for (var j3 = 0; j3 < sim.marbles.length; j3++) {
          var o3 = sim.marbles[j3];
          if (!o3.alive || o3 === best.m || o3 === myShooter || o3.shooter) continue;
          var qx = o3.x - myShooter.x, qy = o3.y - myShooter.y;
          var tAlong = qx * bux + qy * buy;
          var perp3 = Math.abs(qx * buy - qy * bux);
          if (tAlong > 0 && tAlong < best.d - MR && perp3 < MR + marbleRad(o3) * 0.8 && tAlong < tMin) {
            tMin = tAlong; fb = o3;
          }
        }
        if (fb) {
          var bb = fb.x * bux + fb.y * buy;
          var cc = fb.x * fb.x + fb.y * fb.y - R * R;
          var dd2 = bb * bb - cc;
          var fbExit = dd2 > 0 ? Math.sqrt(dd2) - bb : R;
          best = { m: fb, d: len(fb.x - myShooter.x, fb.y - myShooter.y), exitDist: fbExit, blocked: 0 };
        }
      }
    }
    var tgt = best.m;
    var base = Math.atan2(tgt.y - myShooter.y, tgt.x - myShooter.x);
    var angle = base + gauss(rng) * sigma;
    /* v0 = 摩擦耗在（母珠行距 + 目标滑出圈距）上的总量 */
    var need = FRICTION * (best.d + best.exitDist + 60);
    var power = clamp(((need * (1 + (rng() * 2 - 1) * jitter)) - V_MIN) / (V_MAX - V_MIN), 0.18, 1);
    return { angle: angle, power: power, target: tgt };
  }
  function marbleRad(m) { return m.shooter ? SR : MR; }

  function botPlan(sim) {
    return aiPlan(sim.pShooter, sim.aShooter, 0.008, 0.02, sim.placeRng, sim);
  }

  /* ==================== 导出（无头） ==================== */
  var CORE = {
    TYPES: TYPES, T: T, ROUND_CFG: ROUND_CFG, RIVALS: RIVALS,
    R: R, MR: MR, SR: SR, U: U, V_MIN: V_MIN, V_MAX: V_MAX,
    makeSim: makeSim, aiPlan: aiPlan, botPlan: botPlan,
    comboMult: comboMult, setShotStars: setShotStars, SHOT_STARS: SHOT_STARS,
    mulberry32: mulberry32
  };
  if (!DOM_OK) {
    if (typeof module !== "undefined" && module.exports) module.exports = CORE;
    return;
  }

  /* ================================================================
   * 浏览器层：Three.js 世界 + DOM/2D-canvas UI 特效
   * ================================================================ */
  var $ = function (id) { return document.getElementById(id); };
  function fail(reason) {
    var el = $("fail"), t = $("failTitle"), b = $("failBody");
    if (!el) return;
    if (reason === "engine") {
      t.textContent = "3D 引擎没加载上";
      b.innerHTML = "没找到 <code>../../_lib/three.global.js</code>。多半是只把 <code>index.html</code> 单独拷走了，兄弟目录 <code>_lib/</code> 不在旁边。请把整个游戏文件夹和 <code>_lib/</code> 一起保留，再打开。";
    } else {
      t.textContent = "这台设备没能启动 WebGL";
      b.innerHTML = "浏览器没能创建 3D 画布。请换用较新的 Chrome / Edge / Safari，或在设置里打开硬件加速后重试。";
    }
    el.classList.add("show");
  }

  if (!window.THREE) { fail("engine"); return; }
  var T3 = window.THREE;
  var cv = $("cv"), fx = $("fx");
  var fctx = fx && fx.getContext("2d");
  if (!fctx) { fail("gl"); return; }

  var isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || (window.innerWidth || 800) < 520;
  var renderer;
  try {
    renderer = new T3.WebGLRenderer({ canvas: cv, antialias: !isMobile, alpha: false, powerPreference: "high-performance" });
  } catch (e) { fail("gl"); return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.outputColorSpace = T3.SRGBColorSpace;

  var scene = new T3.Scene();
  scene.background = new T3.Color(0xd3bd94);
  var camera = new T3.OrthographicCamera(-2, 2, 2, -2, 0.1, 100);
  /* 近正俯视 + 极小倾角：看成平面，但球有侧面与受光 */
  camera.position.set(0, 8.0, 1.35);
  camera.up.set(0, 1, 0);
  camera.lookAt(0, 0, 0);

  scene.add(new T3.AmbientLight(0xfff2dc, 0.82));
  var keyLight = new T3.DirectionalLight(0xfff0d0, 0.95);
  keyLight.position.set(-3.2, 7.5, -3.6);
  scene.add(keyLight);
  var fillLight = new T3.DirectionalLight(0xffd9a0, 0.38);
  fillLight.position.set(4, 5, 3.5);
  scene.add(fillLight);
  var sparkLight = new T3.PointLight(0xffffff, 0.5, 30);
  sparkLight.position.set(-1.6, 4.2, -1.2);
  scene.add(sparkLight);

  var IS_AUTO = /[?&]auto=1/.test(location.search);
  if (IS_AUTO) document.documentElement.classList.add("autoshot");

  /* ---------- DOM ui 表 ---------- */
  var ui = {
    roundV: $("roundV"), jarV: $("jarV"), oppName: $("oppName"), oppLeft: $("oppLeft"),
    btnMute: $("btnMute"), hint: $("hint"), btnPause: $("btnPause"), nametag: $("nametag"),
    ovHome: $("ovHome"), ovPause: $("ovPause"), ovClear: $("ovClear"), ovEnd: $("ovEnd"),
    ovJar: $("ovJar"), ovPick: $("ovPick"), ovSign: $("ovSign"),
    homeBest: $("homeBest"), homeColl: $("homeColl"), homeJar: $("homeJar"),
    btnStart: $("btnStart"), btnNext: $("btnNext"), btnReplay: $("btnReplay"),
    btnAgain: $("btnAgain"), btnHome2: $("btnHome2"),
    btnResume: $("btnResume"), btnRestart: $("btnRestart"), btnHome: $("btnHome"),
    btnSign: $("btnSign"), btnSignTake: $("btnSignTake"), signRow: $("signRow"),
    btnPick: $("btnPick"), btnPickClose: $("btnPickClose"), pickGrid: $("pickGrid"),
    jarChip: $("jarChip"), btnJar2: $("btnJar2"), btnJarClose: $("btnJarClose"),
    clearStars: $("clearStars"), clearScore: $("clearScore"), clearNote: $("clearNote"), clearSay: $("clearSay"),
    endScore: $("endScore"), endStars: $("endStars"), endNote: $("endNote"), endColl: $("endColl"),
    jarGrid: $("jarGrid"), toast: $("toast")
  };

  /* ---------- 存储（前缀 ms3d_ 与 447 的 md_ 隔离，避免同域串档） ---------- */
  var LS = { best: "ms3d_best", stars: "ms3d_stars", coll: "ms3d_coll", inv: "ms3d_inv", shType: "ms3d_shtype", sign: "ms3d_sign", mute: "ms3d_muted" };
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  var best = parseInt(lsGet(LS.best) || "0", 10) || 0;
  var stars = [0, 0, 0, 0, 0];
  try { var ss = JSON.parse(lsGet(LS.stars) || "[]"); if (Array.isArray(ss)) for (var si = 0; si < 5; si++) stars[si] = ss[si] | 0; } catch (e) {}
  var collection = {};
  try { var cc0 = JSON.parse(lsGet(LS.coll) || "[]"); if (Array.isArray(cc0)) cc0.forEach(function (t) { collection[t] = 1; }); } catch (e) {}

  var inv = {};
  try {
    var iv = JSON.parse(lsGet(LS.inv) || "null");
    if (iv && typeof iv === "object" && !Array.isArray(iv)) {
      for (var ik in iv) { var n = parseInt(iv[ik], 10) || 0; if (n > 0) inv[ik] = n; }
    }
  } catch (e) {}
  function saveInv() { try { lsSet(LS.inv, JSON.stringify(inv)); } catch (e) {} }
  if (!Object.keys(inv).length) { inv[1] = 6; inv[2] = 4; inv[3] = 2; saveInv(); }
  function invSum() { var n = 0; for (var k in inv) n += inv[k]; return n; }
  function invAdd(type, n) { inv[type] = (inv[type] || 0) + n; if (inv[type] <= 0) delete inv[type]; saveInv(); }

  var shType = parseInt(lsGet(LS.shType) || "0", 10) || 0;
  function shooterSpec() {
    if (shType > 0 && T[shType]) {
      var t = T[shType];
      return { name: t.name + "母珠", glass: t.glass, inner: t.inner, pat: t.pat };
    }
    return SHOOTER_P_BASE;
  }

  function todayStr() { var d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }
  function signReady() { return lsGet(LS.sign) !== todayStr(); }
  function rollSignMarbles() {
    var seed = 0, ds = todayStr();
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
        AC = new Ctor(); master = AC.createGain(); master.gain.value = 0.9; master.connect(AC.destination);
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
      o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) {}
  }
  function noise(dur, gain, freq, when) {
    if (!AC || muted) return;
    try {
      var t0 = AC.currentTime + (when || 0);
      var n = Math.max(1, Math.floor(AC.sampleRate * dur));
      var buf = AC.createBuffer(1, n, AC.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      var src = AC.createBufferSource(); src.buffer = buf;
      var f = AC.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq || 2400; f.Q.value = 0.8;
      var g = AC.createGain(); g.gain.value = gain || 0.1;
      src.connect(f); f.connect(g); g.connect(master); src.start(t0);
    } catch (e) {}
  }
  var PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.7, 1318.5];
  var SFX = {
    flick: function (p) { noise(0.05, 0.10 + p * 0.10, 1800); tone(170, 0.09, "sine", 0.10, 0, 0.6); },
    clack: function (s) { tone(1200 + s * 900 + Math.random() * 220, 0.035, "triangle", 0.05 + s * 0.11); noise(0.02, 0.03 + s * 0.05, 4200); },
    puff: function () { noise(0.13, 0.09, 700); },
    ding: function (tier) { var base = PENTA[clamp(tier + 1, 0, PENTA.length - 1)]; tone(base, 0.16, "triangle", 0.12); tone(base * 1.5, 0.22, "sine", 0.07, 0.05); noise(0.04, 0.05, 5200); },
    gain: function (n) { for (var i = 0; i < Math.min(n, 4); i++) tone(660 + i * 120, 0.1, "triangle", 0.08, i * 0.07); },
    clear: function () { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.16, "triangle", 0.11, i * 0.09); }); },
    snatch: function () { tone(392, 0.14, "triangle", 0.07); tone(330, 0.18, "triangle", 0.06, 0.1); },
    foul: function () { tone(240, 0.12, "square", 0.05); }
  };
  function setMute(m) {
    muted = m;
    lsSet(LS.mute, m ? "1" : "0");
    ui.btnMute.classList.toggle("off", m);
    ui.btnMute.setAttribute("aria-label", m ? "取消静音" : "静音");
    var ws = ui.btnMute.querySelectorAll(".mWave"), ls = ui.btnMute.querySelectorAll(".mLine");
    for (var i = 0; i < ws.length; i++) ws[i].style.display = m ? "none" : "";
    for (var j = 0; j < ls.length; j++) ls[j].style.display = m ? "" : "none";
    if (window.BGM) BGM.setMuted(m);
  }

  /* ============================================================
   * Three.js 场景资产：水泥地 + 粉笔圈 + 玻璃球
   * ============================================================ */

  /* 水泥地纹理（CanvasTexture，必须 SRGBColorSpace） */
  function makeGroundTexture() {
    /* 单张 1024 纹理铺满整片地面 + repeat(1,1)：
       平铺 + 线性渐变会在 tile 边界跳变，画面中心出现难看的十字接缝，故不平铺。 */
    var S = 1024, c = document.createElement("canvas");
    c.width = c.height = S;
    var g = c.getContext("2d");
    var rg = g.createRadialGradient(S * 0.42, S * 0.38, S * 0.1, S * 0.5, S * 0.5, S * 0.78);
    rg.addColorStop(0, "#e6d4b2"); rg.addColorStop(0.6, "#d8c29c"); rg.addColorStop(1, "#bda479");
    g.fillStyle = rg; g.fillRect(0, 0, S, S);
    var rng = mulberry32(20261129);
    for (var i = 0; i < 2200; i++) {
      var x = rng() * S, y = rng() * S, a = 0.03 + rng() * 0.06;
      g.fillStyle = rng() > 0.5 ? "rgba(255,248,232," + a + ")" : "rgba(96,74,48," + a + ")";
      var r = 0.6 + rng() * 2.4;
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    /* 午后暖光斜带（单次，不重复） */
    var lg = g.createLinearGradient(0, 0, S * 0.9, S * 0.7);
    lg.addColorStop(0, "rgba(255,214,150,0.20)"); lg.addColorStop(1, "rgba(255,214,150,0)");
    g.fillStyle = lg; g.fillRect(0, 0, S, S);
    var tex = new T3.CanvasTexture(c);
    tex.colorSpace = T3.SRGBColorSpace;
    tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1);
    return tex;
  }
  var ground = new T3.Mesh(
    new T3.PlaneGeometry(14, 14),
    new T3.MeshLambertMaterial({ map: makeGroundTexture(), emissive: 0x2a1e0c, emissiveIntensity: 0.32 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  scene.add(ground);

  /* 粉笔圈：透明底 CanvasTexture 贴到贴地平面上（抖动笔触，俯视看是一圈线） */
  function makeChalkTexture() {
    var S = 768, c = document.createElement("canvas");
    c.width = c.height = S;
    var g = c.getContext("2d");
    var mid = S / 2, rr = S * 0.455;
    var rng = mulberry32(777);
    for (var layer = 0; layer < 3; layer++) {
      g.beginPath();
      var wobbleBase = rng() * 6.28;
      for (var a = 0; a <= 362; a += 2) {
        var rad = (a * Math.PI) / 180;
        var r = rr * (layer === 1 ? 1.008 : (layer === 2 ? 0.994 : 1)) +
                Math.sin(rad * 9 + wobbleBase) * (1.6 + rng() * 0.6) + (rng() - 0.5) * 1.4;
        var x = mid + Math.cos(rad) * r, y = mid + Math.sin(rad) * r;
        if (a === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.closePath();
      g.strokeStyle = layer === 0 ? "rgba(255,252,240,0.9)" : "rgba(255,252,240,0.32)";
      g.lineWidth = layer === 0 ? 5.5 : 2.4;
      g.lineCap = "round"; g.stroke();
    }
    for (var i = 0; i < 70; i++) {
      var ang = rng() * Math.PI * 2, rad2 = rr + (rng() - 0.5) * 9;
      g.fillStyle = "rgba(255,252,240," + (0.15 + rng() * 0.24) + ")";
      g.fillRect(mid + Math.cos(ang) * rad2, mid + Math.sin(ang) * rad2, 1.5 + rng() * 2.2, 1.5 + rng() * 2.2);
    }
    var tex = new T3.CanvasTexture(c);
    tex.colorSpace = T3.SRGBColorSpace;
    return tex;
  }
  var CHALK_SPAN = (R + 22) * U * 2; // 贴地平面边长（逻辑 R 换算米）
  var chalkPlane = new T3.Mesh(
    new T3.PlaneGeometry(CHALK_SPAN, CHALK_SPAN),
    new T3.MeshBasicMaterial({ map: makeChalkTexture(), transparent: true, depthWrite: false })
  );
  chalkPlane.rotation.x = -Math.PI / 2;
  chalkPlane.position.y = 0.004;
  scene.add(chalkPlane);

  /* 花纹球面纹理（把 2D 花纹画到等距柱状贴图上，随真 3D 球自转翻到背面） */
  function shade(hex, amt) {
    var n = parseInt(hex.slice(1), 16);
    var r = clamp((n >> 16) + amt, 0, 255), gg = clamp(((n >> 8) & 255) + amt, 0, 255), b = clamp((n & 255) + amt, 0, 255);
    return "rgb(" + r + "," + gg + "," + b + ")";
  }
  function drawPattern(g, cx, cy, rad, spec) {
    var p = spec.pat;
    g.globalAlpha = 0.9;
    if (p === "clear") {
      for (var i = 0; i < 5; i++) { g.beginPath(); g.arc(cx + (i - 2) * rad * 0.22, cy + Math.sin(i * 2.1) * rad * 0.3, rad * 0.09, 0, 7); g.fillStyle = "rgba(255,255,255,0.6)"; g.fill(); }
    } else if (p === "swirl" || p === "porcelain") {
      g.strokeStyle = spec.inner; g.lineWidth = rad * 0.16; g.lineCap = "round";
      for (var s = 0; s < 3; s++) { var a0 = s * 2.1 + 0.4; g.beginPath(); g.arc(cx, cy, rad * (0.28 + s * 0.2), a0, a0 + 2.4); g.stroke(); }
    } else if (p === "tiger") {
      g.strokeStyle = spec.inner; g.lineWidth = rad * 0.17; g.lineCap = "round";
      for (var t2 = 0; t2 < 4; t2++) { var aa = t2 * 1.62 + 0.3; g.beginPath(); g.moveTo(cx + Math.cos(aa) * rad * 0.2, cy + Math.sin(aa) * rad * 0.2); g.lineTo(cx + Math.cos(aa + 0.25) * rad * 0.8, cy + Math.sin(aa + 0.25) * rad * 0.8); g.stroke(); }
    } else if (p === "petal") {
      g.fillStyle = spec.inner;
      for (var pi = 0; pi < 5; pi++) { var pa = pi * 1.257; g.beginPath(); g.ellipse(cx + Math.cos(pa) * rad * 0.42, cy + Math.sin(pa) * rad * 0.42, rad * 0.30, rad * 0.16, pa, 0, 7); g.fill(); }
    } else if (p === "core") {
      g.beginPath(); g.arc(cx, cy, rad * 0.42, 0, 7); g.fillStyle = spec.inner; g.fill();
      g.beginPath(); g.arc(cx - rad * 0.12, cy - rad * 0.12, rad * 0.18, 0, 7); g.fillStyle = "rgba(255,255,255,0.35)"; g.fill();
    } else if (p === "catseye") {
      g.strokeStyle = spec.inner; g.lineWidth = rad * 0.20; g.lineCap = "round";
      g.beginPath(); g.moveTo(cx - rad * 0.62, cy - rad * 0.1); g.quadraticCurveTo(cx, cy + rad * 0.3, cx + rad * 0.62, cy - rad * 0.1); g.stroke();
      g.beginPath(); g.moveTo(cx - rad * 0.5, cy + rad * 0.28); g.quadraticCurveTo(cx, cy + rad * 0.62, cx + rad * 0.5, cy + rad * 0.28); g.stroke();
    } else if (p === "flower") {
      g.fillStyle = spec.inner;
      for (var f = 0; f < 6; f++) { var fa = f * 1.047; g.beginPath(); g.ellipse(cx + Math.cos(fa) * rad * 0.4, cy + Math.sin(fa) * rad * 0.4, rad * 0.24, rad * 0.13, fa, 0, 7); g.fill(); }
      g.beginPath(); g.arc(cx, cy, rad * 0.16, 0, 7); g.fillStyle = "#f6d24a"; g.fill();
    } else if (p === "rainbow") {
      var cols = ["#e05a4e", "#e0a13e", "#e8d24a", "#5f9e56", "#4a86c0", "#7a68b8"];
      for (var rb = 0; rb < cols.length; rb++) { g.beginPath(); g.arc(cx, cy + rad * 0.15, rad * (0.85 - rb * 0.13), Math.PI * 1.05, Math.PI * 1.95); g.strokeStyle = cols[rb]; g.lineWidth = rad * 0.14; g.stroke(); }
    } else if (p === "gold") {
      var rngg = mulberry32(99); g.fillStyle = spec.inner;
      for (var gf = 0; gf < 14; gf++) { var gx = (rngg() * 2 - 1) * rad * 0.7, gy = (rngg() * 2 - 1) * rad * 0.7; if (gx * gx + gy * gy > rad * rad * 0.55) continue; g.save(); g.translate(cx + gx, cy + gy); g.rotate(rngg() * 3); g.fillRect(-rad * 0.08, -rad * 0.05, rad * 0.16, rad * 0.10); g.restore(); }
    } else if (p === "dragon") {
      g.strokeStyle = spec.inner; g.lineWidth = rad * 0.10;
      for (var row = 0; row < 3; row++) for (var dsc = 0; dsc < 5; dsc++) { var dx2 = (dsc - 2) * rad * 0.36 + (row % 2) * rad * 0.18, dy2 = -rad * 0.5 + row * rad * 0.42; if (dx2 * dx2 + dy2 * dy2 > rad * rad * 0.5) continue; g.beginPath(); g.arc(cx + dx2, cy + dy2, rad * 0.15, 0.3, 2.8); g.stroke(); }
    } else if (p === "spiral") {
      g.strokeStyle = spec.inner; g.lineWidth = rad * 0.12; g.lineCap = "round"; g.beginPath();
      for (var sa = 0; sa < 12.6; sa += 0.15) { var sr = rad * 0.08 + sa * rad * 0.062; var sx2 = cx + Math.cos(sa) * sr, sy2 = cy + Math.sin(sa) * sr; if (sa === 0) g.moveTo(sx2, sy2); else g.lineTo(sx2, sy2); }
      g.stroke();
    } else if (p === "wave") {
      g.strokeStyle = spec.inner; g.lineWidth = rad * 0.11; g.lineCap = "round";
      for (var wv = 0; wv < 3; wv++) { g.beginPath(); for (var wa = -rad * 0.75; wa <= rad * 0.75; wa += rad * 0.05) { var wy = cy + (wv - 1) * rad * 0.42 + Math.sin(wa / rad * 3.6) * rad * 0.12, wx2 = cx + wa; if (wx2 === cx - rad * 0.75) g.moveTo(wx2, wy); else g.lineTo(wx2, wy); } g.stroke(); }
    } else if (p === "star") {
      g.fillStyle = spec.inner;
      for (var st5 = 0; st5 < 5; st5++) { var sta = st5 * 1.2566 - 1.57, s5x = cx + Math.cos(sta) * rad * 0.5, s5y = cy + Math.sin(sta) * rad * 0.5; g.beginPath(); for (var sp5 = 0; sp5 < 10; sp5++) { var sa5 = sta + sp5 * Math.PI / 5, rr5 = sp5 % 2 ? rad * 0.08 : rad * 0.17, px5 = s5x + Math.cos(sa5) * rr5, py5 = s5y + Math.sin(sa5) * rr5; if (sp5 === 0) g.moveTo(px5, py5); else g.lineTo(px5, py5); } g.closePath(); g.fill(); }
    } else if (p === "melon") {
      g.strokeStyle = spec.inner; g.lineWidth = rad * 0.10;
      for (var mg = 0; mg < 6; mg++) { var ma = mg * 1.047; g.beginPath(); g.moveTo(cx + Math.cos(ma) * rad * 0.15, cy + Math.sin(ma) * rad * 0.15); g.lineTo(cx + Math.cos(ma) * rad * 0.85, cy + Math.sin(ma) * rad * 0.85); g.stroke(); }
      g.beginPath(); g.arc(cx, cy, rad * 0.15, 0, 7); g.fillStyle = spec.inner; g.fill();
    } else if (p === "sugar") {
      var rngs = mulberry32(4242), scols = [spec.inner, "#f0c25a", "#7aa8c0", "#e05a4e"];
      for (var sg = 0; sg < 16; sg++) { var gx2 = (rngs() * 2 - 1) * rad * 0.75, gy2 = (rngs() * 2 - 1) * rad * 0.75; if (gx2 * gx2 + gy2 * gy2 > rad * rad * 0.62) continue; g.beginPath(); g.arc(cx + gx2, cy + gy2, rad * (0.05 + rngs() * 0.06), 0, 7); g.fillStyle = scols[Math.floor(rngs() * scols.length)]; g.fill(); }
    } else if (p === "twin") {
      g.fillStyle = spec.inner;
      g.beginPath(); g.arc(cx - rad * 0.3, cy - rad * 0.12, rad * 0.30, 0, 7); g.fill();
      g.beginPath(); g.arc(cx + rad * 0.3, cy + rad * 0.12, rad * 0.30, 0, 7); g.fill();
    } else if (p === "snow") {
      g.strokeStyle = spec.inner; g.lineWidth = rad * 0.08; g.lineCap = "round";
      for (var sn = 0; sn < 6; sn++) { var sa2 = sn * 1.047, ux2 = Math.cos(sa2), uy2 = Math.sin(sa2); g.beginPath(); g.moveTo(cx - ux2 * rad * 0.75, cy - uy2 * rad * 0.75); g.lineTo(cx + ux2 * rad * 0.75, cy + uy2 * rad * 0.75); g.stroke(); for (var br = 0; br < 2; br++) { var bd = rad * (0.35 + br * 0.28); for (var bsign = -1; bsign <= 1; bsign += 2) { var ba = sa2 + bsign * 0.7; g.beginPath(); g.moveTo(cx + ux2 * bd, cy + uy2 * bd); g.lineTo(cx + Math.cos(ba) * bd * 0.8, cy + Math.sin(ba) * bd * 0.8); g.stroke(); } } }
    } else if (p === "amber") {
      var rnga = mulberry32(1899); g.fillStyle = "rgba(255,220,160,0.35)";
      for (var ab = 0; ab < 6; ab++) { var ax2 = (rnga() * 2 - 1) * rad * 0.5, ay2 = (rnga() * 2 - 1) * rad * 0.5; if (ax2 * ax2 + ay2 * ay2 > rad * rad * 0.4) continue; g.beginPath(); g.arc(cx + ax2, cy + ay2, rad * (0.05 + rnga() * 0.09), 0, 7); g.fill(); }
      g.strokeStyle = spec.inner; g.lineWidth = rad * 0.13; g.lineCap = "round";
      g.beginPath(); g.moveTo(cx - rad * 0.45, cy + rad * 0.3); g.quadraticCurveTo(cx - rad * 0.1, cy - rad * 0.55, cx + rad * 0.5, cy - rad * 0.05); g.stroke();
    }
    g.globalAlpha = 1;
  }

  var TEX_CACHE = {};
  function coreTexture(spec) {
    var key = spec.pat + "|" + spec.glass + "|" + spec.inner;
    if (TEX_CACHE[key]) return TEX_CACHE[key];
    var c = document.createElement("canvas");
    c.width = 256; c.height = 128;
    var g = c.getContext("2d");
    g.fillStyle = spec.glass; g.fillRect(0, 0, 256, 128);
    /* 三组花纹均匀铺在经度上，避免接缝过于明显 */
    drawPattern(g, 42, 64, 46, spec);
    drawPattern(g, 128, 64, 52, spec);
    drawPattern(g, 214, 64, 46, spec);
    var tex = new T3.CanvasTexture(c);
    tex.colorSpace = T3.SRGBColorSpace;
    tex.wrapS = T3.RepeatWrapping;
    TEX_CACHE[key] = tex;
    return tex;
  }

  /* 2D 预览精灵（图鉴/换珠/签到/飞罐复用） */
  var SPR = {}, SPR_SIZE = 120;
  function getSprite(key, spec) {
    if (SPR[key]) return SPR[key];
    var c = document.createElement("canvas");
    c.width = c.height = SPR_SIZE;
    var g = c.getContext("2d");
    var cx = SPR_SIZE / 2, cy = SPR_SIZE / 2, rad = SPR_SIZE / 2 - 5;
    var grad = g.createRadialGradient(cx - rad * 0.35, cy - rad * 0.4, rad * 0.1, cx, cy, rad);
    grad.addColorStop(0, "rgba(255,255,255,0.95)");
    grad.addColorStop(0.35, spec.glass);
    grad.addColorStop(0.85, shade(spec.glass, -14));
    grad.addColorStop(1, shade(spec.glass, -30));
    g.fillStyle = grad; g.beginPath(); g.arc(cx, cy, rad, 0, 7); g.fill();
    g.save(); g.beginPath(); g.arc(cx, cy, rad * 0.94, 0, 7); g.clip();
    drawPattern(g, cx, cy, rad, spec); g.restore();
    g.beginPath(); g.ellipse(cx - rad * 0.38, cy - rad * 0.42, rad * 0.30, rad * 0.20, -0.7, 0, 7);
    g.fillStyle = "rgba(255,255,255,0.85)"; g.fill();
    g.beginPath(); g.arc(cx, cy, rad, 0, 7); g.strokeStyle = "rgba(70,50,30,0.35)"; g.lineWidth = 1.5; g.stroke();
    SPR[key] = c;
    return c;
  }

  /* ---------- 3D 弹珠对象池 ---------- */
  var objs = {}; // id → { grp, hi, shadow, lastRoll, lastDir, specKey }
  /* 实心抛光玻璃珠：一颗球就是一整颗珠子，不套半透明外壳（壳+小内核会像气泡）。
     球面直接贴 equirectangular 花纹贴图，clearcoat 给釉面光泽，18 型的颜色/花纹全由 spec 决定。 */
  var GEO = {
    marble: new T3.SphereGeometry(MR * U, 32, 24),
    shooter: new T3.SphereGeometry(SR * U, 36, 28),
    hiM: new T3.SphereGeometry(MR * U * 0.14, 10, 8),
    hiS: new T3.SphereGeometry(SR * U * 0.14, 10, 8),
    shadowM: new T3.CircleGeometry(MR * U * 0.95, 24),
    shadowS: new T3.CircleGeometry(SR * U * 0.95, 24)
  };
  var bodyMatCache = {};
  function bodyMat(spec) {
    var key = spec.pat + "|" + spec.glass + "|" + spec.inner;
    if (bodyMatCache[key]) return bodyMatCache[key];
    var m = new T3.MeshPhysicalMaterial({
      map: coreTexture(spec), color: 0xffffff,
      roughness: 0.22, metalness: 0.0,
      clearcoat: 0.9, clearcoatRoughness: 0.08,
      emissive: new T3.Color(spec.glass), emissiveIntensity: 0.07
    });
    bodyMatCache[key] = m;
    return m;
  }
  var hiMat = new T3.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
  var shadowMat = new T3.MeshBasicMaterial({ color: 0x58402a, transparent: true, opacity: 0.26, depthWrite: false });

  function makeObj(id, m) {
    var shooter = !!m.shooter;
    var spec = st.sim ? st.sim.typeOf(m) : (shooter ? (m.owner === "P" ? SHOOTER_P_BASE : SHOOTER_A) : (T[m.type] || TYPES[0]));
    var grp = new T3.Group();
    /* 整颗珠子就是这一颗实心球：花纹随球自转（grp 四元数），不再有内外两层 */
    var body = new T3.Mesh(shooter ? GEO.shooter : GEO.marble, bodyMat(spec));
    grp.add(body);
    scene.add(grp);
    /* 高光点：属于光源，不随球自转 */
    var hi = new T3.Mesh(shooter ? GEO.hiS : GEO.hiM, hiMat);
    hi.renderOrder = 5;
    scene.add(hi);
    /* 贴地假阴影 */
    var shadow = new T3.Mesh(shooter ? GEO.shadowS : GEO.shadowM, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.006;
    scene.add(shadow);
    var o = { grp: grp, hi: hi, shadow: shadow, lastRoll: 0, lastDir: { x: 0, y: 1 }, specKey: spec.pat + spec.glass };
    objs[id] = o;
    return o;
  }
  function clearObjs() {
    for (var k in objs) {
      var o = objs[k];
      scene.remove(o.grp); scene.remove(o.hi); scene.remove(o.shadow);
    }
    objs = {};
  }
  var _q = new T3.Quaternion(), _axis = new T3.Vector3(), _v3 = new T3.Vector3();

  /* 首页静态展示球（开局前场景不空） */
  var showcase = [];
  function buildShowcase() {
    var demo = [[-70, 40, 2], [55, -35, 3], [10, 85, 5], [-95, -70, 8]];
    demo.forEach(function (d, i) {
      var spec = T[d[2]] || TYPES[0];
      var grp = new T3.Group();
      grp.add(new T3.Mesh(GEO.marble, bodyMat(spec)));
      grp.position.set(d[0] * U, MR * U, d[1] * U);
      grp.rotation.set(i * 0.5, i * 0.8, i * 0.3);
      var sh = new T3.Mesh(GEO.shadowM, shadowMat);
      sh.rotation.x = -Math.PI / 2; sh.position.set(d[0] * U + 0.03, 0.006, d[1] * U + 0.03);
      scene.add(grp); scene.add(sh);
      showcase.push({ grp: grp, sh: sh });
    });
  }
  function setShowcase(on) {
    showcase.forEach(function (s) { s.grp.visible = on; s.sh.visible = on; });
  }
  buildShowcase();

  /* ---------- 布局：两套画布 + 正交相机 frustum ---------- */
  var W = 0, H = 0, dpr = 1;
  var view = { cx: 0, cy: 0, S: 1 };
  function layout() {
    var vw = Math.max(280, window.innerWidth || 390);
    var vh = Math.max(360, window.innerHeight || 780);
    dpr = Math.min(window.devicePixelRatio || 1, 1.6);
    W = vw; H = vh;
    renderer.setPixelRatio(dpr);
    renderer.setSize(vw, vh, false);
    cv.style.width = vw + "px"; cv.style.height = vh + "px";
    fx.width = Math.round(vw * dpr); fx.height = Math.round(vh * dpr);
    fx.style.width = vw + "px"; fx.style.height = vh + "px";
    fctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    /* 正交视野：保证圈（半径 1.5m + 余量）横竖都完整；竖屏后撤不放大视野 */
    var need = (R + 40) * U; // 1.7m
    var aspect = vw / vh;
    var halfH = Math.max(need, need / Math.max(aspect, 0.001));
    var halfW = halfH * aspect;
    camera.left = -halfW; camera.right = halfW;
    camera.top = halfH; camera.bottom = -halfH;
    camera.updateProjectionMatrix();

    /* 世界逻辑坐标 → 屏幕像素（用 project，2D 特效与 3D 球精确对齐） */
    view.cx = w2sx(0); view.cy = w2sy(0);
    view.S = w2sx(1) - w2sx(0);
  }
  function w2s(wx, wy, height) {
    _v3.set(wx * U, height || 0, wy * U).project(camera);
    return { x: (_v3.x * 0.5 + 0.5) * W, y: (-_v3.y * 0.5 + 0.5) * H };
  }
  function w2sx(x) { return w2s(x, 0).x; }
  function w2sy(y) { return w2s(0, y).y; }

  /* ---------- 3D 同步：位置 / 翻滚自转 / 阴影 / 名牌 ---------- */
  function update3D(dt) {
    var sim = st.sim;
    if (!sim) { setShowcase(true); return; }
    setShowcase(false);
    var list = sim.marbles;
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      var o = objs[m.id] || makeObj(m.id, m);
      o.grp.visible = o.hi.visible = o.shadow.visible = !!m.alive;
      if (!m.alive) continue;
      var rad = (m.shooter ? SR : MR) * U;
      o.grp.position.set(m.x * U, rad, m.y * U);
      /* 真 3D 翻滚：滚动弧长驱动绕「垂直于运动方向的水平轴」自转 */
      var roll = m.roll || 0;
      var dRoll = roll - o.lastRoll;
      if (dRoll > 0.0001) {
        var dx = m.vx, dy = m.vy;
        if (Math.abs(dx) + Math.abs(dy) > 0.001) o.lastDir = { x: dx, y: dy };
        var ax = o.lastDir.y, az = -o.lastDir.x;
        var al = Math.sqrt(ax * ax + az * az) || 1;
        _axis.set(ax / al, 0, az / al);
        _q.setFromAxisAngle(_axis, dRoll);
        o.grp.quaternion.premultiply(_q);
        o.lastRoll = roll;
      }
      /* 高光固定偏左上（光源方向），不随自转 */
      o.hi.position.set(m.x * U - rad * 0.34, rad + rad * 0.40, m.y * U - rad * 0.34);
      /* 贴地假阴影稍偏右下 */
      o.shadow.position.set(m.x * U + rad * 0.18, 0.006, m.y * U + rad * 0.18);
    }
    /* 对手母珠名牌：DOM 投影定位 */
    if (ui.nametag && sim.aShooter.alive) {
      var p = w2s(sim.aShooter.x, sim.aShooter.y, SR * U * 2.0);
      ui.nametag.style.left = p.x + "px";
      ui.nametag.style.top = p.y + "px";
      ui.nametag.style.display = st.started ? "block" : "none";
      ui.nametag.textContent = RIVALS[Math.min(st.roundIdx, RIVALS.length - 1)].name;
    } else if (ui.nametag) ui.nametag.style.display = "none";
  }

  /* ============================================================
   * 游戏状态 / 事件 / 结算（清台制）
   * ============================================================ */
  var st = {
    started: false, roundIdx: 0, totalScore: 0,
    sim: null, drag: null,
    fly: [], sparks: [], floats: [],
    over: false, paused: false, autoT: 0,
    roundScore: 0, roundColl: []
  };

  function startRound(idx, keepScore) {
    clearObjs();
    st.roundIdx = idx;
    if (!keepScore) st.totalScore = 0;
    st.sim = makeSim(idx, (Date.now() & 0xffff) | 1);
    st.sim.shooterPSpec = shooterSpec();
    st.sim.events.length = 0;
    st.fly = []; st.sparks = []; st.floats = [];
    st.roundScore = 0; st.roundColl = [];
    st.over = false; st.paused = false;
    st.drag = null;
    var rival = RIVALS[Math.min(idx, RIVALS.length - 1)];
    updateHUD();
    setHint(idx === 0
      ? "对手：" + rival.name + "「" + rival.taunt + "」——拖住屏幕往后拉，把圈里的珠子全弹出去！"
      : "对手：" + rival.name + "「" + rival.taunt + "」");
  }

  function setHint(s) { if (ui.hint) ui.hint.textContent = s; }

  function updateHUD() {
    ui.roundV.textContent = (st.roundIdx + 1) + "/5";
    ui.jarV.textContent = invSum();
    var rival = RIVALS[Math.min(st.roundIdx, RIVALS.length - 1)];
    ui.oppName.textContent = rival.name;
    var left = st.sim ? st.sim.targetsLeft() : 0;
    ui.oppLeft.textContent = "圈内剩 " + left + " 颗";
  }
  function refreshHome() {
    ui.homeBest.textContent = best;
    ui.homeColl.textContent = Object.keys(collection).length + "/18";
    ui.homeJar.textContent = invSum();
    ui.btnSign.classList.toggle("ready", signReady());
  }

  function consumeEvents() {
    var evs = st.sim.events;
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.ev === "flick") {
        SFX.flick(e.power);
      } else if (e.ev === "clack") {
        SFX.clack(e.strength); spawnSpark(e.x, e.y, e.strength);
      } else if (e.ev === "out") {
        SFX.puff(); chalkPuff(e.x, e.y);
        if (e.by === "P") {
          flyToJar(e.id, e.type);
          var t = T[e.type];
          if (t) addFloat(e.x, e.y, "+" + t.value, t);
        } else {
          /* 被对手抢走：红字提示，不进玩家罐 */
          var lt = T[e.type];
          addFloat(e.x, e.y, "被抢走", { inner: "#c0392b" });
          toast(lt ? "慢一步 · " + lt.name + "被抢了" : "慢一步 · 被抢了一颗");
        }
      } else if (e.ev === "gain") {
        if (e.outs >= 2) SFX.gain(e.outs);
        st.roundScore = st.sim.scoreP;
        updateHUD();
      } else if (e.ev === "snatch") {
        SFX.snatch();
        updateHUD();
      } else if (e.ev === "foul") {
        SFX.foul();
        setHint(e.owner === "P" ? "母珠出圈了，放回原地 · 换对面" : "对面母珠出圈，放回 · 轮到你了");
      } else if (e.ev === "extra") {
        if (e.owner === "P") { setHint("好球！母珠留圈内 · 连着弹"); toast("连着弹！"); }
      } else if (e.ev === "cleared") {
        onRoundCleared();
      }
    }
    evs.length = 0;
  }

  function chalkPuff(wx, wy) {
    var rng = mulberry32((wx * 1000 + wy) | 0);
    for (var i = 0; i < 10; i++) {
      var a = rng() * 6.28, sp2 = 20 + rng() * 60;
      var p = w2s(wx, wy);
      st.sparks.push({ x: p.x, y: p.y, vx: Math.cos(a) * sp2, vy: Math.sin(a) * sp2 - 20,
        life: 0.5 + rng() * 0.4, t: 0, chalk: true, r: 1.5 + rng() * 2.5 });
    }
  }
  function spawnSpark(wx, wy, s) {
    var p = w2s(wx, wy);
    for (var i = 0; i < Math.round(3 + s * 5); i++) {
      var a = Math.random() * 6.28;
      st.sparks.push({ x: p.x, y: p.y, vx: Math.cos(a) * (40 + Math.random() * 120),
        vy: Math.sin(a) * (40 + Math.random() * 120), life: 0.25 + Math.random() * 0.25, t: 0, chalk: false, r: 1 + Math.random() * 2 });
    }
  }
  function flyToJar(id, type) {
    var m = null;
    for (var i = 0; i < st.sim.marbles.length; i++) if (st.sim.marbles[i].id === id) m = st.sim.marbles[i];
    if (!m) return;
    var t = T[type] || TYPES[0];
    var p = w2s(m.x, m.y);
    st.fly.push({ sx: p.x, sy: p.y, tx: Math.min(W - 52, 340), ty: 30,
      sprite: getSprite("t" + t.id, t), t: 0, dur: 0.75, r: MR * view.S, jar: t, roll: 0 });
    /* 抢收 → 入库 */
    invAdd(t.id, 1);
    if (!collection[t.id]) {
      collection[t.id] = 1;
      try { lsSet(LS.coll, JSON.stringify(Object.keys(collection).map(Number))); } catch (e) {}
      if (t.tier >= 2) toast("收进新弹珠：" + t.name + "！");
    }
    st.roundColl.push(type);
    updateHUD();
  }
  function addFloat(wx, wy, text, t) {
    var p = w2s(wx, wy);
    st.floats.push({ x: p.x, y: p.y, text: text, t: 0, color: t ? t.inner : "#5a4232" });
  }

  /* ---------- 回合结束（清台才结算） ---------- */
  function rivalOf() { return RIVALS[Math.min(st.roundIdx, RIVALS.length - 1)]; }
  function onRoundCleared() {
    st.over = true;
    SFX.clear();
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
    var takenP = st.sim.collectedP.length, takenA = st.sim.collectedA.length;
    ui.clearNote.textContent = "用了 " + shots + " 杆 · 你收 " + takenP + " 颗 / 被抢 " + takenA + " 颗 · 全圈清台";
    var rv = rivalOf();
    ui.clearSay.innerHTML = "<b>" + rv.name + "</b>：「" + (takenP >= takenA ? rv.yield : rv.grab) + "」";
    setTimeout(function () { show(ui.ovClear); }, 700);
    updateHUD();
    setHint("");
  }
  function onGameEnd() {
    var n = Object.keys(collection).length;
    ui.endScore.textContent = st.totalScore;
    var tot = 0; stars.forEach(function (s) { tot += s; });
    ui.endStars.textContent = "★ " + tot + " / 15";
    ui.endColl.textContent = "图鉴 " + n + " / 18" + (n >= 18 ? " · 十八颗全收了！" : "");
    ui.endNote.textContent = "玻璃罐里攒了 " + invSum() + " 颗弹珠——都是你一杆一杆弹回来的";
    show(ui.ovEnd);
  }

  function show(el) { if (el) el.classList.add("show"); }
  function hide(el) { if (el) el.classList.remove("show"); }
  var toastT = null;
  function toast(s) {
    if (!ui.toast) return;
    ui.toast.textContent = s; ui.toast.classList.add("show");
    if (toastT) clearTimeout(toastT);
    toastT = setTimeout(function () { ui.toast.classList.remove("show"); }, 1400);
  }

  /* ---------- 输入：拉弓弹射 ---------- */
  var PULL_MAX = 260;
  function onDown(x, y) {
    ensureAC();
    if (!st.started || st.over || st.paused) return;
    if (st.sim.phase !== "p_aim") return;
    st.drag = { x0: x, y0: y, x: x, y: y };
  }
  function onMove(x, y) { if (st.drag) { st.drag.x = x; st.drag.y = y; } }
  function onUp() {
    if (!st.drag) return;
    var d = st.drag; st.drag = null;
    if (st.sim.phase !== "p_aim") return;
    var dx = d.x0 - d.x, dy = d.y0 - d.y;
    var pull = len(dx, dy);
    if (pull < 18) return;
    var power = clamp((pull - 18) / (PULL_MAX - 18), 0, 1);
    st.sim.shoot("P", Math.atan2(dy, dx), power);
  }
  cv.addEventListener("pointerdown", function (e) {
    if (e.isPrimary === false) return;
    onDown(e.clientX, e.clientY);
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    e.preventDefault();
  }, { passive: false });
  cv.addEventListener("pointermove", function (e) { onMove(e.clientX, e.clientY); }, { passive: true });
  cv.addEventListener("pointerup", function () { onUp(); }, { passive: true });
  cv.addEventListener("pointercancel", function () { st.drag = null; }, { passive: true });

  /* ---------- 图鉴 / 换弹珠 / 签到面板（DOM + 2D 预览） ---------- */
  function openJar() {
    var g = ui.jarGrid; g.innerHTML = "";
    TYPES.forEach(function (t) {
      var cell = document.createElement("div");
      cell.className = "jcell" + (collection[t.id] ? "" : " unknown");
      var c = document.createElement("canvas"); c.width = c.height = 72;
      var cg = c.getContext("2d");
      if (collection[t.id]) {
        cg.drawImage(getSprite("t" + t.id, t), 0, 0, 72, 72);
        var own = document.createElement("div"); own.className = "jown"; own.textContent = "×" + (inv[t.id] || 0); cell.appendChild(own);
      } else {
        cg.beginPath(); cg.arc(36, 36, 28, 0, 7); cg.fillStyle = "rgba(120,96,66,0.12)"; cg.fill();
        cg.fillStyle = "#a8896c"; cg.font = "20px sans-serif"; cg.textAlign = "center"; cg.fillText("?", 36, 43);
      }
      cell.appendChild(c);
      var nm = document.createElement("div"); nm.className = "jnm"; nm.textContent = collection[t.id] ? t.name : "？？？"; cell.appendChild(nm);
      var vl = document.createElement("div"); vl.className = "jvl"; vl.textContent = collection[t.id] ? t.value + " 分" : "还没赢到"; cell.appendChild(vl);
      g.appendChild(cell);
    });
    show(ui.ovJar);
  }
  function openPick() {
    var g = ui.pickGrid; g.innerHTML = "";
    var mkCell = function (typeId, spec, ownN) {
      var cell = document.createElement("div");
      cell.className = "jcell can" + ((shType || 0) === typeId ? " sel" : "");
      var c = document.createElement("canvas"); c.width = c.height = 72;
      c.getContext("2d").drawImage(getSprite(typeId === 0 ? "sp" : "t" + typeId, spec), 0, 0, 72, 72);
      cell.appendChild(c);
      var nm = document.createElement("div"); nm.className = "jnm"; nm.textContent = spec.name; cell.appendChild(nm);
      var vl = document.createElement("div"); vl.className = "jvl";
      vl.textContent = typeId === 0 ? "经典款" : (ownN > 0 ? "有 " + ownN + " 颗" : "还没赢到"); cell.appendChild(vl);
      cell.addEventListener("click", function () {
        shType = typeId; lsSet(LS.shType, shType);
        if (st.sim) st.sim.shooterPSpec = shooterSpec();
        openPick(); toast("母珠换成：" + spec.name);
      });
      g.appendChild(cell);
    };
    mkCell(0, SHOOTER_P_BASE, 1);
    TYPES.forEach(function (t) {
      var n = inv[t.id] || 0;
      if (!collection[t.id] && n <= 0) {
        var cell = document.createElement("div"); cell.className = "jcell";
        var c = document.createElement("canvas"); c.width = c.height = 72;
        var cg = c.getContext("2d");
        cg.beginPath(); cg.arc(36, 36, 28, 0, 7); cg.fillStyle = "rgba(120,96,66,0.12)"; cg.fill();
        cg.fillStyle = "#a8896c"; cg.font = "20px sans-serif"; cg.textAlign = "center"; cg.fillText("?", 36, 43);
        cell.appendChild(c);
        var nm = document.createElement("div"); nm.className = "jnm"; nm.textContent = "？？？"; cell.appendChild(nm);
        var vl = document.createElement("div"); vl.className = "jvl"; vl.textContent = "还没赢到"; cell.appendChild(vl);
        g.appendChild(cell);
      } else mkCell(t.id, t, n);
    });
    show(ui.ovPick);
  }
  var signPicks = null;
  function openSign() {
    if (!signReady()) { toast("今天已经签过啦"); return; }
    signPicks = rollSignMarbles();
    var row = ui.signRow; row.innerHTML = "";
    signPicks.forEach(function (id) {
      var t = T[id], box = document.createElement("div"); box.className = "sg";
      var c = document.createElement("canvas"); c.width = c.height = 72;
      c.getContext("2d").drawImage(getSprite("t" + id, t), 0, 0, 72, 72);
      box.appendChild(c);
      var nm = document.createElement("div"); nm.className = "nm"; nm.textContent = t.name; box.appendChild(nm);
      row.appendChild(box);
    });
    show(ui.ovSign);
  }
  function takeSign() {
    if (!signPicks) { hide(ui.ovSign); return; }
    signPicks.forEach(function (id) { invAdd(id, 1); });
    lsSet(LS.sign, todayStr()); signPicks = null;
    hide(ui.ovSign); toast("收进玻璃罐啦 · 明天再来");
    refreshHome(); updateHUD();
  }

  /* ---------- bot 自动玩（auto=1 / 演示） ---------- */
  function autoStep(dt) {
    st.autoT -= dt;
    if (st.sim.phase === "p_aim" && st.autoT <= 0) {
      var plan = botPlan(st.sim);
      st.sim.shoot("P", plan.angle, plan.power);
      st.autoT = 1.6; // 拉长间隔，缩略图截到的是「珠子散开但还在圈里」的饱满画面
    }
  }

  /* ---------- 主循环 ---------- */
  var lastT = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!lastT) lastT = ts;
    var dt = Math.min(0.05, (ts - lastT) / 1000);
    lastT = ts;
    if (!st.started) { update3D(dt); renderer.render(scene, camera); drawFx(0); return; }
    if (st.paused) { update3D(0); renderer.render(scene, camera); return; }

    if (IS_AUTO) autoStep(dt);
    /* HUD 每帧幂等同步：出圈/抢收/事件链任何一条路径都不必各自记得刷 UI，
       尤其「被对手抢走」只有 toast 没有 updateHUD，曾导致剩余数滞后。 */
    if (st.sim) { st.sim.tick(dt); consumeEvents(); updateHUD(); }
    for (var i = st.sparks.length - 1; i >= 0; i--) {
      var p = st.sparks[i]; p.t += dt;
      if (p.t > p.life) { st.sparks.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 130 * dt;
    }
    for (var f = st.floats.length - 1; f >= 0; f--) { st.floats[f].t += dt; if (st.floats[f].t > 1.1) st.floats.splice(f, 1); }
    for (var fy = st.fly.length - 1; fy >= 0; fy--) {
      var fly = st.fly[fy]; fly.t += dt; fly.roll = (fly.roll || 0) + dt * 9;
      if (fly.t > fly.dur) { st.fly.splice(fy, 1); SFX.ding(fly.jar ? fly.jar.tier : 0); }
    }
    update3D(dt);
    renderer.render(scene, camera);
    drawFx(dt);
  }

  /* ---------- 2D 特效层（瞄准/粒子/浮字/飞罐） ---------- */
  function hexToRgb(hex) {
    if (hex && hex[0] === "#") { var n = parseInt(hex.slice(1), 16); return (n >> 16) + "," + ((n >> 8) & 255) + "," + (n & 255); }
    return "90,66,50";
  }
  function drawFx(dt) {
    fctx.clearRect(0, 0, W, H);
    var sim = st.sim;
    if (!sim || !st.started) return;

    if (sim.foulFlash > 0) {
      sim.foulFlash = Math.max(0, sim.foulFlash - dt * 1.6);
      var c = w2s(0, 0), rp = w2s(R, 0);
      fctx.beginPath(); fctx.arc(c.x, c.y, Math.abs(rp.x - c.x), 0, 7);
      fctx.strokeStyle = "rgba(224,90,78," + (sim.foulFlash * 0.5) + ")"; fctx.lineWidth = 5; fctx.stroke();
    }
    /* 瞄准 */
    if (st.drag && sim.phase === "p_aim") drawAim();
    else if (sim.phase === "p_aim" && sim.turn === "P" && !st.over) drawRestGuide();
    if (sim.phase === "a_think") drawAiThink();
    /* 轮到玩家：母珠呼吸圈 */
    if (sim.phase === "p_aim" && !st.over && sim.pShooter.alive) {
      var p = w2s(sim.pShooter.x, sim.pShooter.y), r = SR * view.S;
      var pulse = 0.5 + 0.5 * Math.sin(performance.now() / 300);
      fctx.beginPath(); fctx.arc(p.x, p.y, r + 7 + pulse * 4, 0, 7);
      fctx.strokeStyle = "rgba(255,252,240," + (0.35 + pulse * 0.35) + ")";
      fctx.lineWidth = 2.5; fctx.setLineDash([7, 6]); fctx.stroke(); fctx.setLineDash([]);
    }
    /* 粒子 */
    for (var i = 0; i < st.sparks.length; i++) {
      var sp = st.sparks[i], a2 = 1 - sp.t / sp.life;
      fctx.beginPath(); fctx.arc(sp.x, sp.y, sp.r * (sp.chalk ? 1 : a2 + 0.4), 0, 7);
      fctx.fillStyle = sp.chalk ? "rgba(255,252,240," + (a2 * 0.9) + ")" : "rgba(255,232,180," + (a2 * 0.8) + ")";
      fctx.fill();
    }
    /* 飞向罐子的弹珠 */
    for (var f2 = 0; f2 < st.fly.length; f2++) {
      var fly = st.fly[f2], t = fly.t / fly.dur, tt = t * t * (3 - 2 * t);
      var mx = fly.sx + (fly.tx - fly.sx) * tt, my = fly.sy + (fly.ty - fly.sy) * tt - Math.sin(t * Math.PI) * 130;
      var rr = fly.r * (1 - t * 0.55);
      fctx.save(); fctx.globalAlpha = 1 - t * t * 0.35;
      fctx.translate(mx, my); fctx.rotate(fly.roll || 0);
      fctx.drawImage(fly.sprite, -rr, -rr, rr * 2, rr * 2); fctx.restore();
    }
    /* 浮字 */
    fctx.textAlign = "center";
    for (var f3 = 0; f3 < st.floats.length; f3++) {
      var fo = st.floats[f3], a3 = fo.t < 0.15 ? fo.t / 0.15 : Math.max(0, 1 - (fo.t - 0.15) / 0.95);
      fctx.font = "bold " + Math.round(15 + 4 * view.S / 1.6) + "px 'PingFang SC','Microsoft YaHei',sans-serif";
      fctx.fillStyle = "rgba(" + hexToRgb(fo.color) + "," + a3 + ")";
      fctx.strokeStyle = "rgba(255,250,238," + (a3 * 0.8) + ")"; fctx.lineWidth = 3;
      var yy = fo.y - fo.t * 34;
      fctx.strokeText(fo.text, fo.x, yy); fctx.fillText(fo.text, fo.x, yy);
    }
  }
  function drawAim() {
    var d = st.drag, sh = st.sim.pShooter;
    var dx = d.x0 - d.x, dy = d.y0 - d.y, pull = len(dx, dy);
    if (pull < 6) return;
    var power = clamp((pull - 18) / (PULL_MAX - 18), 0, 1);
    var ang = Math.atan2(dy, dx), ux = Math.cos(ang), uy = Math.sin(ang);
    var p = w2s(sh.x, sh.y), L = (60 + power * 240) * view.S / 1.6;
    var r0 = SR * view.S;
    fctx.setLineDash([9, 8]); fctx.beginPath();
    fctx.moveTo(p.x + ux * r0, p.y + uy * r0);
    fctx.lineTo(p.x + ux * (r0 + L), p.y + uy * (r0 + L));
    fctx.strokeStyle = "rgba(255,252,240,0.9)"; fctx.lineWidth = 3; fctx.stroke(); fctx.setLineDash([]);
    var ax = p.x + ux * (r0 + L + 10), ay = p.y + uy * (r0 + L + 10);
    fctx.beginPath(); fctx.moveTo(ax, ay);
    fctx.lineTo(ax - ux * 13 - uy * 7, ay - uy * 13 + ux * 7);
    fctx.lineTo(ax - ux * 13 + uy * 7, ay - uy * 13 - ux * 7);
    fctx.closePath(); fctx.fillStyle = "rgba(255,252,240,0.9)"; fctx.fill();
    fctx.beginPath(); fctx.arc(p.x, p.y, r0 + 13, -Math.PI / 2, -Math.PI / 2 + power * Math.PI * 2);
    fctx.strokeStyle = power > 0.85 ? "rgba(224,90,78,0.9)" : "rgba(240,194,90,0.9)";
    fctx.lineWidth = 5; fctx.lineCap = "round"; fctx.stroke();
    fctx.beginPath(); fctx.moveTo(p.x, p.y); fctx.lineTo(d.x, d.y);
    fctx.strokeStyle = "rgba(224,90,78,0.30)"; fctx.lineWidth = 2.5; fctx.stroke();
    fctx.beginPath(); fctx.arc(d.x, d.y, 9, 0, 7); fctx.fillStyle = "rgba(224,90,78,0.5)"; fctx.fill();
  }
  function drawRestGuide() {
    var sh = st.sim.pShooter, p = w2s(sh.x, sh.y);
    var pulse = Math.sin(performance.now() / 380);
    fctx.beginPath(); fctx.moveTo(p.x, p.y - 46 - pulse * 5);
    fctx.lineTo(p.x - 8, p.y - 58 - pulse * 5); fctx.lineTo(p.x + 8, p.y - 58 - pulse * 5);
    fctx.closePath(); fctx.fillStyle = "rgba(255,252,240,0.85)"; fctx.fill();
    fctx.font = "bold 13px 'PingFang SC','Microsoft YaHei',sans-serif"; fctx.textAlign = "center";
    fctx.fillStyle = "rgba(255,252,240,0.9)"; fctx.fillText("从这里弹出去", p.x, p.y - 66 - pulse * 5);
  }
  function drawAiThink() {
    var sh = st.sim.aShooter, p = w2s(sh.x, sh.y);
    var t = 1 - st.sim.thinkT / AI_THINK;
    fctx.beginPath(); fctx.arc(p.x, p.y, (SR * view.S + 12) * 0.9, -Math.PI / 2, -Math.PI / 2 + t * Math.PI * 2);
    fctx.strokeStyle = "rgba(168,104,44,0.75)"; fctx.lineWidth = 4; fctx.stroke();
    fctx.font = "12px 'PingFang SC','Microsoft YaHei',sans-serif"; fctx.textAlign = "center";
    fctx.fillStyle = "rgba(122,84,44,0.85)"; fctx.fillText("对面瞄准中…", p.x, p.y - SR * view.S - 14);
  }

  /* ---------- UI 绑定 ---------- */
  function closeAllOv() {
    ["ovHome", "ovPause", "ovClear", "ovEnd", "ovJar", "ovPick", "ovSign"].forEach(function (id) { hide(ui[id]); });
  }
  function goHome() {
    closeAllOv(); st.started = false; st.paused = false; st.sim = null;
    clearObjs(); refreshHome(); show(ui.ovHome); setHint("");
  }
  ui.btnStart.addEventListener("click", function () { ensureAC(); st.started = true; hide(ui.ovHome); startRound(0, false); });
  ui.btnNext.addEventListener("click", function () {
    hide(ui.ovClear);
    if (st.roundIdx >= 4) { onGameEnd(); return; }
    startRound(st.roundIdx + 1, true);
  });
  ui.btnReplay.addEventListener("click", function () { hide(ui.ovClear); startRound(st.roundIdx, true); });
  ui.btnAgain.addEventListener("click", function () { hide(ui.ovEnd); startRound(0, false); });
  ui.btnHome2.addEventListener("click", goHome);
  ui.jarChip.addEventListener("click", openJar);
  ui.btnJar2.addEventListener("click", openJar);
  ui.btnJarClose.addEventListener("click", function () { hide(ui.ovJar); });
  ui.btnMute.addEventListener("click", function () { ensureAC(); setMute(!muted); });
  ui.btnPause.addEventListener("click", function () {
    if (!st.started || st.over) return;
    st.paused = true; st.drag = null; show(ui.ovPause);
  });
  ui.btnResume.addEventListener("click", function () { hide(ui.ovPause); st.paused = false; lastT = 0; });
  ui.btnRestart.addEventListener("click", function () { hide(ui.ovPause); st.paused = false; startRound(st.roundIdx, true); });
  ui.btnHome.addEventListener("click", goHome);
  ui.btnPick.addEventListener("click", openPick);
  ui.btnPickClose.addEventListener("click", function () { hide(ui.ovPick); });
  ui.btnSign.addEventListener("click", openSign);
  ui.btnSignTake.addEventListener("click", takeSign);

  window.addEventListener("resize", function () { layout(); });
  document.addEventListener("visibilitychange", function () { lastT = 0; });

  setMute(muted);
  layout();
  refreshHome();

  /* auto=1：直接开局 + 抛出两颗物件并推进 ~1s（缩略图非空场、球在滚）
     只打一杆，推进到珠子散开就停，避免预热把台面清掉。 */
  if (IS_AUTO) {
    st.started = true;
    startRound(0, false);
    var pl = botPlan(st.sim);
    st.sim.shoot("P", pl.angle, pl.power);
    for (var t2 = 0; t2 < 36; t2++) st.sim.tick(1 / 60); // 0.6s：球已散开、翻滚可见
    st.sim.events.length = 0;
    st.sparks.length = 0; st.floats.length = 0; st.fly.length = 0;
    st.autoT = 2.2;
  }
  requestAnimationFrame(frame);

  /* ---------- 测试钩子 ---------- */
  window.__SWEEP = {
    state: st,
    startRound: startRound,
    updateHUD: updateHUD,
    /* 与真实输入 onDown/onUp 同一套守卫：暂停/未开局/已结算时不得出杆 */
    shoot: function (angle, power) { return st.sim && st.started && !st.over && !st.paused && st.sim.shoot("P", angle, power); },
    botShot: function () {
      if (st.sim && st.sim.phase === "p_aim") { var pl = botPlan(st.sim); st.sim.shoot("P", pl.angle, pl.power); return true; }
      return false;
    },
    renderer: function () { return renderer; },
    scene: function () { return scene; },
    camera: function () { return camera; },
    objCount: function () { return Object.keys(objs).length; },
    objOf: function (id) { return objs[id] || null; },
    quatOf: function (id) { var o = objs[id]; return o ? [o.grp.quaternion.x, o.grp.quaternion.y, o.grp.quaternion.z, o.grp.quaternion.w] : null; },
    project: function (wx, wy) { var p = w2s(wx, wy); return { x: p.x, y: p.y }; },
    ndc: function (wx, wy) { _v3.set(wx * U, MR * U, wy * U).project(camera); return { x: _v3.x, y: _v3.y }; },
    /* 测试用：把圈内目标珠全部弹出去（模拟清台）→ settle */
    forceClear: function () {
      var S = st.sim; if (!S) return false;
      for (var i = 0; i < S.marbles.length; i++) { var m = S.marbles[i]; if (!m.shooter && m.alive) { m.alive = false; m.out = true; m.scored = true; } }
      S.outsLast = 0; S.lastOwner = "P"; S.phase = "physics"; S.settle();
      return true;
    }
  };
})();
