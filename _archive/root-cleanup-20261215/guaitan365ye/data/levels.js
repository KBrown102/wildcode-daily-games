/* ==========================================================================
 * data/levels.js —— 数据层
 * 关卡 JSON 数组。零依赖：不知道也不关心 UI / 逻辑 / 状态。
 *
 * ★ 核心机制：好人说真话、伪人说谎 ★
 *   每个角色的证词在「真相解」下：好人 → 为真；伪人 → 为假。
 *   因此写关卡时，伪人的证词必须写成一句【假话】，好人的证词必须写成【真话】。
 *   文件加载时 main.js 会自动跑 Logic.validateLevel + Solver.solveLevel，
 *   在控制台打印每关是否「自洽 + 唯一解」。加错关立刻可见。
 *
 * 扩展：往 LEVELS 数组追加对象即可；新增规则类型请同步扩展 Logic.evalRule。
 * 文中 {{id}} 会被 UI 自动替换为对应角色的真名（与 rule.target 共用一套 id）。
 *
 * 暴露：window.GT.Data.LEVELS
 * ======================================================================== */
(function(){
  "use strict";
  if(!window.GT) window.GT = {};

  const LEVELS = [
    {
      id: 1, name: "第1夜", subtitle: "初见伪人",
      impostorCount: 2, life: 3, rows: 3, cols: 3,
      characters: [
        { id:"A", name:"阿木", row:0, col:0, isImpostor:false, avatar:null,
          testimony:{ text:"第一行只有 1 个伪人。", rule:{ kind:"rowCount", row:0, count:1 } } },
        { id:"B", name:"老周", row:0, col:1, isImpostor:true,  avatar:null,
          testimony:{ text:"第一行根本没有伪人。", rule:{ kind:"rowCount", row:0, count:0 } } },
        { id:"C", name:"小满", row:0, col:2, isImpostor:false, avatar:null,
          testimony:{ text:"我担保 {{D}} 是好人。", rule:{ kind:"vouch", target:"D", good:true } } },
        { id:"D", name:"阿福", row:1, col:0, isImpostor:false, avatar:null,
          testimony:{ text:"最右列没有伪人。", rule:{ kind:"colCount", col:2, count:0 } } },
        { id:"E", name:"石头", row:1, col:1, isImpostor:false, avatar:null,
          testimony:{ text:"我四周有 2 个伪人。", rule:{ kind:"adjacent", count:2, of:"impostor" } } },
        { id:"F", name:"春妮", row:1, col:2, isImpostor:false, avatar:null,
          testimony:{ text:"{{G}} 是好人，我担保。", rule:{ kind:"vouch", target:"G", good:true } } },
        { id:"G", name:"哑叔", row:2, col:0, isImpostor:false, avatar:null,
          testimony:{ text:"我旁边只有 1 个伪人。", rule:{ kind:"adjacent", count:1, of:"impostor" } } },
        { id:"H", name:"黑伞", row:2, col:1, isImpostor:true,  avatar:null,
          testimony:{ text:"第三行有 2 个伪人。", rule:{ kind:"rowCount", row:2, count:2 } } },
        { id:"I", name:"阿苗", row:2, col:2, isImpostor:false, avatar:null,
          testimony:{ text:"我旁边只有 1 个伪人。", rule:{ kind:"adjacent", count:1, of:"impostor" } } },
      ],
      hints: [
        "铁律：好人说真话，伪人说谎。凡证词相互冲突，必有一人说谎（即伪人）。",
        "{{A}} 说第一行只有 1 个伪人；{{B}} 却说第一行根本没有伪人——二人矛盾，其一必为伪人。",
        "{{G}} 说身旁只有 1 个伪人（邻居是 {{D}} 与 {{H}}）。若 {{G}} 说真，则 {{H}} 就是那 1 个伪人；结合 {{A}} 可锁定第一行的 {{B}} 与第三行的 {{H}}。"
      ]
    },
    {
      id: 2, name: "第2夜", subtitle: "矛盾之夜",
      impostorCount: 3, life: 3, rows: 3, cols: 3,
      characters: [
        { id:"J", name:"灯笼", row:0, col:0, isImpostor:false, avatar:null,
          testimony:{ text:"中间一列全是伪人，共 3 个。", rule:{ kind:"colCount", col:1, count:3 } } },
        { id:"K", name:"面具", row:0, col:1, isImpostor:true,  avatar:null,
          testimony:{ text:"第一行根本没有伪人。", rule:{ kind:"rowCount", row:0, count:0 } } },
        { id:"L", name:"阿杏", row:0, col:2, isImpostor:false, avatar:null,
          testimony:{ text:"我是好人。", rule:{ kind:"vouch", target:"L", good:true } } },
        { id:"M", name:"瞎眼", row:1, col:0, isImpostor:false, avatar:null,
          testimony:{ text:"我和 {{K}} 的话矛盾，我俩必有一个是伪人。", rule:{ kind:"contradict", target:"K" } } },
        { id:"N", name:"无面", row:1, col:1, isImpostor:true,  avatar:null,
          testimony:{ text:"中间一列只有 1 个伪人。", rule:{ kind:"colCount", col:1, count:1 } } },
        { id:"O", name:"阿月", row:1, col:2, isImpostor:false, avatar:null,
          testimony:{ text:"我担保 {{P}} 是好人。", rule:{ kind:"vouch", target:"P", good:true } } },
        { id:"P", name:"货郎", row:2, col:0, isImpostor:false, avatar:null,
          testimony:{ text:"我旁边有 1 个伪人。", rule:{ kind:"adjacent", count:1, of:"impostor" } } },
        { id:"Q", name:"长舌", row:2, col:1, isImpostor:true,  avatar:null,
          testimony:{ text:"第三行有 2 个伪人。", rule:{ kind:"rowCount", row:2, count:2 } } },
        { id:"R", name:"守夜", row:2, col:2, isImpostor:false, avatar:null,
          testimony:{ text:"我和 {{Q}} 的话矛盾，我俩必有一个是伪人。", rule:{ kind:"contradict", target:"Q" } } },
      ],
      hints: [
        "『矛盾证词』是利器：说「我和 X 矛盾」的人，不论自己是好是伪，X 都一定是伪人（伪人说谎会让矛盾本身变假，从而二人同伪）。",
        "{{M}} 指认与 {{K}} 矛盾 → {{K}} 必是伪人；{{R}} 指认与 {{Q}} 矛盾 → {{Q}} 必是伪人。",
        "{{J}} 说中间一列（{{K}}、{{N}}、{{Q}}）全是伪人。已知 {{K}}、{{Q}} 为伪，若 {{J}} 说真则 {{N}} 也是伪人——直接抓这三人即可通关。"
      ]
    },
    {
      id: 3, name: "第3夜", subtitle: "满员夜车",
      impostorCount: 4, life: 3, rows: 3, cols: 4,
      characters: [
        { id:"S", name:"车夫", row:0, col:0, isImpostor:false, avatar:null,
          testimony:{ text:"全场好人比伪人多 4 个。", rule:{ kind:"global", type:"goodMinusImp", value:4 } } },
        { id:"T", name:"醉汉", row:0, col:1, isImpostor:true,  avatar:null,
          testimony:{ text:"第一行的伪人超过 1 个。", rule:{ kind:"rowCount", row:0, count:2 } } },
        { id:"U", name:"书生", row:0, col:2, isImpostor:false, avatar:null,
          testimony:{ text:"我担保 {{X}} 是好人。", rule:{ kind:"vouch", target:"X", good:true } } },
        { id:"V", name:"寡妇", row:0, col:3, isImpostor:false, avatar:null,
          testimony:{ text:"最右列没有伪人。", rule:{ kind:"colCount", col:3, count:0 } } },
        { id:"W", name:"疤脸", row:1, col:0, isImpostor:true,  avatar:null,
          testimony:{ text:"第二行根本没有伪人。", rule:{ kind:"rowCount", row:1, count:0 } } },
        { id:"X", name:"哑巴", row:1, col:1, isImpostor:false, avatar:null,
          testimony:{ text:"我身旁围着 3 个伪人。", rule:{ kind:"adjacent", count:3, of:"impostor" } } },
        { id:"Y", name:"游方", row:1, col:2, isImpostor:true,  avatar:null,
          testimony:{ text:"第三行有 2 个伪人。", rule:{ kind:"rowCount", row:2, count:2 } } },
        { id:"Z", name:"阿桃", row:1, col:3, isImpostor:false, avatar:null,
          testimony:{ text:"我是好人。", rule:{ kind:"vouch", target:"Z", good:true } } },
        { id:"a", name:"铁匠", row:2, col:0, isImpostor:false, avatar:null,
          testimony:{ text:"{{c}} 是伪人，小心他。", rule:{ kind:"vouch", target:"c", good:false } } },
        { id:"b", name:"乞儿", row:2, col:1, isImpostor:false, avatar:null,
          testimony:{ text:"第一列只有 1 个伪人。", rule:{ kind:"colCount", col:0, count:1 } } },
        { id:"c", name:"笑面", row:2, col:2, isImpostor:true,  avatar:null,
          testimony:{ text:"第二列有 2 个伪人。", rule:{ kind:"colCount", col:1, count:2 } } },
        { id:"d", name:"老妪", row:2, col:3, isImpostor:false, avatar:null,
          testimony:{ text:"我担保 {{a}} 是好人。", rule:{ kind:"vouch", target:"a", good:true } } },
      ],
      hints: [
        "本夜明牌：界面写明共 4 个伪人、总 12 人 → 好人 8 个。{{S}} 说「好人比伪人多 4 个」恰为真，故 {{S}} 是好人，且这句话点破了全场人数结构。",
        "{{X}} 说身旁围着 3 个伪人，他的邻居是 {{S}}、{{T}}、{{W}}、{{Y}}。既已证 {{S}} 是好人，这 3 个伪人只能落在 {{T}}、{{W}}、{{Y}} 之中。",
        "{{W}} 说第二行没伪人、{{Y}} 说第三行有 2 个伪人、{{c}} 说第二列有 2 个伪人、{{a}} 说 {{c}} 是伪人——逐一验真假，可锁定 {{T}}、{{W}}、{{Y}}、{{c}} 四人为伪人。"
      ]
    }
  ];

  GT.Data = { LEVELS };
})();
