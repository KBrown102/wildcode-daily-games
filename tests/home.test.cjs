// 首页 / 多语言 / 标签筛选 的桩 DOM 断言测试。
// 不启动浏览器：把 data + 内联脚本塞进 node 的假 document 里跑真断言。
//
//   node tests/home.test.cjs
//
// 覆盖：发现页结构、多形态卡片、hover 层、单一语言标题、五语种切换、
//       分类浏览页、搜索跳转、四维标签交集、收藏、布局切换。
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const els = {};
function mkEl(id) {
  const cl = {
    _s: new Set(),
    add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); },
    toggle(c, v) { if (v === undefined) { this._s.has(c) ? this._s.delete(c) : this._s.add(c); } else { v ? this._s.add(c) : this._s.delete(c); } },
    contains(c) { return this._s.has(c); },
  };
  return {
    id, innerHTML: '', textContent: '', value: '', className: '', dataset: {}, style: {}, title: '',
    classList: cl,
    querySelector() { return mkEl('qs'); }, querySelectorAll() { return []; },
    closest() { return mkEl('cl'); }, scrollTo() {}, focus() {},
    setAttribute(k, v) { this['_a' + k] = v; }, getAttribute(k) { return this['_a' + k] || null; },
  };
}
global.document = {
  title: '', documentElement: { lang: '' },
  getElementById(id) { return els[id] || (els[id] = mkEl(id)); },
  querySelector() { return mkEl('q'); }, querySelectorAll() { return []; },
  addEventListener() {}, createElement() { return mkEl('c'); },
};
global.localStorage = {
  _m: {}, getItem(k) { return (k in this._m) ? this._m[k] : null; },
  setItem(k, v) { this._m[k] = String(v); }, removeItem(k) { delete this._m[k]; },
};
global.navigator = { language: 'zh-CN' };
global.scrollTo = () => {};
// index.html renderBrowse 用 matchMedia 判窄屏（2026-11-28 起）——桩按桌面宽屏返回
global.matchMedia = (q) => ({ matches: false, media: String(q), addEventListener() {}, removeEventListener() {} });
global.addEventListener = () => {};   // index.html 顶层注册了 resize 监听
global.window = global;

eval(fs.readFileSync(path.join(ROOT, 'i18n-data.js'), 'utf8'));
eval(fs.readFileSync(path.join(ROOT, 'games-data.js'), 'utf8'));
if (!global.GAMES_DATA) throw new Error('GAMES_DATA 未加载');
if (!global.I18N) throw new Error('I18N 未加载');

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const m = html.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/);
if (!m) throw new Error('未找到内联脚本');

const API = ['T','TX','titleOf','needOf','catOf','tagLineOf','dimLabel','renderHome','renderBrowse',
  'setLang','renderLangMenu','setTag','clearAllTags','setFilter','setSort','setLayout',
  'goBrowse','goHome','goFilterFav','filteredGames','state','GAMES','TAG_DIMS','TAG_INDEX','LANGS',
  'gcardHTML','heroHTML','sectionHTML','catGridHTML','hashPicks','heroGames','hoverTags','thumbBg',
  'coverBg','coverImg','coverPath','gradOf','railStepPx','railGo','railGlide','railSync','initRails','RAILS',
  'isFav','toggleFav','onSearch','onSheetInput','imeStart','imeEnd','imeComposingEcho'];
const code = m[1] + '\n;globalThis.__api={' + API.join(',') + ',LANG_get:()=>LANG' +
  '};';
new Function(code)();
const A = global.__api;

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  \u2713 ' + name); }
  else { fail++; console.log('  \u2717 ' + name + (extra === undefined ? '' : '  → ' + extra)); }
}
const view = () => els['view'].innerHTML;

console.log('=== 数据与多语言基础 ===');
ok('游戏条目 488', A.GAMES.length === 488, A.GAMES.length);
ok('五语种', A.LANGS.join(',') === 'zh,en,es,pt,ja', A.LANGS.join(','));
ok('默认中文', A.LANG_get() === 'zh', A.LANG_get());
ok('四维标签', A.TAG_DIMS.map(d => d.key).join(',') === 'play,art,theme,mood');
ok('站点文案 117 条 × 5 语种', Object.keys(global.I18N.ui.es || {}).length === 117);
ok('标签词表 5 语种齐全', ['zh','en','es','pt','ja'].every(l => Object.keys(global.I18N.tax[l] || {}).length === 57));

