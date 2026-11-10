// ---------------------------------------------------------------------------
// 表单
// ---------------------------------------------------------------------------
const SHICHEN_RANGE = ["23–1 点", "1–3 点", "3–5 点", "5–7 点", "7–9 点", "9–11 点",
  "11–13 点", "13–15 点", "15–17 点", "17–19 点", "19–21 点", "21–23 点"];
const SHICHEN_OPTIONS = [...ZHI].map((z, i) => ({ value: z, label: `${z}时（${SHICHEN_RANGE[i]}）` }));
// 出生地数据：省 → 市 → 区县（engine/regions.js）。数据源没有台湾，用原来的城市表补上。
const GEO = REGIONS.filter((p) => p.cities.length)
  .concat([{ name: "台湾省", cities: CITIES.filter((c) => c.province === "台湾").map((c) => ({ name: c.name + "市", lon: c.lon, d: [] })) }]);
const shortProv = (n) => n.replace(/(壮族|回族|维吾尔)?自治区$|特别行政区$|省$|市$/, "");
// 一个出生地：{ province, city, dist, name, lon }；name 是报告和选择行里显示的名字
function makePlace(prov, city, dist) {
  const d = dist && dist.name !== city.name ? dist : null;
  const name = (city.name === prov.name ? "" : city.name) + (d ? (city.name === prov.name ? "" : " ") + d.name : "");
  return { province: prov.name, city: city.name, dist: d ? d.name : null, name: name || prov.name, lon: d ? d.lon : city.lon };
}
// 搜索用的出生地。全国区县有三千多条，而且旧写法每加一条都要回头把整表再扫一遍。
// 打开页面时先不算，第一次在出生地里打字再整理，免得表单还没出来就卡住
let placeIndex = null;
function allPlaces() {
  if (placeIndex) return placeIndex;
  const seen = new Set();
  const out = [];
  for (const p of GEO) for (const c of p.cities) {
    for (const x of [makePlace(p, c, null), ...c.d.map(([n, lon]) => makePlace(p, c, { name: n, lon }))]) {
      const k = x.province + "\0" + x.name;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(x);
    }
  }
  placeIndex = out;
  return out;
}
const defaultPlace = () => {
  const p = GEO.find((g) => g.name === "浙江省"), c = p.cities.find((x) => x.name === "杭州市"), d = c.d.find((x) => x[0] === "西湖区");
  return makePlace(p, c, { name: d[0], lon: d[1] });
};
const pad2 = (n) => String(n).padStart(2, "0");
const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

// 时区：-12 ~ +14，滚轮里每一项的说明
const TZ_HINT = { 8: "中国 · 北京时间", 9: "日本 · 韩国", 7: "泰国 · 越南", 5.5: "印度", 5.75: "尼泊尔", 3.5: "伊朗", 4.5: "阿富汗",
  6.5: "缅甸", 9.5: "澳大利亚中部", "-3.5": "加拿大纽芬兰", 0: "英国（冬令）", 1: "中欧", "-5": "美东", "-8": "美西", 10: "澳大利亚东部", 12: "新西兰" };
// 整点时区之外，补上常见的半点、45 分时区（印度、伊朗、尼泊尔、澳洲中部等），否则这些地方选不到
const TZ_LIST = [...Array.from({ length: 27 }, (_, i) => i - 12), -3.5, 3.5, 4.5, 5.5, 5.75, 6.5, 9.5, 10.5].sort((a, b) => a - b);
const tzLabel = (z) => {
  const a = Math.abs(z), h = Math.floor(a), m = Math.round((a - h) * 60);
  return `${z >= 0 ? "东" : "西"}${h}${m ? ":" + pad2(m) : ""}区`;
};
const tzFull = (z) => `[${tzLabel(z).replace("区", "")}] ${TZ_HINT[z] || ""}`.trim();

const INITIAL = {
  calendar: "solar", date: { year: 1996, month: 7, day: 20 }, leap: false,
  timeMode: "shichen", clock: dayjs("17:30", "HH:mm"), shichen: "酉", sex: "女", city: defaultPlace(), abroad: false, tz: 8, dst: null,
};

