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
const PLACES = GEO.flatMap((p) => p.cities.flatMap((c) => [makePlace(p, c, null), ...c.d.map(([n, lon]) => makePlace(p, c, { name: n, lon }))]))
  .filter((x, i, a) => a.findIndex((y) => y.province === x.province && y.name === x.name) === i);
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
  timeMode: "clock", clock: dayjs("17:30", "HH:mm"), shichen: "酉", sex: "女", city: defaultPlace(), abroad: false, tz: 8, dst: null,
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
// 手机式滚轮选择：选择行 + 底部弹层（取消 / 完成）
// ---------------------------------------------------------------------------
const ITEM_H = 40;

function Wheel({ items, index, onChange, label, flex = 1 }) {
  const el = useRef(null);
  const timer = useRef(0);
  const dragged = useRef(false);
  const goal = useRef(null);
  const live = useRef({});
  live.current = { n: items.length, onChange };
  // 鼠标滚轮：一格 = 精确一项（不看系统滚多少像素）；触控板累计够了才走一项
  useEffect(() => {
    const w = el.current;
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
      const cur = goal.current ?? Math.round(w.scrollTop / ITEM_H);
      const next = clamp(cur + dir, 0, live.current.n - 1);
      if (next === cur) return;
      goal.current = next;
      w.scrollTo({ top: next * ITEM_H, behavior: "smooth" });
      live.current.onChange(next);
    };
    w.addEventListener("wheel", onWheel, { passive: false });
    return () => { w.removeEventListener("wheel", onWheel); clearTimeout(idle); };
  }, []);
  useEffect(() => { el.current.scrollTop = index * ITEM_H; return () => clearTimeout(timer.current); }, []);
  // 鼠标按住拖动 = 滚轮效果（触屏本来就能滑，这里只管鼠标）
  useEffect(() => {
    const w = el.current;
    let startY = 0, startTop = 0, down = false, moving = false;
    const onDown = (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      goal.current = null; down = true; moving = false; startY = e.clientY; startTop = w.scrollTop; dragged.current = false;
    };
    const onMove = (e) => {
      if (!down) return;
      const dy = e.clientY - startY;
      if (!moving) {
        if (Math.abs(dy) < 4) return;
        moving = true; dragged.current = true;
        w.classList.add("dragging");
        try { w.setPointerCapture(e.pointerId); } catch (_) {}
      }
      w.scrollTop = startTop - dy;
    };
    const onUp = () => {
      if (!down) return;
      down = false;
      if (moving) {
        w.classList.remove("dragging");
        const target = Math.round(w.scrollTop / ITEM_H) * ITEM_H;
        w.scrollTo({ top: target, behavior: "smooth" });
        setTimeout(() => { dragged.current = false; }, 0);
      }
    };
    w.addEventListener("pointerdown", onDown);
    w.addEventListener("pointermove", onMove);
    w.addEventListener("pointerup", onUp);
    w.addEventListener("pointercancel", onUp);
    return () => {
      w.removeEventListener("pointerdown", onDown);
      w.removeEventListener("pointermove", onMove);
      w.removeEventListener("pointerup", onUp);
      w.removeEventListener("pointercancel", onUp);
    };
  }, []);
  const onScroll = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      goal.current = null;
      const i = clamp(Math.round(el.current.scrollTop / ITEM_H), 0, items.length - 1);
      if (i !== index) onChange(i);
    }, 90);
  };
  const go = (i) => { el.current.scrollTo({ top: i * ITEM_H, behavior: "smooth" }); onChange(i); };
  return html`<div className="wheel" style=${{ flex }} ref=${el} onScroll=${onScroll} role="listbox" aria-label=${label}>
    ${items.map((t, i) => html`<div key=${i} className=${"wheel-item" + (i === index ? " on" : "")} role="option" aria-selected=${i === index} onClick=${() => { if (!dragged.current) go(i); }}>${t}</div>`)}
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
        <button type="button" className="sheet-btn" onClick=${cancel}>${cancelText}</button>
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
        <${Wheel} label="月" items=${Array.from({ length: 12 }, (_, i) => `${i + 1} 月`)} index=${d.month - 1} onChange=${(i) => setD((p) => ({ ...p, month: i + 1 }))} />
        <${Wheel} key=${"d" + dim} label="日" items=${Array.from({ length: dim }, (_, i) => `${i + 1} 日`)} index=${day - 1} onChange=${(i) => setD((p) => ({ ...p, day: i + 1 }))} />
      </div>
    <//>`}
  <//>`;
}

