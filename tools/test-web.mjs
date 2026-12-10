import { existsSync, readFileSync } from "node:fs";
import * as C from "../web/shared/lib/sky-clock.js";

let failed = 0;
const ok = (name, cond) => { console.log(`${cond ? "通过" : "失败"}  ${name}`); if (!cond) failed++; };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const section = (name) => console.log(`\n${name}`);

const channel = (v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
const luminance = ([r, g, b]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
const contrast = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
const hexRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

section("日出日落");
const t127 = C.sunTimes(2026, 12, 7), t621 = C.sunTimes(2026, 6, 21);
ok("12 月 7 日日出约 07:06", near(t127.rise, 426, 6));
ok("12 月 7 日日落约 16:54", near(t127.set, 1014, 6));
ok("夏至日出约 04:51、日落约 19:09", near(t621.rise, 291, 6) && near(t621.set, 1149, 6));
ok("12 月 7 日正午太阳高度约 33°", near(C.sunAltitude(2026, 12, 7, 720), 33, 2));
ok("午夜太阳在地平线下 40° 以下", C.sunAltitude(2026, 12, 7, 0) < -40);
ok("日落后 20 分钟以后是深色（17:20）", C.isSkyDark(2026, 12, 7, 17 * 60 + 20) === true);
ok("日落后不到 20 分钟还是浅色（17:05）", C.isSkyDark(2026, 12, 7, 17 * 60 + 5) === false);
ok("日出前 20 分钟以前是深色（06:40）", C.isSkyDark(2026, 12, 7, 6 * 60 + 40) === true);
ok("日出前不到 20 分钟是浅色（06:50）", C.isSkyDark(2026, 12, 7, 6 * 60 + 50) === false);
ok("正午到下一次换深浅约 314 分钟", near(C.minutesToSkySwitch(2026, 12, 7, 720), 314, 6));
ok("23:00 到下一次换深浅跨过午夜，约 467 分钟", near(C.minutesToSkySwitch(2026, 12, 7, 1380), 467, 7));
ok("12 月 31 日 23:00 跨年也算得出", near(C.minutesToSkySwitch(2026, 12, 31, 1380), 468, 8));

section("石面颜色");
ok("浅色档石面是纸色", C.stoneRgb("light", false, 30, true).join() === "246,244,239");
ok("深色档石面是墨色", C.stoneRgb("dark", true, -30, false).join() === "15,17,20");
ok("天色档黎明偏青", (([r, g, b]) => g >= r && b >= r)(C.stoneRgb("sky", false, -3, true)));
ok("天色档黄昏偏橙", (([r, g, b]) => r > g && g > b)(C.stoneRgb("sky", false, -3, false)));
const lightSet = [], darkSet = [];
for (let alt = -4; alt <= 90; alt += 0.5) for (const morning of [true, false]) lightSet.push(C.stoneRgb("sky", false, alt, morning));
for (let alt = -90; alt <= -4; alt += 0.5) for (const morning of [true, false]) darkSet.push(C.stoneRgb("sky", true, alt, morning));
ok("天色档浅色那套不暗于 #CCC7BA", lightSet.every((c) => luminance(c) >= 0.5723));
ok("天色档浅色那套上 #474B50 的字对比度不低于 4.5", lightSet.every((c) => contrast(c, hexRgb("#474B50")) >= 4.5));
ok("天色档深色那套不亮于 #222831", darkSet.every((c) => luminance(c) <= 0.0208));
ok("天色档深色那套上 #B4B8BF 的字对比度不低于 4.5", darkSet.every((c) => contrast(c, hexRgb("#B4B8BF")) >= 4.5));
ok("石面颜色都是整数", [...lightSet, ...darkSet].every((c) => c.every(Number.isInteger)));

section("主题");
const T = await import("../web/shared/lib/theme.js");
const store = new Map();
let storeThrows = false;
const fakeStorage = {
  getItem(k) { if (storeThrows) throw new Error("denied"); return store.has(k) ? store.get(k) : null; },
  setItem(k, v) { if (storeThrows) throw new Error("denied"); store.set(k, String(v)); },
};
const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
function fakeHtml() {
  const attrs = {};
  const classes = new Set();
  const html = {
    attrs,
    dataset: {},
    style: { setProperty(k, v) { this[k] = String(v); } },
    setAttribute(k, v) { attrs[k] = String(v); if (k.startsWith("data-")) html.dataset[camel(k.slice(5))] = String(v); },
    hasAttribute(k) { return k in attrs; },
    removeAttribute(k) { delete attrs[k]; if (k.startsWith("data-")) delete html.dataset[camel(k.slice(5))]; },
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c) },
  };
  return html;
}
function fakeMeta() {
  const meta = { content: "", setAttribute(k, v) { if (k === "content") meta.content = v; } };
  return meta;
}
const doc = fakeHtml(), meta = fakeMeta(), events = [];
globalThis.document = {
  documentElement: doc,
  visibilityState: "visible",
  querySelector: (s) => (s.includes("theme-color") ? meta : null),
  addEventListener() {},
  removeEventListener() {},
};
globalThis.window = {
  localStorage: fakeStorage,
  dispatchEvent: (e) => events.push(e),
  addEventListener() {},
  removeEventListener() {},
  setTimeout: () => 0,
};
ok("旧值 system 按天色", T.normalizeThemeMode("system") === "sky");
ok("空值按天色", T.normalizeThemeMode(null) === "sky");
ok("不认识的值按天色", T.normalizeThemeMode("auto") === "sky");
ok("三档的顺序和名字", T.THEME_MODES.join() === "sky,light,dark" && T.THEME_MODES.map((m) => T.THEME_LABELS[m]).join() === "天色,浅色,深色");
storeThrows = true;
ok("存储读不到时按天色", T.readStoredTheme() === "sky");
let threw = false, chosen;
try { chosen = T.setThemeMode("light"); } catch { threw = true; }
ok("存储写不进时选浅色不报错，本页生效", !threw && chosen === "light" && doc.dataset.theme === "light");
ok("存储写不进时本页记得选的是浅色", T.readStoredTheme() === "light");
storeThrows = false;
ok("天色档 17:20 是深色", T.resolveTheme("sky", new Date(2026, 11, 7, 17, 20)) === "dark");
ok("天色档正午是浅色", T.resolveTheme("sky", new Date(2026, 11, 7, 12, 0)) === "light");
ok("浅色档夜里也是浅色", T.resolveTheme("light", new Date(2026, 11, 7, 23, 0)) === "light");
ok("浅色档地址栏是纸色", (T.applyThemeDom("light"), meta.content === "#F6F4EF"));
ok("深色档地址栏是墨色", (T.applyThemeDom("dark"), meta.content === "#0F1114"));
T.setStoneColor("#202630");
ok("深色档不用石面颜色", meta.content === "#0F1114");
T.applyThemeDom("sky", new Date(2026, 11, 7, 22, 0));
ok("天色档设过石面颜色时地址栏用石面颜色", meta.content === "#202630");
T.setStoneColor(null);
ok("天色档没有石面颜色时用这一刻的深浅", meta.content === "#0F1114");
doc.dataset.fixtureNow = String(new Date(2026, 11, 7, 3, 0).getTime());
ok("截图模式下按固定时刻算", T.themeNow().getHours() === 3 && T.resolveTheme("sky") === "dark");
delete doc.dataset.fixtureNow;

