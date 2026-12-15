# -*- coding: utf-8 -*-
"""批量截取每个游戏的首屏画面，生成卡片预览缩略图。

产物：thumbs/<folder>.webp（480x270，质量 82，单张约 15-30KB）
主页卡片默认显示缩略图；缺失时自动回退到 CSS 渐变色块，不会破版。

用法：
  python tools/make_thumbs.py                 # 只补缺失的（幂等）
  python tools/make_thumbs.py --force         # 全部重截
  python tools/make_thumbs.py --only 390-xxx   # 只截某几个（可逗号分隔）
  python tools/make_thumbs.py --jobs 4        # 并发数（默认 4）
  python tools/make_thumbs.py --report        # 只打印覆盖情况，不截图

原理：chrome-headless-shell 的 --virtual-time-budget 会把页面虚拟时钟快进 N 毫秒，
      这样能截到游戏跑了几秒后的画面，而不是开场第一帧。
"""
import glob
import json
import os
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
OUT_DIR = os.path.join(ROOT, 'thumbs')
MANIFEST = os.path.join(ROOT, 'manifest.json')

W, H = 480, 270
BUDGET = 2200          # 虚拟时间快进毫秒
QUALITY = 82


def game_path(rel):
    """物理目录已归位到 games/，但 manifest 的 file 仍是逻辑 id（不带 games/）。
    兼容尚未归位的另一台机器：根目录能找到就直接用，否则拼 games/ 前缀。"""
    p = os.path.join(ROOT, rel)
    return p if os.path.exists(p) else os.path.join(ROOT, 'games', rel)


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
    for name in ('chrome-headless-shell', 'chromium', 'google-chrome'):
        from shutil import which
        w = which(name)
        if w:
            return w
    return None


def shoot(chrome, url, budget=BUDGET, size=None):
    """截图 → 返回 PIL Image；失败返回 None。"""
    fd, tmp = tempfile.mkstemp(suffix='.png')
    os.close(fd)
    try:
        cmd = [chrome, '--headless', '--disable-gpu', '--hide-scrollbars',
               '--no-sandbox', '--disable-dev-shm-usage',
               # 3D 游戏（Three.js）要 WebGL：headless 没有真 GPU，
               # 不显式允许 SwiftShader 的话整张图是全黑，而且不报错
               '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader',
               '--allow-file-access-from-files',
               '--window-size=%d,%d' % (size if size else (W, H)),
               '--virtual-time-budget=%d' % budget,
               '--screenshot=' + tmp, url]
        r = subprocess.run(cmd, capture_output=True, timeout=70)
        if not os.path.exists(tmp) or os.path.getsize(tmp) < 2000:
            return None
        img = Image.open(tmp)
        img.load()
        return img.convert('RGB')
    except Exception:
        return None
    finally:
        try:
            os.remove(tmp)
        except OSError:
            pass


def is_blank(img):
    """全黑/全白/纯色 → 视为没截到内容。"""
    small = img.resize((48, 27))
    px = list(small.getdata())
    lum = [(r * 299 + g * 587 + b * 114) / 1000 for r, g, b in px]
    avg = sum(lum) / len(lum)
    var = sum((x - avg) ** 2 for x in lum) / len(lum)
    return var < 40 or avg < 6


def one(chrome, g, force=False, auto=False):
    folder = (g.get('folder') or str(g.get('file', '')).split('/')[0]).rstrip('/')
    rel = g.get('file', '')
    if not folder or not rel:
        return ('skip', folder)
    src = game_path(rel)
    if not os.path.exists(src):
        return ('missing', folder)
    dest = os.path.join(OUT_DIR, folder + '.webp')
    if not force and os.path.exists(dest) and os.path.getmtime(dest) >= os.path.getmtime(src):
        return ('cached', folder)
    url = 'file:///' + os.path.abspath(src).replace('\\', '/')
    # 3D 游戏用 2x 窗口截图再缩回 480×270：480px 视口下 HUD 药丸会占掉大半个画面，
    # 而 3D 场景在这么小的视口里 fov 会被压得很窄，篮架几乎贴边。
    big = 'three.global.js' in open(src, encoding='utf-8', errors='ignore').read()

    if auto:
        # 带开场遮罩的游戏（尤其 3D）不跳过遮罩的话，截出来是标题卡片
        url += '?auto=1'
    mine = (W * 2, H * 2) if big else None
    img = shoot(chrome, url, size=mine)
    if img is None or is_blank(img):
        # 再给一次更长的等待（部分游戏首帧较慢）
        img = shoot(chrome, url, BUDGET * 2, size=mine)
    if img is None:
        return ('error', folder)
    if is_blank(img):
        return ('blank', folder)
    if img.size != (W, H):
        img = img.resize((W, H), Image.LANCZOS)
    img.save(dest, 'WEBP', quality=QUALITY, method=4)
    return ('ok', folder)


def main():
    args = sys.argv[1:]
    force = '--force' in args
    report_only = '--report' in args
    auto = '--auto' in args
    jobs = 4
    for a in args:
        if a.startswith('--jobs'):
            jobs = int(a.split('=')[-1]) if '=' in a else 4
    only = None
    for a in args:
        if a.startswith('--only'):
            only = set(a.split('=', 1)[-1].split(',')) if '=' in a else None

    data = json.load(open(MANIFEST, encoding='utf-8'))
    games = data.get('games', []) + data.get('derivatives', [])

    # 同 folder 只截一次（历史遗留的重复条目）
    seen, todo = set(), []
    for g in games:
        f = (g.get('folder') or str(g.get('file', '')).split('/')[0]).rstrip('/')
        if not f or f in seen:
            continue
        seen.add(f)
        if only and f not in only:
            continue
        todo.append(g)

    os.makedirs(OUT_DIR, exist_ok=True)
    if report_only:
        have = len(glob.glob(os.path.join(OUT_DIR, '*.webp')))
        print('缩略图：已有 %d / 需要 %d（缺 %d）' % (have, len(todo), max(0, len(todo) - have)))
        return

    chrome = find_chrome()
    if not chrome:
        sys.exit('找不到 chrome-headless-shell，可用 CHROME_EXE 环境变量指定')
    print('chrome: %s' % chrome)
    print('目标 %d 个，并发 %d' % (len(todo), jobs))

    stat = {}
    with ThreadPoolExecutor(max_workers=jobs) as ex:
        futs = [ex.submit(one, chrome, g, force, auto) for g in todo]
        for i, fu in enumerate(futs, 1):
            kind, folder = fu.result()
            stat[kind] = stat.get(kind, 0) + 1
            if kind in ('error', 'blank', 'missing'):
                print('  [%s] %s' % (kind, folder))
            if i % 20 == 0 or i == len(futs):
                print('  ... %d/%d %s' % (i, len(futs), stat))

    print('\n结果：', stat)
    total = sum(os.path.getsize(os.path.join(OUT_DIR, f))
                for f in os.listdir(OUT_DIR) if f.endswith('.webp'))
    print('thumbs/ 合计 %.1f MB（%d 张）' % (total / 1048576.0,
                                        len([f for f in os.listdir(OUT_DIR) if f.endswith('.webp')])))


if __name__ == '__main__':
    main()
