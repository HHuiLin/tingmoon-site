  let s = 0, T = 0, active = -1, hov = -1, mx = -1e4, my = -1e4, cx = -1e4, cy = -1e4, tiltX = 0, tiltY = 0;
  let onCover = false, isOpen = false, busy = false, inView = true, last = 0;
  let drag = null, dragged = false, wheelT = 0;
  const SPRING_RATE = 5.2, SPRING_RATE_DRAGGING = 18;
  const SM = x => x * x * (3 - 2 * x);
  const Bf = r => Math.abs(r) < 1 ? (r + Math.sin(Math.PI * r) / Math.PI) / 2 : Math.sign(r) * .5;
  const Pext = vi => { const qn = Math.floor(vi / N); return qn * G.L + G.Pc[vi - qn * N]; };

  let jxR = null;
  const jxRect = () => jxR || (jxR = jx.getBoundingClientRect());
  addEventListener("scroll", () => { jxR = taiR = null; }, { passive: true }); addEventListener("resize", () => { jxR = taiR = null; });
  let taiR = null;
  const render = () => {
    if (!N) return;
    const a = Math.floor(s), f = s - a;
    const C = Pext(a) * (1 - f) + Pext(a + 1) * f;
    const wA = G.ws[mod(a, N)] * (1 - f) + G.ws[mod(a + 1, N)] * f;
    const extra = G.D - wA + 1.6 * G.gapAvg;
    const half = jx.clientWidth / 2 + 1.5 * G.D, H = G.H;
    for (let v = 0; v < V; v++) {
      const vi = v + V * Math.round((s - v) / V), r = vi - s;
      rs[v] = r;
      const x = Pext(vi) - C + extra * Bf(r);
      const show = Math.abs(x) < half;
      if (show !== visb[v]) { visb[v] = show; tapes[v].style.visibility = show ? "visible" : "hidden"; }
      if (!show) continue;
      const o = SM(Math.max(0, 1 - Math.abs(r)));
      const y = -o * .025 * H - lifts[v] * .045 * H;
      const t = tapes[v];
      const tf = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,${(o * .2 * H).toFixed(2)}px) rotateZ(${(-4.5 * o).toFixed(3)}deg) rotateX(${(tiltX * o).toFixed(3)}deg) rotateY(${(-90 * o + tiltY * o).toFixed(3)}deg)`;
      if (tf === lastTf[v]) continue;
      lastTf[v] = tf; t.style.transform = tf;
      const z = Math.max(1, Math.round(100 - Math.abs(r) * 4));
      if (z !== lastZ[v]) { lastZ[v] = z; t.style.zIndex = z; }
      const os = o.toFixed(2);
      if (os !== lastO[v]) { lastO[v] = os; t.style.setProperty("--o", os); }
    }
  };

  const coverTiltTowardPointer = (ccx, ccy, W) => {
    let tY = 0, tX = 0;
    if (fine && !isOpen && mx > -1e3) {
      if (onCover) { tY = (mx - ccx) / (.55 * G.D) * 9; tX = -(my - ccy) / (G.H / 2) * 6; }
      else tY = (mx - ccx) / W * 5;
    }
    return [tX, tY];
  };
  const spineUnderPointerNow = () => {
    if (!(fine && mx > -1e3 && !isOpen && !(drag?.on))) return -1;
    const e = document.elementFromPoint(mx, my)?.closest?.(".tape");
    return e ? +e.dataset.v : -1;
  };

  const frame = now => {
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000 || .016); last = now;
    if (!N) { moveCur(dt); return; }
    const springStep = jing ? 1 : 1 - Math.exp(-(drag?.on ? SPRING_RATE_DRAGGING : SPRING_RATE) * dt);
    if (Math.abs(T - s) < 1e-4) s = T; else s += (T - s) * springStep;
    if (Math.abs(s) > 8 * V) { const sh = V * Math.trunc(s / V); s -= sh; T -= sh; }
    const ai = mod(Math.round(s), N);
    if (ai !== active) setActive(ai, Math.sign(T - s) || 1);
    if (!inView && !isOpen) { moveCur(dt); return; }

    const R = jxRect(), W = R.width, ccx = R.left + W / 2, ccy = R.top + R.height / 2;
    onCover = fine && !isOpen && Math.abs(mx - ccx) < .55 * G.D && Math.abs(my - ccy) < .55 * G.H && Math.abs(T - s) < .3;
    const [tX, tY] = coverTiltTowardPointer(ccx, ccy, W);
    const kt = jing ? 1 : 1 - Math.exp(-7 * dt);
    tiltY += (tY - tiltY) * kt; tiltX += (tX - tiltX) * kt;
    hov = spineUnderPointerNow();
    const kl = jing ? 1 : 1 - Math.exp(-12 * dt);
    for (let v = 0; v < V; v++) {
      const tg = hov === v && Math.abs(rs[v]) > .5 && !(drag?.on) && !isOpen ? 1 : 0;
      lifts[v] += (tg - lifts[v]) * kl;
    }
    render();
    const openRingScale = isOpen || (fine && document.activeElement !== kai) ? 0 : SM(Math.max(0, 1 - Math.abs(T - s) * 3));
    kai.style.transform = `translate(-50%, -50%) scale(${openRingScale.toFixed(3)})`;
    kai.style.pointerEvents = openRingScale > .6 ? "auto" : "none";
    moveCur(dt);
  };
  requestAnimationFrame(frame);

  const curD = cur.querySelector(".d"); let px = 0, py = 0;
  const moveCur = dt => {
    if (!fine) return;
    const k = 1;
    if (cx < -1e3) { cx = mx; cy = my; } else { cx += (mx - cx) * k; cy += (my - cy) * k; }
    cur.style.transform = `translate3d(${cx.toFixed(1)}px,${cy.toFixed(1)}px,0)`;
    const vx = mx - px, vy = my - py, stretch = Math.min(1, Math.hypot(mx - px, my - py) / 40); px = mx; py = my;
    if (stretch > .02) curD.style.setProperty("--rot", Math.atan2(vy, vx).toFixed(3) + "rad");
    curD.style.setProperty("--sx", (1 + stretch * .9).toFixed(3)); curD.style.setProperty("--sy", (1 - stretch * .3).toFixed(3));
    const R = taiR || (taiR = tai.getBoundingClientRect());
    const inTai = !isOpen && mx >= R.left && mx <= R.right && my >= R.top && my <= R.bottom;
    cur.classList.toggle("on", inTai);
    cur.classList.toggle("open", inTai && onCover);
    cur.classList.toggle("spine", inTai && !onCover && hov >= 0 && Math.abs(rs[hov]) > .5);
    cur.classList.toggle("anniu", inTai && !onCover && overBtn);
  };
  let overBtn = false;
  if (fine) {
    document.documentElement.classList.add("guang");
    addEventListener("pointermove", ev => { mx = ev.clientX; my = ev.clientY; jxR = taiR = null; overBtn = !!ev.target.closest?.("button, a"); }, { passive: true });
    document.documentElement.addEventListener("pointerleave", () => { mx = my = -1e4; });
  }
  if ("IntersectionObserver" in window) new IntersectionObserver(es => { inView = es[0].isIntersecting; }, { rootMargin: "80px" }).observe(tai);

