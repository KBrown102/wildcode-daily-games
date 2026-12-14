# -*- coding: utf-8 -*-
"""程序化生成游戏封面（covers/<folder>.webp），不再拿游戏内截图当封面。

为什么不用截图：大量游戏的画面主体就是文字面板/仪表盘，缩到 250px 宽后只剩
一堆看不清的小字，既没有辨识度也不像"封面"。

设计取向 —— 硬边几何海报（Bauhaus / 瑞士国际主义那一挂）：
  画风标签 (tags.art) → 决定配色 + 质感 + 可用的构图模板
  玩法类目 (cat)      → 决定主形（圆/三角/方/胶囊/箭头/六边）
  folder 哈希         → 决定构图随机量（位置/角度/层数/翻转/色序），同一款永远一致

不用"中心发光球 + 同心圆"那套：缩到卡片尺寸全糊成一团、彼此分不出来。
硬边几何 + 大色块撞色 + 单一主形，在 176px 宽的窄屏卡片上也读得出结构。

标题文字不进图 —— 卡片下方和 Hero 里本来就有 HTML 标题，图里再写字等于把
多语言问题搬进图片（5 个语种要出 5 套图）。所以封面是纯视觉构图。

产物：covers/<folder>.webp（480x270，质量 82）
      thumbs/<folder>.webp 保持不动，改为鼠标悬浮时的"游戏内画面预览"。

用法：
  python tools/make_covers.py                # 只补缺失的（幂等，新增游戏只出新的）
  python tools/make_covers.py --force        # 全部重出
  python tools/make_covers.py --only=001-karesansui,390-xxx
  python tools/make_covers.py --preview=24   # 按画风轮转取样，一屏看全 10 种美术方向
  python tools/make_covers.py --report       # 只打印覆盖情况
"""
import glob
import hashlib
import json
import math
import os
import random
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

try:
    from PIL import Image
except ImportError:
    sys.exit('缺少 Pillow，请先执行：python -m pip install pillow')

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT_DIR = os.path.join(ROOT, 'covers')
DATA_JS = os.path.join(ROOT, 'games-data.js')

W, H = 480, 270
COLS, ROWS = 4, 6
PER_PAGE = COLS * ROWS
QUALITY = 82


# ---------------------------------------------------------------- 基础工具
def find_chrome():
    env = os.environ.get('CHROME_EXE')
    if env and os.path.exists(env):
        return env
    pats = [
        os.path.expanduser('~/AppData/Local/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell.exe'),
        os.path.expanduser('~/AppData/Local/ms-playwright/chromium_headless_shell-*/*/headless_shell.exe'),
    ]
    for p in pats:
        hits = sorted(glob.glob(p))
        if hits:
            return hits[-1]
    from shutil import which
    for name in ('chrome-headless-shell', 'chromium', 'google-chrome'):
        w = which(name)
        if w:
            return w
    return None


def load_games():
    raw = open(DATA_JS, encoding='utf-8').read()
    i = raw.index('GAMES_DATA')
    i = raw.index('[', i)
    obj, _ = json.JSONDecoder().raw_decode(raw, i)
    # manifest 覆写：per-game coverTpl 等手写字段（games-data.js 不透传的字段从这里补）
    try:
        entries = json.load(open(os.path.join(ROOT, 'manifest.json'), encoding='utf-8')).get('games', [])
        byf = {e.get('folder'): e for e in entries}
        for g in obj:
            e = byf.get((g.get('file') or '').split('/')[0])
            if e and e.get('coverTpl') is not None:
                g['coverTpl'] = e['coverTpl']
    except Exception:
        pass
    return obj


def load_tag_index():
    raw = open(DATA_JS, encoding='utf-8').read()
    i = raw.index('TAG_INDEX')
    i = raw.index('{', i)
    obj, _ = json.JSONDecoder().raw_decode(raw, i)
    return obj


def hsl(h, s, l, a=1.0):
    h = int(h) % 360
    if a >= 1:
        return 'hsl(%d,%d%%,%d%%)' % (h, s, l)
    return 'hsla(%d,%d%%,%d%%,%.2f)' % (h, s, l, a)


def seed_of(folder):
    return int(hashlib.md5(folder.encode('utf-8')).hexdigest()[:12], 16)


# ---------------------------------------------------------------- 画风 → 配色
STYLE_MAP = {
    '霓虹赛博': 'neon', '像素': 'pixel', '水墨国风': 'ink', '极简': 'minimal',
    '手绘涂鸦': 'sketch', '剪纸纸感': 'paper', '光影粒子': 'glow', '卡通可爱': 'cute',
    '暖色调': 'warm', '冷色调': 'cool',
}
STYLE_ORDER = ['水墨国风', '极简', '霓虹赛博', '像素', '手绘涂鸦', '剪纸纸感',
               '卡通可爱', '光影粒子', '冷色调', '暖色调']


def pick_style(tags):
    art = (tags or {}).get('art') or []
    for a in art:
        if a in STYLE_MAP:
            return STYLE_MAP[a]
    for a in STYLE_ORDER:
        if a in art:
            return STYLE_MAP[a]
    return 'warm'


# 色相池：刻意避开 60~150 的黄绿/草绿区间 —— 这一带做纯色大块很容易显脏显旧。
HUE_POOL = {
    'warm':    [6, 14, 22, 30, 38, 46],
    'cool':    [172, 184, 196, 208, 220, 236],
    'glow':    [176, 190, 204, 246, 268, 288, 302, 316, 330],
    'paper':   [8, 20, 32, 44, 172, 188, 200, 214, 236, 258, 280, 296, 314, 330],
    'minimal': [188, 200, 214, 232, 258, 280, 300, 320, 340],
    'sketch':  [8, 20, 32, 44, 176, 196, 214, 240, 268, 296],
}


