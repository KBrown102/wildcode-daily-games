// 回响 · 一池磬 —— 核心逻辑（零 DOM 零 Canvas，供 Node 冒烟）
// 你看不见磬。你只能敲水面：远敲只听见回响（侦察），近敲才敲得响（执行）。
// 而落槌有起手——你看到的是它此刻在哪，槌落下时它已经不在那儿了。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SC311 = Object.assign(root.SC311 || {}, { G: factory() });
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ── 世界 ────────────────────────────────────────────────
  const W = 900, H = 620;
  const POOL = { x0: 36, y0: 82, x1: 864, y1: 558 };

  // ── 手感常量（渲染/AI/判定共用同一份，不许漂移）──────────
  const WINDUP = 0.34;     // 起手到落槌：提前量的来源
  const V_SND = 250;       // 声速 px/s
  const R_ECHO = 232;      // 波的最大半径（视觉）
  const QI_COST = 8;       // 每槌耗息
  const QI_REGEN = 1.4;    // 息自然回复 /s
  const QI_GAIN = 6;      // 敲对一个回息（充电宝）

  const NOTES = ['宫', '商', '角', '徵', '羽'];
  const NOTE_FREQ = [261.63, 293.66, 329.63, 392.00, 440.00];
  const NOTE_R = [30, 26, 22, 19, 16];   // 音越低磬越大，一眼可辨

  // ── 关卡表 ──────────────────────────────────────────────
  // drift=静默漂移速度 / flee=被惊动(vis=1)时的速度 / rStrike=敲响半径
  // tau=记忆半衰（去饱和褪回雾里的时间常数）
  const LEVELS = [
    { n: 5,  len: 3, drift: 16, flee: 121, rStrike: 90, rVis: 205, tau: 3.2, qi0: 79, name: '试槌', poem: '第一声下去，池子才想起来自己是有底的。' },
    { n: 6,  len: 4, drift: 19, flee: 133, rStrike: 85, rVis: 202, tau: 3.0, qi0: 84, name: '辨音', poem: '回声回来得慢的，是远的那一口。' },
    { n: 6,  len: 5, drift: 22, flee: 147, rStrike: 80, rVis: 200, tau: 2.8, qi0: 89, name: '记位', poem: '看清了也别急——你看的是它刚才站的地方。' },
    { n: 7,  len: 5, drift: 25, flee: 161, rStrike: 75, rVis: 197, tau: 2.5, qi0: 94, name: '追响', poem: '惊动过的磬跑得更快，因为它记得被听见。' },
    { n: 8,  len: 6, drift: 28, flee: 175, rStrike: 70, rVis: 194, tau: 2.3, qi0: 99, name: '分槌', poem: '一口气，要么用来看，要么用来敲。' },
    { n: 9,  len: 7, drift: 30, flee: 187, rStrike: 67, rVis: 190, tau: 2.1, qi0: 104, name: '乱雾', poem: '敲得越勤，雾里跑得越欢。' },
    { n: 10, len: 8, drift: 32, flee: 198, rStrike: 64, rVis: 186, tau: 1.9, qi0: 109, name: '摸谱', poem: '乐句在心里，位置在雾里。' },
    { n: 11, len: 9, drift: 34, flee: 207, rStrike: 62, rVis: 182, tau: 1.7, qi0: 114, name: '一池', poem: '整池的水都在替你记着那九个音。' }
  ];

  // ── 工具 ────────────────────────────────────────────────
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

  // ── 关卡生成 ────────────────────────────────────────────
  function genLevel(idx, seed) {
    const cfg = LEVELS[clamp(idx | 0, 0, LEVELS.length - 1)];
    for (let attempt = 0; attempt < 240; attempt++) {
      const rng = mulberry32(((seed >>> 0) * 7919 + (idx >>> 0) * 104729 + attempt * 31 + 17) >>> 0);
      const lv = tryBuild(cfg, idx, rng);
      if (lv) return lv;
    }
    return null;
  }

  function tryBuild(cfg, idx, rng) {
    const n = cfg.n;
    const chimes = [];
    const MIN_GAP = 96;
    for (let i = 0; i < n; i++) {
      let ok = false;
      for (let k = 0; k < 220; k++) {
        const x = POOL.x0 + 46 + rng() * (POOL.x1 - POOL.x0 - 92);
        const y = POOL.y0 + 46 + rng() * (POOL.y1 - POOL.y0 - 92);
        let bad = false;
        for (let j = 0; j < chimes.length; j++) {
          if (dist(x, y, chimes[j].x, chimes[j].y) < MIN_GAP) { bad = true; break; }
        }
        if (bad) continue;
        chimes.push({ x: x, y: y });
        ok = true;
        break;
      }
      if (!ok) return null;
    }
    // 音名分配：五音各至少一个（n>=5 保证），其余随机
    const notes = [];
    for (let i = 0; i < 5; i++) notes.push(i);
    for (let i = 5; i < n; i++) notes.push((rng() * 5) | 0);
    // 洗牌
    for (let i = notes.length - 1; i > 0; i--) {
      const j = (rng() * (i + 1)) | 0; const t = notes[i]; notes[i] = notes[j]; notes[j] = t;
    }
    const out = [];
    for (let i = 0; i < n; i++) {
      const ang = rng() * Math.PI * 2;
      out.push({
        id: i, x: chimes[i].x, y: chimes[i].y,
        dx: Math.cos(ang), dy: Math.sin(ang),
        note: notes[i], r: NOTE_R[notes[i]],
        vis: 0, done: false, doneAt: -1, ring: 0
      });
    }
    // 乐谱：从可用音里取，某音出现次数 ≤ 该音磬数
    const cnt = [0, 0, 0, 0, 0];
    for (let i = 0; i < n; i++) cnt[out[i].note]++;
    const pool = [];
    for (let i = 0; i < 5; i++) for (let k = 0; k < cnt[i]; k++) pool.push(i);
    if (pool.length < cfg.len) return null;
    const score = [];
    const left = cnt.slice();
    for (let i = 0; i < cfg.len; i++) {
      const cand = [];
      for (let p = 0; p < 5; p++) if (left[p] > 0) cand.push(p);
      if (!cand.length) return null;
      // 避免连续三个同音（读数上难辨）
      let pick = cand[(rng() * cand.length) | 0];
      if (i >= 2 && score[i - 1] === pick && score[i - 2] === pick && cand.length > 1) {
        pick = cand[(rng() * cand.length) | 0];
      }
      score.push(pick); left[pick]--;
    }
    return {
      idx: idx, cfg: cfg, name: cfg.name, poem: cfg.poem,
      chimes: out, score: score,
      rStrike: cfg.rStrike, rVis: cfg.rVis, tau: cfg.tau,
      drift: cfg.drift, flee: cfg.flee, qi0: cfg.qi0,
      par: Math.max(cfg.len + 1, Math.ceil(cfg.len * 1.55))
    };
  }

  // ── 状态 ────────────────────────────────────────────────
  function createState(lv) {
    const chimes = lv.chimes.map(function (c) {
      return {
        id: c.id, x: c.x, y: c.y, dx: c.dx, dy: c.dy,
        note: c.note, r: c.r, vis: 0, done: false, doneAt: -1, ring: 0
      };
    });
    return {
      lv: lv, chimes: chimes, score: lv.score.slice(), step: 0,
      qi: lv.qi0, qi0: lv.qi0,
      t: 0, strikes: 0, over: false, win: false, finalScore: 0,
      aim: { x: W * 0.5, y: H * 0.5 },
      wu: 0, wuT: 0, wuX: 0, wuY: 0,    // 起手：wu>0 表示槌已抬起
      waves: [], echoes: [], marks: [],
      events: []
    };
  }

  // ── 速度：vis 越高跑得越快（记忆清晰 = 警觉）──────────────
  function speedOf(st, c) {
    const lv = st.lv;
    if (c.done) return lv.drift * 0.55;
    return lv.drift + (lv.flee - lv.drift) * clamp(c.vis, 0, 1);
  }

  // ── 敲击：起手 → 落槌 ────────────────────────────────────
  // 落点锁定在「起手那一刻」的 aim，所以必须打提前量
  function strike(st, x, y) {
    if (st.over || st.wu > 0) return false;
    if (st.qi < QI_COST) return false;
    if (!isFinite(x) || !isFinite(y)) return false;
    st.wuX = clamp(x, POOL.x0, POOL.x1);
    st.wuY = clamp(y, POOL.y0, POOL.y1);
    st.wu = WINDUP; st.wuT = WINDUP;
    st.aim.x = st.wuX; st.aim.y = st.wuY;
    st.events.push({ type: 'wind', x: st.wuX, y: st.wuY });
    return true;
  }

  function release(st) {
    st.qi -= QI_COST;
    st.strikes++;
    st.waves.push({ x: st.wuX, y: st.wuY, r: 0, hit: {}, struck: false, born: st.t });
    st.events.push({ type: 'drop', x: st.wuX, y: st.wuY });
  }

  // ── 波前掠过：远的只回响，近的才敲得响 ───────────────────
  function waveStep(st, w, dt) {
    const lv = st.lv;
    w.r += V_SND * dt;
    for (let i = 0; i < st.chimes.length; i++) {
      const c = st.chimes[i];
      if (w.hit[i]) continue;
      if (c.done) { w.hit[i] = 1; continue; }
      const d = dist(c.x, c.y, w.x, w.y);
      if (d > w.r) continue;
      w.hit[i] = 1;
      if (d <= lv.rVis) {
        const was = c.vis;
        c.vis = Math.max(c.vis, clamp(1.05 - d / (lv.rVis * 1.35), 0.34, 1));
        c.ring = 1;
        // 只被"看见"没被敲到的磬会四散（侦察的代价）
        if (d > lv.rStrike) turnAway(c, w.x, w.y, 0.5);
        st.echoes.push({ x: c.x, y: c.y, tx: w.x, ty: w.y, d: d, r: 0, note: c.note });
        if (c.vis - was > 0.02) st.events.push({ type: 'reveal', i: i, note: c.note });
      }
    }
    // 波扫过近处整圈后，敲响最近的那一口
    if (!w.struck && w.r >= lv.rStrike) {
      w.struck = true;
      let bi = -1, bd = 1e9;
      for (let i = 0; i < st.chimes.length; i++) {
        const c = st.chimes[i];
        if (c.done) continue;
        const d = dist(c.x, c.y, w.x, w.y);
        if (d <= lv.rStrike && d < bd) { bd = d; bi = i; }
      }
      if (bi >= 0) doStrike(st, bi, w);
    }
  }

  function turnAway(c, ox, oy, k) {
    const ax = c.x - ox, ay = c.y - oy;
    const m = Math.hypot(ax, ay) || 1;
    let nx = c.dx * (1 - k) + (ax / m) * k;
    let ny = c.dy * (1 - k) + (ay / m) * k;
    const nm = Math.hypot(nx, ny) || 1;
    c.dx = nx / nm; c.dy = ny / nm;
  }

  function doStrike(st, i, w) {
    const c = st.chimes[i];
    c.vis = 1; c.ring = 1;
    if (c.note === st.score[st.step]) {
      c.done = true; c.doneAt = st.t;
      st.step++;
      st.qi = Math.min(st.qi0, st.qi + QI_GAIN);
      st.events.push({ type: 'hit', i: i, note: c.note, step: st.step });
      if (st.step >= st.score.length) settle(st);
    } else {
      turnAway(c, w.x, w.y, 0.7);
      st.events.push({ type: 'wrong', i: i, note: c.note });
    }
  }

  // ── 结算顺序：先置 win → 算分 → 再置 over（铁律）─────────
  function settle(st) {
    st.win = st.step >= st.score.length;
    let s = st.step * 120;
    if (st.win) {
      s += 300;
      s += Math.round(180 * clamp(st.qi / st.qi0, 0, 1));
      s += Math.round(260 * Math.min(1, st.lv.par / Math.max(1, st.strikes)));
    }
    st.finalScore = s;
    st.over = true;
    st.events.push({ type: 'over', win: st.win, score: s });
  }

  // ── 主更新 ──────────────────────────────────────────────
  function update(st, dt, input) {
    if (st.over) return st;
    if (!(dt > 0)) dt = 0;
    if (!isFinite(dt)) dt = 0;
    dt = Math.min(dt, 0.05);
    st.t += dt;

    // 外部注入的落槌（AI / 托管用；浏览器走 ui 的 G.strike）
    if (input && input.sx !== undefined && input.sy !== undefined) strike(st, input.sx, input.sy);

    // 起手 → 落槌
    if (st.wu > 0) {
      st.wu -= dt;
      if (st.wu <= 0) { st.wu = 0; release(st); }
    }

    // 息
    st.qi = Math.min(st.qi0, st.qi + QI_REGEN * dt);

    // 波
    for (let i = st.waves.length - 1; i >= 0; i--) {
      const w = st.waves[i];
      waveStep(st, w, dt);
      if (w.r > R_ECHO) st.waves.splice(i, 1);
    }
    // 回声
    for (let i = st.echoes.length - 1; i >= 0; i--) {
      const e = st.echoes[i];
      e.r += V_SND * dt;
      if (e.r >= e.d) {
        st.marks.push({ x: e.tx, y: e.ty, note: e.note, t: 0, life: 1.05 });
        st.events.push({ type: 'echo', note: e.note });
        st.echoes.splice(i, 1);
      }
    }
    // 音名浮标
    for (let i = st.marks.length - 1; i >= 0; i--) {
      const m = st.marks[i]; m.t += dt;
      if (m.t >= m.life) st.marks.splice(i, 1);
    }

    // 磬：漂移 + 反弹 + 记忆褪色
    for (let i = 0; i < st.chimes.length; i++) {
      const c = st.chimes[i];
      const sp = speedOf(st, c);
      c.x += c.dx * sp * dt;
      c.y += c.dy * sp * dt;
      const pad = c.r + 6;
      if (c.x < POOL.x0 + pad) { c.x = POOL.x0 + pad; c.dx = Math.abs(c.dx); }
      if (c.x > POOL.x1 - pad) { c.x = POOL.x1 - pad; c.dx = -Math.abs(c.dx); }
      if (c.y < POOL.y0 + pad) { c.y = POOL.y0 + pad; c.dy = Math.abs(c.dy); }
      if (c.y > POOL.y1 - pad) { c.y = POOL.y1 - pad; c.dy = -Math.abs(c.dy); }
      if (!c.done) c.vis *= Math.exp(-dt / st.lv.tau);
      else c.vis = 1;
      if (c.vis < 0.004) c.vis = 0;
      if (c.ring > 0) c.ring = Math.max(0, c.ring - dt * 1.6);
    }

    // 息尽 = 收工（零惩罚，重来就是）
    if (st.qi < QI_COST * 0.5 && st.wu <= 0) settle(st);

    if (st.events.length > 64) st.events.splice(0, st.events.length - 64);
    return st;
  }

  // ── 计分 ────────────────────────────────────────────────
  function score(st) {
    if (st.over) return st.finalScore;
    return st.step * 120;
  }
  function starOf(lv, sc) {
    const len = (lv && lv.score) ? lv.score.length : 3;
    const floorS = len * 120 + 300;
    const varS = 440;
    const t = [floorS + varS * 0.08, floorS + varS * 0.30, floorS + varS * 0.48];
    if (sc >= t[2]) return 3;
    if (sc >= t[1]) return 2;
    if (sc >= t[0]) return 1;
    return 0;
  }

  // ── AI 对照（供冒烟与调平）──────────────────────────────
  // 所有档位都用真实位置（模拟"看得清"），差别只在「打不打提前量」
  function aiStep(st, mode) {
    if (st.over || st.wu > 0) return null;
    if (st.qi < QI_COST) return null;
    if (mode === 'noop') return null;
    const need = st.score[st.step];
    if (need === undefined) return null;

    if (mode === 'random') {
      return { sx: POOL.x0 + Math.random() * (POOL.x1 - POOL.x0), sy: POOL.y0 + Math.random() * (POOL.y1 - POOL.y0) };
    }
    // 选目标：当前需要的音里，vis 最大的（看得最清的先敲）
    let bi = -1, bs = -1;
    for (let i = 0; i < st.chimes.length; i++) {
      const c = st.chimes[i];
      if (c.done || c.note !== need) continue;
      const s = c.vis * 2 + (c.vis > 0.12 ? 1 : 0);
      if (s > bs) { bs = s; bi = i; }
    }
    if (bi < 0) {
      // 还没看见目标音 → 侦察：敲池子中一个能覆盖最多未知磬的点
      let bx = W * 0.5, by = H * 0.5, bc = -1;
      const lv = st.lv;
      for (let gx = 0; gx < 6; gx++) {
        for (let gy = 0; gy < 4; gy++) {
          const px = POOL.x0 + 60 + gx * (POOL.x1 - POOL.x0 - 120) / 5;
          const py = POOL.y0 + 60 + gy * (POOL.y1 - POOL.y0 - 120) / 3;
          let cntN = 0;
          for (let i = 0; i < st.chimes.length; i++) {
            const c = st.chimes[i];
            if (c.done || c.vis > 0.3) continue;
            if (dist(c.x, c.y, px, py) <= lv.rVis) cntN++;
          }
          if (cntN > bc) { bc = cntN; bx = px; by = py; }
        }
      }
      return { sx: bx, sy: by };
    }
    const c = st.chimes[bi];
    const sp = speedOf(st, c);
    // 落槌在 t=0，波扫到 rStrike 那一圈要 rStrike/V_SND，此刻磬必须还在圈内
    const tHit = WINDUP + st.lv.rStrike / V_SND;
    let k = 0;
    if (mode === 'naive') k = 0;            // 看哪打哪
    else if (mode === 'mid') k = 0.62;      // 打了点提前量但不足
    else k = 1.0;                           // strong：完整提前量
    return { sx: c.x + c.dx * sp * tHit * k, sy: c.y + c.dy * sp * tHit * k };
  }

  return {
    W: W, H: H, POOL: POOL, WINDUP: WINDUP, V_SND: V_SND, R_ECHO: R_ECHO,
    QI_COST: QI_COST, QI_REGEN: QI_REGEN, QI_GAIN: QI_GAIN,
    NOTES: NOTES, NOTE_FREQ: NOTE_FREQ, NOTE_R: NOTE_R, LEVELS: LEVELS,
    clamp: clamp, mulberry32: mulberry32, dist: dist,
    genLevel: genLevel, createState: createState, update: update,
    strike: strike, speedOf: speedOf, score: score, starOf: starOf, aiStep: aiStep
  };
});
