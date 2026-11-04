  /* —— 书名：每次换书，三行各自从遮罩里滑上来 —— */
  const swap = (m, text, dir, now) => {
    if (now || jing) { m.replaceChildren(Object.assign(document.createElement("span"), { textContent: text })); return; }
    const olds = [...m.children].filter(o => !o.dataset.zou);
    const n = Object.assign(document.createElement("span"), { textContent: text });
    m.append(n);
    n.animate([{ transform: `translateY(${dir * 105}%)` }, { transform: "none" }], { duration: 650, easing: EASE, fill: "both" });
    olds.forEach(o => {
      o.dataset.zou = "1";
      const from = getComputedStyle(o).transform;
      o.animate([{ transform: from }, { transform: `translateY(${-dir * 105}%)` }], { duration: 650, easing: EASE, fill: "both" }).finished.then(() => o.remove(), () => {});
    });
  };
  const setActive = (i, dir = 1, now) => {
    active = i;
    const b = shuDan[i];
    swap(capTi, b.ming, dir, now);
    swap(capZhe, `${b.zuozhe} · ${b.shidai}`, dir, now);
    swap(capLei, `${b.lei || "其他"} · 第 ${i + 1} 本`, dir, now);
    kai.setAttribute("aria-label", `翻开《${b.ming}》`);
    if (tabLock && Math.abs(T - s) > .6) return;   // 点了标签正在赶路：色块先停在目标上，不跟着路过的书乱跳
    tabLock = ""; posInd(b.lei || "其他", now);
  };

  /* —— 分类标签：当前这本在哪一类，淡赭色的块就滑到哪一类 —— */
  const posInd = (lx, now) => {
    const btn = [...lei.querySelectorAll("button")].find(x => x.dataset.lei === lx);
    lei.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === btn));
    if (!btn) return;
    if (now) zhi.style.transition = "none";
    zhi.style.width = btn.offsetWidth + "px"; zhi.style.transform = `translateX(${btn.offsetLeft}px)`;
    if (now) { void zhi.offsetWidth; zhi.style.transition = ""; }
  };
  // 往目标那本走最近的一条路
  let tabLock = "";
  const goTo = idx => { const cur0 = mod(Math.round(T), N); let d = mod(idx - cur0, N); if (d > N / 2) d -= N; T = Math.round(T) + d; };