console.log('\n=== 发现页结构 ===');
A.renderHome();
let v = view();
ok('有 Hero 轮播', v.includes('class="carousel"'));
ok('轮播 5 张 slide', (v.match(/class="slide/g) || []).length === 5, (v.match(/class="slide/g) || []).length);
ok('轮播有圆点指示', v.includes('class="dots"'));
ok('轮播有"立即游玩"按钮', v.includes('立即游玩'));
ok('分区：今天玩什么（bento）', v.includes('今天玩什么'));
ok('分区：编辑精选', v.includes('编辑精选'));
ok('分区：按玩法逛逛', v.includes('按玩法逛逛'));
ok('分区：换个口味', v.includes('换个口味'));
ok('分区横滑容器 rail', (v.match(/class="rail"/g) || []).length >= 2, (v.match(/class="rail"/g) || []).length);
ok('分类入口网格', v.includes('class="catgrid"'));
ok('分类卡带计数', /class="cnum">\d+</.test(v));
ok('无旧版 .card 结构', !v.includes('class="card'));
ok('卡片总量 >= 24', (v.match(/class="gcard/g) || []).length >= 24, (v.match(/class="gcard/g) || []).length);

console.log('\n=== 卡片形态与 hover ===');
const g = A.GAMES.find(x => x.kind !== '衍生');
const c1 = A.gcardHTML(g);
ok('卡片含缩略图路径 thumbs/', c1.includes('thumbs/'), c1.slice(0, 120));
ok('卡片含玩法角标', c1.includes('class="corner"'));
ok('卡片含 hover 浮层', c1.includes('class="hov"'));
ok('hover 有播放按钮', c1.includes('class="hplay"'));
ok('hover 有标签和日期', c1.includes('class="htags"') && c1.includes('class="hdate"'));
ok('卡片有收藏心形', c1.includes('data-fav'));
const big = A.gcardHTML(g, 'big');
ok('big 变体带 big 类', big.includes('gcard big'));
ok('wide / tall 变体可生成',
  A.gcardHTML(g, 'wide').includes('gcard wide') && A.gcardHTML(g, 'tall').includes('gcard tall'));

console.log('\n=== 单一语言标题 ===');
const echo = A.GAMES.find(x => (x.title || '').includes('Echo')) || A.GAMES[0];
ok('中文标题不含英文原名', !/[A-Za-z]{4,}/.test(A.titleOf(echo)), A.titleOf(echo));
ok('数据原值仍带英文（证明是翻译层清洗的）', /[A-Za-z]{4,}/.test(echo.title), echo.title);
A.setLang('en');
ok('切英文后标题走英文', /[A-Za-z]/.test(A.titleOf(echo)), A.titleOf(echo));
A.setLang('zh');

console.log('\n=== 五语种切换 ===');
for (const [l, expectBtn] of [['en','EN'],['es','ES'],['pt','PT'],['ja','JA'],['zh','中文']]) {
  A.setLang(l);
  ok('切到 ' + l + ' 按钮显示 ' + expectBtn, els['langBtn'].textContent.indexOf(expectBtn) === 0, els['langBtn'].textContent);
}
A.setLang('en');
A.renderHome();
ok('英文分区标题 Editor picks', view().includes('Editor picks'));
ok('英文 hero Featured', view().includes('Featured'));
ok('英文分类网格标题', view().includes('Browse by genre'));
ok('localStorage 记住语言', localStorage.getItem('dg:lang') === 'en');
A.setLang('es');
A.renderHome();
ok('西语 Selección 分区', view().includes('Selección del editor'));
A.setLang('ja');
A.renderHome();
ok('日语 編集部のピック 分区', view().includes('編集部のピック'));
A.setLang('zh');
A.renderHome();
ok('切回中文正常', view().includes('今天玩什么') && A.LANG_get() === 'zh');

console.log('\n=== 语言菜单 ===');
A.renderLangMenu();
const menu = els['langMenu'].innerHTML;
ok('菜单 5 项', (menu.match(/class="litem/g) || []).length === 5, (menu.match(/class="litem/g) || []).length);
ok('菜单含语言全名', menu.includes('Español') && menu.includes('Português') && menu.includes('日本語'));
ok('当前语言打勾', menu.includes('✓'));

