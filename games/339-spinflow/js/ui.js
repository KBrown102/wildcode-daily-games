/*
 * ui.js — DOM HUD 层（界面是「排」出来的用 DOM，不是用 Canvas 画表格）。
 * 负责：关卡名/步数/提示数显示、静音、重开、关卡选择网格、通关结算卡。
 */
(function (global) {
  'use strict';

  function UI(handlers) {
    this.h = handlers || {};
    this.el = {
      title: document.getElementById('lvlTitle'),
      moves: document.getElementById('moves'),
      par: document.getElementById('par'),
      hints: document.getElementById('hints'),
      best: document.getElementById('best'),
      muteBtn: document.getElementById('muteBtn'),
      hintBtn: document.getElementById('hintBtn'),
      restartBtn: document.getElementById('restartBtn'),
      levelsWrap: document.getElementById('levelsWrap'),
      levelGrid: document.getElementById('levelGrid'),
      win: document.getElementById('win'),
      winStars: document.getElementById('winStars'),
      winQuote: document.getElementById('winQuote'),
      winInfo: document.getElementById('winInfo'),
      winNext: document.getElementById('winNext'),
      winRetry: document.getElementById('winRetry'),
      winLevels: document.getElementById('winLevels')
    };
    var self = this;
    this.el.muteBtn.addEventListener('click', function () { self.h.onMute && self.h.onMute(); });
    this.el.hintBtn.addEventListener('click', function () { self.h.onHint && self.h.onHint(); });
    this.el.restartBtn.addEventListener('click', function () { self.h.onRestart && self.h.onRestart(); });
    this.el.winNext.addEventListener('click', function () { self.h.onNext && self.h.onNext(); });
    this.el.winRetry.addEventListener('click', function () { self.h.onRetry && self.h.onRetry(); });
    this.el.winLevels.addEventListener('click', function () { self.openLevels(); });
  }

  UI.prototype.setLevel = function (idx, title) {
    this.el.title.textContent = '第 ' + (idx + 1) + ' 关 · ' + title;
  };
  UI.prototype.setHUD = function (g) {
    this.el.moves.textContent = g.moves;
    this.el.par.textContent = g.par;
    this.el.hints.textContent = g.hintsLeft;
    this.el.hintBtn.disabled = g.hintsLeft <= 0 || g.won;
    this.el.best.textContent = g._bestText || '—';
  };
  UI.prototype.setMute = function (m) {
    this.el.muteBtn.textContent = m ? '🔇 静音' : '🔊 声音';
    this.el.muteBtn.setAttribute('aria-pressed', m ? 'true' : 'false');
  };

  UI.prototype.buildLevels = function (total, bestMap, current) {
    var grid = this.el.levelGrid;
    grid.innerHTML = '';
    for (var i = 0; i < total; i++) {
      var b = bestMap[i];
      var btn = document.createElement('button');
      btn.className = 'lvlCell' + (i === current ? ' cur' : '') + (b ? ' done' : '');
      var stars = b ? '★'.repeat(b.stars) + '☆'.repeat(3 - b.stars) : '';
      btn.innerHTML = '<span class="n">' + (i + 1) + '</span><span class="s">' + stars + '</span>';
      (function (idx) { btn.addEventListener('click', function () { }); btn.onclick = function () { /* set by main via data */ }; })(i);
      btn.dataset.idx = i;
      grid.appendChild(btn);
    }
  };
  UI.prototype.bindLevelPick = function (fn) {
    var grid = this.el.levelGrid;
    var self = this;
    grid.addEventListener('click', function (e) {
      var cell = e.target.closest('.lvlCell');
      if (cell) fn(parseInt(cell.dataset.idx, 10));
    });
  };
  UI.prototype.openLevels = function () { this.el.levelsWrap.classList.add('show'); };
  UI.prototype.closeLevels = function () { this.el.levelsWrap.classList.remove('show'); };

  UI.prototype.showWin = function (info) {
    var st = '';
    for (var i = 0; i < 3; i++) st += (i < info.stars ? '★' : '☆');
    this.el.winStars.textContent = st;
    this.el.winQuote.textContent = '「' + info.quote + '」';
    this.el.winInfo.innerHTML = '用时步数 <b>' + info.moves + '</b> · 标准 <b>' + info.par + '</b> · 最佳 <b>' + info.bestText + '</b>';
    this.el.winNext.style.display = info.hasNext ? '' : 'none';
    this.el.win.classList.add('show');
  };
  UI.prototype.hideWin = function () { this.el.win.classList.remove('show'); };

  global.GameUI339 = UI;
})(typeof self !== 'undefined' ? self : this);
