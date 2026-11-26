window.tmYiBu = (margin = "0px 0px -8% 0px") => {
  const SETTLE_AFTER_MS = 1400, FAST_SCROLL_PX = 120;
  const markScriptReachedForFallback = () => document.documentElement.classList.add("lz-ok");
  markScriptReachedForFallback();
  const items = [...document.querySelectorAll(".jian")];
  const show = (el) => {
    el.classList.add("dao");
    const done = () => el.classList.add("luo");
    const t = setTimeout(done, SETTLE_AFTER_MS);
    el.addEventListener("transitionend", (e) => {
      if (e.target !== el || e.propertyName !== "opacity") return;
      clearTimeout(t);
      done();
    });
  };
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!("IntersectionObserver" in window) || reduce) { items.forEach((el) => el.classList.add("dao", "luo")); return; }
  const kan = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { show(e.target); kan.unobserve(e.target); }
  }), { rootMargin: margin });
  items.forEach(el => kan.observe(el));
  let lastY = scrollY, ticking = false;
  const showWhatObserverSkipped = () => {
    ticking = false;
    const fast = Math.abs(scrollY - lastY) > FAST_SCROLL_PX;
    lastY = scrollY;
    for (const el of items) {
      if (el.classList.contains("luo")) continue;
      const r = el.getBoundingClientRect();
      const seen = r.top < innerHeight && r.bottom > 0;
      const passed = r.bottom <= 0;
      if (!seen && !(fast && passed)) continue;
      if (fast) el.classList.add("dao", "luo");
      else show(el);
      kan.unobserve(el);
    }
  };
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(showWhatObserverSkipped); } }, { passive: true });
};
