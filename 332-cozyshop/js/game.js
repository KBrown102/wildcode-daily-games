// game.js — 《拾物 · 一铺光》纯逻辑层（UMD：Node 可 require 跑冒烟，浏览器可直接用）
// 只管状态与合成规则，不碰 DOM / 音频。AI 对照与可达性校验都靠它。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./data.js'));
  } else {
    root.GameCore = factory(root.GAMEDATA);
  }
})(typeof self !== 'undefined' ? self : this, function (DATA) {
  'use strict';

  function GameCore() {
    this.DATA = DATA;
    this.discovered = {};   // id -> true
    this.combineCount = 0;  // 总合成次数（含无反应的尝试不计入；仅成功合成计入）
    this.best = null;       // 历史最少合成次数通关
    this._initDiscovered();
  }

  GameCore.prototype._initDiscovered = function () {
    var self = this;
    this.discovered = {};
    DATA.baseIds.forEach(function (id) { self.discovered[id] = true; });
  };

  GameCore.prototype.discoveredCount = function () {
    return Object.keys(this.discovered).length;
  };

  GameCore.prototype.isDiscovered = function (id) { return !!this.discovered[id]; };

  GameCore.prototype.isWin = function () {
    return this.discoveredCount() >= DATA.allIds.length;
  };

  // 询问 a+b 能否合成（不修改状态）
  GameCore.prototype.canCombine = function (a, b) {
    return DATA.combine(a, b);
  };

  // 执行一次合成（落点由 UI 决定，这里只更新状态）
  // 返回 { child, isNew }；child 为 null 表示无反应。
  GameCore.prototype.applyCombine = function (a, b) {
    var child = DATA.combine(a, b);
    if (!child) return { child: null, isNew: false };
    this.combineCount++;
    var isNew = !this.discovered[child];
    if (isNew) this.discovered[child] = true;
    if (this.isWin() && (this.best === null || this.combineCount < this.best)) {
      this.best = this.combineCount;
    }
    return { child: child, isNew: isNew };
  };

  GameCore.prototype.resetProgress = function () {
    this._initDiscovered();
    this.combineCount = 0;
    // best 保留（历史最佳）
  };

  // 从头集齐全部（冒烟 / 调试用）：按配方顺序全部合成一次
  GameCore.prototype.solveAll = function () {
    var self = this;
    DATA.recipes.forEach(function (r) { self.applyCombine(r[0], r[1]); });
    return this.discoveredCount();
  };

  // BFS 可达性：从基础元素出发，能合成出哪些（用于校验配方图无断点）
  GameCore.prototype.reachable = function () {
    var known = {};
    DATA.baseIds.forEach(function (id) { known[id] = true; });
    var changed = true;
    while (changed) {
      changed = false;
      DATA.recipes.forEach(function (r) {
        if (known[r[0]] && known[r[1]] && !known[r[2]]) { known[r[2]] = true; changed = true; }
      });
    }
    return known;
  };

  return GameCore;
});
