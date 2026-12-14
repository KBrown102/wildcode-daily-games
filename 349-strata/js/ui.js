// 349-strata · 界面与交互（DOM HUD + 笔刷输入 + 关卡解锁 + 本地存档 + 测试钩子）
(function (global) {
  'use strict';
  var BEST_KEY = 'strata_best_v1';

  function loadBest() {
    try { return JSON.parse(localStorage.getItem(BEST_KEY)) || {}; } catch (e) { return {}; }
  }
  function saveBest(b) { try { localStorage.setItem(BEST_KEY, JSON.stringify(b)); } catch (e) {} }

  function UI(opts) {
    this.game = null; this.render = opts.render; this.audio = opts.audio;
    this.levels = opts.levels; this.L = this.levels.length;
    this.screen = 'start'; this.finished = false; this.levelIdx = 0;
    this.best = loadBest();
    if (this.best.unlocked == null) this.best.unlocked = 0; // 已解锁到的最大索引
    this.best.levels = this.best.levels || {};
    this.pointerDown = false;
  }

  UI.prototype.el = function (id) { return document.getElementById(id); };

  UI.prototype.show = function (name) {
    this.screen = name;
    ['start', 'select', 'result'].forEach(function (n) {
      var e = document.getElementById('scr_' + n); if (e) e.classList.toggle('hidden', n !== name);
    });
    this.el('hud').classList.toggle('hidden', name !== 'play');
  };

  UI.prototype.fitStage = function () {
    var stage = this.el('stage'), game = this.game; if (!stage || !game) return;
    var LW = game.cols * 34 + 40, LH = game.rows * 34 + 40;
    var vw = global.innerWidth, vh = global.innerHeight - 70;
    var s = Math.min(vw / LW, vh / LH, 1.4) * 0.98;
    stage.style.transform = 'scale(' + s + ')';
  };

  UI.prototype.startLevel = function (i) {
    if (i < 0 || i >= this.L) return;
    this.levelIdx = i;
    var cfg = this.levels[i];
    this.game = new global.STRATA.Game(cfg);
    this.render.setGame(this.game);
    this.finished = false; this.pointerDown = false;
    this.show('play'); this.fitStage();
    this.updateHud();
    this.el('lvName').textContent = (i + 1) + ' · ' + cfg.name;
  };

  UI.prototype.updateHud = function () {
    if (!this.game) return;
    var s = this.game.snapshot();
    this.el('prog').style.width = (s.progress * 100).toFixed(1) + '%';
    this.el('progTxt').textContent = Math.round(s.progress * 100) + '%';
    this.el('crackTxt').textContent = '裂 ' + s.cracks;
    this.el('btnMute').textContent = this.audio.muted ? '🔇' : '🔊';
  };

  UI.prototype.doBrush = function (cell) {
    if (!cell || this.finished) return;
    this.game.brushAt(cell.c, cell.r);
    this.audio.brush();
    this.render.addBrushFx(cell.lx, cell.ly);
    this.updateHud();
  };

  UI.prototype.onDown = function (e) {
    this.audio.ensure();
    if (this.screen !== 'play' || this.finished) return;
    var cell = this.render.clientToCell(e.clientX, e.clientY); if (!cell) return;
    this.pointerDown = true; this.game.beginStroke();
    this.doBrush(cell);
  };
  UI.prototype.onMove = function (e) {
    if (this.screen !== 'play') return;
    var cell = this.render.clientToCell(e.clientX, e.clientY);
    this.render.setCursor(cell ? cell.lx : null, cell ? cell.ly : null);
    if (this.pointerDown && cell) this.doBrush(cell);
  };
  UI.prototype.onUp = function () {
    if (this.pointerDown && this.game) { this.game.endStroke(); this.pointerDown = false; }
  };

  UI.prototype.checkWin = function () {
    if (this.finished || !this.game) return;
    if (this.game.isWon()) {
      this.finished = true; this.showResult();
    }
  };

  UI.prototype.showResult = function () {
    var s = this.game.snapshot(), i = this.levelIdx, cfg = this.levels[i];
    var prev = this.best.levels[i] || { stars: 0, cracks: 999 };
    var newStars = s.stars;
    if (newStars > prev.stars || s.cracks < prev.cracks) {
      this.best.levels[i] = { stars: Math.max(prev.stars, newStars), cracks: Math.min(prev.cracks, s.cracks) };
    }
    if (i + 1 > this.best.unlocked && i + 1 < this.L) this.best.unlocked = i + 1;
    saveBest(this.best);
    this.audio.win();
    var stars = '★★★'.slice(0, newStars) + '☆☆☆'.slice(0, 3 - newStars);
    this.el('resStars').textContent = stars;
    this.el('resInfo').textContent = '露出 ' + s.cleared + '/' + s.total + '　·　裂痕 ' + s.cracks + '　·　净得 ' + s.score;
    this.el('resWhisper').textContent = cfg.whisper;
    this.el('resNext').classList.toggle('hidden', i + 1 >= this.L);
    this.show('result');
  };

  UI.prototype.buildSelect = function () {
    var box = this.el('selGrid'); box.innerHTML = '';
    for (var i = 0; i < this.L; i++) {
      (function (self, i) {
        var cfg = self.levels[i], locked = i > self.best.unlocked;
        var b = self.best.levels[i];
        var d = document.createElement('button');
        d.className = 'lvl' + (locked ? ' locked' : '');
        var st = b ? ('★★★'.slice(0, b.stars) || '·') : '·';
        d.innerHTML = '<span class="num">' + (i + 1) + '</span><span class="nm">' + (locked ? '🔒' : cfg.name) + '</span><span class="st">' + (locked ? '' : st) + '</span>';
        if (!locked) d.onclick = function () { self.startLevel(i); };
        box.appendChild(d);
      })(this, i);
    }
  };

  UI.prototype.toSelect = function () { this.buildSelect(); this.show('select'); };

  UI.prototype.bind = function () {
    var self = this, cv = this.render.canvas;
    var down = function (e) { self.onDown(e); if (e.cancelable) e.preventDefault(); };
    var move = function (e) { self.onMove(e); if (self.pointerDown && e.cancelable) e.preventDefault(); };
    var up = function () { self.onUp(); };
    cv.addEventListener('pointerdown', down);
    global.addEventListener('pointermove', move);
    global.addEventListener('pointerup', up);
    global.addEventListener('pointercancel', up);
    global.addEventListener('resize', function () { self.fitStage(); });
    this.el('btnStart').onclick = function () { self.startLevel(Math.min(self.best.unlocked, self.L - 1)); };
    this.el('btnSelect').onclick = function () { self.toSelect(); };
    this.el('btnUndo').onclick = function () { if (self.game && self.game.undo()) { self.finished = false; self.updateHud(); } };
    this.el('btnReset').onclick = function () { if (self.game) { self.game.reset(); self.finished = false; self.updateHud(); } };
    this.el('btnBack').onclick = function () { self.show('start'); };
    this.el('btnMute').onclick = function () { self.audio.setMuted(!self.audio.muted); self.updateHud(); };
    this.el('resReplay').onclick = function () { self.startLevel(self.levelIdx); };
    this.el('resNext').onclick = function () { self.startLevel(Math.min(self.levelIdx + 1, self.L - 1)); };
    this.el('resSelect').onclick = function () { self.toSelect(); };
    this.el('selBack').onclick = function () { self.show('start'); };
  };

  // 测试钩子（供探针 / 真机冒烟）
  UI.prototype.hook = function () {
    var self = this;
    global.__STRATA = {
      startLevel: function (i) { self.startLevel(i); return self.game ? self.game.snapshot() : null; },
      autoSolve: function () { if (self.game) { self.game.solveStrong(); self.checkWin(); } return self.game ? self.game.snapshot() : null; },
      brushCell: function (c, r) { if (self.game && !self.finished) { self.game.beginStroke(); self.game.brushAt(c, r); self.game.endStroke(); self.updateHud(); self.checkWin(); } return self.game ? self.game.snapshot() : null; },
      undo: function () { self.game && self.game.undo(); return self.game ? self.game.snapshot() : null; },
      reset: function () { self.game && self.game.reset(); self.finished = false; return self.game ? self.game.snapshot() : null; },
      state: function () { return self.game ? self.game.snapshot() : null; },
      levelCount: function () { return self.L; },
      screen: function () { return self.screen; },
      best: function () { return self.best; }
    };
  };

  global.STRATAUI = UI;
})(typeof window !== 'undefined' ? window : globalThis);
