/*
 * 340-marblestar · UI 层（DOM HUD + 浮层）
 * 负责顶栏分数/静音、发射次数指示、过关/失败/选关浮层、最佳成绩持久化、三星彩蛋诗句。
 */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) module.exports = factory();
  else (typeof self !== "undefined" ? self : this).UI = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var BEST_KEY = "marblestar_best_v1";

  function loadBest() {
    try { return JSON.parse(localStorage.getItem(BEST_KEY) || "{}"); } catch (e) { return {}; }
  }
  function saveBest(obj) {
    try { localStorage.setItem(BEST_KEY, JSON.stringify(obj)); } catch (e) {}
  }

  var POEM = "你弹出的不是星，是夜里不肯睡的那点亮。";

  function UI(ctrl) {
    this.ctrl = ctrl;
    this.el = {
      name: document.getElementById("levelName"),
      tag: document.getElementById("levelTag"),
      score: document.getElementById("score"),
      pips: document.getElementById("pips"),
      hint: document.getElementById("hint"),
      mute: document.getElementById("mute"),
      overlay: document.getElementById("overlay"),
      best: document.getElementById("bestLine")
    };
    var self = this;
    this.el.mute.addEventListener("click", function () { self.ctrl.onToggleMute(); });
  }

  UI.prototype.setMute = function (m) {
    this.el.mute.textContent = m ? "🔇" : "♪";
    this.el.mute.setAttribute("aria-pressed", m ? "true" : "false");
  };

  UI.prototype.updateHUD = function (game) {
    this.el.name.textContent = "弹星 · 一跃河";
    this.el.tag.textContent = "第 " + (game.levelIndex + 1) + " / " + game.constructor.LEVELS.length + " 关";
    this.el.score.textContent = game.score;
    var html = "";
    for (var i = 0; i < game.level.budget; i++) {
      html += '<i class="' + (i < game.launchesLeft ? "on" : "off") + '"></i>';
    }
    this.el.pips.innerHTML = html;
  };

  UI.prototype.flashHint = function (txt) { this.el.hint.textContent = txt; };

  UI.prototype.recordBest = function (game) {
    var best = loadBest();
    var key = String(game.levelIndex);
    var prev = best[key];
    var improved = !prev || game.stars > prev.stars || (game.stars === prev.stars && game.launchesUsed() < prev.launches);
    if (improved) {
      best[key] = { stars: game.stars, launches: game.launchesUsed(), score: game.score };
      saveBest(best);
    }
    return { best: best[key], improved: improved };
  };

  UI.prototype.hide = function () { this.el.overlay.className = "hidden"; };

  UI.prototype.showWin = function (game) {
    var rec = this.recordBest(game);
    var stars = "★★★".slice(0, game.stars) + "☆☆☆".slice(0, 3 - game.stars);
    var poem = game.stars >= 3 ? ('<p class="poem">' + POEM + "</p>") : "";
    var isLast = game.levelIndex >= game.constructor.LEVELS.length - 1;
    this.el.overlay.className = "show win";
    this.el.overlay.innerHTML =
      '<div class="card">' +
      '<div class="big">星河点亮</div>' +
      '<div class="stars">' + stars + "</div>" +
      '<div class="stat">用了 ' + game.launchesUsed() + " 发 · 得分 " + game.score + "</div>" +
      '<div class="stat small">最佳：' + rec.best.launches + " 发 / " + rec.best.stars + "★" + (rec.improved ? " · 新纪录！" : "") + "</div>" +
      poem +
      '<div class="btns">' +
      '<button data-act="restart">重玩</button>' +
      (isLast ? '<button data-act="select">选关</button>' : '<button class="primary" data-act="next">下一关</button>') +
      '<button data-act="select">关卡</button>' +
      "</div></div>";
    this._bind();
  };

  UI.prototype.showLose = function (game) {
    this.el.overlay.className = "show lose";
    this.el.overlay.innerHTML =
      '<div class="card">' +
      '<div class="big">还差几颗</div>' +
      '<div class="stat">收集 ' + game.collected + " / " + game.N + " · 发射次数用尽</div>" +
      '<div class="stat small">没关系，再来一次就好</div>' +
      '<div class="btns">' +
      '<button class="primary" data-act="restart">再来一次</button>' +
      '<button data-act="select">关卡</button>' +
      "</div></div>";
    this._bind();
  };

  UI.prototype.showSelect = function (game) {
    var best = loadBest();
    var html = '<div class="card wide"><div class="big">选择关卡</div><div class="grid">';
    for (var i = 0; i < game.constructor.LEVELS.length; i++) {
      var b = best[String(i)];
      var st = b ? ("★".repeat(b.stars) + "☆".repeat(3 - b.stars)) : "☆☆☆";
      html += '<button class="lv" data-act="pick" data-i="' + i + '"><b>' + (i + 1) + "</b><span>" + st + "</span></button>";
    }
    html += "</div><div class=\"btns\"><button data-act=\"close\">返回</button></div></div>";
    this.el.overlay.className = "show select";
    this.el.overlay.innerHTML = html;
    this._bind();
  };

  UI.prototype._bind = function () {
    var self = this, ov = this.el.overlay;
    var btns = ov.querySelectorAll("button[data-act]");
    for (var i = 0; i < btns.length; i++) {
      (function (btn) {
        btn.addEventListener("click", function () {
          var act = btn.getAttribute("data-act");
          if (act === "restart") self.ctrl.onRestart();
          else if (act === "next") self.ctrl.onNext();
          else if (act === "select") self.ctrl.onOpenSelect();
          else if (act === "close") self.ctrl.onCloseSelect();
          else if (act === "pick") self.ctrl.onPick(parseInt(btn.getAttribute("data-i"), 10));
        });
      })(btns[i]);
    }
  };

  return UI;
});