def pick_hue(style, sd, fallback):
    pool = HUE_POOL.get(style)
    if not pool:
        return fallback
    return pool[sd % len(pool)]


def palette(style, h):
    """返回 bg1/bg2（同色系深浅）+ c[4]（主形配色，亮→深）+ ink + light。"""
    h = h % 360
    if style == 'warm':
        k = 16 + h % 26                       # 橙 → 金
        return dict(bg1=hsl(k - 8, 52, 11), bg2=hsl(k + 4, 48, 20),
                    c=[hsl(k, 96, 57), hsl(k + 10, 94, 72), hsl(k - 16, 82, 47), hsl(k - 6, 58, 30)],
                    ink='#ffffff', light=False)
    if style == 'cool':
        k = 198 + h % 34
        return dict(bg1=hsl(k, 62, 8), bg2=hsl(k + 6, 58, 18),
                    c=[hsl(k, 92, 62), hsl(k + 10, 94, 79), hsl(k - 14, 74, 45), hsl(k + 62, 72, 62)],
                    ink='#ffffff', light=False)
    if style == 'glow':
        k = h % 360
        return dict(bg1='#07060f', bg2=hsl(k, 42, 12),
                    c=[hsl(k, 96, 66), hsl(k - 46, 92, 62), hsl(k + 46, 92, 62), hsl(k + 8, 60, 40)],
                    ink='#ffffff', light=False)
    if style == 'neon':
        return dict(bg1='#09031a', bg2='#170833',
                    c=['#FF2FD0', '#22E0FF', '#FFE45E', '#7B4CFF'],
                    ink='#ffffff', light=False)
    if style == 'ink':
        return dict(bg1='#F4EDDF', bg2='#E3D8C1',
                    c=['#211E19', '#4A4238', '#B03A2C', '#8C8474'],
                    ink='#2a2622', light=True)
    if style == 'minimal':
        return dict(bg1='#0B0C10', bg2='#171A22',
                    c=['#EDEDF0', hsl(h, 46, 58), '#9AA3AF', '#3A414C'],
                    ink='#ffffff', light=False)
    if style == 'paper':
        k = h % 360
        return dict(bg1='#FCF4E4', bg2='#F3E5CA',
                    c=[hsl(k, 72, 50), hsl(k + 46, 80, 64), hsl(k + 178, 50, 40),
                       hsl(k + 196, 34, 24)],
                    ink='#2a2622', light=True)
    if style == 'pixel':
        return dict(bg1='#14102A', bg2='#231A47',
                    c=['#FFD93D', '#4ADE80', '#F472B6', '#38BDF8'],
                    ink='#ffffff', light=False)
    if style == 'sketch':
        return dict(bg1='#FAF5EA', bg2='#EEE4CF',
                    c=['#2E2B26', hsl(h, 56, 48), '#DC6B3A', '#2F6B72'],
                    ink='#2a2622', light=True)
    if style == 'cute':
        return dict(bg1='#FFECF4', bg2='#E7F3FF',
                    c=['#FF7AA8', '#69C9FF', '#FFD166', '#9B7BFF'],
                    ink='#3a2a33', light=True)
    return dict(bg1='#1a0c05', bg2='#331407', c=['#FF8B3D', '#FFC46B', '#E8503A', '#8A3A16'],
                ink='#ffffff', light=False)


# ---------------------------------------------------------------- 主形（玩法意象）
SHAPE_BY_CAT = {
    # 键必须与 build_index.py 的 CAT_ORDER 完全一致（21 个类目），
    # 早期按 manifest 里的手写 cat 写映射，结果 97% 匹配不上、主形全走随机。
    '解谜': 'circle', '治愈休息': 'circle', '弹球弹射': 'circle', '绘画创作': 'circle',
    '反应街机': 'tri', '切水果': 'tri', '物理': 'tri', '幸存者': 'tri',
    '经营模拟': 'square', '合成': 'square', '收纳': 'square', '消除': 'square',
    '棋牌': 'square', '卡牌': 'square', '文字': 'square',
    '音乐音游': 'capsule', '养成': 'capsule', '放置挂机': 'capsule',
    '竞速': 'arrow', '跑酷跳跃': 'arrow',
    '射击': 'hex', '塔防': 'hex',
    '钓鱼': 'capsule',
}
SHAPES = ['circle', 'tri', 'square', 'capsule', 'arrow', 'hex']


def pick_shape(cat, rnd):
    return SHAPE_BY_CAT.get(cat) or rnd.choice(SHAPES)


def shape_svg(kind, cx, cy, s, fill, rot=0, op=1.0):
    if kind == 'circle':
        el = '<circle cx="%.1f" cy="%.1f" r="%.1f"/>' % (cx, cy, s)
    elif kind == 'tri':
        el = '<polygon points="%.1f,%.1f %.1f,%.1f %.1f,%.1f"/>' % (
            cx, cy - s * 1.06, cx + s * 0.98, cy + s * 0.72, cx - s * 0.98, cy + s * 0.72)
    elif kind == 'square':
        el = '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="%.1f"/>' % (
            cx - s * 0.88, cy - s * 0.88, s * 1.76, s * 1.76, s * 0.12)
    elif kind == 'capsule':
        el = '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="%.1f"/>' % (
            cx - s * 0.44, cy - s * 1.28, s * 0.88, s * 2.56, s * 0.44)
    elif kind == 'arrow':
        el = '<polygon points="%.1f,%.1f %.1f,%.1f %.1f,%.1f %.1f,%.1f %.1f,%.1f %.1f,%.1f %.1f,%.1f"/>' % (
            cx - s * 0.95, cy - s * 0.52, cx + s * 0.1, cy - s * 0.52, cx + s * 0.1, cy - s * 0.95,
            cx + s, cy, cx + s * 0.1, cy + s * 0.95, cx + s * 0.1, cy + s * 0.52, cx - s * 0.95, cy + s * 0.52)
    else:  # hex
        pts = []
        for i in range(6):
            a = math.radians(60 * i - 90)
            pts.append('%.1f,%.1f' % (cx + math.cos(a) * s, cy + math.sin(a) * s))
        el = '<polygon points="%s"/>' % ' '.join(pts)
    tr = ' transform="rotate(%.1f %.1f %.1f)"' % (rot, cx, cy) if abs(rot) > 0.5 else ''
    return '<g fill="%s" opacity="%.2f"%s>%s</g>' % (fill, op, tr, el)


