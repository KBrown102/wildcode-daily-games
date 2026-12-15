/* ==========================================================================
 * core/logic.js —— 逻辑层 · 推理引擎
 * 纯函数：根据「真相解」（每个 char.isImpostor）评估每条结构化证词。
 *
 * ★ 核心机制：好人说真话、伪人说谎 ★
 *   角色是伪人  ⇔  其证词为假（evalRule 返回 false）
 *   角色是好人  ⇔  其证词为真（evalRule 返回 true）
 *   因此：evalRule 的布尔值直接编码了「该角色是不是伪人」。
 *
 * 零依赖：不读 DOM、不读写状态、不调 UI、不调 Solver。
 * 暴露：window.GT.Logic
 *   - findChar(level, id)
 *   - countImpostorsInRow / countImpostorsInCol
 *   - countImpostorNeighbors / countGoodNeighbors
 *   - evalRule(level, char, rule)         // 单条规则在真相下是否成立
 *   - isTruthful(level, char)             // 该角色在当前真相下是否说真话
 *   - validateLevel(level)                // 整关自洽性 + 伪人总数校验（好人真/伪人说谎）
 * ======================================================================== */
(function(){
  "use strict";
  if(!window.GT) window.GT = {};

  function findChar(level, id){
    return level.characters.find(c => c.id === id);
  }
  function countImpostorsInRow(level, row){
    return level.characters.filter(c => c.row === row && c.isImpostor).length;
  }
  function countImpostorsInCol(level, col){
    return level.characters.filter(c => c.col === col && c.isImpostor).length;
  }
  function _neighbors(level, char){
    return level.characters.filter(c =>
      (Math.abs(c.row - char.row) + Math.abs(c.col - char.col)) === 1);
  }
  function countImpostorNeighbors(level, char){
    return _neighbors(level, char).filter(c => c.isImpostor).length;
  }
  function countGoodNeighbors(level, char){
    return _neighbors(level, char).filter(c => !c.isImpostor).length;
  }

  /**
   * 评估单条规则在「给定真相」下是否成立
   * @returns {boolean}
   */
  function evalRule(level, char, rule){
    if(!rule) return true;
    switch(rule.kind){
      case "rowCount":
        return countImpostorsInRow(level, rule.row) === rule.count;
      case "colCount":
        return countImpostorsInCol(level, rule.col) === rule.count;
      case "adjacent": {
        const n = rule.of === "good" ? countGoodNeighbors(level, char)
                                     : countImpostorNeighbors(level, char);
        return n === rule.count;
      }
      case "vouch": {
        const t = findChar(level, rule.target);
        return !!t && (t.isImpostor === !rule.good);
      }
      case "contradict": {
        const t = findChar(level, rule.target);
        return !!t && (char.isImpostor !== t.isImpostor);
      }
      case "global": {
        const imp = level.characters.filter(c => c.isImpostor).length;
        const good = level.characters.length - imp;
        if(rule.type === "goodMinusImp") return (good - imp) === rule.value;
        if(rule.type === "impTotal")     return imp === rule.value;
        return true;
      }
      default:
        return true;  // 未知规则：不阻塞校验，但启动校验会警告
    }
  }

  /**
   * 该角色在「给定真相」下是否说真话
   * = 其证词（若有）在真相下成立；无证词则视为「未表态」（中性）
   * 供 UI 层标注「此人说真话/说谎」使用。
   */
  function isTruthful(level, char){
    if(!char.testimony || !char.testimony.rule) return null; // 未表态
    return evalRule(level, char, char.testimony.rule);
  }

  /**
   * 整关自洽性校验（核心机制：好人说真、伪人说谎）：
   *   - 伪人总数与 impostorCount 一致
   *   - 好人(isImpostor=false)的证词必须为真
   *   - 伪人(isImpostor=true) 的证词必须为假（说谎）
   * @returns {{ok:boolean, errors:string[]}}
   */
  function validateLevel(level){
    const errors = [];
    const totalImp = level.characters.filter(c => c.isImpostor).length;
    if(totalImp !== level.impostorCount)
      errors.push(`伪人总数(${totalImp}) 与 impostorCount(${level.impostorCount}) 不一致`);
    level.characters.forEach(c => {
      if(!(c.testimony && c.testimony.rule)) return;
      const truth = evalRule(level, c, c.testimony.rule);
      if(c.isImpostor && truth)
        errors.push(`角色 ${c.id}(${c.name}) 是伪人却说了真话（须说谎）：${c.testimony.text}`);
      if(!c.isImpostor && !truth)
        errors.push(`角色 ${c.id}(${c.name}) 是好人却说了假话（须说真）：${c.testimony.text}`);
    });
    return { ok: errors.length === 0, errors };
  }

  GT.Logic = {
    findChar,
    countImpostorsInRow, countImpostorsInCol,
    countImpostorNeighbors, countGoodNeighbors,
    evalRule, isTruthful, validateLevel
  };
})();