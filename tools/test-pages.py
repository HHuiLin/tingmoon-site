# 检查新主站构建出的页面结构：先 node tools/build-main.mjs，再 python tools/test-pages.py
# 查的是机器能判断的错：重复 id、标签没配对、图片没有 alt、按钮没有名字、脚本里引用的 id 页面里没有、
# 引用的图片/脚本/样式文件不存在、页面基础信息（语言、viewport、description、canonical）缺了。
# 有一项不对就退出码为 1，并说清楚是哪一页、哪一行。只读，不改任何文件。
import collections
import os
import re
import sys
from html.parser import HTMLParser

ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "dist")
PAGES = ["index.html", "shufang.html", "yiyang.html", "404.html", "legal.html"]
# 这些页面要有的基础信息（404 不需要被搜到，所以只查语言和 viewport）
NEED_META = {"index.html": ["description", "canonical"], "shufang.html": ["description", "canonical"], "yiyang.html": ["description", "canonical"], "404.html": [], "legal.html": ["canonical"]}
# 按钮没有文字，但名字是脚本运行后设置的（aria-label），所以不算错
EMPTY_BUTTON_OK = {"shiling"}
VOID = {"meta", "link", "img", "br", "hr", "input", "source", "area", "base", "col", "embed", "track", "wbr"}
SVG_INNER = {"path", "circle", "rect", "line", "polyline", "polygon", "ellipse", "use", "stop", "g", "defs", "clippath", "lineargradient", "radialgradient", "filter", "text", "mask", "pattern", "symbol", "image", "tspan", "feturbulence", "fecolormatrix", "fegaussianblur", "feoffset", "feblend", "fecomposite", "feflood", "femerge", "femergenode", "fedisplacementmap", "fecomponenttransfer", "fefunca"}


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.stack, self.ids, self.problems, self.refs, self.imgs = [], collections.Counter(), [], [], []
        self.empty_buttons, self.btn, self.svg, self.h1 = [], None, 0, 0

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if "id" in a: self.ids[a["id"]] += 1
        for k in ("src", "href", "poster"):
            if a.get(k): self.refs.append((tag, a[k], self.getpos()[0]))
        if tag == "img": self.imgs.append((a, self.getpos()[0]))
        if tag == "h1": self.h1 += 1
        if tag == "button": self.btn = [a, "", self.getpos()[0]]
        if tag == "svg": self.svg += 1
        if tag in VOID or (self.svg and tag in SVG_INNER): return
        self.stack.append((tag, self.getpos()[0]))

    def handle_startendtag(self, tag, attrs):
        a = dict(attrs)
        if "id" in a: self.ids[a["id"]] += 1
        if tag == "img": self.imgs.append((a, self.getpos()[0]))

    def handle_endtag(self, tag):
        if tag == "svg": self.svg -= 1
        if tag == "button" and self.btn:
            a, text, line = self.btn
            if not text.strip() and not any(a.get(k) for k in ("aria-label", "title", "aria-labelledby")) and a.get("id") not in EMPTY_BUTTON_OK:
                self.empty_buttons.append(line)
            self.btn = None
        if tag in VOID or (self.svg and tag in SVG_INNER): return
        if self.stack and self.stack[-1][0] == tag:
            self.stack.pop()
            return
        hit = [i for i, (t, _) in enumerate(self.stack) if t == tag]
        if hit:
            self.problems.append(f"第 {self.getpos()[0]} 行 </{tag}> 前面有没关的标签：{[t for t, _ in self.stack[hit[-1] + 1:]]}")
            del self.stack[hit[-1]:]
        else:
            self.problems.append(f"第 {self.getpos()[0]} 行多出一个 </{tag}>")

    def handle_data(self, data):
        if self.btn: self.btn[1] += data


failed = 0
def report(name, problems):
    global failed
    if problems:
        print(f"失败  {name}")
        for p in problems: print(f"        {p}")
        failed += 1
    else:
        print(f"通过  {name}")


index = os.path.join(ROOT, "index.html")
if not os.path.isfile(index) or 'data-page="landing"' not in open(index, encoding="utf8").read():
    print("失败  dist/ 里不是新主站，先运行 node tools/build-main.mjs")
    sys.exit(1)

for f in PAGES:
    path = os.path.join(ROOT, f)
    src = open(path, encoding="utf8").read()
    p = Page()
    p.feed(src)
    problems = []
    problems += [f"id 重复：{k}" for k, v in p.ids.items() if v > 1]
    problems += p.problems + [f"第 {l} 行 <{t}> 没关" for t, l in p.stack if t not in ("html", "body", "head")]
    problems += [f"第 {l} 行图片没有 alt：{a.get('src')}" for a, l in p.imgs if "alt" not in a]
    problems += [f"第 {l} 行按钮没有名字（没文字也没 aria-label）" for l in p.empty_buttons]
    if p.h1 != 1: problems.append(f"h1 应该有 1 个，现在是 {p.h1} 个")

    # 脚本里 getElementById("x") / $("x") 引用的 id，页面里要有。有 id 是脚本自己造出来的，那种写在 CREATED 里
    scripts = "\n".join(re.findall(r"<script(?![^>]*src)[^>]*>(.*?)</script>", src, re.S))
    used = set(re.findall(r'getElementById\("([^"]+)"\)', scripts)) | set(re.findall(r'\$\("([^"]+)"\)', scripts))
    problems += [f"脚本引用了 id “{u}”，页面里没有" for u in sorted(used) if u not in p.ids]

    # 引用的本地文件要存在
    for tag, ref, line in p.refs:
        if re.match(r"^(https?:|mailto:|tel:|#|data:|javascript:|webcal:|//)", ref): continue
        rel = ref.split("?")[0].split("#")[0]
        if not rel: continue
        full = os.path.join(ROOT, rel.lstrip("/"))
        if not (os.path.isfile(full) or os.path.isfile(full + ".html") or os.path.isdir(full)):
            problems.append(f"第 {line} 行 <{tag}> 引用的文件不存在：{ref}")
    css = "\n".join(re.findall(r"<style[^>]*>(.*?)</style>", src, re.S))
    for u in sorted(set(re.findall(r"url\(['\"]?([^)'\"]+)['\"]?\)", css))):
        if re.match(r"^(data:|#|https?:)", u): continue
        if not os.path.isfile(os.path.join(ROOT, u.lstrip("/"))): problems.append(f"样式里引用的文件不存在：{u}")

    # 基础信息
    if not re.search(r'<html[^>]*lang="zh', src): problems.append("<html> 没有 lang=\"zh-…\"")
    if 'name="viewport"' not in src: problems.append("没有 viewport")
    if 'name="description"' not in src and "description" in NEED_META[f]: problems.append("没有 description")
    if 'rel="canonical"' not in src and "canonical" in NEED_META[f]: problems.append("没有 canonical")
    report(f"{f} 的结构、引用、基础信息", problems)

sys.exit(1 if failed else 0)
