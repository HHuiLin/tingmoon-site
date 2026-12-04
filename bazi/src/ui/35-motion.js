/*! 动效：按 beUI（beui.dev，源码 github.com/starc007/ui-components，MIT 协议，Copyright (c) 2026 Saurabh Chauhan）的组件和弹簧参数移植。 */
const SPRING = {
  press: { stiffness: 500, damping: 30, mass: 0.6 },
  tabs: { stiffness: 245, damping: 36, mass: 1.2 },
  layout: { stiffness: 360, damping: 32, mass: 0.6 },
  panel: { stiffness: 420, damping: 40, mass: 0.5 },
  popOpen: { duration: 0.3, bounce: 0.15 },
  popClose: { duration: 0.21, bounce: 0.15 },
  text: { stiffness: 140, damping: 26, mass: 1.2 },
  swap: { stiffness: 460, damping: 30, mass: 0.55 },
  settle: { stiffness: 560, damping: 48, mass: 0.82 },
  open: { duration: 0.58, bounce: 0.08 },
  close: { duration: 0.36, bounce: 0 },
};
const BLUR = { word: 2, roll: 3, label: 4, panel: 6, leave: 5 };
const LETTER_STEP_MS = 25, LETTER_CAP_MS = 600;
const staggerMs = (i, n) => (n <= 1 || i <= 0 ? 0 : Math.min(i, n - 1) * Math.min(LETTER_STEP_MS, LETTER_CAP_MS / (n - 1)));
const springMemo = new Map();
function spring(cfg) {
  if (springMemo.has(cfg)) return springMemo.get(cfg);
  const zeta = cfg.duration ? 1 - cfg.bounce : cfg.damping / (2 * Math.sqrt(cfg.stiffness * cfg.mass));
  const w = cfg.duration ? 6.9 / (Math.min(zeta, 1) * cfg.duration) : Math.sqrt(cfg.stiffness / cfg.mass);
  let at, settle;
  if (zeta < 1) {
    const wd = w * Math.sqrt(1 - zeta * zeta);
    at = (t) => 1 - Math.exp(-zeta * w * t) * (Math.cos(wd * t) + (zeta * w / wd) * Math.sin(wd * t));
    settle = 6.9 / (zeta * w);
  } else if (zeta === 1) {
    at = (t) => 1 - Math.exp(-w * t) * (1 + w * t);
    settle = 9 / w;
  } else {
    const r = Math.sqrt(zeta * zeta - 1), a = w * (zeta - r), b = w * (zeta + r);
    at = (t) => 1 - (b * Math.exp(-a * t) - a * Math.exp(-b * t)) / (b - a);
    settle = 6.9 / a;
  }
  const secs = cfg.duration || Math.min(settle, 1.1);
  const points = Array.from({ length: 41 }, (_, i) => (i === 40 ? 1 : at((i / 40) * secs)).toFixed(4));
  const easing = CSS.supports("transition-timing-function", "linear(0, 1)") ? `linear(${points.join(",")})` : "cubic-bezier(.16, 1, .3, 1)";
  const out = { duration: Math.round(secs * 1000), easing };
  springMemo.set(cfg, out);
  return out;
}

for (const k of ["press", "tabs", "layout", "panel", "swap", "settle"]) {
  const cfg = SPRING[k];
  const s = spring(cfg);
  document.documentElement.style.setProperty(`--spring-${k}`, s.easing);
  document.documentElement.style.setProperty(`--spring-${k}-dur`, s.duration + "ms");
}
for (const [k, px] of Object.entries(BLUR)) document.documentElement.style.setProperty(`--blur-${k}`, px + "px");

const DRAG_SLOP = 5, MAX_RELEASE_V = 1500, FLICK_V = 720, FLICK_MIN = 14, RUBBER = 0.04;
function velocityTracker(size = 5) {
  let s = [];
  return {
    reset(t, v) { s = [{ t, v }]; },
    push(t, v) { s.push({ t, v }); if (s.length > size) s.shift(); },
    perSec() {
      const a = s[0], b = s.at(-1);
      if (!a || a === b) return 0;
      return Math.max(-MAX_RELEASE_V, Math.min(MAX_RELEASE_V, ((b.v - a.v) / Math.max(1, b.t - a.t)) * 1000));
    },
  };
}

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