def place_shape(sh, rnd, c, base_s):
    """主形落位：55% 居中偏侧 / 25% 角落小件 / 20% 超尺寸裁切。
       三者混排才不会满屏"正中一个圆"。"""
    m = rnd.random()
    if m < 0.55:
        cx, cy = W * rnd.uniform(0.30, 0.70), H * rnd.uniform(0.32, 0.60)
        s = base_s * rnd.uniform(0.82, 1.14)
    elif m < 0.80:
        cx = W * rnd.choice([rnd.uniform(0.09, 0.20), rnd.uniform(0.80, 0.93)])
        cy = H * rnd.uniform(0.22, 0.74)
        s = base_s * rnd.uniform(0.40, 0.66)
    else:
        cx = W * rnd.uniform(0.10, 0.90)
        cy = H * rnd.uniform(0.12, 0.88)
        s = base_s * rnd.uniform(1.75, 2.9)
    return shape_svg(sh, cx, cy, s, c[rnd.randrange(4)], rnd.uniform(-20, 20))


def overprint(p, rnd, sh, light):
    """叠印层：半透明几何压在成品上，做出"印刷套色"的层次。"""
    out = []
    for _ in range(rnd.choice([1, 1, 2])):
        kind = rnd.choice(['bar', 'ring', 'dot', 'shape', 'bar'])
        col = p['c'][rnd.randrange(4)]
        # 浅底用 multiply 会把色块压浑，透明度得收一档
        op = rnd.uniform(0.10, 0.22) * (0.62 if light else 1.0)
        if kind == 'bar':
            vertical = rnd.random() < 0.5
            if vertical:
                out.append('<rect x="%.0f" y="%.0f" width="%.1f" height="%.0f" fill="%s" opacity="%.2f"/>'
                           % (W * rnd.uniform(0.02, 0.86), H * rnd.uniform(-0.1, 0.5),
                              rnd.uniform(6, 22), H * 1.2, col, op))
            else:
                out.append('<rect x="%.0f" y="%.0f" width="%d" height="%.1f" fill="%s" opacity="%.2f"/>'
                           % (W * rnd.uniform(-0.1, 0.5), H * rnd.uniform(0.02, 0.86),
                              W * 1.2, rnd.uniform(6, 22), col, op))
        elif kind == 'ring':
            out.append('<circle cx="%.0f" cy="%.0f" r="%.0f" fill="none" stroke="%s" '
                       'stroke-width="%.1f" opacity="%.2f"/>'
                       % (W * rnd.uniform(0.1, 0.9), H * rnd.uniform(0.1, 0.9),
                          rnd.uniform(30, 110), col, rnd.uniform(6, 14), op * 1.6))
        elif kind == 'dot':
            out.append('<circle cx="%.0f" cy="%.0f" r="%.0f" fill="%s" opacity="%.2f"/>'
                       % (W * rnd.uniform(0.05, 0.95), H * rnd.uniform(0.1, 0.9),
                          rnd.uniform(10, 46), col, op * 1.5))
        else:
            out.append(shape_svg(sh, W * rnd.uniform(0.08, 0.92), H * rnd.uniform(0.1, 0.9),
                                 rnd.uniform(22, 52), col, rnd.uniform(-30, 30), op * 1.2))
    blend = 'multiply' if light else 'screen'  # 浅底叠色、深底提亮
    return '<g style="mix-blend-mode:%s">%s</g>' % (blend, ''.join(out))


# ---------------------------------------------------------------- 构图模板
def t_split(p, rnd, sh, defs, uid):
    """斜切分割 + 主形压在交界处。最"海报"的一张。"""
    c = p['c']
    flip = rnd.random() < 0.5
    cut = rnd.uniform(0.34, 0.62)
    band = rnd.uniform(0.16, 0.30)
    out = []
    if flip:
        out.append('<path d="M0,%d L%d,0 L%d,0 L0,%d Z" fill="%s" opacity=".92"/>'
                   % (H * (cut + band), W * 0.42, W, W * cut, c[0]))
        out.append('<path d="M%d,0 L%d,0 L%d,%d L%d,%d Z" fill="%s" opacity=".55"/>'
                   % (W * 0.42, W, W, W * cut, W * 0.42, H * (cut + band), c[1]))
    else:
        out.append('<path d="M0,%d L%d,0 L%d,0 L0,%d Z" fill="%s" opacity=".92"/>'
                   % (H * cut, W, W, H * (cut - band), c[0]))
        out.append('<path d="M0,%d L%d,0 L%d,0 L0,%d Z" fill="%s" opacity=".5"/>'
                   % (H * (cut - band), W, W, H * (cut - band * 2), c[1]))
    out.append(place_shape(sh, rnd, c, rnd.uniform(46, 66)))
    out.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="1.2" opacity=".28"/>'
               % (W * 0.06, H * 0.9, W * 0.94, H * 0.1, p['ink']))
    return ''.join(out)


