// roomsort · 游戏纯逻辑（可 Node require 跑冒烟，也可浏览器直接加载）
// 设计：核心循环=试菜(逐关递进)＋错题本(放错温和反馈、不惩罚、断连击)
// 机制元链：放置(建立) → 揭示(建立) → 侦测(转流) → 合并/归位(重构)
(function (global) {
  "use strict";

  // —— 类别定义（中国传统色低饱和 ＋ 矢量小图标；朱柿仅作绽放暖点）——
  var CATS = [
    { name: "叶", color: "#8aa66b", icon: "leaf" },
    { name: "书", color: "#5b7a9d", icon: "book" },
    { name: "陶", color: "#c08a5e", icon: "cup" },
    { name: "石", color: "#6d8a9c", icon: "stone" },
    { name: "星", color: "#b287a8", icon: "star" },
    { name: "露", color: "#d8c27a", icon: "drop" }
  ];
  var ACCENT = "#C4553B"; // 朱柿：唯一暖点（满室绽放）

  // 关卡配置：类别数 → 物品数（逐关递进，试菜）
  var LEVELS = [
    { cats: 2, items: 6 },
    { cats: 3, items: 9 },
    { cats: 3, items: 12 },
    { cats: 4, items: 12 },
    { cats: 4, items: 15 },
    { cats: 5, items: 15 },
    { cats: 5, items: 18 },
    { cats: 6, items: 20 }
  ];

  // 简单确定性随机（LCG）—— 关卡可复现 + 每日挑战
  function lcg(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  var LOGW = 960, LOGH = 600;
  var AREA = { x: 40, y: 50, w: 880, h: 360 };      // 物品散落区
  var TRAY = { y: 440, h: 130, pad: 24 };            // 托盘区

  function createGame(level, seed) {
    level = Math.max(1, Math.min(LEVELS.length, level | 0));
    seed = (seed == null ? 12345 : seed | 0) + level * 7919;
    var cfg = LEVELS[level - 1];
    var rnd = lcg(seed);

    var trays = [];
    for (var c = 0; c < cfg.cats; c++) {
      trays.push({ cat: c, name: CATS[c].name, color: CATS[c].color, icon: CATS[c].icon, count: 0 });
    }

    // 物品：每类均分，位置散落（网格抖动，避免重叠）
    var items = [];
    var per = [];
    for (var i = 0; i < cfg.cats; i++) per[i] = Math.floor(cfg.items / cfg.cats);
    var rem = cfg.items - per.reduce(function (a, b) { return a + b; }, 0);
    for (var k = 0; k < rem; k++) per[k]++;

    var cols = Math.ceil(Math.sqrt(cfg.items));
    var rows = Math.ceil(cfg.items / cols);
    var cw = AREA.w / cols, ch = AREA.h / rows;
    var idx = 0;
    for (var ci = 0; ci < cfg.cats; ci++) {
      for (var n = 0; n < per[ci]; n++) {
        var gx = idx % cols, gy = Math.floor(idx / cols);
        var px = AREA.x + cw * (gx + 0.5) + (rnd() - 0.5) * cw * 0.5;
        var py = AREA.y + ch * (gy + 0.5) + (rnd() - 0.5) * ch * 0.5;
        items.push({
          id: idx, cat: ci, icon: CATS[ci].icon, color: CATS[ci].color,
          x: px, y: py, sx: px, sy: py, placed: false, slot: -1, picked: false
        });
        idx++;
      }
    }

    var G = {
      level: level, seed: seed, trays: trays, items: items,
      total: items.length,
      score: 0, combo: 0, bestCombo: 0, mistakes: 0, placedCount: 0,
      status: "playing", startedAt: 0, elapsed: 0
    };

    function trayAt(x, y) {
      var n = trays.length;
      var tw = (LOGW - TRAY.pad * 2) / n;
      if (y < TRAY.y || y > TRAY.y + TRAY.h) return -1;
      var t = Math.floor((x - TRAY.pad) / tw);
      if (t < 0 || t >= n) return -1;
      return t;
    }

    // 放下：返回 {ok, reason}
    G.dropAt = function (id, x, y) {
      if (G.status !== "playing") return { ok: false, reason: "over" };
      var it = null;
      for (var i = 0; i < items.length; i++) if (items[i].id === id) it = items[i];
      if (!it || it.placed) return { ok: false, reason: "none" };
      var t = trayAt(x, y);
      if (t < 0) { // 没落在任何托盘 → 回到原位
        it.x = it.sx; it.y = it.sy; it.picked = false;
        return { ok: false, reason: "outside" };
      }
      if (trays[t].cat === it.cat) {
        it.placed = true; it.picked = false;
        it.slot = trays[t].count; trays[t].count++;
        G.placedCount++;
        G.combo++; if (G.combo > G.bestCombo) G.bestCombo = G.combo;
        G.score += 10 + G.combo * 2;
        if (G.placedCount >= G.total) { G.status = "won"; }
        return { ok: true, reason: "correct", combo: G.combo };
      } else {
        // 错题本：温和反馈、不惩罚、断连击、归位
        G.combo = 0; G.mistakes++;
        it.x = it.sx; it.y = it.sy; it.picked = false;
        return { ok: false, reason: "wrong" };
      }
    };

    G.pick = function (id) {
      for (var i = 0; i < items.length; i++) if (items[i].id === id) items[i].picked = true;
    };
    G.move = function (id, x, y) {
      for (var i = 0; i < items.length; i++) if (items[i].id === id) { items[i].x = x; items[i].y = y; }
    };
    G.release = function (id) {
      for (var i = 0; i < items.length; i++) if (items[i].id === id) items[i].picked = false;
    };

    // 星级：错题本越少越亮（0 错=3★，少量=2★，其余=1★）
    G.star = function () {
      if (G.mistakes === 0) return 3;
      if (G.mistakes <= Math.max(1, Math.floor(G.total * 0.12))) return 2;
      return 1;
    };

    // —— 自动化求解（冒烟用）：strong/greedy=逐一归位正确托盘；random=乱放；noop=不动 ——
    G.autoSolve = function (mode) {
      var list = items.slice();
      for (var i = 0; i < list.length; i++) {
        var it = list[i];
        if (it.placed) continue;
        var ti;
        if (mode === "noop") { return G; }
        if (mode === "random") {
          ti = Math.floor(rnd() * trays.length);
          // random 也用同一个 rnd 以确定性；不影响正确性断言
        } else { // strong / greedy 都归位正确托盘
          ti = -1;
          for (var t = 0; t < trays.length; t++) if (trays[t].cat === it.cat) { ti = t; break; }
        }
        // 直接走内部归位（绕过坐标）
        if (trays[ti] && trays[ti].cat === it.cat) {
          it.placed = true; it.slot = trays[ti].count; trays[ti].count++;
          G.placedCount++; G.combo++; G.score += 10 + G.combo * 2;
        } else {
          G.combo = 0; G.mistakes++;
        }
      }
      if (G.placedCount >= G.total) G.status = "won";
      return G;
    };

    G.recomputeTrayLayout = function () { /* 由 render 使用常量，无需额外状态 */ };
    return G;
  }

  var API = { createGame: createGame, CATS: CATS, ACCENT: ACCENT, LEVELS: LEVELS, LOGW: LOGW, LOGH: LOGH, AREA: AREA, TRAY: TRAY };

  if (typeof module !== "undefined" && module.exports) module.exports = API;
  global.RoomSort = API;
})(typeof window !== "undefined" ? window : globalThis);
