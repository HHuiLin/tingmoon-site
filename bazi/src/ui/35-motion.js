// ---------------------------------------------------------------------------
// 动效：按 beUI（beui.dev，源码 github.com/starc007/ui-components，MIT 协议，Copyright (c) 2026 Saurabh Chauhan）的组件和弹簧参数移植。
// 站点不用 Motion 和 Tailwind，弹簧曲线换算成 CSS linear()，随页面打包。正文不动，只有控件、标题、目录和指示条有动效。
// 系统设置了减少动效时全部跳过。各组件照 beUI 的哪个文件、用了哪些数，写在用到的地方（多在 03-controls.js）。
// ---------------------------------------------------------------------------
const SPRING = {
  // beUI lib/ease.ts 的 SPRING_PRESS：按钮、勾选框这类能按的东西，按下和松开
  press: { stiffness: 500, damping: 30, mass: 0.6 },
  // beUI components/motion/tabs.tsx 的指示条：选择器滑块、页面标签和章节标签的下划线。不回弹
  tabs: { stiffness: 245, damping: 36, mass: 1.2 },
  // beUI components/motion/popover.tsx：解释框打开、收起
  popOpen: { duration: 0.3, bounce: 0.15 },
  popClose: { duration: 0.21, bounce: 0.15 },
  text: { stiffness: 140, damping: 26, mass: 1.2 },
  open: { duration: 0.58, bounce: 0.08 },
  close: { duration: 0.46, bounce: 0 },
};
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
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

// 按下、指示条两种弹簧换成 CSS 变量，样式表里的过渡也用同一条曲线（00-controls.css 的按钮、勾选框、选择器、页面标签）
for (const [k, cfg] of [["press", SPRING.press], ["tabs", SPRING.tabs]]) {
  const s = spring(cfg);
  document.documentElement.style.setProperty(`--spring-${k}`, s.easing);
  document.documentElement.style.setProperty(`--spring-${k}-dur`, s.duration + "ms");
}

