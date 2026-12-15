# -*- coding: utf-8 -*-
"""把 three.module.min.js（ES module）转成挂 window.THREE 的经典脚本。

为什么必须转
------------
本库所有游戏都要能**双击 file:// 直接跑**。`<script type="module">` 在 file:// 下
的 import 会被当成跨源请求，Chrome 直接报
  Access to script at 'file:///...' from origin 'null' has been blocked by CORS policy
即 module 版在本地必挂。

官方从 r150 起删掉了 UMD 构建（build/three.min.js 不再发布），所以没有现成的
global 版本可用。这里自己转：three 的 module 产物只有一个末尾 `export{a as B,...}`，
把它替换成 `window.THREE={B:a,...}` 再套一层 IIFE 就等价了。

用法
----
    python tools/build_three_global.py [--ver=0.160.0] [--src=路径]
产出 _lib/three.global.js，各游戏用普通 <script src="../../_lib/three.global.js"> 引入。
"""
import os
import re
import sys
import json
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, '_lib', 'three.global.js')
SRC = os.path.join(ROOT, '_lib', 'three.module.min.js')

BANNER = """/*! three.js r%s (MIT, Copyright 2010-2024 Three.js Authors)
 *  由 tools/build_three_global.py 从 three.module.min.js 自动转换，请勿手改。
 *  转换原因：file:// 下 <script type="module"> 的 import 被 CORS 拦死，
 *  本库要求双击即玩，因此改成经典脚本 + window.THREE。
 */
(function () {
'use strict';
"""


def fetch_ver(ver):
    url = 'https://unpkg.com/three@%s/build/three.module.min.js' % ver
    print('下载 %s' % url)
    with urllib.request.urlopen(url, timeout=120) as r:
        data = r.read()
    with open(SRC, 'wb') as f:
        f.write(data)
    print('源文件 %.0f KB' % (len(data) / 1024.0))


def convert():
    src = open(SRC, encoding='utf-8').read()
    v = re.search(r'const\s+\w+\s*=\s*"(\d+)"', src)
    ver = v.group(1) if v else '?'
    if 'import' in src[:2000]:
        raise SystemExit('源文件含顶层 import，不能这样转')

    i = src.rfind('export{')
    if i < 0:
        raise SystemExit('找不到 export 语句')
    j = src.index('}', i)
    body = src[:i]
    spec = src[i + len('export{'):j]

    pairs = []
    for item in spec.split(','):
        item = item.strip()
        if not item:
            continue
        if ' as ' in item:
            local, exported = item.split(' as ')
            pairs.append('%s:%s' % (exported.strip(), local.strip()))
        else:
            pairs.append('%s:%s' % (item, item))
    if len(pairs) < 100:
        raise SystemExit('导出项只有 %d 个，解析很可能出错' % len(pairs))

    out = BANNER % ver + body + '\nwindow.THREE={' + ','.join(pairs) + '};\n})();\n'
    with open(OUT, 'w', encoding='utf-8', newline='') as f:
        f.write(out)
    print('导出 %d 项 → %s (%.0f KB)' % (len(pairs), OUT, len(out.encode('utf-8')) / 1024.0))
    # 顺手校验几个必用符号都在
    for k in ('WebGLRenderer', 'PerspectiveCamera', 'Scene', 'Mesh', 'SphereGeometry'):
        assert ('%s:' % k) in out, '缺 %s' % k
    print('符号校验通过（WebGLRenderer / PerspectiveCamera / Scene / Mesh / SphereGeometry）')


if __name__ == '__main__':
    ver = None
    for a in sys.argv[1:]:
        if a.startswith('--ver='):
            ver = a.split('=', 1)[1]
    if ver:
        fetch_ver(ver)
    elif not os.path.exists(SRC):
        raise SystemExit('缺 _lib/three.module.min.js，请先 --ver=0.160.0 下载')
    convert()