function toInput(v) {
  let time = null;
  if (v.timeMode === "clock") time = { hour: v.clock.hour(), minute: v.clock.minute(), second: v.clock.second() };
  else if (v.timeMode === "shichen") time = { shichen: v.shichen };
  const { year, month, day } = v.date;
  if (v.calendar === "solar" && day > daysIn(year, month)) throw new Error(`${year} 年 ${month} 月只有 ${daysIn(year, month)} 天，换一天再排`);
  // 没勾“海外出生”一律按北京时间算
  const tz = v.abroad ? v.tz ?? 8 : 8;
  // 东 8 区没确认过夏令时，就让引擎按中国夏令时表自动判断；其他时区没选就当没有
  const dst = tz === 8 && v.dst == null ? undefined : Boolean(v.dst);
  return { calendar: v.calendar, year, month, day, leap: v.leap, time, sex: v.sex, city: v.city || null, tz, dst };
}

// ---------------------------------------------------------------------------
// 滚轮选择：选择行 + 弹层（取消 / 完成）。手机从底部升起，电脑在屏幕中间。
// 滚轮本身两边一样：五行走在一段弧上，中间一项垫一块圆角底。
// ---------------------------------------------------------------------------
const ITEM_H = 40;
const WHEEL_STEP = 22.5; // 看得见 5 行时，每一行转 22.5°，再多行弧就会更平
const WHEEL_R = ITEM_H / (WHEEL_STEP * Math.PI / 180);
let wheelSeq = 0;
const mod = (v, n) => ((v % n) + n) % n;
const wheelEase = (() => {
  const x1 = .4, y1 = 0, x2 = .2, y2 = 1;
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t) => ((ax * t + bx) * t + cx) * t;
  const sy = (t) => ((ay * t + by) * t + cy) * t;
  const dx = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    let t = x;
    for (let i = 0; i < 6; i++) {
      const d = dx(t);
      if (Math.abs(d) < 1e-4) break;
      t -= (sx(t) - x) / d;
    }
    return sy(Math.max(0, Math.min(1, t)));
  };
})();

