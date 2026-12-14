/* ==========================================================================
 * ui/avatar.js —— UI 层 · 角色头像（基于 Open Peeps 真实 SVG 部件的合成器）
 *
 * 数据来源：data/openpeeps.js（window.GT.Data.OpenPeeps）
 *   —— Pablo Stanley 原版 Open Peeps 的 DiceBear CC0 重制版，已本地化。
 *   结构：canvas.elements（头肩胸像身体 skin+clothing+ink 三层 + 组件引用）
 *         + components.{head,expression,facialHair,mask,accessories}（各变体）。
 *   每个变体 = {elements:[...]} 元素树，fill 用颜色名 skin/clothing/headContrast/ink。
 *
 * 改色策略（即「白模 + 项目调色板」）：
 *   skin        → 项目肤色（SKIN）
 *   clothing    → 项目上衣色（TOP / 职业默认色）
 *   headContrast→ 项目发色（HAIR_COLOR，仅彩色发型变体用得到）
 *   ink         → 描边墨色（INK）
 *   黑发发型用 ink 画头发；彩色发型（MIXED 变体）用 headContrast 画头发 → 可染金/红/蓝/粉。
 *
 * 手臂处理：Open Peeps 模板只画到「短袖上臂」（在 y≈735~765 处被裁断，无前臂/手），
 *   compose 渲染完整模板画布后，用 _arms() 自绘前臂+手补在身体图层之下，得到完整上半身。
 *
 * 暴露：window.GT.UI.Avatar  { make, compose, _deriveAppearance }
 * ======================================================================== */
