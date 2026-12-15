/* ============================================================================
 * data.js — 材料库 / 调色板 / 预设配方（fireworks-studio）
 * 游戏化呈现真实烟花工艺：材料只作风味说明与映射提示，
 * 真正的可调项是「每层配置」里的颜色/形态/拖尾/闪烁/下垂/持久/力度滑块。
 * ==========================================================================*/
(function (global) {
  'use strict';

  // 发色调色板（对应现实发色剂）
  global.PALETTES = {
    '红': [255, 70, 90],
    '橙': [255, 150, 60],
    '黄': [255, 225, 90],
    '绿': [80, 235, 140],
    '青': [70, 220, 220],
    '蓝': [90, 150, 255],
    '紫': [190, 120, 255],
    '金': [255, 200, 90],
    '银白': [235, 240, 255],
    '粉': [255, 150, 200]
  };

  // 材料库（风味说明 + 滑块映射提示）
  global.MATERIALS = {
    '氧化剂': [
      { name: '高氯酸钾', chem: 'KClO₄', eff: '燃速快而猛，爆发半径大、寿命短', map: '力度↑ 持久↓' },
      { name: '硝酸钾', chem: 'KNO₃', eff: '中速稳定，均衡之选', map: '力度中 持久中' },
      { name: '硝酸钡', chem: 'Ba(NO₃)₂', eff: '慢燃，兼作绿色发色载体', map: '力度↓ 持久↑' }
    ],
    '燃料': [
      { name: '木炭', chem: 'C', eff: '暖色、短促火花', map: '拖尾短' },
      { name: '铝粉', chem: 'Al', eff: '长而亮的白尾', map: '拖尾↑' },
      { name: '镁粉', chem: 'Mg', eff: '刺眼白闪', map: '闪烁↑' }
    ],
    '发色剂': [
      { name: '锶盐', chem: 'Sr', eff: '绯红', map: '颜色·红' },
      { name: '钡盐', chem: 'Ba', eff: '翠绿', map: '颜色·绿' },
      { name: '铜盐', chem: 'Cu', eff: '宝蓝', map: '颜色·蓝' },
      { name: '钠盐', chem: 'Na', eff: '金黄', map: '颜色·黄' },
      { name: '钙盐', chem: 'Ca', eff: '橙', map: '颜色·橙' },
      { name: '金粉', chem: 'Cu/Zn', eff: '暖金', map: '颜色·金' }
    ],
    '特效粉': [
      { name: '钛片', chem: 'Ti', eff: '银色闪烁', map: '闪烁↑' },
      { name: '铁屑', chem: 'Fe', eff: '金色拖尾、略下垂', map: '拖尾↑ 下垂↑' },
      { name: '锑粉', chem: 'Sb', eff: '噼啪闪烁', map: '闪烁↑' }
    ],
    '粘合剂': [
      { name: '糊精', chem: 'dextrin', eff: '软、燃得快', map: '持久↓' },
      { name: '树脂', chem: 'resin', eff: '中等', map: '持久中' },
      { name: '虫漆', chem: 'shellac', eff: '硬、燃得慢而均匀', map: '持久↑' }
    ]
  };

  // 预设教程配方
  // recipe: { size:'2|3|4|6', delay:秒(层间), lift:升空系数, layers:[ {col,col2?,spread,trail,glitter,droop,persist,power,shift?} ] }
  function L(col, spread, opt) {
    opt = opt || {};
    return {
      col: global.PALETTES[col], col2: opt.col2 ? global.PALETTES[opt.col2] : null,
      spread: spread,
      trail: opt.trail == null ? 50 : opt.trail,
      glitter: opt.glitter == null ? 15 : opt.glitter,
      droop: opt.droop == null ? 8 : opt.droop,
      persist: opt.persist == null ? 50 : opt.persist,
      power: opt.power == null ? 55 : opt.power,
      shift: !!opt.shift
    };
  }

  global.PRESETS = [
    {
      id: 'peony', name: '经典牡丹', unlock: true,
      desc: '日本夏日祭的标准弹：短圆、明亮、温暖，像一朵在天上开的牡丹。',
      recipe: { size: '3', delay: 0, lift: 1.0, layers: [L('金', 'radial', { trail: 35, glitter: 18, droop: 5, persist: 45, power: 62 })] }
    },
    {
      id: 'willow', name: '金色垂柳', unlock: true,
      desc: '中秋最被人念叨的品种：重粒缓缓下垂，像一场金色的、慢下来的雨。',
      recipe: { size: '4', delay: 0, lift: 1.05, layers: [L('金', 'willow', { trail: 70, glitter: 25, droop: 86, persist: 82, power: 40 })] }
    },
    {
      id: 'chrys', name: '蓝菊绽放', unlock: true,
      desc: '长径向拖尾的蓝菊，美国独立日夜空里最常见的那种清亮。',
      recipe: { size: '3', delay: 0, lift: 1.0, layers: [L('蓝', 'radial', { trail: 76, glitter: 12, droop: 10, persist: 56, power: 72 })] }
    },
    {
      id: 'ring2', name: '双色套环', unlock: true,
      desc: '内红外蓝的套环，欧洲锦标赛闭幕式爱用的工整与华丽。',
      recipe: {
        size: '4', delay: 0.16, lift: 1.05,
        layers: [
          L('红', 'ring', { trail: 42, glitter: 20, droop: 6, persist: 50, power: 52 }),
          L('蓝', 'radial', { trail: 62, glitter: 16, droop: 12, persist: 58, power: 66 })
        ]
      }
    },
    {
      id: 'color', name: '变色彩菊', unlock: true,
      desc: '燃烧中由红转金的彩菊，日本花火师的代表作，一瞬里藏着两段情绪。',
      recipe: { size: '3', delay: 0, lift: 1.0, layers: [L('红', 'radial', { col2: '金', shift: true, trail: 55, glitter: 32, droop: 14, persist: 62, power: 60 })] }
    },
    {
      id: 'palm', name: '棕榈摇曳', unlock: true,
      desc: '迪拜跨年那种弧线型长尾，弯曲如棕榈叶，在天上停留得格外久。',
      recipe: { size: '6', delay: 0, lift: 1.2, layers: [L('银白', 'willow', { trail: 86, glitter: 42, droop: 72, persist: 90, power: 46 })] }
    },
    {
      id: 'heart', name: '心形·告白', unlock: true,
      desc: '把心意放上天，一颗心在夜空里亮一下——给重要的人，也给自己。',
      recipe: { size: '3', delay: 0, lift: 1.0, layers: [L('粉', 'heart', { trail: 46, glitter: 36, droop: 18, persist: 55, power: 56 })] }
    },
    {
      id: 'comet', name: '彗星·拖尾', unlock: true,
      desc: '不爆炸的流星：一道长尾划过夜空，安静地亮一下就消失——像谁偷偷许了个愿，没惊动任何人。',
      recipe: { size: '3', delay: 0, lift: 1.0, noBurst: true, layers: [L('银白', 'radial', { trail: 92, glitter: 10, droop: 4, persist: 40, power: 28 })] }
    }
  ];

  // 形态中文名
  global.SPREAD_NAMES = { radial: '球形放射', ring: '圆环', heart: '心形', star: '星形', willow: '垂柳' };
  global.SPREAD_LIST = ['radial', 'ring', 'heart', 'star', 'willow'];
  global.SIZE_NAMES = { '2': '2寸·小', '3': '3寸·中', '4': '4寸·大', '6': '6寸·巨' };
  global.SCENES = [
    { id: 'night', name: '夜空' },
    { id: 'water', name: '水面' },
    { id: 'city', name: '城市' },
    { id: 'lake', name: '山湖' }
  ];
})(typeof window !== 'undefined' ? window : this);