def t_arch(p, rnd, sh, defs, uid):
    """拱门：从地面长出来的大拱（36% 概率双拱）。"""
    c = p['c']
    out = []
    dual = rnd.random() < 0.36
    if dual:
        specs = [(W * rnd.uniform(0.26, 0.34), rnd.uniform(64, 82), rnd.uniform(0.42, 0.56), c[0], 0.95),
                 (W * rnd.uniform(0.62, 0.74), rnd.uniform(74, 96), rnd.uniform(0.30, 0.44), c[2], 0.9)]
    else:
        specs = [(W * rnd.uniform(0.38, 0.62), rnd.uniform(78, 108), rnd.uniform(0.36, 0.56), c[0], 0.95)]
    for cx, r, topf, col, op in specs:
        top = H * topf
        out.append('<path d="M%.1f,%d L%.1f,%.1f A %.1f %.1f 0 0 1 %.1f,%.1f L%.1f,%d Z" fill="%s" opacity="%.2f"/>'
                   % (cx - r, H, cx - r, top, r, r, cx + r, top, cx + r, H, col, op))
        out.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity=".95"/>'
                   % (cx, top + r * 0.52, r * 0.40, c[2] if col == c[0] else c[1]))
        out.append(shape_svg(sh, cx, top + r * 0.52, r * 0.21, p['bg1'], 0, 0.9))
    w2 = rnd.uniform(10, 18)
    out.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" opacity=".5"/>'
               % (W * rnd.uniform(0.04, 0.14), H * rnd.uniform(0.50, 0.66), w2, H, c[1]))
    out.append('<rect x="0" y="%d" width="%d" height="%d" fill="%s" opacity=".18"/>'
               % (H * 0.86, W, H * 0.14, c[3]))
    return ''.join(out)


def t_sun(p, rnd, sh, defs, uid):
    """大日/月 + 层叠山峦。自然题材最吃这一套。"""
    c = p['c']
    out = []
    sx, sy = W * rnd.uniform(0.30, 0.72), H * rnd.uniform(0.32, 0.48)
    sr = rnd.uniform(52, 76)
    out.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity=".96"/>' % (sx, sy, sr, c[0]))
    out.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="none" stroke="%s" stroke-width="1.6" opacity=".30"/>'
               % (sx, sy, sr + 16, p['ink']))
    layers = rnd.choice([2, 3])
    for i in range(layers):
        base = H * (0.60 + i * (0.24 / max(1, layers - 1) if layers > 1 else 0))
        amp = rnd.uniform(16, 40) * (1 - i * 0.22)
        ph = rnd.uniform(0, 6.28)
        n = 26
        pts = ['M-2,%d' % H]
        for k in range(n + 1):
            x = -2 + (W + 4) * k / float(n)
            y = base - abs(math.sin(ph + k * 0.55)) * amp
            pts.append('L%.1f,%.1f' % (x, y))
        pts.append('L%d,%d Z' % (W + 2, H))
        out.append('<path d="%s" fill="%s" opacity="%.2f"/>'
                   % (' '.join(pts), c[1 + i] if i < 3 else c[3], 0.42 + i * 0.24))
    out.append(place_shape(sh, rnd, c, rnd.uniform(20, 34)))
    return ''.join(out)


def t_iso(p, rnd, sh, defs, uid):
    """等轴测方块堆叠：有体积感，适合策略/建造/像素。"""
    c = p['c']
    out = []
    cx = W * rnd.uniform(0.42, 0.60)
    cy = H * rnd.uniform(0.44, 0.56)
    s = rnd.uniform(38, 50)

    def block(bx, by, bs, ct, cl, cr):
        top = '<polygon points="%.1f,%.1f %.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="%s" opacity=".96"/>' % (
            bx, by - bs, bx + bs * 1.7, by - bs * 0.5, bx, by, bx - bs * 1.7, by - bs * 0.5, ct)
        left = '<polygon points="%.1f,%.1f %.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="%s" opacity=".96"/>' % (
            bx - bs * 1.7, by - bs * 0.5, bx, by, bx, by + bs * 1.1, bx - bs * 1.7, by + bs * 0.6, cl)
        right = '<polygon points="%.1f,%.1f %.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="%s" opacity=".96"/>' % (
            bx + bs * 1.7, by - bs * 0.5, bx, by, bx, by + bs * 1.1, bx + bs * 1.7, by + bs * 0.6, cr)
        return left + right + top

    out.append(block(cx + s * 1.5, cy + s * 0.5, s * 0.62, c[3], c[2], c[1]))
    out.append(block(cx - s * 1.3, cy + s * 0.9, s * 0.62, c[3], c[2], c[1]))
    out.append(block(cx, cy - s * 0.4, s, c[1], c[0], c[2]))
    out.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity=".8"/>'
               % (cx + s * 1.9, cy - s * 1.7, rnd.uniform(12, 22), c[2]))
    return ''.join(out)


def t_stripes(p, rnd, sh, defs, uid):
    """粗斜条 + 圆形镂空。动感最强，适合动作/竞速/竞技。"""
    c = p['c']
    out = []
    ang = rnd.choice([-22, -14, 14, 22])
    gap = rnd.uniform(44, 58)
    th = rnd.uniform(20, 30)
    cx, cy = W * rnd.uniform(0.42, 0.62), H * rnd.uniform(0.40, 0.58)
    cr = rnd.uniform(62, 86)
    inner = []
    k = 0
    y = -120.0
    while y < H + 160:
        inner.append('<rect x="-140" y="%.1f" width="%d" height="%.1f" fill="%s" opacity="%.2f"/>'
                     % (y, W + 280, th, c[k % 3], 0.55 if k % 3 else 0.9))
        y += gap
        k += 1
    defs.append('<mask id="%smk"><rect width="%d" height="%d" fill="#fff"/>'
                '<circle cx="%.1f" cy="%.1f" r="%.1f" fill="#000"/></mask>'
                % (uid, W, H, cx, cy, cr))
    out.append('<g transform="rotate(%d %.1f %.1f)" mask="url(#%smk)">%s</g>'
               % (ang, W / 2.0, H / 2.0, uid, ''.join(inner)))
    out.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="none" stroke="%s" stroke-width="2" opacity=".34"/>'
               % (cx, cy, cr, p['ink']))
    out.append(shape_svg(sh, cx, cy, cr * 0.42, c[2], rnd.uniform(-14, 14)))
    return ''.join(out)