// 出生钟点：时 / 分 / 秒 三列滚轮。秒不知道就留 00，只在出生正好卡在节气交界那一分钟时才有用
function TimeField({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [t, setT] = useState({ h: 0, m: 0, s: 0 });
  const show = () => { setT(value ? { h: value.hour(), m: value.minute(), s: value.second() } : { h: 12, m: 0, s: 0 }); setOpen(true); };
  return html`<${React.Fragment}>
    <${PickRow} display=${value && value.format("HH:mm:ss")} placeholder="选择几点几分几秒" onClick=${show} label="出生时间" />
    ${open && html`<${Sheet} title="出生时间" onCancel=${() => setOpen(false)} onDone=${() => { onChange(dayjs(`${pad2(t.h)}:${pad2(t.m)}:${pad2(t.s)}`, "HH:mm:ss")); setOpen(false); }}>
      <div className="wheels">
        <${Wheel} label="时" items=${Array.from({ length: 24 }, (_, i) => pad2(i) + " 时")} index=${t.h} onChange=${(i) => setT((p) => ({ ...p, h: i }))} />
        <${Wheel} label="分" items=${Array.from({ length: 60 }, (_, i) => pad2(i) + " 分")} index=${t.m} onChange=${(i) => setT((p) => ({ ...p, m: i }))} />
        <${Wheel} label="秒" items=${Array.from({ length: 60 }, (_, i) => pad2(i) + " 秒")} index=${t.s} onChange=${(i) => setT((p) => ({ ...p, s: i }))} />
      </div>
      <p className="sheet-note">不知道几秒，就留 00。</p>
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
    return s ? PLACES.filter((x) => x.name.includes(s) || x.province.includes(s)).slice(0, 60) : [];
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
// ta：填的是另一个人（合盘）。信息填全才排：日期、性别、出生地都要选，不预设任何值，也不读写“我的命盘”
const TA_INITIAL = { calendar: "solar", leap: false, timeMode: "clock", shichen: "午", abroad: false, tz: 8, dst: null };
// 表单里几个会联动的值（日期、历法、时间方式、闰月、海外、时区）；没选时用默认值，只改取值的地方
function useBirthWatch(form) {
  const abroad = Boolean(Form.useWatch("abroad", form));
  const tzPicked = Form.useWatch("tz", form) ?? 8;
  return {
    calendar: Form.useWatch("calendar", form) || INITIAL.calendar,
    timeMode: Form.useWatch("timeMode", form) || INITIAL.timeMode,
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
  const hint = tz === 8
    ? (suggest ? "这一天中国在实行夏令时（1986–1991 年夏天），已帮你选好，核对一下" : "这一天中国没有实行夏令时，保持“没有拨快”就行")
    : "当地那天是否在夏令时，出生证或当地历史记录可以查到。不确定就保持“没有拨快”。";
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

// 排盘前检查：缺什么就说缺什么（填的是别人时，措辞里带“TA 的”）
function checkBirth(v, ta) {
  const who = ta ? "TA 的" : "";
  if (!v.date) throw new Error(`还没选${who}出生日期`);
  if (!v.sex) throw new Error(`还没选${who}性别`);
  if (v.timeMode === "clock" && !v.city) throw new Error(`还没选${who}出生地。不知道出生地，可以改选“只知道时辰”`);
}

// 打开页面：排过自己的命盘就直接显示自己的（要等账号状态读出来，免得先闪一下示例）；从没排过才排一个示例，让人知道会得到什么
function useShowMine(form, ta, run) {
  const acct = useContext(AcctCtx);
  const started = useRef(null);
  // 本机记着命盘就马上显示（退出登录时会清掉它），不等账号状态读回来；读回来后发现登录已失效，再收回
  useEffect(() => {
    if (ta || started.current) return;
    const mine = mineLoad();
    if (!mine) return;
    started.current = "mine";
    form.setFieldsValue(mine); run(mine, false, true);
  }, []);
  useEffect(() => {
    if (ta || !acct.ready) return;
    if (started.current === "mine") {
      if (acct.open && !acct.preview && !acct.user) { mineClear(); location.reload(); }
      return;
    }
    if (started.current) return;
    started.current = "sample";
  }, [acct.ready, acct.open, acct.preview, !!acct.user]);
}

const DstItem = ({ hint, suggest }) => html`
  <${Form.Item} label="夏令时" extra=${hint}>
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

const requireMsg = (msg) => [{ required: true, message: msg }];
function TimeBlock({ ta, timeMode }) {
  return html`<${React.Fragment}>
    <${Form.Item} label=${ta ? "TA 的出生时间" : "出生时间"} style=${{ marginBottom: 6 }}>
      <${Form.Item} name="timeMode" noStyle>
        <${Segmented} block options=${[
          { label: "知道几点", value: "clock" }, { label: "只知道时辰", value: "shichen" }, { label: "不知道", value: "none" }]} />
      <//>
    <//>
    ${timeMode === "clock" && html`
      <${Form.Item} name="clock" rules=${requireMsg("还没选出生时间。不记得几点几分，就选“只知道时辰”")} extra="按出生证上的时间填，精确到秒；不知道几秒就留 00">
        <${TimeField} />
      <//>`}
    ${timeMode === "shichen" && html`
      <${Form.Item} name="shichen" extra="只知道时辰，就没法按出生地校正时间">
        <${Select} options=${SHICHEN_OPTIONS} style=${{ width: 200 }} />
      <//>`}
    ${timeMode === "none" && html`<p className="cap" style=${{ marginBottom: 18 }}>不知道出生时间，只排年、月、日三柱</p>`}
  <//>`;
}

function PlaceBlock({ ta, abroad, timeMode, dst }) {
  return html`<${React.Fragment}>
    <${Form.Item} name="city" label=${ta ? "TA 的出生地" : "出生地"} extra="用来把钟表时间换成当地的太阳时间。列表里找不到，可以手动填经度。">
      <${PlaceField} />
    <//>
    <${Form.Item} name="abroad" valuePropName="checked" style=${{ marginTop: -8 }}>
      <${Checkbox}>海外出生<span className="cap">（勾上后选当地时区）</span><//>
    <//>
    ${abroad && html`<div className="abroad">
      <${Form.Item} name="tz" label="出生地时区" extra="按出生那天当地的法定时间选">
        <${TzField} />
      <//>
      ${timeMode === "clock" && html`<${DstItem} ...${dst} />`}
    </div>`}
    ${!abroad && timeMode === "clock" && dst.suggest && html`<${DstItem} ...${dst} />`}
  <//>`;
}

function BirthForm({ onResult, ta = false, onCancel }) {
  const [form] = Form.useForm();
  const [error, setError] = useState(null);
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
  useShowMine(form, ta, run);

  return html`
  <${Card} className="form-card">
    <${Form} form=${form} layout="vertical" initialValues=${TA_INITIAL} onFinish=${(v) => run(v)} onValuesChange=${(ch) => syncDependents(form, ch)} requiredMark=${false}>
      ${ta && html`<${Form.Item} name="name" label="TA 的称呼（可不填）">
        <${Input} maxLength=${10} placeholder="比如 小林，结果里会用这个称呼" />
      <//>`}
      <${DateBlock} ta=${ta} calendar=${watched.calendar} />
      <${TimeBlock} ta=${ta} timeMode=${watched.timeMode} />

      <div className="fl-row" style=${{ marginTop: 4, marginBottom: 20 }}>
        <span className="fl">${ta ? "TA 的性别" : "性别"}<small>用来定大运的方向</small></span>
        <${Form.Item} name="sex" noStyle><${SexField} /><//>
      </div>

      <${PlaceBlock} ta=${ta} abroad=${watched.abroad} timeMode=${watched.timeMode} dst=${dst} />

      <div className="submit-row">
        <${Button} color="primary" variant="filled" htmlType="submit" size="large" block=${!ta}>${ta ? "看我们的合盘" : "排出我的命盘"}<//>
        ${ta && onCancel && html`<${Button} size="large" onClick=${onCancel}>取消<//>`}
        <span className="cap">${ta ? "TA 的出生信息只在你的浏览器里计算，不上传；会记在这台设备上，下次打开还在。" : "排盘只在你的浏览器里计算，不上传你的出生信息。排过的命盘存在这台设备上，下次打开直接显示。"}</span>
      </div>
      ${error && html`<${Alert} type="error" message=${error} showIcon style=${{ marginTop: 16 }} />`}
    <//>
  <//>`;
}

