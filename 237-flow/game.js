(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.FlowGame = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Random Hamiltonian path on a grid (Warnsdorff heuristic + backtracking).
  function genHamiltonian(rows, cols, rng) {
    var N = rows * cols;
    var visited = new Array(N);
    var path = new Array(N);
    var dr = [-1, 1, 0, 0], dc = [0, 0, -1, 1];
    function idx(r, c) { return r * cols + c; }
    function freeDeg(r, c) {
      var d = 0;
      for (var k = 0; k < 4; k++) {
        var nr = r + dr[k], nc = c + dc[k];
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !visited[idx(nr, nc)]) d++;
      }
      return d;
    }
    var steps = 0;
    var STEP_CAP = 60000;
    function dfs(r, c, depth) {
      if (steps++ > STEP_CAP) return false;
      visited[idx(r, c)] = true;
      path[depth] = [r, c];
      if (depth === N - 1) return true;
      var nbrs = [];
      for (var k = 0; k < 4; k++) {
        var nr = r + dr[k], nc = c + dc[k];
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !visited[idx(nr, nc)]) {
          nbrs.push([nr, nc, freeDeg(nr, nc)]);
        }
      }
      nbrs.sort(function (a, b) { return a[2] !== b[2] ? a[2] - b[2] : rng() - 0.5; });
      for (var i = 0; i < nbrs.length; i++) {
        if (dfs(nbrs[i][0], nbrs[i][1], depth + 1)) return true;
      }
      visited[idx(r, c)] = false;
      return false;
    }
    var starts = [];
    for (var s = 0; s < N; s++) starts.push(s);
    for (var i = starts.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = starts[i]; starts[i] = starts[j]; starts[j] = tmp;
    }
    for (var si = 0; si < Math.min(starts.length, 8); si++) {
      var sr = Math.floor(starts[si] / cols), sc = starts[si] % cols;
      steps = 0;
      for (var v = 0; v < N; v++) visited[v] = false;
      if (dfs(sr, sc, 0)) return path.slice();
    }
    return null;
  }

  function snakePath(rows, cols) {
    var p = [];
    for (var r = 0; r < rows; r++) {
      if (r % 2 === 0) { for (var c = 0; c < cols; c++) p.push([r, c]); }
      else { for (var c = cols - 1; c >= 0; c--) p.push([r, c]); }
    }
    return p;
  }

  // Build a solvable puzzle: a full-board path cover cut into K colored segments.
  function genPuzzle(cfg, seed) {
    var rows = cfg.rows, cols = cfg.cols, K = cfg.k;
    var rng = mulberry32(seed >>> 0);
    var path = genHamiltonian(rows, cols, rng) || snakePath(rows, cols);
    var N = rows * cols;
    var maxK = Math.floor(N / 3);
    if (K > maxK) K = maxK;
    var seg = Math.floor(N / K);
    var cuts = [];
    for (var i = 1; i < K; i++) {
      var base = i * seg;
      var jitter = Math.floor((rng() - 0.5) * seg * 0.6);
      var ci = base + jitter;
      if (ci < 1) ci = 1;
      if (ci > N - 1) ci = N - 1;
      cuts.push(ci);
    }
    cuts.sort(function (a, b) { return a - b; });
    var last = 0;
    for (var c = 0; c < cuts.length; c++) {
      if (cuts[c] <= last + 2) cuts[c] = last + 3;
      if (cuts[c] > N - 1) cuts[c] = N - 1;
      last = cuts[c];
    }
    var bounds = [0].concat(cuts).concat([N]);
    var colors = [];
    for (var s = 0; s < bounds.length - 1; s++) {
      var a = bounds[s], b = bounds[s + 1];
      if (b - a < 1) continue;
      colors.push({
        id: s,
        a: path[a].slice(),
        b: path[b - 1].slice(),
        route: path.slice(a, b).map(function (x) { return x.slice(); })
      });
    }
    return { rows: rows, cols: cols, colors: colors, seed: seed >>> 0 };
  }

  function key(r, c) { return r + ',' + c; }

  function Game(puzzle) {
    this.rows = puzzle.rows;
    this.cols = puzzle.cols;
    this.colors = puzzle.colors;
    this.endpoint = {};
    for (var i = 0; i < this.colors.length; i++) {
      var col = this.colors[i];
      this.endpoint[key(col.a[0], col.a[1])] = col.id;
      this.endpoint[key(col.b[0], col.b[1])] = col.id;
    }
    this.occ = [];
    for (var r = 0; r < this.rows; r++) this.occ.push(new Array(this.cols).fill(-1));
    for (var i2 = 0; i2 < this.colors.length; i2++) {
      var c2 = this.colors[i2];
      this.occ[c2.a[0]][c2.a[1]] = c2.id;
      this.occ[c2.b[0]][c2.b[1]] = c2.id;
    }
    this.paths = {};
    this.active = null;
  }

  Game.prototype.isEndpoint = function (r, c) { return this.endpoint.hasOwnProperty(key(r, c)); };

  Game.prototype.begin = function (r, c) {
    var id = this.occ[r][c];
    if (id < 0) return false;
    if (this.paths[id]) {
      var old = this.paths[id];
      var col = this.colors[id];
      for (var i = 0; i < old.length; i++) {
        var cell = old[i];
        var isEp = (cell[0] === col.a[0] && cell[1] === col.a[1]) ||
                   (cell[0] === col.b[0] && cell[1] === col.b[1]);
        if (!isEp) this.occ[cell[0]][cell[1]] = -1;
      }
    }
    var path;
    if (this.isEndpoint(r, c)) {
      path = [[r, c]];
    } else {
      var existing = this.paths[id];
      var idx = -1;
      for (var k = 0; existing && k < existing.length; k++) {
        if (existing[k][0] === r && existing[k][1] === c) { idx = k; break; }
      }
      if (idx < 0) { path = [[r, c]]; }
      else {
        path = existing.slice(0, idx + 1);
        for (var m = idx + 1; m < existing.length; m++) {
          var cc = existing[m];
          var isEp2 = (cc[0] === this.colors[id].a[0] && cc[1] === this.colors[id].a[1]) ||
                      (cc[0] === this.colors[id].b[0] && cc[1] === this.colors[id].b[1]);
          if (!isEp2) this.occ[cc[0]][cc[1]] = -1;
        }
      }
    }
    this.paths[id] = path;
    this.active = { color: id, path: path };
    return true;
  };

  Game.prototype._isConnected = function (id) {
    var p = this.paths[id];
    if (!p || p.length < 2) return false;
    var col = this.colors[id];
    var first = p[0], last = p[p.length - 1];
    var okA = (first[0] === col.a[0] && first[1] === col.a[1]) && (last[0] === col.b[0] && last[1] === col.b[1]);
    var okB = (first[0] === col.b[0] && first[1] === col.b[1]) && (last[0] === col.a[0] && last[1] === col.a[1]);
    return okA || okB;
  };

  Game.prototype._clearColor = function (d) {
    var p = this.paths[d];
    if (!p) return;
    var col = this.colors[d];
    for (var i = 0; i < p.length; i++) {
      var cell = p[i];
      var isEp = (cell[0] === col.a[0] && cell[1] === col.a[1]) ||
                 (cell[0] === col.b[0] && cell[1] === col.b[1]);
      if (!isEp) this.occ[cell[0]][cell[1]] = -1;
    }
    this.paths[d] = null;
  };

  Game.prototype.extend = function (nr, nc) {
    if (!this.active) return false;
    if (nr < 0 || nr >= this.rows || nc < 0 || nc >= this.cols) return false;
    var path = this.active.path;
    var last = path[path.length - 1];
    if (nr === last[0] && nc === last[1]) return false;
    var dr = Math.abs(nr - last[0]), dc = Math.abs(nc - last[1]);
    if (dr + dc !== 1) return false;
    var id = this.active.color;
    if (path.length >= 2) {
      var prev = path[path.length - 2];
      if (prev[0] === nr && prev[1] === nc) {
        var rem = path.pop();
        var col = this.colors[id];
        var isEp = (rem[0] === col.a[0] && rem[1] === col.a[1]) ||
                   (rem[0] === col.b[0] && rem[1] === col.b[1]);
        if (!isEp) this.occ[rem[0]][rem[1]] = -1;
        return true;
      }
    }
    if (this._isConnected(id)) return false;
    var occHere = this.occ[nr][nc];
    var isTargetEp = this.isEndpoint(nr, nc) && occHere === id &&
                     !(path[0][0] === nr && path[0][1] === nc);
    if (this.isEndpoint(nr, nc) && !isTargetEp) return false;
    if (occHere === id && !isTargetEp) return false;
    if (occHere >= 0 && occHere !== id) this._clearColor(occHere);
    path.push([nr, nc]);
    this.occ[nr][nc] = id;
    return true;
  };

  Game.prototype.end = function () { this.active = null; };

  Game.prototype.complete = function () {
    for (var i = 0; i < this.colors.length; i++) if (!this._isConnected(i)) return false;
    return true;
  };

  Game.prototype.connectedCount = function () {
    var n = 0;
    for (var i = 0; i < this.colors.length; i++) if (this._isConnected(i)) n++;
    return n;
  };

  Game.prototype.fillCount = function () {
    var n = 0;
    for (var r = 0; r < this.rows; r++)
      for (var c = 0; c < this.cols; c++)
        if (this.occ[r][c] >= 0) n++;
    return n;
  };

  Game.prototype.reset = function () {
    this.paths = {};
    for (var r = 0; r < this.rows; r++)
      for (var c = 0; c < this.cols; c++) this.occ[r][c] = -1;
    for (var i = 0; i < this.colors.length; i++) {
      var col = this.colors[i];
      this.occ[col.a[0]][col.a[1]] = col.id;
      this.occ[col.b[0]][col.b[1]] = col.id;
    }
    this.active = null;
  };

  return {
    mulberry32: mulberry32,
    genHamiltonian: genHamiltonian,
    snakePath: snakePath,
    genPuzzle: genPuzzle,
    Game: Game
  };
});
