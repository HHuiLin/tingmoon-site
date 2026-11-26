const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

function Field({ prefix, allowClear, onPressEnter, onKeyDown, className, style, invalid, ...rest }) {
  const ref = useRef(null);
  const box = useRef(null);
  useEffect(() => {
    if (!invalid || !box.current || reduced()) return;
    box.current.animate({ transform: [0, -6, 6, -4, 4, -2, 0].map((x) => `translateX(${x}px)`) }, { duration: cssMs("--dur-unfold") });
  }, [invalid]);
  if (hasOwn(rest, "value")) rest.value = rest.value ?? "";
  const clear = () => { rest.onChange?.({ target: { value: "" } }); ref.current?.focus(); };
  return html`<span ref=${box} className=${"fd" + (rest.disabled ? " is-off" : "") + (invalid ? " is-bad" : "") + (className ? " " + className : "")} style=${style}>
    ${prefix && html`<span className="fd-pre" aria-hidden="true">${prefix}</span>`}
    <input ref=${ref} className="fd-in" aria-invalid=${invalid || undefined} ...${rest}
      onKeyDown=${(e) => { onKeyDown?.(e); if (e.key === "Enter" && !e.nativeEvent.isComposing) onPressEnter?.(e); }} />
    ${allowClear && rest.value && !rest.disabled && html`<button type="button" className="fd-x" aria-label="清空" onClick=${clear}>
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"></path></svg>
    </button>`}
  </span>`;
}

// 外部：type="number" 的框获得焦点时，Chrome 里滚轮会改数字；打到一半的“-”读出来是空串
const numOf = (t) => (/^-?\d+(\.\d+)?$/.test(String(t).trim()) ? Number(t) : null);
function NumberField({ value, onChange, min = -Infinity, max = Infinity, step = 1, ...rest }) {
  const [text, setText] = useState(value ?? "");
  useEffect(() => { if ((value ?? null) !== numOf(text)) setText(value ?? ""); }, [value]);
  const put = (n) => { setText(String(n)); onChange?.(n); };
  return html`<${Field} inputMode="decimal" autoComplete="off" ...${rest} value=${text}
    onChange=${(e) => {
      const t = e.target.value.replace(/[^\d.\-]/g, "");
      setText(t);
      const n = numOf(t);
      if (t === "") onChange?.(null);
      else if (n !== null && n >= min && n <= max) onChange?.(n);
    }}
    onBlur=${() => {
      const n = numOf(text);
      if (n === null) setText(value ?? "");
      else if (n < min || n > max) put(Math.min(max, Math.max(min, n)));
    }}
    onKeyDown=${(e) => {
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      e.preventDefault();
      const n = (numOf(text) ?? 0) + (e.key === "ArrowUp" ? step : -step);
      put(Math.round(Math.min(max, Math.max(min, n)) * 1e6) / 1e6);
    }} />`;
}

function Check({ id, checked, onChange, disabled, children, style, className }) {
  return html`<label className=${"ck" + (disabled ? " is-off" : "") + (className ? " " + className : "")} style=${style}>
    <input id=${id} type="checkbox" className="ck-in" checked=${!!checked} disabled=${disabled} onChange=${onChange} />
    <span className="ck-box" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7"></path></svg></span>
    ${children && html`<span className="ck-t">${children}</span>`}
  </label>`;
}

const Ico = ({ d }) => html`<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d=${d} /></svg>`;
const ICON = { left: "M12 4l-6 6 6 6M6 10h10", right: "M8 4l6 6-6 6M14 10H4", check: "M4 10.5l4 4 8-9", refresh: "M16 10a6 6 0 1 1-2-4.5M16 3v4h-4" };
function Bu({ variant = "secondary", size = "medium", block, icon, after, loading, disabled, children, className = "", ...rest }) {
  const name = [children].flat().filter((c) => typeof c === "string").join("").trim();
  return html`<button type="button" aria-label=${name || undefined} ...${rest}
    className=${`bu-btn bu-${variant} bu-${size}${block ? " bu-block" : ""}${className ? " " + className : ""}`}
    aria-busy=${loading || undefined} disabled=${!!(loading || disabled)}>
    ${loading ? html`<i className="bu-spin" aria-hidden="true"></i>` : icon && html`<${Ico} d=${ICON[icon]} />`}
    <span className="bu-label">${children}</span>
    ${after && !loading && html`<${Ico} d=${ICON[after]} />`}
  </button>`;
}

