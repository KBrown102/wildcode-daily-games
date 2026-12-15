#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""给 daily-games 的每款游戏自动打标签（画风/题材/氛围），写回 manifest.json。

用法：
  python tag_games.py            # 计算并写回 manifest（先自动备份）
  python tag_games.py --dry      # 只计算并打印报告，不写文件
  python tag_games.py --sample 40  # 额外打印前 N 个游戏的标签样本

打标依据（多路融合，按维度取分数最高前 N 个）：
  1) 元数据关键词加权：title ×3.0 / idea ×2.5 / need ×2.0 / mechanic ×1.0
  2) 源码信号：扫该游戏 index.html（pixelated / shadowBlur / clip-path 等）
  3) 调色板：解析 HTML 里的 #rrggbb，统计暖色/冷色占比 → 暖色调 / 冷色调
规则全部来自 tag-taxonomy.json，改词表即可全局生效。

人工纠偏：在同目录放 tags-override.json，形如
  { "246": {"art":["极简"], "theme":["中式古风"], "mood":["禅意"]} }
命中 override 的条目该维度直接采用人工值（不再自动计算）。
"""
import json, os, re, sys, shutil, colorsys, datetime

HERE = os.path.dirname(os.path.abspath(__file__))
MANIFEST = os.path.join(HERE, 'manifest.json')
TAXONOMY = os.path.join(HERE, 'tag-taxonomy.json')
OVERRIDE = os.path.join(HERE, 'tags-override.json')

TAG_DIMS = ('art', 'theme', 'mood')

# 复用 build_index 的玩法分类，让 manifest 里的 tags 自带 play 维度（单一事实来源）
sys.path.insert(0, HERE)
try:
    import build_index
except Exception:
    build_index = None


def load_json(path, default=None):
    try:
        with open(path, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception:
        return default


def get_html(entry):
    f = entry.get('file', '')
    p = os.path.join(HERE, 'games', f) if f else ''
    if p and os.path.exists(p):
        try:
            return open(p, 'r', encoding='utf-8', errors='ignore').read()
        except Exception:
            return ''
    return ''


def score_tag(entry, tag, weights, maxkw=3):
    """按字段加权统计某个标签的匹配强度。多个不同关键词同时命中会加分。"""
    score = 0.0
    kw_list = [k.lower() for k in tag.get('kw', [])]
    for field, w in weights.items():
        text = str(entry.get(field, '')).lower()
        if not text:
            continue
        matched = set()
        for kw in kw_list:
            if kw and kw in text:
                matched.add(kw)
        if matched:
            score += w * min(len(matched), maxkw)
    return score


def palette_temps(html):
    """粗略统计 HTML 里颜色字面量的暖/冷倾向（跳过灰阶与极亮/极暗）。"""
    if not html:
        return 0, 0
    hexes = re.findall(r'#[0-9a-fA-F]{6}\b', html)
    warm = cool = 0
    for h in hexes:
        try:
            r = int(h[1:3], 16) / 255.0
            g = int(h[3:5], 16) / 255.0
            b = int(h[5:7], 16) / 255.0
        except Exception:
            continue
        hh, ll, ss = colorsys.rgb_to_hls(r, g, b)
        if ss < 0.12 or ll < 0.08 or ll > 0.94:
            continue  # 灰阶 / 接近纯黑纯白不计
        deg = hh * 360.0
        if (0 <= deg <= 60) or (320 <= deg <= 360):
            warm += 1
        elif 180 <= deg <= 275:
            cool += 1
    return warm, cool


def source_bonus(html, tax):
    """源码特征给画风标签加分。返回 {tag: bonus}。"""
    bonus = {}
    if not html:
        return bonus
    for sig in (tax.get('sourceSignals', {}) or {}).get('art', []):
        rx = sig.get('regex')
        if not rx:
            continue
        try:
            if re.search(rx, html, re.I):
                bonus[sig['t']] = bonus.get(sig['t'], 0) + float(sig.get('bonus', 1))
        except re.error:
            pass
    return bonus


def auto_tags(entry, tax, html):
    """计算单个条目的 art/theme/mood 标签。"""
    weights = tax.get('fieldWeights', {'title': 3.0, 'idea': 2.5, 'need': 2.0, 'mechanic': 1.0})
    max_n = int(tax.get('maxTagsPerDim', 3))
    min_score = float(tax.get('minScore', 2.4))
    tags_def = tax.get('tags', {})

    src_bonus = source_bonus(html, tax)
    warm, cool = palette_temps(html)

    result = {}
    for dim in TAG_DIMS:
        scored = []
        for tag in tags_def.get(dim, []):
            s = score_tag(entry, tag, weights)
            if dim == 'art':
                s += src_bonus.get(tag['t'], 0.0)
            scored.append((tag['t'], s))

        # 调色板信号只给占优的一侧加分，避免同时贴暖/冷
        ps = tax.get('paletteSignals') or {}
        if dim == 'art' and ps:
            b = float(ps.get('bonus', 0))
            if warm >= 5 and warm > cool * 1.4:
                scored = [(t, s + (b if t == ps.get('warmTag') else 0)) for t, s in scored]
            elif cool >= 5 and cool > warm * 1.4:
                scored = [(t, s + (b if t == ps.get('coolTag') else 0)) for t, s in scored]

        passed = [(t, s) for t, s in scored if s >= min_score]
        if not passed:
            # 兜底：至少保留一个最强信号（>0.9），保证覆盖面
            best = max(scored, key=lambda kv: kv[1], default=(None, 0))
            if best[1] > 0.9:
                passed = [best]
        passed.sort(key=lambda kv: -kv[1])
        result[dim] = [t for t, s in passed[:max_n]]
    return result


def main():
    dry = '--dry' in sys.argv
    sample_n = 0
    if '--sample' in sys.argv:
        try:
            sample_n = int(sys.argv[sys.argv.index('--sample') + 1])
        except Exception:
            sample_n = 20

    tax = load_json(TAXONOMY)
    if not tax:
        print('!! 缺少 tag-taxonomy.json，无法打标')
        return
    overrides = load_json(OVERRIDE, {}) or {}
    data = load_json(MANIFEST)
    if data is None:
        print('!! 读取 manifest.json 失败')
        return

    all_entries = list(data.get('games', [])) + list(data.get('derivatives', []))
    total = len(all_entries)
    changed = 0
    override_hit = 0
    locked = 0
    from collections import Counter
    dim_counts = {d: Counter() for d in TAG_DIMS}
    coverage = {d: 0 for d in TAG_DIMS}

    for e in all_entries:
        html = get_html(e)
        # 手工锁定：manifest 里带 tagsLocked=true 的条目整条跳过重算。
        # 新游戏入库时由人/AI 按真实画面写好四维标签并加这个标记，
        # 之后重跑打标器不会冲掉（否则"入库自带标签"就是假承诺）。
        if e.get('tagsLocked') and isinstance(e.get('tags'), dict) and e['tags']:
            tags = dict(e['tags'])
            locked += 1
        else:
            auto = auto_tags(e, tax, html)
            manual = overrides.get(str(e['id'])) or {}
            tags = {}
            # play = 玩法维度（来自 build_index 的分类，单一事实来源）
            if 'play' in manual:
                tags['play'] = [str(x) for x in (manual['play'] or [])]
                override_hit += 1
            elif build_index is not None:
                try:
                    tags['play'] = [build_index.classify(e)]
                except Exception:
                    pass
            for d in TAG_DIMS:
                if d in manual:
                    tags[d] = [str(x) for x in (manual[d] or [])]
                    override_hit += 1
                else:
                    tags[d] = auto[d]

        if e.get('tags') != tags:
            e['tags'] = tags
            changed += 1
        for d in TAG_DIMS:
            if tags.get(d):
                coverage[d] += 1
            for t in tags[d]:
                dim_counts[d][t] += 1

    print('总计 %d 条，变更 %d 条，人工覆盖 %d 处，锁定跳过 %d 条' % (total, changed, override_hit, locked))
    print('覆盖率: ' + '  '.join('%s %d/%d(%.0f%%)' % (
        d, coverage[d], total, 100.0 * coverage[d] / max(total, 1)) for d in TAG_DIMS))
    for d in TAG_DIMS:
        print('  [%s] ' % d + ', '.join('%s:%d' % (t, n) for t, n in dim_counts[d].most_common(20)))

    if sample_n:
        print('\n--- 样本 ---')
        for e in all_entries[:sample_n]:
            t = e.get('tags', {})
            print('  %-4s %-16s | 画风:%s 题材:%s 氛围:%s' % (
                str(e['id']), str(e.get('title', ''))[:16],
                '/'.join(t.get('art', [])) or '-',
                '/'.join(t.get('theme', [])) or '-',
                '/'.join(t.get('mood', [])) or '-'))

    if dry:
        print('\n[dry-run] 未写入 manifest.json')
        return

    if changed:
        stamp = datetime.datetime.now().strftime('%Y%m%d-%H%M%S')
        bak = MANIFEST + '.bak-' + stamp
        shutil.copy2(MANIFEST, bak)
        with open(MANIFEST, 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
            f.write('\n')
        print('已写回 manifest.json（备份：%s）' % os.path.basename(bak))
    else:
        print('无变更，未写入。')


if __name__ == '__main__':
    main()
