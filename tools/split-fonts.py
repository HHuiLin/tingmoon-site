# 临听月 · 把字体切成“常用字”和“其余字”两份，并给所有字体文件名加上内容指纹（版本号）。
# 为什么：
#   1. 正文宋体整份有 305KB，国内网速慢时要等很久，页面上的字就一直用备用字体、版面会跳。
#      切成两份：常用字（约占页面上 9 成的字）先下、先显示；其余的字再下，浏览器按需要自己挑着下。
#   2. 文件名里带指纹（内容变了名字才变），就能放心让浏览器缓存一年，回访的人不用重下。
# 原件在 tools/fonts/（不上线）；这个脚本生成 assets/ 里带指纹的文件，并改写样式、404 页和预加载标签里的引用。
# 什么时候跑：改了页面文字、换了字体原件之后：python tools/split-fonts.py（make-fonts.py 结束时会自动跑一次）
import hashlib, json, re, subprocess, sys
from collections import Counter
from io import BytesIO
from pathlib import Path

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fontlist import PAGE_FILES

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "tools" / "fonts"
ASSETS = ROOT / "assets"
CJK = r"[　-〿一-鿿＀-￯·—…“”‘’]"
CORE = 600  # 常用字个数：按页面上出现的次数从多到少取

def text_of(files):
    return "".join((ROOT / f).read_text(encoding="utf-8") for f in files)

def must_core():
    # 每个页面一进来就看得见的字（标题、导航、页头、各级标题）一定放进常用字，不管出现几次
    out = ""
    for f in ("index.html", "shufang.html", "yiyang.html", "404.html"):
        t = (ROOT / f).read_text(encoding="utf-8")
        t = re.sub(r"<(script|style)[\s\S]*?</\1>", "", t)
        for tag in re.findall(r"<(?:title|header|nav|h1|h2|h3|blockquote)[\s\S]*?</(?:title|header|nav|h1|h2|h3|blockquote)>", t):
            out += re.sub(r"<[^>]+>", "", tag)
        out += "".join(re.findall(r'class="lead"[^>]*>([^<]+)', t))
    return out

def subset(font_path, chars):
    opt = Options(); opt.flavor = "woff2"; opt.layout_features = ["*"]; opt.notdef_outline = True; opt.name_IDs = [1, 2, 3, 4, 6]
    font = TTFont(str(font_path))
    sub = Subsetter(opt); sub.populate(text="".join(chars)); sub.subset(font)
    font.flavor = "woff2"
    buf = BytesIO(); font.save(buf)
    return buf.getvalue()

def ranges(chars):
    cps = sorted(ord(c) for c in chars)
    out, i = [], 0
    while i < len(cps):
        j = i
        while j + 1 < len(cps) and cps[j + 1] == cps[j] + 1: j += 1
        out.append(f"U+{cps[i]:04X}" if i == j else f"U+{cps[i]:04X}-{cps[j]:04X}")
        i = j + 1
    return ", ".join(out)

def write_hashed(stem, data):
    h = hashlib.sha1(data).hexdigest()[:8]
    name = f"{stem}.{h}.woff2"
    (ASSETS / name).write_bytes(data)
    for old in ASSETS.glob(f"{stem}.*.woff2"):
        if old.name != name and re.fullmatch(re.escape(stem) + r"\.[0-9a-f]{8}\.woff2", old.name): old.unlink()
    return name

# —— 1. 宋体 400 切成两份 ——
full = SRC / "song-400.full.woff2"
have = set(chr(c) for c in TTFont(str(full)).getBestCmap())
text = text_of(PAGE_FILES)
freq = Counter(c for c in re.findall(CJK, text) if c in have)
forced = [c for c in dict.fromkeys(re.findall(CJK, must_core())) if c in have]
core = list(dict.fromkeys(forced + [c for c, _ in freq.most_common()]))[: max(CORE, len(forced))]
core_set = set(core)
rest = [c for c in have if c in freq and c not in core_set]
total = sum(freq.values()); cover = sum(freq[c] for c in core_set) / total
a = subset(full, core); b = subset(full, rest)
name_a = write_hashed("song-400-a", a); name_b = write_hashed("song-400-b", b)
print(f"song-400：整份 {full.stat().st_size // 1024}KB → 常用字 {len(core)} 个 {len(a) // 1024}KB（覆盖页面上 {cover:.0%} 的字）+ 其余 {len(rest)} 个 {len(b) // 1024}KB")

