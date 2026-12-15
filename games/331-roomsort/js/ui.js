// roomsort · 主控（输入 / HUD / 关卡推进 / 探针钩子）
(function (global) {
  "use strict";
  var R = global.RoomSort, RD = global.RoomRender, RA = global.RoomAudio;
  var LW = R.LOGW, LH = R.LOGH;
  var MAXLV = R.LEVELS.length;

  var canvas, ctx, dpr = 1, scale = 1;
  var G = null, audio = null;
  var drag = null;          // {id, ox, oy}
  var raf = 0, started = false, lastT = 0;
  var best = {};

  function $(id) { return document.getElementById(id); }

  function loadBest() {
    try {
      for (var i = 1; i <= MAXLV; i++) {
        var s = localStorage.getItem("rs_best_" + i);
        best[i] = s ? JSON.parse(s) : null;
      }
    } catch (e) {}
  }
  function saveBest(lv, rec) {
    var b = best[lv];
    if (!b || rec.star > b.star || (rec.star === b.star && rec.mistakes < b.mistakes)) {
      best[lv] = rec;
      try { localStorage.setItem("rs_best_" + lv, JSON.stringify(rec)); } catch (e) {}
    }
  }

  function resize() {
    var wrap = $("stageWrap");
    var cw = wrap.clientWidth, ch = wrap.clientHeight;
    scale = Math.min(cw / LW, ch / LH);
    if (scale <= 0) scale = 1;
    dpr = Math.min(2.6, window.devicePixelRatio || 1);
    canvas.style.width = (LW * scale) + "px";
    canvas.style.height = (LH * scale) + "px";
    canvas.width = Math.round(LW * dpr);
    canvas.height = Math.round(LH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function toLogical(ev) {
    var r = canvas.getBoundingClientRect();
    var px = (ev.clientX - r.left) / (r.width / LW);
    var py = (ev.clientY - r.top) / (r.height / LH);
    return { x: px, y: py };
  }

  function hitItem(x, y) {
    for (var i = G.items.length - 1; i >= 0; i--) {
      var it = G.items[i];
      if (it.placed) continue;
      var dx = x - it.x, dy = y - it.y;
      if (dx * dx + dy * dy <= 30 * 30) return it;
    }
    return null;
  }

  function onDown(ev) {
    if (!G || G.status !== "playing") return;
    audio.ensure();
    var p = toLogical(ev);
    var it = hitItem(p.x, p.y);
    if (it) {
      drag = { id: it.id, ox: it.x - p.x, oy: it.y - p.y };
      G.pick(it.id);
      ev.preventDefault();
    }
  }
  function onMove(ev) {
    if (!drag) return;
    var p = toLogical(ev);
    G.move(drag.id, p.x + drag.ox, p.y + drag.oy);
    ev.preventDefault();
  }
  function onUp(ev) {
    if (!drag) return;
    var p = toLogical(ev);
    var res = G.dropAt(drag.id, p.x + drag.ox, p.y + drag.oy);
    if (res.ok) { audio.correct(G.combo); flash("+" + (10 + G.combo * 2)); }
    else if (res.reason === "wrong") { audio.wrong(); flash("差一点", true); }
    drag = null;
    updateHUD();
    if (G.status === "won") onWin();
    ev.preventDefault();
  }

  var flashEl, flashT = 0;
  function flash(txt, bad) {
    if (!flashEl) return;
    flashEl.textContent = txt;
    flashEl.style.color = bad ? "#b06a4a" : "#5b7a4a";
    flashEl.style.opacity = "1";
    flashEl.style.transform = "translateY(0)";
    flashT = performance.now();
  }

  function updateHUD() {
    $("hudLevel").textContent = "第 " + G.level + " 室";
    $("hudScore").textContent = G.score;
    $("hudCombo").textContent = G.combo > 1 ? ("连击 ×" + G.combo) : "—";
    $("hudMiss").textContent = "错 " + G.mistakes;
    var b = best[G.level];
    $("hudBest").textContent = b ? ("最佳 " + "★".repeat(b.star) + " 错" + b.mistakes) : "最佳 —";
  }

  function startLevel(lv) {
    G = R.createGame(lv, dailySeed());
    drag = null;
    started = true;
    G.startedAt = performance.now();
    hideOverlay();
    resize();
    updateHUD();
  }

  function dailySeed() {
    // 每日挑战：同一天同一组布局，便于比拼
    var d = new Date();
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  }

  function onWin() {
    var time = Math.round((performance.now() - G.startedAt) / 100) / 10;
    var star = G.star();
    var rec = { star: star, mistakes: G.mistakes, time: time };
    saveBest(G.level, rec);
    audio.win();
    // 结算页
    var last = G.level >= MAXLV;
    var html = "";
    html += '<div class="big">第 ' + G.level + ' 室 · 已归位</div>';
    html += '<div class="stars">' + "★".repeat(star) + "☆".repeat(3 - star) + '</div>';
    html += '<div class="sub">错放 ' + G.mistakes + ' 次 · 用时 ' + time + ' 秒 · 得分 ' + G.score + '</div>';
    html += '<div class="row">';
    if (!last) html += '<button class="btn primary" id="ovNext">下一室 →</button>';
    else html += '<div class="sub">八室皆已归位，安心。</div>';
    html += '<button class="btn" id="ovReplay">重玩本室</button>';
    html += '</div>';
    if (last) html += '<button class="btn ghost" id="ovRestart">从头再来</button>';
    showOverlay(html);
    if ($("ovNext")) $("ovNext").onclick = function () { startLevel(G.level + 1); };
    if ($("ovReplay")) $("ovReplay").onclick = function () { startLevel(G.level); };
    if ($("ovRestart")) $("ovRestart").onclick = function () { startLevel(1); };
    updateHUD();
  }

  function showOverlay(html) { var o = $("overlay"); o.innerHTML = html; o.classList.add("show"); }
  function hideOverlay() { $("overlay").classList.remove("show"); }

  function showStart() {
    var html = "";
    html += '<div class="big">归位 · 一隅清</div>';
    html += '<div class="sub">把散落的物件，拖回它本该在的地方。</div>';
    html += '<div class="tips">· 拖动物件到下方同色托盘即归位<br>· 接连归位会累积连击，得分更高<br>· 放错不罚，只是轻轻退回原处<br>· 清空一室，角落的小苗会为你绽放</div>';
    html += '<button class="btn primary" id="ovStart">开始整理</button>';
    showOverlay(html);
    $("ovStart").onclick = function () { audio.ensure(); startLevel(1); };
  }

  function loop(t) {
    raf = requestAnimationFrame(loop);
    if (!G) return;
    // flash 淡出
    if (flashEl && flashT && t - flashT > 600) {
      flashEl.style.opacity = "0"; flashEl.style.transform = "translateY(-8px)";
      flashT = 0;
    }
    RD.draw(ctx, G, LW, LH, t);
  }

  function init() {
    canvas = $("game");
    ctx = canvas.getContext("2d");
    flashEl = $("flash");
    audio = new RA();
    loadBest();
    resize();
    window.addEventListener("resize", resize);
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    $("muteBtn").onclick = function () {
      var m = audio.toggleMute();
      this.textContent = m ? "🔇" : "🔊";
      this.setAttribute("aria-pressed", m ? "true" : "false");
    };
    $("muteBtn").textContent = audio.muted ? "🔇" : "🔊";
    $("muteBtn").setAttribute("aria-pressed", audio.muted ? "true" : "false");
    $("restartBtn").onclick = function () { if (G) startLevel(G.level); };
    showStart();
    loop(0);

    // —— 探针钩子（自动化冒烟用）——
    global.__RS = {
      isReady: true,
      getState: function () {
        return G ? { level: G.level, score: G.score, combo: G.combo, mistakes: G.mistakes, placed: G.placedCount, total: G.total, status: G.status } : null;
      },
      start: function (lv) { startLevel(lv || 1); return global.__RS.getState(); },
      solve: function (mode) {
        if (!G) return null;
        G.autoSolve(mode || "strong");
        updateHUD();
        if (G.status === "won") onWin();
        return global.__RS.getState();
      },
      // 自动演示：逐个把未归位物件拖到正确托盘（真实走 dropAt 路径）
      autoStep: function () {
        if (!G || G.status !== "playing" || drag) return false;
        var it = null;
        for (var i = 0; i < G.items.length; i++) if (!G.items[i].placed) { it = G.items[i]; break; }
        if (!it) return false;
        var L = RD.trayLayout(G);
        var tx = L.pad + it.cat * L.tw + L.tw / 2;
        var ty = L.y + L.h / 2;
        G.dropAt(it.id, tx, ty);
        updateHUD();
        if (G.status === "won") onWin();
        return true;
      }
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})(typeof window !== "undefined" ? window : globalThis);
