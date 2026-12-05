(() => {
  const html = document.documentElement;
  const { OUR_HOSTS } = tanhuang;

  const tiao = document.createElement("div"); tiao.className = "lz-tiao"; tiao.setAttribute("aria-hidden", "true");
  const ti = document.createElement("div"); ti.className = "lz-ti"; ti.setAttribute("role", "status"); ti.setAttribute("aria-live", "polite");
  const kong = document.createElement("div"); kong.className = "lz-kong"; kong.setAttribute("aria-hidden", "true");
  kong.innerHTML = '<div class="lz-kong-nei"><p class="lz-ming"></p><div class="lz-gu"><b></b><b></b><b></b></div></div>';
  const mingEl = kong.querySelector(".lz-ming");
  document.body.append(kong, tiao, ti);
  const MAIN_SITE_LOCAL_PORTS = new Set(["8793", "8795"]);
  const PAGE_NAMES = [[/^\/shufang/, "书房"], [/^\/yiyang/, "颐养"], [/^\/legal/, "隐私说明"], [/^\/(index(\.html)?)?$/, "首页"]];
  const pageName = u => (PAGE_NAMES.find(([re]) => re.test(u.pathname)) || [, ""])[1];
  const isBazi = u => /^bazi\./.test(u.hostname) || (/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && !MAIN_SITE_LOCAL_PORTS.has(u.port));
  const quMing = u => isBazi(u) ? (u.pathname === "/" || u.pathname === "/try.html" ? "白话命书" : "") : pageName(u);

  let shouJi;
  const NET_ICONS = {
    duan: '<svg class="lz-tu" viewBox="0 0 24 24" aria-hidden="true"><path class="h h3" d="M3.5 9.2a12.5 12.5 0 0 1 17 0"/><path class="h h2" d="M6.5 12.6a8.2 8.2 0 0 1 11 0"/><path class="h h1" d="M9.4 15.8a4 4 0 0 1 5.2 0"/><circle class="d" cx="12" cy="19" r="1.3"/><path class="xie" d="M4.5 4.5l15 15"/></svg>',
    lai: '<svg class="lz-tu" viewBox="0 0 24 24" aria-hidden="true"><path class="h h3" d="M3.5 9.2a12.5 12.5 0 0 1 17 0"/><path class="h h2" d="M6.5 12.6a8.2 8.2 0 0 1 11 0"/><path class="h h1" d="M9.4 15.8a4 4 0 0 1 5.2 0"/><circle class="d" cx="12" cy="19" r="1.3"/></svg>',
  };
  const restartIconAnimation = () => void ti.offsetWidth;
  const shuo = (wen, anniu = [], ting = 0, tu = "") => {
    clearTimeout(shouJi);
    ti.className = "lz-ti" + (tu ? " lz-" + tu : "");
    ti.replaceChildren(Object.assign(document.createElement("span"), { textContent: wen }));
    if (NET_ICONS[tu]) { const w = document.createElement("i"); w.className = "lz-tuwai"; w.innerHTML = NET_ICONS[tu]; ti.prepend(w); }
    for (const [zi, zuo] of anniu) {
      const b = Object.assign(document.createElement("button"), { type: "button", textContent: zi });
      b.addEventListener("click", zuo); ti.append(b);
    }
    restartIconAnimation();
    ti.classList.add("xian");
    if (ting) shouJi = setTimeout(shou, ting);
  };
  const shou = () => ti.classList.remove("xian");

  const SLOW_HINT_MS = 3000, STUCK_CHOICES_MS = 12000;
  let ji = [], danChu = [];
  const fadeOutContent = () => {
    const timing = { duration: tanhuang.ms("--dur-fast"), easing: tanhuang.css("--ease-out") || "ease-out", fill: "forwards" };
    danChu = [...document.querySelectorAll(".lz-ru")].map(el => el.animate([{ opacity: 0 }], timing));
  };
  const huiLai = () => {
    ji.forEach(clearTimeout); ji = [];
    danChu.forEach(a => a.cancel()); danChu = [];
    html.classList.remove("lz-zou", "lz-man"); shou();
  };
  const REACH_PROBE_MS = 2500;
  const networkReallyUp = async () => {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), REACH_PROBE_MS);
    try { await fetch(location.pathname, { method: "HEAD", cache: "no-store", signal: ctl.signal }); return true; }
    catch { return false; }
    finally { clearTimeout(t); }
  };
  const zou = async (url) => {
    const browserSaysOffline = !navigator.onLine;
    if (browserSaysOffline && !(await networkReallyUp())) {
      shuo("现在没有网，打不开新的一页", [["再试一次", () => zou(url)]], 0, "duan");
      return;
    }
    huiLai();
    const ming = quMing(new URL(url, location.href));
    mingEl.textContent = ming ? "正在打开" + ming : "正在打开";
    html.classList.add("lz-zou");
    fadeOutContent();
    ji.push(setTimeout(() => shuo("网有点慢，正在打开"), SLOW_HINT_MS));
    ji.push(setTimeout(() => { html.classList.add("lz-man"); shuo("还没打开，网可能不太好", [
      ["再试一次", () => zou(url)],
      ["留在这里", () => { window.stop(); huiLai(); }],
    ]); }, STUCK_CHOICES_MS));
    location.href = url;
  };

  document.addEventListener("click", ev => {
    if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    const a = ev.target.closest("a[href]");
    if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download") || a.dataset.lz === "zhi") return;
    const url = new URL(a.href, location.href);
    if (!/^https?:$/.test(url.protocol)) return;
    const anchorOnThisPage = url.origin === location.origin && url.pathname === location.pathname && url.search === location.search;
    if (anchorOnThisPage) return;
    ev.preventDefault();
    zou(url.href);
  });

  addEventListener("pageshow", ev => {
    const restoredFromBackForwardCache = ev.persisted;
    if (restoredFromBackForwardCache) { huiLai(); document.dispatchEvent(new Event("lz-huilai")); }
  });

  const bei = new Set();
  const prefetchOnHover = ev => {
    const a = ev.target.closest && ev.target.closest("a[href]");
    if (!a) return;
    const url = new URL(a.href, location.href);
    if (/^https?:$/.test(url.protocol) && url.origin !== location.origin) {
      if (!bei.has(url.origin)) { bei.add(url.origin); document.head.append(Object.assign(document.createElement("link"), { rel: "preconnect", href: url.origin })); }
      if (OUR_HOSTS.test(url.hostname) && !bei.has(url.href)) { bei.add(url.href); document.head.append(Object.assign(document.createElement("link"), { rel: "prefetch", href: url.href })); }
      return;
    }
    if (url.pathname === location.pathname || bei.has(url.pathname)) return;
    bei.add(url.pathname);
    document.head.append(Object.assign(document.createElement("link"), { rel: "prefetch", href: url.pathname }));
    (a.dataset.bei || "").split(" ").filter(Boolean).forEach(href =>
      document.head.append(Object.assign(document.createElement("link"), { rel: "prefetch", href })));
  };
  document.addEventListener("pointerover", prefetchOnHover, { passive: true });
  document.addEventListener("touchstart", prefetchOnHover, { passive: true });
  document.addEventListener("focusin", prefetchOnHover);

  addEventListener("offline", () => shuo("现在没有网。这一页还能看，新的一页要等网回来", [], 0, "duan"));
  addEventListener("online", () => shuo("网回来了", [], 2400, "lai"));

  window.liuzhuan = { shuo, shou };
})();
