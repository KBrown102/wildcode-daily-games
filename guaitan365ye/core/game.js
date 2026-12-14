/* ==========================================================================
 * core/game.js —— 控制层 · 游戏流（判定 / 胜负 / 解锁）
 * 协调 Logic 与 State，但不读 DOM、不调 UI / Solver。
 *
 * 暴露：window.GT.Game
 *   - applyAction(charId, action, Logic, State)
 *   - initLevelLife(level, State)
 *   - checkWin(Logic, State)
 *   - isFailed(State)
 *   - currentLevel(State)         —— 取当前关卡对象（封装 _currentLevel）
 * ======================================================================== */
(function(){
  "use strict";
  if(!window.GT) window.GT = {};

  function currentLevel(State){
    if(!window.GT || !window.GT.Data) return null;
    const lv = window.GT.Data.LEVELS[State.G.levelIndex];
    return lv || null;
  }

  /** 关卡开始时按关卡字段初始化生命值（在 resetLevel 之后调用） */
  function initLevelLife(level, State){
    State.G.maxHearts = level.life || 3;
    State.G.hearts = State.G.maxHearts;
  }

  /**
   * 应用一次动作（开门 / 清除）
   * @returns {{ok:boolean, reason:'correct'|'wrong'|'already', action:string, charId:string}}
   */
  function applyAction(charId, action, Logic, State){
    const G = State.G;
    const lv = currentLevel(State);
    if(!lv) return { ok:false, reason:'wrong', action, charId };
    const c = Logic.findChar(lv, charId);
    if(!c) return { ok:false, reason:'wrong', action, charId };
    if(G.resolved[charId]) return { ok:false, reason:'already', action, charId };

    const isImp = c.isImpostor;
    const correct = (action === 'open') ? !isImp : isImp;
    if(correct){
      G.resolved[charId] = action;
      return { ok:true, reason:'correct', action, charId };
    }
    G.hearts--;
    return { ok:false, reason:'wrong', action, charId };
  }

  /** 通关判定：所有好人开门 + 所有伪人清除 + 清除数 = 伪人总数 */
  function checkWin(Logic, State){
    const G = State.G;
    const lv = currentLevel(State);
    if(!lv) return false;
    const allGoodOpen = lv.characters.filter(c => !c.isImpostor).every(c => G.resolved[c.id] === 'open');
    const allImpClear = lv.characters.filter(c =>  c.isImpostor).every(c => G.resolved[c.id] === 'clear');
    const impMatch   = lv.characters.filter(c =>  c.isImpostor && G.resolved[c.id] === 'clear').length === lv.impostorCount;
    if(!(allGoodOpen && allImpClear && impMatch)) return false;

    // 解锁下一关（非每日挑战 + 未到终点 + 当前已是最高解锁关）
    if(!G.isDaily && G.levelIndex + 1 >= G.unlocked && G.levelIndex + 1 < window.GT.Data.LEVELS.length){
      G.unlocked = G.levelIndex + 2;
      State.persistUnlocked();
    }
    return true;
  }

  function isFailed(State){
    return State.G.hearts <= 0;
  }

  GT.Game = { currentLevel, initLevelLife, applyAction, checkWin, isFailed };
})();