section("主题到点自动换");
T.setThemeMode("sky");
ok("选天色写进存储", store.get("tm-theme") === "sky");
let fakeNow = new Date(2026, 11, 7, 17, 0), pending = null, delay = 0;
const stop = T.watchSkyTheme({ now: () => fakeNow, setTimer: (fn, ms) => { pending = fn; delay = ms; return 1; }, clearTimer() {} });
ok("17:00 是浅色", doc.dataset.theme === "light");
ok("17:00 时约 14 分钟后重新算", near(delay, (1034 - 1020) * 60000 + 1000, 6 * 60000));
fakeNow = new Date(2026, 11, 7, 17, 40);
pending();
ok("到点自动换成深色", doc.dataset.theme === "dark");
ok("自动换不写存储", store.get("tm-theme") === "sky");
ok("事件标明是自动换", events.at(-1).detail.auto === true && events.at(-1).detail.mode === "sky" && events.at(-1).detail.resolved === "dark");
fakeNow = new Date(2026, 11, 7, 23, 30);
pending();
ok("23:30 时下一次在明早日出前 20 分钟", near(delay, (1440 - 1410 + 407) * 60000 + 1000, 8 * 60000));
const before = events.length;
store.set("tm-theme", "light");
fakeNow = new Date(2026, 11, 8, 2, 0);
pending();
ok("存的档是浅色时到点不换深色", doc.dataset.theme === "light" && events.length === before + 1 && events.at(-1).detail.mode === "light");
stop();

