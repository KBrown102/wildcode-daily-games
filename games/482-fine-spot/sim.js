/* Fine Spot: deterministic spot-the-difference scene generator, hit test and scoring kernel. */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.FineSim = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  //确定性 PRNG（mulberry32）
  function rng(seed) {
    var x = seed >>> 0;
    return function () {
      x += 0x6D2B79F5;
      var t = x;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  //物件原型：一个场景由若干物件组成，每个物件有 kind(用于绘制)/位置(x,y in 0..1)/尺寸 s/色彩索引 c/朝向 flip。
  //"差异"就是把右图里某个物件做一次 mutate：color / size / flip / move / remove / add。
  var MUTATIONS = ['color', 'size', 'flip', 'move', 'remove', 'add'];

  //五关递进：物件数、差异数、可用 mutation 逐步上升。
  var LEVELS = [
    { n: 8,  diff: 3, muts: ['color', 'size', 'remove'],            hint: 3, par: 22 },
    { n: 10, diff: 4, muts: ['color', 'size', 'flip', 'remove'],    hint: 3, par: 30 },
    { n: 12, diff: 5, muts: ['color', 'size', 'flip', 'move', 'remove'], hint: 2, par: 38 },
    { n: 14, diff: 6, muts: ['color', 'size', 'flip', 'move', 'remove'], hint: 2, par: 46 },
    { n: 16, diff: 7, muts: MUTATIONS,                              hint: 2, par: 56 }
  ];

  var KINDS = ['sun', 'cloud', 'hill', 'tree', 'house', 'boat', 'flower', 'bird', 'balloon', 'fish'];
  var PALETTE = ['#C4553B', '#E2A33C', '#4E8D7C', '#3E6E8E', '#8E6BAE', '#D96B7A', '#7BA05B', '#C98A5E'];
  var FLIP_SAFE = ['tree', 'house', 'boat', 'bird', 'fish', 'balloon'];

  function shuffle(arr, rnd) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1));
      var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }

  // 生成一个物件；id 稳定，位置带最小间距约束交给调用方粗筛。
  function makeObject(id, rnd) {
    return {
      id: id,
      kind: KINDS[Math.floor(rnd() * KINDS.length)],
      x: 0.10 + rnd() * 0.80,
      y: 0.16 + rnd() * 0.68,
      s: 0.72 + rnd() * 0.56,
      c: Math.floor(rnd() * PALETTE.length),
      flip: rnd() < 0.5,
      added: false
    };
  }

  function clone(o) {
    return { id: o.id, kind: o.kind, x: o.x, y: o.y, s: o.s, c: o.c, flip: o.flip, added: !!o.added };
  }

  // 选两个物件保证间距足够（差异点可点、互不重叠）。
  function makeScene(n, rnd) {
    var objs = [], guard = 0;
    while (objs.length < n && guard++ < n * 60) {
      var o = makeObject(objs.length, rnd);
      var ok = objs.every(function (p) {
        var dx = (p.x - o.x) * 1.0, dy = (p.y - o.y) * 1.1;
        return dx * dx + dy * dy > 0.020; // 最小间距
      });
      if (ok) objs.push(o);
    }
    while (objs.length < n) objs.push(makeObject(objs.length, rnd));
    return objs;
  }

  function pickMutation(kind, muts, rnd) {
    var pool = muts.slice();
    if (FLIP_SAFE.indexOf(kind) < 0) pool = pool.filter(function (m) { return m !== 'flip'; });
    if (!pool.length) pool = ['color'];
    return pool[Math.floor(rnd() * pool.length)];
  }

  // 施加一个 mutation 到克隆物件，返回 {obj, type}。remove 返回 null 物件。
  function mutate(o, type, rnd) {
    var b = clone(o);
    if (type === 'color') {
      var shift = 1 + Math.floor(rnd() * (PALETTE.length - 1));
      b.c = (o.c + shift) % PALETTE.length;
    } else if (type === 'size') {
      b.s = o.s * (rnd() < 0.5 ? 0.58 : 1.62);
      b.s = Math.max(0.4, Math.min(1.9, b.s));
    } else if (type === 'flip') {
      b.flip = !o.flip;
    } else if (type === 'move') {
      var ang = rnd() * Math.PI * 2, d = 0.09 + rnd() * 0.05;
      b.x = Math.max(0.08, Math.min(0.92, o.x + Math.cos(ang) * d));
      b.y = Math.max(0.12, Math.min(0.84, o.y + Math.sin(ang) * d * 0.9));
    } else if (type === 'add') {
      // add 不走这里，单独处理
    }
    return b;
  }

  // 构造一关：返回 {sceneA, sceneB, diffs}。diffs: [{id, x, y, type, found:false}]
  // diffs 的坐标取"更容易被注意到"的那一侧：remove/add 用物件位，其余用右图物件位。
  function buildLevel(levelIndex, seed) {
    var cfg = LEVELS[Math.min(levelIndex, LEVELS.length - 1)];
    var rnd = rng((seed || 1) * 977 + levelIndex * 131 + 17);
    var sceneA = makeScene(cfg.n, rnd);
    var candidates = shuffle(sceneA.map(function (o) { return o.id; }), rnd);
    var changes = {}, diffs = [];
    var target = Math.min(cfg.diff, candidates.length);

    // 主体差异：对候选物件施加非 add 变换（含 remove）。
    for (var i = 0; i < target; i++) {
      var id = candidates[i];
      var o = sceneA.filter(function (a) { return a.id === id; })[0];
      var type = pickMutation(o.kind, cfg.muts.filter(function (m) { return m !== 'add'; }), rnd);
      if (type === 'remove') {
        changes[id] = null; // 右图删除
        diffs.push({ id: id, x: o.x, y: o.y, type: 'remove', found: false });
      } else {
        var b = mutate(o, type, rnd);
        changes[id] = b;
        diffs.push({ id: id, x: b.x, y: b.y, type: type, found: false });
      }
    }
    // 高阶关：add —— 右图凭空多出一个物件，差异点在新增处。
    if (cfg.muts.indexOf('add') >= 0 && levelIndex >= LEVELS.length - 1) {
      var extra = makeObject(sceneA.length + 100, rnd);
      extra.added = true;
      var addId = '__add' + extra.id;
      diffs.push({ id: addId, x: extra.x, y: extra.y, type: 'add', found: false, addObj: extra });
    }

    var sceneB = sceneA.map(function (o) {
      if (Object.prototype.hasOwnProperty.call(changes, o.id)) {
        return changes[o.id]; // 可能是 null（remove）
      }
      return clone(o);
    }).filter(function (o) { return o !== null; });
    if (diffs.some(function (d) { return d.type === 'add'; })) {
      diffs.forEach(function (d) { if (d.type === 'add') sceneB.push(d.addObj); });
    }

    return { cfg: cfg, sceneA: sceneA, sceneB: sceneB, diffs: diffs };
  }

  function create(seed) {
    return {
      seed: (seed || 1) >>> 0,
      level: 0,
      state: buildLevel(0, seed || 1),
      found: 0,
      mistakes: 0,
      hintsLeft: LEVELS[0].hint,
      elapsed: 0,
      score: 0,
      complete: false,
      totalFound: 0,
      best: 0
    };
  }

  function nextLevel(st) {
    if (st.level >= LEVELS.length - 1) return false;
    st.level++;
    st.state = buildLevel(st.level, st.seed);
    st.found = 0;
    st.mistakes = 0;
    st.hintsLeft = LEVELS[st.level].hint;
    st.elapsed = 0;
    st.complete = false;
    return true;
  }

  // 命中判定：点击归一化坐标 (x,y)，命中阈值 r。返回 {hit:bool, diff|null}。
  // noop（乱点空白处）恒不命中，也不加分。
  function hit(st, x, y, r) {
    r = r || 0.075;
    if (!st || st.complete) return { hit: false, diff: null };
    var bestD = Infinity, best = null;
    st.state.diffs.forEach(function (d) {
      if (d.found) return;
      var dx = d.x - x, dy = (d.y - y) * 0.85;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < bestD) { bestD = dist; best = d; }
    });
    if (best && bestD <= r) {
      best.found = true;
      st.found++;
      st.totalFound++;
      var speedBonus = Math.max(0, 1 - st.elapsed / (st.state.cfg.par * 1.5));
      st.score += 100 + Math.round(speedBonus * 50) - Math.min(st.mistakes, 6) * 8;
      if (st.found >= st.state.diffs.length) {
        st.complete = true;
        st.score += 200 + st.hintsLeft * 25;
      }
      return { hit: true, diff: best, dist: bestD };
    }
    st.mistakes++;
    return { hit: false, diff: null, dist: bestD };
  }

  function useHint(st) {
    if (!st || st.complete || st.hintsLeft <= 0) return null;
    var target = null;
    for (var i = 0; i < st.state.diffs.length; i++) {
      if (!st.state.diffs[i].found) { target = st.state.diffs[i]; break; }
    }
    if (!target) return null;
    st.hintsLeft--;
    return target;
  }

  function stars(st) {
    if (!st || !st.complete) return 0;
    var par = st.state.cfg.par;
    if (st.elapsed <= par && st.mistakes <= 2) return 3;
    if (st.elapsed <= par * 1.6 && st.mistakes <= 6) return 2;
    return 1;
  }

  function update(st, dt) {
    if (!st || st.complete) return;
    dt = Math.max(0, Math.min(dt, 0.1));
    st.elapsed += dt;
  }

  function allComplete(st) {
    return st.complete && st.level >= LEVELS.length - 1;
  }

  return {
    LEVELS: LEVELS, KINDS: KINDS, PALETTE: PALETTE, MUTATIONS: MUTATIONS,
    rng: rng, buildLevel: buildLevel, create: create, nextLevel: nextLevel,
    hit: hit, useHint: useHint, stars: stars, update: update, allComplete: allComplete
  };
});
