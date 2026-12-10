import shutil
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ZHI = "子丑寅卯辰巳午未申酉戌亥"
NAMES = {1: "LTY Ink", 3: "LTYInk-Regular", 4: "LTY Ink", 6: "LTYInk-Regular", 16: "LTY Ink"}
KEEP_IDS = [0, 1, 2, 3, 4, 5, 6, 13, 14, 16]


def main(src, licence):
    out_dir = Path(__file__).resolve().parent.parent / "web" / "main" / "assets" / "fonts"
    out_dir.mkdir(parents=True, exist_ok=True)
    out = out_dir / "lty-ink.woff2"

    options = subset.Options()
    options.hinting = False
    options.layout_features = []
    options.name_IDs = KEEP_IDS
    options.name_languages = ["*"]
    options.flavor = "woff2"

    font = TTFont(src)
    sub = subset.Subsetter(options)
    sub.populate(text=ZHI)
    sub.subset(font)

    for rec in font["name"].names:
        if rec.nameID in NAMES:
            rec.string = NAMES[rec.nameID]

    font.flavor = "woff2"
    font.save(out)
    shutil.copyfile(licence, out_dir / "OFL.txt")

    check = TTFont(out)
    print(f"{out.name}: {out.stat().st_size / 1024:.1f} KB, {len(check.getGlyphOrder())} glyphs")
    print(f"family: {check['name'].getDebugName(1)}, missing: {[c for c in ZHI if ord(c) not in check.getBestCmap()]}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
