(() => {
  if (!window.Motion || tanhuang.reduced()) return;
  const { animate, scroll, inView, stagger } = Motion;
  const { SPRING, BLUR, bezier, sec, motionSpring, canHover } = tanhuang;
  const EASE_OUT = bezier("--ease-out");
  const SOFT_SPRING_NO_BOUNCE = { type: "spring", visualDuration: .7, bounce: 0 };
  const RING_SPREAD = [.3, .55, .35, 1], RING_FADE = [.3, 0, .7, 1];
  const RING_START_PX = 40;
  const ringEl = () => {
    const q = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    q.setAttribute("class", "ting-bo"); q.setAttribute("viewBox", "0 0 100 100"); q.setAttribute("aria-hidden", "true");
    q.innerHTML = '<circle cx="50" cy="50" r="49" vector-effect="non-scaling-stroke"/>';
    return q;
  };

  const tingWaves = () => {
    const ting = document.querySelector(".gate .ting");
    if (!ting) return;
    const xiao = matchMedia("(max-width: 760px)").matches;
    const threeRings = (da = 1, ci = 0) => {
      const D = (xiao ? 360 : 520) * da;
      [[0, .42], [1.1, .3], [2.2, .18]].forEach(([wan, nong]) => {
        const q = ringEl(); q.style.width = q.style.height = D + "px"; ting.append(q);
        const T = 5.4, d = ci + wan;
        animate(q, { scale: [RING_START_PX / D, 1], opacity: [0, nong, 0] }, { duration: T, delay: d, ease: RING_SPREAD, opacity: { duration: T, delay: d, times: [0, .12, 1], ease: RING_FADE } }).then(() => q.remove());
      });
    };
    const LOOP_MS = 5200, FIRST_RING_WITH_WATER_MS = 1600;
    let kan = true, dun = 0, kai = false;
    const loopWhileVisible = () => {
      dun = 0;
      if (!kai || !kan || document.hidden) return;
      threeRings(1); if (window.shuiBo) window.shuiBo();
      dun = setTimeout(loopWhileVisible, LOOP_MS);
    };
    const resumeOrPause = () => {
      if (!kai) return;
      if (kan && !document.hidden) { if (!dun) dun = setTimeout(loopWhileVisible, 400); }
      else { clearTimeout(dun); dun = 0; }
    };
    if ("IntersectionObserver" in window) new IntersectionObserver(([e]) => { kan = e.isIntersecting; resumeOrPause(); }).observe(ting);
    document.addEventListener("visibilitychange", resumeOrPause);
    addEventListener("pageshow", resumeOrPause);
    if (ting.closest(".gate")) setTimeout(() => { threeRings(1); kai = true; dun = setTimeout(loopWhileVisible, LOOP_MS); resumeOrPause(); }, FIRST_RING_WITH_WATER_MS);
    let ci = 0;
    ting.addEventListener("pointerenter", () => { const t = performance.now(); if (t - ci > 1400) { ci = t; threeRings(.9); if (window.shuiBo) window.shuiBo(); } });
  };

  const recedeOnLeavingGate = () => {
    const gate = document.querySelector(".gate"), yun = document.querySelector(".yun-tai"), yueTai = document.querySelector(".yue-wei");
    if (!gate || !yun) return;
    const pausedForScrub = (el, from, to) => { const a = el.animate([from, to], { duration: 1000, easing: "linear", fill: "both" }); a.pause(); return a; };
    const dong = [
      pausedForScrub(yun, { transform: "translateY(0)", opacity: 1 }, { transform: "translateY(130px)", opacity: .25 }),
      pausedForScrub(yueTai, { transform: "translateY(0)" }, { transform: "translateY(130px)" }),
    ];
    const vert = gate.querySelector(".vert");
    if (vert) dong.push(pausedForScrub(vert, { transform: "translateY(0)" }, { transform: "translateY(-56px)" }));
    scroll(p => dong.forEach(a => { a.currentTime = p * 1000; }), { target: gate, offset: ["start start", "end start"] });
  };

  const inkInTitlesCharByChar = () => document.querySelectorAll(".room-head h2, .note h2").forEach(h => {
    const zi = [...h.textContent];
    h.setAttribute("aria-label", h.textContent);
    h.replaceChildren(...zi.map(z => Object.assign(document.createElement("span"), { textContent: z, ariaHidden: "true" })));
    const ge = [...h.children];
    ge.forEach(s => { s.style.display = "inline-block"; s.style.opacity = 0; });
    inView(h, () => { animate(ge, { opacity: [0, 1], filter: [`blur(${BLUR.ink}px)`, "blur(0px)"], y: [5, 0] }, { duration: sec("--dur-slow"), delay: stagger(.17, { startDelay: .1 }), ease: EASE_OUT }); }, { amount: .6 });
  });

  const paragraphsLineByLine = () => document.querySelectorAll(".about .jian").forEach(k => {
    const ps = k.querySelectorAll("p"); if (!ps.length) return;
    ps.forEach(p => { p.style.opacity = 0; });
    inView(k, () => { animate(ps, { opacity: [0, 1], y: [10, 0] }, { ...SOFT_SPRING_NO_BOUNCE, visualDuration: 1, delay: stagger(.22, { startDelay: .15 }) }); }, { amount: .3 });
  });

  const writeStrokeBetweenRooms = () => document.querySelectorAll("section.room").forEach(s => {
    s.style.setProperty("--bi", 0);
    inView(s, () => { animate(s, { "--bi": [0, 1] }, { duration: sec("--dur-slower"), ease: EASE_OUT }); }, { margin: "0px 0px -8% 0px" });
  });

  const buttonsLeanTowardPointer = () => document.querySelectorAll(".btn").forEach(b => {
    b.addEventListener("pointermove", ev => {
      const r = b.getBoundingClientRect();
      animate(b, { x: (ev.clientX - r.left - r.width / 2) * .14, y: (ev.clientY - r.top - r.height / 2) * .22 }, motionSpring(SPRING.mouse));
    });
    b.addEventListener("pointerleave", () => animate(b, { x: 0, y: 0 }, SOFT_SPRING_NO_BOUNCE));
  });

  tingWaves();
  recedeOnLeavingGate();
  inkInTitlesCharByChar();
  paragraphsLineByLine();
  writeStrokeBetweenRooms();
  if (canHover()) buttonsLeanTowardPointer();
})();
