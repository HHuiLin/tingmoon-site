/* 明暗切换：点一下，换成和现在相反的那一个——眼前是浅色就变深色，是深色就变浅色，每一下都看得出变化。
   选择记在 localStorage("tm-theme")，同一个域名下的各页共用。
   从没选过、或选的正好和手机/电脑当前的明暗一样时，不写 data-theme，继续跟着系统走（系统到了晚上自动变深，这里也跟着变）。
   按钮上的图标就是眼前的明暗：浅色是太阳，深色是月亮。
   页面里画布的线色（月亮水纹、烟线、墨圈）通过 window.tmDark() 取当前明暗。 */
(() => {
  const K = "tm-theme", R = document.documentElement, MQ = matchMedia("(prefers-color-scheme: dark)");
  const NAME = { light: "浅色", dark: "深色" };
  const ICON = {
    light: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="2.8"/><path d="M8 1.6v1.5M8 12.9v1.5M1.6 8h1.5M12.9 8h1.5M3.5 3.5l1 1M11.5 11.5l1 1M12.5 3.5l-1 1M4.5 11.5l-1 1"/></svg>',
    dark: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13.2 9.6A5.6 5.6 0 0 1 6.4 2.8a5.6 5.6 0 1 0 6.8 6.8z"/></svg>',
  };
  let neicun = null; // 浏览器不让写 localStorage 时，这一页里先记在这儿，点了照样有反应
  const get = () => { try { const t = localStorage.getItem(K); if (t === "light" || t === "dark") return t; } catch (e) {} return neicun; };
  const set = m => { neicun = m; try { m ? localStorage.setItem(K, m) : localStorage.removeItem(K); } catch (e) {} };
  const metas = [...document.querySelectorAll('meta[name="theme-color"]')].map(m => [m, m.content, m.media]);
  const xian = () => { const t = R.getAttribute("data-theme"); return t ? t === "dark" : MQ.matches; }; // 眼前是不是深色
  window.tmDark = xian;
  const apply = m => {
    if (!m) R.removeAttribute("data-theme"); else R.setAttribute("data-theme", m);
    // 浏览器顶栏颜色：手动选了就两条都定成那一种，跟随系统就还原
    for (const [el, c, md] of metas) {
      if (!m) { el.content = c; el.media = md; } else { el.content = m === "dark" ? "#14120F" : "#EFEAE0"; el.media = "all"; }
    }
  };
  const paint = () => {
    const now = xian() ? "dark" : "light", next = now === "dark" ? "light" : "dark";
    for (const b of document.querySelectorAll(".tm-qie")) {
      b.innerHTML = ICON[now];
      b.setAttribute("aria-label", `现在是${NAME[now]}，点一下换成${NAME[next]}`);
      b.title = `现在是${NAME[now]}（点一下换成${NAME[next]}）`;
    }
  };
  apply(get());
  paint();
  document.addEventListener("click", ev => {
    if (!ev.target.closest(".tm-qie")) return;
    const next = xian() ? "light" : "dark";
    const m = (next === "dark") === MQ.matches ? null : next; // 和系统一样的，就回到“跟着系统”
    set(m); apply(m); paint();
  });
  // 系统的明暗变了（比如到晚上自动变深）：没手动选过的，这一页和按钮图标一起跟着变
  const gai = () => { if (!get()) { apply(null); } paint(); };
  MQ.addEventListener ? MQ.addEventListener("change", gai) : MQ.addListener(gai);
  // 别的标签页改了选择，这一页跟着变
  addEventListener("storage", e => { if (e.key === K) { neicun = null; apply(get()); paint(); } });
  // 换页动画拿回来的新页面里也有按钮，换完再画一次
  document.addEventListener("lz-huilai", paint);
  // 从别的页“后退”回来时，页面可能是缓存里的旧样子：按现在的选择再对一次
  addEventListener("pageshow", () => { apply(get()); paint(); });
})();
