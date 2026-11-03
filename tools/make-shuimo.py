# 把 Figma AI 出的水墨画「墨分五色」（tingmoon-yue/out/shuimo-wufen-yuan.png）修成网页用的 assets/yue/shuimo.jpg：
# 去掉画自带的纸色（白底的墨，和网页纸色相乘）；修边缘锯齿、加墨在纸里的纹理；减淡太实的云头和水；水里让出月影；
# 修掉画里固定的月亮（真实圆缺由 yue.js 现场画）。同时出一张带原月亮、铺纸色的预览，放 Figma 比较用
import numpy as np
from pathlib import Path
from PIL import Image, ImageFilter

GEN = Path(__file__).resolve().parent.parent
OUT = GEN.parent / "tingmoon-yue" / "out"
YUAN = OUT / "shuimo-wufen-yuan.png"
CHU = GEN / "assets" / "yue" / "shuimo.jpg"
YULAN = OUT / "shuimo-wufen-xiu.png"
W, H = 2560, 1440
YUE_X, YUE_Y, YUE_R = .7324, .3555, .0565  # 画里月亮的圆心和半径（按画宽算），半径含月边那一笔淡墨
PAPER = np.array([239, 234, 224], float)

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
    return a[y0, x0] * (1 - fx) * (1 - fy) + a[y0, x0 + 1] * fx * (1 - fy) + a[y0 + 1, x0] * (1 - fx) * fy + a[y0 + 1, x0 + 1] * fx * fy

def blur(a, r):
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(r)), float) / 255

def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def wai(cx, cy, sx, sy):  # 一块柔和的范围，坐标都按画的宽高算
    return np.exp(-(((U - cx) / sx) ** 2 + ((V - cy) / sy) ** 2))

yuan = Image.open(YUAN).convert("RGB").resize((W, H), Image.BICUBIC)
Y, X = np.mgrid[0:H, 0:W].astype(float); U, V = X / W, Y / H
L = np.asarray(yuan.convert("L"), float)
zhi = np.median(L[:, :int(W * .3)])                     # 左边全是空纸，取它当纸色
v = np.clip((np.clip(L / zhi, 0, 1) - .02) / (.965 - .02), 0, 1)

# 边缘：放大后的锯齿用细碎的纤维扰动打散，再稍微化开，像墨渗进纸里
xw = fbm(22, 22, 3, 1) - .5; yw = fbm(22, 22, 3, 2) - .5
v = samp(v, X + xw * 3.4, Y + yw * 3.4)
d = 1 - blur(v, 1.7)                                    # d：墨的浓度
qin = blur(d, 5)
d = np.maximum(d, qin * .42 * ss(.34, .8, fbm(12, 12, 3, 3)))  # 墨顺着纸纤维往外爬一点点

# 云头：太实、形状也太具体，减淡并让它和后面的墨融一点
tou = wai(.739, .083, .05, .032)
d = d * (1 - .62 * tou) + blur(d, 14) * .34 * tou
# 水面中段太沉，整体收一点；最浓也不到全黑
d *= 1 - .2 * wai(.657, .81, .17, .032)
d = np.where(d > .55, .55 + (d - .55) * .62, d)

# 墨的颗粒：水分不匀，墨色里有细小的沉淀
li = fbm(4, 4, 2, 4); wu = fbm(26, 14, 3, 5)
d *= .9 + .11 * li + .09 * wu

# 月影：月亮正下方，水让出一道断断续续的白
sui = fbm(300, 26, 3, 6)
pian = (fbm(220, 60, 3, 7) - .5) * .045
kuan = .02 + .045 * np.clip((V - .68) / .2, 0, 1)
ying = np.exp(-((U - YUE_X + pian) / kuan) ** 2) * ss(.26, .72, sui) * ss(.66, .7, V) * (1 - ss(.86, .92, V))
d *= 1 - .8 * ying

r = np.hypot(U - YUE_X, (V - YUE_Y) * H / W)
bian = np.clip(U / .03, 0, 1) * np.clip(V / .03, 0, 1) * np.clip((1 - V) / .05, 0, 1)
d = np.clip(d * bian, 0, 1)

# 预览：铺纸色，月亮还留在画里
yan = (1 - d)[..., None] * PAPER
yr = np.asarray(yuan, float) * (PAPER / np.median(np.asarray(yuan, float)[:, :int(W * .3)], axis=(0, 1)))
yue = ss(YUE_R + .002, YUE_R - .002, r)[..., None]
Image.fromarray(np.clip(yan * (1 - yue) + yr * yue, 0, 255).astype("uint8")).save(YULAN, optimize=True)

# 网页：修掉月亮，白底的墨
wang = 1 - d * ss(YUE_R, YUE_R + .012, r)
Image.fromarray((wang * 255 + .5).astype("uint8")).save(CHU, quality=88, optimize=True)
print(CHU.stat().st_size, YULAN.stat().st_size)
c = Image.open(YULAN)
c.crop((1100, 0, 2560, 540)).save(OUT / "_xiu-yun.png"); c.crop((900, 880, 2560, 1440)).save(OUT / "_xiu-shui.png")