(function(){
  "use strict";
  if(!window.GT) window.GT = {};
  GT.UI = GT.UI || {};

  const OP  = (window.GT.Data && window.GT.Data.OpenPeeps) || null;
  const TAX = (window.GT.Data && window.GT.Data.Taxonomy) || null;
  const INK = (TAX && TAX.INK) || "#15100b";

  function _hash(s){
    let h = 0;
    for(const c of String(s)) h = (h * 131 + c.charCodeAt(0)) >>> 0;
    return h;
  }

  /* —— 旧数据兜底：哈希派生稳定默认外观 —— */
  function _deriveAppearance(char){
    const h = _hash(char.id + (char.name || ""));
    const styles = TAX ? TAX.HAIR_STYLE : ["short","buzz","long","bun","curly"];
    const colors = TAX ? Object.keys(TAX.HAIR_COLOR) : ["black","brown"];
    const skins  = TAX ? Object.keys(TAX.SKIN) : ["fair"];
    const tops   = TAX ? Object.keys(TAX.TOP) : ["navy","maroon","olive"];
    return {
      age: "adult",
      skin: skins[h % skins.length],
      hair: { style: styles[(h >>> 3) % styles.length], color: colors[(h >>> 5) % colors.length] },
      outfit: { topColor: (TAX && TAX.TOP[tops[(h >>> 7) % tops.length]]) || "#3b5b7a" },
      accessories: (h % 4 === 0) ? ["glasses"] : [],
      hat: null
    };
  }

  /* —— 发型 → Open Peeps head 变体（dark=黑发 ink 画；color=彩发 headContrast 可染） —— */
  const HEAD = {
    bald:     { dark:["noHair1","noHair2"],                 color:["noHair3"] },
    buzz:     { dark:["shaved1","shaved2","shaved3"],       color:["shaved1"] },
    short:    { dark:["short1","short2","short3","short5"],  color:["short4"] },
    long:     { dark:["long","longBangs","longCurly"],      color:["bangs","mediumBangs2"] },
    bun:      { dark:["bun","bun2","buns"],                 color:["grayBun"] },
    ponytail: { dark:["mediumBangs2","mediumBangs3","mediumStraight","bangs2"], color:["mediumBangs2","bangs"] },
    curly:    { dark:["afro","dreads1","dreads2","cornrows","cornrows2","twists","twists2","longAfro","longCurly"], color:["cornrows","bangs"] },
    mohawk:   { dark:["mohawk","mohawk2"],                  color:["mohawk","mohawk2"] },
    balding:  { dark:["grayShort","grayMedium"],             color:["grayShort","grayMedium","grayBun"] }
  };
  // 注意：Open Peeps 模板把帽子烘焙进 head 变体（hatBeanie/hatHip/hijab），
  // 戴帽会替换整颗头（连带发型被盖住，符合现实）。模板无独立 "turban" 变体，
  // 故 turban 回落到 hijab（最接近的包覆式头饰），避免 _selectHead 取到空变体导致整颗头消失。
  const HAT_VARIANT = { beanie:"hatBeanie", cap:"hatHip", winter:"hatBeanie", turban:"hijab", hijab:"hijab", widebrim:"hatBeanie" };
  const EXPR_NEUTRAL = ["serious","solemn","suspicious","contempt","concerned","calm","blank"];
  const BEARDS = ["full","full2","full3","full4","goatee1","goatee2"];
  const GLASSES = ["glasses","glasses2","glasses3"];

  function _isDarkHair(c){ return c === "black"; }

  function _selectHead(ap, seed){
    // 帽子：优先用显式 type；若只给了 {color} 或 type 无效，回落到 beanie，保证「有帽则出帽」。
    // 注：Open Peeps 的帽型颜色由模板决定，自定义 hat.color 暂不作为模板帽的染色输入（已知限制）。
    if(ap.hat){
      const t = (ap.hat.type && HAT_VARIANT[ap.hat.type]) ? HAT_VARIANT[ap.hat.type] : "hatBeanie";
      return t;
    }
    const style = (ap.hair && ap.hair.style) || "short";
    const grp = HEAD[style] || HEAD.short;
    const dark = _isDarkHair((ap.hair && ap.hair.color) || "black");
    const list = dark ? grp.dark : grp.color;
    return list[seed % list.length];
  }
  function _selectExpr(ap, seed){
    if(ap.age === "elder") return "old";
    return EXPR_NEUTRAL[seed % EXPR_NEUTRAL.length];
  }

  /* —— 递归渲染元素树（DiceBear 简版解释器） —— */
  function _resolveColor(name, ctx){
    const ov = ctx.overrides;
    if(ov && ov[name]) return ov[name];
    const c = ctx.colors;
    if(name === "skin") return c.skin;
    if(name === "clothing") return c.clothing;
    if(name === "headContrast") return c.headContrast;
    return c.ink; // ink / black / 未知 → 墨色
  }
  function _emit(node, ctx){
    if(!node || typeof node !== "object") return "";
    if(Array.isArray(node)) return node.map(n => _emit(n, ctx)).join("");
    if(node.elements) return node.elements.map(n => _emit(n, ctx)).join("");
    if(node.type === "group"){
      const t = node.attributes && node.attributes.transform;
      const inner = (node.children || []).map(n => _emit(n, ctx)).join("");
      return t ? `<g transform="${t}">${inner}</g>` : `<g>${inner}</g>`;
    }
    if(node.type === "component"){
      const key = node.name;
      const vName = ctx.variantFor ? ctx.variantFor(key) : null;
      if(!vName) return "";
      const comp = OP.components[key];
      if(!comp || !comp.variants[vName]) return "";
      const t = node.attributes && node.attributes.transform;
      const sub = { colors: ctx.colors, variantFor: ctx.variantFor,
                    overrides: (ctx.componentOverrides && ctx.componentOverrides[key]) || ctx.overrides };
      const inner = _emit(comp.variants[vName], sub);
      return t ? `<g transform="${t}">${inner}</g>` : inner;
    }
    if(node.type === "element"){
      const a = node.attributes || {};
      const f = a.fill;
      let fillStr;
      if(f && typeof f === "object" && f.type === "color") fillStr = _resolveColor(f.name, ctx);
      else if(typeof f === "string") fillStr = _resolveColor(f, ctx);
      else fillStr = ctx.colors.ink;
      const d = a.d || "";
      const fr = a["fill-rule"] ? ` fill-rule="${a["fill-rule"]}" clip-rule="${a["clip-rule"] || a["fill-rule"]}"` : "";
      const t = a.transform ? ` transform="${a.transform}"` : "";
      return `<path d="${d}" fill="${fillStr}"${fr}${t}/>`;
    }
    return "";
  }

  /* —— 补全手臂：Open Peeps 模板只给到「短袖上臂」（在 y≈735~765 处被裁断），
   * 没有前臂与手。这里在身体图层之上自绘完整手臂：上臂=上衣色（袖）、前臂与手=肤色，
   * 双手自然垂在身侧、清晰可见，从而得到「完整且自然的上半身 + 手臂」。
   * 坐标在 Open Peeps 原始画布空间（与模板身体对齐）。 */
  function _limbStroke(pts, w, fill){
    const d = "M" + pts.map(p => p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" L");
    return `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${(w + 7).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/>` +
           `<path d="${d}" fill="none" stroke="${fill}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  function _arms(c){
    // 双臂自肩缝自然垂下、前臂略向内收、双手停在下腹前方（清晰可辨的「手臂+手」）；
    // 上臂=袖（上衣色，配加粗墨线+袖口，与躯干明确分离），前臂+手=肤色（放大、加拇指与手指线）。
    // 双手收到身体两侧偏前、但避开胸口中央，把胸徽位置完整让出，互不遮挡。
    const L = { sh:[242, 596], el:[250, 700], ha:[316, 752] };
    const R = { sh:[530, 596], el:[522, 700], ha:[460, 752] };
    const one = (s, side) => {
      let a = "";
      a += _limbStroke([s.sh, s.el], 74, c.clothing);                   // 上臂 = 袖（加粗）
      a += _limbStroke([s.el, s.ha], 56, c.skin);                       // 前臂 = 肤色（加粗）
      // 袖口：前臂与手之间一条墨线带，强化「袖→手」分界
      const dx = s.ha[0] - s.el[0], dy = s.ha[1] - s.el[1], len = Math.hypot(dx, dy);
      const ux = -dy / len, uy = dx / len;
      const cx = s.el[0] + dx * 0.62, cy = s.el[1] + dy * 0.62;
      a += `<path d="M${(cx - ux * 22).toFixed(1)} ${(cy - uy * 22).toFixed(1)} L${(cx + ux * 22).toFixed(1)} ${(cy + uy * 22).toFixed(1)}" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`;
      const inward = side === "L" ? 17 : -17;                           // 拇指朝内
      a += `<ellipse cx="${s.ha[0]}" cy="${s.ha[1]}" rx="31" ry="36" fill="${c.skin}" stroke="${INK}" stroke-width="5"/>`;
      a += `<ellipse cx="${(s.ha[0] + inward).toFixed(1)}" cy="${(s.ha[1] - 18).toFixed(1)}" rx="11" ry="18" fill="${c.skin}" stroke="${INK}" stroke-width="5"/>`; // 拇指
      for(let k = -1; k <= 1; k++){                                     // 手指暗示（指向下方三道短线）
        const fx = s.ha[0] + k * 13;
        a += `<path d="M${fx.toFixed(1)} ${(s.ha[1] + 6).toFixed(1)} q1 18 0 30" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
      }
      return a;
    };
    return `<g>${one(L, "L")}${one(R, "R")}</g>`;
  }

  /* —— 职业徽记（DESIGN §3/§6 明确要求，但模板无内置职业件，全部自绘叠加） ——
   * 坐标锚点（Open Peeps 原生空间，与模板身体对齐，实测）：
   *   头中心 x≈386、头顶 y≈182；颈根 y≈655；肩线 y≈680；胸徽中心 (386, 690)。
   * 徽记画在身体与手臂之上、且位于半身裁剪线以内，保证可见。 */
  function _star(cx, cy, r, fill){
    let d = "";
    for(let i = 0; i < 10; i++){
      const ang = -Math.PI/2 + i * Math.PI/5;
      const rr = (i % 2 === 0) ? r : r * 0.45;
      const x = cx + rr * Math.cos(ang), y = cy + rr * Math.sin(ang);
      d += (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1);
    }
    return `<path d="${d}Z" fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`;
  }
  function _professionEmblem(prof, colors, hat){
    if(!prof) return "";
    const T = (window.GT.Data && window.GT.Data.Taxonomy);
    const def = (T && T.PROFESSIONS && T.PROFESSIONS[prof]) || null;
    if(!def) return "";
    const cx = 386, cy = 642;
    const WHITE = "#f0ece0";
    const E = [];
    switch(def.emblem){
      case "chef": // 厨师帽（头顶，已戴帽则让位避免双帽）+ 双排扣白上衣暗示
        if(!hat){
          E.push(`<path d="M308 238 Q294 196 328 190 Q322 152 386 152 Q450 152 444 190 Q478 196 472 238 Z" fill="${WHITE}" stroke="${INK}" stroke-width="5"/>`);
        }
        for(let i = 0; i < 3; i++){
          E.push(`<circle cx="${cx-26}" cy="${660+i*26}" r="6" fill="${INK}"/>`);
          E.push(`<circle cx="${cx+26}" cy="${660+i*26}" r="6" fill="${INK}"/>`);
        }
        break;
      case "police": // 警徽（大金星）+ 双肩章
        E.push(`<rect x="236" y="630" width="62" height="24" rx="6" fill="${colors.clothing}" stroke="${INK}" stroke-width="3"/>`);
        E.push(`<rect x="484" y="630" width="62" height="24" rx="6" fill="${colors.clothing}" stroke="${INK}" stroke-width="3"/>`);
        E.push(_star(cx, cy, 44, "#e6c200"));
        break;
      case "nurse": // 护士十字（白底大红十）
        E.push(`<circle cx="${cx}" cy="${cy}" r="40" fill="${WHITE}" stroke="${INK}" stroke-width="4"/>`);
        E.push(`<path d="M${cx-20} ${cy} h40 M${cx} ${cy-20} v40" stroke="#c0392b" stroke-width="17" stroke-linecap="round"/>`);
        break;
      case "doctor": // 白大褂白领 + 绿十字徽
        E.push(`<path d="M${cx-34} 640 L${cx} 700 L${cx+34} 640 Z" fill="${WHITE}" stroke="${INK}" stroke-width="4"/>`);
        E.push(`<circle cx="${cx}" cy="${cy+6}" r="30" fill="${WHITE}" stroke="${INK}" stroke-width="4"/>`);
        E.push(`<path d="M${cx-14} ${cy+6} h28 M${cx} ${cy-8} v28" stroke="#2e5a4f" stroke-width="13" stroke-linecap="round"/>`);
        break;
      case "waiter": // 白衬衫 + 大黑领结
        E.push(`<path d="M${cx-42} 644 L${cx} 702 L${cx+42} 644 Z" fill="${WHITE}" stroke="${INK}" stroke-width="4"/>`);
        E.push(`<path d="M${cx-24} 648 L${cx} 670 L${cx-24} 692 Z" fill="${INK}"/>`);
        E.push(`<path d="M${cx+24} 648 L${cx} 670 L${cx+24} 692 Z" fill="${INK}"/>`);
        E.push(`<rect x="${cx-6}" y="${cy-6}" width="12" height="20" rx="3" fill="${INK}"/>`);
        break;
      case "factoryOwner": // 西装 V + 大领带
        E.push(`<path d="M${cx-42} 644 L${cx} 708 L${cx+42} 644 Z" fill="#1a1a1a" stroke="${INK}" stroke-width="4"/>`);
        E.push(`<path d="M${cx} 660 L${cx-16} 724 L${cx+16} 724 Z" fill="#7a2e2e" stroke="${INK}" stroke-width="3"/>`);
        break;
      case "hostess": // 华丽深 V 领（深于上衣色以显对比）+ 金边 + 大亮片
        E.push(`<path d="M${cx-36} 644 L${cx} 710 L${cx+36} 644 Z" fill="#3d1414" stroke="${INK}" stroke-width="4"/>`);
        E.push(`<path d="M${cx-36} 644 L${cx} 710 L${cx+36} 644" fill="none" stroke="#e6c200" stroke-width="4"/>`);
        for(const [dx, dy] of [[-62,710],[62,710],[-40,746],[40,746],[0,728]]) E.push(`<circle cx="${cx+dx}" cy="${dy}" r="6" fill="#e6c200"/>`);
        break;
      case "streamer": case "influencer": // 清晰手机（去麦克风避免误读为杯子）
        E.push(`<rect x="${cx-24}" y="${cy-36}" width="48" height="70" rx="8" fill="#2b2b2b" stroke="${INK}" stroke-width="4"/>`);
        E.push(`<rect x="${cx-17}" y="${cy-28}" width="34" height="52" rx="3" fill="#4a90d9"/>`);
        E.push(`<circle cx="${cx}" cy="${cy-31}" r="4" fill="#222"/>`);
        break;
      case "fishmonger": // 围裙 + 小鱼剪影（比鱼鳞点更直观）
        E.push(`<rect x="${cx-56}" y="676" width="112" height="100" rx="10" fill="${WHITE}" stroke="${INK}" stroke-width="4"/>`);
        E.push(`<g transform="translate(${cx}, ${cy+30})"><ellipse cx="-7" cy="0" rx="29" ry="17" fill="#5a6b3b" stroke="${INK}" stroke-width="3"/><path d="M18 0 l24 -16 v32 Z" fill="#5a6b3b" stroke="${INK}" stroke-width="3"/><circle cx="-19" cy="-5" r="5" fill="#1a1a1a"/></g>`);
        break;
      case "programmer": // 笔记本电脑（比抽绳更直观）+ 默认眼镜
        E.push(`<rect x="${cx-32}" y="${cy-22}" width="64" height="42" rx="3" fill="#2b2b2b" stroke="${INK}" stroke-width="4"/>`);
        E.push(`<rect x="${cx-25}" y="${cy-16}" width="50" height="28" rx="2" fill="#4a90d9"/>`);
        E.push(`<path d="M${cx-39} ${cy+20} L${cx+39} ${cy+20}" stroke="#2b2b2b" stroke-width="7" stroke-linecap="round"/>`);
        break;
      case "model": // 修身礼服深 V + 金边 + 闪光
        E.push(`<path d="M${cx-38} 644 L${cx} 710 L${cx+38} 644 Z" fill="#5b3b6b" stroke="${INK}" stroke-width="4"/>`);
        E.push(`<path d="M${cx-38} 644 L${cx} 710 L${cx+38} 644" fill="none" stroke="#e6c200" stroke-width="3"/>`);
        E.push(`<path d="M${cx} 686 L${cx+4} 700 L${cx+18} 700 L${cx+5} 705 L${cx} 718 L${cx-5} 705 L${cx-18} 700 L${cx-4} 700 Z" fill="#e6c200" stroke="${INK}" stroke-width="2"/>`);
        break;
      default: return "";
    }
    return `<g class="gt-emblem">${E.join("")}</g>`;
  }

  /* —— 自定义配饰叠加层（耳环 / 项链 / 疤痕 / 纹身 / 耳塞） ——
   * 坐标锚点已按真实模板重新校准：脸心 ≈ (386, 375)，头侧（耳位）x≈386±170。 */
  function _customOverlays(ap, seed){
    const FCX = 386, FCY = 375;         // 脸心（实测）
    const EAR = 170;                    // 耳位距脸心水平距离
    const A = ap.accessories || [];
    let s = "";
    if(A.includes("earring")){
      for(const sx of [-1, 1]){
        const ex = FCX + sx * EAR, ey = FCY;
        s += `<circle cx="${ex}" cy="${ey}" r="6" fill="#e6c200" stroke="${INK}" stroke-width="2"/>`;
        s += `<line x1="${ex}" y1="${ey+6}" x2="${ex}" y2="${ey+18}" stroke="${INK}" stroke-width="2"/>`;
        s += `<circle cx="${ex}" cy="${ey+22}" r="4" fill="#c0392b" stroke="${INK}" stroke-width="1.5"/>`;
      }
    }
    if(A.includes("necklace")){
      s += `<path d="M${FCX-40} 648 Q${FCX} 690 ${FCX+40} 648" stroke="#e6c200" stroke-width="4" fill="none"/>`;
      s += `<circle cx="${FCX}" cy="${692}" r="6" fill="#e6c200" stroke="${INK}" stroke-width="1.5"/>`;
    }
    if(A.includes("scar")){
      s += `<path d="M${FCX+44} ${FCY-22} l16 22" stroke="#a0473a" stroke-width="4" fill="none" stroke-linecap="round"/>`;
    }
    if(A.includes("tattoo")){
      s += `<path d="M${FCX-46} 662 q22 16 44 0" stroke="#5b3b6b" stroke-width="5" fill="none" stroke-linecap="round"/>`;
    }
    if(A.includes("earbuds")){
      for(const sx of [-1, 1]){
        const ex = FCX + sx * EAR, ey = FCY - 2;
        s += `<circle cx="${ex}" cy="${ey}" r="5" fill="#222" stroke="${INK}" stroke-width="1.5"/>`;
        s += `<rect x="${ex-2}" y="${ey+4}" width="4" height="10" rx="2" fill="#222" stroke="${INK}" stroke-width="1"/>`;
      }
    }
    return s;
  }

  /* —— 主合成 —— */
  function compose(char, taxonomy){
    const T = taxonomy || TAX;
    const ap = char.appearance || _deriveAppearance(char);
    const prof = char.profession || null;
    const profDef = (prof && T && T.PROFESSIONS && T.PROFESSIONS[prof]) ? T.PROFESSIONS[prof] : null;

    const skin = (T && T.SKIN && T.SKIN[ap.skin]) || "#e8b98f";
    const top  = (ap.outfit && ap.outfit.topColor) || (profDef && profDef.topColor) ||
                 (T && T.TOP && T.TOP.navy) || "#3b5b7a";
    const hairC = (T && T.HAIR_COLOR && ap.hair && T.HAIR_COLOR[ap.hair.color]) || "#1a1a1a";
    const seed = _hash(char.id + (char.name || ""));

    const colors = { skin, clothing: top, headContrast: hairC, ink: INK };

    if(!OP){
      return `<svg viewBox="0 0 704 704" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg"><rect width="704" height="704" fill="#2a2622"/></svg>`;
    }

    const headV  = _selectHead(ap, seed);
    const exprV  = _selectExpr(ap, seed);
    const A = ap.accessories || [];
    const glassesV = A.includes("glasses") ? GLASSES[seed % GLASSES.length] : null;
    const maskV    = A.includes("mask") ? "medicalMask" : null;
    const beardV   = (ap.age === "elder") ? BEARDS[seed % BEARDS.length] : null;

    const ctx = {
      colors,
      variantFor: (k) => ({ head: headV, expression: exprV, accessories: glassesV, mask: maskV, facialHair: beardV }[k]),
      componentOverrides: { facialHair: { ink: (ap.age === "elder") ? "#d7d2c8" : INK } },
      overrides: null
    };

    // 渲染完整模板画布（头 + 肩 + 躯干），裁剪到腰部半身；再在身体之上自绘完整手臂
    // （袖+前臂+手），手臂从肩缝垂下、双手落在裁剪线以下的空白区，清晰可见且与肩相连。
    const BUST_H = 660;                                  // 半身裁剪：y120 → 780（含胸部与身前双手）
    const art = _emit(OP.canvas.elements, ctx);
    const arms = _arms(colors);
    const overlays = _customOverlays(ap, seed);
    const emblem = _professionEmblem(prof, colors, ap.hat);

    return `<svg viewBox="-50 120 783 780" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">
      <defs><clipPath id="gt-bust"><rect x="-50" y="120" width="783" height="${BUST_H}"/></clipPath></defs>
      <rect x="-50" y="120" width="783" height="780" rx="44" fill="#241f1b" stroke="${INK}" stroke-width="6"/>
      <g clip-path="url(#gt-bust)">${art}</g>
      ${arms}${overlays}${emblem}
    </svg>`;
  }

  function make(char){
    if(char.avatar) return `<img src="${char.avatar}" alt="${char.name || ""}">`;
    return compose(char, TAX);
  }

  GT.UI.Avatar = { make, compose, _deriveAppearance, _selectHead, _selectExpr };
})();
