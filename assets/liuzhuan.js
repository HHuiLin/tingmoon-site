/* 流转：点了链接以后怎么走、网慢了怎么说、断网了怎么办。首页、书房、404 共用。
   别的脚本也能借它说一句话：window.liuzhuan.shuo("……", [["按钮字", 点了做什么]]) */
(() => {
  const html = document.documentElement;
  const jing = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const vt = false; // 不再借浏览器的整页换页动画（卡），统一走“旧页淡出、新页浮上来”

  const tiao = document.createElement("div"); tiao.className = "lz-tiao"; tiao.setAttribute("aria-hidden", "true");
  const ti = document.createElement("div"); ti.className = "lz-ti"; ti.setAttribute("role", "status"); ti.setAttribute("aria-live", "polite");
  /* 等的时候不让人面对一张空白：一张和纸同色的“翻页”底，里面是几条会轻轻呼吸的骨架线，写着要去哪 */
  const kong = document.createElement("div"); kong.className = "lz-kong"; kong.setAttribute("aria-hidden", "true");
  kong.innerHTML = '<div class="lz-kong-nei"><p class="lz-ming"></p><div class="lz-gu"><b></b><b></b><b></b></div></div>';
  const mingEl = kong.querySelector(".lz-ming");
  document.body.append(kong, tiao, ti);
  const quMing = u => u.origin !== location.origin ? "八字" : /shufang/.test(u.pathname) ? "书房" : /yiyang/.test(u.pathname) ? "颐养" : /^\/(index\.html)?$/.test(u.pathname) ? "首页" : "";

  let shouJi;
  /* 提醒小图：断网 = 信号弧一格格闪灭、斜线划过；来网 = 信号弧一格格亮起 */
  const TU = {
    duan: '<svg class="lz-tu" viewBox="0 0 24 24" aria-hidden="true"><path class="h h3" d="M3.5 9.2a12.5 12.5 0 0 1 17 0"/><path class="h h2" d="M6.5 12.6a8.2 8.2 0 0 1 11 0"/><path class="h h1" d="M9.4 15.8a4 4 0 0 1 5.2 0"/><circle class="d" cx="12" cy="19" r="1.3"/><path class="xie" d="M4.5 4.5l15 15"/></svg>',
    lai: '<svg class="lz-tu" viewBox="0 0 24 24" aria-hidden="true"><path class="h h3" d="M3.5 9.2a12.5 12.5 0 0 1 17 0"/><path class="h h2" d="M6.5 12.6a8.2 8.2 0 0 1 11 0"/><path class="h h1" d="M9.4 15.8a4 4 0 0 1 5.2 0"/><circle class="d" cx="12" cy="19" r="1.3"/></svg>',
  };
  const shuo = (wen, anniu = [], ting = 0, tu = "") => {
    clearTimeout(shouJi);
    ti.className = "lz-ti" + (tu ? " lz-" + tu : "");
    ti.replaceChildren(Object.assign(document.createElement("span"), { textContent: wen }));
    if (TU[tu]) { const w = document.createElement("i"); w.className = "lz-tuwai"; w.innerHTML = TU[tu]; ti.prepend(w); }
    for (const [zi, zuo] of anniu) {
      const b = Object.assign(document.createElement("button"), { type: "button", textContent: zi });
      b.addEventListener("click", zuo); ti.append(b);
    }
    void ti.offsetWidth; // 让图每次出现都从头动一遍
    ti.classList.add("xian");
    if (ting) shouJi = setTimeout(shou, ting);
  };
  const shou = () => ti.classList.remove("xian");

  /* 走：点了链接。快的话什么提示都不出；3 秒还没开说一声网慢；12 秒还没开给两条路 */
  let ji = [];
  const huiLai = () => {
    ji.forEach(clearTimeout); ji = [];
    html.classList.remove("lz-zou", "lz-man"); shou();
  };
  const zou = (url, danChu) => {
    if (!navigator.onLine) {
      shuo("现在没有网，打不开新的一页", [["再试一次", () => zou(url, danChu)]], 0, "duan");
      return;
    }
    huiLai();
    const ming = quMing(new URL(url, location.href));
    mingEl.textContent = ming ? "正在打开" + ming : "正在打开";
    html.classList.add("lz-zou");
    ji.push(setTimeout(() => shuo("网有点慢，正在打开"), 3000));
    ji.push(setTimeout(() => { html.classList.add("lz-man"); shuo("还没打开，网可能不太好", [
      // 先看有没有网，没网就别再走一遍（zou 自己会说“现在没有网”）
      ["再试一次", () => { if (!navigator.onLine) return zou(url, danChu); zou(url, false); location.href = url; }],
      ["留在这里", () => { window.stop(); huiLai(); }],
    ]); }, 12000));
    // 马上出发，不再先等旧页淡完：旧页留在原处，骨架盖在上面，等新页一到就换
    if (danChu) location.href = url;
  };

  document.addEventListener("click", ev => {
    if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    const a = ev.target.closest("a[href]");
    if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download") || a.dataset.lz === "zhi") return;
    const url = new URL(a.href, location.href);
    if (!/^https?:$/.test(url.protocol)) return;
    if (url.origin === location.origin && url.pathname === location.pathname && url.search === location.search) return; // 本页里跳
    const waibu = url.origin !== location.origin;
    // 站内又支持换页动画：让浏览器自己换，这里只管提示；其余情况先淡出再走
    const ziJi = !waibu && vt && !jing;
    if (!ziJi || !navigator.onLine) ev.preventDefault();
    // 首页“书房”“颐养”的名字跟着飞到那一页的大标题上
    if (ziJi && a.dataset.ming) {
      const m = document.querySelector(a.dataset.ming), r = m && m.getBoundingClientRect();
      if (r && r.bottom > 0 && r.top < innerHeight) m.style.viewTransitionName = a.dataset.mingZi || "shufang-ming";
    }
    zou(url.href, !ziJi);
  });

  // 按“后退”回到这页时（浏览器直接拿出了刚才的页面），把淡掉的样子恢复
  addEventListener("pageshow", ev => {
    if (ev.persisted) { huiLai(); document.dispatchEvent(new Event("lz-huilai")); document.querySelectorAll("[style*='view-transition-name']").forEach(el => { el.style.viewTransitionName = ""; }); }
  });

  /* 提前备好：鼠标停在站内链接上（或手指按下）时，悄悄先把下一页取回来，点下去就快 */
  const bei = new Set();
  const yuQu = ev => {
    const a = ev.target.closest && ev.target.closest("a[href]");
    if (!a) return;
    const url = new URL(a.href, location.href);
    // 去别的网站（八字站）：先把网络连上，点下去就少等一轮握手
    if (/^https?:$/.test(url.protocol) && url.origin !== location.origin) {
      if (!bei.has(url.origin)) { bei.add(url.origin); document.head.append(Object.assign(document.createElement("link"), { rel: "preconnect", href: url.origin })); }
      return;
    }
    if (url.pathname === location.pathname || bei.has(url.pathname)) return;
    bei.add(url.pathname);
    document.head.append(Object.assign(document.createElement("link"), { rel: "prefetch", href: url.pathname }));
    (a.dataset.bei || "").split(" ").filter(Boolean).forEach(href =>
      document.head.append(Object.assign(document.createElement("link"), { rel: "prefetch", href })));
  };
  document.addEventListener("pointerover", yuQu, { passive: true });
  document.addEventListener("touchstart", yuQu, { passive: true });
  document.addEventListener("focusin", yuQu);

  /* 断网、来网 */
  addEventListener("offline", () => shuo("现在没有网。这一页还能看，新的一页要等网回来", [], 0, "duan"));
  addEventListener("online", () => shuo("网回来了", [], 2400, "lai"));

  window.liuzhuan = { shuo, shou };
})();
