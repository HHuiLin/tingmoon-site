  /* —— 详情：一张纸从封面里长出来 —— */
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
    $("xz-zhai-m").hidden = !b.zhai;
    $("xz-zhai").innerHTML = b.zhai ? `<p class="yao">摘一句</p><blockquote>${yi(b.zhai)}</blockquote>${b.chu ? `<p class="chu">—— ${yi(b.chu)}</p>` : ""}` : "";
    $("xz-hua").innerHTML = `<p class="yao">我的话</p>${b.hua ? `<p>${yi(b.hua)}</p>` : `<p class="dai">还没写，读完再来补上</p>`}`;
    $("shang").hidden = i <= 0; $("xia").hidden = i >= N - 1;
    $("xz-fo").innerHTML = `<div class="fm zh-${zhuang(b)}" style="${seVars(b)};--D:474px;position:relative;width:474px;height:740px">${fengMian(b)}</div>`;
  };
  const riQi = (delay0 = 620) => {
    textAnims.forEach(a => a.cancel()); textAnims = [];
    lines().forEach((el, i) => textAnims.push(el.animate([{ transform: "translateY(110%)" }, { transform: "none" }],
      { duration: jing ? 1 : 900, delay: jing ? 0 : delay0 + i * 75, easing: EASE, fill: "both" })));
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
    const a = xiang.animate([sheetFrom(r), sheetFull], { duration: anim ? 1050 : 1, easing: SHEET, fill: "both" });
    await a.finished.catch(() => {});
    a.cancel(); busy = false;
  };
  const closeDetail = async ({ anim = !jing } = {}) => {
    if (!isOpen || busy) return;
    busy = true;
    cancelAnimationFrame(inkRaf);
    const r = coverRect();
    xiang.style.transformOrigin = `${r.left + r.width / 2}px ${r.top + r.height / 2}px`;
    const a = xiang.animate([sheetFull, sheetFrom(r)], { duration: anim ? 850 : 1, easing: SHEET, fill: "both" });
    await a.finished.catch(() => {});
    woHe = true; xiang.close(); a.cancel();
    textAnims.forEach(x => x.cancel()); textAnims = [];
    circles.forEach(c => c.setAttribute("r", "0"));
    isOpen = false; busy = false; dangQian = null;
    kai.focus({ preventScroll: true });
  };
  // 不是我们合的（比如连按两次 Esc，浏览器直接关掉了）：把状态收拾干净
  xiang.addEventListener("close", () => {
    if (woHe) { woHe = false; return; }
    cancelAnimationFrame(inkRaf);
    textAnims.forEach(x => x.cancel()); textAnims = [];
    isOpen = false; busy = false; dangQian = null;
    if (history.state?.shu || location.hash) history.replaceState(null, "", location.pathname + location.search);
  });
  // 合上：如果是点开时记进了“后退”，就借后退来合，手机上按返回键也能合上
  const yaoHe = () => { if (history.state?.tui) history.back(); else { closeDetail(); history.replaceState(null, "", location.pathname + location.search); } };
  function duiQi() {
    if (busy) { setTimeout(duiQi, 200); return; }
    const id = history.state?.shu || decodeURIComponent(location.hash.slice(1));
    const you = shuDan.some(b => b.id === id);
    if (!you && isOpen) closeDetail();
    else if (you && !isOpen) openDetail(shuDan.find(b => b.id === id), { push: false });
  }
  addEventListener("popstate", duiQi);
  $("he").addEventListener("click", yaoHe);
  xiang.addEventListener("cancel", ev => { ev.preventDefault(); yaoHe(); });
  // 上一本、下一本：书架悄悄跟过去，纸不动，字和封面重新升起来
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

