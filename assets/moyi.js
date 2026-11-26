(() => {
  const jing = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const INTERACTIVE_NO_RIPPLE = "a, button, input, textarea, select, label, summary, [role=button], [tabindex], dialog, .jieqi-ka, .shu, .men, .feature";
  const kaiZhe = () => !!document.querySelector("dialog[open]");

  const inEditableField = n => { const e = n && (n.nodeType === 1 ? n : n.parentElement); return !!(e && e.closest && e.closest("input, textarea, [contenteditable]")); };
  const blockSelectAndCopyOutsideFields = () => {
    document.addEventListener("selectstart", ev => { if (!inEditableField(ev.target)) ev.preventDefault(); });
    for (const t of ["copy", "cut"]) document.addEventListener(t, ev => { if (!inEditableField(document.activeElement)) ev.preventDefault(); });
  };
  const blockDraggingLinksAndImages = () => {
    document.addEventListener("dragstart", ev => {
      if (ev.target.closest && ev.target.closest("a, img, .men, .feature, .card, .shu")) ev.preventDefault();
    });
  };
  const DRAGGED_NOT_CLICKED_PX = 8;
  const ignoreClickAfterDrag = () => {
    let downAt = null;
    document.addEventListener("pointerdown", ev => { downAt = ev.button === 0 ? [ev.clientX, ev.clientY] : null; }, { passive: true });
    addEventListener("click", ev => {
      if (!downAt || !(ev.target.closest && ev.target.closest("a, .men, .feature, .card"))) return;
      if (Math.hypot(ev.clientX - downAt[0], ev.clientY - downAt[1]) > DRAGGED_NOT_CLICKED_PX) { ev.preventDefault(); ev.stopImmediatePropagation(); }
    }, true);
  };
  blockSelectAndCopyOutsideFields();
  blockDraggingLinksAndImages();
  ignoreClickAfterDrag();

  let yibi = document.querySelector(".yibi");
  if (!yibi) {
    yibi = document.createElement("div"); yibi.className = "yibi"; yibi.setAttribute("aria-hidden", "true");
    yibi.innerHTML = '<svg viewBox="0 0 10 1000" preserveAspectRatio="none"><path pathLength="1" stroke-dasharray="1" stroke-dashoffset="1" ' +
      'd="M5 0 C 6.2 120, 3.8 230, 5.4 360 S 4.2 600, 5.6 720 S 4.6 900, 5 1000"/></svg><i></i>';
    document.body.append(yibi);
  }
  const bi = yibi.querySelector("path");
  let biDeng = false;
  const drawStrokeToScrollProgress = () => {
    biDeng = false;
    const zong = document.documentElement.scrollHeight - innerHeight;
    const p = zong > 0 ? Math.min(1, Math.max(0, scrollY / zong)) : 0;
    bi.style.strokeDashoffset = 1 - p;
    yibi.classList.toggle("shou", p > 0.995);
  };
  addEventListener("scroll", () => { if (!biDeng) { biDeng = true; requestAnimationFrame(drawStrokeToScrollProgress); } }, { passive: true });
  addEventListener("resize", drawStrokeToScrollProgress);
  addEventListener("load", drawStrokeToScrollProgress);
  drawStrokeToScrollProgress();

  if (jing) return;

  const hua = document.createElement("canvas"); hua.className = "lz-yi"; hua.setAttribute("aria-hidden", "true");
  document.body.append(hua);
  const ctx = hua.getContext("2d");
  let w = 0, h = 0, quan = [], zou = false;
  const chi = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    w = innerWidth; h = innerHeight; hua.width = w * dpr; hua.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  chi(); addEventListener("resize", chi);
  const hui = now => {
    ctx.clearRect(0, 0, w, h);
    quan = quan.filter(q => now - q.t < q.chang);
    for (const q of quan) {
      const p = (now - q.t) / q.chang, e = 1 - Math.pow(1 - p, 3);
      for (let k = 0; k < q.n; k++) {
        const pk = e - k * 0.18; if (pk <= 0) continue;
        ctx.beginPath(); ctx.arc(q.x, q.y, pk * q.r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${(window.tmDark ? window.tmDark() : matchMedia("(prefers-color-scheme: dark)").matches) ? "211, 203, 187" : "63, 59, 54"}, ${(1 - p) * q.a * (1 - k * 0.3)})`; ctx.lineWidth = 1; ctx.stroke();
      }
    }
    if (quan.length) requestAnimationFrame(hui); else { zou = false; ctx.clearRect(0, 0, w, h); }
  };
  const rippleAt = (x, y, onGate) => {
    const da = onGate;
    quan.push({ x, y, t: performance.now(), r: da ? 150 : 100, chang: da ? 2600 : 2100, a: da ? 0.22 : 0.15, n: 3 });
    if (quan.length > 24) quan.shift();
    if (!zou) { zou = true; requestAnimationFrame(hui); }
  };
  document.addEventListener("click", ev => {
    if (ev.button !== 0 || kaiZhe() || (ev.target.closest && ev.target.closest(INTERACTIVE_NO_RIPPLE))) return;
    if (String(getSelection && getSelection()).trim()) return;
    rippleAt(ev.clientX, ev.clientY, !!(ev.target.closest && ev.target.closest(".gate")));
    document.dispatchEvent(new CustomEvent("lz-dian", { detail: { x: ev.clientX, y: ev.clientY } }));
  });
})();
