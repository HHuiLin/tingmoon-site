/* 动静：墨以外的动效，用 Motion 动画库（assets/vendor/motion.js）。首页、书房、颐养共用。
   全站守一条规矩：不回弹、不抢戏。库没加载到或系统要求减少动画时，这里什么都不做，页面照常（CSS 的入场还在）。
   - 听：开场、或鼠标放到“听”字上，一圈声波慢慢散开，水里也跟着荡开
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
    const san = (da = 1, ci = 0) => {
      const q = document.createElement("i"); q.className = "ting-bo"; ting.append(q);
      animate(q, { scale: [.32, 1.75 * da], opacity: [0, .34, 0] }, { duration: 3.2, delay: ci, ease: [.16, 1, .3, 1], opacity: { duration: 3.2, delay: ci, times: [0, .12, 1], ease: "linear" } }).then(() => q.remove());
    };
    if (ting.closest(".gate")) setTimeout(() => { san(1); san(1.15, .4); }, 1600); // 开场和水里的第一圈一起
    let ci = 0;
    ting.addEventListener("pointerenter", () => { const t = performance.now(); if (t - ci > 1400) { ci = t; san(.9); if (window.shuiBo) window.shuiBo(); } });
  }

  /* 滚动：离开第一屏 */
  const gate = document.querySelector(".gate"), yun = document.querySelector(".yun-tai"), yueTai = document.querySelector(".yue-wei");
  if (gate && yun) {
    scroll(animate(yun, { y: [0, 130], opacity: [1, .25] }, { ease: "linear" }), { target: gate, offset: ["start start", "end start"] });
    scroll(animate(yueTai, { y: [0, 130] }, { ease: "linear" }), { target: gate, offset: ["start start", "end start"] });
    const vert = gate.querySelector(".vert");
    if (vert) scroll(animate(vert, { y: [0, -56] }, { ease: "linear" }), { target: gate, offset: ["start start", "end start"] });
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
