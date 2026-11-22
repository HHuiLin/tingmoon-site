/* 动静：墨以外的动效，用 Motion 动画库（assets/vendor/motion.js）。首页、书房、颐养共用。
   全站守一条规矩：不回弹、不过分显眼。库没加载到或系统要求减少动画时，这里什么都不做，页面照常（CSS 的入场还在）。
   - 听：开场起一圈圈声波慢慢散开、循环；鼠标放上去也散一圈，水里跟着荡开。看不见（滚出屏幕、切走标签页）就停
   - 滚动：离开第一屏时，云和月慢半拍往后退
   - 屋名一个字一个字洇出来；段落一行接一行浮现；分隔的那一笔跟着写出来
   - 按钮轻轻被鼠标吸过去一点 */
(() => {
  if (!window.Motion || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const { animate, scroll, inView, stagger } = Motion;
  const ROU = { type: "spring", visualDuration: .7, bounce: 0 }; // 软的弹簧，不回弹
  const you = matchMedia("(hover: hover) and (pointer: fine)").matches;

  /* 听：声波 */
  const ting = document.querySelector(".gate .ting");
  if (ting) {
    /* 一次荡出三圈：一圈比一圈晚一点、淡一点。用宽高而不是缩放来变大，线才一直那么细 */
    const xiao = matchMedia("(max-width: 760px)").matches;
    const san = (da = 1, ci = 0) => {
      const D = (xiao ? 360 : 520) * da;
      [[0, .42], [1.1, .3], [2.2, .18]].forEach(([wan, nong]) => {
        const q = document.createElement("i"); q.className = "ting-bo"; ting.append(q);
        const T = 5.4, d = ci + wan;
        animate(q, { width: [40, D], height: [40, D], opacity: [0, nong, 0] }, { duration: T, delay: d, ease: [.3, .55, .35, 1], opacity: { duration: T, delay: d, times: [0, .12, 1], ease: [.3, 0, .7, 1] } }).then(() => q.remove());
      });
    };
    /* 循环：看得见才一圈接一圈地散；滚出屏幕、切走标签页就停，什么都不算 */
    let kan = true, dun = 0, kai = false;
    const lun = () => {
      dun = 0;
      if (!kai || !kan || document.hidden) return;
      san(1); if (window.shuiBo) window.shuiBo();
      dun = setTimeout(lun, 5200);
    };
    const qi = () => {
      if (!kai) return;
      if (kan && !document.hidden) { if (!dun) dun = setTimeout(lun, 400); }
      else { clearTimeout(dun); dun = 0; }
    };
    if ("IntersectionObserver" in window) new IntersectionObserver(([e]) => { kan = e.isIntersecting; qi(); }).observe(ting);
    document.addEventListener("visibilitychange", qi);
    addEventListener("pageshow", qi);
    if (ting.closest(".gate")) setTimeout(() => { san(1); kai = true; dun = setTimeout(lun, 5200); qi(); }, 1600); // 开场和水里的第一圈一起，之后接着循环
    let ci = 0;
    ting.addEventListener("pointerenter", () => { const t = performance.now(); if (t - ci > 1400) { ci = t; san(.9); if (window.shuiBo) window.shuiBo(); } });
  }

  /* 滚动：离开第一屏 */
  const gate = document.querySelector(".gate"), yun = document.querySelector(".yun-tai"), yueTai = document.querySelector(".yue-wei");
  if (gate && yun) {
    /* 直接把动画交给 scroll() 的话，Motion 会忽略这里写的区间、改用“整段经过屏幕”的默认区间，
       页面一打开云就被推下去一半，云的上沿露出一条直线（2026-11-04 发现）。
       所以动画先停住，由 scroll() 的回调按“第一屏顶部到第一屏底部”的进度去拨它。
       （Motion 的 animate() 返回的对象不能直接设时间，这里用浏览器自带的动画。） */
    const lian = (el, from, to) => { const a = el.animate([from, to], { duration: 1000, easing: "linear", fill: "both" }); a.pause(); return a; };
    const dong = [
      lian(yun, { transform: "translateY(0)", opacity: 1 }, { transform: "translateY(130px)", opacity: .25 }),
      lian(yueTai, { transform: "translateY(0)" }, { transform: "translateY(130px)" }),
    ];
    const vert = gate.querySelector(".vert");
    if (vert) dong.push(lian(vert, { transform: "translateY(0)" }, { transform: "translateY(-56px)" }));
    scroll(p => dong.forEach(a => { a.currentTime = p * 1000; }), { target: gate, offset: ["start start", "end start"] });
  }

  /* 屋名一字一字洇出来（读屏软件仍读整个词） */
  document.querySelectorAll(".room-head h2, .note h2").forEach(h => {
    const zi = [...h.textContent];
    h.setAttribute("aria-label", h.textContent);
    h.replaceChildren(...zi.map(z => Object.assign(document.createElement("span"), { textContent: z, ariaHidden: "true" })));
    const ge = [...h.children];
    ge.forEach(s => { s.style.display = "inline-block"; s.style.opacity = 0; });
    inView(h, () => { animate(ge, { opacity: [0, 1], filter: ["blur(7px)", "blur(0px)"], y: [5, 0] }, { duration: 1.25, delay: stagger(.17, { startDelay: .1 }), ease: [.16, 1, .3, 1] }); }, { amount: .6 });
  });

  /* 段落一行接一行 */
  document.querySelectorAll(".about .jian").forEach(k => {
    const ps = k.querySelectorAll("p"); if (!ps.length) return;
    ps.forEach(p => { p.style.opacity = 0; });
    inView(k, () => { animate(ps, { opacity: [0, 1], y: [10, 0] }, { ...ROU, visualDuration: 1, delay: stagger(.22, { startDelay: .15 }) }); }, { amount: .3 });
  });

  /* 屋与屋之间那一笔：滑到时写出来 */
  document.querySelectorAll("section.room").forEach(s => {
    s.style.setProperty("--bi", 0);
    inView(s, () => { animate(s, { "--bi": [0, 1] }, { duration: 1.5, ease: [.16, 1, .3, 1] }); }, { margin: "0px 0px -8% 0px" });
  });

  /* 按钮：鼠标靠近时被轻轻吸过去 */
  if (you) document.querySelectorAll(".btn").forEach(b => {
    b.addEventListener("pointermove", ev => {
      const r = b.getBoundingClientRect();
      animate(b, { x: (ev.clientX - r.left - r.width / 2) * .14, y: (ev.clientY - r.top - r.height / 2) * .22 }, { type: "spring", stiffness: 180, damping: 22 });
    });
    b.addEventListener("pointerleave", () => animate(b, { x: 0, y: 0 }, ROU));
  });
})();
