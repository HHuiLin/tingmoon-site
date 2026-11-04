/* 首页“白话命书”卡片右下的记号：四柱。
   - 第一次来、还没排过自己的命盘：显示一张示例命盘（丙子 乙未 戊午 辛酉）
   - 排过自己的命盘：每次打开显示自己的四柱（日主用朱色圈出）
   自己的命盘存在八字站（bazi.tingmoon.com）那台设备的浏览器里，这里藏一个小框架去它的 /mark.html 要，
   那一页只把四柱、十神和起运岁数用 postMessage 递过来，不经过任何服务器，也不会放进网址或 cookie。
   滑到时一柱一柱浮出来，日主最后圈上朱框，大运的刻度从左往右写过去。减少动画：直接画好 */
(() => {
  const jing = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ka = document.querySelector(".feature");
  if (!ka) return;
  const host = document.createElement("div");
  host.className = "yao sz"; host.setAttribute("aria-hidden", "true");
  ka.prepend(host);

  const WX = { 甲: "木", 乙: "木", 丙: "火", 丁: "火", 戊: "土", 己: "土", 庚: "金", 辛: "金", 壬: "水", 癸: "水" };
  // 地支的五行（本气）。字按五行上色，和八字站里的命盘一样
  const ZX = { 子: "水", 丑: "土", 寅: "木", 卯: "木", 辰: "土", 巳: "火", 午: "火", 未: "土", 申: "金", 酉: "金", 戌: "土", 亥: "水" };
  const SAMPLE = {
    day: "戊", start: 5, birthYear: 1996,
    cols: [
      { l: "年", g: "丙", z: "子", gs: "偏印", zs: "正财" },
      { l: "月", g: "乙", z: "未", gs: "正官", zs: "劫财" },
      { l: "日", g: "戊", z: "午", gs: "日主", zs: "正印" },
      { l: "时", g: "辛", z: "酉", gs: "伤官", zs: "伤官" },
    ],
  };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  let shown = false, visible = false;
  const render = (mark, own) => {
    const m = mark || SAMPLE;
    host.replaceChildren();
    const cols = el("div", "sz-cols");
    m.cols.forEach((c, i) => {
      const me = c.l === "日", col = el("div", "sz-col" + (me ? " me" : "") + (c.g ? "" : " wu"));
      col.style.setProperty("--i", i);
      col.append(el("i", "sz-l", c.l));
      if (c.g) {
        col.append(el("i", "sz-s", c.gs), el("b", "sz-g e-" + (WX[c.g] || ""), c.g), el("b", "sz-z e-" + (ZX[c.z] || ""), c.z), el("i", "sz-s", c.zs));
      } else {
        col.append(el("i", "sz-s", "未填"), el("b", "sz-g", "—"), el("b", "sz-z", "—"), el("i", "sz-s", " "));
      }
      cols.append(col);
    });
    // 大运：六个刻度，每 10 年一步，现在走到的那一步用朱色
    const dy = el("div", "sz-dy");
    const age = new Date().getFullYear() - m.birthYear + 1;
    const ticks = Array.from({ length: 6 }, (_, k) => m.start + k * 10);
    const now = ticks.reduce((a, t, k) => (t <= age ? k : a), -1);
    ticks.forEach((t, k) => { const s = el("span", "sz-t" + (k === now ? " now" : ""), String(t)); s.style.setProperty("--i", k); dy.append(s); });
    const cap = el("p", "sz-cap", own ? `你的命盘 · 日主${m.day}${WX[m.day] || ""}` : "示例命盘");
    host.append(cols, dy, cap);
    // 卡片底下“测我的八字”：自己排过了，就改成“看我的命盘”
    const go = ka.querySelector(".go");
    if (go && go.firstChild && go.firstChild.nodeType === 3) go.firstChild.nodeValue = own ? "看我的命盘 " : "测我的八字 ";
    host.classList.toggle("is-in", jing || visible);
    shown = true;
  };

  // 滑到时再浮出来
  new IntersectionObserver(([e], ob) => {
    if (!e.isIntersecting) return;
    visible = true; ob.disconnect();
    host.classList.add("is-in");
  }, { threshold: .35 }).observe(host);

  // 去八字站要自己的四柱记号。本机看（localhost）就连本机的八字站
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  const src = local ? "http://localhost:8794/mark" : "https://bazi.tingmoon.com/mark";
  const origin = new URL(src).origin;
  const valid = (m) => m && Array.isArray(m.cols) && m.cols.length === 4 && typeof m.day === "string" && Number.isFinite(m.start) && Number.isFinite(m.birthYear)
    && m.cols.every((c) => c && typeof c.l === "string" && (c.g === null || (typeof c.g === "string" && typeof c.z === "string" && typeof c.gs === "string" && typeof c.zs === "string")));
  let got = false;
  addEventListener("message", (ev) => {
    if (ev.origin !== origin || !ev.data || ev.data.type !== "tm-sizhu" || got) return;
    got = true;
    if (valid(ev.data.mark)) render(ev.data.mark, true); else if (!shown) render(null, false);
  });
  // 等首页自己的东西都到齐、浏览器空下来再去要：这个小框架其实是整张八字页，抢在前面会拖慢首屏（也拖住“加载完成”）
  const qu = () => {
    const f = document.createElement("iframe");
    f.src = src; f.title = ""; f.hidden = true; f.setAttribute("aria-hidden", "true"); f.tabIndex = -1; f.referrerPolicy = "no-referrer";
    document.body.append(f);
    // 八字站没回应（断网、被拦）就先用示例，不让这块空着
    setTimeout(() => { if (!shown) render(null, false); }, 1400);
  };
  const kong = () => (window.requestIdleCallback ? requestIdleCallback(qu, { timeout: 3000 }) : setTimeout(qu, 800));
  if (document.readyState === "complete") kong(); else addEventListener("load", kong, { once: true });
})();
