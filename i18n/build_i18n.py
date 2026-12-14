# -*- coding: utf-8 -*-
"""把 i18n/*.csv 编译成站点运行时数据 ../i18n-data.js。

流程：改 CSV（Excel 直接编辑）→ python i18n/build_i18n.py → 主页生效。
支持任意多语言：CSV 里多一列（ja / ko …），这里自动识别并进入语言切换列表。

用法：
  python i18n/build_i18n.py            # 编译
  python i18n/build_i18n.py --check    # 只检查缺译，不写文件
"""
import csv
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'i18n-data.js')
STRINGS = os.path.join(HERE, 'strings.csv')
TAXONOMY = os.path.join(HERE, 'taxonomy.csv')
GAMES = os.path.join(HERE, 'games.csv')

DEFAULT_LANG = 'zh'
META_COLS = {'key', 'id', 'folder', 'kind', 'status', 'file', 'game_id', 'dim', 'group', 'note'}

# 语言顺序与显示名。加语种只需在这两个字典 + 各 CSV 加一列，index.html 不用改。
LANG_ORDER = ['zh', 'en', 'es', 'pt', 'ja']
LANG_SHORT = {'zh': '中文', 'en': 'EN', 'es': 'ES', 'pt': 'PT', 'ja': 'JA'}
LANG_NAME = {'zh': '中文', 'en': 'English', 'es': 'Español', 'pt': 'Português', 'ja': '日本語'}
LANG_HTML = {'zh': 'zh-CN', 'en': 'en', 'es': 'es', 'pt': 'pt-BR', 'ja': 'ja'}


def read_csv(path):
    if not os.path.exists(path):
        return [], []
    with open(path, encoding='utf-8-sig', newline='') as f:
        r = csv.DictReader(f)
        return list(r), (r.fieldnames or [])


def langs_of(fields):
    """从列名推断语言：ui 那张是 key,group,zh,en,note；games 是 title_zh/title_en…"""
    out = []
    for f in fields:
        if f in META_COLS:
            continue
        if '_' in f:
            suf = f.rsplit('_', 1)[-1]
            if len(suf) == 2 and suf not in out:
                out.append(suf)
        elif len(f) <= 5 and f not in out:
            out.append(f)
    if DEFAULT_LANG not in out:
        out.insert(0, DEFAULT_LANG)
    return [DEFAULT_LANG] + sorted([x for x in out if x != DEFAULT_LANG])


def build():
    # ---------- UI 文案 ----------
    s_rows, s_fields = read_csv(STRINGS)
    ui = {}
    dup = []
    seen = set()
    for r in s_rows:
        k = (r.get('key') or '').strip()
        if not k:
            continue
        if k in seen:
            dup.append(k)
        seen.add(k)
        for lang in langs_of(s_fields):
            v = (r.get(lang) or '').strip()
            if not v:
                continue
            ui.setdefault(lang, {})[k] = v

    # ---------- 标签词表 ----------
    t_rows, t_fields = read_csv(TAXONOMY)
    tax = {}
    for r in t_rows:
        dim = (r.get('dim') or '').strip()
        key = (r.get('key') or '').strip()
        if not dim or not key:
            continue
        full = dim + '|' + key
        for lang in langs_of(t_fields):
            v = (r.get(lang) or '').strip()
            if v:
                tax.setdefault(lang, {})[full] = v

    # ---------- 游戏元信息 ----------
    g_rows, g_fields = read_csv(GAMES)
    glangs = langs_of(g_fields)
    games = {}
    for r in g_rows:
        # 以 key（= file 路径）为唯一键：manifest 存在 id 撞号，用 id 会串味
        gk = (r.get('key') or r.get('file') or '').strip()
        if not gk:
            continue
        for lang in glangs:
            item = {}
            for f in ('title', 'need', 'idea'):
                v = (r.get('%s_%s' % (f, lang)) or '').strip()
                if v:
                    item[f] = v
            if item:
                games.setdefault(gk, {})[lang] = item

    langs = [l for l in LANG_ORDER if l in set(list(ui) + list(tax) + glangs)]
    for l in sorted(set(list(ui) + list(tax) + glangs)):
        if l not in langs:
            langs.append(l)   # CSV 里出现了未登记的新语种也带上，不丢数据
    data = {
        'version': 2,
        'default': DEFAULT_LANG,
        'langs': langs,
        'langShort': {l: LANG_SHORT.get(l, l.upper()) for l in langs},
        'langName': {l: LANG_NAME.get(l, l.upper()) for l in langs},
        'langHtml': {l: LANG_HTML.get(l, l) for l in langs},
        'ui': ui,
        'tax': tax,
        'games': games,
    }
    return data, s_rows, g_rows, dup


def report(data, s_rows, g_rows, dup):
    langs = [l for l in data['langs'] if l != DEFAULT_LANG]
    total_ui = len(s_rows)
    print('站点文案 %d 条' % total_ui)
    for l in langs:
        done = sum(1 for r in s_rows if (r.get(l) or '').strip())
        print('  %-3s %d/%d (%.0f%%)' % (l, done, total_ui, 100.0 * done / max(total_ui, 1)))
    print('标签词表 %d 条' % sum(1 for _ in data['tax'].get(DEFAULT_LANG, {})))
    for l in langs:
        print('  %-3s %d 条' % (l, len(data['tax'].get(l, {}))))
    print('游戏元信息 %d 条' % len(g_rows))
    for l in langs:
        t = sum(1 for r in g_rows if (r.get('title_' + l) or '').strip())
        n = sum(1 for r in g_rows if (r.get('need_' + l) or '').strip())
        print('  %-3s 标题 %d/%d ｜简介 %d/%d' % (l, t, len(g_rows), n, len(g_rows)))
    if dup:
        print('⚠ 重复 key %d 个: %s' % (len(dup), ', '.join(dup[:5])))


def main():
    data, s_rows, g_rows, dup = build()
    report(data, s_rows, g_rows, dup)
    if '--check' in sys.argv:
        return
    js = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('/* 自动生成，请勿手改 —— 源文件: i18n/strings.csv, i18n/taxonomy.csv, i18n/games.csv\n')
        f.write('   重新生成: python i18n/build_i18n.py */\n')
        f.write('window.I18N = ' + js + ';\n')
    print('wrote %s (%d bytes)' % (OUT, len(js.encode('utf-8'))))


if __name__ == '__main__':
    main()
