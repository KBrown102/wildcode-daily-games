#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""从 manifest.json 生成 daily-games/games-data.js（供 index.html 的 SPA 加载游戏列表）。
以后每新增一款小游戏，把信息写进 manifest.json 后，跑一次本脚本即可同步到主页。
用法：python build_index.py

注意：index.html 现在是单页应用（SPA）框架，由本脚本只生成数据文件，
不再被本脚本覆盖。游戏列表通过 <script src="games-data.js"> 加载，
兼容 file:// 与 http:// 两种打开方式。

分类（cat）说明：
- 按玩法细分为 20 个类目（合成 / 塔防 / 切水果 / 幸存者 / 收纳 / 消除 / 射击 / 弹球弹射 /
  跑酷跳跃 / 解谜 / 物理 / 音乐音游 / 竞速 / 经营模拟 / 绘画创作 / 棋牌 / 反应街机 /
  放置挂机 / 养成 / 文字）外加默认的「治愈休息」（禅意治愈向）。
- 仅当 manifest 条目自带的 cat 属于上述类目时才优先采用；历史遗留的杂类 cat 一律忽略，
  改由关键词重算，避免污染。
- 分类仅用于主页浏览筛选项，不影响其它逻辑；改规则后重跑本脚本即可全量刷新。
"""
import json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
MANIFEST = os.path.join(HERE, 'manifest.json')
OUT = os.path.join(HERE, 'games-data.js')

# 分类优先级（先匹配到的生效）；关键词对标题+简介+玩法+设想做不区分大小写匹配。
# 设计要点：只用「明确指向某玩法」的多字/精准关键词，避免裸单字（消/塔/叠/画/切/花/诗/接住
# 等）误伤禅意治愈类。若 manifest 自带 cat 且属于本规范类目，则优先采用（便于人工纠偏）；
# 其余历史遗留的杂类 cat（如「塔防策略」「物理弹射」）一律忽略，改由关键词重算。
CAT_RULES = [
    # 棋牌提到最前：避免「五子棋」被后面的塔防(防守)/合成等抢走（如 246 五子棋）。
    # 关键词必须精准到游戏名（五子棋/四子棋/黑白棋），禁用裸「棋/牌/卡/纸牌」——
    # 否则会误吸禅意游戏里的「门牌号/招牌/工牌/令牌/棋盘/围棋/琴棋书画」等子串。
    # 全库目前无扑克/麻将/卡牌类游戏，故不写这些词（写「麻将」会误吸 239 连连看）。
    ('棋牌',      ['五子棋', '四子棋', '黑白棋', 'gomoku', 'chess', 'card', '叠峰']),
    # 塔防提到合成之前：避免「波次/防守」被合成(合并,index0)抢走（如 275 藤守）。
    # 塔防只用「明确塔防/防守类」精准词；禁用贪心的「防守/守护/防御/守城/开火/守卫」——
    # 否则会误吸禅意游戏里「守住微光/守护/防御」等诗意文案（如 297 落沙·引猫夜、299 归架）。
    ('塔防',      ['塔防', '守塔', '防御塔', '炮塔', '列阵', '波次', '防线', '塔防类']),
    ('合成',      ['2048', 'merge', 'watermelon', '西瓜游戏', '合并', 'combine', '合成大']),
    ('切水果',    ['切水果', '水果', '果刃', 'slice', 'fruit', '切开', '削', '削切']),
    ('幸存者',    ['幸存', '割草', '吸血鬼', 'survivor', '刷怪', '自动攻击', '清屏', '弹幕生存', '暗潮幸存']),
    ('收纳',      ['收纳', '整理', '收拾', '归类', '摆放', '便当', '归架', '归位']),
    # 去掉贪心词：'三连'（赛车/彩环的连击）、'化光'（诗意「化作光」）、'横竖'（织锦/窗棂）
    ('消除',      ['三消', '消消', '连消', '对对碰', 'match', '连连看', '消除类', '消行', '满一行', '消砖', '同色消除', '消掉', '宝石', '拼消', '交换相邻']),
    ('射击',      ['射击', '打靶', '枪', 'shoot', '打飞机', '弹幕', '飞弹', '脉冲', '发射', '飞船', '射击类', '弹弓射']),
    ('弹球弹射',  ['弹球', '弹射', '弹弓', '台球', '桌球', '保龄', '弹珠', '斯诺克', '撞球', 'pool', 'ball', '挡板', '碎砖', '砖块', '小球', '弹起', '推杆', '高尔夫', '钉板', '投篮', '篮']),
    ('解谜',      ['解谜', '谜题', 'puzzle', '机关', '迷宫', '推箱', '拼图', '连线', '找茬', '翻转', '汉诺', '华容', '猜', '数独', '数织', '拼板', '皮影', '撕', '拼贴', '折光', '旋转对齐', '对齐', '排序', '滑块', 'nonogram', '连句', '拼句', '连字']),
    ('物理',      ['物理', '重力', '平衡', '堆叠', 'stack', '落体', '叠塔', '杠杆', '力矩', '倾角', '推台', '天平', '天秤', '力学', '回落', '垒石']),
    ('音乐音游',  ['音游', '音乐', '节奏', 'rhythm', '弹奏', '颂钵', '调子', '唱片', '音疗', '节拍', '鼓点', '律动', '旋律', '合声', '音游类']),
    ('竞速',      ['竞速', '赛车', 'racing', '跑道', '漂移', '车流', '霓虹疾途']),
    ('经营模拟',  ['经营', '模拟', '养殖', '农场', '种田', '开店', '摆摊', 'landfold', '工坊', '匠坊', '挖矿', '冶炼', 'terraform', '养殖场', '炼']),
    ('绘画创作',  ['绘画', '创作', '涂', 'draw', 'diy', '捏', '拓', '窗花', '折纸', '3d', '无人机', '模拟器', '视频', '陶', '塑', '拉坯', '书法', '临帖', '水墨', '油画', '插画', '烟花', '糖纸']),
    # 反应街机提到跑酷跳跃之前：避免「戳/敲」被裸「跑」抢走（如 263 戳戳乐）。
    ('反应街机',  ['反应', '街机', '躲避', '闪避', 'tap', 'arcade', '卡准', '甜区', '戳', '敲', '贪吃蛇', '接球', '序列', '记忆', 'memory', '光阵']),
    # 跑酷跳跃只用精准词；禁用裸「跑/跳/蹦」——否则会误吸大量禅意游戏里
    # 「跑/跳/蹦」等诗意动作描写（如 57 身、92 捎、228 扫雷、230 推箱子、263 戳戳乐）。
    ('跑酷跳跃',  ['跑酷', '跳跃', '平台', 'parkour', '疾奔', '跑酷类']),
    ('放置挂机',  ['放置挂机', 'idle', '挂机']),
    ('养成',      ['养成', '培育', '进化', '孵化', '养殖', '生物', '生态', '鲸', '蟹', '苗', '种植', '生长', '藤', '养成类']),
    ('文字',      ['文字', '成语', '填字', 'word', '诗句']),
    ('钓鱼',      ['钓鱼', '垂钓', 'fish', 'angling', '渔', '钓', 'angler']),
]
DEFAULT_CAT = '治愈休息'

# 主页分类展示顺序（仅出现在数据中的才会渲染；catList 会自动过滤空类）
CAT_ORDER = ['治愈休息', '合成', '塔防', '切水果', '幸存者', '收纳', '消除', '射击',
             '弹球弹射', '跑酷跳跃', '解谜', '物理', '音乐音游', '竞速', '经营模拟',
             '绘画创作', '棋牌', '卡牌', '反应街机', '放置挂机', '养成', '文字', '钓鱼']


def _match(blob):
    for cat, kws in CAT_RULES:
        for kw in kws:
            if kw.lower() in blob:
                return cat
    return None


# 仅看标题的判定（标题是游戏自报玩法的最强信号，不会被诗意玩法文案污染）。
# 用于裸字关键词：跑酷的「跳/蹦」、棋牌的「棋/牌」——这些字在玩法文案里极常见，
# 但几乎不会出现在禅意游戏的标题（标题是单字诗意词）。注意：裸「跑」不能用，
# 因为 170「搁·先搁着也不跑」这种禅意标题含「跑」字（意为“不肯走”，非跑酷）。
TITLE_RULES = [
    ('跑酷跳跃', ['跳', '蹦', 'stride']),
    ('棋牌',     ['棋', '牌']),
]


def classify(entry):
    """返回分类字符串。纯关键词分类——manifest 自带的 cat 历史遗留错误较多，不再信任。
    判定分三级：
    ① 仅用标题匹配 TITLE_RULES（标题自报玩法最可靠，且不会被诗意文案污染）；
    ② 再用「标题+玩法」(最可靠正文) 匹配 CAT_RULES；
    ③ 最后用「需求+设想」(诗意文案) 兜底。
    这样既能借设想补盲，又避免设想/文案里的「守护/跑/跳」等词把无关游戏误吸入塔防/跑酷。"""
    title = str(entry.get('title', '')).lower()
    for cat, kws in TITLE_RULES:
        for kw in kws:
            if kw.lower() in title:
                return cat
    primary = title + ' ' + str(entry.get('mechanic', '')).lower()
    hit = _match(primary)
    if hit:
        return hit
    secondary = str(entry.get('need', '')).lower() + ' ' + str(entry.get('idea', '')).lower()
    hit = _match(secondary)
    if hit:
        return hit
    return DEFAULT_CAT


def _load_taxonomy():
    """读取标签体系（维度顺序与中文名）；缺失时用内置兜底。"""
    p = os.path.join(HERE, 'tag-taxonomy.json')
    try:
        with open(p, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception:
        return None


def keyf(e):
    try:
        return (0, float(e['n']))
    except Exception:
        return (1, str(e['n']))


def build():
    with open(MANIFEST, 'r', encoding='utf-8') as f:
        data = json.load(f)

    tax = _load_taxonomy() or {}
    dim_list = tax.get('dimensions') or [
        {'key': 'play', 'label': '玩法'}, {'key': 'art', 'label': '画风'},
        {'key': 'theme', 'label': '题材'}, {'key': 'mood', 'label': '氛围'},
    ]
    dims = [d['key'] for d in dim_list]
    dim_labels = {d['key']: d.get('label', d['key']) for d in dim_list}

    entries = []
    _seen = set()

    def add(src, kind_key, kind_label):
        for g in src:
            # file 是逻辑 id（不含物理前缀）；物理目录 games/ 只在前端 gameSrc() 拼一次。
            # 若 manifest 里误写成 games/xxx，分享链接、收藏 key、i18n key 会一起漂掉，
            # 所以在这里直接报错，而不是静默生成一份看着正常的数据。
            f = str(g.get('file') or '')
            if f.startswith('games/') or f.startswith('games\\'):
                raise ValueError('manifest.file 不能带 games/ 前缀: ' + f)
            key = (kind_key, str(g['id']))
            if key in _seen:
                continue  # manifest 内重复 id 去重，避免主页出现重复卡片
            _seen.add(key)
            locked = g.get('tagsLocked') is True
            mcat = g.get('cat')
            if locked and mcat in CAT_ORDER:
                # 锁定条目：以 manifest 自带的 cat + 四维标签为准（人工纠偏，符合 tagsLocked 约定）
                cat = mcat
                raw = g.get('tags') or {}
                tags = {k: [str(x) for x in (raw.get(k) or [])] for k in dims}
                if not tags.get('play'):
                    tags['play'] = [cat]
            else:
                cat = classify(g)
                raw = g.get('tags') or {}
                tags = {k: [str(x) for x in (raw.get(k) or [])] for k in dims}
                # 玩法维度始终以 cat（build_index 的权威分类）为准，避免与 manifest 手写值冲突
                tags['play'] = [cat]
            e = {'n': g['id'], 'title': g['title'], 'date': g['date'],
                 'file': g['file'], 'kind': kind_label, 'cat': cat, 'tags': tags}
            # 竖屏设计稿（固定 W×H + 等比缩放的游戏）：前端详情页据此改用竖屏 iframe 框。
            # 数据只在 manifest 里维护一次，避免前端硬编码清单随新增游戏漂移。
            portrait = g.get('portrait')
            if isinstance(portrait, dict) and portrait.get('w') and portrait.get('h'):
                e['portrait'] = {'w': int(portrait['w']), 'h': int(portrait['h'])}
            entries.append(e)

    add(data.get('games', []), 'g', 'game')
    add(data.get('derivatives', []), 'd', '衍生')

    entries.sort(key=keyf)

    hues = [168, 350, 10, 145, 275, 28]
    for i, e in enumerate(entries):
        e['hue'] = hues[i % len(hues)]

    # 封面/预览图是否存在：前端据此决定要不要发 url() 请求。
    # 不标这个的话，缺图那几款会在控制台刷 ERR_FILE_NOT_FOUND（虽然渐变兜底不破版）。
    for e in entries:
        folder = (e.get('file') or '').split('/')[0]
        e['cover'] = 1 if folder and os.path.exists(os.path.join(HERE, 'covers', folder + '.webp')) else 0
        e['thumb'] = 1 if folder and os.path.exists(os.path.join(HERE, 'thumbs', folder + '.webp')) else 0

    # ---- 聚合动态标签索引：主页只读此索引渲染筛选标签，新标签自动出现 ----
    from collections import Counter
    tag_counters = {d: Counter() for d in dims}
    for e in entries:
        for d in dims:
            for t in e['tags'].get(d, []):
                tag_counters[d][t] += 1

    tag_index = {}
    for d in dims:
        items = list(tag_counters[d].items())
        if d == 'play':
            # 玩法按 CAT_ORDER 展示顺序，再按数量
            order = {c: i for i, c in enumerate(CAT_ORDER)}
            items.sort(key=lambda kv: (order.get(kv[0], 999), -kv[1]))
        else:
            items.sort(key=lambda kv: (-kv[1], kv[0]))
        if d == 'play':
            # 分类卡底图（tools/make_covers.py --cats 生成）：有图才发请求，缺图走渐变
            tag_index[d] = [{'t': t, 'n': n,
                             'img': 1 if os.path.exists(os.path.join(HERE, 'covers', 'cat-' + t + '.webp')) else 0}
                            for t, n in items]
        else:
            tag_index[d] = [{'t': t, 'n': n} for t, n in items]

    tag_meta = {'dimensions': [{'key': d, 'label': dim_labels.get(d, d), 'order': i + 1}
                               for i, d in enumerate(dims)]}

    GAMES_JS = json.dumps(entries, ensure_ascii=False)
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('window.GAMES_DATA = ' + GAMES_JS + ';\n')
        f.write('window.TAG_INDEX = ' + json.dumps(tag_index, ensure_ascii=False) + ';\n')
        f.write('window.TAG_META = ' + json.dumps(tag_meta, ensure_ascii=False) + ';\n')

    # 输出分布，便于核对
    dist = Counter(e['cat'] for e in entries)
    print('wrote', OUT, 'with', len(entries), 'entries')
    print('分类分布:', dict(dist))
    for d in dims:
        n_tagged = sum(1 for e in entries if e['tags'].get(d))
        print('标签维度 %-6s: %d 个标签, 覆盖 %d/%d 条目' %
              (dim_labels.get(d, d), len(tag_index[d]), n_tagged, len(entries)))
    return entries, tag_index


if __name__ == '__main__':
    build()
