import subprocess
import sys
import tempfile
from pathlib import Path

from fontTools.pens.boundsPen import ControlBoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
FONT = ROOT / "tools/fonts/mashanzheng-sub.woff2"
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
SCALE = 0.04339
CENTER = (32.0, 32.65)
SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="#EFEAE0"/>
  <g transform="rotate(-3 32 32)">
    <rect x="8" y="8" width="48" height="48" rx="5.5" fill="none" stroke="#9C4136" stroke-width="2.8" stroke-opacity=".92"/>
    <path fill="#9C4136" d="{path}"/>
  </g>
</svg>
"""
SEAL = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="6 6 52 52">
  <g transform="rotate(-3 32 32)">
    <rect x="8" y="8" width="48" height="48" rx="5.5" fill="none" stroke="#000" stroke-width="2.8"/>
    <path fill="#000" d="{path}"/>
  </g>
</svg>
"""
PNGS = {"icon-512.png": 512, "apple-touch-icon.png": 180, "favicon-32.png": 32}


def seal_path(char):
    font = TTFont(FONT)
    glyphs = font.getGlyphSet()
    glyph = glyphs[font.getBestCmap()[ord(char)]]
    box = ControlBoundsPen(glyphs)
    glyph.draw(box)
    x0, y0, x1, y1 = box.bounds
    tx = CENTER[0] - SCALE * (x0 + x1) / 2
    ty = CENTER[1] + SCALE * (y0 + y1) / 2
    pen = SVGPathPen(glyphs, ntos=lambda v: f"{v:.2f}".rstrip("0").rstrip("."))
    glyph.draw(TransformPen(pen, (SCALE, 0, 0, -SCALE, tx, ty)))
    return pen.getCommands()


def render(svg_file, out_dir):
    page = out_dir / "render.html"
    page.write_text('<!doctype html><style>html,body{margin:0;background:transparent}img{display:block;width:512px;height:512px}</style><img src="favicon.svg">')
    big = out_dir / "icon-512.png"
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--default-background-color=00000000", "--window-size=512,512", f"--screenshot={big}", page.as_uri()], check=True, capture_output=True)
    for name, size in PNGS.items():
        out = out_dir / name
        if out != big:
            out.write_bytes(big.read_bytes())
            subprocess.run(["sips", "-z", str(size), str(size), str(out)], check=True, capture_output=True)


def main():
    char = sys.argv[1] if len(sys.argv) > 1 else "安"
    path = seal_path(char)
    svg = SVG.format(path=path)
    (ROOT / "seal.svg").write_text(SEAL.format(path=path), encoding="utf-8")
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        (tmp / "favicon.svg").write_text(svg, encoding="utf-8")
        render(tmp / "favicon.svg", tmp)
        for name in ["favicon.svg", *PNGS]:
            (ROOT / name).write_bytes((tmp / name).read_bytes())
            if name != "icon-512.png":
                (ROOT / "bazi" / name).write_bytes((tmp / name).read_bytes())
    print(f"图标已换成“{char}”：favicon.svg、{'、'.join(PNGS)}，八字站同步三份，顶栏和页脚的印章 seal.svg")


main()
