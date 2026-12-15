# -*- coding: utf-8 -*-
"""本地静态服务：在仓库根执行 `python tools/serve.py` 即可，浏览器会自动打开首页。

为什么需要它：3D 游戏用 `<script src="../../_lib/three.global.js">` 引共享库，
只把单个 index.html 拷出去（或喂给只接收单文件的预览面板）时，_lib/ 取不到，
页面会只剩一句"3D 引擎没加载进来"。从站点根起服务，目录结构才是完整的。

  python tools/serve.py          # 默认 8899
  python tools/serve.py 9000     # 换端口
  python tools/serve.py --no-browser   # 不开浏览器（脚本/CI 用）
"""
import http.server
import os
import socketserver
import sys
import threading
import webbrowser

ARGS = [a for a in sys.argv[1:] if not a.startswith('-')]
PORT = int(ARGS[0]) if ARGS else 8899
NO_BROWSER = '--no-browser' in sys.argv
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)


class Handler(http.server.SimpleHTTPRequestHandler):
    # 关掉每行访问日志，只留报错，免得刷屏
    def log_message(self, fmt, *args):
        pass


def open_browser():
    webbrowser.open('http://127.0.0.1:%d/' % PORT)


if __name__ == '__main__':
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(('127.0.0.1', PORT), Handler) as srv:
        print('站点根目录: %s' % ROOT)
        print('首页:       http://127.0.0.1:%d/' % PORT)
        print('3D 篮球:    http://127.0.0.1:%d/games/383-hoop-streak/index.html' % PORT)
        print('按 Ctrl+C 停止')
        if not NO_BROWSER:
            threading.Timer(0.6, open_browser).start()
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            print('\n已停止')
