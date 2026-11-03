# 用 LingDong- 的 {Shan, Shui}*（github.com/LingDong-/shan-shui-inf，MIT，Copyright (c) 2018 Lingdong Huang）画山水，
# 变成只有墨色、没有纸色的透明图（share/shanshui-*.webp）。页面拿它当遮罩，墨的颜色用页面现有的变量，所以能融进白天和夜间的底色。
# 原程序不进网站，只在这里本机跑一次。步骤：无头 Edge 跑原程序 → 取出它画的 SVG → 白底截图（山体靠白色互相遮挡，要留着）→ 白变透明。
# 用法：python tools/make-shanshui.py <下载的 index.html> <输出文件夹> <种子1> <种子2> ...
# 种子写成 种子:左:右 时只留这一段（按 2100 宽算），左边 45% 渐渐淡出，给卡片当背景用。
# 现在用的：shanshui.webp 是 2026，shanshui-card.webp 是 66:1100:2100。挑种子时避开带电线塔、小人小船的画面

import re, subprocess, sys, tempfile
from pathlib import Path
from PIL import Image, ImageOps

EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
W, H = 3000, 800


def edge(args, timeout=120):
    with tempfile.TemporaryDirectory() as profile:
        return subprocess.run([EDGE, "--headless=new", "--disable-gpu", "--hide-scrollbars", f"--user-data-dir={profile}", *args],
                              capture_output=True, timeout=timeout, encoding="utf-8", errors="replace")


def paint(src, spec, out):
    seed, *crop = spec.split(":")
    dom = edge(["--virtual-time-budget=20000", "--dump-dom", f"{Path(src).resolve().as_uri()}?seed={seed}"]).stdout
    m = re.search(r'<svg id="SVG".*?</svg>', dom, re.S)  # 用双引号：单引号的那段是程序源码里的字符串
    if not m:
        raise SystemExit(f"种子 {seed} 没画出来")
    page = out / f"_{seed}.html"
    page.write_text(f"<!doctype html><body style='margin:0;background:#fff'>{m.group(0)}</body>", encoding="utf-8")
    shot = out / f"_{seed}.png"
    edge([f"--screenshot={shot}", f"--window-size={W},{H}", page.resolve().as_uri()])
    page.unlink()
    gray = ImageOps.grayscale(Image.open(shot).convert("RGB"))
    shot.unlink()
    # 越黑越不透明；接近白的直接透明，加深一点墨色，缩到网页够用的大小
    alpha = gray.point(lambda v: 0 if v > 244 else min(255, int((244 - v) * 1.35)))
    img = Image.new("L", gray.size, 0)
    img.putalpha(alpha)
    img = img.convert("LA").resize((2100, 560), Image.LANCZOS)
    if crop:
        img = img.crop((int(crop[0]), 0, int(crop[1]), 560))
        w = img.width
        fade = Image.linear_gradient("L").rotate(90, expand=True).resize((int(w * .45), 560))
        mask = Image.new("L", img.size, 255)
        mask.paste(fade, (0, 0))
        a = img.getchannel("A")
        img.putalpha(Image.composite(a, Image.new("L", img.size, 0), mask))
    path = out / f"shanshui-{seed}.webp"
    img.convert("RGBA").save(path, "WEBP", quality=82, method=6)
    print(path, path.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    out = Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    for s in sys.argv[3:]:
        paint(sys.argv[1], s, out)