// 月、日、时、分、时辰传 loop：1 的上面就是最后一项，子时的上面是亥时。
// 年、时区、省市区不传，滚到头就停。选中的仍是 0 到 n-1，外面的算法不用改。
function Wheel({ items, index, onChange, label, flex = 1, loop = false }) {
  const el = useRef(null);
  const off = useRef(index);
  const goal = useRef(index);
  const live = useRef({});
  const sent = useRef(index);
  const anim = useRef(0);
  const drag = useRef(null);
  const moved = useRef(false);
  const boxId = useRef("");
  const [, paint] = useState(0);
  if (!boxId.current) boxId.current = "lun" + (++wheelSeq);
  const n = items.length;
  const loopOn = loop && n > 1;
  live.current = { n, onChange, loopOn };
  const logicalOf = (v) => {
    const s = live.current;
    if (!s.n) return 0;
    const i = Math.round(v);
    return s.loopOn ? mod(i, s.n) : clamp(i, 0, s.n - 1);
  };
  const tell = (i) => {
    if (i === sent.current) return;
    sent.current = i;
    live.current.onChange(i);
  };
  const go = (to) => {
    const s = live.current;
    if (!s.n) return;
    const dest = s.loopOn ? to : clamp(to, 0, s.n - 1);
    goal.current = dest;
    cancelAnimationFrame(anim.current);
    const from = off.current;
    const dist = dest - from;
    const land = () => { off.current = dest; tell(logicalOf(dest)); paint((x) => x + 1); };
    if (Math.abs(dist) < 0.001 || matchMedia("(prefers-reduced-motion: reduce)").matches) return land();
    const t0 = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - t0) / 420);
      off.current = from + dist * wheelEase(t);
      tell(logicalOf(off.current));
      paint((x) => x + 1);
      if (t < 1) anim.current = requestAnimationFrame(step);
      else land();
    };
    anim.current = requestAnimationFrame(step);
  };
  const nudge = (dir) => {
    const s = live.current;
    if (!s.n) return;
    let next = Math.round(goal.current) + dir;
    if (!s.loopOn) {
      next = clamp(next, 0, s.n - 1);
      if (next === Math.round(goal.current)) return;
    }
    go(next);
  };
  useEffect(() => {
    const w = el.current;
    if (!w) return;
    let acc = 0, idle = 0;
    const onWheel = (e) => {
      e.preventDefault();
      clearTimeout(idle);
      idle = setTimeout(() => { acc = 0; }, 160);
      const dy = e.deltaMode === 0 ? e.deltaY : Math.sign(e.deltaY) * 60;
      acc += dy;
      if (Math.abs(acc) < 40) return;
      const dir = Math.sign(acc);
      acc = 0;
      nudge(dir);
    };
    const onDown = (e) => {
      if (e.button !== 0) return;
      cancelAnimationFrame(anim.current);
      drag.current = { y: e.clientY, off: off.current, t: performance.now(), pid: e.pointerId };
      moved.current = false;
      w.classList.add("dragging");
      try { w.setPointerCapture(e.pointerId); } catch (_) {}
    };
    const onMove = (e) => {
      const d = drag.current;
      if (!d || e.pointerId !== d.pid) return;
      const dy = e.clientY - d.y;
      if (Math.abs(dy) > 4) moved.current = true;
      const s = live.current;
      let next = d.off - dy / ITEM_H;
      if (!s.loopOn) next = clamp(next, 0, Math.max(0, s.n - 1));
      off.current = next;
      goal.current = next;
      tell(logicalOf(next));
      paint((x) => x + 1);
    };
    const onUp = (e) => {
      const d = drag.current;
      if (!d || e.pointerId !== d.pid) return;
      drag.current = null;
      w.classList.remove("dragging");
      const dt = Math.max(16, performance.now() - d.t);
      const coast = moved.current ? clamp(-(e.clientY - d.y) / dt * 0.45, -6, 6) : 0;
      const s = live.current;
      let dest = Math.round(off.current + coast);
      if (!s.loopOn) dest = clamp(dest, 0, Math.max(0, s.n - 1));
      go(dest);
      setTimeout(() => { moved.current = false; }, 0);
    };
    const onClick = (e) => {
      const item = e.target.closest(".wheel-item");
      if (!item || moved.current) return;
      go(Number(item.dataset.k));
    };
    const onKey = (e) => {
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      e.preventDefault();
      nudge(e.key === "ArrowDown" ? 1 : -1);
    };
    w.addEventListener("wheel", onWheel, { passive: false });
    w.addEventListener("pointerdown", onDown);
    w.addEventListener("pointermove", onMove);
    w.addEventListener("pointerup", onUp);
    w.addEventListener("pointercancel", onUp);
    w.addEventListener("click", onClick);
    w.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(anim.current);
      clearTimeout(idle);
      w.removeEventListener("wheel", onWheel);
      w.removeEventListener("pointerdown", onDown);
      w.removeEventListener("pointermove", onMove);
      w.removeEventListener("pointerup", onUp);
      w.removeEventListener("pointercancel", onUp);
      w.removeEventListener("click", onClick);
      w.removeEventListener("keydown", onKey);
    };
  }, []);
  const o = off.current;
  const at = logicalOf(o);
  const base = Math.round(o);
  const cells = [];
  for (let k = base - 4; k <= base + 4; k++) {
    if (!loopOn && (k < 0 || k >= n)) continue;
    const i = loopOn ? mod(k, n) : k;
    cells.push({ k, i, ang: (k - o) * WHEEL_STEP, on: k === base });
  }
  return html`<div className="wheel" style=${{ flex }} ref=${el} role="listbox" aria-label=${label} tabIndex=${0} aria-activedescendant=${boxId.current + "-" + at}>
    <i className="wheel-hl" aria-hidden="true"></i>
    <div className="wheel-stage">
      ${cells.map((c) => html`<div key=${c.k} className=${"wheel-item" + (c.on ? " on" : "")} data-k=${c.k}
        role="option" id=${c.on ? boxId.current + "-" + c.i : undefined} aria-selected=${c.on}
        style=${{ transform: `rotateX(${-c.ang}deg) translateZ(${WHEEL_R}px)` }}>${items[c.i]}</div>`)}
    </div>
  </div>`;
}

