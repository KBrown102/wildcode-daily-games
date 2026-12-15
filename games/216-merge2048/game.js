(function (global) {
  'use strict';
  // 纯逻辑：4×4 数字合并棋盘。无任何 DOM / 绘制依赖，可在 Node 中 require 做断言测试。
  var SIZE = 4;
  var _id = 1;
  function newId() { return _id++; }

  function Board(size) {
    this.size = size || SIZE;
    this.reset();
  }

  Board.prototype.reset = function () {
    this.grid = [];
    for (var r = 0; r < this.size; r++) {
      this.grid.push(new Array(this.size).fill(0));
    }
    this.tiles = new Map(); // id -> {id, value, r, c}
    this.score = 0;
    this.won = false;
    this.over = false;
    this.moves = 0;
    this.addRandom();
    this.addRandom();
  };

  Board.prototype.addRandom = function () {
    var empties = [];
    for (var r = 0; r < this.size; r++) {
      for (var c = 0; c < this.size; c++) {
        if (this.grid[r][c] === 0) empties.push([r, c]);
      }
    }
    if (!empties.length) return null;
    var pick = empties[Math.floor(Math.random() * empties.length)];
    var r = pick[0], c = pick[1];
    var value = Math.random() < 0.9 ? 2 : 4;
    var id = newId();
    this.grid[r][c] = id;
    this.tiles.set(id, { id: id, value: value, r: r, c: c });
    return id;
  };

  // dir: left / right / up / down
  Board.prototype.move = function (dir) {
    if (this.over) return { moved: false };
    var size = this.size;
    var lines = [];
    if (dir === 'left') {
      for (var r = 0; r < size; r++) {
        var row = [];
        for (var c = 0; c < size; c++) row.push([r, c]);
        lines.push(row);
      }
    } else if (dir === 'right') {
      for (var r2 = 0; r2 < size; r2++) {
        var row2 = [];
        for (var c2 = 0; c2 < size; c2++) row2.push([r2, size - 1 - c2]);
        lines.push(row2);
      }
    } else if (dir === 'up') {
      for (var c3 = 0; c3 < size; c3++) {
        var col = [];
        for (var r3 = 0; r3 < size; r3++) col.push([r3, c3]);
        lines.push(col);
      }
    } else if (dir === 'down') {
      for (var c4 = 0; c4 < size; c4++) {
        var col2 = [];
        for (var r4 = 0; r4 < size; r4++) col2.push([size - 1 - r4, c4]);
        lines.push(col2);
      }
    } else {
      return { moved: false };
    }

    var anim = [];
    var moved = false, gain = 0, mergedAny = false;
    var fromPos = new Map();
    var self = this;
    this.tiles.forEach(function (t, id) { fromPos.set(id, { r: t.r, c: t.c }); });

    var newGrid = [];
    for (var i = 0; i < size; i++) newGrid.push(new Array(size).fill(0));
    var newTiles = new Map();
    var consumed = [];

    for (var li = 0; li < lines.length; li++) {
      var line = lines[li];
      var seq = [];
      for (var k = 0; k < line.length; k++) {
        var id0 = this.grid[line[k][0]][line[k][1]];
        if (id0) seq.push(id0);
      }
      var out = [];
      var j = 0;
      while (j < seq.length) {
        var a = seq[j];
        if (j + 1 < seq.length && this.tiles.get(seq[j + 1]).value === this.tiles.get(a).value) {
          out.push([a, seq[j + 1]]);
          j += 2;
        } else {
          out.push([a]);
          j += 1;
        }
      }
      for (var m = 0; m < out.length; m++) {
        var rr = line[m][0], cc = line[m][1];
        var ids = out[m];
        if (ids.length === 2) {
          var idA = ids[0], idB = ids[1];
          var val = this.tiles.get(idA).value * 2;
          var tA = this.tiles.get(idA);
          tA.value = val; tA.r = rr; tA.c = cc;
          newGrid[rr][cc] = idA; newTiles.set(idA, tA);
          consumed.push(idB);
          gain += val;
          if (val === 2048) this.won = true;
          mergedAny = true; moved = true;
          anim.push({ id: idA, from: fromPos.get(idA), to: { r: rr, c: cc }, merged: true, value: val });
          anim.push({ id: idB, from: fromPos.get(idB), to: { r: rr, c: cc }, consumed: true, value: this.tiles.get(idB).value });
        } else {
          var idA2 = ids[0];
          var tA2 = this.tiles.get(idA2);
          var oR = tA2.r, oC = tA2.c;
          tA2.r = rr; tA2.c = cc;
          newGrid[rr][cc] = idA2; newTiles.set(idA2, tA2);
          if (oR !== rr || oC !== cc) moved = true;
          anim.push({ id: idA2, from: fromPos.get(idA2), to: { r: rr, c: cc }, merged: false, value: tA2.value });
        }
      }
    }

    if (moved) {
      this.grid = newGrid;
      this.tiles = newTiles;
      this.score += gain;
      this.moves += 1;
      for (var ci = 0; ci < consumed.length; ci++) this.tiles.delete(consumed[ci]);
      var spawned = this.addRandom();
      if (spawned) {
        var st = this.tiles.get(spawned);
        anim.push({ id: spawned, spawn: true, to: { r: st.r, c: st.c }, value: st.value });
      }
      this.over = this.isGameOver();
    }
    return { moved: moved, gain: gain, anim: anim, mergedAny: mergedAny, won: this.won, over: this.over };
  };

  Board.prototype.isGameOver = function () {
    for (var r = 0; r < this.size; r++) {
      for (var c = 0; c < this.size; c++) {
        if (this.grid[r][c] === 0) return false;
        var v = this.tiles.get(this.grid[r][c]).value;
        if (c + 1 < this.size) {
          var nr = this.grid[r][c + 1];
          if (nr !== 0 && this.tiles.get(nr).value === v) return false;
        }
        if (r + 1 < this.size) {
          var nd = this.grid[r + 1][c];
          if (nd !== 0 && this.tiles.get(nd).value === v) return false;
        }
      }
    }
    return true;
  };

  Board.prototype.maxTile = function () {
    var mx = 0;
    this.tiles.forEach(function (t) { if (t.value > mx) mx = t.value; });
    return mx;
  };

  Board.prototype.snapshot = function () {
    var arr = [];
    for (var r = 0; r < this.size; r++) {
      var row = [];
      for (var c = 0; c < this.size; c++) {
        var id = this.grid[r][c];
        row.push(id ? this.tiles.get(id).value : 0);
      }
      arr.push(row);
    }
    return arr;
  };

  var api = { Board: Board, SIZE: SIZE };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    global.Game2048 = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
