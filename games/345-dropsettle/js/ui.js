/*
 * ui.js — DOM HUD / 浮层 / 进度持久化。main 通过 init(callbacks) 接线。
 */
(function (root) {
  "use strict";
  const DS = root.DropSettle;
  const KEY = "dropsettle_v1";
  const NOTES = [
    "落下的，终会停在这里。",
    "不赶，刚刚好就停。",
    "填满不是目的，安静才是。",
    "每一颗都找到了自己的位置。",
    "慢一点，器就满了。",
  ];

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
  }
  function save(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) {} }
  let prog = load();
  if (!prog.stars) prog.stars = {};
  if (!prog.best) prog.best = {};
  if (prog.muted == null) prog.muted = false;

  function $(id) { return document.getElementById(id); }

  const UI = {
    cb: {},
    init: function (callbacks) {
      this.cb = callbacks || {};
      const p = prog;
      // 静音按钮初始态
      $("btnMute").classList.toggle("active", p.muted);
      $("btnMute").textContent = p.muted ? "♪̶" : "♪";

      $("btnStart").onclick = () => { this.cb.start && this.cb.start(); };
      $("btnMenu").onclick = () => { this.showMenu(); };
      $("btnCloseMenu").onclick = () => { this.hideMenu(); this.cb.resume && this.cb.resume(); };
      $("btnReset").onclick = () => { this.cb.reset && this.cb.reset(); };
      $("btnHint").onclick = () => {
        const on = this.cb.toggleHint && this.cb.toggleHint();
        $("btnHint").classList.toggle("active", !!on);
      };
      $("btnMute").onclick = () => {
        p.muted = !p.muted; save(p);
        $("btnMute").classList.toggle("active", p.muted);
        $("btnMute").textContent = p.muted ? "♪̶" : "♪";
        this.cb.setMuted && this.cb.setMuted(p.muted);
      };
      $("btnReplay").onclick = () => { this.hideWin(); this.cb.reset && this.cb.reset(); };
      $("btnNext").onclick = () => { this.hideWin(); this.cb.next && this.cb.next(); };
      $("btnWinMenu").onclick = () => { this.hideWin(); this.showMenu(); };
    },
    isMuted: function () { return prog.muted; },
    unlocked: function (idx) {
      if (idx === 0) return true;
      return (prog.stars[DS.LEVELS[idx - 1].id] || 0) >= 1;
    },
    startLevel: function (idx, game) {
      this.hideAll();
      $("lvlName").textContent = game.level.name;
      $("lvlNum").textContent = "第 " + game.level.id + " 关";
      this.update(game);
    },
    update: function (game) {
      $("dropCount").textContent = game.drops;
      const best = prog.best[game.level.id];
      $("bestCount").textContent = best ? best : "—";
    },
    recordWin: function (game) {
      const id = game.level.id;
      const stars = game.finalStars;
      if (!prog.stars[id] || stars > prog.stars[id]) prog.stars[id] = stars;
      if (!prog.best[id] || game.finalDrops < prog.best[id]) prog.best[id] = game.finalDrops;
      save(prog);
    },
    showWin: function (game) {
      const stars = game.finalStars;
      let s = "";
      for (let i = 0; i < 3; i++) s += i < stars ? "★" : "<span class='off'>★</span>";
      $("winStars").innerHTML = s;
      $("winInfo").innerHTML = "用了 <b>" + game.finalDrops + "</b> 落子　·　参考 " + game.level.needed + "　·　最佳 " + (prog.best[game.level.id] || game.finalDrops);
      $("winNote").textContent = NOTES[game.levelIndex % NOTES.length];
      const isLast = game.levelIndex >= DS.LEVELS.length - 1;
      $("btnNext").textContent = isLast ? "完成" : "下一关";
      $("winScreen").classList.remove("hidden");
    },
    hideWin: function () { $("winScreen").classList.add("hidden"); },
    showMenu: function () {
      const grid = $("levelGrid");
      grid.innerHTML = "";
      DS.LEVELS.forEach((lv, idx) => {
        const cell = document.createElement("div");
        const open = this.unlocked(idx);
        cell.className = "level-cell" + (open ? "" : " locked");
        const st = prog.stars[lv.id] || 0;
        let ss = "";
        for (let i = 0; i < 3; i++) ss += i < st ? "★" : "<span class='off'>★</span>";
        cell.innerHTML = "<div class='lt'>" + lv.id + "</div><div class='ln'>" + lv.name + "</div><div class='ls'>" + (open ? ss : "🔒") + "</div>";
        if (open) cell.onclick = () => { this.hideMenu(); this.cb.selectLevel && this.cb.selectLevel(idx); };
        grid.appendChild(cell);
      });
      $("menuScreen").classList.remove("hidden");
    },
    hideMenu: function () { $("menuScreen").classList.add("hidden"); },
    hideAll: function () {
      $("startScreen").classList.add("hidden");
      $("menuScreen").classList.add("hidden");
      $("winScreen").classList.add("hidden");
    },
    showStart: function () { $("startScreen").classList.remove("hidden"); },
  };
  root.GameUI = UI;
})(typeof window !== "undefined" ? window : globalThis);
