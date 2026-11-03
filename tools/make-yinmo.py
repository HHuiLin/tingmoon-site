# 洇墨：先有笔，墨才洇得开。笔触取自 Figma AI 画的「墨分五色」（tingmoon-yue/out/shuimo-wufen-yuan.png），
# 墨顺着笔触边往湿纸里化开，下面再铺一层极淡的水色。不用打转的噪声，打转就成烟了。
# 输出白底的墨 assets/yue/shuimo.jpg（月亮修掉，yue.js 现场画）和一张铺纸色、带原月亮的预览
import numpy as np
from pathlib import Path
from PIL import Image, ImageFilter

GEN = Path(__file__).resolve().parent.parent
OUT = GEN.parent / "tingmoon-yue" / "out"
YUAN = OUT / "shuimo-wufen-yuan.png"
CHU = GEN / "assets" / "yue" / "shuimo.jpg"
YULAN = OUT / "shuimo-yinbi-xiu.png"
W, H = 2560, 1440
HUA_X, HUA_Y, HUA_R = .7324, .3555, .0565   # 画里月亮的圆心和半径（按画宽算）
YUE_X, YUE_Y = .70, .34                     # 挪到 index.html 里 .yue 的位置
PAPER = np.array([239, 234, 224], float)
Y, X = np.mgrid[0:H, 0:W].astype(float); U, V = X / W, Y / H

def fbm(sx, sy, oct, seed, gain=.55):
    r = np.random.default_rng(seed); out = np.zeros((H, W)); amp = 1; tot = 0
    for i in range(oct):
        gw, gh = max(2, int(W / (sx / 2 ** i))) + 2, max(2, int(H / (sy / 2 ** i))) + 2
        out += np.asarray(Image.fromarray(r.random((gh, gw)).astype("float32"), "F").resize((W, H), Image.BICUBIC)) * amp
        tot += amp; amp *= gain
    out /= tot
    return (out - out.min()) / (out.max() - out.min())

def samp(a, x, y):
    x = np.clip(x, 0, W - 1.001); y = np.clip(y, 0, H - 1.001)
    x0, y0 = x.astype(int), y.astype(int); fx, fy = x - x0, y - y0
    if a.ndim == 3: fx, fy = fx[..., None], fy[..., None]
    return a[y0, x0] * (1 - fx) * (1 - fy) + a[y0, x0 + 1] * fx * (1 - fy) + a[y0 + 1, x0] * (1 - fx) * fy + a[y0 + 1, x0 + 1] * fx * fy

def blur(a, r):
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(r)), float) / 255

def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def wai(cx, cy, sx, sy):
    return np.exp(-(((U - cx) / sx) ** 2 + ((V - cy) / sy) ** 2))

# —— 笔：把画挪到月亮该在的位置 ——
yuan = np.asarray(Image.open(YUAN).convert("RGB").resize((W, H), Image.BICUBIC), float)
dx, dy = (HUA_X - YUE_X) * W, (HUA_Y - YUE_Y) * H
yuan = samp(yuan, X + dx, Y + dy)
L = yuan @ np.array([.299, .587, .114])
zhi = np.median(L[:, :int(W * .3)])
v = np.clip((np.clip(L / zhi, 0, 1) - .02) / (.965 - .02), 0, 1)
xw = fbm(22, 22, 3, 1) - .5; yw = fbm(22, 22, 3, 2) - .5
v = samp(v, X + xw * 3.4, Y + yw * 3.4)
bi = 1 - blur(v, 1.5)
r = np.hypot(U - YUE_X, (V - YUE_Y) * H / W)
bi *= ss(HUA_R, HUA_R + .012, r)                   # 修掉画里的月亮和月边那一笔
bi = bi * (1 - .55 * wai(.707, .068, .05, .032))   # 云头太实，减淡（坐标跟着画挪过）
bi = np.where(bi > .55, .55 + (bi - .55) * .62, bi)

# —— 洇：墨从笔触往外化开，近处细碎、远处几乎没有；顺纸纤维走，不打转 ——
qian = fbm(620, 120, 4, 11)                        # 哪里纸湿，哪里才洇得开
xian = fbm(26, 11, 4, 12, .62)
yin1 = blur(bi, 8) * ss(.3, .72, xian) * .55       # 贴着笔触的细碎毛边
yin2 = blur(bi, 26) * ss(.42, .74, qian) * ss(.3, .75, fbm(70, 22, 5, 13, .62)) * .62
yin3 = blur(bi, 80) * ss(.5, .8, qian) * .18

# —— 水色：水平线下一层极淡的墨，横向铺开，把几笔连成一片水 ——
SHUI = .715
d = np.clip((V - SHUI) / (1 - SHUI), 0, 1)
se = ss(SHUI - .03, SHUI + .05, V + (fbm(500, 70, 4, 24) - .5) * .05) * (1 - ss(.34, .9, d)) * ss(.2, .55, U) * (.3 + 1.1 * fbm(700, 40, 4, 21)) * .05
# 月影：水和墨都让开一道
ying = np.exp(-((U - YUE_X + (fbm(300, 40, 3, 22) - .5) * .05) / (.022 + .06 * d)) ** 2) * ss(SHUI - .005, SHUI + .03, V) * ss(.2, .8, fbm(420, 40, 3, 23)) * (1 - ss(.55, 1, d))

t = (1 - bi) * (1 - yin1) * (1 - yin2) * (1 - yin3) * (1 - se)
mo = 1 - t
mo *= 1 - .6 * ying
mo *= .95 + .06 * fbm(4, 4, 2, 31) + .06 * fbm(26, 14, 3, 32)   # 墨里的颗粒
mo = np.clip((mo - .008) / (1 - .008), 0, 1)                   # 太淡的不算墨，留白要干净
mo *= np.clip(U / .03, 0, 1) * np.clip(V / .03, 0, 1) * np.clip((1 - V) / .05, 0, 1)

Image.fromarray(((1 - mo * ss(HUA_R, HUA_R + .004, r)) * 255 + .5).astype("uint8")).save(CHU, quality=88, optimize=True)

yan = (1 - mo)[..., None] * PAPER
yue = ss(HUA_R + .001, HUA_R - .001, r)[..., None]
yr = yuan * (PAPER / np.median(yuan[:, :int(W * .3)], axis=(0, 1)))
Image.fromarray(np.clip(yan * (1 - yue) + yr * yue, 0, 255).astype("uint8")).save(YULAN, optimize=True)
Image.open(YULAN).resize((1280, 720), Image.LANCZOS).save(OUT / "_yinmo-kan.png")
print(CHU.stat().st_size, YULAN.stat().st_size, round(float(mo.max()), 3))
