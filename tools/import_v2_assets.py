# -*- coding: utf-8 -*-
"""把 AI 出好的 v2 视觉资产下载、归一化后落盘。

图标 -> icons/<folder>.webp   512x512（圆角底板已在图内）
封面 -> covers/v2/<folder>.webp  480x270（16:9，沿用站点封面体系）

URI 在 IMAGE_MAP 里按 folder 登记；重跑幂等。
"""
import io
import os
import urllib.request

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

ICON_DIR = os.path.join(ROOT, 'icons')
COVER_DIR = os.path.join(ROOT, 'covers', 'v2')
os.makedirs(ICON_DIR, exist_ok=True)
os.makedirs(COVER_DIR, exist_ok=True)

# folder -> (icon_uri, cover_uri)
IMAGE_MAP = {
    # 第一批
    '255-snake':       ('https://aka.doubaocdn.com/s/5zzV6LP9DM', 'https://aka.doubaocdn.com/s/Vsk8ZnQG1j'),
    '258-suika':       ('https://aka.doubaocdn.com/s/H8e22NUHWQ', 'https://aka.doubaocdn.com/s/xRvWW2IoRq'),
    '252-tetris':      ('https://aka.doubaocdn.com/s/wIQ553Uf1X', 'https://aka.doubaocdn.com/s/QClcS4yGE6'),
    '247-sudoku':      ('https://aka.doubaocdn.com/s/zACXQt2eOy', 'https://aka.doubaocdn.com/s/pU0IkObq9r'),
    '245-rhythmtap':   ('https://aka.doubaocdn.com/s/R70DqZ4N2n', 'https://aka.doubaocdn.com/s/8qwViDPYWd'),
    '196-fruitslice':  ('https://aka.doubaocdn.com/s/65y52seP6N', 'https://aka.doubaocdn.com/s/oRuVCpQy89'),
    # 第二批（最新 10 款，按日期倒序）
    '476-swarm-dive':  ('https://aka.doubaocdn.com/s/JMXmNKwFyX', 'https://aka.doubaocdn.com/s/VYwQ5QUZ7R'),
    '477-traffic-pulse':('https://aka.doubaocdn.com/s/qroJ36jN7N', 'https://aka.doubaocdn.com/s/gFEbcoSG8a'),
    '474-checkers':    ('https://aka.doubaocdn.com/s/1egaU0KVoc', 'https://aka.doubaocdn.com/s/ujcOiZZjqC'),
    '475-trebuchet':   ('https://aka.doubaocdn.com/s/ikcyUMNK3x', 'https://aka.doubaocdn.com/s/MuQqfnqjcG'),
    '472-tumble-tower':('https://aka.doubaocdn.com/s/tyEhfGUljC', 'https://aka.doubaocdn.com/s/5PtSDPaZ9D'),
    '473-overprint':   ('https://aka.doubaocdn.com/s/Ev8KQ6yzgh', 'https://aka.doubaocdn.com/s/DEeo25p15O'),
    '470-hoop-roll':   ('https://aka.doubaocdn.com/s/iat3pvNRuH', 'https://aka.doubaocdn.com/s/5F2AdmhwyE'),
    '471-ink-mill':    ('https://aka.doubaocdn.com/s/pl3CFgXN82', 'https://aka.doubaocdn.com/s/ZU41Iw9aVX'),
    '468-yoyo':        ('https://aka.doubaocdn.com/s/UiFwVzVLYP', 'https://aka.doubaocdn.com/s/DeZshULJr6'),
    '469-ring-toss':   ('https://aka.doubaocdn.com/s/FR40Ziwwnx', 'https://aka.doubaocdn.com/s/X7OY2X3qCm'),
}


def fetch(uri):
    req = urllib.request.Request(uri, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def save_webp(data, out_path, size, quality=82):
    img = Image.open(io.BytesIO(data)).convert('RGB')
    img = img.resize(size, Image.LANCZOS)
    img.save(out_path, 'WEBP', quality=quality, method=6)
    print('saved', os.path.relpath(out_path, ROOT), img.size)


def main():
    for folder, (icon_uri, cover_uri) in IMAGE_MAP.items():
        if icon_uri:
            save_webp(fetch(icon_uri), os.path.join(ICON_DIR, folder + '.webp'), (512, 512))
        if cover_uri:
            save_webp(fetch(cover_uri), os.path.join(COVER_DIR, folder + '.webp'), (480, 270))


if __name__ == '__main__':
    main()
