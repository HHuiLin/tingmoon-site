  lei.addEventListener("click", ev => {
    const b = ev.target.closest("button");
    if (!b || !N) return;
    let i = +b.dataset.i;
    const alreadyRestingOnTabStart = mod(Math.round(T), N) === i && Math.abs(T - s) < .2;
    if (alreadyRestingOnTabStart) {
      const lx = b.dataset.lei, nx = mod(i + 1, N);
      i = !lx || (shuDan[nx].lei || "其他") === lx ? nx : i;
    }
    if (b.dataset.lei) tabLock = b.dataset.lei;
    moveTabIndicator(b.dataset.lei || shuDan[i].lei || "其他");
    goToByShortestWay(i);
  });
  $("zuo").addEventListener("click", () => { if (N) T = Math.round(T) - 1; });
  $("you").addEventListener("click", () => { if (N) T = Math.round(T) + 1; });
  kai.addEventListener("click", () => N && openDetail(shuDan[active]));
  jx.addEventListener("click", ev => {
    if (dragged) { dragged = false; return; }
    const t = ev.target.closest(".tape");
    if (!t || !N) return;
    const v = +t.dataset.v, r = rs[v];
    if (Math.abs(r) < .5) openDetail(shuDan[v % N]); else T = Math.round(T + r);
  });
  jx.addEventListener("pointerdown", ev => {
    if (ev.button !== 0 || !N) return;
    dragged = false; drag = { x: ev.clientX, T0: T, on: false };
  });
  addEventListener("pointermove", ev => {
    if (!drag) return;
    const dx = ev.clientX - drag.x;
    if (!drag.on && Math.abs(dx) > 5) { drag.on = true; dragged = true; }
    if (drag.on) T = drag.T0 - dx / (G.avgW);
  }, { passive: true });
  const dragEnd = () => { if (drag?.on) T = Math.round(T); drag = null; };
  addEventListener("pointerup", dragEnd); addEventListener("pointercancel", dragEnd);
  const WHEEL_SNAP_AFTER_MS = 160;
  jx.addEventListener("wheel", ev => {
    const horizontal = Math.abs(ev.deltaX) > Math.abs(ev.deltaY);
    if (isOpen || !N || !horizontal) return;
    ev.preventDefault();
    T += ev.deltaX / G.avgW * .5;
    clearTimeout(wheelT); wheelT = setTimeout(() => { T = Math.round(T); }, WHEEL_SNAP_AFTER_MS);
  }, { passive: false });
  addEventListener("keydown", ev => {
    if (ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.altKey || !N) return;
    if (isOpen) { if (pgKey(ev)) return; if (ev.key === "ArrowLeft") huan(-1); if (ev.key === "ArrowRight") huan(1); return; }
    if (/INPUT|TEXTAREA|SELECT/.test(ev.target.tagName) || !inView) return;
    if (ev.key === "ArrowLeft") T = Math.round(T) - 1;
    else if (ev.key === "ArrowRight") T = Math.round(T) + 1;
    else if (ev.key === "Enter" && ev.target === document.body) openDetail(shuDan[active]);
  });
  let rsz;
  addEventListener("resize", () => { clearTimeout(rsz); rsz = setTimeout(() => { measureShelf(); if (N) { moveTabIndicator(shuDan[active].lei || "其他", true); render(); } }, 60); });
  measureShelf();