const Card = ({ className = "", children, ...rest }) => html`<div className=${"cd" + (className ? " " + className : "")} ...${rest}>${children}</div>`;

const NOTE_ICON = { error: "M10 6v5M10 14v.01", info: "M10 9v5M10 6v.01" };
function Note({ type = "info", children, style, className = "" }) {
  return html`<div className=${`nt nt-${type}${className ? " " + className : ""}`} role=${type === "error" ? "alert" : "status"} style=${style}>
    <svg className="nt-ico" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7.5"></circle><path d=${NOTE_ICON[type]}></path></svg>
    <span>${children}</span>
  </div>`;
}

const Mark = ({ children }) => html`<span className="mk">${children}</span>`;

function useSlide(ref, sel, dep) {
  const [box, setBox] = useState(null);
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const maxHiddenFrames = 60;
    let tries = 0, frame = 0;
    const measure = () => {
      const b = el.querySelector(sel);
      if (b && !b.offsetWidth) { if (tries++ < maxHiddenFrames) frame = requestAnimationFrame(measure); return; }
      setBox(b ? { x: b.offsetLeft, w: b.offsetWidth } : null);
    };
    measure();
    const ro = new ResizeObserver(() => { tries = 0; measure(); });
    ro.observe(el);
    return () => { ro.disconnect(); cancelAnimationFrame(frame); };
  }, [dep]);
  useEffect(() => { if (box && !ready) requestAnimationFrame(() => setReady(true)); }, [box]);
  return [box, ready];
}
const arrowMove = (e, i, n, pick) => {
  const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!d) return;
  e.preventDefault();
  const j = (i + d + n) % n;
  pick(j);
  e.currentTarget.parentElement.querySelectorAll('[role="radio"], [role="tab"]')[j]?.focus();
};

function Seg({ id, value, onChange, options, block, className = "", "aria-label": label }) {
  const ref = useRef(null);
  const idx = options.findIndex((o) => o.value === value);
  const [box, ready] = useSlide(ref, ".sg-item.is-on", idx + "|" + options.length);
  const pick = (j) => { if (options[j].value !== value) onChange?.(options[j].value); };
  return html`<div ref=${ref} id=${id} role="radiogroup" aria-label=${label}
    className=${"sg" + (block ? " sg-block" : "") + (ready ? " is-ready" : "") + (className ? " " + className : "")}>
    ${box && html`<span className="sg-thumb" aria-hidden="true" style=${{ width: box.w + "px", transform: `translateX(${box.x}px)` }}></span>`}
    ${options.map((o, i) => html`<button type="button" key=${String(o.value)} role="radio" aria-checked=${i === idx}
      tabIndex=${i === idx || (idx < 0 && i === 0) ? 0 : -1} className=${"sg-item" + (i === idx ? " is-on" : "")}
      onClick=${() => pick(i)} onKeyDown=${(e) => arrowMove(e, i, options.length, pick)}>${o.label}</button>`)}
  </div>`;
}

function TabBar({ items, active, onPick, label }) {
  const ref = useRef(null);
  const idx = items.findIndex((t) => t.key === active);
  const [box, ready] = useSlide(ref, ".pt-tab.is-on", idx + "|" + items.length);
  return html`<div ref=${ref} className=${"page-tabs" + (ready ? " is-ready" : "")} role="tablist" aria-label=${label}>
    ${items.map((t, i) => html`<button type="button" key=${t.key} id=${"tab-" + t.key} role="tab" aria-selected=${i === idx}
      tabIndex=${i === idx ? 0 : -1} className=${"pt-tab" + (i === idx ? " is-on" : "")}
      onClick=${() => onPick(t.key)} onKeyDown=${(e) => arrowMove(e, i, items.length, (j) => onPick(items[j].key))}>${t.label}</button>`)}
    ${box && html`<span className="pt-ink" aria-hidden="true" style=${{ width: box.w + "px", transform: `translateX(${box.x}px)` }}></span>`}
  </div>`;
}

