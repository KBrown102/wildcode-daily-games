/* 267-glasshaven · 核心逻辑（零 DOM 依赖、可被 Node 直接 require 冒烟测试）
 * 设计：玻璃苗圃（治愈向收纳整理）。
 *   - 每关给出散落的绿植与器物（多肉/藤蔓/玻璃瓶/石/灯），托盘散放。
 *   - 玩家唯一动作＝拖动：把每件绿意拖到「类别相符」的玻璃格；摆对即玻璃折射出彩虹 + 连击叠分。
 *   - 摆错（类别不符或格满）自动弹回托盘、不扣分、连击清零，可随时重摆——stop-time 静好、无倒计时。
 *   - 全部摆对 → 整面玻璃折射成虹、浮出一句微诗，进入下一关（类别更多、更密）。
 *   - 全程零惩罚，重置无读条；和谐度总分与最佳分存 localStorage。
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.GameLib = api;
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';

// ---------- 常量与布局 ----------
var W = 400, H = 720;

var CATEGORIES = [
  { key: 'succ',  name: '多肉',   color: '#7bbf6a' },
  { key: 'vine',  name: '藤蔓',   color: '#3fae8f' },
  { key: 'jar',   name: '玻璃瓶', color: '#e8b04b' },
  { key: 'stone', name: '石',     color: '#9aa0a6' },
  { key: 'lamp',  name: '灯',     color: '#f0a35e' }
];

var POEMS = [
  '把绿意摆回原位，心也轻轻归位。',
  '光穿过玻璃，散成一小段彩虹。',
  '不急，慢慢把每件放回该在的地方。',
  '安静地收纳，像把日子重新理顺。',
  '苗圃亮起来时，你也松了口气。',
  '摆好的那一刻，世界刚好合上。',
  '时间停在此刻，只够放好一盆绿。',
  '原来整理，是另一种呼吸。'
];

var STORAGE_KEY = 'glasshaven_best';

// 玻璃柜区域
var CAB_X0 = 40, CAB_X1 = 360, CAB_Y0 = 96, CAB_Y1 = 432;
var SHELF_X0 = 50, SHELF_X1 = 350, SHELF_H = 44;
// 托盘区域：两排、水平可拖动，带左右边界
var TRAY_Y0 = 472, TRAY_Y1 = 706;
var TRAY_VIEW_X0 = 40, TRAY_VIEW_X1 = 360, TRAY_VIEW_W = TRAY_VIEW_X1 - TRAY_VIEW_X0; // 320
var TRAY_ROWS = 2;
var TRAY_CELL_W = 78;                     // 每格宽（含间距），一排约放 4 个
var TRAY_ROW_H = 76;                      // 两排间距
var TRAY_Y_CENTER = (TRAY_Y0 + TRAY_Y1) / 2;
var TRAY_ROW0_Y = TRAY_Y_CENTER - TRAY_ROW_H / 2;
var TRAY_ROW1_Y = TRAY_Y_CENTER + TRAY_ROW_H / 2;
var ITEM_R = 30;

// ---------- 安全存储 ----------
function loadBest() {
  try {
    if (typeof localStorage !== 'undefined') {
      var v = parseInt(localStorage.getItem(STORAGE_KEY) || '0', 10);
      return isNaN(v) ? 0 : v;
    }
  } catch (e) {}
  return 0;
}
function saveBest(v) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, String(v));
  } catch (e) {}
}

// ---------- 关卡生成 ----------
function catCountFor(level) { return Math.min(CATEGORIES.length, 2 + Math.floor((level - 1) / 2)); }
function perCatFor(level)   { return Math.min(4, 2 + Math.floor((level - 1) / 3)); }

function layoutShelves(cats) {
  var n = cats.length;
  var usable = CAB_Y1 - CAB_Y0;
  var step = usable / n;
  var shelves = [];
  for (var i = 0; i < n; i++) {
    var cy = CAB_Y0 + step * i + step / 2;
    shelves.push({
      cat: cats[i].key,
      name: cats[i].name,
      color: cats[i].color,
      cy: cy,
      items: [],
      glow: 0,
      shake: 0
    });
  }
  return shelves;
}

function slotPos(shelf, index, cap) {
  var innerW = (SHELF_X1 - SHELF_X0) - 60;
  var x0 = SHELF_X0 + 30;
  var x = cap <= 1 ? x0 + innerW / 2 : x0 + (innerW * index) / (cap - 1);
  return { x: x, y: shelf.cy };
}

// ---------- 主工厂 ----------
function createGame() {
  var G = {
    W: W, H: H,
    phase: 'menu',          // menu | play | levelclear
    level: 1,
    score: 0,               // 累计和谐度
    combo: 1,
    best: loadBest(),
    perfectStreak: 0,
    shelves: [],
    items: [],
    particles: [],
    poem: '',
    clearT: 0,              // 通关折射动画进度 0..1
    drag: null,             // { id, x, y, fromShelf }
    errorsThisLevel: 0,
    trayScrollX: 0,         // 托盘内容水平滚动偏移（<=0）
    _itemSeq: 0
  };

  function trayContentWidth(total) {
    var cols = Math.ceil(total / TRAY_ROWS);
    return cols * TRAY_CELL_W;
  }

  function trayPos(index, total) {
    var cols = Math.ceil(total / TRAY_ROWS);
    var row = index % TRAY_ROWS;
    var col = Math.floor(index / TRAY_ROWS);
    var contentW = cols * TRAY_CELL_W;
    // 内容不足可视宽度时居中，无需滚动
    var offsetX = contentW < TRAY_VIEW_W ? (TRAY_VIEW_W - contentW) / 2 : 0;
    var x = TRAY_VIEW_X0 + col * TRAY_CELL_W + TRAY_CELL_W / 2 + offsetX;
    var y = row === 0 ? TRAY_ROW0_Y : TRAY_ROW1_Y;
    return { x: x, y: y };
  }

  function clampTrayScroll(x) {
    var cw = trayContentWidth(G.items.length);
    var max = Math.max(0, cw - TRAY_VIEW_W);
    return Math.max(-max, Math.min(0, x));
  }

  function newLevel(level) {
    G.level = level;
    G.combo = 1;
    G.errorsThisLevel = 0;
    G.particles = [];
    G.clearT = 0;
    G.trayScrollX = 0;
    var n = catCountFor(level);
    var per = perCatFor(level);
    var cats = CATEGORIES.slice(0, n);
    G.shelves = layoutShelves(cats);
    // 生成物品
    G.items = [];
    G._itemSeq = 0;
    for (var c = 0; c < cats.length; c++) {
      for (var k = 0; k < per; k++) {
        G.items.push({
          id: ++G._itemSeq,
          cat: cats[c].key,
          placed: false,
          shelf: -1,
          x: 0, y: 0,
          slotIndex: -1,
          bob: Math.random() * Math.PI * 2
        });
      }
    }
    // 打乱托盘顺序
    for (var i = G.items.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = G.items[i]; G.items[i] = G.items[j]; G.items[j] = t;
    }
    for (var m = 0; m < G.items.length; m++) {
      var p = trayPos(m, G.items.length);
      G.items[m].x = p.x; G.items[m].y = p.y;
    }
  }

  function itemsRemaining() {
    var n = 0;
    for (var i = 0; i < G.items.length; i++) if (!G.items[i].placed) n++;
    return n;
  }

  function shelfAt(x, y) {
    for (var i = 0; i < G.shelves.length; i++) {
      var s = G.shelves[i];
      if (y >= s.cy - SHELF_H / 2 && y <= s.cy + SHELF_H / 2 &&
          x >= SHELF_X0 && x <= SHELF_X1) return i;
    }
    return -1;
  }

  function itemAt(x, y) {
    // 从后往前（上方绘制优先）；x 为屏幕逻辑坐标，需减去托盘滚动偏移
    // 注意：已放置物品也可被拖动取出，因此不跳过 placed
    var cx = x - G.trayScrollX;
    for (var i = G.items.length - 1; i >= 0; i--) {
      var it = G.items[i];
      var dx = it.x - cx, dy = it.y - y;
      if (dx * dx + dy * dy <= ITEM_R * ITEM_R) return it;
    }
    return null;
  }

  function spawnDispersion(x, y, baseHue) {
    for (var i = 0; i < 16; i++) {
      var ang = Math.random() * Math.PI * 2;
      var sp = 0.6 + Math.random() * 1.8;
      G.particles.push({
        x: x, y: y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp - 0.3,
        life: 1, decay: 0.018 + Math.random() * 0.02,
        hue: (baseHue + i * 22) % 360,
        size: 2 + Math.random() * 2.5
      });
    }
  }

  // 开始 / 重开
  G.start = function () {
    G.score = 0; G.perfectStreak = 0; G.best = loadBest();
    G.phase = 'play';
    newLevel(1);
  };

  G.nextLevel = function () {
    if (G.phase !== 'levelclear') return;
    G.phase = 'play';
    newLevel(G.level + 1);
  };

  // 拖拽接口（供输入层调用）
  G.beginDrag = function (x, y) {
    if (G.phase !== 'play') return false;
    var it = itemAt(x, y);
    if (!it) return false;
    var fromShelf = it.shelf;
    if (it.placed && fromShelf >= 0) {
      // 从原格取出
      var s = G.shelves[fromShelf];
      var idx = s.items.indexOf(it.id);
      if (idx >= 0) s.items.splice(idx, 1);
      it.placed = false; it.shelf = -1; it.slotIndex = -1;
    }
    G.drag = { id: it.id, x: x, y: y, fromShelf: fromShelf };
    return true;
  };

  G.moveDrag = function (x, y) {
    if (!G.drag) return;
    G.drag.x = x; G.drag.y = y;
    var it = getItem(G.drag.id);
    if (it) { it.x = x; it.y = y; }
  };

  G.endDrag = function (x, y) {
    if (!G.drag) return null;
    var it = getItem(G.drag.id);
    var sid = shelfAt(x, y);
    var res = { ok: false, reason: 'miss' };
    if (it && sid >= 0) {
      var shelf = G.shelves[sid];
      if (shelf.cat !== it.cat) {
        res = { ok: false, reason: 'mismatch', shelf: sid };
        G.errorsThisLevel++;
        G.combo = 1;
        shelf.shake = 1;
      } else if (shelf.items.length >= perCatFor(G.level)) {
        res = { ok: false, reason: 'full', shelf: sid };
        G.combo = 1;
        shelf.shake = 1;
      } else {
        // 放置成功
        var idx = shelf.items.length;
        shelf.items.push(it.id);
        it.placed = true; it.shelf = sid; it.slotIndex = idx;
        var pos = slotPos(shelf, idx, perCatFor(G.level));
        it.x = pos.x; it.y = pos.y;
        var pts = 10 * G.combo;
        G.score += pts;
        G.combo = Math.min(G.combo + 1, 5);
        shelf.glow = 1;
        spawnDispersion(pos.x, pos.y, catHue(it.cat));
        res = { ok: true, points: pts, perfect: G.errorsThisLevel === 0 };
        if (itemsRemaining() === 0) completeLevel();
      }
    }
    if (!res.ok) {
      // 摆错/丢在空处：保持未放置、停在落点，玩家可自由重摆（stop-time 静好、零惩罚）
      if (it) {
        it.placed = false; it.shelf = -1; it.slotIndex = -1;
        // 把落点存为托盘内容坐标，这样滚动时物品会跟着托盘一起移动
        it.x = x - G.trayScrollX;
      }
    }
    G.drag = null;
    return res;
  };

  function completeLevel() {
    G.phase = 'levelclear';
    G.clearT = 0;
    var bonus = 30 * G.level;
    G.score += bonus;
    if (G.errorsThisLevel === 0) { G.score += 50; G.perfectStreak++; }
    else G.perfectStreak = 0;
    G.poem = POEMS[(G.level - 1) % POEMS.length];
    if (G.score > G.best) { G.best = G.score; saveBest(G.best); }
  }

  function getItem(id) {
    for (var i = 0; i < G.items.length; i++) if (G.items[i].id === id) return G.items[i];
    return null;
  }
  function catHue(cat) {
    var map = { succ: 110, vine: 160, jar: 45, stone: 210, lamp: 30 };
    return map[cat] || 120;
  }
  G.catHue = catHue;
  G.getItem = getItem;
  G.shelfAt = shelfAt;
  G.itemAt = itemAt;
  G.itemsRemaining = itemsRemaining;
  G.perCatFor = perCatFor;
  G.clampTrayScroll = clampTrayScroll;
  G.trayContentWidth = function () { return trayContentWidth(G.items.length); };

  // 动画推进（render 每帧调用）
  G.tick = function () {
    // 粒子
    for (var i = G.particles.length - 1; i >= 0; i--) {
      var p = G.particles[i];
      p.x += p.vx; p.y += p.vy; p.vy += 0.02; p.life -= p.decay;
      if (p.life <= 0) G.particles.splice(i, 1);
    }
    // 格发光/抖动衰减
    for (var s = 0; s < G.shelves.length; s++) {
      if (G.shelves[s].glow > 0) G.shelves[s].glow = Math.max(0, G.shelves[s].glow - 0.03);
      if (G.shelves[s].shake > 0) G.shelves[s].shake = Math.max(0, G.shelves[s].shake - 0.06);
    }
    // 通关折射动画
    if (G.phase === 'levelclear') {
      G.clearT = Math.min(1, G.clearT + 0.012);
    }
    // 托盘物品轻微浮动
    for (var k = 0; k < G.items.length; k++) {
      var it = G.items[k];
      if (!it.placed && !(G.drag && G.drag.id === it.id)) it.bob += 0.04;
    }
  };

  return G;
}

return {
  createGame: createGame,
  CATEGORIES: CATEGORIES,
  POEMS: POEMS,
  W: W, H: H,
  TRAY_Y0: TRAY_Y0, TRAY_Y1: TRAY_Y1,
  catCountFor: catCountFor,
  perCatFor: perCatFor
};
});