section("主题内联脚本");
const vm = await import("node:vm");
class NightDate extends Date { constructor(...a) { if (a.length) super(...a); else super(2026, 11, 7, 22, 0); } }
const rgbHex = (s) => "#" + s.split(" ").map((v) => Number(v).toString(16).padStart(2, "0")).join("");
function runInline(code, { stored = null, throws = false, search = "" } = {}) {
  const html = fakeHtml(), m = fakeMeta(), saved = new Map(stored === null ? [] : [["tm-theme", stored]]);
  const sandbox = {
    document: { documentElement: html, querySelector: (s) => (s.includes("theme-color") ? m : null) },
    localStorage: {
      getItem(k) { if (throws) throw new Error("denied"); return saved.has(k) ? saved.get(k) : null; },
      setItem(k, v) { if (throws) throw new Error("denied"); saved.set(k, v); },
    },
    location: { search },
    Date: NightDate,
    URLSearchParams,
    window: {},
  };
  vm.runInNewContext(code, sandbox);
  return { html, meta: m, win: sandbox.window, saved };
}
const night = runInline(T.themeBootInline(), { stored: "system" });
ok("新站：存的是 system，夜里打开是深色", night.html.dataset.theme === "dark" && night.html.dataset.themeMode === "sky");
ok("新站：写好石面颜色", /^\d+ \d+ \d+$/.test(night.html.style["--water-stone"] || ""));
ok("新站：地址栏颜色等于石面颜色", night.meta.content === rgbHex(night.html.style["--water-stone"] || "0 0 0"));
ok("新站：天色档夜里水是暗的", night.html.style["--water-day"] === "0.000");
const night2 = runInline(T.themeBootInline(), { throws: true });
ok("新站：存储抛错也照算天色", night2.html.dataset.theme === "dark" && night2.html.dataset.themeMode === "sky");
const paper = runInline(T.themeBootInline(), { stored: "light" });
ok("新站：浅色档夜里也是浅色，石面是纸色", paper.html.dataset.theme === "light" && paper.html.style["--water-stone"] === "246 244 239" && paper.meta.content === "#F6F4EF");
ok("新站：浅色档夜里水也是亮的", paper.html.style["--water-day"] === "1.000" && paper.html.style["--water-stone"] === "246 244 239");
const noon = runInline(T.themeBootInline({ fixture: true }), { stored: "dark", search: "?date=2026-12-07&shike=1200&theme=sky" });
ok("截图模式：?theme 先写进存储", noon.saved.get("tm-theme") === "sky");
ok("截图模式：按地址里的时刻算", noon.html.dataset.theme === "light" && noon.html.dataset.fixtureNow === String(new Date(2026, 11, 7, 12, 0).getTime()));
const dusk = runInline(T.themeBootInline({ fixture: true }), { search: "?date=2026-12-07&shike=dusk&theme=sky" });
ok("截图模式：日落后 20 分钟是深色", dusk.html.dataset.theme === "dark");
ok("截图模式：日落后 20 分钟水的明暗不过半", Number(dusk.html.style["--water-day"]) <= 0.5);
ok("内联脚本不再写 --pond-*", !T.themeBootInline().includes("--pond"));
ok("正式版不读地址参数", !T.themeBootInline().includes("URLSearchParams"));
const old = runInline(T.THEME_BOOT_OLD_INLINE, { stored: "system" });
ok("旧页面：存的是 system，夜里是深色", old.html.attrs["data-theme"] === "dark");
ok("旧页面：给 mingan.js 留了 tmSkyDark", typeof old.win.tmSkyDark === "function" && old.win.tmSkyDark() === true);
const oldLight = runInline(T.THEME_BOOT_OLD_INLINE, { stored: "light" });
ok("旧页面：浅色档夜里也是浅色", oldLight.html.attrs["data-theme"] === "light");
const oldThrows = runInline(T.THEME_BOOT_OLD_INLINE, { throws: true });
ok("旧页面：存储抛错也照算天色", oldThrows.html.attrs["data-theme"] === "dark");

