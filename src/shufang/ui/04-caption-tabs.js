  const slideCaptionLine = (m, text, dir, now) => {
    if (now || jing) { m.replaceChildren(Object.assign(document.createElement("span"), { textContent: text })); return; }
    const olds = [...m.children].filter(o => !o.dataset.zou);
    const n = Object.assign(document.createElement("span"), { textContent: text });
    m.append(n);
    n.animate([{ transform: `translateY(${dir * 105}%)` }, { transform: "none" }], { duration: tanhuang.ms("--dur-scene"), easing: EASE, fill: "both" });
    olds.forEach(o => {
      o.dataset.zou = "1";
      const from = getComputedStyle(o).transform;
      o.animate([{ transform: from }, { transform: `translateY(${-dir * 105}%)` }], { duration: tanhuang.ms("--dur-scene"), easing: EASE, fill: "both" }).finished.then(() => o.remove(), () => {});
    });
  };
  const setActive = (i, dir = 1, now) => {
    active = i;
    const b = shuDan[i];
    slideCaptionLine(capTi, b.ming, dir, now);
    slideCaptionLine(capZhe, `${b.zuozhe} · ${b.shidai}`, dir, now);
    slideCaptionLine(capLei, `${b.lei || "其他"} · 第 ${i + 1} 本`, dir, now);
    kai.setAttribute("aria-label", `翻开《${b.ming}》`);
    const headingToClickedTab = tabLock && Math.abs(T - s) > .6;
    if (headingToClickedTab) return;
    tabLock = ""; moveTabIndicator(b.lei || "其他", now);
  };

  const moveTabIndicator = (lx, now) => {
    const btn = [...lei.querySelectorAll("button")].find(x => x.dataset.lei === lx);
    lei.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === btn));
    if (!btn) return;
    if (now) zhi.style.transition = "none";
    zhi.style.width = btn.offsetWidth + "px"; zhi.style.transform = `translateX(${btn.offsetLeft}px)`;
    if (now) { void zhi.offsetWidth; zhi.style.transition = ""; }
  };
  let tabLock = "";
  const goToByShortestWay = idx => { const cur0 = mod(Math.round(T), N); let d = mod(idx - cur0, N); if (d > N / 2) d -= N; T = Math.round(T) + d; };

