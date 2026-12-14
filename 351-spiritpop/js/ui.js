/* 351-spiritpop · UI 层（DOM HUD / 开始 / 结算 / 图鉴持久化，零依赖） */
(function (root) {
  "use strict";
  const G = root.Game351;
  const CODEX_KEY = "sp351_codex";
  const BEST_KEY = "sp351_best";

  const $ = (id) => document.getElementById(id);
  const UI = { codex: [] };

  UI.loadCodex = function () {
    try { UI.codex = (localStorage.getItem(CODEX_KEY) || "").split(",").filter(Boolean); }
    catch (e) { UI.codex = []; }
    return UI.codex;
  };
  UI.addCodex = function (id) {
    if (UI.codex.indexOf(id) < 0) { UI.codex.push(id); try { localStorage.setItem(CODEX_KEY, UI.codex.join(",")); } catch (e) {} }
  };
  UI.loadBest = function () { try { return parseInt(localStorage.getItem(BEST_KEY) || "0", 10) || 0; } catch (e) { return 0; } };
  UI.saveBest = function (v) { try { localStorage.setItem(BEST_KEY, String(v)); } catch (e) {} };

  UI.showStart = function () { $("startScreen").classList.remove("hidden"); };
  UI.hideStart = function () { $("startScreen").classList.add("hidden"); };
  UI.showHud = function () { $("hud").classList.remove("hidden"); };
  UI.hideHud = function () { $("hud").classList.add("hidden"); };

  UI.updateHud = function (game) {
    const s = game.st;
    $("hudWave").textContent = s.wave + "/" + s.maxWave;
    $("hudScore").textContent = s.score;
    $("hudCombo").textContent = s.combo;
    $("hudCodex").textContent = UI.codex.length + "/" + G.SPECIES.length;
    $("hudBest").textContent = Math.max(s.best, UI.loadBest());
    // 弹丸 pips
    const wrap = $("hudAmmo"); wrap.innerHTML = "";
    for (let i = 0; i < s.maxAmmo; i++) {
      const d = document.createElement("span");
      d.className = "pip" + (i < s.ammo ? " on" : "");
      wrap.appendChild(d);
    }
    const wt = Math.max(0, Math.min(1, s.waveTime / (G.WAVES[s.wave - 1] ? G.WAVES[s.wave - 1].time : 1)));
    $("waveTimeBar").style.width = (wt * 100) + "%";
  };

  UI.showWaveBanner = function (n, total) {
    const b = $("waveBanner");
    b.textContent = "第 " + n + " 波 / " + total;
    b.classList.remove("hidden");
    b.style.animation = "none"; void b.offsetWidth; b.style.animation = "";
    setTimeout(() => b.classList.add("hidden"), 1100);
  };

  UI.showResults = function (game, onReplay) {
    const r = game.st.result;
    $("resScore").textContent = r.score;
    $("resCollected").textContent = r.collected + "/" + r.available;
    $("resCombo").textContent = r.comboPeak;
    const best = Math.max(r.best, UI.loadBest());
    $("resBest").textContent = best;
    // 星
    const st = $("resStars"); st.innerHTML = "";
    for (let i = 0; i < 3; i++) {
      const s = document.createElement("span");
      s.textContent = "★"; if (i < r.stars) s.className = "lit";
      st.appendChild(s);
    }
    // 结算文案
    let note = "";
    if (r.ratio >= 0.9) note = "这一筐，满了。灵体们排着队，愿意再被你接一次。";
    else if (r.ratio >= 0.6) note = "收得不少，还有几只藏在角落看你——下次它们就肯出来了。";
    else note = "慢慢来。它们不急，你也不急。";
    if (r.newCount === G.SPECIES.length) note += " 图鉴已集齐。";
    $("resNote").textContent = note;
    // 图鉴网格（持久）
    const grid = $("codexGrid"); grid.innerHTML = "";
    G.SPECIES.forEach((sp) => {
      const cell = document.createElement("div");
      const found = UI.codex.indexOf(sp.id) >= 0;
      cell.className = "codex-cell" + (found ? " found" : "");
      const dot = document.createElement("div");
      dot.className = "codex-dot";
      dot.style.background = sp.color; dot.style.boxShadow = found ? "0 0 10px " + sp.glow : "none";
      const nm = document.createElement("div");
      nm.className = "codex-name"; nm.textContent = found ? sp.name : "？";
      cell.appendChild(dot); cell.appendChild(nm);
      if (found) cell.title = sp.note;
      grid.appendChild(cell);
    });
    $("resultScreen").classList.remove("hidden");
    $("replayBtn").onclick = () => { $("resultScreen").classList.add("hidden"); onReplay(); };
  };

  UI.hideResults = function () { $("resultScreen").classList.add("hidden"); };

  UI.syncMute = function (muted) {
    const b = $("muteBtn");
    b.textContent = muted ? "♪̸" : "♪";
    b.setAttribute("aria-pressed", muted ? "true" : "false");
  };

  root.GameUI = UI;
})(typeof self !== "undefined" ? self : this);
