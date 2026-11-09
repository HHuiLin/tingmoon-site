/* 明暗：右上角三个图标，浅色、深色、跟随手机或电脑。色块滑到选中的那个，手机和电脑同一套。
   选择记在 localStorage("tm-theme")：light、dark、system，同一个域名下的各页共用。
   选「跟随」时不写 data-theme，系统到了晚上自动变深，这里也跟着变。
   页面里画布的线色通过 window.tmDark() 取当前明暗。 */
(() => {
  const K = "tm-theme", R = document.documentElement, MQ = matchMedia("(prefers-color-scheme: dark)");
  const ICON = {
    light: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="2.6"/><path d="M8 1.4v1.6M8 13v1.6M1.4 8h1.6M13 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1"/></svg>',
    dark: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13.2 9.6A5.6 5.6 0 0 1 6.4 2.8a5.6 5.6 0 1 0 6.8 6.8z"/></svg>',
    system: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="2.6" width="12" height="8" rx="1.2"/><path d="M6 13.4h4M8 10.6v2.8"/></svg>',
  };
  let neicun = null;
  const get = () => {
    try {
      const t = localStorage.getItem(K);
      if (t === "light" || t === "dark" || t === "system") return t;
    } catch (e) {}
    return neicun || "system";
  };
  const set = (m) => {
    neicun = m;
    try { localStorage.setItem(K, m); } catch (e) {}
  };
  const metas = [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => [m, m.content, m.media]);
  const xian = () => { const t = R.getAttribute("data-theme"); return t ? t === "dark" : MQ.matches; };
  window.tmDark = xian;
  const apply = (m) => {
    if (!m || m === "system") R.removeAttribute("data-theme");
    else R.setAttribute("data-theme", m);
    for (const [el, c, md] of metas) {
      if (!m || m === "system") { el.content = c; el.media = md; }
      else { el.content = getComputedStyle(R).getPropertyValue("--paper").trim(); el.media = "all"; }
    }
  };
  const place = (box, btn, first) => {
    const kuai = box.querySelector(".tm-qie-kuai");
    if (!kuai || !btn) return;
    const pr = box.getBoundingClientRect();
    const r = btn.getBoundingClientRect();
    if (!r.width) return;
    if (first) kuai.style.transition = "none";
    kuai.style.width = r.width + "px";
    kuai.style.transform = "translateX(" + (r.left - pr.left) + "px)";
    if (first) { kuai.offsetWidth; kuai.style.transition = ""; }
  };
  const paint = (first) => {
    const mode = get();
    for (const box of document.querySelectorAll(".tm-qie")) {
      let on = null;
      for (const b of box.querySelectorAll("[data-ming]")) {
        if (!b.querySelector("svg")) b.innerHTML = ICON[b.dataset.ming] || "";
        const yes = b.dataset.ming === mode;
        b.setAttribute("aria-checked", yes ? "true" : "false");
        if (yes) on = b;
      }
      place(box, on, first);
      if (!box.dataset.watch && "ResizeObserver" in window) {
        box.dataset.watch = "1";
        new ResizeObserver(() => paint(true)).observe(box);
      }
    }
  };
  apply(get());
  paint(true);
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest(".tm-qie [data-ming]");
    if (!b) return;
    set(b.dataset.ming);
    apply(b.dataset.ming);
    paint(false);
  });
  const gai = () => { if (get() === "system") apply("system"); paint(true); };
  MQ.addEventListener ? MQ.addEventListener("change", gai) : MQ.addListener(gai);
  addEventListener("storage", (e) => { if (e.key === K) { neicun = null; apply(get()); paint(true); } });
  document.addEventListener("lz-huilai", () => paint(true));
  addEventListener("pageshow", () => { apply(get()); paint(true); });
})();
