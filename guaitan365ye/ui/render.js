/* ==========================================================================
 * ui/render.js —— UI 层 · 渲染与界面交互
 * 只读 GT.Data / GT.State / GT.Logic / GT.UI.Avatar / GT.Toast；
 * 不调 GT.Game / GT.Solver（业务流由 main.js 协调）。
 *
 * 暴露：window.GT.UI.Render = {
 *   showScreen, renderMenu, renderHall, renderBattle,
 *   updateHUD, updateModeUI, flashCard,
 *   openTestimony, closeTestimony,
 *   showResult, closeResult,
 *   showHint, openNote, closeNote, saveNote, clearNote
 * }
 * ======================================================================== */
(function(){
  "use strict";
  if(!window.GT) window.GT = {};
  GT.UI = GT.UI || {};

  const $ = sel => document.querySelector(sel);

  // —— 屏幕切换 —— //
  function showScreen(name){
    document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
    document.getElementById("screen-" + name).classList.add("active");
  }

  // —— 菜单 —— //
  function renderMenu(){
    const G = GT.State.G;
    document.getElementById("menuStam").textContent  = "体力 " + G.stam;
    document.getElementById("menuHearts").textContent = "×" + G.maxHearts;
    showScreen("menu");
  }

  // —— 大厅（选关）—— //
  function renderHall(){
    const G = GT.State.G;
    const grid = document.getElementById("nightGrid");
    grid.innerHTML = "";
    GT.Data.LEVELS.forEach((lv, i) => {
      const unlocked = (i + 1) <= G.unlocked;
      const cell = document.createElement("div");
      cell.className = "night-cell" + (unlocked ? "" : " locked");
      cell.innerHTML = unlocked
        ? `<div class="n-num">${lv.id}</div><div class="n-imp">伪人 ${lv.impostorCount}</div>`
        : `<div class="lock">🔒</div><div class="n-imp">未解锁</div>`;
      if(unlocked){
        cell.addEventListener("click", () => GT.Bus.emit("startLevel", { index: i, isDaily: false }));
      }
      grid.appendChild(cell);
    });
    showScreen("hall");
  }

  // —— 对局 —— //
  function renderBattle(){
    const G = GT.State.G;
    const lv = GT.Data.LEVELS[G.levelIndex];
    document.getElementById("bTitle").textContent = (G.isDaily ? "每日挑战 · " : "") + lv.name;
    const grid = document.getElementById("bGrid");
    grid.style.gridTemplateColumns = `repeat(${lv.cols}, 1fr)`;
    grid.innerHTML = "";
    lv.characters.forEach(c => {
      const st = G.resolved[c.id];
      const card = document.createElement("button");
      card.className = "card" + (st === "open" ? " res-open" : st === "clear" ? " res-clear" : "");
      card.dataset.id = c.id;
      let badge = "";
      if(st === "open")  badge = `<div class="badge ok">✓</div>`;
      else if(st === "clear") badge = `<div class="badge no">✕</div>`;
      card.innerHTML = `<div class="avatar">${GT.UI.Avatar.make(c)}</div><div class="name">${c.name}</div>${badge}`;
      card.addEventListener("click", () => GT.Bus.emit("openTestimony", { charId: c.id }));
      grid.appendChild(card);
    });
    updateHUD();
    updateModeUI();
    showScreen("battle");   // 切到对局屏（此前遗漏，导致进入对局时画面停留原地）
  }

  function updateHUD(){
    const G = GT.State.G;
    const lv = GT.Data.LEVELS[G.levelIndex];
    let hearts = "";
    for(let i = 0; i < G.maxHearts; i++)
      hearts += `<span class="h ${i < G.hearts ? "" : "off"}">♥</span>`;
    document.getElementById("bHearts").innerHTML = hearts;
    const total = lv.characters.length;
    const done = Object.keys(G.resolved).length;
    document.getElementById("bProg").style.width = (done / total * 100) + "%";
    const clearedImp = lv.characters.filter(c => c.isImpostor && G.resolved[c.id] === "clear").length;
    document.getElementById("bImp").textContent = (lv.impostorCount - clearedImp);
  }

  function updateModeUI(){
    const G = GT.State.G;
    const btn = document.getElementById("toolMode");
    btn.classList.toggle("mode-open",  G.mode === "open");
    btn.classList.toggle("mode-clear", G.mode === "clear");
    document.getElementById("modeIco").textContent = G.mode === "open" ? "🚪" : "⛓";
    document.getElementById("modeTxt").textContent = G.mode === "open" ? "开门" : "清除";
  }

  function flashCard(charId){
    const card = document.querySelector(`.card[data-id="${charId}"]`);
    if(!card) return;
    card.classList.add("flash-bad");
    setTimeout(() => card.classList.remove("flash-bad"), 460);
  }

  // —— 名字解析：数据层用 {{id}} 占位，UI 层解析成卡面名字 —— //
  // 与 rule.target 共用同一套 id，作者永不手写名字，杜绝「台词写 D、卡面叫阿福」的错位
  function resolveNames(text, level){
    if(!text) return text;
    const map = {};
    level.characters.forEach(c => { map[c.id] = c.name; });
    return String(text).replace(/\{\{(\w+)\}\}/g, (m, id) => (id in map ? map[id] : m));
  }

  // —— 证词弹窗 —— //
  function openTestimony(charId){
    const G = GT.State.G;
    const lv = GT.Data.LEVELS[G.levelIndex];
    const c  = GT.Logic.findChar(lv, charId);
    if(!c) return;
    if(G.resolved[charId]){
      GT.Toast.show(G.resolved[charId] === "open" ? "此人已开门放行" : "此人已被抓走清除");
      return;
    }
    G._curTestimonyCharId = charId;
    document.getElementById("tAvatar").innerHTML = GT.UI.Avatar.make(c);
    document.getElementById("tName").textContent  = c.name;
    document.getElementById("tText").textContent  = "“" + resolveNames(c.testimony.text, lv) + "”";
    document.getElementById("tOpen").classList.toggle("primary",  G.mode === "open");
    document.getElementById("tClear").classList.toggle("primary", G.mode === "clear");
    document.getElementById("maskTestimony").classList.add("active");
  }
  function closeTestimony(){
    document.getElementById("maskTestimony").classList.remove("active");
    GT.State.G._curTestimonyCharId = null;
  }

  // —— 通关 / 失败弹窗 —— //
  function showResult(win){
    const G = GT.State.G;
    const lv = GT.Data.LEVELS[G.levelIndex];
    const modal = document.getElementById("resultModal");
    modal.className = "paper modal " + (win ? "win" : "lose");
    if(win){
      const last = G.levelIndex >= GT.Data.LEVELS.length - 1;
      document.getElementById("rTitle").textContent =
        (G.isDaily ? "每日挑战通关！" : "第" + lv.id + "夜 · 通关！");
      document.getElementById("rDesc").textContent = G.isDaily
        ? "今夜边境安宁，你揪出了所有伪人。"
        : (last ? "全部夜班结束，边境恢复了平静。" : "所有好人已放行，伪人尽数清除。");
      document.getElementById("rNext").style.display = (G.isDaily || last) ? "none" : "";
      document.getElementById("rNext").textContent = "下 一 夜 ›";
    } else {
      document.getElementById("rTitle").textContent = "本夜失守…";
      document.getElementById("rDesc").textContent  = "爱心耗尽，伪人混入了站内。";
      document.getElementById("rNext").style.display = "none";
    }
    document.getElementById("maskResult").classList.add("active");
  }
  function closeResult(){
    document.getElementById("maskResult").classList.remove("active");
  }

  // —— 提示（按关给线索）—— //
  function showHint(){
    const G = GT.State.G;
    const lv = GT.Data.LEVELS[G.levelIndex];
    if(G.hintsShown >= lv.hints.length){
      GT.Toast.show("线索已用尽，相信自己的推理 🕯️");
      return;
    }
    const h = lv.hints[G.hintsShown++];
    GT.Toast.show(`<span class="hint-tag">线索 ${G.hintsShown}</span>${resolveNames(h, lv)}`, 4200);
  }

  // —— 便签 —— //
  function openNote(){
    document.getElementById("notes").value = GT.State.G.notes;
    document.getElementById("maskNote").classList.add("active");
  }
  function closeNote(){
    document.getElementById("maskNote").classList.remove("active");
  }
  function saveNote(){
    GT.State.G.notes = document.getElementById("notes").value;
    GT.State.persistNotes();
    GT.Toast.show("便签已保存");
  }
  function clearNote(){
    document.getElementById("notes").value = "";
    GT.State.G.notes = "";
    GT.State.persistNotes();
    GT.Toast.show("便签已清空");
  }

  GT.UI.Render = {
    showScreen, renderMenu, renderHall, renderBattle,
    updateHUD, updateModeUI, flashCard,
    openTestimony, closeTestimony,
    showResult, closeResult,
    showHint, openNote, closeNote, saveNote, clearNote
  };
})();