// ---------------------------------------------------------------------------
// 表单
// ---------------------------------------------------------------------------
const SHICHEN_RANGE = ["23–1 点", "1–3 点", "3–5 点", "5–7 点", "7–9 点", "9–11 点",
  "11–13 点", "13–15 点", "15–17 点", "17–19 点", "19–21 点", "21–23 点"];
const SHICHEN_OPTIONS = [...ZHI].map((z, i) => ({ value: z, label: `${z}时（${SHICHEN_RANGE[i]}）` }));
// 出生地数据：省 → 市 → 区县（engine/regions.js，第一次点出生地才下载，见 00-setup.js 的 loadRegions）。数据源没有台湾，用原来的城市表补上。
let GEO = null;
const geoOf = (regions) => regions.filter((p) => p.cities.length)
  .concat([{ name: "台湾省", cities: CITIES.filter((c) => c.province === "台湾").map((c) => ({ name: c.name + "市", lon: c.lon, d: [] })) }]);
// want 为真才去下载；下载好回表，没好回 null，失败回 false
function useGeo(want) {
  const [geo, setGeo] = useState(GEO);
  useEffect(() => {
    if (geo || !want) return;
    let stop = false;
    loadRegions().then((r) => { GEO = GEO || geoOf(r); if (!stop) setGeo(GEO); }).catch(() => { if (!stop) setGeo(false); });
    return () => { stop = true; };
  }, [want, geo === false]);
  return geo;
}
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
  if (!GEO) return [];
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
// 默认出生地：杭州西湖区。写死在这里，打开页面不用先下载省市区表（经度和 engine/regions.js 里的一样，test-page 在核对）
const defaultPlace = () => ({ province: "浙江省", city: "杭州市", dist: "西湖区", name: "杭州市 西湖区", lon: 120.15 });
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
  timeMode: "shichen", clock: clockOf(17, 30), shichen: "酉", sex: "女", city: defaultPlace(), abroad: false, tz: 8, dst: null,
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
// 滚轮停稳用 sheji.css 的 --ease-out（beUI EASE_OUT）：一点就动、慢慢停稳。requestAnimationFrame 里要自己算贝塞尔曲线
const bezier = (x1, y1, x2, y2) => {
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
};
let wheelEaseFn = null;
const wheelEase = (x) => {
  if (!wheelEaseFn) {
    const m = cssEase("--ease-out").match(/cubic-bezier\(([^)]+)\)/);
    const [a, b, c, d] = m ? m[1].split(",").map(Number) : [.16, 1, .3, 1];
    wheelEaseFn = bezier(a, b, c, d);
  }
  return wheelEaseFn(x);
};