# —— 2. 其余字体：只是加指纹 ——
names = {"song-500": write_hashed("song-500", (SRC / "song-500.woff2").read_bytes()),
         "kai-yiyang": write_hashed("kai-yiyang", (SRC / "kai-yiyang.woff2").read_bytes()),
         "mashanzheng-sub": write_hashed("mashanzheng-sub", (SRC / "mashanzheng-sub.woff2").read_bytes())}

# —— 3. 改写引用 ——
START = "/* 宋体 400：开始（由 tools/split-fonts.py 生成，不要手改） */"
END = "/* 宋体 400：结束 */"
LOCAL = 'local("Noto Serif SC"), local("Source Han Serif SC"), local("Noto Serif CJK SC")'

def face_block(prefix, indent):
    # 先写“其余字”（不限范围），再写“常用字”（限定范围）：同一个字两份都能管时，后写的优先，所以常用字走小文件，其余字才下大的那份
    i = indent
    return (f"{START}\n"
            f'{i}@font-face {{\n{i}  font-family: "临听月宋"; font-weight: 400; font-display: swap;\n{i}  src: {LOCAL}, url("{prefix}{name_b}") format("woff2");\n{i}}}\n'
            f'{i}@font-face {{\n{i}  font-family: "临听月宋"; font-weight: 400; font-display: swap;\n{i}  src: {LOCAL}, url("{prefix}{name_a}") format("woff2");\n{i}  unicode-range: {ranges(core)};\n{i}}}\n'
            f"{i}{END}")

def rewrite(path):
    raw = path.read_bytes().decode("utf-8"); eol = "\r\n" if "\r\n" in raw else "\n"
    t = raw.replace("\r\n", "\n")
    prefix = "/assets/" if "/assets/" in t else "assets/"
    marked = re.compile(re.escape(START) + r"[\s\S]*?" + re.escape(END))
    old_face = re.compile(r'@font-face \{\s*font-family: "临听月宋"; font-weight: 400;[^}]*\}')
    if marked.search(t):
        indent = re.search(r"^([ \t]*)" + re.escape(START), t, re.M).group(1)
        t = marked.sub(lambda _: face_block(prefix, indent), t, count=1)
    elif old_face.search(t):
        mm = old_face.search(t); line_start = t.rfind("\n", 0, mm.start()) + 1; indent = t[line_start:mm.start()]
        t = old_face.sub(lambda _: face_block(prefix, indent), t, count=1)
    for stem, new in names.items():
        t = re.sub(r"(assets/)" + re.escape(stem) + r"(?:\.[0-9a-f]{8})?\.woff2", lambda mo: mo.group(1) + new, t)
    if t.replace("\n", eol) != raw:
        path.write_bytes(t.replace("\n", eol).encode("utf-8")); print("已更新", path.relative_to(ROOT))

for p in ["src/index/styles/01-fonts-theme.css", "src/shufang/styles/01-base.css", "src/yiyang/styles/01-base.css", "404.html"]:
    rewrite(ROOT / p)

# 预加载：让浏览器在读页面的同时就去取“常用字”，不用等样式解析完才发现要下字体
def preload(path):
    raw = path.read_bytes().decode("utf-8"); eol = "\r\n" if "\r\n" in raw else "\n"
    t = raw.replace("\r\n", "\n")
    prefix = "/assets/" if "/assets/" in t else "assets/"
    tag = f'<link rel="preload" href="{prefix}{name_a}" as="font" type="font/woff2" crossorigin>'
    pat = re.compile(r'<link rel="preload" href="[^"]*song-400-a[^"]*" as="font"[^>]*>')
    if pat.search(t): t = pat.sub(lambda _: tag, t, count=1)
    else: t = t.replace('<meta charset="utf-8">\n', '<meta charset="utf-8">\n' + tag + "\n", 1)
    if t.replace("\n", eol) != raw:
        path.write_bytes(t.replace("\n", eol).encode("utf-8")); print("已更新预加载", path.name)

for p in ["index.html", "shufang.html", "yiyang.html", "404.html"]:
    preload(ROOT / p)

# 本机用的字体示范页引用原件
sc = ROOT / "tools" / "share-card.html"
if sc.exists():
    t = sc.read_text(encoding="utf-8"); n = re.sub(r"\.\./assets/mashanzheng-sub(?:\.[0-9a-f]{8})?\.woff2", "fonts/mashanzheng-sub.woff2", t)
    if n != t: sc.write_text(n, encoding="utf-8"); print("已更新 tools/share-card.html")

# 重新拼页面（样式在 src/ 里，页面是拼出来的）
subprocess.run(["node", str(ROOT / "tools" / "build-ui.mjs")], check=True)
