/* 鸣钟 · Bell Chime 3D —— 纯逻辑内核（UMD，零 DOM，node 与浏览器双端共用）
 * 设计骨架：试菜（撞准编钟逐步调弹道）+ 充电宝（回响攒满给一发宽判定球，触发即清零）
 * 计分铁律：noop 恒 0；先撞钟算分 → 过关 → 结算冻结；回响触发即清零，不做累积棘轮。
 */
(function (root, factory) {
  var ns = factory();
  if (typeof module === 'object' && module.exports) module.exports = ns;
  root.BellCore = ns;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  // 宫 商 角 徵 羽 = C D E G A
  var PENT = [261.63, 293.66, 329.63, 392.00, 440.00];
  var NOTE_CN = ['宫', '商', '角', '徵', '羽'];
  // 五口编钟沿 x 轴等距排列，index 0..4 从左到右、音高递增
  var BELL_X = [-2.4, -1.2, 0, 1.2, 2.4];
  var START_Z = 7.5, BELL_Z = -7.5;          // 球道纵深 15m（真实米制）
  var BALL_R = 0.16;
  var HIT_R = 0.66, WIDE_MUL = 1.55;         // 判定半径 / 回响宽判定倍率
  var RES_MAX = 3;                            // 回响上限
  var COMBO_CAP = 4;                          // 连击倍率上限

  // 10 段曲谱：音高 index 序列，逐关变长变绕
  var LEVELS = [
    [0],
    [0, 2],
    [4, 2, 0],
    [0, 1, 2, 3, 4],
    [2, 4, 1, 3],
    [4, 3, 2, 1, 0],
    [0, 2, 4, 2, 0],
    [1, 3, 0, 4, 2],
    [0, 1, 2, 3, 4, 3, 2, 1],
    [4, 2, 0, 3, 1, 4, 0, 2]
  ];

  function create() {
    return {
      phase: 'menu',        // menu | play | over
      score: 0, finalScore: 0, best: 0,
      combo: 1, streak: 0, longest: 0,
      resonance: 0,         // 回响能量 0..3
      pendingWide: false,   // 回响满 → 下一发宽判定
      level: 0,             // 当前曲谱序号 0..LEVELS.length-1
      targetIdx: 0,         // 当前曲谱进行到第几个音
      hits: 0, wrongs: 0, empties: 0, throws: 0,
      cleared: 0,           // 已通关曲谱段数
      ball: newBall(),
      time: 0
    };
  }

  function newBall() {
    return {
      x: 0, y: BALL_R, z: START_Z, vx: 0, vz: 0,
      phase: 'ready',       // ready | rolling | done
      wide: false, resetT: 0, prevZ: START_Z
    };
  }

  function reset(s) {
    var best = s.best || 0;
    var k = create();
    k.best = best;
    return k;
  }

  function start(s) {
    var keepBest = s.best || 0;
    var k = create();
    k.best = keepBest;
    k.phase = 'play';
    // 用对象引用替换，方便外部持有的 state 引用不失效
    Object.keys(k).forEach(function (key) { s[key] = k[key]; });
    return s;
  }

  function levelLen(s) { return LEVELS[s.level] ? LEVELS[s.level].length : 0; }
  function targetNote(s) {
    var seq = LEVELS[s.level];
    return seq ? seq[s.targetIdx] : -1;
  }

  // 投球：aim ∈ [-1,1] 横向瞄准；power ∈ [0,1] 力度（决定前进速度与横移幅度）
  function throwBall(s, aim, power) {
    if (s.phase !== 'play' || s.ball.phase !== 'ready') return false;
    aim = Math.max(-1, Math.min(1, aim || 0));
    power = Math.max(0, Math.min(1, power == null ? 0.55 : power));
    var b = s.ball;
    b.vz = -(7 + power * 7);       // 前进 7~14 m/s
    b.vx = aim * 4.2;              // 横向瞄准
    b.x = 0; b.z = START_Z; b.prevZ = START_Z;
    b.phase = 'rolling';
    b.wide = s.pendingWide;        // 把待发回响转入本球
    s.pendingWide = false;
    s.throws++;
    return true;
  }

  // 推进物理；返回本帧事件数组。事件由渲染层消费（音效/粒子/toast），不影响计分。
  function step(s, dt) {
    var evs = [];
    if (dt < 0) dt = 0; if (dt > 0.05) dt = 0.05;
    if (s.phase !== 'play') return evs;
    s.time += dt;
    var b = s.ball;

    if (b.phase === 'done') {
      b.resetT -= dt;
      if (b.resetT <= 0) {
        var nb = newBall();
        Object.keys(nb).forEach(function (k) { b[k] = nb[k]; });
      }
      return evs;
    }
    if (b.phase !== 'rolling') return evs;

    var SUB = 4, sdt = dt / SUB;
    for (var i = 0; i < SUB; i++) {
      b.prevZ = b.z;
      // 摩擦按 pow(k, dt*60) 衰减，保证与帧率无关
      b.vz *= Math.pow(0.996, sdt * 60);
      b.x += b.vx * sdt;
      b.z += b.vz * sdt;
      b.y = BALL_R;

      // 撞钟平面：自上而下（+z → -z）穿过 BELL_Z 的那一刻判定
      if (b.prevZ > BELL_Z && b.z <= BELL_Z) {
        var best = -1, bestD = Infinity;
        for (var j = 0; j < BELL_X.length; j++) {
          var d = Math.abs(b.x - BELL_X[j]);
          if (d < bestD) { bestD = d; best = j; }
        }
        var hitR = HIT_R * (b.wide ? WIDE_MUL : 1);
        if (best >= 0 && bestD <= hitR) {
          onHit(s, best, evs);
        } else {
          onEmpty(s, evs);
        }
        b.phase = 'done'; b.resetT = 0.5;
        b.vx = 0; b.vz = 0;
        return evs;
      }
      // 飞出球道边界（极端瞄准）：空投
      if (Math.abs(b.x) > 4.2 || b.z < BELL_Z - 1) {
        onEmpty(s, evs);
        b.phase = 'done'; b.resetT = 0.5;
        b.vx = 0; b.vz = 0;
        return evs;
      }
    }
    return evs;
  }

  function mult(s) { return Math.min(COMBO_CAP, 1 + (s.combo - 1) * 0.25); }

  function onHit(s, bell, evs) {
    var correct = (bell === targetNote(s));
    s.hits++;
    var base = 10 + (correct ? 30 : 0);
    var wideBonus = s.ball.wide ? 1.5 : 1;
    var pts = Math.round(base * mult(s) * wideBonus);

    // 先算分
    s.score += pts;
    evs.push({ type: 'hit', bell: bell, note: NOTE_CN[bell], correct: correct, pts: pts, wide: s.ball.wide });

    if (correct) {
      s.combo++; if (s.combo > s.longest) s.longest = s.combo;
      s.streak++;
      s.targetIdx++;
      // 回响只在撞对时增长；满则触发宽判定球并立即清零（防棘轮）
      if (!s.ball.wide) {
        s.resonance = Math.min(RES_MAX, s.resonance + 1);
        if (s.resonance >= RES_MAX) {
          s.resonance = 0;
          s.pendingWide = true;
          evs.push({ type: 'resonance' });
        }
      }
      // 过关判定
      if (s.targetIdx >= levelLen(s)) {
        s.cleared++;
        var bonus = 100 * (s.level + 1);
        s.score += bonus;
        evs.push({ type: 'level', level: s.level, bonus: bonus });
        if (s.level >= LEVELS.length - 1) {
          // 全部曲谱完成 → 胜利结算（先算完 bonus 再冻结）
          s.phase = 'over';
          s.finalScore = s.score;
          if (s.score > s.best) s.best = s.score;
          evs.push({ type: 'win', score: s.finalScore });
        } else {
          s.level++;
          s.targetIdx = 0;
        }
      }
    } else {
      // 撞错：不断进度、不扣分，只断连击（试菜：先落地再调）
      s.wrongs++;
      s.combo = 1; s.streak = 0;
    }
    if (s.score > s.best && s.phase !== 'over') s.best = s.score;
  }

  function onEmpty(s, evs) {
    s.empties++;
    s.combo = 1; s.streak = 0;
    evs.push({ type: 'empty' });
  }

  // 收手结算：冻结 finalScore，之后 step 不再计分
  function finish(s) {
    if (s.phase === 'over') return s.finalScore;
    s.finalScore = s.score;
    s.phase = 'over';
    if (s.score > s.best) s.best = s.score;
    return s.finalScore;
  }

  // 供渲染层用的瞄准落点预测（球从 x=0 出发到 BELL_Z 时的 x）
  function predictLandX(aim, power) {
    aim = Math.max(-1, Math.min(1, aim || 0));
    power = Math.max(0, Math.min(1, power == null ? 0.55 : power));
    var vz = 7 + power * 7, vx = aim * 4.2;
    var z = START_Z, x = 0, dt = 1 / 120, guard = 0;
    while (z > BELL_Z && guard++ < 4000) {
      vz *= Math.pow(0.996, dt * 60);
      z -= vz * dt;
      x += vx * dt;
    }
    return x;
  }

  return {
    PENT: PENT, NOTE_CN: NOTE_CN, BELL_X: BELL_X, LEVELS: LEVELS,
    START_Z: START_Z, BELL_Z: BELL_Z, BALL_R: BALL_R,
    HIT_R: HIT_R, WIDE_MUL: WIDE_MUL, RES_MAX: RES_MAX, COMBO_CAP: COMBO_CAP,
    create: create, reset: reset, start: start, throwBall: throwBall,
    step: step, finish: finish, targetNote: targetNote, levelLen: levelLen,
    predictLandX: predictLandX, mult: mult
  };
});