const cssMs = (name) => { const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); return (v.endsWith("ms") ? parseFloat(v) : parseFloat(v) * 1000) || 0; };
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function AcctDialog({ open, width = 460, onClose, label, children }) {
  const ref = useRef(null);
  const [contentMounted, setContentMounted] = useState(open);
  if (open && !contentMounted) setContentMounted(true);
  useLayoutEffect(() => {
    const d = ref.current;
    const wide = matchMedia(MQ.wide).matches;
    const r = parseFloat(getComputedStyle(d).borderTopLeftRadius) || 0;
    const folded = `inset(48% 48% 48% 48% round ${r}px)`, unfolded = `inset(0% 0% 0% 0% round ${r}px)`;
    const timing = wide
      ? { duration: cssMs("--dur-unfold"), easing: cssEase("--ease-unfold") }
      : { duration: cssMs("--dur-drawer"), easing: cssEase("--ease-drawer") };
    const frames = wide ? [{ clipPath: folded }, { clipPath: unfolded }] : [{ transform: "translateY(100%)" }, { transform: "none" }];
    const veil = (dir) => { try { d.animate({ opacity: dir ? [0, 1] : [1, 0] }, { ...timing, easing: cssEase("--ease-out"), pseudoElement: "::backdrop", fill: "forwards" }); } catch {} };
    if (open && !d.open) {
      d.showModal();
      const keyboardWontCover = matchMedia("(hover: hover)").matches;
      const first = keyboardWontCover && d.querySelector("[data-first]");
      if (first) first.focus(); else d.focus({ preventScroll: true });
      if (reduced()) return;
      d.animate(frames, timing);
      veil(true);
    } else if (!open && d.open) {
      const end = () => { d.close(); setContentMounted(false); };
      if (reduced()) { end(); return; }
      veil(false);
      d.animate([...frames].reverse(), { ...timing, fill: "forwards" }).finished.then((a) => { end(); a.cancel(); });
    }
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  return html`<dialog ref=${ref} className="acct-modal" aria-label=${label} tabIndex=${-1} style=${{ "--dlg-w": width + "px" }}
    onCancel=${(e) => { e.preventDefault(); onClose(); }} onClick=${(e) => { if (e.target === ref.current) onClose(); }}>
    ${contentMounted && html`<${React.Fragment}>
      <button type="button" className="acct-x" aria-label="关闭" onClick=${onClose}>关闭</button>
      ${children}
    <//>`}
  </dialog>`;
}
const cssEase = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "ease-out";

const lockPageScroll = () => {
  const root = document.documentElement, prev = root.style.overflow;
  root.style.overflow = "hidden";
  return () => { root.style.overflow = prev; };
};
function Sheet({ title, onCancel, onDone, doneDisabled, cancelText = "取消", children }) {
  const [leaving, setLeaving] = useState(null);
  const leave = (fn) => {
    if (leaving) return;
    if (reduced()) return fn();
    setLeaving(() => fn);
    setTimeout(fn, cssMs("--dur-base"));
  };
  const cancel = () => leave(onCancel);
  const box = useRef(null);
  const done = useRef(null);
  done.current = onDone && !doneDisabled ? () => leave(onDone) : null;
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") cancel();
      else if (e.key === "Enter" && done.current && e.target.closest?.(".wheel")) { e.preventDefault(); done.current(); }
    };
    addEventListener("keydown", onKey);
    const unlockScroll = lockPageScroll();
    const opener = document.activeElement;
    const first = box.current?.querySelector(".wheel, input, select, textarea, button:not(.sheet-btn)");
    first?.focus({ preventScroll: true });
    return () => {
      removeEventListener("keydown", onKey); unlockScroll();
      if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
    };
  }, []);
  const keepTabInside = (e) => {
    if (e.key !== "Tab") return;
    const all = [...box.current.querySelectorAll("button:not([disabled]), [tabindex='0'], input, select, textarea, a[href]")].filter((x) => x.offsetParent !== null);
    if (!all.length) return;
    const i = all.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); all.at(-1).focus(); }
    else if (!e.shiftKey && i === all.length - 1) { e.preventDefault(); all[0].focus(); }
  };
  return ReactDOM.createPortal(html`<div className=${"sheet-mask" + (leaving ? " leaving" : "")} onClick=${(e) => e.target === e.currentTarget && cancel()}>
    <div className="sheet" role="dialog" aria-modal="true" aria-label=${title} ref=${box} onKeyDown=${keepTabInside}>
      <div className="sheet-head">
        <button type="button" className=${"sheet-btn" + (cancelText === "返回" ? " back" : "")} onClick=${cancel}>${cancelText}</button>
        <span className="t">${title}</span>
        ${onDone ? html`<button type="button" className="sheet-btn ok" onClick=${() => leave(onDone)} disabled=${doneDisabled}>完成</button>`
          : html`<span className="sheet-btn" aria-hidden="true"></span>`}
      </div>
      <div className="sheet-body">${children}</div>
    </div>
  </div>`, document.body);
}

function Fold({ head, label, on, onToggle, heading = false, className = "", lead, children }) {
  const panel = useRef(null);
  const id = React.useId();
  useFold(panel, on);
  const btn = html`<button type="button" className="fold-head" id=${id + "h"} aria-label=${label} aria-expanded=${on} aria-controls=${id + "p"} onClick=${onToggle}>
    ${head}<svg className="fold-chev" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4"></path></svg>
  </button>`;
  return html`<div className=${["fold", className, on && "on"].filter(Boolean).join(" ")}>
    ${heading ? html`<h3>${btn}</h3>` : btn}
    ${lead}
    <div className="fold-panel" id=${id + "p"} role="region" aria-labelledby=${id + "h"} ref=${panel}><div>${children}</div></div>
  </div>`;
}

let closeOpenPop = null;
function Pop({ title, content, children }) {
  const [at, setAt] = useState(null);
  const trigger = useRef(null);
  const panel = useRef(null);
  const id = React.useId();
  const triggerClip = () => {
    const p = panel.current.getBoundingClientRect(), t = trigger.current.getBoundingClientRect();
    const l = Math.max(0, t.left - p.left), r = Math.max(0, p.right - t.right);
    return at?.below ? `inset(0px ${r}px calc(100% - 2px) ${l}px round 6px)` : `inset(calc(100% - 2px) ${r}px 0px ${l}px round 6px)`;
  };
  const shut = useCallback(() => {
    const el = panel.current;
    if (!el || reduced()) { setAt(null); return; }
    el.animate({ clipPath: [getComputedStyle(el).clipPath === "none" ? "inset(0px round 10px)" : getComputedStyle(el).clipPath, triggerClip()], opacity: [1, 0.6] },
      { ...spring(SPRING.popClose), fill: "forwards" }).finished.then(() => setAt(null));
  }, [at]);
  useLayoutEffect(() => {
    if (!at || !panel.current || reduced()) return;
    panel.current.animate({ clipPath: [triggerClip(), "inset(0px round 10px)"], opacity: [0.6, 1] }, spring(SPRING.popOpen));
  }, [at]);
  const place = () => {
    const r = trigger.current.getBoundingClientRect();
    const w = Math.min(288 + 34, innerWidth - 24);
    const left = Math.max(12, Math.min(r.left, innerWidth - w - 12)) + scrollX;
    const below = innerHeight - r.bottom > 180 || r.top < 180;
    setAt({ left, top: below ? r.bottom + 8 + scrollY : r.top - 8 + scrollY, below });
  };
  const toggle = (e) => {
    children.props.onClick?.(e);
    if (at) { shut(); return; }
    closeOpenPop?.();
    closeOpenPop = shut;
    place();
  };
  useEffect(() => {
    if (!at) return;
    closeOpenPop = shut;
    const away = (e) => { if (!trigger.current?.contains(e.target)) shut(); };
    const esc = (e) => { if (e.key === "Escape") shut(); };
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("keydown", esc);
    addEventListener("resize", shut);
    return () => { document.removeEventListener("pointerdown", away, true); document.removeEventListener("keydown", esc); removeEventListener("resize", shut); if (closeOpenPop === shut) closeOpenPop = null; };
  }, [at, shut]);
  const btn = React.cloneElement(children, {
    ref: trigger, onClick: toggle, "aria-expanded": !!at, "aria-controls": at ? id : undefined,
    className: (children.props.className || "") + (at ? " is-open" : ""),
  });
  return html`<${React.Fragment}>${btn}${at && ReactDOM.createPortal(html`<div className="term-popover" id=${id} role="tooltip"
    style=${{ left: at.left + "px", top: at.top + "px", transform: at.below ? undefined : "translateY(-100%)" }}>
    <div className="pop-in" ref=${panel}>${title && html`<div className="pop-t">${title}</div>`}${content}</div>
  </div>`, document.body)}<//>`;
}

const Timeline = ({ items, className = "" }) => html`<ol className=${"tl" + (className ? " " + className : "")}>
  ${items.map((x) => html`<li key=${x.key} className=${"tl-item" + (x.className ? " " + x.className : "")}>
    <span className="tl-dot" aria-hidden="true" style=${{ borderColor: x.color }}></span>
    <div className="tl-body">${x.children}</div>
  </li>`)}
</ol>`;

const FormCtx = React.createContext(null);
function useForm(initial) {
  const [values, setValues] = useState(initial);
  const store = useRef(values);
  const shown = useRef(new Map());
  const form = useMemo(() => ({
    get: (k) => store.current[k],
    set: (patch) => { store.current = { ...store.current, ...patch }; setValues(store.current); },
    show: (k) => shown.current.set(k, (shown.current.get(k) || 0) + 1),
    hide: (k) => shown.current.set(k, shown.current.get(k) - 1),
    submitted: () => Object.fromEntries(Object.entries(store.current).filter(([k]) => shown.current.get(k) > 0)),
  }), []);
  return [form, values];
}
function Form({ form, values, onFinish, onChange, className = "", children }) {
  const change = (name, v) => { form.set({ [name]: v }); onChange?.({ [name]: v }); };
  return html`<${FormCtx.Provider} value=${{ form, values, change }}>
    <form className=${"fm" + (className ? " " + className : "")} noValidate onSubmit=${(e) => { e.preventDefault(); onFinish(form.submitted()); }}>${children}</form>
  <//>`;
}
function Item({ name, label, extra, valuePropName = "value", noStyle, style, children }) {
  const f = useContext(FormCtx);
  const auto = React.useId();
  useEffect(() => { if (!name) return; f.form.show(name); return () => f.form.hide(name); }, [name]);
  let child = children;
  let id;
  if (name) {
    const one = React.Children.only(children);
    id = one.props.id || auto;
    child = React.cloneElement(one, {
      id, [valuePropName]: f.values[name],
      onChange: (e, ...rest) => {
        f.change(name, e && typeof e === "object" && "target" in e ? e.target[valuePropName] : e);
        one.props.onChange?.(e, ...rest);
      },
    });
  }
  if (noStyle) return child;
  return html`<div className="fm-item" style=${style}>
    ${label && html`<label className="fl fm-l" htmlFor=${id}>${label}</label>`}
    ${child}
    ${extra && html`<div className="fm-extra">${extra}</div>`}
  </div>`;
}