def t_orbit(p, rnd, sh, defs, uid):
    """一条粗弧带划过画面 + 实心球。干净、有速度感。"""
    c = p['c']
    out = []
    x0 = W * rnd.uniform(-0.20, 0.05)
    y0 = H * rnd.uniform(1.02, 1.35)
    rx, ry = W * rnd.uniform(0.62, 0.86), H * rnd.uniform(0.78, 1.15)
    sw = rnd.uniform(20, 32)
    out.append('<path d="M%.1f,%.1f A %.1f %.1f 0 0 1 %.1f,%.1f" fill="none" stroke="%s" '
               'stroke-width="%.1f" stroke-linecap="round" opacity=".95"/>'
               % (x0, y0, rx, ry, x0 + rx * 1.62, y0 - ry * 0.92, c[0], sw))
    out.append('<path d="M%.1f,%.1f A %.1f %.1f 0 0 1 %.1f,%.1f" fill="none" stroke="%s" '
               'stroke-width="%.1f" stroke-linecap="round" opacity=".55"/>'
               % (x0 - 26, y0 + 40, rx * 1.1, ry * 1.1, x0 + rx * 1.5, y0 - ry * 1.15, c[3], sw * 0.55))
    t = rnd.uniform(0.48, 0.72)
    bx = x0 + rx * 1.62 * t
    by = y0 - ry * 0.92 * t - math.sin(math.pi * t) * ry * 0.34
    out.append(shape_svg(sh, bx, by, rnd.uniform(30, 44), c[2], rnd.uniform(-20, 20)))
    for _ in range(3):
        out.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="%.2f"/>'
                   % (W * rnd.uniform(0.08, 0.92), H * rnd.uniform(0.12, 0.88),
                      rnd.uniform(4, 11), c[1], rnd.uniform(0.35, 0.9)))
    return ''.join(out)


def t_grid(p, rnd, sh, defs, uid):
    """瑞士网格 + 大色块。极简/极客气质。"""
    c = p['c']
    out = []
    gx = rnd.uniform(30, 44)
    out.append('<rect x="0" y="0" width="%d" height="%d" fill="url(#%sgr)" opacity=".85"/>' % (W, H, uid))
    bx, by = W * rnd.uniform(0.30, 0.52), H * rnd.uniform(0.22, 0.40)
    bw = rnd.uniform(120, 168)
    bh = rnd.uniform(96, 130)
    out.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" opacity=".95"/>'
               % (bx, by, bw, bh, c[0]))
    out.append(shape_svg(sh, bx + bw * 0.5, by + bh * 0.5, min(bw, bh) * 0.30, p['bg1'], 0, 0.92))
    out.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" opacity=".8"/>'
               % (bx + bw + gx * 0.5, by + bh * 0.55, gx * 1.6, bh * 0.45, c[2]))
    for k in range(4):
        ww = bw * rnd.choice([1.0, 0.82, 0.64, 0.42])
        out.append('<rect x="%.1f" y="%.1f" width="%.1f" height="2.2" fill="%s" opacity="%.2f"/>'
                   % (bx, by + bh + 14 + k * 11, ww, p['ink'], 0.42 - k * 0.08))
    out.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" opacity=".7"/>'
               % (bx - gx * 1.4, by + bh * 0.18, gx * 0.8, gx * 0.8, c[1]))
    return ''.join(out)


def t_wave(p, rnd, sh, defs, uid):
    """粗波浪横带／竖带，从一侧往上叠。适合音乐/节奏/禅意。"""
    c = p['c']
    out = []
    vert = rnd.random() < 0.34
    layers = rnd.choice([3, 4])
    for i in range(layers):
        frac = 0.44 + i * (0.56 / layers)
        amp = rnd.uniform(12, 30)
        ph = rnd.uniform(0, 6.28) + i * 0.7
        n = 30
        if not vert:
            base = H * frac
            d = ['M-2,%d' % (H + 2)]
            for k in range(n + 1):
                x = -2 + (W + 4) * k / float(n)
                d.append('L%.1f,%.1f' % (x, base - math.sin(ph + k * 0.42) * amp))
            d.append('L%d,%d Z' % (W + 2, H + 2))
        else:
            base = W * (1.0 - frac * 0.9)
            d = ['M%d,-2' % (W + 2)]
            for k in range(n + 1):
                y = -2 + (H + 4) * k / float(n)
                d.append('L%.1f,%.1f' % (base - math.sin(ph + k * 0.42) * amp * 0.8, y))
            d.append('L%d,%d Z' % (W + 2, H + 2))
        out.append('<path d="%s" fill="%s" opacity="%.2f"/>'
                   % (' '.join(d), c[min(i, 3)], 0.92 - i * 0.10))
    out.append(place_shape(sh, rnd, c, rnd.uniform(26, 40)))
    return ''.join(out)


def t_rings(p, rnd, sh, defs, uid):
    """硬边粗圆环组：图形最"海报"，缩到卡片还认得出。"""
    c = p['c']
    out = []
    cx, cy = W * rnd.uniform(0.34, 0.66), H * rnd.uniform(0.40, 0.60)
    base = rnd.uniform(44, 66)
    n = rnd.choice([3, 4, 5])
    step = rnd.uniform(0.46, 0.66)
    for i in range(n):
        r = base + i * base * step
        out.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="none" stroke="%s" '
                   'stroke-width="%.1f" opacity="%.2f"/>'
                   % (cx, cy, r, c[i % 4], rnd.uniform(9, 17), 0.95 - i * 0.13))
    out.append(shape_svg(sh, cx, cy, base * 0.46, c[2], rnd.uniform(-18, 18)))
    return ''.join(out)


