  // 卷轴粗细：读到哪儿（0 = 刚打开，1 = 卷尾），左边没展开的越来越细，右边卷起来的越来越粗
  const jinDu = () => {
    const zong = zhi.scrollWidth - zhi.clientWidth;
    juan.style.setProperty("--p", zong > 0 ? Math.min(1, Math.abs(zhi.scrollLeft) / zong).toFixed(3) : 0);
  };
  let jdDeng = false;
  zhi.addEventListener("scroll", () => { if (!jdDeng) { jdDeng = true; requestAnimationFrame(() => { jdDeng = false; jinDu(); }); } }, { passive: true });
  addEventListener("resize", jinDu);

  // 拉绳子：按住玉别子往左拉，卷子往左展开；绳子跟着被拉长一点，松手弹回
  // 绳子从左轴底下垂下来；往左拉时，绳子跟着往左偏、被拉长一点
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
    zhi.scrollLeft = la.s + dx * 2.2; // 往左拉（dx 为负）就往左展开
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

  // 用鼠标在纸上按住拖：卷子跟着走（手机上本来就能滑）；拖过就不算点了节气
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
  // 访客自己动过卷子（滚轮、手指滑、键盘），“拉开”的提示就收起来；自动移到“今”那一下不算
  for (const t of ["wheel", "touchstart", "keydown"]) zhi.addEventListener(t, () => juan.classList.add("dongguo"), { once: true, passive: true });
  // 鼠标滚轮：在卷子上往下滚 = 往左展开，往上滚 = 卷回去；滚到卷头或卷尾就交还给页面，接着往下读
  zhi.addEventListener("wheel", ev => {
    if (Math.abs(ev.deltaX) > Math.abs(ev.deltaY)) return; // 触控板本来就能左右滑
    const zong = zhi.scrollWidth - zhi.clientWidth, zai = Math.abs(zhi.scrollLeft);
    const xiang = ev.deltaY > 0 ? 1 : -1; // 1 = 往后读（往左）
    if ((xiang > 0 && zai >= zong - 1) || (xiang < 0 && zai <= 1)) return;
    ev.preventDefault();
    zhi.scrollLeft -= ev.deltaY * (ev.deltaMode === 1 ? 32 : 1);
  }, { passive: false });

  // 滑到手卷时，它自己从右往左展开；展开后慢慢移到“今”那一格，绳子轻轻晃一下
  const zhanKai = () => {
    juan.classList.add("zhan"); juan.style.setProperty("--kai", "0px"); juan.style.setProperty("--kai-y", "0px");
    const dao = () => {
      const b = anniu[XIAN], zr = zhi.getBoundingClientRect(), br = b.getBoundingClientRect();
      zhi.scrollBy({ left: br.left + br.width / 2 - (zr.left + zr.width / 2), behavior: jing ? "auto" : "smooth" });
      if (!jing) sheng.animate([{ transform: "rotate(0)" }, { transform: "rotate(7deg)" }, { transform: "rotate(-4deg)" }, { transform: "rotate(2deg)" }, { transform: "rotate(0)" }],
        { duration: 1600, easing: "ease-out" });
    };
    jing ? dao() : setTimeout(dao, 1500);
  };
  if (jing || !("IntersectionObserver" in window)) zhanKai();
  else {
    // 卷着的时候：电脑上左轴停在右轴旁边（往右挪一个纸宽），手机上地杆贴着天杆（往上挪一个纸高）
    const kaiKuan = () => { if (!juan.classList.contains("zhan")) { juan.style.setProperty("--kai", zhi.clientWidth + "px"); juan.style.setProperty("--kai-y", zhi.offsetHeight + "px"); } };
    kaiKuan(); addEventListener("resize", kaiKuan);
    const kan = new IntersectionObserver(([e]) => { if (e.isIntersecting) { kan.disconnect(); zhanKai(); } }, { rootMargin: "0px 0px -20% 0px" });
    kan.observe(juan);
  }
  jinDu();

