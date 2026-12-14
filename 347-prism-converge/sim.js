/*
 * sim.js — 析光·三色合 核心模拟（UMD，浏览器与 Node 双跑）
 * 零依赖。光束在格点网络中传播：
 *  - 光源(source)射出白光(W)
 *  - 棱镜(prism)把白光拆分为 R(直行) / G(左转) / B(右转)
 *  - 镜面(mirror, 玩家放置)按 / 与 \ 反射
 *  - 灯笼(lantern)需被对应颜色命中才算点亮
 *  - 全部灯笼点亮 => win（收束）
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.Sim = api;
  if (typeof root !== 'undefined' && root) root.Sim = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var DX = [1, 0, -1, 0];   // R D L U
  var DY = [0, 1, 0, -1];
  var DIR = { R: 0, D: 1, L: 2, U: 3 };
  function dirNum(d) { return typeof d === 'number' ? d : (DIR[d] !== undefined ? DIR[d] : 0); }

  // 入射方向 dir -> 出射方向
  function reflect(dir, o) {
    if (o === '/') return [3, 2, 1, 0][dir];   // R->U D->L L->D U->R
    return [1, 0, 3, 2][dir];                    // '\' : R->D D->R L->U U->L
  }

  function buildStatic(level) {
    var walls = {}, lanterns = [], lanternMap = {}, prisms = {}, sources = [];
    (level.walls || []).forEach(function (w) { walls[w.x + ',' + w.y] = 1; });
    (level.lanterns || []).forEach(function (l, i) {
      lanterns.push({ x: l.x, y: l.y, color: l.color, idx: i });
      lanternMap[l.x + ',' + l.y] = { color: l.color, idx: i };
    });
    (level.prisms || []).forEach(function (p) { prisms[p.x + ',' + p.y] = 1; });
    (level.sources || []).forEach(function (s) { sources.push({ x: s.x, y: s.y, dir: dirNum(s.dir) }); });
    return { walls: walls, lanterns: lanterns, lanternMap: lanternMap, prisms: prisms, sources: sources };
  }

  function cellType(st, placements, x, y) {
    var key = x + ',' + y;
    if (placements && placements[key]) return { type: 'mirror', orient: placements[key] };
    if (st.walls[key]) return { type: 'wall' };
    if (st.prisms[key]) return { type: 'prism' };
    if (st.lanternMap[key]) return { type: 'lantern', color: st.lanternMap[key].color, idx: st.lanternMap[key].idx };
    return { type: 'empty' };
  }

  function simulate(level, placements) {
    placements = placements || {};
    var st = buildStatic(level);
    var W = level.w, H = level.h;
    var segments = [], lit = {}, activePrisms = {};
    var heads = [];
    st.sources.forEach(function (s) { heads.push({ x: s.x, y: s.y, dir: s.dir, color: 'W' }); });
    var visited = {}, guard = 0;
    while (heads.length && guard < 9000) {
      guard++;
      var h = heads.pop();
      var nx = h.x + DX[h.dir], ny = h.y + DY[h.dir];
      var seg = { x1: h.x + 0.5, y1: h.y + 0.5, x2: nx + 0.5, y2: ny + 0.5, color: h.color };
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) {
        var ex = h.x + 0.5, ey = h.y + 0.5;
        if (DX[h.dir] > 0) ex = W; if (DX[h.dir] < 0) ex = 0;
        if (DY[h.dir] > 0) ey = H; if (DY[h.dir] < 0) ey = 0;
        seg.x2 = ex; seg.y2 = ey;
        segments.push(seg);
        continue;
      }
      var c = cellType(st, placements, nx, ny);
      if (c.type === 'wall') { segments.push(seg); continue; }
      if (c.type === 'lantern') {
        segments.push(seg);
        var li = st.lanterns.find(function (l) { return l.x === nx && l.y === ny; });
        if (li && li.color === h.color) lit[li.idx] = true;
        continue;
      }
      if (c.type === 'prism') {
        segments.push(seg);
        var pk = nx + ',' + ny + ',' + h.dir + ',' + h.color;
        if (!visited[pk]) {
          visited[pk] = 1;
          if (h.color === 'W') {
            activePrisms[nx + ',' + ny] = true;
            heads.push({ x: nx, y: ny, dir: h.dir, color: 'R' });
            heads.push({ x: nx, y: ny, dir: (h.dir + 3) % 4, color: 'G' });
            heads.push({ x: nx, y: ny, dir: (h.dir + 1) % 4, color: 'B' });
          } else {
            heads.push({ x: nx, y: ny, dir: h.dir, color: h.color });
          }
        }
        continue;
      }
      if (c.type === 'mirror') {
        var nd = reflect(h.dir, c.orient);
        segments.push(seg);
        var vk = nx + ',' + ny + ',' + nd + ',' + h.color;
        if (visited[vk]) continue;
        visited[vk] = 1;
        heads.push({ x: nx, y: ny, dir: nd, color: h.color });
        continue;
      }
      var vk2 = nx + ',' + ny + ',' + h.dir + ',' + h.color;
      if (visited[vk2]) continue;
      visited[vk2] = 1;
      segments.push(seg);
      heads.push({ x: nx, y: ny, dir: h.dir, color: h.color });
    }
    var litCount = 0; for (var k in lit) litCount++;
    var win = (st.lanterns.length > 0 && litCount === st.lanterns.length);
    return {
      segments: segments, lit: lit, litCount: litCount,
      totalLanterns: st.lanterns.length, activePrisms: activePrisms, win: win
    };
  }

  // 穷举求解：在空格放置 ≤ maxK 面镜，找到一组使 win 的放置（用于提示 & 验收）
  function solve(level, maxK) {
    maxK = maxK || 4;
    var st = buildStatic(level);
    var empties = [];
    for (var y = 0; y < level.h; y++) {
      for (var x = 0; x < level.w; x++) {
        var key = x + ',' + y;
        if (st.walls[key] || st.prisms[key]) continue;
        if (st.lanterns.some(function (l) { return l.x === x && l.y === y; })) continue;
        if (st.sources.some(function (s) { return s.x === x && s.y === y; })) continue;
        empties.push(key);
      }
    }
    function combo(arr, k, start, acc, cb) {
      if (acc.length === k) { cb(acc); return; }
      for (var i = start; i < arr.length; i++) {
        acc.push(arr[i]);
        combo(arr, k, i + 1, acc, cb);
        acc.pop();
      }
    }
    var orients = ['/', '\\'];
    for (var K = 1; K <= maxK; K++) {
      var found = null;
      combo(empties, K, 0, [], function (cells) {
        if (found) return;
        var total = 1 << K;
        for (var m = 0; m < total; m++) {
          var placements = {};
          for (var i = 0; i < K; i++) placements[cells[i]] = orients[(m >> i) & 1];
          var r = simulate(level, placements);
          if (r.win) { found = placements; break; }
        }
      });
      if (found) return { placements: found, K: K };
    }
    return null;
  }

  return { simulate: simulate, reflect: reflect, dirNum: dirNum, solve: solve, DX: DX, DY: DY };
});