// 不传 onDone 时只有一个“关闭”（比如存图片的弹层，没有要确认的东西）
function Sheet({ title, onCancel, onDone, doneDisabled, cancelText = "取消", children }) {
  // 关闭时先播放下滑淡出，播完再真正关（取消 / 完成都一样）；系统开了“减少动态效果”就直接关
  const [leaving, setLeaving] = useState(null);
  const leave = (fn) => {
    if (leaving) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return fn();
    setLeaving(() => fn);
    setTimeout(fn, 180); // 和下滑动画一样长（.sheet-mask.leaving）
  };
  const cancel = () => leave(onCancel);
  useEffect(() => {
    const f = (e) => e.key === "Escape" && cancel();
    addEventListener("keydown", f);
    // 弹层打开时锁住后面的页面，手机上滑动遮罩不会把底下的报告带着滚
    const root = document.documentElement, prev = root.style.overflow;
    root.style.overflow = "hidden";
    return () => { removeEventListener("keydown", f); root.style.overflow = prev; };
  }, []);
  // 挂到 body 上：侧栏是 sticky，自己会形成一层叠放层，弹窗留在里面会被正文里带定位的元素盖住
  return ReactDOM.createPortal(html`<div className=${"sheet-mask" + (leaving ? " leaving" : "")} onClick=${(e) => e.target === e.currentTarget && cancel()}>
    <div className="sheet" role="dialog" aria-modal="true" aria-label=${title}>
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

function PickRow({ display, sub, placeholder, onClick, label }) {
  return html`<button type="button" className="pick-row" onClick=${onClick} aria-label=${label}>
    <span>${display ? html`<span>${display}</span>` : html`<span className="ph">${placeholder}</span>`}${sub && html`<span className="pick-sub">${sub}</span>`}</span>
    <span className="chev" aria-hidden="true">›</span>
  </button>`;
}

// 出生日期：年 / 月 / 日 三列滚轮
const DATE_DEFAULT = { year: 1995, month: 1, day: 1 };
function DateField({ value, onChange, lunar }) {
  const [open, setOpen] = useState(false);
  const [d, setD] = useState(value || DATE_DEFAULT);
  const years = Array.from({ length: 199 }, (_, i) => 1901 + i);
  const dim = lunar ? 30 : daysIn(d.year, d.month);
  const day = Math.min(d.day, dim);
  const show = () => { setD(value || DATE_DEFAULT); setOpen(true); };
  const text = value && `${value.year} 年 ${value.month} 月 ${value.day} 日`;
  return html`<${React.Fragment}>
    <${PickRow} display=${text} placeholder="选择出生日期" onClick=${show} label="出生日期" />
    ${open && html`<${Sheet} title=${lunar ? "农历出生日期" : "公历出生日期"} onCancel=${() => setOpen(false)} onDone=${() => { onChange({ ...d, day }); setOpen(false); }}>
      <div className="wheels">
        <${Wheel} label="年" items=${years.map((y) => y + " 年")} index=${d.year - 1901} onChange=${(i) => setD((p) => ({ ...p, year: 1901 + i }))} />
        <${Wheel} loop label="月" items=${Array.from({ length: 12 }, (_, i) => `${i + 1} 月`)} index=${d.month - 1} onChange=${(i) => setD((p) => ({ ...p, month: i + 1 }))} />
        <${Wheel} loop key=${"d" + dim} label="日" items=${Array.from({ length: dim }, (_, i) => `${i + 1} 日`)} index=${day - 1} onChange=${(i) => setD((p) => ({ ...p, day: i + 1 }))} />
      </div>
    <//>`}
  <//>`;
}

// 出生钟点：时 / 分两列。秒可以不填，一律按 00 算
function TimeField({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [t, setT] = useState({ h: 12, m: 0 });
  const show = () => { setT(value ? { h: value.hour(), m: value.minute() } : { h: 12, m: 0 }); setOpen(true); };
  return html`<${React.Fragment}>
    <${PickRow} display=${value && value.format("HH:mm")} placeholder="选择几点几分" onClick=${show} label="出生时间" />
    ${open && html`<${Sheet} title="出生时间" onCancel=${() => setOpen(false)} onDone=${() => { onChange(dayjs(`${pad2(t.h)}:${pad2(t.m)}:00`, "HH:mm:ss")); setOpen(false); }}>
      <div className="wheels">
        <${Wheel} loop label="时" items=${Array.from({ length: 24 }, (_, i) => pad2(i) + " 时")} index=${t.h} onChange=${(i) => setT((p) => ({ ...p, h: i }))} />
        <${Wheel} loop label="分" items=${Array.from({ length: 60 }, (_, i) => pad2(i) + " 分")} index=${t.m} onChange=${(i) => setT((p) => ({ ...p, m: i }))} />
      </div>
      <p className="sheet-note">秒可以不填，按 00 算。</p>
    <//>`}
  <//>`;
}

// 时辰：和日期、钟点同一套弧面滚轮。子时的上面是亥时。
function ShichenField({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [z, setZ] = useState(value || "午");
  const items = SHICHEN_OPTIONS.map((o) => o.label);
  const show = () => { setZ(value || "午"); setOpen(true); };
  const picked = SHICHEN_OPTIONS.find((o) => o.value === value);
  return html`<${React.Fragment}>
    <${PickRow} display=${picked && picked.label} placeholder="选一个时辰" onClick=${show} label="出生时辰" />
    ${open && html`<${Sheet} title="出生时辰" onCancel=${() => setOpen(false)} onDone=${() => { onChange(z); setOpen(false); }}>
      <div className="wheels">
        <${Wheel} loop label="时辰" items=${items} index=${Math.max(0, [...ZHI].indexOf(z))} onChange=${(i) => setZ([...ZHI][i])} />
      </div>
    <//>`}
  <//>`;
}

// 夏令时：用户没点过（value 为空）就显示建议值
function DstField({ value, onChange, suggest }) {
  const on = value === null || value === undefined ? suggest : Boolean(value);
  return html`<${Segmented} block value=${on ? "yes" : "no"} onChange=${(v) => onChange(v === "yes")}
    options=${[{ label: "没有拨快", value: "no" }, { label: "拨快了 1 小时", value: "yes" }]} />`;
}

// 时区：一列滚轮，东 / 西区
function TzField({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [z, setZ] = useState(8);
  const items = TZ_LIST.map((x) => `${tzLabel(x)}${TZ_HINT[x] ? " · " + TZ_HINT[x] : ""}`);
  return html`<${React.Fragment}>
    <${PickRow} display=${tzFull(value ?? 8)} onClick=${() => { setZ(value ?? 8); setOpen(true); }} label="出生地时区" />
    ${open && html`<${Sheet} title="出生地所在时区" onCancel=${() => setOpen(false)} onDone=${() => { onChange(z); setOpen(false); }}>
      <div className="wheels"><${Wheel} label="时区" items=${items} index=${Math.max(0, TZ_LIST.indexOf(z))} onChange=${(i) => setZ(TZ_LIST[i])} /></div>
      <p className="sheet-note">时区看的是出生那天当地的法定标准时间。中国全境都是东 8 区（北京时间）。</p>
    <//>`}
  <//>`;
}

// 出生地：省 / 市 两列滚轮 + 搜索 + 自定义经度
function PlaceField({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState("wheel"); // wheel | custom
  const [q, setQ] = useState("");
  const [pi, setPi] = useState(0);
  const [ci, setCi] = useState(0);
  const [di, setDi] = useState(0);
  const [custom, setCustom] = useState({ name: "", lon: null });
  const hits = useMemo(() => {
    const s = q.trim();
    return s ? allPlaces().filter((x) => x.name.includes(s) || x.province.includes(s)).slice(0, 60) : [];
  }, [q]);
  const isCustom = value && value.province === "自定义";
  const show = () => {
    let p = 0, c = 0, d = 0;
    if (value && !isCustom) {
      p = Math.max(0, GEO.findIndex((g) => g.name === value.province));
      c = Math.max(0, GEO[p].cities.findIndex((x) => x.name === value.city));
      d = GEO[p].cities[c].d.findIndex((x) => x[0] === value.dist) + 1; // 第 0 项是“全市”
      d = Math.max(0, d);
    }
    setPi(p); setCi(c); setDi(d);
    setQ(""); setMode("wheel"); setCustom({ name: isCustom ? value.name : "", lon: isCustom ? value.lon : null });
    setOpen(true);
  };
  const pick = (c) => { onChange(c); setOpen(false); };
  const prov = GEO[pi], cities = prov.cities, city = cities[Math.min(ci, cities.length - 1)];
  const distItems = ["全市", ...city.d.map((x) => x[0])];
  const customOk = custom.name.trim() && custom.lon !== null && Math.abs(custom.lon) <= 180;
  const done = () => {
    if (mode === "custom") return pick({ province: "自定义", name: custom.name.trim(), lon: custom.lon });
    const d = di > 0 && city.d[di - 1] ? { name: city.d[di - 1][0], lon: city.d[di - 1][1] } : null;
    pick(makePlace(prov, city, d));
  };
  const sub = value && (isCustom ? `手动填写 · 经度 ${value.lon}°` : `${shortProv(value.province)} · 东经 ${value.lon}°`);
  return html`<${React.Fragment}>
    <${PickRow} display=${value && value.name} sub=${sub} placeholder="选择出生地" onClick=${show} label="出生地" />
    ${open && html`<${Sheet} title="出生地" onCancel=${() => setOpen(false)} onDone=${done} doneDisabled=${mode === "custom" ? !customOk : q.trim() !== "" }>
      ${mode === "wheel" ? html`<${React.Fragment}>
        <div className="sheet-tools">
          <${Input} allowClear prefix="🔍" placeholder="搜索地名，如 西湖区、番禺、乌鲁木齐" value=${q} onChange=${(e) => setQ(e.target.value)} aria-label="搜索出生地" />
          <${Button} onClick=${() => setMode("custom")}>手动填经度<//>
        </div>
        ${q.trim() ? html`
          <div className="hit-list">
            ${hits.length ? hits.map((c) => html`<button type="button" className="hit" key=${c.province + c.name} onClick=${() => pick(c)}><span>${c.name}</span><small>${shortProv(c.province)}</small></button>`)
              : html`<p className="sheet-note">没有搜到“${q.trim()}”。换个叫法试试，或者点“手动填经度”（海外出生也用这个）。</p>`}
          </div>` : html`<${React.Fragment}>
          <div className="wheels">
            <${Wheel} label="省" flex=${0.9} items=${GEO.map((g) => shortProv(g.name))} index=${pi} onChange=${(i) => { setPi(i); setCi(0); setDi(0); }} />
            <${Wheel} key=${"c" + pi} label="市" items=${cities.map((c) => c.name)} index=${ci} onChange=${(i) => { setCi(i); setDi(0); }} />
            <${Wheel} key=${"d" + pi + "-" + ci} label="区县" flex=${1.1} items=${distItems} index=${di} onChange=${setDi} />
          </div>
          <p className="sheet-note">经度取的是该区县政府所在地，选“全市”就按市政府所在地算。</p><//>`}
      <//>` : html`<${React.Fragment}>
        <div className="custom-grid">
          <label>地点名称<${Input} placeholder="如 纽约" value=${custom.name} onChange=${(e) => setCustom({ ...custom, name: e.target.value })} /></label>
          <label>经度（东经填正数，西经填负数）<${InputNumber} style=${{ width: "100%" }} min=${-180} max=${180} step=${0.1} placeholder="如 -74" value=${custom.lon} onChange=${(n) => setCustom({ ...custom, lon: n })} /></label>
          <${Button} type="link" style=${{ justifySelf: "start", padding: 0 }} onClick=${() => setMode("wheel")}>← 回到列表<//>
        </div>
        <p className="sheet-note">经度在中国以外时，会自动勾上“海外出生”，之后再选当地时区。</p><//>`}
    <//>`}
  <//>`;
}

// 性别：两个选项都不预选，必须自己点（填别人的出生信息时，不能替对方默认一个）
function ChipPick({ value, onChange, options, label }) {
  return html`<div className="cf-chips" role="group" aria-label=${label}>
    ${options.map((o) => html`<button type="button" key=${o.value} className="cf-chip" aria-pressed=${value === o.value} onClick=${() => onChange(o.value)}>${o.label}</button>`)}
  </div>`;
}
const SexField = (props) => html`<${ChipPick} ...${props} label="性别" options=${[{ label: "女", value: "女" }, { label: "男", value: "男" }]} />`;
// ta：填的是另一个人（合盘）。空白表单也用这份。日期、性别、出生地、时辰都不预填。
// 时间默认「不知道」：若默认停在午时，没改这一项就会按中午排盘。
const TA_INITIAL = { calendar: "solar", leap: false, timeMode: "none", abroad: false, tz: 8, dst: null };
// 表单里几个会联动的值（日期、历法、时间方式、闰月、海外、时区）；没选时用默认值，只改取值的地方
function useBirthWatch(form) {
  const abroad = Boolean(Form.useWatch("abroad", form));
  const tzPicked = Form.useWatch("tz", form) ?? 8;
  return {
    calendar: Form.useWatch("calendar", form) || INITIAL.calendar,
    timeMode: Form.useWatch("timeMode", form) || "none",
    date: Form.useWatch("date", form) || INITIAL.date,
    clock: Form.useWatch("clock", form),
    leap: Form.useWatch("leap", form),
    abroad,
    tz: abroad ? tzPicked : 8,
  };
}

// 夏令时：东 8 区按中国 1986–1991 年夏令时表先帮用户选好，让用户核对；用户点过就以用户为准
// 农历生日要先换成公历，再查中国夏令时表；换不了（如农历没有这一天）就不建议
function useDstHint({ calendar, date, leap, clock, tz }) {
  const solarDate = useMemo(() => {
    if (calendar !== "lunar") return date;
    try { return lunarToSolar(date.year, date.month, date.day, Boolean(leap)); } catch { return null; }
  }, [calendar, date, leap]);
  const suggest = tz === 8 && clock && solarDate
    ? removeChinaDst({ ...solarDate, hour: clock.hour(), minute: clock.minute() }).dst : false;
  const hint = suggest ? "1986–1991 年夏令时，已选上" : "";
  return { suggest, hint };
}

// 某一项改了，要跟着改的别的项
function syncDependents(form, ch) {
  // 选了中国的城市，时区自动设成东 8 区
  if (ch.city && ch.city.province !== "自定义") form.setFieldValue("tz", 8);
  // 自定义地点的经度在中国以外（约东经 73°–135°），说明是海外出生，自动勾上，免得被当成北京时间
  if (ch.city && ch.city.province === "自定义" && (ch.city.lon < 73 || ch.city.lon > 135.5) && !form.getFieldValue("abroad")) {
    form.setFieldValue("abroad", true);
  }
  // 取消“海外出生”时，时区和夏令时回到北京时间的自动判断
  if (ch.abroad === false) form.setFieldsValue({ tz: 8, dst: null });
  // 国内出生改了日期或钟点，夏令时重新按中国的表判断，不沿用上一次的选择
  if (!form.getFieldValue("abroad") && (ch.date || ch.clock)) form.setFieldValue("dst", null);
}

// 排盘前检查：缺的一次说完（填的是别人时，措辞里带“TA 的”）
function checkBirth(v, ta) {
  const who = ta ? "TA 的" : "";
  const miss = [];
  if (!v.date) miss.push("出生日期");
  if ((v.timeMode === "clock" && !v.clock) || (v.timeMode === "shichen" && !v.shichen) || !v.timeMode) miss.push("出生时间");
  if (!v.sex) miss.push("性别");
  // 出生地只用来校正“知道几点”的真太阳时。只知道时辰或不知道时间，用不上。
  if (v.timeMode === "clock" && !v.city) miss.push("出生地");
  if (!miss.length) return;
  let msg = `还没选${who}${miss.join("、")}`;
  throw new Error(msg);
}

// 排出以后，侧栏收成一段一段。点不写进文字里：写进去再禁止折行，窄屏和电脑左侧栏会把整行撑破，按钮被切掉；折行时下一行还会以点开头。
function birthParts(raw) {
  const d = raw?.date;
  if (!d) return [];
  const date = `${d.year}年${d.month}月${d.day}日`;
  const time = raw.timeMode === "clock" && raw.clock?.format ? raw.clock.format("HH:mm")
    : raw.timeMode === "shichen" && raw.shichen ? `${raw.shichen}时` : "时间不详";
  let place = raw.city?.name || "";
  if (!raw.city?.dist && place.endsWith("市")) place = place.slice(0, -1);
  return [{ t: date }, raw.sex ? { t: raw.sex } : null, place ? { t: place, place: true } : null, { t: time }].filter(Boolean);
}

// 这台设备上排过自己的命盘，打开的第一眼就用它。不要先画出空白表单再补上：
// 空白那一帧会把首页山水挂出来，浏览器跟着把整张大图下载下来，结果马上又拆掉。
function restoredChart() {
  const raw = mineLoad();
  if (!raw) return null;
  try {
    checkBirth(raw, false);
    const input = toInput({ ...raw, dst: raw.dst === undefined ? null : raw.dst });
    return { input, raw, result: paiPan(input), sample: false, restored: true, name: raw.name };
  } catch { return null; }
}

const DstItem = ({ hint, suggest }) => html`
  <${Form.Item} label="夏令时" extra=${hint || undefined}>
    <${Form.Item} name="dst" noStyle><${DstField} suggest=${suggest} /><//>
  <//>`;

function DateBlock({ ta, calendar }) {
  return html`<${React.Fragment}>
    <div className="fl-row">
      <span className="fl">${ta ? "TA 的出生日期" : "出生日期"}</span>
      <${Form.Item} name="calendar" noStyle>
        <${ChipPick} options=${[{ label: "公历", value: "solar" }, { label: "农历", value: "lunar" }]} />
      <//>
    </div>
    <${Form.Item} style=${{ marginBottom: 18 }}>
      <${Form.Item} name="date" noStyle><${DateField} lunar=${calendar === "lunar"} /><//>
      ${calendar === "lunar" && html`
        <${Form.Item} name="leap" valuePropName="checked" noStyle><${Checkbox} style=${{ marginTop: 8 }}>闰月<//><//>`}
    <//>
  <//>`;
}

function TimeBlock({ ta, timeMode }) {
  return html`<${React.Fragment}>
    <${Form.Item} label=${ta ? "TA 的出生时间" : "出生时间"} style=${{ marginBottom: 6 }}>
      <${Form.Item} name="timeMode" noStyle>
        <${Segmented} block options=${[
          { label: "知道几点", value: "clock" }, { label: "只知道时辰", value: "shichen" }, { label: "不知道", value: "none" }]} />
      <//>
    <//>
    ${timeMode === "clock" && html`
      <${Form.Item} name="clock">
        <${TimeField} />
      <//>`}
    ${timeMode === "shichen" && html`
      <${Form.Item} name="shichen">
        <${ShichenField} />
      <//>`}
  <//>`;
}

function PlaceBlock({ ta, abroad, timeMode, dst }) {
  return html`<${React.Fragment}>
    <${Form.Item} name="city" label=${ta ? "TA 的出生地" : "出生地"}>
      <${PlaceField} />
    <//>
    <${Form.Item} name="abroad" valuePropName="checked" style=${{ marginTop: -8 }}>
      <${Checkbox}>海外出生<//>
    <//>
    ${abroad && html`<div className="abroad">
      <${Form.Item} name="tz" label="出生地时区">
        <${TzField} />
      <//>
      ${timeMode === "clock" && html`<${DstItem} ...${dst} />`}
    </div>`}
    ${!abroad && timeMode === "clock" && dst.suggest && html`<${DstItem} ...${dst} />`}
  <//>`;
}

const BirthForm = React.memo(function BirthForm({ onResult, ta = false, onCancel, submit }) {
  const [form] = Form.useForm();
  const [error, setError] = useState(null);
  const [initial] = useState(() => (ta ? TA_INITIAL : mineLoad() || TA_INITIAL));
  const watched = useBirthWatch(form);
  const dst = useDstHint(watched);

  const run = (v, sample = false, restored = false) => {
    setError(null);
    try {
      checkBirth(v, ta);
      const input = toInput({ ...v, dst: v.dst === undefined ? null : v.dst });
      onResult({ input, raw: v, result: paiPan(input), sample, restored, name: v.name });
    } catch (e) {
      setError(e.message);
    }
  };
  return html`
  <${Card} className="form-card">
    <${Form} form=${form} layout="vertical" initialValues=${initial} onFinish=${(v) => run(v)} onValuesChange=${(ch) => syncDependents(form, ch)} requiredMark=${false}>
      ${ta && html`<${Form.Item} name="name" label="TA 的称呼（可不填）">
        <${Input} maxLength=${10} placeholder="比如 小林，结果里会用这个称呼" />
      <//>`}
      <${DateBlock} ta=${ta} calendar=${watched.calendar} />
      <${TimeBlock} ta=${ta} timeMode=${watched.timeMode} />

      <div className="fl-row" style=${{ marginTop: 4, marginBottom: 20 }}>
        <span className="fl">${ta ? "TA 的性别" : "性别"}</span>
        <${Form.Item} name="sex" noStyle><${SexField} /><//>
      </div>

      ${watched.timeMode === "clock" && html`<${PlaceBlock} ta=${ta} abroad=${watched.abroad} timeMode=${watched.timeMode} dst=${dst} />`}

      <div className="submit-row">
        <${Button} color="primary" variant="filled" htmlType="submit" size="large" block=${!ta} aria-label=${submit || (ta ? "看我们的合盘" : "排出我的命盘")}>${submit || (ta ? "看我们的合盘" : "排出我的命盘")}<//>
        ${ta && onCancel && html`<${Button} size="large" onClick=${onCancel}>取消<//>`}
      </div>
      ${error && html`<${Alert} type="error" message=${error} showIcon style=${{ marginTop: 16 }} />`}
    <//>
  <//>`;
});