section("水面几何");
const G = await import("../web/main/lib/water-geometry.js");
const w = G.waterLayout(1440, 900), n = G.waterLayout(390, 844);
ok("1440 宽：岸线在 93%", w.narrow === false && near(w.shore, 837, 1e-9));
ok("1440 宽：字框边长 324，中心在 (1008, 432)", near(w.glyph.size, 324, 1e-9) && near(w.glyph.x + 162, 1008, 1e-9) && near(w.glyph.y + 162, 432, 1e-9));
ok("390 宽：岸线在 66%，字框边长约 228", n.narrow && near(n.shore, 557.04, 1e-6) && near(n.glyph.size, 227.88, 1e-6));
ok("960 宽算窄屏，961 宽算宽屏", G.waterLayout(960, 800).narrow && !G.waterLayout(961, 800).narrow);
const short = G.waterLayout(390, 560, 200);
ok("矮屏：字框上沿在“回到此刻”留位下方 16px", short.glyph.y >= 200 + G.TIME_BACK_ROOM + 16 - 1e-9);
ok("矮屏：字框下沿在岸线上方 16px", short.glyph.y + short.glyph.size <= short.shore - 16 + 1e-9);
ok("矮屏：字框在空水正中", near(short.glyph.y + short.glyph.size / 2, (200 + G.TIME_BACK_ROOM + 16 + short.shore - 16) / 2, 1e-9));
const wechat = G.waterLayout(390, 664, 241);
ok("手机浏览器常见高度 664：拨时间时墨字不小于 100px", wechat.glyph.size >= 100);
ok("放不下 48px 的字框就不放", G.waterLayout(390, 560, 300).glyph.size === 0);
ok("宽屏不受时辰行影响", G.waterLayout(1440, 900, 800).glyph.size === 324);
ok("23:00 在左边缘，子时正中在 1/24 处", G.glintPoint(w, 1380, 10).x === 0 && near(G.glintPoint(w, 0, 10).x, 60, 1e-9));
ok("太阳高 30°：y = 738 − 30/90 × 1.3 × 648", near(G.glintPoint(w, 720, 30).y, 457.2, 1e-9));
ok("太阳很高时不超过顶线的 0.6", near(G.glintPoint(w, 720, 90).y, 54, 1e-9));
ok("太阳在地平线下 20° 以下按 −20° 算", G.glintPoint(w, 0, -60).y === G.glintPoint(w, 0, -20).y);
const far = G.lightVec(w, { x: 1440, y: 450 });
ok("倒影离中心远时主光是单位长度，指向倒影", near(far[0], 1, 1e-9) && near(far[1], 0, 1e-9));
const mid = G.lightVec(w, { x: 720, y: 450 });
ok("倒影正好在首屏中心时主光长度是 0", mid[0] === 0 && mid[1] === 0);
let lightJump = 0;
for (let m = 600; m <= 720; m++) {
  const a = G.lightVec(w, G.glintPoint(w, m - 1, 31)), b = G.lightVec(w, G.glintPoint(w, m, 31));
  lightJump = Math.max(lightJump, Math.hypot(a[0] - b[0], a[1] - b[1]));
}
ok("倒影经过首屏中心附近时，主光逐分钟变化不超过 0.05", lightJump < 0.05);
ok("横拖一个首屏宽等于 24 小时", G.dragMinutes(1440, 1440) === 1440 && G.dragMinutes(-195, 390) === -720);
ok("时辰进度：子时开头是 0，正中是 0.5", G.inkProgress(1380) === 0 && G.inkProgress(0) === 0.5 && near(G.inkProgress(1379), 119 / 120, 1e-12));
ok("负的分钟也算得对", near(G.inkProgress(-1), 59 / 120, 1e-12));
ok("墨色：水亮时是浅色主题的正文色", G.inkLook(0, 1).rgb.join() === "24,26,28");
ok("墨色：水暗时是深色主题的正文色", G.inkLook(0, 0).rgb.join() === "236,234,228");
ok("不透明度：水亮 0.88、水暗 0.5", near(G.inkLook(0, 1).opacity, 0.88, 1e-9) && near(G.inkLook(0, 0).opacity, 0.5, 1e-9));
ok("初刻清楚，末刻几乎散尽", G.inkLook(0, 1).blur === 0 && G.inkLook(1, 1).opacity < 0.2 && G.inkLook(1, 1).blur > G.inkLook(0.5, 1).blur);
ok("竖着划是滚动", G.classifyMove(3, 12) === "scroll");
ok("横着划是拨时间", G.classifyMove(12, 3) === "drag");
ok("动得太少先不判断", G.classifyMove(2, 1) === "pending");

