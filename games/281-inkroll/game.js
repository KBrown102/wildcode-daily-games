/* 滚墨 · 三线墨戏 —— 纯逻辑层
 * 零 DOM / 零 Canvas，Node 可直接 require 做冒烟测试
 * 玩法：三枚咬合齿轮各带三枚墨腔，转到谷底滴墨；玩家横向移动一支笔去接。
 *       接同色 → 墨串变长变浓；接异色 → 洗笔（当前串清零，已得分不扣）。
 *       随时「落笔」兑现：分 = 串长² × 12 × 挥毫倍率，并在宣纸上晕开一片墨迹。
 */
(function (g) {
  'use strict';

  var K = {
    W: 480, H: 800,
    GEAR_X: [122, 240, 358],
    GEAR_Y: 122, GEAR_R: 54,
    SPAWN_Y: 182,
    LINE_Y: 664,
    FALL_SPEED: 205,
    CATCH_R: 34,
    DRIFT_MAX: 30,                     // 墨滴横飘速度上限 px/s（落点可精确预判）
    INK_REPEAT: 0.72,                  // 墨眼连蘸同色的概率（形成约 3.6 滴一段的色段）
    BRUSH_MIN: 30, BRUSH_MAX: 450,
    ROUND_TIME: 90,
    SPEED_START: 44, SPEED_END: 66,   // 齿轮角速度 deg/s（落墨间隔 0.91s → 0.61s）
    IDLE_SPEED: 16,
    CHAIN_WINDOW: 1.6,                // 挥毫连击窗口（秒）
    MULT_STEP: 0.12, MULT_MAX: 2.2,
    SCORE_BASE: 12
  };

  // 三枚墨眼的相位偏移：让 9 枚墨腔的落墨时刻在「转角轴」上均匀排成 40° 一拍
  //   轮0(dir +1, off   0) 落于 turn ≡  90
  //   轮1(dir -1, off 140) 落于 turn ≡ 130
  //   轮2(dir +1, off 280) 落于 turn ≡ 170      → 90/130/170 各 +120k ⇒ 每 40° 一滴
  var GEAR_OFFSET = [0, 140, 280];

  var FALL_T = (K.LINE_Y - K.SPAWN_Y) / K.FALL_SPEED;   // 一颗墨从出墨到砚台线的秒数
  K.FALL_T = FALL_T;

  // 墨分五色（齐套：焦 浓 重 淡 清），对应五声 宫 商 角 徵 羽
  var SHADES = [
    { id: 'jiao',  name: '焦墨', color: '#201d19' },
    { id: 'nong',  name: '浓墨', color: '#3c3831' },
    { id: 'zhong', name: '重墨', color: '#5f5a51' },
    { id: 'dan',   name: '淡墨', color: '#8f8a80' },
    { id: 'qing',  name: '清墨', color: '#b3aea3' }
  ];
  var BY_ID = {};
  SHADES.forEach(function (s) { BY_ID[s.id] = s; });

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function shade(id) { return BY_ID[id] || SHADES[2]; }

  function pick3(rng) {
    var ids = SHADES.map(function (s) { return s.id; });
    for (var i = ids.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = ids[i]; ids[i] = ids[j]; ids[j] = t;
    }
    return ids.slice(0, 3);
  }
  function pickOne(rng, arr) {
    return arr[Math.min(arr.length - 1, Math.floor(rng() * arr.length))];
  }

  // 墨腔 k 的连续相位 = turn + offset + k*120
  // 顺时轮（dir=1）在相位 90°（谷底）落墨、270°（顶）沾墨；逆时轮相反
  function dropIdxOf(gr, k, turn) {
    var phase = (gr.dir === 1) ? 90 : 270;
    return Math.floor((turn + gr.offset + k * 120 - phase) / 360);
  }
  function tintIdxOf(gr, k, turn) {
    var phase = (gr.dir === 1) ? 270 : 90;
    return Math.floor((turn + gr.offset + k * 120 - phase) / 360);
  }

  function create(opts) {
    opts = opts || {};
    var seed = (opts.seed == null) ? ((Date.now() ^ (Math.random() * 1e9)) >>> 0) : (opts.seed >>> 0);
    var rng = mulberry32(seed);
    var palette = pick3(rng);
    var st = {
      seed: seed,
      rng: rng,
      t: 0,
      started: false,
      over: false,
      timeLeft: K.ROUND_TIME,
      turn: 0,
      speed: K.SPEED_START,
      gears: [0, 1, 2].map(function (i) {
        return {
          x: K.GEAR_X[i], y: K.GEAR_Y, r: K.GEAR_R,
          dir: (i % 2 === 0) ? 1 : -1,
          offset: GEAR_OFFSET[i],
          ink: pickOne(rng, palette),            // 这枚墨眼当前蘸的墨
          chambers: [{ color: null }, { color: null }, { color: null }],
          dropIdx: [0, 0, 0],
          tintIdx: [0, 0, 0]
        };
      }),
      drops: [],
      nextId: 1,
      brush: { x: 240, tx: 240, vx: 0 },
      chain: 0,
      chainColor: null,
      mult: 1,
      lastCatch: -99,
      score: 0,
      strokes: 0,
      washes: 0,
      caught: 0,
      missed: 0,
      longest: 0,
      palette: palette,
      events: []
    };
    st.gears.forEach(function (gr) {
      for (var k = 0; k < 3; k++) gr.chambers[k].color = gr.ink;
    });
    syncGearIdx(st);
    return st;
  }

  /** 沾墨：以 INK_REPEAT 的概率连蘸同色，形成「色段」——玩家得以蹲一段同一色 */
  function dipInk(st, gr) {
    if (st.rng() < K.INK_REPEAT) return gr.ink;
    var next = pickOne(st.rng, st.palette);
    if (next === gr.ink && st.palette.length > 1) {
      var alt = st.palette.filter(function (c) { return c !== gr.ink; });
      next = pickOne(st.rng, alt);
    }
    gr.ink = next;
    return next;
  }

  function syncGearIdx(st) {
    for (var i = 0; i < st.gears.length; i++) {
      var gr = st.gears[i];
      for (var k = 0; k < 3; k++) {
        gr.dropIdx[k] = dropIdxOf(gr, k, st.turn);
        gr.tintIdx[k] = tintIdxOf(gr, k, st.turn);
      }
    }
  }

  function start(st) {
    if (st.over) return st;
    st.started = true;
    syncGearIdx(st);
    return st;
  }

  function spawnDrop(st, gr, k) {
    var col = gr.chambers[k].color;
    var vx = (st.rng() * 2 - 1) * K.DRIFT_MAX;
    // 落点由「出墨点 + 横飘速度 × 固定下落时长」唯一决定 → 可以精确预判
    var landX = gr.x + vx * FALL_T + Math.sin(FALL_T * 3) * 3;
    st.drops.push({
      id: st.nextId++,
      base: gr.x,
      vx: vx,
      age: 0,
      landX: landX,
      x: gr.x,
      y: K.SPAWN_Y,
      color: col
    });
    st.events.push({ type: 'drop', x: gr.x, color: col, landX: landX });
  }

  function resolve(st, dr) {
    if (Math.abs(dr.x - st.brush.x) > K.CATCH_R) {
      st.missed++;
      st.events.push({ type: 'miss', x: dr.x, color: dr.color });
      return;
    }
    if (st.chain === 0 || dr.color === st.chainColor) {
      if (st.chain === 0) st.chainColor = dr.color;
      st.chain++;
      st.caught++;
      if (st.t - st.lastCatch <= K.CHAIN_WINDOW) {
        st.mult = Math.min(K.MULT_MAX, st.mult + K.MULT_STEP);
      } else {
        st.mult = 1;
      }
      st.lastCatch = st.t;
      st.events.push({
        type: 'catch', x: dr.x, color: dr.color,
        chain: st.chain, mult: st.mult
      });
    } else {
      var lost = st.chain;
      st.chain = 0;
      st.chainColor = null;
      st.mult = 1;
      st.washes++;
      st.events.push({ type: 'wash', x: dr.x, color: dr.color, lost: lost });
    }
  }

  /** 落笔：把笔上的墨甩上纸，兑现分数 */
  function commit(st) {
    if (!st.started || st.over || st.chain <= 0) {
      if (st.started && !st.over) st.events.push({ type: 'nostroke' });
      return 0;
    }
    var chain = st.chain, mult = st.mult, color = st.chainColor;
    var gain = Math.round(chain * chain * K.SCORE_BASE * mult);
    st.score += gain;
    st.strokes++;
    if (chain > st.longest) st.longest = chain;

    var vx = clamp(st.brush.vx, -260, 260);
    var ang = Math.atan2(-34, vx);                        // 甩笔方向决定这一笔走向
    var y = clamp(lerp(585, 400, clamp(chain / 10, 0, 1)) + (st.rng() - 0.5) * 56, 360, 600);
    var r = 20 + Math.min(chain, 12) * 6.2;
    var x = clamp(st.brush.x + (st.rng() - 0.5) * 30, 48, K.W - 48);

    st.events.push({
      type: 'splat', x: x, y: y, r: r, color: color,
      angle: ang, gain: gain, chain: chain, mult: mult
    });
    st.chain = 0;
    st.chainColor = null;
    st.mult = 1;
    return gain;
  }

  function finish(st) {
    if (st.over) return st;
    var auto = commit(st);
    st.over = true;
    st.started = false;
    st.timeLeft = 0;
    st.drops.length = 0;
    st.events.push({ type: 'end', autoGain: auto });
    return st;
  }

  function updateBrush(st, dt) {
    var b = st.brush;
    var prev = b.x;
    var kf = 1 - Math.pow(0.0015, dt);          // 平滑跟随，约 0.16s 时间常数
    var nx = lerp(b.x, b.tx, kf);
    b.x = clamp(nx, K.BRUSH_MIN, K.BRUSH_MAX);
    b.vx = dt > 0 ? (b.x - prev) / dt : 0;
  }

  function step(st, dt) {
    if (!(dt > 0)) dt = 0;
    if (dt > 0.05) dt = 0.05;                    // dt 防御：切后台回来不炸

    if (st.over) return st;

    if (!st.started) {                            // 起始页：齿轮空转
      st.t += dt;
      st.turn += K.IDLE_SPEED * dt;
      updateBrush(st, dt);
      return st;
    }

    st.t += dt;
    st.timeLeft -= dt;
    var prog = clamp(1 - st.timeLeft / K.ROUND_TIME, 0, 1);
    st.speed = lerp(K.SPEED_START, K.SPEED_END, prog);
    st.turn += st.speed * dt;

    for (var i = 0; i < st.gears.length; i++) {
      var gr = st.gears[i];
      for (var k = 0; k < 3; k++) {
        var ti = tintIdxOf(gr, k, st.turn);
        if (ti !== gr.tintIdx[k]) {
          gr.tintIdx[k] = ti;
          gr.chambers[k].color = dipInk(st, gr);
        }
        var di = dropIdxOf(gr, k, st.turn);
        if (di !== gr.dropIdx[k]) {
          gr.dropIdx[k] = di;
          spawnDrop(st, gr, k);
        }
      }
    }

    for (var d = st.drops.length - 1; d >= 0; d--) {
      var dr = st.drops[d];
      dr.age += dt;
      dr.y += K.FALL_SPEED * dt;
      dr.x = dr.base + dr.vx * dr.age + Math.sin(dr.age * 3) * 3;
      if (dr.y >= K.LINE_Y) {
        resolve(st, dr);
        st.drops.splice(d, 1);
      }
    }

    updateBrush(st, dt);

    if (st.timeLeft <= 0) finish(st);
    return st;
  }

  function moveTo(st, x) {
    st.brush.tx = clamp(x, K.BRUSH_MIN, K.BRUSH_MAX);
    return st;
  }
  function nudge(st, dir, dt) {
    st.brush.tx = clamp(st.brush.tx + dir * 640 * dt, K.BRUSH_MIN, K.BRUSH_MAX);
    return st;
  }

  g.InkGame = {
    K: K, SHADES: SHADES, shade: shade,
    create: create, start: start, step: step,
    commit: commit, finish: finish,
    moveTo: moveTo, nudge: nudge
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
