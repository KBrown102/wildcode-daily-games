// ui.js — 选关网格 + 结算页构建（DOM）
(function (root) {
  "use strict";
  function starHTML(n) {
    let s = "";
    for (let i = 0; i < 3; i++) s += '<span class="star ' + (i < n ? "on" : "") + '">★</span>';
    return s;
  }
  function laneGlyph(lanes) {
    return lanes === 1 ? "·" : lanes === 2 ? "··" : "···";
  }
  function buildLevelGrid(el, levels, bestMap, onPick) {
    el.innerHTML = "";
    for (let i = 0; i < levels; i++) {
      const id = i + 1;
      const b = bestMap[id] || { stars: 0, best: 0 };
      const btn = document.createElement("button");
      btn.className = "lvl-btn" + (b.stars > 0 ? " cleared" : "");
      btn.innerHTML =
        '<div class="lvl-no">第 ' + id + ' 单</div>' +
        '<div class="lvl-lanes">' + laneGlyph(((id <= 4) ? 1 : id <= 8 ? 2 : 3)) + '</div>' +
        '<div class="lvl-stars">' + starHTML(b.stars) + '</div>' +
        (b.best ? '<div class="lvl-best">最佳 ' + b.best + '</div>' : '<div class="lvl-best">&nbsp;</div>');
      btn.addEventListener("click", function () { onPick(id); });
      el.appendChild(btn);
    }
  }
  function buildResult(el, data, handlers) {
    el.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.className = "result-card";
    const title = document.createElement("div");
    title.className = "result-title";
    title.textContent = "第 " + data.id + " 单 · 打烊小结";
    const stars = document.createElement("div");
    stars.className = "result-stars";
    stars.innerHTML = starHTML(data.stars);
    const stats = document.createElement("div");
    stats.className = "result-stats";
    stats.innerHTML =
      '<div><b>' + data.score + '</b><span>得分</span></div>' +
      '<div><b>' + Math.round(data.acc * 100) + '%</b><span>准度</span></div>' +
      '<div><b>' + data.maxCombo + '</b><span>最大连击</span></div>';
    const gardenWrap = document.createElement("div");
    gardenWrap.className = "garden-wrap";
    const gc = document.createElement("canvas");
    gc.id = "garden-cv";
    gardenWrap.appendChild(gc);
    const gcap = document.createElement("div");
    gcap.className = "garden-cap";
    gcap.textContent = "本单出品 · 正中 " + data.garden.full + " · 落碗 " + data.garden.bud;
    const bestLine = document.createElement("div");
    bestLine.className = "result-best";
    bestLine.textContent = (data.newBest ? "✿ 新纪录！" : "最佳 " + data.best) + " · 历史 " + data.bestStars + "★";
    const btns = document.createElement("div");
    btns.className = "result-btns";
    const replay = document.createElement("button");
    replay.className = "btn primary"; replay.textContent = "再来一次";
    replay.addEventListener("click", handlers.replay);
    btns.appendChild(replay);
    if (data.hasNext) {
      const next = document.createElement("button");
      next.className = "btn primary"; next.textContent = "下一曲";
      next.addEventListener("click", handlers.next);
      btns.appendChild(next);
    }
    const back = document.createElement("button");
    back.className = "btn ghost"; back.textContent = "选关";
    back.addEventListener("click", handlers.back);
    btns.appendChild(back);

    wrap.appendChild(title); wrap.appendChild(stars); wrap.appendChild(stats);
    wrap.appendChild(gardenWrap); wrap.appendChild(gcap); wrap.appendChild(bestLine); wrap.appendChild(btns);
    el.appendChild(wrap);
    // 画花田
    const dpr = Math.min(window.devicePixelRatio || 1, 2.6);
    const gw = gc.clientWidth || 320, gh = gc.clientHeight || 160;
    gc.width = gw * dpr; gc.height = gh * dpr;
    const ctx = gc.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    root.BBRender.drawGarden(ctx, data.garden, gw, gh, data.lanes || 1);
  }
  root.BBUI = { buildLevelGrid: buildLevelGrid, buildResult: buildResult, starHTML: starHTML };
})(window);
