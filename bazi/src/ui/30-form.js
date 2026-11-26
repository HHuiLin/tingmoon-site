const SHICHEN_RANGE = ["23–1 点", "1–3 点", "3–5 点", "5–7 点", "7–9 点", "9–11 点",
  "11–13 点", "13–15 点", "15–17 点", "17–19 点", "19–21 点", "21–23 点"];
const SHICHEN_OPTIONS = [...ZHI].map((z, i) => ({ value: z, label: `${z}时（${SHICHEN_RANGE[i]}）` }));
let GEO = null;
const geoWithTaiwan = (regions) => regions.filter((p) => p.cities.length)
  .concat([{ name: "台湾省", cities: CITIES.filter((c) => c.province === "台湾").map((c) => ({ name: c.name + "市", lon: c.lon, d: [] })) }]);
function useGeo(want) {
  const [geo, err] = useAsync(() => (GEO || !want ? GEO : loadRegions().then((r) => (GEO = GEO || geoWithTaiwan(r)))), [want]);
  return GEO || geo || (err ? false : null);
}
const shortProv = (n) => n.replace(/(壮族|回族|维吾尔)?自治区$|特别行政区$|省$|市$/, "");
function makePlace(prov, city, dist) {
  const d = dist && dist.name !== city.name ? dist : null;
  const name = (city.name === prov.name ? "" : city.name) + (d ? (city.name === prov.name ? "" : " ") + d.name : "");
  return { province: prov.name, city: city.name, dist: d ? d.name : null, name: name || prov.name, lon: d ? d.lon : city.lon };
}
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
const defaultPlace = () => ({ province: "浙江省", city: "杭州市", dist: "西湖区", name: "杭州市 西湖区", lon: 120.15 });
const pad2 = (n) => String(n).padStart(2, "0");
const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

const BEIJING_TZ = 8;
const TZ_HINT = { 8: "中国 · 北京时间", 9: "日本 · 韩国", 7: "泰国 · 越南", 5.5: "印度", 5.75: "尼泊尔", 3.5: "伊朗", 4.5: "阿富汗",
  6.5: "缅甸", 9.5: "澳大利亚中部", "-3.5": "加拿大纽芬兰", 0: "英国（冬令）", 1: "中欧", "-5": "美东", "-8": "美西", 10: "澳大利亚东部", 12: "新西兰" };
const TZ_LIST = [...Array.from({ length: 27 }, (_, i) => i - 12), -3.5, 3.5, 4.5, 5.5, 5.75, 6.5, 9.5, 10.5].sort((a, b) => a - b);
const tzLabel = (z) => {
  const a = Math.abs(z), h = Math.floor(a), m = Math.round((a - h) * 60);
  return `${z >= 0 ? "东" : "西"}${h}${m ? ":" + pad2(m) : ""}区`;
};
const tzFull = (z) => `[${tzLabel(z).replace("区", "")}] ${TZ_HINT[z] || ""}`.trim();

const INITIAL = {
  calendar: "solar", date: { year: 1996, month: 7, day: 20 }, leap: false,
  timeMode: "shichen", clock: clockOf(17, 30), shichen: "酉", sex: "女", city: defaultPlace(), abroad: false, tz: BEIJING_TZ, dst: null,
};

function toInput(v) {
  let time = null;
  if (v.timeMode === "clock") time = { hour: v.clock.hour(), minute: v.clock.minute(), second: v.clock.second() };
  else if (v.timeMode === "shichen") time = { shichen: v.shichen };
  const { year, month, day } = v.date;
  if (v.calendar === "solar" && day > daysIn(year, month)) throw new Error(`${year} 年 ${month} 月只有 ${daysIn(year, month)} 天，换一天再排`);
  const tz = v.abroad ? v.tz ?? BEIJING_TZ : BEIJING_TZ;
  const engineGuessesChinaDst = tz === BEIJING_TZ && v.dst == null;
  const dst = engineGuessesChinaDst ? undefined : Boolean(v.dst);
  return { calendar: v.calendar, year, month, day, leap: v.leap, time, sex: v.sex, city: v.city || null, tz, dst };
}

function PickRow({ display, sub, placeholder, onClick, label, onWarm }) {
  return html`<button type="button" className="pick-row" onClick=${onClick} aria-label=${label} onPointerEnter=${onWarm} onFocus=${onWarm}>
    <span>${display ? html`<span>${display}</span>` : html`<span className="ph">${placeholder}</span>`}${sub && html`<span className="pick-sub">${sub}</span>`}</span>
    <span className="chev" aria-hidden="true">›</span>
  </button>`;
}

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

function DstField({ value, onChange, suggest }) {
  const on = value == null ? suggest : Boolean(value);
  return html`<${Seg} block aria-label="出生时是不是夏令时" value=${on ? "yes" : "no"} onChange=${(v) => onChange(v === "yes")}
    options=${[{ label: "没有拨快", value: "no" }, { label: "拨快了 1 小时", value: "yes" }]} />`;
}