section("水的明暗");
const ts = C.sunTimes(2026, 12, 7);
ok("浅色档水一直亮，深色档一直暗", C.waterDay("light", 2026, 12, 7, 0) === 1 && C.waterDay("dark", 2026, 12, 7, 720) === 0);
ok("天色档：页面换深浅的那一刻正好是一半", C.waterDay("sky", 2026, 12, 7, ts.set + 20) === 0.5 && C.waterDay("sky", 2026, 12, 7, ts.rise - 20) === 0.5);
ok("天色档：前后各 20 分钟过渡完", C.waterDay("sky", 2026, 12, 7, ts.set) === 1 && C.waterDay("sky", 2026, 12, 7, ts.set + 40) === 0);
let mismatch = 0;
for (let mi = 0; mi < 1440; mi += 0.5) {
  const dk = C.isSkyDark(2026, 12, 7, mi), wd = C.waterDay("sky", 2026, 12, 7, mi);
  if (dk ? wd > 0.5 : wd < 0.5) mismatch++;
}
ok("天色档：深色页面不配亮水，浅色页面不配暗水", mismatch === 0);

section("主光");
const S = await import("../web/main/lib/sky-light.js");
const noonSky = S.skyState(2026, 12, 7, 720), midSky = S.skyState(2026, 12, 7, 0);
ok("没有月亮相关的字段", !Object.keys(noonSky).some((k) => /moon/i.test(k)) && !("lightDeg" in noonSky));
ok("正午光强接近 1", noonSky.lightI > 0.95 && noonSky.day === 1);
ok("夜里只剩很弱的天光", midSky.lightI > 0.1 && midSky.lightI < 0.15 && midSky.sunVis === 0);
const sh = S.textShadow(noonSky, [1, 0], true);
ok("光从右边来，文字影子朝左", sh.tx < 0 && near(sh.ty, 0, 1e-9) && sh.blur === 5);
ok("夜里文字没有投影", /,0(\.0+)?\)$/.test(S.textShadow(midSky, [1, 0], true).color));
const card = S.cardShadow(noonSky, [0, -1]);
ok("光从上面来，卡片影子朝下", near(card.dx, 0, 1e-9) && card.dy > 2);
ok("主光长度是 0 时卡片影子只剩基础的 2px", S.cardShadow(noonSky, [0, 0]).dy === 2);
ok("浅色档夜里水面不出星星", S.waterSky("light", -60).night === 0);
ok("深色档白天也有星星", S.waterSky("dark", 40).night === 1);
ok("天色档入夜后才有星星", S.waterSky("sky", -60).night === 1 && S.waterSky("sky", 30).night === 0);