// beUI Text Animation：逐字浮现。inView 时等滚到才开始。
function TextReveal({ as = "span", text, className, inView = false }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || calm()) return;
    const play = () => {
      el.classList.remove("rise-wait");
      el.querySelectorAll("i").forEach((c, n) => c.animate(
        [{ opacity: 0, transform: "translateY(40%)", filter: "blur(4px)" }, { opacity: 1, transform: "none", filter: "blur(0)" }],
        { ...spring(SPRING.text), delay: n * 60, fill: "backwards" },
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

// beUI Bouncy Accordion：同时只开一项，高度走弹簧。
// 展开、收起时高度走弹簧。面板收起时靠样式 height: 0; visibility: hidden，里面只放一个子元素。手风琴和大运每段都用它
function useFold(panel, on) {
  const first = useRef(true);
  useLayoutEffect(() => {
    if (first.current) { first.current = false; return; }
    const el = panel.current;
    if (!el || calm()) return;
    const h = `${el.firstElementChild.offsetHeight}px`;
    el.animate(
      on ? [{ height: "0px", visibility: "visible" }, { height: h, visibility: "visible" }] : [{ height: h, visibility: "visible" }, { height: "0px", visibility: "visible" }],
      spring(on ? SPRING.open : SPRING.close),
    );
  }, [on]);
}
function AccordionRow({ item, on, toggle, panelId }) {
  const panel = useRef(null);
  useFold(panel, on);
  return html`<div className=${"sa-row" + (on ? " on" : "")}>
    <h3><button type="button" className="sa-head" aria-expanded=${on} aria-controls=${panelId} onClick=${toggle}>
      <span>${item.title}</span>
      <svg className="sa-chev" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4"></path></svg>
    </button></h3>
    <div className="sa-panel" id=${panelId} ref=${panel}><div>${item.body}</div></div>
  </div>`;
}
function Accordion({ items, first }) {
  const [open, setOpen] = useState(first ?? null);
  const base = React.useId();
  return html`<div className="sa">${items.map((item) => html`<${AccordionRow} key=${item.id} item=${item} on=${open === item.id}
    panelId=${base + item.id} toggle=${() => setOpen(open === item.id ? null : item.id)} />`)}</div>`;
}

// beUI Tabs 的弹簧指示条，这里用作章节导航。量位置用 03-controls.js 的 useSlide（选择器、页面标签也用它），
// 这里只把滑动换成弹簧：章节是读的内容，动得慢一点；选择器和页面标签是一点就走的 --ease-move
function SpringTabs({ items, value, onPick, label }) {
  const wrap = useRef(null);
  const [box, ready] = useSlide(wrap, "[aria-current='true']", value);
  const glide = ready && !calm() ? spring(SPRING.tabs) : null;
  return html`<nav className="st" ref=${wrap} aria-label=${label}>
    <span className="st-bar" aria-hidden="true" style=${box ? { width: box.w + "px", transform: `translateX(${box.x}px)`,
      transition: glide ? `transform ${glide.duration}ms ${glide.easing}, width ${glide.duration}ms ${glide.easing}` : undefined } : { width: 0 }}></span>
    ${items.map((x) => html`<button type="button" key=${x.id} aria-current=${value === x.id ? "true" : undefined} onClick=${() => onPick(x.id)}>${x.title}</button>`)}
  </nav>`;
}

// beUI Bottom Sheet 和 Drawer：手机从下面上来，可以往下拖关掉；宽屏从右边进来。用原生 dialog，焦点和 Esc 由浏览器管。
// 照 beUI components/motion/bottom-sheet.tsx：进出都是 .5 秒的 drawer 曲线；往下拖超过 120 像素，或往下甩得快（每秒 600 像素以上）就关掉。
const DRAWER = () => ({ duration: cssMs("--dur-drawer"), easing: cssEase("--ease-drawer") });
const sheetOff = () => (matchMedia("(min-width: 720px)").matches ? "translateX(100%)" : "translateY(100%)");
function SpringSheet({ open, onClose, onGone, label, children }) {
  const ref = useRef(null);
  const drag = useRef(null);
  useLayoutEffect(() => {
    const d = ref.current;
    if (open && !d.open) {
      d.classList.remove("out");
      d.showModal();
      if (!calm()) d.animate([{ transform: sheetOff() }, { transform: "none" }], DRAWER());
    } else if (!open && d.open) {
      d.classList.add("out");
      const end = () => { d.style.transform = ""; d.close(); onGone?.(); };
      if (calm()) { end(); return; }
      const from = getComputedStyle(d).transform;
      d.animate([{ transform: from === "none" ? "none" : from }, { transform: sheetOff() }], { ...DRAWER(), fill: "forwards" }).finished.then((a) => { end(); a.cancel(); });
    }
  }, [open]);
  const down = (e) => { drag.current = { y: e.clientY, t: e.timeStamp }; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e) => { if (drag.current) ref.current.style.transform = `translateY(${Math.max(0, e.clientY - drag.current.y)}px)`; };
  const up = (e) => {
    if (!drag.current) return;
    const dy = e.clientY - drag.current.y, v = dy / Math.max(1, e.timeStamp - drag.current.t);
    drag.current = null;
    if (dy > 120 || v > 0.6) { onClose(); return; }
    const from = ref.current.style.transform;
    ref.current.style.transform = "";
    if (from && !calm()) ref.current.animate([{ transform: from }, { transform: "none" }], DRAWER());
  };
  return html`<dialog className="sh no-print" ref=${ref} aria-label=${label}
    onCancel=${(e) => { e.preventDefault(); onClose(); }} onClick=${(e) => { if (e.target === ref.current) onClose(); }}>
    <div className="sh-in">
      <div className="sh-grip" aria-hidden="true" onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}><i></i></div>
      ${children}
    </div>
  </dialog>`;
}
