  const lines = () => [...xiang.querySelectorAll(".m:not([hidden]) > .mi")];
  const circles = [...xiang.querySelectorAll("#ink-g circle")];
  const BLOB = [0, 120, 220, 300, 360, 420, 180];
  let inkRaf = 0, textAnims = [], dangQian = null, woHe = false;
  const fillDetail = b => {
    const i = shuDan.indexOf(b);
    $("xz-lbl").textContent = `${b.lei || "其他"} · 第 ${i + 1} 本`;
    $("xz-ming").textContent = b.ming;
    $("xz-zhe").textContent = `${b.zuozhe} · ${b.shidai}`;
    $("xz-jie").textContent = b.jieshao || "";
    sheFill(b);
    $("xz-hua-m").hidden = !b.hua;
    $("xz-hua").innerHTML = b.hua ? `<p class="yao">我的话</p><p>${yi(b.hua)}</p>` : "";
    $("shang").hidden = i <= 0; $("xia").hidden = i >= N - 1;
    pgBuild(b);
    $("xz-fo").innerHTML = `<div class="fm zh-${zhuang(b)}" style="${seVars(b)};--D:474px;position:relative;width:474px;height:740px">${fengMian(b)}</div>`;
  };
  const riQi = (delay0 = 620) => {
    textAnims.forEach(a => a.cancel()); textAnims = [];
    lines().forEach((el, i) => textAnims.push(el.animate([{ transform: "translateY(110%)" }, { transform: "none" }],
      { duration: jing ? 1 : tanhuang.ms("--dur-slow"), delay: jing ? 0 : delay0 + i * 75, easing: EASE, fill: "both" })));
  };
  const svg = $("xz-svg");
  const inkStart = (delay) => {
    cancelAnimationFrame(inkRaf); svg.classList.remove("ying");
    const t0 = performance.now() + (jing ? -5000 : delay);
    const step = now => {
      const el = now - t0;
      circles.forEach((c, i) => { const p = Math.min(1, Math.max(0, (el - BLOB[i]) / 1250)); c.setAttribute("r", (720 * (1 - Math.pow(1 - p, 3))).toFixed(1)); });
      if (el < 2400) inkRaf = requestAnimationFrame(step); else svg.classList.add("ying");
    };
    inkRaf = requestAnimationFrame(step);
  };
  const coverRect = () => { render(); return tapes[mod(Math.round(s), V)].querySelector(".cv").getBoundingClientRect(); };
  const sheetFrom = r => ({ clipPath: `inset(${r.top}px ${innerWidth - r.right}px ${innerHeight - r.bottom}px ${r.left}px round 3px)`, transform: "rotate(-4.5deg)" });
  const sheetFull = { clipPath: "inset(0px 0px 0px 0px round 0px)", transform: "rotate(0deg)" };
  const paperColorWithAlpha = a => { const c = (getComputedStyle(xiang).backgroundColor.match(/[\d.]+/g) || [28, 25, 21]).slice(0, 3); return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`; };
  const zhiKai = r => [{ ...sheetFrom(r), backgroundColor: paperColorWithAlpha(0), offset: 0 }, { backgroundColor: paperColorWithAlpha(1), offset: .55 }, { ...sheetFull, backgroundColor: paperColorWithAlpha(1), offset: 1 }];
  const zhiHe = r => [{ ...sheetFull, backgroundColor: paperColorWithAlpha(1), offset: 0 }, { backgroundColor: paperColorWithAlpha(1), offset: .45 }, { ...sheetFrom(r), backgroundColor: paperColorWithAlpha(0), offset: 1 }];

  const openDetail = async (b, { push = true, anim = !jing } = {}) => {
    if (busy || isOpen || !b) return;
    busy = true; isOpen = true; dangQian = b;
    const i = shuDan.indexOf(b);
    if (mod(Math.round(s), N) !== i) { s = T = N * (COP >> 1) + i; } else s = T = Math.round(T);
    const id = encodeURIComponent(b.id);
    if (push) history.pushState({ shu: b.id, tui: 1 }, "", "#" + id);
    else history.replaceState({ shu: b.id, tui: history.state?.tui }, "", "#" + id);
    fillDetail(b);
    const r = coverRect();
    xiang.style.transformOrigin = `${r.left + r.width / 2}px ${r.top + r.height / 2}px`;
    xiang.showModal(); xiang.scrollTop = 0;
    riQi(anim ? 620 : 0); inkStart(anim ? 520 : 0);
    const a = xiang.animate(zhiKai(r), { duration: anim ? tanhuang.ms("--dur-slow") : 1, easing: SHEET, fill: "both" });
    await a.finished.catch(() => {});
    a.cancel(); busy = false;
  };
  const closeDetail = async ({ anim = !jing } = {}) => {
    if (!isOpen || busy) return;
    busy = true;
    cancelAnimationFrame(inkRaf);
    const r = coverRect();
    xiang.style.transformOrigin = `${r.left + r.width / 2}px ${r.top + r.height / 2}px`;
    const a = xiang.animate(zhiHe(r), { duration: anim ? tanhuang.ms("--dur-scene") : 1, easing: SHEET, fill: "both" });
    await a.finished.catch(() => {});
    woHe = true; xiang.close(); a.cancel();
    textAnims.forEach(x => x.cancel()); textAnims = [];
    circles.forEach(c => c.setAttribute("r", "0"));
    isOpen = false; busy = false; dangQian = null;
    kai.focus({ preventScroll: true });
  };
  xiang.addEventListener("close", function cleanUpIfBrowserClosedIt() {
    if (woHe) { woHe = false; return; }
    cancelAnimationFrame(inkRaf);
    textAnims.forEach(x => x.cancel()); textAnims = [];
    isOpen = false; busy = false; dangQian = null;
    if (history.state?.shu || location.hash) history.replaceState(null, "", location.pathname + location.search);
  });
  const closeViaBackIfPushed = () => { if (history.state?.tui) history.back(); else { closeDetail(); history.replaceState(null, "", location.pathname + location.search); } };
  function duiQi() {
    if (busy) { setTimeout(duiQi, 200); return; }
    const id = history.state?.shu || decodeURIComponent(location.hash.slice(1));
    const you = shuDan.some(b => b.id === id);
    if (!you && isOpen) closeDetail();
    else if (you && !isOpen) openDetail(shuDan.find(b => b.id === id), { push: false });
  }
  addEventListener("popstate", duiQi);
  $("he").addEventListener("click", closeViaBackIfPushed);
  xiang.addEventListener("cancel", ev => { ev.preventDefault(); closeViaBackIfPushed(); });
  const BLANK_CLICK_MAX_MOVE_PX = 8;
  let blankDown = null;
  const NOT_BLANK = "button, a, .mi, #xz-svg, .zh-mask, .xz-book";
  const isBlank = el => !el.closest(NOT_BLANK);
  xiang.addEventListener("pointerdown", ev => { blankDown = isBlank(ev.target) ? { x: ev.clientX, y: ev.clientY } : null; });
  xiang.addEventListener("click", ev => {
    const d = blankDown; blankDown = null;
    if (!isOpen || busy || !d || !isBlank(ev.target)) return;
    if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > BLANK_CLICK_MAX_MOVE_PX) return;
    closeViaBackIfPushed();
  });
  const huan = bu => {
    if (!isOpen || busy) return;
    const i = shuDan.indexOf(dangQian) + bu, b = shuDan[i];
    if (!b) return;
    dangQian = b; s = T = N * (COP >> 1) + i;
    history.replaceState({ shu: b.id, tui: history.state?.tui }, "", "#" + encodeURIComponent(b.id));
    fillDetail(b); riQi(80); inkStart(0);
    xiang.querySelector(".xz-zuo").scrollTop = 0;
    const mu = $(bu < 0 ? "shang" : "xia"), ling = $(bu < 0 ? "xia" : "shang");
    if (mu.hidden) ling.focus();
  };
  $("shang").addEventListener("click", () => huan(-1));
  $("xia").addEventListener("click", () => huan(1));

