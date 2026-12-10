# 安时 · 生成网页用的宋体小字体（只含页面上用到的字）
# 为什么：很多访客电脑和手机上没有思源宋体，会退回到很难看的老宋体或黑体，东方味就没了。
# 什么时候跑：改了首页或 404 页的文字以后，在 tingmoon-site 文件夹里运行
#   python tools/make-fonts.py
# 会更新 tools/fonts/ 里的字体原件（song-400.full.woff2 正文、song-500.woff2 标题、kai-yiyang.woff2 书法字），
# 然后自动运行 tools/split-fonts.py：把正文切成“常用字 / 其余字”两份、加上内容指纹、改好页面里的引用（assets/ 里的字体文件都是它生成的）
import re, subprocess, sys, urllib.parse, urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fontlist import PAGE_FILES

ROOT = Path(__file__).resolve().parent.parent
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36"
CJK = r"[　-〿一-鿿＀-￯·—…“”‘’]"

def chars_of(text):
    return "".join(sorted(set(re.findall(CJK, text))))

def fetch_one(weight, text, out):
    q = urllib.parse.quote(text)
    css_url = f"https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@{weight}&text={q}"
    css = urllib.request.urlopen(urllib.request.Request(css_url, headers={"User-Agent": UA}), timeout=30).read().decode()
    # 字太多时谷歌会不管 text 参数、把整套字体拆成一百多份发回来，所以一次只要一小批字
    assert css.count("@font-face") == 1, "谷歌没有按字裁剪，这一批字太多了"
    font_url = re.search(r"url\((https://[^)]+)\)", css).group(1)
    out.write_bytes(urllib.request.urlopen(font_url, timeout=30).read())

def fetch(weight, text, out):
    # 分批取回小字体，再用 fontTools 拼成一个文件
    import tempfile
    from fontTools.ttLib import TTFont
    from fontTools.merge import Merger
    pi = [text[i:i + 200] for i in range(0, len(text), 200)]
    with tempfile.TemporaryDirectory() as tmp:
        parts = []
        for k, t in enumerate(pi):
            f = Path(tmp) / f"{k}.woff2"; fetch_one(weight, t, f)
            ttf = Path(tmp) / f"{k}.ttf"; font = TTFont(f); font.flavor = None; font.save(ttf); parts.append(str(ttf))
        merged = Merger().merge(parts) if len(parts) > 1 else TTFont(parts[0])
        merged.flavor = "woff2"; merged.save(out)
    print(f"{out.name}: {len(text)} chars, {out.stat().st_size // 1024}KB")

pages = "".join((ROOT / f).read_text(encoding="utf-8") for f in PAGE_FILES)
FONTS = ROOT / "tools" / "fonts"
fetch(400, chars_of(pages), FONTS / "song-400.full.woff2")

# 标题用字：大字、屋名、卡片标题、节气名、404 标题、书房里的书名和状态标题
biaoti = "安时临听月照见书房颐养关于留言用大白话讲你的八字心理小知识书单与读书笔记古籍里的养生这里什么也没听见" \
         "书没搬过来现在没有网等了太久还到架空着上一本下一本合"          "小寒大寒立春雨水惊蛰春分清明谷雨立夏小满芒种夏至小暑大暑立秋处暑白露秋分寒露霜降立冬小雪大雪冬至"
import json
shu = json.loads((ROOT / "assets" / "shufang.json").read_text(encoding="utf-8"))["shu"]
biaoti += "".join(b["ming"] + b.get("zhai", "") for b in shu)
# 颐养：屋里的标题、三层五个抽屉、二十四篇的题目
biaoti += "当令天心身顺时调神起居饮食动形一年二十四篇三本书读过觉得值得的"
# 首页卡片的四柱记号：十天干、十二地支（大字，500）；用户的命盘什么字都可能出现
biaoti += "甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥"
ji = (ROOT / "assets" / "yiyang-data.js").read_text(encoding="utf-8")
biaoti += "".join(re.findall(r'"([^"]+)"\]', ji))
fetch(500, chars_of(biaoti), FONTS / "song-500.woff2")

# 颐养页的书法字（马善政楷书，开源 OFL）：天、心、身三个大字，手卷上的春夏秋冬，“今”字朱印
def fetch_kai(text, out):
    css_url = "https://fonts.googleapis.com/css2?family=Ma+Shan+Zheng&text=" + urllib.parse.quote(text)
    css = urllib.request.urlopen(urllib.request.Request(css_url, headers={"User-Agent": UA}), timeout=30).read().decode()
    font_url = re.search(r"url\((https://[^)]+)\)", css).group(1)
    out.write_bytes(urllib.request.urlopen(font_url, timeout=30).read())
    print(f"{out.name}: {len(text)} chars, {out.stat().st_size // 1024}KB")

fetch_kai("天心身春夏秋冬今", FONTS / "kai-yiyang.woff2")

subprocess.run([sys.executable, str(ROOT / "tools" / "split-fonts.py")], check=True)