console.log('\n=== 分类浏览页 ===');
A.goBrowse('cat', '解谜');
ok('视图切到 browse', A.state.view === 'browse', A.state.view);
ok('mode=cat', A.state.mode === 'cat');
let bv = view();
ok('标题为分类名', bv.includes('<h1>解谜</h1>'));
const puzzleN = A.GAMES.filter(x => (x.cat || '治愈休息') === '解谜').length;
ok('计数 = ' + puzzleN + ' 款', bv.includes(puzzleN + ' 款游戏'), bv.match(/\d+ 款游戏/));
ok('只出解谜卡', A.filteredGames().every(x => (x.cat || '治愈休息') === '解谜'));
ok('有视图切换按钮', bv.includes('class="vsw"'));
ok('有排序下拉（自绘 dd-menu）', bv.includes('id="sortMenu"'));
ok('有四维标签面板', bv.includes('class="tagpanel"') && bv.includes('玩法') && bv.includes('氛围'));
A.setLayout('list');
ok('列表布局生效', view().includes('class="grid list"'));
A.setLayout('grid');

console.log('\n=== 标签筛选（交集） ===');
A.goBrowse('all');
const total = A.filteredGames().length;
ok('全部 = 488', total === 488, total);
A.setTag('art', '光影粒子');
const n1 = A.filteredGames().length;
ok('单维筛选生效', n1 > 0 && n1 < total, n1);
A.setTag('theme', '自然山水');
const n2 = A.filteredGames().length;
ok('跨维取交集（变少）', n2 > 0 && n2 <= n1, n2 + ' vs ' + n1);
ok('结果同时满足两个维度', A.filteredGames().every(x =>
  (x.tags.art || []).includes('光影粒子') && (x.tags.theme || []).includes('自然山水')));
A.clearAllTags();
ok('清空恢复 488', A.filteredGames().length === 488);

console.log('\n=== 搜索 ===');
A.goHome();
els['q'].value = '解谜';
A.onSearch();
ok('搜索自动跳浏览页', A.state.view === 'browse', A.state.view);
ok('搜索有结果', A.filteredGames().length > 0, A.filteredGames().length);
ok('标题显示关键词', view().includes('解谜'));
els['q'].value = '';
A.onSearch();

console.log('\n=== 输入法回车 / 组合态兜底 ===');
ok('#qs 回车带组合态判断', /onkeydown="[^"]*imeComposingEcho/.test(html));
ok('#qs 有 compositionstart/end', /oncompositionstart="imeStart\(\)"/.test(html) &&
  /oncompositionend="imeEnd\(\)"/.test(html));
ok('首页不再有 ?v2=1 / 预览分支痕迹', !html.includes('?v2=1') &&
  !html.includes('v2Preview') && !html.includes('V2_COVERS'));
ok('isComposing 的 Enter 被挡', A.imeComposingEcho({ key:'Enter', isComposing:true }) === true);
ok('keyCode===229 的 Enter 被挡', A.imeComposingEcho({ key:'Enter', keyCode:229 }) === true);
A.imeStart();
ok('组合中普通 Enter 被挡', A.imeComposingEcho({ key:'Enter' }) === true);
const beforeImeView = view();
global.document.getElementById('qs').value = 'fang'; A.onSheetInput();
ok('组合途中不逐字重渲染（state.q 仍同步）', view() === beforeImeView && A.state.q === 'fang');
A.imeEnd();
ok('compositionend 后 50ms 内补发的 Enter 被挡', A.imeComposingEcho({ key:'Enter' }) === true);
const realNow = Date.now; Date.now = () => realNow() + 100;
ok('窗口过后正常 Enter 放行', A.imeComposingEcho({ key:'Enter' }) === false);
Date.now = realNow;

console.log('\n=== 收藏 ===');
const target = A.GAMES[5];
A.toggleFav(target.file);
ok('收藏写入', A.isFav(target.file));
A.goHome();
ok('首页出现"我的收藏"分区', view().includes('我的收藏'));
A.goFilterFav();
ok('收藏页只显示 1 条', A.filteredGames().length === 1, A.filteredGames().length);
A.toggleFav(target.file);
ok('取消收藏', !A.isFav(target.file));

console.log('\n=== 稳定性 ===');
let crash = 0;
for (const l of ['zh','en','es','pt','ja']) {
  try { A.setLang(l); A.renderHome(); A.goBrowse('new'); A.renderGame ? 0 : 0; A.goHome(); }
  catch (e) { crash++; console.log('    ' + l + ' 崩了: ' + e.message); }
}
ok('五语种反复渲染无异常', crash === 0);
ok('hashPicks 稳定（两次一致）',
  JSON.stringify(A.hashPicks(6, 0).map(x => x.file)) === JSON.stringify(A.hashPicks(6, 0).map(x => x.file)));
ok('hashPicks 不与日期序完全相同',
  A.hashPicks(6, 0)[0].file !== A.GAMES.slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0].file);
