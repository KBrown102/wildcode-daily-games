/* game.js — 藤守 · 一墙青绿
 * 纯逻辑层：零 DOM / 零 Canvas 依赖，Node 可直接 require 冒烟测试。
 * 玩法：在老墙上种藤 → 同级两株合并升阶 → 藤拦下夜里飘来的灰雾 → 净化成花。
 * 灰雾落进院子会积灰；积满 8 撮，这一夜就过去了。
 */
(function (g) {
  "use strict";

  var COLS = 7;
  var ROWS = 9;
  var MAXLV = 5;
  var ASH_MAX = 8;

  var DIGEST_TIME = 0.42;  // 藤咬下一口后的消化暗期（此期间不再咬）
  var STUN_TIME = 0.55;    // 灰雾被咬后顿住的时长
  var BLOOM_TIME = 1.5;    // 开花视觉时长

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createGame(opts) {
    opts = opts || {};
    var rng = opts.rng || mulberry32(opts.seed == null ? 20260830 : (opts.seed >>> 0));
    var rnd = function () { return rng(); };

    var S = {
      phase: "menu",          // menu | playing | over
      cols: COLS, rows: ROWS, maxlv: MAXLV, ashMax: ASH_MAX,
      grid: new Array(ROWS * COLS).fill(null), // null | {lv, digest, bloom, fed, born}
      motes: [],              // {col, y, thick, maxThick, speed, stun, wob}
      dew: 5,                 // 露水：种一株苗花 1 滴
      ash: 0,                 // 院子里积的灰
      score: 0,
      wave: 0,                // 0 = 还没开第一波
      combo: 0,
      bestCombo: 0,
      bloomed: 0,             // 净化掉的灰雾数
      leaked: 0,              // 漏掉的灰雾数
      merged: 0,
      sel: -1,                // 当前选中的格索引
      queue: [],              // 苗盘：接下来几株苗的等级
      toSpawn: 0,
      spawnTimer: 0,
      gapTimer: 1.0,
      sproutTimer: 0,
      ashThisWave: 0,
      time: 0,
      lastCol: -1,
      events: []              // 一次性事件，渲染层每帧消费后清空
    };

    function idx(r, c) { return r * COLS + c; }
    function inb(r, c) { return r >= 0 && r < ROWS && c >= 0 && c < COLS; }
    function emit(type, r, c, extra) {
      var e = { type: type, r: r, c: c };
      if (extra) for (var k in extra) if (extra.hasOwnProperty(k)) e[k] = extra[k];
      S.events.push(e);
    }

    // —— 苗盘 ——
    function rollSeed() {
      var x = rnd();
      if (x < 0.62) return 1;
      if (x < 0.92) return 2;
      return 3;
    }
    function fillQueue() { while (S.queue.length < 3) S.queue.push(rollSeed()); }

    // —— 波次参数 ——
    function countFor(w) { return Math.min(15, 3 + Math.floor(w * 1.15)); }
    function gapFor(w) { return Math.max(0.5, 1.55 - w * 0.055); }
    function speedFor(w) { return Math.min(1.7, 0.5 + w * 0.045); }
    function thickFor(w) {
      var x = rnd();
      if (w < 3) return 1;
      if (w < 6) return x < 0.28 ? 2 : 1;
      if (w < 10) return x < 0.2 ? 3 : (x < 0.6 ? 2 : 1);
      return x < 0.35 ? 3 : 2;
    }

    function startWave() {
      S.wave += 1;
      var n = countFor(S.wave);
      // 陪练：上波一撮灰没积 → 这波多来一点；积了 2 撮以上 → 这波缓一缓
      if (S.wave > 1) {
        if (S.ashThisWave === 0) n += 1;
        else if (S.ashThisWave >= 2) n = Math.max(3, n - 1);
      }
      S.toSpawn = n;
      S.spawnTimer = 0.6;
      S.ashThisWave = 0;
      if (S.wave > 1) S.dew += 2;
      emit("wave", -1, -1, { wave: S.wave });
    }

    function spawnMote() {
      var c = Math.floor(rnd() * COLS);
      if (c === S.lastCol && rnd() < 0.6) c = (c + 1 + Math.floor(rnd() * (COLS - 1))) % COLS;
      S.lastCol = c;
      var th = thickFor(S.wave);
      S.motes.push({
        col: c, y: -0.9 - rnd() * 0.4, thick: th, maxThick: th,
        speed: speedFor(S.wave) * (0.9 + rnd() * 0.25),
        stun: 0, wob: rnd() * 6.28
      });
    }

    // —— 放置 / 合并 ——
    function canPlace(r, c) {
      var i = idx(r, c);
      if (S.grid[i]) return false;
      if (r === ROWS - 1) return true;           // 地面行永远能种
      var nb = [[-1, 0], [1, 0], [0, -1], [0, 1]];
      for (var k = 0; k < nb.length; k++) {
        var nr = r + nb[k][0], nc = c + nb[k][1];
        if (inb(nr, nc) && S.grid[idx(nr, nc)]) return true; // 挨着已有的藤就能往上爬
      }
      return false;
    }

    function placeVine(r, c) {
      if (S.dew < 1) { emit("invalid", r, c, { why: "dew" }); return false; }
      if (!canPlace(r, c)) { emit("invalid", r, c, { why: "far" }); return false; }
      S.dew -= 1;
      var lv = S.queue.shift(); fillQueue();
      S.grid[idx(r, c)] = { lv: lv, digest: 0, bloom: 0, fed: 0, born: S.time };
      emit("place", r, c, { lv: lv });
      return true;
    }

    function mergeVine(from, to) {
      var a = S.grid[from], b = S.grid[to];
      if (!a || !b || a.lv !== b.lv || a.lv >= MAXLV) return false;
      var nl = a.lv + 1;
      S.grid[to] = { lv: nl, digest: 0, bloom: 0.6, fed: b.fed, born: S.time };
      S.grid[from] = null;
      S.merged += 1;
      S.dew += nl - 1;
      S.score += nl * nl * 10;
      S.combo += 1;
      if (S.combo > S.bestCombo) S.bestCombo = S.combo;
      var fr = Math.floor(from / COLS), fc = from % COLS;
      var tr = Math.floor(to / COLS), tc = to % COLS;
      emit("merge", tr, tc, { lv: nl, fr: fr, fc: fc, combo: S.combo });
      return true;
    }

    // 玩家唯一动词：点（桌面鼠标 / 移动端触摸）。先点选中，再点目标。
    function tapCell(r, c) {
      if (S.phase !== "playing") return false;
      if (!inb(r, c)) return false;
      var i = idx(r, c);
      var cell = S.grid[i];

      if (S.sel < 0) {
        if (cell) { S.sel = i; emit("select", r, c, { lv: cell.lv }); return true; }
        return placeVine(r, c);
      }

      if (S.sel === i) { S.sel = -1; emit("deselect", r, c); return true; }

      var selCell = S.grid[S.sel];
      if (selCell && cell && cell.lv === selCell.lv && cell.lv < MAXLV) {
        var ok = mergeVine(S.sel, i);
        S.sel = -1;
        return ok;
      }
      if (cell) { S.sel = i; emit("select", r, c, { lv: cell.lv }); return true; } // 换选
      var placed = placeVine(r, c);
      S.sel = -1;
      return placed;
    }

    function clearSel() { if (S.sel >= 0) { S.sel = -1; return true; } return false; }

    // —— 漏灰：该列最底下的一株藤退一阶（最低阶则枯去） ——
    function degradeColumn(c) {
      for (var r = ROWS - 1; r >= 0; r--) {
        var i = idx(r, c);
        var cell = S.grid[i];
        if (cell) {
          if (cell.lv > 1) { cell.lv -= 1; cell.bloom = 0; emit("degrade", r, c, { lv: cell.lv }); }
          else { S.grid[i] = null; emit("wither", r, c); }
          return;
        }
      }
    }

    // —— 藤拦灰雾 ——
    // 罩不罩得住：(R,C) 这格在不在 (rr,cc) 那株藤的势力范围内。等级越高罩得越宽。
    function guards(rr, cc, lv, R, C) {
      if (rr === R && cc === C) return true;
      if (lv >= 3 && rr === R && Math.abs(cc - C) === 1) return true;
      if (lv >= 4 && cc === C && R === rr - 1) return true;
      if (lv >= 5 && cc === C && R === rr + 1) return true;
      return false;
    }

    // 找一株能咬到 (r,col) 的藤，取等级最高的那株
    function findGuard(r, col) {
      var best = -1, bestLv = 0;
      for (var i = 0; i < S.grid.length; i++) {
        var cell = S.grid[i];
        if (!cell || cell.digest > 0) continue;
        var rr = (i / COLS) | 0, cc = i % COLS;
        if (cell.lv <= bestLv) continue;
        if (guards(rr, cc, cell.lv, r, col)) { bestLv = cell.lv; best = i; }
      }
      return best;
    }

    function tryBite(m, r) {
      var gi = findGuard(r, m.col);
      if (gi < 0) return false;
      var cell = S.grid[gi];
      var gr = (gi / COLS) | 0, gc = gi % COLS;
      m.thick -= 1;
      cell.digest = DIGEST_TIME;
      m.stun = STUN_TIME;
      emit("bite", gr, gc, { lv: cell.lv, thick: m.thick, mr: r, mc: m.col });
      if (m.thick <= 0) {
        S.score += 10 + S.wave * 3;
        S.dew += 1;
        S.combo += 1;
        if (S.combo > S.bestCombo) S.bestCombo = S.combo;
        S.bloomed += 1;
        cell.bloom = BLOOM_TIME;
        cell.fed = (cell.fed || 0) + 1;
        emit("bloom", gr, gc, { lv: cell.lv, combo: S.combo, mr: r, mc: m.col });
        return true; // 已净化，调用方移除
      }
      return false;
    }

    // —— 藤自己抽芽（墙会慢慢长大，也逼玩家整理） ——
    function trySprout() {
      var cands = [];
      for (var r = 0; r < ROWS; r++) {
        for (var c = 0; c < COLS; c++) {
          if (!S.grid[idx(r, c)]) continue;
          var nb = [[-1, 0], [1, 0], [0, -1], [0, 1]];
          for (var k = 0; k < nb.length; k++) {
            var nr = r + nb[k][0], nc = c + nb[k][1];
            if (inb(nr, nc) && !S.grid[idx(nr, nc)]) cands.push([nr, nc]);
          }
        }
      }
      if (!cands.length) return;
      var pick = cands[Math.floor(rnd() * cands.length)];
      S.grid[idx(pick[0], pick[1])] = { lv: 1, digest: 0, bloom: 0, fed: 0, born: S.time };
      emit("sprout", pick[0], pick[1], { lv: 1 });
    }

    function tick(dt) {
      if (dt > 0.05) dt = 0.05;         // 防御：切后台回来别一步跨穿
      if (S.phase !== "playing") return S;
      S.time += dt;

      // 藤的消化 / 开花倒计时
      for (var i = 0; i < S.grid.length; i++) {
        var cell = S.grid[i];
        if (!cell) continue;
        if (cell.digest > 0) cell.digest -= dt;
        if (cell.bloom > 0) cell.bloom -= dt;
      }

      // 波次调度
      if (S.toSpawn > 0) {
        S.spawnTimer -= dt;
        var guard = 0;
        while (S.spawnTimer <= 0 && S.toSpawn > 0 && guard++ < 8) {
          spawnMote();
          S.toSpawn -= 1;
          S.spawnTimer += gapFor(S.wave);
        }
      } else if (S.motes.length === 0) {
        S.gapTimer -= dt;
        if (S.gapTimer <= 0) { startWave(); S.gapTimer = 2.2; }
      }

      // 灰雾下落 / 被拦 / 落院
      for (var m = S.motes.length - 1; m >= 0; m--) {
        var mo = S.motes[m];
        if (mo.stun > 0) { mo.stun -= dt; continue; }
        mo.y += mo.speed * dt;
        mo.wob += dt * 2.2;
        var r = Math.floor(mo.y);
        if (r >= 0 && r < ROWS) {
          if (tryBite(mo, r)) { S.motes.splice(m, 1); continue; }
        }
        if (mo.y >= ROWS) {
          S.motes.splice(m, 1);
          S.ash += 1;
          S.ashThisWave += 1;
          S.leaked += 1;
          S.combo = 0;
          degradeColumn(mo.col);
          emit("leak", ROWS - 1, mo.col, { ash: S.ash });
          if (S.ash >= ASH_MAX) {
            S.phase = "over";
            S.sel = -1;
            S.motes.length = 0;
            emit("over", -1, -1, {});
            break; // 已经天亮了，别再让剩下的雾继续往院子里落
          }
        }
      }

      // 抽芽
      S.sproutTimer -= dt;
      if (S.sproutTimer <= 0) {
        S.sproutTimer = Math.max(7, 15 - S.wave * 0.5);
        trySprout();
      }

      return S;
    }

    fillQueue(); // 开局就能看到苗盘，HUD 不用等到 start

    function start() {
      fillQueue();
      S.phase = "playing";
      S.sproutTimer = 12;
      S.gapTimer = 1.2;
      // 地面行先给两株，帮玩家看懂「从地上往上爬」
      var a = 1 + Math.floor(rnd() * (COLS - 2));
      S.grid[idx(ROWS - 1, a)] = { lv: 1, digest: 0, bloom: 0, fed: 0, born: 0 };
      var b = (a + 2 + Math.floor(rnd() * 2)) % COLS;
      S.grid[idx(ROWS - 1, b)] = { lv: 1, digest: 0, bloom: 0, fed: 0, born: 0 };
      return S;
    }

    // 就地重置：保持 state 对象引用不变，外层持有的 S 依然有效
    function reset() {
      var fresh = createGame({ rng: opts.rng, seed: opts.seed }).state;
      for (var k in fresh) if (fresh.hasOwnProperty(k)) S[k] = fresh[k];
      return S;
    }

    // 覆盖率 / 总结算
    function stats() {
      var filled = 0, sum = 0, maxSum = ROWS * COLS * MAXLV;
      for (var i = 0; i < S.grid.length; i++) {
        if (S.grid[i]) { filled++; sum += S.grid[i].lv; }
      }
      return {
        score: S.score, wave: S.wave, ash: S.ash, bloomed: S.bloomed,
        leaked: S.leaked, merged: S.merged, bestCombo: S.bestCombo,
        cover: filled / (ROWS * COLS),
        lush: sum / maxSum
      };
    }

    // 某株藤能罩住的格（等级越高罩得越宽）—— 渲染与「能不能拦」共用同一份真值
    function guardCells(r, c, lv) {
      var out = [[r, c]];
      if (lv >= 3) { if (inb(r, c - 1)) out.push([r, c - 1]); if (inb(r, c + 1)) out.push([r, c + 1]); }
      if (lv >= 4) { if (inb(r - 1, c)) out.push([r - 1, c]); }
      if (lv >= 5) { if (inb(r + 1, c)) out.push([r + 1, c]); }
      return out;
    }

    return {
      state: S,
      COLS: COLS, ROWS: ROWS, MAXLV: MAXLV, ASH_MAX: ASH_MAX,
      idx: idx, inb: inb, canPlace: canPlace,
      tapCell: tapCell, clearSel: clearSel, tick: tick,
      start: start, reset: reset, stats: stats, guardCells: guardCells,
      rollSeed: rollSeed
    };
  }

  g.VineGame = { createGame: createGame, COLS: COLS, ROWS: ROWS, MAXLV: MAXLV, ASH_MAX: ASH_MAX };
})(typeof globalThis !== "undefined" ? globalThis : this);
