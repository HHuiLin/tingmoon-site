/*! 动效：按 beUI（beui.dev，源码 github.com/starc007/ui-components，MIT 协议，Copyright (c) 2026 Saurabh Chauhan）的组件移植，参数在 assets/tanhuang.js。 */
const { SPRING, BLUR, spring, staggerMs, DRAG_SLOP, FLICK_V, FLICK_MIN, RUBBER, velocityTracker } = tanhuang;

function useChangeCount(value) {
  const [seen, setSeen] = useState({ value, n: 0 });
  if (!Object.is(seen.value, value)) setSeen({ value, n: seen.n + 1 });
  return seen.n;
}

function TextReveal({ as = "span", text, className, inView = false }) {
  const ref = useRef(null);
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el || reduced()) return;
    const play = () => {
      el.classList.remove("rise-wait");
      const letters = el.querySelectorAll("i");
      letters.forEach((c, n) => c.animate(
        [{ opacity: 0, transform: "translateY(40%)", filter: `blur(${BLUR.roll}px)` }, { opacity: 1, transform: "none", filter: "blur(0)" }],
        { ...spring(SPRING.text), delay: staggerMs(n, letters.length), fill: "backwards" },
      ));
    };
    if (!inView) { play(); return; }
    if (el.getBoundingClientRect().top < innerHeight) return;
    el.classList.add("rise-wait");
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); play(); } }, { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, [text, inView]);
  return React.createElement(as, { ref, className: ["rise", className].filter(Boolean).join(" "), "aria-label": text },
    [...text].map((c, n) => html`<i key=${n} aria-hidden="true">${c}</i>`));
}

function useFold(panel, on) {
  const first = useRef(true);
  React.useLayoutEffect(() => {
    if (first.current) { first.current = false; return; }
    const el = panel.current;
    if (!el || reduced()) return;
    const h = `${el.firstElementChild.offsetHeight}px`;
    el.animate(
      on ? [{ height: "0px", visibility: "visible" }, { height: h, visibility: "visible" }] : [{ height: h, visibility: "visible" }, { height: "0px", visibility: "visible" }],
      spring(on ? SPRING.open : SPRING.close),
    );
  }, [on]);
}
function Accordion({ items, first }) {
  const [open, setOpen] = useState(first ?? null);
  return html`<div className="sa">${items.map((item) => html`<${Fold} key=${item.id} className="sa-row" heading head=${html`<span>${item.title}</span>`}
    on=${open === item.id} onToggle=${() => setOpen(open === item.id ? null : item.id)}>${item.body}<//>`)}</div>`;
}

function SpringTabs({ items, value, onPick, label }) {
  const wrap = useRef(null);
  const [box, ready] = useSlide(wrap, "[aria-current='true']", value);
  const glide = ready && !reduced() ? spring(SPRING.tabs) : null;
  return html`<nav className="st" ref=${wrap} aria-label=${label}>
    <span className="st-bar" aria-hidden="true" style=${box ? { width: box.w + "px", transform: `translateX(${box.x}px)`,
      transition: glide ? `transform ${glide.duration}ms ${glide.easing}, width ${glide.duration}ms ${glide.easing}` : undefined } : { width: 0 }}></span>
    ${items.map((x) => html`<button type="button" key=${x.id} aria-current=${value === x.id ? "true" : undefined} onClick=${() => onPick(x.id)}>${x.title}</button>`)}
  </nav>`;
}

const DRAWER = () => ({ duration: cssMs("--dur-drawer"), easing: cssEase("--ease-drawer") });
const DRAWER_LEAVE = () => ({ duration: cssMs("--dur-base"), easing: cssEase("--ease-out") });
const sheetOff = () => (matchMedia(MQ.wide).matches ? "translateX(100%)" : "translateY(100%)");
function SpringSheet({ open, onClose, onGone, label, children }) {
  const ref = useRef(null);
  const drag = useRef(null);
  const closeDragPx = 120;
  React.useLayoutEffect(() => {
    const d = ref.current;
    if (open && !d.open) {
      d.classList.remove("out");
      d.showModal();
      if (!reduced()) d.animate([{ transform: sheetOff() }, { transform: "none" }], DRAWER());
    } else if (!open && d.open) {
      d.classList.add("out");
      const end = () => { d.style.transform = ""; d.close(); onGone?.(); };
      if (reduced()) { end(); return; }
      const from = getComputedStyle(d).transform;
      d.animate([{ transform: from === "none" ? "none" : from }, { transform: sheetOff() }], { ...DRAWER_LEAVE(), fill: "forwards" }).finished.then((a) => { end(); a.cancel(); });
    }
  }, [open]);
  const down = (e) => {
    const speed = velocityTracker();
    speed.reset(e.timeStamp, e.clientY);
    drag.current = { y: e.clientY, live: false, speed };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    const dy = e.clientY - d.y;
    d.speed.push(e.timeStamp, e.clientY);
    if (!d.live && Math.abs(dy) < DRAG_SLOP) return;
    d.live = true;
    ref.current.style.transform = `translateY(${dy < 0 ? dy * RUBBER : dy}px)`;
  };
  const up = (e) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    const dy = e.clientY - d.y, v = d.speed.perSec();
    if (e.type === "pointerup" && d.live && (dy > closeDragPx || (v > FLICK_V && dy > FLICK_MIN))) { onClose(); return; }
    const from = ref.current.style.transform;
    ref.current.style.transform = "";
    if (from && !reduced()) ref.current.animate([{ transform: from }, { transform: "none" }], spring(SPRING.settle));
  };
  return html`<dialog className="sh no-print" ref=${ref} aria-label=${label}
    onCancel=${(e) => { e.preventDefault(); onClose(); }} onClick=${(e) => { if (e.target === ref.current) onClose(); }}>
    <div className="sh-in">
      <div className="sh-grip" aria-hidden="true" onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}><i></i></div>
      ${children}
    </div>
  </dialog>`;
}

function usePauseWhenOffscreen(ref) {
  React.useEffect(() => {
    const io = new IntersectionObserver(([e]) => ref.current?.classList.toggle("paused", !e.isIntersecting));
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);
}

function useRevealOnChange(value) {
  const revealedOnce = useRef(false);
  React.useEffect(() => {
    if (!revealedOnce.current) { revealedOnce.current = true; return; }
    if (reduced()) return;
    const sections = document.querySelectorAll("main .page:not([hidden]) > section");
    sections.forEach((s, i) => s.animate(
      [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }],
      { ...spring(SPRING.swap), delay: staggerMs(i, sections.length), fill: "backwards" },
    ));
  }, [value]);
}
