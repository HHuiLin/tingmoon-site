/* 移步换景：滑到哪里，带 .jian 的那一块才浮出来。首页、书房、颐养共用。
   页面里写一句 window.tmYiBu("0px 0px -8% 0px")：括号里是“进到屏幕多深才浮出来”（底部负得越多，要滑得越深）。
   这个文件要比各页的内联脚本先执行，所以引用它时不能加 defer。
   万一它没加载到：页头那段“保险”会在 2.5 秒后撤掉 js 标记，所有内容直接显示，不会留空白。 */
window.tmYiBu = (margin = "0px 0px -8% 0px") => {
  document.documentElement.classList.add("lz-ok"); // 告诉“保险”：脚本走到这里了，没出错
  const items = [...document.querySelectorAll(".jian")];
  // 看到就加上 dao，开始浮现。浮现大约 1.1 秒；滑快了过渡会停在半透明，到点或过渡结束就直接显示
  const show = (el) => {
    el.classList.add("dao");
    const done = () => el.classList.add("luo");
    const t = setTimeout(done, 1400);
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
  // 滑得很快时，观察器可能整块跳过，过渡也会停在半透明。已经进过画面的，直接显示
  let lastY = scrollY, ticking = false;
  const sweep = () => {
    ticking = false;
    const fast = Math.abs(scrollY - lastY) > 120;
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
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(sweep); } }, { passive: true });
};
