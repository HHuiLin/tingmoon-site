// ---------------------------------------------------------------------------
// 输入框、数字框、勾选框、按钮、卡片、提示条。2026-11-21 起不用 Ant Design 的，换成这里的（换法和顺序见 README“换掉 Ant Design”）。
// 字号 16px（--fs-base）：小于 16px 的输入框在 iPhone 上一点就会把整页放大。
// 用法和原来的 Ant Design 一样（value / onChange 给事件、onPressEnter、allowClear、prefix），
// 所以 Form.Item 照样能把 value、onChange、checked 塞进来；出生信息表单最后一批再换。
// 样式在 src/styles/00-controls.css，字号、圆角、动效都从 assets/sheji.css 取。
// ---------------------------------------------------------------------------
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

// invalid：出错时（比如兑换码不对）框变朱色、左右晃一下。晃法照 beUI components/motion/input.tsx：0、-6、6、-4、4、-2、0 像素，时长用 --dur-unfold
function Field({ prefix, allowClear, onPressEnter, onKeyDown, className, style, invalid, ...rest }) {
  const ref = useRef(null);
  const box = useRef(null);
  useEffect(() => {
    if (!invalid || !box.current || reduced()) return;
    box.current.animate({ transform: [0, -6, 6, -4, 4, -2, 0].map((x) => `translateX(${x}px)`) }, { duration: cssMs("--dur-unfold") });
  }, [invalid]);
  // Form.Item 第一次塞进来的 value 可能是 undefined：当成空串，免得 React 报“从非受控变受控”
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

// 数字框：打字时只要是合法数字、在范围里就交出去；离开时超出范围的收到边上，打了一半的（“-”）退回上一个值。
// 用文字输入框加 inputMode，不用 type="number"：后者在有的浏览器里滚轮会改数字，也认不出“-”打到一半。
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

// 勾选框：原生 checkbox 留着给读屏和键盘，看得见的是旁边那个方框，勾是画出来的
function Check({ id, checked, onChange, disabled, children, style, className }) {
  return html`<label className=${"ck" + (disabled ? " is-off" : "") + (className ? " " + className : "")} style=${style}>
    <input id=${id} type="checkbox" className="ck-in" checked=${!!checked} disabled=${disabled} onChange=${onChange} />
    <span className="ck-box" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7"></path></svg></span>
    ${children && html`<span className="ck-t">${children}</span>`}
  </label>`;
}

// ---------------------------------------------------------------------------
// 按钮：全站只用这一个（原来付款弹窗用它，其他地方用 Ant Design 的，2026-11-21 合成一个）。
// 尺寸和按压手感照 BoardUI 的 Button（按下缩到 .98），颜色、圆角、字号从 assets/sheji.css 取：
//   variant：soft 浅底朱字（主要动作，全站的“主按钮”就是它，不用大块深色）；primary 实心朱底（只在付款那一步）；
//            secondary 卡片底加边线（一般动作）；ghost 朱字无底（次要动作）；link 像文字链接；danger 删除这类动作。
//   size：xs 24px（一行里的小选项）、small 32px、medium 36px、large 44px（每页的主要动作，手指好点）。block 占满一行。
// 没写 aria-label 时，用按钮上的字当名字。loading 时不能点，字前面转一个小圈。
// ---------------------------------------------------------------------------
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

// 卡片：浅色笺加一圈细线，里面留白 24px（手机上出生信息那张 16px，见 01-layout.css）
const Card = ({ className = "", children, ...rest }) => html`<div className=${"cd" + (className ? " " + className : "")} ...${rest}>${children}</div>`;

// 提示条：error 是出错（读屏会马上念），info 是说明。图标只是装饰
const NOTE_ICON = { error: "M10 6v5M10 14v.01", info: "M10 9v5M10 6v.01" };
function Note({ type = "info", children, style, className = "" }) {
  return html`<div className=${`nt nt-${type}${className ? " " + className : ""}`} role=${type === "error" ? "alert" : "status"} style=${style}>
    <svg className="nt-ico" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7.5"></circle><path d=${NOTE_ICON[type]}></path></svg>
    <span>${children}</span>
  </div>`;
}

// 小标记：像大运里的“现在”。用金色（--metal）的浅底，朱色留给标题
const Mark = ({ children }) => html`<span className="mk">${children}</span>`;

// 滑块和下划线的位置：量出选中那一格的左边和宽度，窗口变宽变窄时重量一次。选择器、页面标签、章节标签（SpringTabs）都用它。
// 第一次量好之前不加过渡，免得打开页面时滑块从左边滑过来。量不到宽度（藏着）时不动
function useSlide(ref, sel, dep) {
  const [box, setBox] = useState(null);
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // 弹窗刚打开时里面的东西可能还藏着、量不到宽度：每一帧再量一次，量到为止（最多一秒）
    let tries = 0, frame = 0;
    const place = () => {
      const b = el.querySelector(sel);
      if (b && !b.offsetWidth) { if (tries++ < 60) frame = requestAnimationFrame(place); return; }
      setBox(b ? { x: b.offsetLeft, w: b.offsetWidth } : null);
    };
    place();
    const ro = new ResizeObserver(() => { tries = 0; place(); });
    ro.observe(el);
    return () => { ro.disconnect(); cancelAnimationFrame(frame); };
  }, [dep]);
  useEffect(() => { if (box && !ready) requestAnimationFrame(() => setReady(true)); }, [box]);
  return [box, ready];
}
// 一排同类选项里用左右方向键换选中，焦点跟着走（读屏和键盘的习惯写法）
const arrowMove = (e, i, n, pick) => {
  const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!d) return;
  e.preventDefault();
  const j = (i + d + n) % n;
  pick(j);
  e.currentTarget.parentElement.querySelectorAll('[role="radio"], [role="tab"]')[j]?.focus();
};