// 月、日、时、分、时辰传 loop：1 的上面就是最后一项，子时的上面是亥时。
// 年、时区、省市区不传，滚到头就停。选中的仍是 0 到 n-1，外面的算法不用改。
// 三种操作都照顾到（2026-11-24）：
//   手指和鼠标：拖着转，松手按速度再滑一段，停在最近的一项。
//   触控板（Mac 两指滑）：滚动的距离直接跟手，系统的惯性也照收，停下来约 0.1 秒后再对齐到最近的一项；鼠标滚轮一格走一项。
//   键盘：上下箭头一项，Page Up / Page Down 五项，Home / End 到头尾，直接打数字跳过去（打 1995 就到 1995 年），
//         左右箭头换到旁边一列，回车等于点“完成”（在 Sheet 里）。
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
  live.current = { n, onChange, loopOn, items };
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
    // 一项以内的对齐、按一下键：短；拖了一大段再滑：长一点，看得出在减速
    const ms = Math.abs(dist) <= 1.01 ? cssMs("--dur-base") : cssMs("--dur-unfold");
    const t0 = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - t0) / ms);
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
  // 跳到第 i 项（0 到 n-1）。循环的列走最近的那一圈
  const jump = (i) => {
    const s = live.current;
    if (!s.n) return;
    const cur = Math.round(goal.current);
    if (!s.loopOn) return go(i);
    let d = mod(i - mod(cur, s.n), s.n);
    if (d > s.n / 2) d -= s.n;
    go(cur + d);
  };
  useEffect(() => {
    const w = el.current;
    if (!w) return;
    let idle = 0, typed = "", typedAt = 0;
    // 滚轮一格（Windows 鼠标、按行滚的浏览器）和触控板分开：一格是整数、一次 100 左右；触控板是一串小数、有惯性
    const isNotch = (e) => e.deltaMode !== 0 || (Number.isInteger(e.deltaY) && Math.abs(e.deltaY) >= 50 && e.deltaX === 0);
    const onWheel = (e) => {
      if (e.ctrlKey) return; // 触控板捏合是缩放页面，不拦
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; // 横着滑不管
      e.preventDefault();
      clearTimeout(idle);
      const s = live.current;
      if (isNotch(e)) {
        nudge(Math.sign(e.deltaY));
        return;
      }
      // 触控板：跟手转，停下来再对齐。和拖动一样，每 40 像素一项
      cancelAnimationFrame(anim.current);
      let next = off.current + e.deltaY / ITEM_H;
      if (!s.loopOn) next = clamp(next, 0, Math.max(0, s.n - 1));
      off.current = next;
      goal.current = next;
      tell(logicalOf(next));
      paint((x) => x + 1);
      idle = setTimeout(() => go(Math.round(off.current)), 100); // 0.1 秒没有新的滚动，就算停了（惯性也结束了）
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
      const s = live.current;
      if (e.altKey || e.ctrlKey || e.metaKey || !s.n) return;
      const k = e.key;
      if (k === "ArrowUp" || k === "ArrowDown") { e.preventDefault(); nudge(k === "ArrowDown" ? 1 : -1); return; }
      if (k === "PageUp" || k === "PageDown") {
        e.preventDefault();
        const cur = Math.round(goal.current) + (k === "PageDown" ? 5 : -5);
        go(s.loopOn ? cur : clamp(cur, 0, s.n - 1));
        return;
      }
      if (k === "Home" || k === "End") { e.preventDefault(); jump(k === "Home" ? 0 : s.n - 1); return; }
      // 左右箭头：换到同一个面板里旁边那一列
      if (k === "ArrowLeft" || k === "ArrowRight") {
        const all = [...(w.closest(".wheels")?.querySelectorAll(".wheel") || [])];
        const to = all[all.indexOf(w) + (k === "ArrowRight" ? 1 : -1)];
        if (to) { e.preventDefault(); to.focus(); }
        return;
      }
      // 直接打字跳到那一项：数字不看前面的 0（打 9 到 09 时），一秒内连着打算一个词
      if (k.length === 1 && /\S/.test(k)) {
        const now = performance.now();
        typed = (now - typedAt < 1000 ? typed : "") + k;
        typedAt = now;
        const norm = (t) => String(t).replace(/^0+(?=\d)/, "");
        const labels = s.items.map(norm);
        const i = labels.findIndex((t) => t.startsWith(typed));
        if (i >= 0) { e.preventDefault(); jump(i); }
      }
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


// onWarm：鼠标移上来、键盘停到这一行时，先把要用的数据下载着（出生地的省市区表）
function PickRow({ display, sub, placeholder, onClick, label, onWarm }) {
  return html`<button type="button" className="pick-row" onClick=${onClick} aria-label=${label} onPointerEnter=${onWarm} onFocus=${onWarm}>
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
    ${open && html`<${Sheet} title="出生时间" onCancel=${() => setOpen(false)} onDone=${() => { onChange(clockOf(t.h, t.m)); setOpen(false); }}>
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
  return html`<${Seg} block aria-label="出生时是不是夏令时" value=${on ? "yes" : "no"} onChange=${(v) => onChange(v === "yes")}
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
  const [want, setWant] = useState(false);
  const geo = useGeo(want);
  const placed = useRef(false); // 打开以后，表到了才按现在的出生地摆好三列
  const hits = useMemo(() => {
    const s = q.trim();
    return s && geo ? allPlaces().filter((x) => x.name.includes(s) || x.province.includes(s)).slice(0, 60) : [];
  }, [q, geo]);
  const isCustom = value && value.province === "自定义";
  const show = () => {
    setWant(true);
    placed.current = false;
    setQ(""); setMode("wheel"); setCustom({ name: isCustom ? value.name : "", lon: isCustom ? value.lon : null });
    setOpen(true);
  };
  if (open && geo && !placed.current) {
    placed.current = true;
    let p = 0, c = 0, d = 0;
    if (value && !isCustom) {
      p = Math.max(0, geo.findIndex((g) => g.name === value.province));
      c = Math.max(0, geo[p].cities.findIndex((x) => x.name === value.city));
      d = Math.max(0, geo[p].cities[c].d.findIndex((x) => x[0] === value.dist) + 1); // 第 0 项是“全市”
    }
    if (p !== pi) setPi(p);
    if (c !== ci) setCi(c);
    if (d !== di) setDi(d);
  }
  const pick = (c) => { onChange(c); setOpen(false); };
  const prov = geo ? geo[pi] : null, cities = prov ? prov.cities : [], city = cities[Math.min(ci, cities.length - 1)];
  const distItems = city ? ["全市", ...city.d.map((x) => x[0])] : [];
  const customOk = custom.name.trim() && custom.lon !== null && Math.abs(custom.lon) <= 180;
  const done = () => {
    if (mode === "custom") return pick({ province: "自定义", name: custom.name.trim(), lon: custom.lon });
    if (!city) return;
    const d = di > 0 && city.d[di - 1] ? { name: city.d[di - 1][0], lon: city.d[di - 1][1] } : null;
    pick(makePlace(prov, city, d));
  };
  const sub = value && (isCustom ? `手动填写 · 经度 ${value.lon}°` : `${shortProv(value.province)} · 东经 ${value.lon}°`);
  return html`<${React.Fragment}>
    <${PickRow} display=${value && value.name} sub=${sub} placeholder="选择出生地" onClick=${show} label="出生地" onWarm=${() => setWant(true)} />
    ${open && html`<${Sheet} title="出生地" onCancel=${() => setOpen(false)} onDone=${done} doneDisabled=${mode === "custom" ? !customOk : q.trim() !== "" || !geo}>
      ${mode === "wheel" ? html`<${React.Fragment}>
        <div className="sheet-tools">
          <${Field} allowClear prefix="🔍" placeholder="搜索地名，如 西湖区、番禺、乌鲁木齐" value=${q} onChange=${(e) => setQ(e.target.value)} aria-label="搜索出生地" />
          <${Bu} onClick=${() => setMode("custom")}>手动填经度<//>
        </div>
        ${geo === false ? html`<p className="sheet-note" role="alert">省市区列表没有加载出来，网络不太好。<${Bu} variant="link" onClick=${() => { setWant(false); setTimeout(() => setWant(true)); }}>再试一次<//>，或点“手动填经度”。</p>`
          : !geo ? html`<${Wait} />`
          : q.trim() ? html`
          <div className="hit-list">
            ${hits.length ? hits.map((c) => html`<button type="button" className="hit" key=${c.province + c.name} onClick=${() => pick(c)}><span>${c.name}</span><small>${shortProv(c.province)}</small></button>`)
              : html`<p className="sheet-note">没有搜到“${q.trim()}”。换个叫法，或点“手动填经度”。</p>`}
          </div>` : html`<${React.Fragment}>
          <div className="wheels">
            <${Wheel} label="省" flex=${0.9} items=${geo.map((g) => shortProv(g.name))} index=${pi} onChange=${(i) => { setPi(i); setCi(0); setDi(0); }} />
            <${Wheel} key=${"c" + pi} label="市" items=${cities.map((c) => c.name)} index=${ci} onChange=${(i) => { setCi(i); setDi(0); }} />
            <${Wheel} key=${"d" + pi + "-" + ci} label="区县" flex=${1.1} items=${distItems} index=${di} onChange=${setDi} />
          </div>
        <//>`}
      <//>` : html`<${React.Fragment}>
        <div className="custom-grid">
          <label>地点名称<${Field} placeholder="如 纽约" value=${custom.name} onChange=${(e) => setCustom({ ...custom, name: e.target.value })} /></label>
          <label>经度（东经填正数，西经填负数）<${NumberField} style=${{ width: "100%" }} min=${-180} max=${180} step=${0.1} placeholder="如 -74" value=${custom.lon} onChange=${(n) => setCustom({ ...custom, lon: n })} /></label>
          <${Bu} variant="link" style=${{ justifySelf: "start", padding: 0 }} onClick=${() => setMode("wheel")}>← 回到列表<//>
        </div>
      <//>`}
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
function useBirthWatch(v) {
  const abroad = Boolean(v.abroad);
  return {
    calendar: v.calendar || INITIAL.calendar,
    timeMode: v.timeMode || "none",
    date: v.date || INITIAL.date,
    clock: v.clock,
    leap: v.leap,
    abroad,
    tz: abroad ? v.tz ?? 8 : 8,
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
  if (ch.city && ch.city.province !== "自定义") form.set({ tz: 8 });
  // 自定义地点的经度在中国以外（约东经 73°–135°），说明是海外出生，自动勾上，免得被当成北京时间。
  // 时区先按经度每 15° 一区给一个接近的，用户在时区那一行再改；不这样的话时区还停在东 8 区，页面上没有别的提示
  if (ch.city && ch.city.province === "自定义" && (ch.city.lon < 73 || ch.city.lon > 135.5) && !form.get("abroad")) {
    form.set({ abroad: true, tz: Math.max(-12, Math.min(14, Math.round(ch.city.lon / 15))) });
  }
  // 取消“海外出生”时，时区和夏令时回到北京时间的自动判断
  if (ch.abroad === false) form.set({ tz: 8, dst: null });
  // 国内出生改了日期或钟点，夏令时重新按中国的表判断，不沿用上一次的选择
  if (!form.get("abroad") && (ch.date || ch.clock)) form.set({ dst: null });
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
  <${Item} label="夏令时" extra=${hint || undefined}>
    <${Item} name="dst" noStyle><${DstField} suggest=${suggest} /><//>
  <//>`;

function DateBlock({ ta, calendar }) {
  return html`<${React.Fragment}>
    <div className="fl-row">
      <span className="fl">${ta ? "TA 的出生日期" : "出生日期"}</span>
      <${Item} name="calendar" noStyle>
        <${ChipPick} options=${[{ label: "公历", value: "solar" }, { label: "农历", value: "lunar" }]} />
      <//>
    </div>
    <${Item} style=${{ marginBottom: 18 }}>
      <${Item} name="date" noStyle><${DateField} lunar=${calendar === "lunar"} /><//>
      ${calendar === "lunar" && html`
        <${Item} name="leap" valuePropName="checked" noStyle><${Check} style=${{ marginTop: 8 }}>闰月<//><//>`}
    <//>
  <//>`;
}

function TimeBlock({ ta, timeMode }) {
  return html`<${React.Fragment}>
    <${Item} label=${ta ? "TA 的出生时间" : "出生时间"} style=${{ marginBottom: 6 }}>
      <${Item} name="timeMode" noStyle>
        <${Seg} block aria-label=${ta ? "TA 的出生时间" : "出生时间"} options=${[
          { label: "知道几点", value: "clock" }, { label: "只知道时辰", value: "shichen" }, { label: "不知道", value: "none" }]} />
      <//>
    <//>
    ${timeMode === "clock" && html`
      <${Item} name="clock">
        <${TimeField} />
      <//>`}
    ${timeMode === "shichen" && html`
      <${Item} name="shichen">
        <${ShichenField} />
      <//>`}
  <//>`;
}

function PlaceBlock({ ta, abroad, timeMode, dst }) {
  return html`<${React.Fragment}>
    <${Item} name="city" label=${ta ? "TA 的出生地" : "出生地"}>
      <${PlaceField} />
    <//>
    <${Item} name="abroad" valuePropName="checked" style=${{ marginTop: -8 }}>
      <${Check}>海外出生<//>
    <//>
    ${abroad && html`<div className="abroad">
      <${Item} name="tz" label="出生地时区">
        <${TzField} />
      <//>
      ${timeMode === "clock" && html`<${DstItem} ...${dst} />`}
    </div>`}
    ${!abroad && timeMode === "clock" && dst.suggest && html`<${DstItem} ...${dst} />`}
  <//>`;
}

const BirthForm = React.memo(function BirthForm({ onResult, ta = false, onCancel, submit }) {
  const [error, setError] = useState(null);
  const [form, values] = useForm(() => (ta ? TA_INITIAL : mineLoad() || TA_INITIAL));
  const watched = useBirthWatch(values);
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
    <${Form} form=${form} values=${values} onFinish=${(v) => run(v)} onChange=${(ch) => syncDependents(form, ch)}>
      ${ta && html`<${Item} name="name" label="TA 的称呼（可不填）">
        <${Field} maxLength=${10} placeholder="比如 小林，结果里会用这个称呼" />
      <//>`}
      <${DateBlock} ta=${ta} calendar=${watched.calendar} />
      <${TimeBlock} ta=${ta} timeMode=${watched.timeMode} />

      <div className="fl-row" style=${{ marginTop: 4, marginBottom: 20 }}>
        <span className="fl">${ta ? "TA 的性别" : "性别"}</span>
        <${Item} name="sex" noStyle><${SexField} /><//>
      </div>

      ${watched.timeMode === "clock" && html`<${PlaceBlock} ta=${ta} abroad=${watched.abroad} timeMode=${watched.timeMode} dst=${dst} />`}

      <div className="submit-row">
        <${Bu} variant="soft" type="submit" size="large" block=${!ta} aria-label=${submit || (ta ? "看我们的合盘" : "排出我的命盘")}>${submit || (ta ? "看我们的合盘" : "排出我的命盘")}<//>
        ${ta && onCancel && html`<${Bu} size="large" onClick=${onCancel}>取消<//>`}
      </div>
      ${error && html`<${Note} type="error" style=${{ marginTop: 16 }}>${error}<//>`}
    <//>
  <//>`;
});