section("墨字字体");
const F = await import("../web/main/lib/ink-font.js");
const added = [];
const fastFace = class { constructor(family, src) { this.family = family; this.src = src; } load() { return Promise.resolve(this); } };
const slowFace = class { load() { return new Promise((r) => setTimeout(() => r(this), 120)); } };
const failFace = class { load() { return Promise.reject(new Error("404")); } };
ok("字体到了：返回 true，加进页面", (await F.loadInkFont("/a.woff2", 100, fastFace, { add: (f) => added.push(f) })) === true && added.length === 1 && added[0].family === "LTY Ink");
let lateAdds = 0;
ok("超过时限：返回 false", (await F.loadInkFont("/a.woff2", 40, slowFace, { add: () => lateAdds++ })) === false);
await new Promise((r) => setTimeout(r, 160));
ok("超时以后才到的字体不加进页面", lateAdds === 0);
ok("加载出错：返回 false", (await F.loadInkFont("/a.woff2", 100, failFace, { add() {} })) === false);
ok("没有 FontFace：返回 false", (await F.loadInkFont("/a.woff2", 100, undefined, { add() {} })) === false);

section("帧率");
const P = await import("../web/main/lib/water-pace.js");
const d = P.createPace({ mobile: false, reduced: false });
ok("电脑空闲每秒 30 帧", d.wantFrame(0) && !d.wantFrame(20) && d.wantFrame(34));
d.markActive(34, "hand");
ok("手划水纹后 60 帧", d.wantFrame(51));
let last = 51;
for (let t = 68; t <= 2034; t += 17) if (d.wantFrame(t)) last = t;
ok("2 秒后回到 30 帧", !d.wantFrame(last + 17) && d.wantFrame(last + 34));
d.markActive(3000, "drop");
ok("自动落的水滴不加帧", d.wantFrame(3000) && !d.wantFrame(3017));
const m = P.createPace({ mobile: true, reduced: false });
m.setDragging(true);
ok("手机拖动时也最多 30 帧", m.wantFrame(0) && !m.wantFrame(20));
const r = P.createPace({ mobile: false, reduced: true });
ok("减少动态效果时不自己画", !r.wantFrame(0) && !r.wantFrame(100));
r.invalidate();
ok("有变化时只画一帧", r.wantFrame(200) && !r.wantFrame(300));
const s = P.createPace({ mobile: false, reduced: false });
for (let t = 0; t <= 2100; t += 60) s.record(t);
ok("空闲时平均 60 毫秒一帧，降一档", s.ratio === 1.25);
const fine = P.createPace({ mobile: false, reduced: false });
for (let t = 0; t <= 2100; t += 40) fine.record(t);
ok("平均 40 毫秒一帧不降档", fine.ratio === 1.5);
const f = P.createPace({ mobile: true, reduced: false });
for (let t = 0; t <= 9000; t += 80) f.record(t);
ok("降到 1 还慢就放弃", f.failed === true);
const g = P.createPace({ mobile: false, reduced: false });
for (const t of [0, 33, 66, 3000, 3033, 3066, 9000, 9033]) g.record(t);
ok("切到后台再回来的长间隔不算慢", g.ratio === 1.5 && !g.failed);
const sw = P.createPace({ mobile: false, reduced: false });
for (let t = 0; t <= 1900; t += 34) sw.record(t);
sw.markActive(1904, "hand");
for (let t = 1921; t <= 2300; t += 17) sw.record(t);
ok("从 30 帧换到 60 帧时不误降档", sw.ratio === 1.5);

section("首屏源码");
const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const landing = src("web/main/pages/LandingPage.svelte");
ok("落地页不再用圆池子", !landing.includes("PondDial") && !existsSync(new URL("../web/main/components/PondDial.svelte", import.meta.url)) && !existsSync(new URL("../web/main/lib/pond-geometry.js", import.meta.url)));
ok("落地页和主题都不再有 --pond-* 变量", !/--pond-/.test(landing + src("web/shared/lib/theme.js") + src("web/main/components/WaterHero.svelte")));
ok("时辰行和左栏影子都有标记", landing.includes("data-water-row") && (landing.match(/data-water-shadow=/g) || []).length >= 6);
ok("光束不再按时辰色板", !landing.includes("blendShichenPalette") && !src("web/main/components/SolarGlowStage.svelte").includes("sunVec"));
ok("首屏顶栏在水上是透明的", landing.includes("data-over-water"));
ok("首屏顶栏从页面一打开就是透明的", /<html[^>]*data-page="landing"[^>]*data-over-water/.test(src("tools/build-main.mjs")));

