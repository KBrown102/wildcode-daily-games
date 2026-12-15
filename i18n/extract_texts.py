# -*- coding: utf-8 -*-
"""从 manifest + 各游戏源码抽取全部可译文本，产出两张 CSV 工作台。

  i18n/games.csv          —— 393 条：标题 / 一句话简介 / 设想（含多语言列）
  i18n/in-game-texts.csv  —— 游戏内部文本（HTML 文本节点 + Canvas 文案等中文字面量）

幂等：已填写的译文列会被保留（按 id / 内容哈希匹配），重复跑不会冲掉翻译。

用法：
  python i18n/extract_texts.py           # 生成 / 刷新
  python i18n/extract_texts.py --stats   # 只看统计，不写文件
"""
import csv
import hashlib
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
MANIFEST = os.path.join(ROOT, 'manifest.json')
GAMES_CSV = os.path.join(HERE, 'games.csv')
INGAME_CSV = os.path.join(HERE, 'in-game-texts.csv')

def game_path(rel):
    """物理目录已归位到 games/，但 manifest 的 file 仍是逻辑 id（不带 games/）。
    兼容尚未归位的另一台机器：根目录能找到就直接用，否则拼 games/ 前缀。"""
    p = os.path.join(ROOT, rel)
    return p if os.path.exists(p) else os.path.join(ROOT, 'games', rel)


CJK = re.compile(r'[\u4e00-\u9fa5]')
# 明显是代码/CSS/URL 的片段，不作为文案抽取
NOISE = re.compile(r'(function|return|var |const |let |\{|\}|<|>|=>|;\s*$|url\(|#[\w-]+\s*\{)')
# 常见前端实现词，抽出来也翻不出东西，跳过
SKIP_EXACT = {
    'utf-8', 'text/html', 'px', 'vh', 'vw', 'div', 'span', 'canvas', 'script', 'style',
    'button', 'input', 'hidden', 'block', 'flex', 'none', 'auto', 'ease', 'linear',
}

# 语言列：与 build_i18n.py 的 LANG_ORDER 保持一致。再加语种时两处同时加。
LANGS = ['zh', 'en', 'es', 'pt', 'ja']
EXTRA = [l for l in LANGS if l not in ('zh', 'en')]


def split_title(zh):
    """『回声 · Echo』→ ('回声', 'Echo')。只拆最后一段是拉丁文的标题。

    目的：卡片标题按当前语言单一显示——中文态只出中文，英文态出英文，
    不再出现「中文 · English」双拼。纯中文标题（如「河灯 · 流光」）原样返回。
    """
    segs = [s for s in re.split(r'\s*[·|｜/]\s*', zh) if s.strip()]
    if len(segs) < 2:
        return zh, ''
    tail = segs[-1].strip()
    latin = re.findall(r'[A-Za-z]', tail)
    if len(latin) < 3 or len(latin) < len(tail) * 0.6:
        return zh, ''
    return ' · '.join(segs[:-1]), tail


def read_csv(path):
    if not os.path.exists(path):
        return []
    with open(path, encoding='utf-8-sig', newline='') as f:
        return list(csv.DictReader(f))


