/* ==========================================================================
 * main.js —— 入口装配
 * 极简事件总线 + 业务控制流粘合层。
 * 不持有业务规则，只把 UI 事件转译为对 Logic / Game / State 的调用，
 * 再让 UI.Render 反映结果。
 *
 * 启动时执行：自洽校验 + 唯一解求解（输出到浏览器控制台）。
 *
 * 暴露：window.GT.Bus = { on, emit }
 * ======================================================================== */
(function(){
  "use strict";
  if(!window.GT) window.GT = {};

  // —— 极简事件总线（UI → 控制器解耦）——
  const _listeners = {};
  const Bus = {
    on(evt, fn){ (_listeners[evt] = _listeners[evt] || []).push(fn); },
    emit(evt, payload){
      (_listeners[evt] || []).forEach(fn => {
        try { fn(payload); } catch(e){ console.error("[Bus] handler error:", evt, e); }
      });
    }
  };
  GT.Bus = Bus;

  // —— 控制器：UI 事件 → Logic / Game / State 调用 —— //

  Bus.on("startLevel", ({ index, isDaily }) => {
    const lv = GT.Data.LEVELS[index];
    GT.State.resetLevel(index, isDaily);
    GT.Game.initLevelLife(lv, GT.State);
    GT.UI.Render.renderBattle();
  });

  Bus.on("openTestimony", ({ charId }) => {
    GT.UI.Render.openTestimony(charId);
  });

  // 证词弹窗里点「开门 / 清除」：调用游戏逻辑，再让 UI 反映
  function doAction(action){
    const G = GT.State.G;
    const charId = G._curTestimonyCharId;
    if(!charId) return;
    const r = GT.Game.applyAction(charId, action, GT.Logic, GT.State);
    if(r.reason === "correct"){
      GT.Audio.beep(action === "open" ? 660 : 520, 0.12, "triangle");
      GT.UI.Render.closeTestimony();
      GT.UI.Render.renderBattle();
      if(GT.Game.checkWin(GT.Logic, GT.State)){
        GT.Audio.beep(880, 0.18, "triangle");
        setTimeout(() => GT.Audio.beep(1175, 0.22, "triangle"), 140);
        setTimeout(() => GT.UI.Render.showResult(true), 220);
      }
    } else if(r.reason === "wrong"){
      GT.Audio.beep(160, 0.25, "sawtooth");
      GT.UI.Render.flashCard(charId);
      GT.UI.Render.updateHUD();
      if(GT.Game.isFailed(GT.State)){
        GT.UI.Render.closeTestimony();
        GT.Audio.beep(120, 0.5, "sawtooth");
        setTimeout(() => GT.UI.Render.showResult(false), 220);
      }
    } else if(r.reason === "already"){
      GT.UI.Render.closeTestimony();
    }
  }

  function bind(){
    // 主菜单
    document.getElementById("btnStart").addEventListener("click", () => GT.UI.Render.renderHall());
    document.getElementById("btnDaily").addEventListener("click", () => {
      const day = Math.floor(Date.now() / 86400000) % GT.Data.LEVELS.length;
      const lv = GT.Data.LEVELS[day];
      GT.State.resetLevel(day, true);
      GT.Game.initLevelLife(lv, GT.State);
      GT.UI.Render.renderBattle();
    });
    document.getElementById("hallBack").addEventListener("click", () => GT.UI.Render.renderMenu());

    // 底部工具
    document.getElementById("toolHint").addEventListener("click", () => GT.UI.Render.showHint());
    document.getElementById("toolNote").addEventListener("click", () => GT.UI.Render.openNote());
    document.getElementById("toolMode").addEventListener("click", () => {
      GT.State.G.mode = (GT.State.G.mode === "open") ? "clear" : "open";
      GT.UI.Render.updateModeUI();
    });

    // 证词弹窗
    document.getElementById("tOpen") .addEventListener("click", () => doAction("open"));
    document.getElementById("tClear").addEventListener("click", () => doAction("clear"));
    document.getElementById("tClose").addEventListener("click", () => GT.UI.Render.closeTestimony());

    // 结果弹窗
    document.getElementById("rNext").addEventListener("click", () => {
      GT.UI.Render.closeResult();
      Bus.emit("startLevel", { index: Math.min(GT.State.G.levelIndex + 1, GT.Data.LEVELS.length - 1), isDaily: false });
    });
    document.getElementById("rHall").addEventListener("click", () => {
      GT.UI.Render.closeResult();
      GT.UI.Render.renderHall();
    });

    // 设置
    document.getElementById("btnSettings").addEventListener("click",
      () => document.getElementById("maskSettings").classList.add("active"));
    document.getElementById("setClose").addEventListener("click",
      () => document.getElementById("maskSettings").classList.remove("active"));
    document.getElementById("swSound").addEventListener("click", e => {
      GT.State.G.sound = !GT.State.G.sound;
      e.currentTarget.classList.toggle("on", GT.State.G.sound);
    });
    document.getElementById("swPaper").addEventListener("click", e => {
      GT.State.G.paper = !GT.State.G.paper;
      e.currentTarget.classList.toggle("on", GT.State.G.paper);
      document.querySelectorAll(".paper").forEach(p =>
        p.style.filter = GT.State.G.paper ? "" : "saturate(1.2) brightness(1.05)");
    });

    // 便签
    document.getElementById("noteSave") .addEventListener("click", () => GT.UI.Render.saveNote());
    document.getElementById("noteClear").addEventListener("click", () => GT.UI.Render.clearNote());
    document.getElementById("noteClose").addEventListener("click", () => GT.UI.Render.closeNote());

    // 遮罩点击关闭
    document.getElementById("maskNote")    .addEventListener("click", e => { if(e.target.id === "maskNote")    GT.UI.Render.closeNote(); });
    document.getElementById("maskSettings").addEventListener("click", e => { if(e.target.id === "maskSettings") document.getElementById("maskSettings").classList.remove("active"); });

    // 键盘快捷：空格切模式 / Esc 关弹窗
    window.addEventListener("keydown", e => {
      if(e.key === " "){
        e.preventDefault();
        GT.State.G.mode = (GT.State.G.mode === "open") ? "clear" : "open";
        GT.UI.Render.updateModeUI();
      }
      if(e.key === "Escape"){
        GT.UI.Render.closeTestimony();
        GT.UI.Render.closeResult();
      }
    });
  }

  // —— 启动：自洽校验 + 唯一解求解（控制台输出）——
  (function bootCheck(){
    console.groupCollapsed("🕯️ 怪谈365夜 · 关卡自洽 + 唯一解校验");
    GT.Data.LEVELS.forEach(lv => {
      const v = GT.Logic.validateLevel(lv);
      const s = GT.Solver.solveLevel(lv, GT.Logic);
      const tag = s.unique
        ? "✅ 唯一解"
        : (s.count === 0 ? "❌ 无解（设计有误）" : `⚠️ 多解（${s.count} 种）`);
      console.log(`${lv.name}: 自洽=${v.ok ? "✓" : "✗"}  唯一性=${tag}`);
      if(!v.ok) console.warn("  自洽问题：", v.errors);
    });
    console.groupEnd();
  })();

  bind();
  GT.UI.Render.renderMenu();
})();