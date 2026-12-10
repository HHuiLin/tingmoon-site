(() => {
  const K = "tm-theme", R = document.documentElement, MQ = matchMedia("(prefers-color-scheme: dark)");
  const ICON = {
    light: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="2.6"/><path d="M8 1.4v1.6M8 13v1.6M1.4 8h1.6M13 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1"/></svg>',
    dark: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13.2 9.6A5.6 5.6 0 0 1 6.4 2.8a5.6 5.6 0 1 0 6.8 6.8z"/></svg>',
    sky: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 11.5h12M4.5 11.5a3.5 3.5 0 0 1 7 0M8 4.2v1.4M3.6 6.4l1 1M12.4 6.4l-1 1M5 14h6"/></svg>',
  };
  let neicun = null;
  const get = () => {
    try {
      const t = localStorage.getItem(K);
      if (t === "sky" || t === "light" || t === "dark") return t;
    } catch (e) {}
    return neicun || "sky";
  };
  const set = (m) => {
    neicun = m;
    try { localStorage.setItem(K, m); } catch (e) {}
  };
  const metas = [...document.querySelectorAll('meta[name="theme-color"]')];
  const xian = () => { const t = R.getAttribute("data-theme"); return t ? t === "dark" : MQ.matches; };
  window.tmDark = xian;
  const apply = (m) => {
    if (m === "sky") R.setAttribute("data-theme", window.tmSkyDark && window.tmSkyDark() ? "dark" : "light");
    else R.setAttribute("data-theme", m);
    for (const el of metas) {
      el.content = getComputedStyle(R).getPropertyValue("--paper").trim();
      el.media = "all";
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
  const ORDER = ["sky", "light", "dark"];
  const ONE_BUTTON = matchMedia("(max-width: 767px)");
  const pick = (b) => {
    if (!ONE_BUTTON.matches) return b.dataset.ming;
    return ORDER[(ORDER.indexOf(get()) + 1) % ORDER.length];
  };
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest(".tm-qie [data-ming]");
    if (!b) return;
    const m = pick(b);
    set(m);
    apply(m);
    paint(false);
    if (ONE_BUTTON.matches) {
      const next = b.parentElement.querySelector('[data-ming="' + m + '"]');
      next.classList.remove("huan"); void next.offsetWidth; next.classList.add("huan");
      next.focus({ preventScroll: true });
    }
  });
  setInterval(() => { if (get() === "sky") { apply("sky"); paint(true); } }, 60000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") apply(get()); });
  addEventListener("storage", (e) => { if (e.key === K) { neicun = null; apply(get()); paint(true); } });
  document.addEventListener("lz-huilai", () => paint(true));
  addEventListener("pageshow", () => { apply(get()); paint(true); });
})();