const hg = A.heroGames();
ok('hero 5 个且不重复', hg.length === 5 && new Set(hg.map(x => x.file)).size === 5, hg.length);
ok('hero 排除水墨/极简', hg.every(x => {
  const art = (x.tags && x.tags.art) || [];
  return art.indexOf('水墨国风') < 0 && art.indexOf('极简') < 0;
}));

console.log('\n=== 封面体系（封面做主图 / 截图做 hover 预览）===');
const gWithThumb = A.GAMES.find(g => g.thumb === 1);
const gNoThumb = A.GAMES.find(g => g.thumb === 0);
ok('数据带 cover 标记', A.GAMES.every(g => g.cover === 0 || g.cover === 1));
ok('数据带 thumb 标记', A.GAMES.every(g => g.thumb === 0 || g.thumb === 1));
ok('全库都有封面', A.GAMES.every(g => g.cover === 1));
ok('card 默认背景走 covers/', A.coverBg(gWithThumb).includes('covers/'));
ok('card 默认背景不再引用 thumbs/', !A.coverBg(gWithThumb).includes('thumbs/'));
ok('预览背景走 thumbs/', A.thumbBg(gWithThumb).includes('thumbs/'));
ok('cover===0 时不发图片请求', !A.coverBg(Object.assign({}, gWithThumb, { cover: 0 })).includes('url('),
  A.coverBg(Object.assign({}, gWithThumb, { cover: 0 })));
ok('thumb===0 时不发图片请求', !A.thumbBg(Object.assign({}, gWithThumb, { thumb: 0 })).includes('url('));
ok('缺图仍保留渐变兜底', A.coverBg(Object.assign({}, gWithThumb, { cover: 0, thumb: 0 })).includes('linear-gradient'));
if (gWithThumb) ok('有截图的卡片渲染 .pv 预览层', A.gcardHTML(gWithThumb, '').includes('class="pv"'));
if (gNoThumb) ok('无截图的卡片不渲染 .pv（避免 404）', !A.gcardHTML(gNoThumb, '').includes('class="pv"'));
ok('封面与预览是两张不同的图', A.coverBg(gWithThumb) !== A.thumbBg(gWithThumb));

console.log('\n=== V2 封面正式上线（16 款已覆盖进 covers/，无预览分支）===');
const gV2 = A.GAMES.find(g => g.file && g.file.indexOf('477-traffic-pulse/') === 0);
const gOld = A.GAMES.find(g => g.file && g.file.indexOf('001-karesansui/') === 0);
const v2f = fs.readdirSync(path.join(ROOT, 'covers', 'v2')).filter(f => f.endsWith('.webp'));
ok('16 张样张与上线封面逐张字节一致', v2f.length === 16 && v2f.every(f =>
  fs.readFileSync(path.join(ROOT, 'covers', 'v2', f)).equals(
    fs.readFileSync(path.join(ROOT, 'covers', f)))), JSON.stringify(v2f.length));
ok('预览分支已移除（无 v2Preview / V2_COVERS）', A.v2Preview === undefined && A.V2_COVERS === undefined);
ok('coverPath 恒走 covers/', A.coverPath(gV2) === 'covers/477-traffic-pulse.webp' &&
  A.coverPath(gOld) === 'covers/001-karesansui.webp');
ok('coverBg 双层：封面 + 渐变兜底',
  A.coverBg(gV2).includes('covers/477-traffic-pulse.webp') && A.coverBg(gV2).includes('linear-gradient'));
ok('coverImg 不带 onerror 回落', !A.coverImg(gV2).includes('onerror') &&
  A.coverImg(gV2).includes('src="covers/477-traffic-pulse.webp"'));
ok('cover===0 仍不输出 img', A.coverImg(Object.assign({}, gV2, { cover: 0 })) === '');

console.log('\n=== 横向列表翻页 ===');
const sec = A.sectionHTML('ui.sec.new', A.GAMES.slice(0, 6), {});
ok('分区输出 railwrap 包裹', sec.includes('class="railwrap"'));
ok('分区输出左按钮', sec.includes('railbtn prev'));
ok('分区输出右按钮', sec.includes('railbtn next'));
ok('左按钮初始为 .off（到端隐藏）', /railbtn prev off/.test(sec));
ok('按钮用 SVG 箭头而非文字', sec.includes('<svg viewBox="0 0 24 24"') && !sec.includes('>‹<'));
ok('rail 元素仍在（原生滚动保底，触摸/滚轮可用）', sec.includes('class="rail"'));
ok('空列表不输出分区', A.sectionHTML('ui.sec.new', [], {}) === '');

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
