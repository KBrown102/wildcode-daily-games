/* 推箱子 · 各归各位 — 纯逻辑核心（UMD，可在 Node 直接 require 做测试）
   坐标约定：r 行、c 列，从 0 开始。key = r + ',' + c。
   关卡字符：# 墙  空格 地板  . 目标  $ 箱子  * 箱在目标  @ 玩家  + 玩家在目标 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SokobanGame = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---- 关卡集：难度递增（1→5 箱），全部经 BFS 求解器验证可解 ----
  var LEVELS = [
    { name: '初见', rows: [
      '#######',
      '#     #',
      '#@$  .#',
      '#     #',
      '#######'
    ]},
    { name: '抬一手', rows: [
      '#######',
      '#   . #',
      '#  #  #',
      '#  $  #',
      '#  @  #',
      '#######'
    ]},
    { name: '绕个弯', rows: [
      '#######',
      '#.    #',
      '# ### #',
      '# $   #',
      '# @   #',
      '#######'
    ]},
    { name: '一对儿', rows: [
      '########',
      '#      #',
      '# .$@$.#',
      '#      #',
      '########'
    ]},
    { name: '各归位', rows: [
      '#######',
      '#.   .#',
      '# $ $ #',
      '#  @  #',
      '#     #',
      '#######'
    ]},
    { name: '推上去', rows: [
      '#######',
      '# ..  #',
      '# $$  #',
      '#  @  #',
      '#     #',
      '#######'
    ]},
    { name: '角落', rows: [
      '########',
      '#.  #  #',
      '#  $   #',
      '# #$ # #',
      '#  @  .#',
      '########'
    ]},
    { name: '三连', rows: [
      '########',
      '#      #',
      '# ...  #',
      '# $$$  #',
      '#  @   #',
      '########'
    ]},
    { name: '并排', rows: [
      '#########',
      '#       #',
      '#@$    .#',
      '# $    .#',
      '# $    .#',
      '#       #',
      '#########'
    ]},
    { name: '四方', rows: [
      '#######',
      '#  .  #',
      '#  $  #',
      '#.$@$.#',
      '#  $  #',
      '#  .  #',
      '#######'
    ]},
    { name: '两拨', rows: [
      '#########',
      '# .. .. #',
      '# $$ $$ #',
      '#   @   #',
      '#       #',
      '#########'
    ]},
    { name: '归拢', rows: [
      '#########',
      '# ..... #',
      '# $$$$$ #',
      '#   @   #',
      '#       #',
      '#########'
    ]}
  ];

  function key(r, c) { return r + ',' + c; }

  // 解析一关，返回可变 state
  function parseLevel(rows) {
    var walls = {}, targets = {}, boxes = {}, player = null;
    var h = rows.length, w = 0;
    for (var r = 0; r < h; r++) if (rows[r].length > w) w = rows[r].length;
    for (var rr = 0; rr < h; rr++) {
      var line = rows[rr];
      for (var cc = 0; cc < w; cc++) {
        var ch = cc < line.length ? line[cc] : '#';
        if (ch === '#') walls[key(rr, cc)] = true;
        else if (ch === '.') targets[key(rr, cc)] = true;
        else if (ch === '$') boxes[key(rr, cc)] = true;
        else if (ch === '*') { boxes[key(rr, cc)] = true; targets[key(rr, cc)] = true; }
        else if (ch === '@') player = { r: rr, c: cc };
        else if (ch === '+') { player = { r: rr, c: cc }; targets[key(rr, cc)] = true; }
      }
    }
    return { w: w, h: h, walls: walls, targets: targets, boxes: boxes, player: player };
  }

  // 创建关卡状态（含计数与撤销历史）
  function createState(levelIndex) {
    var lv = LEVELS[levelIndex];
    var base = parseLevel(lv.rows);
    return {
      levelIndex: levelIndex,
      name: lv.name,
      w: base.w, h: base.h,
      walls: base.walls,
      targets: base.targets,
      boxes: cloneSet(base.boxes),
      player: { r: base.player.r, c: base.player.c },
      moves: 0,
      pushes: 0,
      history: []
    };
  }

  function cloneSet(o) { var n = {}; for (var k in o) if (o.hasOwnProperty(k)) n[k] = true; return n; }

  function isWall(st, r, c) { return !!st.walls[key(r, c)]; }
  function isBox(st, r, c) { return !!st.boxes[key(r, c)]; }
  function isTarget(st, r, c) { return !!st.targets[key(r, c)]; }

  // 尝试朝 (dr,dc) 走一步。返回 {moved, pushed}
  function tryMove(st, dr, dc) {
    var nr = st.player.r + dr, nc = st.player.c + dc;
    if (isWall(st, nr, nc)) return { moved: false, pushed: false };
    if (isBox(st, nr, nc)) {
      var br = nr + dr, bc = nc + dc;
      if (isWall(st, br, bc) || isBox(st, br, bc)) return { moved: false, pushed: false };
      // 记录撤销：玩家从哪来、是否推了箱子、箱子从哪到哪
      st.history.push({ pr: st.player.r, pc: st.player.c, pushed: true, bFrom: key(nr, nc), bTo: key(br, bc) });
      delete st.boxes[key(nr, nc)];
      st.boxes[key(br, bc)] = true;
      st.player.r = nr; st.player.c = nc;
      st.moves++; st.pushes++;
      return { moved: true, pushed: true };
    }
    // 纯移动
    st.history.push({ pr: st.player.r, pc: st.player.c, pushed: false });
    st.player.r = nr; st.player.c = nc;
    st.moves++;
    return { moved: true, pushed: false };
  }

  function undo(st) {
    if (!st.history.length) return false;
    var h = st.history.pop();
    if (h.pushed) {
      // 箱子回退：bTo -> bFrom
      delete st.boxes[h.bTo];
      st.boxes[h.bFrom] = true;
      st.pushes--;
    }
    st.player.r = h.pr; st.player.c = h.pc;
    st.moves--;
    return true;
  }

  function reset(st) {
    var fresh = createState(st.levelIndex);
    st.boxes = fresh.boxes;
    st.player = fresh.player;
    st.moves = 0; st.pushes = 0;
    st.history = [];
    return st;
  }

  function isWin(st) {
    for (var k in st.targets) {
      if (st.targets.hasOwnProperty(k) && !st.boxes[k]) return false;
    }
    return true;
  }

  // 已放好的箱子数（用于展示进度）
  function placedCount(st) {
    var n = 0;
    for (var k in st.boxes) if (st.boxes.hasOwnProperty(k) && st.targets[k]) n++;
    return n;
  }
  function targetCount(st) {
    var n = 0; for (var k in st.targets) if (st.targets.hasOwnProperty(k)) n++; return n;
  }

  return {
    LEVELS: LEVELS,
    key: key,
    parseLevel: parseLevel,
    createState: createState,
    tryMove: tryMove,
    undo: undo,
    reset: reset,
    isWin: isWin,
    placedCount: placedCount,
    targetCount: targetCount
  };
});