section("频道快讯");
const tgPost = (id, dt, text) => `<div class="tgme_widget_message_wrap js-widget_message_wrap"><div class="tgme_widget_message" data-post="${id}">${text ? `<div class="tgme_widget_message_text js-message_text" dir="auto">${text}</div>` : ""}<a class="tgme_widget_message_date" href="https://t.me/${id}"><time datetime="${dt}" class="time">x</time></a></div></div>`;
const tgPage = [
  tgPost("lintingyi/178", "2026-12-08T09:00:00+00:00", "<b>旧的一条</b><br/>正文"),
  tgPost("lintingyi/179", "2026-12-08T10:00:00+00:00", ""),
  tgPost("lintingyi/180", "2026-12-08T12:00:00+00:00", "没有加粗的标题<br/><br/>正文"),
  tgPost("javascript:alert(1)", "2026-12-08T13:00:00+00:00", "<b>地址不对的一条</b>"),
  tgPost("lintingyi/181", "2026-12-08T21:16:11+00:00", '<b>A &amp; B 发布 <a href="https://example.com">新模型</a></b><br/>正文'),
].join("");
const feed = await import("./channel-feed.mjs").catch(() => null);
const posts = feed ? feed.parseChannelPosts(tgPage) : [];
ok("取最新 3 条，新的在前，没有文字的跳过", posts.map((p) => p.url).join() === "https://t.me/lintingyi/181,https://t.me/lintingyi/180,https://t.me/lintingyi/178");
ok("日期按北京时间写成 月/日", posts[0]?.date === "12/9" && posts[1]?.date === "12/8");
ok("标题取加粗那一行，去掉标签、还原转义", posts[0]?.title === "A & B 发布 新模型");
ok("没有加粗时取第一行", posts[1]?.title === "没有加粗的标题");
ok("地址不是频道帖子的跳过", !posts.some((p) => p.title === "地址不对的一条"));
ok("空页面得到空列表", feed?.parseChannelPosts("").length === 0);
const fakeFetch = (res) => async () => res;
ok("取到页面时返回 3 条", (await feed?.fetchChannelPosts({ fetchImpl: fakeFetch({ ok: true, text: async () => tgPage }) }))?.length === 3);
ok("网络出错时返回空列表", (await feed?.fetchChannelPosts({ fetchImpl: async () => { throw new Error("offline"); } }))?.length === 0);
ok("页面返回错误码时返回空列表", (await feed?.fetchChannelPosts({ fetchImpl: fakeFetch({ ok: false, text: async () => tgPage }) }))?.length === 0);
ok("构建时取快讯并交给首页", src("tools/build-main.mjs").includes("fetchChannelPosts") && landing.includes("<SiteFooter channel={data.channel}"));

section("页脚和品牌标");
const footer = src("web/shared/components/SiteFooter.svelte");
const header = src("web/shared/components/SiteHeader.svelte");
ok("微信号只用来复制，页面上不显示", (footer.match(/WECHAT_ID/g) || []).length === 2 && footer.includes("text={WECHAT_ID}"));
ok("频道和私信用新链接", footer.includes("https://t.me/lintingyi") && footer.includes("https://t.me/LinTingMoon_bot") && !/t\.me\/tingmoon\b/.test(footer));
ok("顶栏和页脚都用印章做品牌标", header.includes("<BrandSeal") && footer.includes("<BrandSeal") && !header.includes("brand-sundial"));
const sealFile = new URL("../seal.svg", import.meta.url);
const sealPath = existsSync(sealFile) ? (readFileSync(sealFile, "utf8").match(/ d="([^"]+)"/) || [])[1] : "";
ok("印章上的字和网站图标是同一个", Boolean(sealPath) && src("favicon.svg").includes(`d="${sealPath}"`));
ok("印章是单独的文件，不把轮廓写进首屏", src("web/shared/ui/BrandSeal.svelte").includes("/seal.svg") && !existsSync(new URL("../web/shared/ui/seal-data.js", import.meta.url)) && /assetsInlineLimit[^\n]*seal\.svg/.test(src("tools/build-main.mjs")));