// 选择器（几个选项选一个，原来是 Ant Design 的 Segmented）：浅纸色的槽里一块卡片色的滑块，点哪格滑到哪格。
// 在 Form.Item 里时，value、onChange（给选中的值）由表单塞进来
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

// 页面顶上的一排标签（原来是 Ant Design 的 Tabs）：每格一样宽，下面一条朱色细线滑到选中那格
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

// 动效时长从 sheji.css 读（"0.28s" 换成毫秒），JS 里的动画和样式表里的过渡用同一个数
const cssMs = (name) => { const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); return (v.endsWith("ms") ? parseFloat(v) : parseFloat(v) * 1000) || 0; };
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// 弹窗（原来是 Ant Design 的 Modal）：用浏览器自带的 dialog，焦点圈在弹窗里、Esc 关闭、背后的页面不能点，都由浏览器管。
// 动作照 beUI：电脑上照 components/motion/center-morph-modal.tsx，从正中间展开（裁剪框从 48% 收到 0，.43 秒），关的时候反着收回去；
// 手机上照 components/motion/bottom-sheet.tsx，从底部升起、往下落回去（.5 秒，drawer 曲线）。背后那层淡入淡出，时长跟着面板。
// 关掉后里面的内容销毁，下次打开是干净的。label 是读屏和代理读到的弹窗名字
function AcctDialog({ open, width = 460, onClose, label, children }) {
  const ref = useRef(null);
  // 里面的内容从打开那一刻起一直挂着，直到收起的动画播完才拆：关的时候要看得见它收回去
  const [shown, setShown] = useState(open);
  if (open && !shown) setShown(true);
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
      // 打开后光标进第一个输入框（只在电脑上：手机上键盘一下弹起来会挡住面板）；没有输入框时焦点落在弹窗本身
      const first = matchMedia("(hover: hover)").matches && d.querySelector("[data-first]");
      if (first) first.focus(); else d.focus({ preventScroll: true });
      if (reduced()) return;
      d.animate(frames, timing);
      veil(true);
    } else if (!open && d.open) {
      const end = () => { d.close(); setShown(false); };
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
    ${shown && html`<${React.Fragment}>
      <button type="button" className="acct-x" aria-label="关闭" onClick=${onClose}>关闭</button>
      ${children}
    <//>`}
  </dialog>`;
}
const cssEase = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "ease-out";

// 底部面板：手机从底部升起，600 起是屏幕中间的小窗。标题栏左边取消、右边完成。
// 不传 onDone 时只有一个“关闭”（比如存图片的弹层，没有要确认的东西）
function Sheet({ title, onCancel, onDone, doneDisabled, cancelText = "取消", children }) {
  // 关闭时先播放下滑淡出，播完再真正关（取消 / 完成都一样）；系统开了“减少动态效果”就直接关
  const [leaving, setLeaving] = useState(null);
  const leave = (fn) => {
    if (leaving) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return fn();
    setLeaving(() => fn);
    setTimeout(fn, cssMs("--dur-base")); // 和下滑动画一样长（.sheet-mask.leaving .sheet 用 --dur-base）
  };
  const cancel = () => leave(onCancel);
  const box = useRef(null);
  const done = useRef(null);
  done.current = onDone && !doneDisabled ? () => leave(onDone) : null;
  useEffect(() => {
    // Esc 取消；在滚轮上按回车等于点“完成”，不用鼠标也能选完
    const f = (e) => {
      if (e.key === "Escape") cancel();
      else if (e.key === "Enter" && done.current && e.target.closest?.(".wheel")) { e.preventDefault(); done.current(); }
    };
    addEventListener("keydown", f);
    // 弹层打开时锁住后面的页面，手机上滑动遮罩不会把底下的报告带着滚
    const root = document.documentElement, prev = root.style.overflow;
    root.style.overflow = "hidden";
    // 打开时焦点进面板（第一列滚轮或第一个输入框），键盘马上能用；关掉后回到打开它的那个按钮
    const opener = document.activeElement;
    const first = box.current?.querySelector(".wheel, input, select, textarea, button:not(.sheet-btn)");
    first?.focus({ preventScroll: true });
    return () => {
      removeEventListener("keydown", f); root.style.overflow = prev;
      if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
    };
  }, []);
  // Tab 只在面板里转，不跑到后面的页面上
  const trap = (e) => {
    if (e.key !== "Tab") return;
    const all = [...box.current.querySelectorAll("button:not([disabled]), [tabindex='0'], input, select, textarea, a[href]")].filter((x) => x.offsetParent !== null);
    if (!all.length) return;
    const i = all.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); all.at(-1).focus(); }
    else if (!e.shiftKey && i === all.length - 1) { e.preventDefault(); all[0].focus(); }
  };
  // 挂到 body 上：侧栏是 sticky，自己会形成一层叠放层，弹窗留在里面会被正文里带定位的元素盖住
  return ReactDOM.createPortal(html`<div className=${"sheet-mask" + (leaving ? " leaving" : "")} onClick=${(e) => e.target === e.currentTarget && cancel()}>
    <div className="sheet" role="dialog" aria-modal="true" aria-label=${title} ref=${box} onKeyDown=${trap}>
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

// 折叠，全站只有这一种：点整行展开、收起，箭头跟着转，高度走弹簧（35-motion.js 的 useFold，照 beUI Bouncy Accordion）。
// 按钮和内容用 aria-controls / aria-labelledby 连起来：读屏和代理点开前就知道它管哪一块，点开后能按名字找到这块内容。
// className 定样子：acc 是浅墨色小字一行（看依据，整行能点、高 44px），sa-row 是手风琴的一项，dy-fold 是大运的一段。
// heading 为真时按钮放在 h3 里；label 是读屏读的名字（标题里只有符号时用）；lead 是标题下面一直露着的一句（大运的白话）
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

// 点开的小解释（原来是 Ant Design 的 Popover）：术语、对比表里的小标记用它。
// 解释框贴在按钮下面（下面放不下就放上面），跟着页面滚；它只是读的，不接鼠标，盖住别的术语时直接点透过去。
// 同一时间只开一个；点别处、按 Esc 关掉。按钮上加 is-open，样式靠它变色。
// 动作照 beUI components/motion/popover.tsx：框从按钮那一截长出来、铺满（弹簧，开 .3 秒、收 .21 秒，回弹 .15），收起时缩回按钮那里。
// beUI 原版边上有一层“融化”的滤镜，和书页的安静不合，没有搬
let closeOpenPop = null;
function Pop({ title, content, children }) {
  const [at, setAt] = useState(null);
  const trigger = useRef(null);
  const panel = useRef(null);
  const id = React.useId();
  // 按钮那一截在框里的位置，换成裁剪框：从这一条长到整个框
  const stub = () => {
    const p = panel.current.getBoundingClientRect(), t = trigger.current.getBoundingClientRect();
    const l = Math.max(0, t.left - p.left), r = Math.max(0, p.right - t.right);
    return at?.below ? `inset(0px ${r}px calc(100% - 2px) ${l}px round 6px)` : `inset(calc(100% - 2px) ${r}px 0px ${l}px round 6px)`;
  };
  const shut = useCallback(() => {
    const el = panel.current;
    if (!el || reduced()) { setAt(null); return; }
    el.animate({ clipPath: [getComputedStyle(el).clipPath === "none" ? "inset(0px round 10px)" : getComputedStyle(el).clipPath, stub()], opacity: [1, 0.6] },
      { ...spring(SPRING.popClose), fill: "forwards" }).finished.then(() => setAt(null));
  }, [at]);
  useLayoutEffect(() => {
    if (!at || !panel.current || reduced()) return;
    panel.current.animate({ clipPath: [stub(), "inset(0px round 10px)"], opacity: [0.6, 1] }, spring(SPRING.popOpen));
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

// 时间线（原来是 Ant Design 的 Timeline，用在大运）：左边一列小圈连一条细线，最后一项不画线。
// items：[{ key, color（圈的颜色）, className, children }]
const Timeline = ({ items, className = "" }) => html`<ol className=${"tl" + (className ? " " + className : "")}>
  ${items.map((x) => html`<li key=${x.key} className=${"tl-item" + (x.className ? " " + x.className : "")}>
    <span className="tl-dot" aria-hidden="true" style=${{ borderColor: x.color }}></span>
    <div className="tl-body">${x.children}</div>
  </li>`)}
</ol>`;

// ---------------------------------------------------------------------------
// 表单（原来是 Ant Design 的 Form，用在出生信息）。只做这一张表要的几件事：
//   记住每一项的值；某一项改了，告诉 onChange（联动别的项用）；提交时只交出现在页面上有的那几项
//   （藏起来的项不算，比如选了“只知道时辰”，出生地就不交，和原来一样）。
// 用法：const [form, values] = useForm(初始值)；<Form form values onFinish onChange>，里面每一项 <Item name label>。
// Item 把 value、onChange（valuePropName 为 checked 时是 checked）塞给里面那一个控件；
// 控件 onChange 给事件就取 event.target 上的值，给值就直接用。noStyle 时不包标签和外框。
// ---------------------------------------------------------------------------
const FormCtx = React.createContext(null);
function useForm(initial) {
  const [values, setValues] = useState(initial); // initial 可以是函数，只在第一次算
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
