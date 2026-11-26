(() => {
  const jing = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ka = document.querySelector(".feature");
  if (!ka) return;
  const host = document.createElement("div");
  host.className = "yao sz"; host.setAttribute("aria-hidden", "true");
  ka.prepend(host);

  const GAN_WUXING = { 甲: "木", 乙: "木", 丙: "火", 丁: "火", 戊: "土", 己: "土", 庚: "金", 辛: "金", 壬: "水", 癸: "水" };
  const ZHI_BENQI_WUXING = { 子: "水", 丑: "土", 寅: "木", 卯: "木", 辰: "土", 巳: "火", 午: "火", 未: "土", 申: "金", 酉: "金", 戌: "土", 亥: "水" };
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

  const DAYUN_STEPS_SHOWN = 6, YEARS_PER_DAYUN = 10;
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
        col.append(el("i", "sz-s", c.gs), el("b", "sz-g e-" + (GAN_WUXING[c.g] || ""), c.g), el("b", "sz-z e-" + (ZHI_BENQI_WUXING[c.z] || ""), c.z), el("i", "sz-s", c.zs));
      } else {
        col.append(el("i", "sz-s", "未填"), el("b", "sz-g", "—"), el("b", "sz-z", "—"), el("i", "sz-s", " "));
      }
      cols.append(col);
    });
    const dy = el("div", "sz-dy");
    const age = new Date().getFullYear() - m.birthYear + 1;
    const ticks = Array.from({ length: DAYUN_STEPS_SHOWN }, (_, k) => m.start + k * YEARS_PER_DAYUN);
    const currentStep = ticks.reduce((a, t, k) => (t <= age ? k : a), -1);
    ticks.forEach((t, k) => { const s = el("span", "sz-t" + (k === currentStep ? " now" : ""), String(t)); s.style.setProperty("--i", k); dy.append(s); });
    const cap = el("p", "sz-cap", own ? `你的命盘 · 日主${m.day}${GAN_WUXING[m.day] || ""}` : "示例命盘");
    host.append(cols, dy, cap);
    host.classList.toggle("is-in", jing || visible);
    shown = true;
  };

  new IntersectionObserver(([e], ob) => {
    if (!e.isIntersecting) return;
    visible = true; ob.disconnect();
    host.classList.add("is-in");
  }, { threshold: .35 }).observe(host);

  const onLocalPreview = ["localhost", "127.0.0.1"].includes(location.hostname);
  const markUrl = onLocalPreview ? "http://localhost:8794/mark" : "https://bazi.linyii.xin/mark";
  const origin = new URL(markUrl).origin;
  const valid = (m) => m && Array.isArray(m.cols) && m.cols.length === 4 && typeof m.day === "string" && Number.isFinite(m.start) && Number.isFinite(m.birthYear)
    && m.cols.every((c) => c && typeof c.l === "string" && (c.g === null || (typeof c.g === "string" && typeof c.z === "string" && typeof c.gs === "string" && typeof c.zs === "string")));
  let got = false;
  addEventListener("message", (ev) => {
    if (ev.origin !== origin || !ev.data || ev.data.type !== "tm-sizhu" || got) return;
    got = true;
    if (valid(ev.data.mark)) render(ev.data.mark, true); else if (!shown) render(null, false);
  });
  const SAMPLE_IF_SILENT_MS = 1400;
  const loadMarkFrame = () => {
    const f = document.createElement("iframe");
    f.src = markUrl; f.title = ""; f.hidden = true; f.setAttribute("aria-hidden", "true"); f.tabIndex = -1; f.referrerPolicy = "no-referrer";
    document.body.append(f);
    setTimeout(() => { if (!shown) render(null, false); }, SAMPLE_IF_SILENT_MS);
  };
  const loadFrameWhenIdle = () => (window.requestIdleCallback ? requestIdleCallback(loadMarkFrame, { timeout: 3000 }) : setTimeout(loadMarkFrame, 800));
  if (document.readyState === "complete") loadFrameWhenIdle(); else addEventListener("load", loadFrameWhenIdle, { once: true });
})();