section("去白话命书不播整页换页动画");
const E = await import("../web/shared/lib/env.js");
ok("/bazi、/bazi/、/bazi/legal 算白话命书，/bazix 和 /shufang 不算", ["/bazi", "/bazi/", "/bazi/legal"].every(E.isBaziPath) && !E.isBaziPath("/bazix") && !E.isBaziPath("/shufang"));
const swapTo = (url) => {
  let onSwap = null;
  let skipped = false;
  E.skipPageTransitionIntoBazi({ addEventListener: (type, fn) => { if (type === "pageswap") onSwap = fn; } });
  onSwap({ activation: { entry: { url } }, viewTransition: { skipTransition: () => { skipped = true; } } });
  return skipped;
};
ok("外部：白话命书不开整页换页动画，主站页面要去那里时 Chrome 会报 Transition was aborted，所以离开时跳过", swapTo("https://linyii.xin/bazi/") && swapTo("https://linyii.xin/bazi/legal"));
ok("主站页面之间照常播换页动画", !swapTo("https://linyii.xin/shufang") && !swapTo("https://linyii.xin/"));
ok("主站的每个页面入口都装上", src("web/main/entries/mount-page.js").includes("skipPageTransitionIntoBazi(window)") && src("web/main/entries/index-client.js").includes("skipPageTransitionIntoBazi(window)"));

section("更新页、RSS 和回访提示同一份数据");
const GX = await import("../web/main/lib/gengxin.js");
const gx = JSON.parse(src("assets/gengxin.json")).xin;
ok("每条都有日期、标题、一句话和标签，第一个标签是上线、改进或下线", gx.every((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.ri) && x.ti && x.wen && Array.isArray(x.biao) && GX.GENGXIN_KINDS.includes(x.biao[0])));
ok("新的在前", gx.every((x, i) => i === 0 || gx[i - 1].ri >= x.ri));
ok("标题不加句号", gx.every((x) => !/[。．.]$/.test(x.ti)));
ok("站内链接以 / 开头", gx.every((x) => x.dizhi === undefined || x.dizhi.startsWith("/")));
const anchored = GX.withAnchors([{ ri: "2026-12-10", ti: "b" }, { ri: "2026-12-10", ti: "a" }, { ri: "2026-12-09", ti: "c" }]);
ok("同一天的锚点从最早那条数起，前面加新的不会换掉旧锚点", anchored.map((x) => x.id).join() === "2026-12-10-2,2026-12-10-1,2026-12-09-1");
ok("同一天的几条合在一个日期下", GX.groupByDay(anchored).map((d) => `${d.text}:${d.items.length}`).join() === "2026 年 12 月 10 日:2,2026 年 12 月 9 日:1");
const rss = GX.rssOf([{ ri: "2026-12-10", ti: "A & <B>", wen: "一句。", biao: ["上线", "书房"] }], { site: "https://linyii.xin", title: "t", description: "d" });
ok("RSS 转义标题，链接到更新页的锚点，日期按北京时间零点", rss.includes("<title>A &amp; &lt;B&gt;</title>") && rss.includes("https://linyii.xin/gengxin#2026-12-10-1") && rss.includes("Wed, 09 Dec 2026 16:00:00 GMT"));
ok("回访提示显示标题，添了不止一样时去更新页", landing.includes("returnNotice.first.ti") && !landing.includes("returnNotice.first.wen") && landing.includes('returnNotice.count > 1 || !returnNotice.first.dizhi ? "/gengxin"'));
ok("页脚有“更新”入口，sitemap 有更新页", footer.includes('{ href: "/gengxin", label: "更新" }') && src("sitemap.xml").includes("https://linyii.xin/gengxin</loc>"));

console.log(failed ? `\n${failed} 项失败` : "\nweb 纯函数全部通过");
process.exit(failed ? 1 : 0);
