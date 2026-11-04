# 本机预览服务器：和线上 Cloudflare Pages 一样——/shufang 能打开 shufang.html，/shufang.html 会跳转到 /shufang。
# 用法：python tools/serve.py 8793（在 tingmoon-site 文件夹里，或用 launch.json 的 tingmoon-site）
import sys, os, http.server, urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8793

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def do_GET(self):
        u = urllib.parse.urlsplit(self.path)
        p = urllib.parse.unquote(u.path)
        # 线上的规矩：xxx.html 永久跳转到 xxx（index.html 跳到 /）
        if p.endswith(".html") and os.path.isfile(os.path.join(ROOT, p.lstrip("/"))):
            to = p[:-5] if not p.endswith("/index.html") else p[: -len("index.html")]
            self.send_response(308)
            self.send_header("Location", (to or "/") + (("?" + u.query) if u.query else ""))
            self.end_headers()
            return
        # 不带后缀的地址：有对应的 .html 就用它
        if p != "/" and not os.path.splitext(p)[1] and os.path.isfile(os.path.join(ROOT, p.lstrip("/") + ".html")):
            self.path = urllib.parse.quote(p) + ".html" + (("?" + u.query) if u.query else "")
        super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")  # 本机预览不缓存，改了刷新就能看到
        super().end_headers()

    def log_message(self, *a):
        pass

http.server.ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