# ---------------------------------------------------------------- 画风 → 模板偏好
TEMPLATE_POOL = {
    'warm': ['sun', 'wave', 'arch', 'rings'],
    'cool': ['orbit', 'wave', 'sun', 'rings'],
    'glow': ['orbit', 'rings', 'wave', 'sun'],
    'neon': ['stripes', 'orbit', 'grid', 'rings'],
    'ink': ['sun', 'arch', 'rings', 'grid'],
    'minimal': ['grid', 'orbit', 'split', 'rings'],
    'paper': ['arch', 'stripes', 'wave', 'rings'],
    'pixel': ['iso', 'stripes', 'grid', 'split'],
    'sketch': ['sun', 'wave', 'split', 'arch'],
    'cute': ['sun', 'arch', 'iso', 'rings'],
}
TEMPLATES = dict(split=t_split, arch=t_arch, sun=t_sun, iso=t_iso, stripes=t_stripes,
                 orbit=t_orbit, grid=t_grid, wave=t_wave, rings=t_rings)


# ---------------------------------------------------------------- 质感层
def texture(style, p, rnd, uid):
    out = []
    if style == 'neon':
        out.append('<rect width="%d" height="%d" fill="url(#%ssc)" opacity=".26"/>' % (W, H, uid))
        for i in range(8):
            y = H * 0.70 + i * i * 2.1
            out.append('<line x1="0" y1="%.1f" x2="%d" y2="%.1f" stroke="%s" stroke-width="1" opacity="%.2f"/>'
                       % (y, W, y, p['c'][1], 0.22 - i * 0.02))
    elif style == 'pixel':
        out.append('<rect width="%d" height="%d" fill="url(#%ssc)" opacity=".34"/>' % (W, H, uid))
        for i in range(5):
            x = rnd.randrange(0, W // 12) * 12
            out.append('<rect x="%d" y="0" width="12" height="%d" fill="%s" opacity=".10"/>'
                       % (x, H, p['c'][0]))
    elif style == 'ink':
        out.append('<rect width="%d" height="%d" fill="url(#%spp)" opacity=".5"/>' % (W, H, uid))
        out.append('<rect x="%d" y="%d" width="30" height="30" fill="%s" opacity=".9"/>'
                   % (W - 54, H - 54, p['c'][2]))
    elif style == 'minimal':
        out.append('<rect x="22" y="22" width="%d" height="%d" fill="none" stroke="%s" '
                   'stroke-width="1" opacity=".18"/>' % (W - 44, H - 44, p['ink']))
    elif style == 'sketch':
        out.append('<rect x="14" y="14" width="%d" height="%d" fill="none" stroke="%s" '
                   'stroke-width="1.4" opacity=".24" stroke-dasharray="8 6"/>' % (W - 28, H - 28, p['ink']))
    elif style == 'paper':
        out.append('<rect width="%d" height="%d" fill="url(#%spp)" opacity=".6"/>' % (W, H, uid))
    elif style == 'cute':
        for i in range(12):
            out.append('<circle cx="%.0f" cy="%.0f" r="%.1f" fill="%s" opacity=".38"/>'
                       % (rnd.uniform(0, W), rnd.uniform(0, H), rnd.uniform(2.5, 7),
                          p['c'][i % 3]))
    elif style in ('warm', 'cool', 'glow'):
        for i in range(26):
            out.append('<circle cx="%.0f" cy="%.0f" r="%.1f" fill="%s" opacity="%.2f"/>'
                       % (rnd.uniform(0, W), rnd.uniform(0, H), rnd.uniform(0.8, 2.2),
                          p['ink'], rnd.uniform(0.06, 0.22)))
    return ''.join(out)


# ---------------------------------------------------------------- 组装
def cover_svg(g, uid):
    folder = (g.get('file') or '').split('/')[0]
    sd = seed_of(folder)
    rnd = random.Random(sd)
    style = pick_style(g.get('tags'))
    hue = g.get('hue')
    if hue is None:
        hue = sd % 360
    p = palette(style, pick_hue(style, sd, int(hue)))
    tname = g.get('coverTpl') or random.Random(sd ^ 0x9E3779B9).choice(TEMPLATE_POOL[style])
    sh = pick_shape(g.get('cat'), random.Random(sd ^ 0x5bf03635))
    ink = p['ink']
    light = p['light']
    dark_c = '#0b0b0e' if not light else '#1b1815'

    defs = ['<linearGradient id="%sbg" x1="0.1" y1="0" x2="0.9" y2="1">'
            '<stop offset="0" stop-color="%s"/><stop offset="1" stop-color="%s"/></linearGradient>'
            % (uid, p['bg1'], p['bg2'])]
    defs.append('<pattern id="%sgr" width="38" height="38" patternUnits="userSpaceOnUse">'
                '<rect width="38" height="38" fill="none"/>'
                '<rect width="38" height="0.9" fill="%s" opacity=".13"/>'
                '<rect width="0.9" height="38" fill="%s" opacity=".13"/></pattern>' % (uid, ink, ink))
    defs.append('<pattern id="%ssc" width="3" height="3" patternUnits="userSpaceOnUse">'
                '<rect width="3" height="1.1" fill="%s" opacity=".5"/></pattern>' % (uid, dark_c))
    defs.append('<pattern id="%spp" width="6" height="6" patternUnits="userSpaceOnUse" '
                'patternTransform="rotate(18)">'
                '<rect width="6" height="6" fill="none"/>'
                '<circle cx="3" cy="3" r="0.9" fill="%s" opacity=".16"/></pattern>' % (uid, ink))
    defs.append('<filter id="%snz"><feTurbulence type="fractalNoise" baseFrequency="0.9" '
                'numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/>'
                '</filter>' % uid)
    if style == 'sketch':
        defs.append('<filter id="%swb"><feTurbulence type="fractalNoise" baseFrequency="0.028" '
                    'numOctaves="2" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" '
                    'scale="3.4" xChannelSelector="R" yChannelSelector="G"/></filter>' % uid)

    body = ['<rect width="%d" height="%d" fill="url(#%sbg)"/>' % (W, H, uid)]
    # 铺一层大色相垫底，避免纯深色发闷
    body.append('<ellipse cx="%.0f" cy="%.0f" rx="%.0f" ry="%.0f" fill="%s" opacity=".13"/>'
                % (W * rnd.uniform(0.2, 0.8), H * rnd.uniform(0.2, 0.8),
                   W * 0.65, H * 0.85, p['c'][0]))
    inner = TEMPLATES[tname](p, rnd, sh, defs, uid)
    body.append('<g%s>%s</g>' % (' filter="url(#%swb)"' % uid if style == 'sketch' else '', inner))
    body.append(overprint(p, rnd, sh, light))
    body.append(texture(style, p, rnd, uid))
    body.append('<rect width="%d" height="%d" filter="url(#%snz)" opacity=".055" '
                'style="mix-blend-mode:overlay"/>' % (W, H, uid))
    body.append('<rect width="%d" height="%d" fill="url(#%svg)" opacity=".75"/>' % (W, H, uid))
    body.append('<rect x="0.5" y="0.5" width="%d" height="%d" fill="none" stroke="%s" '
                'stroke-width="1" opacity="%.2f"/>' % (W - 1, H - 1, ink, 0.13 if light else 0.10))
    defs.append('<radialGradient id="%svg" cx="0.5" cy="0.46" r="0.80">'
                '<stop offset="0.58" stop-color="#000" stop-opacity="0"/>'
                '<stop offset="1" stop-color="#000" stop-opacity="%.2f"/></radialGradient>'
                % (uid, 0.16 if light else 0.34))
    return ('<svg class="cv" viewBox="0 0 %d %d" xmlns="http://www.w3.org/2000/svg">'
            '<defs>%s</defs>%s</svg>' % (W, H, ''.join(defs), ''.join(body)))



# ---------------------------------------------------------------- 分类卡底图
# "按玩法逛"是 21 个纯入口，用某款游戏的封面裁成 100px 宽会糊成色块、
# 还和下面的游戏卡撞脸。这里单独出一套"同构不同色"的类目图：
# 深底 + 该玩法主形的实心/线框双叠，白字压上去始终可读。
CAT_HUES = [168, 190, 205, 220, 240, 258, 276, 292, 308, 326, 344,
            8, 22, 36, 50, 172, 196, 232, 270, 300, 330]


def cat_cover_svg(cat, idx, total, uid):
    h = CAT_HUES[idx % len(CAT_HUES)]
    sh = SHAPE_BY_CAT.get(cat, 'circle')
    bg1, bg2 = hsl(h, 30, 10), hsl(h, 26, 17)
    acc = hsl(h, 82, 64)
    soft = hsl(h, 74, 56)
    rot = (idx * 17) % 41 - 20
    cx, cy = W * 0.5, H * 0.54
    s = 74 + (idx % 3) * 10
    defs = ['<linearGradient id="%sbg" x1="0" y1="0" x2="1" y2="1">'
            '<stop offset="0" stop-color="%s"/><stop offset="1" stop-color="%s"/></linearGradient>'
            % (uid, bg1, bg2)]
    defs.append('<pattern id="%sgr" width="34" height="34" patternUnits="userSpaceOnUse">'
                '<rect width="34" height="0.8" fill="#fff" opacity=".055"/>'
                '<rect width="0.8" height="34" fill="#fff" opacity=".055"/></pattern>' % uid)
    defs.append('<radialGradient id="%svg" cx="0.5" cy="0.5" r="0.72">'
                '<stop offset="0.5" stop-color="#000" stop-opacity="0"/>'
                '<stop offset="1" stop-color="#000" stop-opacity=".42"/></radialGradient>' % uid)
    body = ['<rect width="%d" height="%d" fill="url(#%sbg)"/>' % (W, H, uid),
            '<rect width="%d" height="%d" fill="url(#%sgr)"/>' % (W, H, uid),
            # 一层柔光托底（不是图形本身），图形保持扁平实心，缩到 100px 宽才认得出
            '<ellipse cx="%.0f" cy="%.0f" rx="%.0f" ry="%.0f" fill="%s" opacity=".14"/>'
            % (cx, cy, s * 1.5, s * 1.5, soft),
            shape_svg(sh, cx, cy, s * 0.92, acc, rot, 0.96),
            shape_svg(sh, cx, cy, s * 0.92, bg1, rot, 0.0),
            '<g stroke="%s" stroke-width="2" opacity=".55">%s</g>'
            % (acc, shape_svg(sh, cx, cy, s * 0.46, 'none', rot)),
            '<rect width="%d" height="%d" fill="url(#%svg)"/>' % (W, H, uid)]
    return ('<svg class="cv" viewBox="0 0 %d %d" xmlns="http://www.w3.org/2000/svg">'
            '<defs>%s</defs>%s</svg>' % (W, H, ''.join(defs), ''.join(body)))


def make_cat_covers(chrome, jobs):
    cats = [t['t'] for t in (load_tag_index().get('play') or [])]
    if not cats:
        print('TAG_INDEX.play 为空，先跑 build_index.py')
        return 0
    batches = [cats[i:i + PER_PAGE] for i in range(0, len(cats), PER_PAGE)]
    tmp = tempfile.mkdtemp(prefix='cats_')
    n = 0
    try:
        for bi, b in enumerate(batches):
            html = PAGE_TPL % ''.join(cat_cover_svg(c, bi * PER_PAGE + i, len(cats), 'k%d_%d' % (bi, i))
                                      for i, c in enumerate(b))
            img = shoot_page(chrome, html, tmp, 'cat%s' % bi)
            if img is None:
                continue
            for i, c in enumerate(b):
                r, col = divmod(i, COLS)
                img.crop((col * W, r * H, col * W + W, r * H + H)).save(
                    os.path.join(OUT_DIR, 'cat-' + c + '.webp'), 'WEBP', quality=QUALITY, method=4)
                n += 1
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    print('分类卡底图 %d 张' % n)
    return n


PAGE_TPL = ('<!doctype html><meta charset="utf-8"><title>covers</title>'
            '<style>html,body{margin:0;padding:0;background:#000;overflow:hidden}'
            '.sheet{display:grid;grid-template-columns:repeat(%d,%dpx);grid-auto-rows:%dpx}'
            '.cv{width:%dpx;height:%dpx;display:block}</style>'
            '<div class="sheet">%%s</div>' % (COLS, W, H, W, H))


def shoot_page(chrome, html, tmpdir, tag):
    page = os.path.join(tmpdir, 'p_%s.html' % tag)
    png = os.path.join(tmpdir, 'p_%s.png' % tag)
    with open(page, 'w', encoding='utf-8') as f:
        f.write(html)
    cmd = [chrome, '--headless', '--disable-gpu', '--hide-scrollbars', '--no-sandbox',
           '--disable-dev-shm-usage', '--force-device-scale-factor=1',
           '--window-size=%d,%d' % (COLS * W, ROWS * H),
           '--virtual-time-budget=1200',
           '--screenshot=' + png, 'file:///' + page.replace('\\', '/')]
    subprocess.run(cmd, capture_output=True, timeout=60)
    if not os.path.exists(png) or os.path.getsize(png) < 3000:
        return None
    img = Image.open(png)
    img.load()
    return img.convert('RGB')


def render_batch(chrome, batch, tmpdir, tag):
    html = PAGE_TPL % ''.join(cover_svg(g, 'c%s_%d' % (tag, i)) for i, g in enumerate(batch))
    img = shoot_page(chrome, html, tmpdir, tag)
    if img is None:
        return {}
    out = {}
    for i, g in enumerate(batch):
        r, c = divmod(i, COLS)
        out[(g.get('file') or '').split('/')[0]] = img.crop((c * W, r * H, c * W + W, r * H + H))
    return out


def main():
    args = sys.argv[1:]
    force = '--force' in args
    report_only = '--report' in args
    cats_only = '--cats' in args
    jobs, only, preview = 3, set(), 0
    i = 0
    while i < len(args):
        a = args[i]
        nxt = args[i + 1] if i + 1 < len(args) else None
        if a in ('--only', '--jobs', '--preview') and nxt and not nxt.startswith('--'):
            if a == '--only':
                only.update(x for x in nxt.split(',') if x)
            elif a == '--jobs':
                jobs = int(nxt)
            else:
                preview = int(nxt)
            i += 2
            continue
        if a.startswith('--only='):
            only.update(x for x in a.split('=', 1)[1].split(',') if x)
        elif a.startswith('--jobs='):
            jobs = int(a.split('=', 1)[1])
        elif a.startswith('--preview='):
            preview = int(a.split('=', 1)[1]) if a.split('=', 1)[1] else 24
        elif a == '--preview':
            preview = 24
        i += 1

    games = load_games()
    seen, todo = set(), []
    for g in games:
        f = (g.get('file') or '').split('/')[0]
        if not f or f in seen:
            continue
        seen.add(f)
        if only and f not in only:
            continue
        if not force and os.path.exists(os.path.join(OUT_DIR, f + '.webp')):
            continue
        todo.append(g)

    if preview:
        buckets, pick = {}, []
        for g in todo:
            buckets.setdefault(pick_style(g.get('tags')), []).append(g)
        keys = list(buckets.keys())
        while len(pick) < preview and any(buckets[k] for k in keys):
            for k in keys:
                if buckets[k] and len(pick) < preview:
                    pick.append(buckets[k].pop(0))
        todo = pick

    if report_only:
        have = len(glob.glob(os.path.join(OUT_DIR, '*.webp')))
        print('封面：已有 %d / 游戏 %d / 待生成 %d' % (have, len(seen), len(todo)))
        return

    os.makedirs(OUT_DIR, exist_ok=True)
    chrome = find_chrome()
    if not chrome:
        sys.exit('找不到 chrome-headless-shell，可用 CHROME_EXE 环境变量指定')
    print('chrome: %s' % chrome)
    if cats_only:
        os.makedirs(OUT_DIR, exist_ok=True)
        make_cat_covers(chrome, jobs)
        return
    batches = [todo[i:i + PER_PAGE] for i in range(0, len(todo), PER_PAGE)]
    print('待生成 %d 张，分 %d 批（每批 %d），并发 %d' % (len(todo), len(batches), PER_PAGE, jobs))

    tmpdir = tempfile.mkdtemp(prefix='covers_')
    done = 0
    try:
        with ThreadPoolExecutor(max_workers=jobs) as ex:
            futs = [ex.submit(render_batch, chrome, b, tmpdir, str(i)) for i, b in enumerate(batches)]
            for i, fu in enumerate(futs, 1):
                for folder, img in fu.result().items():
                    img.save(os.path.join(OUT_DIR, folder + '.webp'), 'WEBP',
                             quality=QUALITY, method=4)
                    done += 1
                if i % 3 == 0 or i == len(futs):
                    print('  ... 批次 %d/%d，已出 %d 张' % (i, len(futs), done))
    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)

    have = glob.glob(os.path.join(OUT_DIR, '*.webp'))
    total = sum(os.path.getsize(f) for f in have)
    print('\n完成 %d 张；covers/ 现有 %d 张，合计 %.1f MB'
          % (done, len(have), total / 1048576.0))


if __name__ == '__main__':
    main()