def write_csv(path, fields, rows):
    with open(path, 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        w.writerows(rows)


def clean(s):
    return re.sub(r'\s+', ' ', s or '').strip()


def has_cjk(s):
    return bool(CJK.search(s or ''))


def text_key(game_id, text):
    h = hashlib.sha1(text.encode('utf-8')).hexdigest()[:8]
    return 'g%s.%s' % (game_id, h)


# ---------------------------------------------------------------- games.csv
def build_games():
    """以 file 为唯一键（manifest 里 64/254/262/342 存在 id 撞号，用 id 会串味）。"""
    data = json.load(open(MANIFEST, encoding='utf-8'))
    games = data.get('games', [])
    derivs = data.get('derivatives', [])
    prev = {r.get('key', ''): r for r in read_csv(GAMES_CSV)}

    rows, seen = [], set()
    for group, kind in ((games, 'game'), (derivs, 'derivative')):
        for g in group:
            rel = str(g.get('file', ''))
            if not rel or rel in seen:
                continue
            seen.add(rel)
            p = prev.get(rel, {})
            tz_raw = clean(g.get('title'))
            tz, en_tail = split_title(tz_raw)
            row = {
                'key': rel,
                'id': str(g.get('id', '')),
                'folder': g.get('folder') or rel.split('/')[0],
                'kind': kind,
                'file': rel,
                'title_zh': tz,
                # 中文标题里自带的英文名（如『回声 · Echo』的 Echo）直接落到 title_en，零成本且准确
                'title_en': clean(p.get('title_en')) or en_tail,
                'need_zh': clean(g.get('need')),
                'need_en': clean(p.get('need_en')),
                'idea_zh': clean(g.get('idea')),
                'idea_en': clean(p.get('idea_en')),
                'status': clean(p.get('status')),  # done / reviewing / 留空
            }
            for l in EXTRA:
                for f in ('title', 'need', 'idea'):
                    row['%s_%s' % (f, l)] = clean(p.get('%s_%s' % (f, l)))
            rows.append(row)
    return rows


# --------------------------------------------------- in-game-texts.csv
def extract_from_file(path):
    """抽取一个游戏文件里的可译文本：HTML 文本节点 + 中文字符串字面量（含 Canvas fillText）。"""
    src = open(path, encoding='utf-8', errors='ignore').read()
    out = []

    # 1) HTML 文本节点（去掉 script/style/注释后）
    body = re.sub(r'<script[\s\S]*?</script>', ' ', src, flags=re.I)
    body = re.sub(r'<style[\s\S]*?</style>', ' ', body, flags=re.I)
    body = re.sub(r'<!--[\s\S]*?-->', ' ', body)
    for t in re.findall(r'>([^<>{}]{1,120})<', body):
        out.append(t)

    # 2) 中文字符串字面量（含 fillText / textContent / 提示语）
    for t in re.findall(r'''['"`]([^'"`\n]{1,120}?)['"`]''', src):
        if has_cjk(t):
            out.append(t)

    # 3) placeholder / title / aria-label 等属性
    for attr in ('placeholder', 'title', 'aria-label'):
        for t in re.findall(attr + r'\s*=\s*["\']([^"\']{1,80})["\']', src):
            if has_cjk(t):
                out.append(t)

    seen, items = set(), []
    for raw in out:
        t = clean(raw)
        if not t or len(t) > 120 or not has_cjk(t):
            continue
        if t in seen or t in SKIP_EXACT or NOISE.search(t):
            continue
        seen.add(t)
        items.append(t)
    return items


def build_ingame():
    data = json.load(open(MANIFEST, encoding='utf-8'))
    allg = data.get('games', []) + data.get('derivatives', [])
    prev = {}
    for r in read_csv(INGAME_CSV):
        prev[r.get('key', '')] = r

    rows, seen_key = [], set()
    for g in allg:
        gid = str(g.get('id', ''))
        rel = str(g.get('file', ''))
        if not rel:
            continue
        path = game_path(rel)
        if not os.path.exists(path):
            continue
        for t in extract_from_file(path):
            k = text_key(gid, t)
            if k in seen_key:
                continue
            seen_key.add(k)
            p = prev.get(k, {})
            row = {'key': k, 'game_id': gid, 'file': rel, 'zh': t}
            for l in LANGS:
                if l != 'zh':
                    row[l] = clean(p.get(l))
            row['status'] = clean(p.get('status'))
            rows.append(row)
    return rows


def main():
    stats_only = '--stats' in sys.argv
    g_rows = build_games()
    in_rows = build_ingame()

    n = max(len(g_rows), 1)
    print('games.csv         %4d 条｜标题 / 简介 / 设想 已译：' % len(g_rows))
    for l in LANGS:
        if l == 'zh':
            continue
        t = sum(1 for r in g_rows if r.get('title_' + l))
        nd = sum(1 for r in g_rows if r.get('need_' + l))
        i = sum(1 for r in g_rows if r.get('idea_' + l))
        print('  %-2s  %d / %d ｜ %d / %d ｜ %d / %d' % (l, t, n, nd, n, i, n))
    print('in-game-texts.csv %4d 条｜已译：' % len(in_rows))
    for l in LANGS:
        if l == 'zh':
            continue
        print('  %-2s  %d' % (l, sum(1 for r in in_rows if r.get(l))))

    if stats_only:
        return
    g_fields = ['key', 'id', 'folder', 'kind', 'file',
                'title_zh', 'title_en', 'need_zh', 'need_en', 'idea_zh', 'idea_en']
    for l in EXTRA:
        g_fields += ['title_' + l, 'need_' + l, 'idea_' + l]
    g_fields.append('status')
    write_csv(GAMES_CSV, g_fields, g_rows)
    write_csv(INGAME_CSV, ['key', 'game_id', 'file'] + LANGS + ['status'], in_rows)
    print('已写出:')
    print('  ' + GAMES_CSV)
    print('  ' + INGAME_CSV)


if __name__ == '__main__':
    main()
