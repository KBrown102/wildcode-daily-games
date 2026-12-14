/* ==========================================================================
 * core/solver.js —— 逻辑层 · 唯一解求解器
 * 枚举「选 impostorCount 个角色当伪人」的全部组合，
 * 对每种分配验证：好人(isImpostor=false)的证词为真、伪人(isImpostor=true)的证词为假。
 * 返回可行解列表 + 唯一性结论。
 *
 * 依赖反转：Logic 通过参数注入；不直接引用 window.GT.Logic，
 * 保证 Solver 可独立测试 / 替换为更高级的搜索算法。
 *
 * 暴露：window.GT.Solver.solveLevel(level, Logic)
 *   -> { count, unique, solutions: [{impostors:string[]}] }
 * ======================================================================== */
(function(){
  "use strict";
  if(!window.GT) window.GT = {};

  /**
   * @param {object} level - 关卡数据
   * @param {object} Logic - 推理引擎（需含 evalRule(level, char, rule)）
   * @returns {{count:number, unique:boolean, solutions:Array<{impostors:string[]}>}}
   */
  function solveLevel(level, Logic){
    const chars = level.characters;
    const n = chars.length;
    const K = level.impostorCount;
    const solutions = [];

    // 递归生成所有 C(n, K) 组合（索引集合）
    function combos(start, picked){
      if(picked.length === K){
        const set = new Set(picked);
        // 构造一份虚拟关卡：覆盖 isImpostor
        const vLevel = {
          ...level,
          characters: chars.map((c, i) => ({ ...c, isImpostor: set.has(i) }))
        };
        let ok = true;
        for(const c of vLevel.characters){
          if(!(c.testimony && c.testimony.rule)) continue;
          const truth = Logic.evalRule(vLevel, c, c.testimony.rule);
          // 核心机制：伪人必须说谎(rule 为假)，好人必须说真(rule 为真)
          if(c.isImpostor && truth){ ok = false; break; }   // 伪人却说真话 → 非法
          if(!c.isImpostor && !truth){ ok = false; break; } // 好人却说假话 → 非法
        }
        if(ok) solutions.push({ impostors: picked.map(i => chars[i].id) });
        return;
      }
      for(let i = start; i < n; i++){
        picked.push(i);
        combos(i + 1, picked);
        picked.pop();
      }
    }
    combos(0, []);

    return {
      count: solutions.length,
      unique: solutions.length === 1,
      solutions
    };
  }

  GT.Solver = { solveLevel };
})();