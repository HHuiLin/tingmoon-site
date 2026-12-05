  const setRollThicknessByProgress = () => {
    const zong = zhi.scrollWidth - zhi.clientWidth;
    juan.style.setProperty("--p", zong > 0 ? Math.min(1, Math.abs(zhi.scrollLeft) / zong).toFixed(3) : 0);
  };
  let jdDeng = false;
  zhi.addEventListener("scroll", () => { if (!jdDeng) { jdDeng = true; requestAnimationFrame(() => { jdDeng = false; setRollThicknessByProgress(); }); } }, { passive: true });
  addEventListener("resize", setRollThicknessByProgress);

  const PULL_SCROLL_GAIN = 2.2;
  const tu = $("sheng-tu");
  let laD = 0;
  const laSheng = dx => {
    const d = Math.max(-60, Math.min(20, dx)), a = Math.abs(d);
    laD = d;
    tu.style.transform = d ? `skewX(${(-d * .35).toFixed(1)}deg) scaleY(${(1 + a / 260).toFixed(3)})` : "";
  };
  let la = null;
  sheng.addEventListener("pointerdown", ev => {
    la = { x: ev.clientX, s: zhi.scrollLeft }; sheng.setPointerCapture(ev.pointerId); juan.classList.add("la", "dongguo"); ev.preventDefault();
  });
  sheng.addEventListener("pointermove", ev => {
    if (!la) return;
    const dx = ev.clientX - la.x;
    zhi.scrollLeft = la.s + dx * PULL_SCROLL_GAIN;
    laSheng(dx);
  });
  const fang2 = () => {
    if (!la) return;
    la = null; juan.classList.remove("la");
    if (jing) { laSheng(0); return; }
    const t0 = performance.now(), d0 = laD;
    const tan = now => { const k = Math.min(1, (now - t0) / 420), e = 1 - Math.pow(1 - k, 3); laSheng(d0 * (1 - e) * Math.cos(k * 6)); if (k < 1) requestAnimationFrame(tan); else laSheng(0); };
    requestAnimationFrame(tan);
  };
  sheng.addEventListener("pointerup", fang2);
  sheng.addEventListener("pointercancel", fang2);
  sheng.addEventListener("keydown", ev => {
    if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") { ev.preventDefault(); zhi.scrollBy({ left: ev.key === "ArrowLeft" ? -160 : 160, behavior: jing ? "auto" : "smooth" }); juan.classList.add("dongguo"); }
  });

  let tuo = null;
  zhi.addEventListener("pointerdown", ev => { if (ev.pointerType === "mouse" && ev.button === 0) tuo = { x: ev.clientX, s: zhi.scrollLeft, dong: false }; });
  addEventListener("pointermove", ev => {
    if (!tuo) return;
    const dx = ev.clientX - tuo.x;
    if (!tuo.dong && Math.abs(dx) > 5) { tuo.dong = true; zhi.classList.add("tuo"); zhi.dataset.tuoGuo = "1"; juan.classList.add("dongguo"); }
    if (tuo.dong) zhi.scrollLeft = tuo.s - dx;
  });
  addEventListener("pointerup", () => {
    if (!tuo) return;
    tuo = null; zhi.classList.remove("tuo");
    setTimeout(() => delete zhi.dataset.tuoGuo, 0);
  });
  const hidePullHintAfterVisitorMoves = () => juan.classList.add("dongguo");
  for (const t of ["wheel", "touchstart", "keydown"]) zhi.addEventListener(t, hidePullHintAfterVisitorMoves, { once: true, passive: true });
  zhi.addEventListener("wheel", ev => {
    const alreadyHorizontal = Math.abs(ev.deltaX) > Math.abs(ev.deltaY);
    if (alreadyHorizontal) return;
    const zong = zhi.scrollWidth - zhi.clientWidth, zai = Math.abs(zhi.scrollLeft);
    const towardEnd = ev.deltaY > 0;
    const handBackToPage = (towardEnd && zai >= zong - 1) || (!towardEnd && zai <= 1);
    if (handBackToPage) return;
    ev.preventDefault();
    zhi.scrollLeft -= ev.deltaY * (ev.deltaMode === 1 ? 32 : 1);
  }, { passive: false });

  const zhanKai = () => {
    juan.classList.add("zhan"); juan.style.setProperty("--kai", "0px"); juan.style.setProperty("--kai-y", "0px");
    const dao = () => {
      const b = anniu[XIAN], zr = zhi.getBoundingClientRect(), br = b.getBoundingClientRect();
      zhi.scrollBy({ left: br.left + br.width / 2 - (zr.left + zr.width / 2), behavior: jing ? "auto" : "smooth" });
      if (!jing) sheng.animate([{ transform: "rotate(0)" }, { transform: "rotate(7deg)" }, { transform: "rotate(-4deg)" }, { transform: "rotate(2deg)" }, { transform: "rotate(0)" }],
        { duration: tanhuang.ms("--dur-slower"), easing: tanhuang.css("--ease-out") });
    };
    jing ? dao() : setTimeout(dao, 1500);
  };
  if (jing || !("IntersectionObserver" in window)) zhanKai();
  else {
    const keepRolledUp = () => { if (!juan.classList.contains("zhan")) { juan.style.setProperty("--kai", zhi.clientWidth + "px"); juan.style.setProperty("--kai-y", zhi.offsetHeight + "px"); } };
    keepRolledUp(); addEventListener("resize", keepRolledUp);
    const kan = new IntersectionObserver(([e]) => { if (e.isIntersecting) { kan.disconnect(); zhanKai(); } }, { rootMargin: "0px 0px -20% 0px" });
    kan.observe(juan);
  }
  setRollThicknessByProgress();