function TzField({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [z, setZ] = useState(BEIJING_TZ);
  const items = TZ_LIST.map((x) => `${tzLabel(x)}${TZ_HINT[x] ? " · " + TZ_HINT[x] : ""}`);
  return html`<${React.Fragment}>
    <${PickRow} display=${tzFull(value ?? BEIJING_TZ)} onClick=${() => { setZ(value ?? BEIJING_TZ); setOpen(true); }} label="出生地时区" />
    ${open && html`<${Sheet} title="出生地所在时区" onCancel=${() => setOpen(false)} onDone=${() => { onChange(z); setOpen(false); }}>
      <div className="wheels"><${Wheel} label="时区" items=${items} index=${Math.max(0, TZ_LIST.indexOf(z))} onChange=${(i) => setZ(TZ_LIST[i])} /></div>
    <//>`}
  <//>`;
}

function PlaceField({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState("wheel");
  const [q, setQ] = useState("");
  const [pi, setPi] = useState(0);
  const [ci, setCi] = useState(0);
  const [di, setDi] = useState(0);
  const [custom, setCustom] = useState({ name: "", lon: null });
  const [want, setWant] = useState(false);
  const geo = useGeo(want);
  const wheelsPlaced = useRef(false);
  const hits = useMemo(() => {
    const s = q.trim();
    return s && geo ? allPlaces().filter((x) => x.name.includes(s) || x.province.includes(s)).slice(0, 60) : [];
  }, [q, geo]);
  const isCustom = value && value.province === "自定义";
  const show = () => {
    setWant(true);
    wheelsPlaced.current = false;
    setQ(""); setMode("wheel"); setCustom({ name: isCustom ? value.name : "", lon: isCustom ? value.lon : null });
    setOpen(true);
  };
  if (open && geo && !wheelsPlaced.current) {
    wheelsPlaced.current = true;
    let p = 0, c = 0, d = 0;
    if (value && !isCustom) {
      p = Math.max(0, geo.findIndex((g) => g.name === value.province));
      c = Math.max(0, geo[p].cities.findIndex((x) => x.name === value.city));
      d = Math.max(0, geo[p].cities[c].d.findIndex((x) => x[0] === value.dist) + 1);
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

function ChipPick({ value, onChange, options, label }) {
  return html`<div className="cf-chips" role="group" aria-label=${label}>
    ${options.map((o) => html`<button type="button" key=${o.value} className="cf-chip" aria-pressed=${value === o.value} onClick=${() => onChange(o.value)}>${o.label}</button>`)}
  </div>`;
}
const SexField = (props) => html`<${ChipPick} ...${props} label="性别" options=${[{ label: "女", value: "女" }, { label: "男", value: "男" }]} />`;
const TA_INITIAL = { calendar: "solar", leap: false, timeMode: "none", abroad: false, tz: BEIJING_TZ, dst: null };
function useBirthWatch(v) {
  const abroad = Boolean(v.abroad);
  return {
    calendar: v.calendar || INITIAL.calendar,
    timeMode: v.timeMode || "none",
    date: v.date || INITIAL.date,
    clock: v.clock,
    leap: v.leap,
    abroad,
    tz: abroad ? v.tz ?? BEIJING_TZ : BEIJING_TZ,
  };
}

function useDstHint({ calendar, date, leap, clock, tz }) {
  const solarDate = useMemo(() => {
    if (calendar !== "lunar") return date;
    try { return lunarToSolar(date.year, date.month, date.day, Boolean(leap)); } catch { return null; }
  }, [calendar, date, leap]);
  const suggest = tz === BEIJING_TZ && clock && solarDate
    ? removeChinaDst({ ...solarDate, hour: clock.hour(), minute: clock.minute() }).dst : false;
  const hint = suggest ? "1986–1991 年夏令时，已选上" : "";
  return { suggest, hint };
}

const outsideChinaLon = (lon) => lon < 73 || lon > 135.5;
const tzNearLon = (lon) => clamp(Math.round(lon / 15), -12, 14);
function syncDependents(form, ch) {
  if (ch.city && ch.city.province !== "自定义") form.set({ tz: BEIJING_TZ });
  if (ch.city && ch.city.province === "自定义" && outsideChinaLon(ch.city.lon) && !form.get("abroad")) {
    form.set({ abroad: true, tz: tzNearLon(ch.city.lon) });
  }
  if (ch.abroad === false) form.set({ tz: BEIJING_TZ, dst: null });
  if (!form.get("abroad") && (ch.date || ch.clock)) form.set({ dst: null });
}

function checkBirth(v, ta) {
  const who = ta ? "TA 的" : "";
  const miss = [];
  if (!v.date) miss.push("出生日期");
  if ((v.timeMode === "clock" && !v.clock) || (v.timeMode === "shichen" && !v.shichen) || !v.timeMode) miss.push("出生时间");
  if (!v.sex) miss.push("性别");
  if (v.timeMode === "clock" && !v.city) miss.push("出生地");
  if (!miss.length) return;
  let msg = `还没选${who}${miss.join("、")}`;
  throw new Error(msg);
}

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

