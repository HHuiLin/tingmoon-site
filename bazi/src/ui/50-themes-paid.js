function chartOf(data, rep) {
  const p = data.result.pillars;
  const pick = (q) => (q ? { gan: q.gan, zhi: q.zhi } : null);
  return {
    sex: data.input.sex,
    pillars: { year: pick(p.year), month: pick(p.month), day: pick(p.day), hour: pick(p.hour) },
    dayun: rep.dayun.map((d) => ({ gz: d.gz, startAge: d.startAge, startYear: d.startYear, startMonth: d.startMonth, startDay: d.startDay })),
    birthYear: data.result.solarDate.year, currentYear: data.result.currentYear, currentGz: data.result.currentGz,
  };
}

function FullTheme({ title, t, bare }) {
  if (!t) return null;
  return html`<div className="full-theme">
    ${!bare && html`<h3>${title}</h3>`}
    ${(t.deep || []).map((x, i) => html`<p key=${i} className="ft-deep">${x}</p>`)}
  </div>`;
}

const fullArrived = (paid, id) => paid.owned(id) && paid.full && !paid.full.preview;

function Themes({ paid }) {
  if (!paid.owned("themes")) return null;
  const full = paid.full;
  return html`
  <section id="themes">
    <h2>事业、财运、感情、人际</h2>
    ${fullArrived(paid, "themes")
      ? html`<${React.Fragment}>
          <${Accordion} first=${THEMES[0].key} items=${THEMES.filter(({ key }) => full[key]).map(({ key, title }) => ({ id: key, title, body: html`<${FullTheme} title=${title} t=${full[key]} bare />` }))} />
          <${BasisAll} parts=${THEMES.filter(({ key }) => full[key]).map(({ key, title }) => [title, full[key].basis])} />
        <//>`
      : html`<${Wait} />`}
  </section>`;
}

function PaidYear({ data, paid }) {
  const full = paid.full;
  if (!paid.owned("year")) return null;
  if (!fullArrived(paid, "year") || !full.months?.list) return html`<${Wait} />`;
  const m = full.months;
  const line = (row) => html`<li key=${row.gz} className=${row.now ? "now" : ""}>
      <span className="mo-date">${row.from}–${row.to}${row.now ? " · 现在" : ""}<b>${row.gz}</b></span>
      <p>${row.weather && html`<span className=${"wx wx-" + row.hits}>${row.weather}</span>`}${row.note}</p>
    </li>`;
  const now = m.list.filter((row) => row.now);
  return html`<div className="full-theme">
    ${now.length > 0
      ? html`<${React.Fragment}><ul className="mo-list">${now.map(line)}</ul><${Basis} label=${`看全年 ${m.list.length} 个月`}><ul className="mo-list">${m.list.map(line)}</ul><//><//>`
      : html`<ul className="mo-list">${m.list.map(line)}</ul>`}
  </div>`;
}

function StageBody({ s }) {
  const [a, b] = s.labels || ["事业", "感情"];
  return html`<div className="dy-paid">
    <p>${a}：${s.career}</p>
    <p>${b}：${s.love}</p>
    ${s.mind && html`<p>心态：${s.mind}</p>`}
  </div>`;
}

function PaidDecade({ paid }) {
  const s = paid.full?.stages?.find((x) => x.now) || paid.full?.stages?.[0];
  if (paid.owned("book")) return null;
  if (!paid.owned("decade")) return html`<${React.Fragment}><${BuyRow} id="decade" /><${BuyRow} id="book" row /><//>`;
  if (!fullArrived(paid, "decade") || !s?.career) return html`<${Wait} />`;
  return html`<${StageBody} s=${s} />`;
}

function PaidBook({ data, paid }) {
  const full = paid.full;
  if (!paid.owned("book")) return null;
  if (!fullArrived(paid, "book") || !Array.isArray(full.stages) || !full.comfort?.letter) return html`<${Wait} />`;
  return html`<${React.Fragment}>
    ${full.combos?.length > 0 && html`<div className="full-theme">
      ${full.combos.map((c) => html`<div className="cb" key=${c.name}>
        <h4><${Term} t=${c.name} /></h4>
        <p>${c.life}</p>
      </div>`)}
    </div>`}
    <div className="full-theme">
      ${full.comfort.letter.map((x, i) => html`<p key=${i}>${x}</p>`)}
    </div>
  <//>`;
}

const CONTENT_REUSE_MS = 120000;
const KEPT_MODULES = ["themes", "plate", "yearBook", "life", "todayOpen"];
const KEPT_MAX = 12;
const keptAll = () => {
  try { const j = JSON.parse(localStorage.getItem(READ_KEY)); return j && typeof j === "object" && !Array.isArray(j) ? j : {}; } catch { return {}; }
};
const keptName = (module, body) => module + " " + JSON.stringify({ ...body, holder: !!body.holder });
function keptSave(all) {
  const names = Object.keys(all).sort((a, b) => (all[b].at || 0) - (all[a].at || 0));
  for (let n = Math.min(names.length, KEPT_MAX); n >= 0; n--) {
    try { localStorage.setItem(READ_KEY, JSON.stringify(Object.fromEntries(names.slice(0, n).map((k) => [k, all[k]])))); return; } catch {}
  }
}
function keptRead(module, body) {
  if (!KEPT_MODULES.includes(module)) return null;
  const hit = keptAll()[keptName(module, body)];
  if (!hit || !hit.c || typeof hit.c !== "object") return null;
  if (hit.d === bjDay()) return hit.c;
  if (module === "todayOpen") return null;
  if (!hit.c.today) return hit.c;
  const { today, ...rest } = hit.c;
  return { ...rest, todayLater: true };
}
function keptWrite(module, body, content) {
  if (!KEPT_MODULES.includes(module) || !content || typeof content !== "object") return false;
  const all = keptAll(), name = keptName(module, body), old = all[name];
  const same = !!old && old.d === bjDay() && JSON.stringify(old.c) === JSON.stringify(content);
  all[name] = { c: content, d: bjDay(), at: Date.now() };
  keptSave(all);
  return !same;
}
function keptDrop(module, body) {
  const all = keptAll();
  delete all[keptName(module, body)];
  keptSave(all);
}
const contentChanged = () => ownBus.forEach((fn) => fn());

const contentAsked = new Map();
function fetchContent(module, body, what) {
  const ask = `${ownStamp} ${module} ${JSON.stringify(body)}`;
  const kept = keptRead(module, body);
  const held = contentAsked.get(ask);
  if (held) return held.done || !kept ? held.req : Promise.resolve(kept);
  const entry = { done: false, req: api("content/" + module, body, { what }).then((j) => j.content) };
  contentAsked.set(ask, entry);
  const forget = () => { if (contentAsked.get(ask) === entry) contentAsked.delete(ask); };
  entry.req.then((content) => {
    entry.done = true;
    setTimeout(forget, CONTENT_REUSE_MS);
    if (keptWrite(module, body, content) && kept) contentChanged();
  }, (e) => {
    forget();
    if (kept && e.need) { keptDrop(module, body); contentChanged(); }
  });
  return kept ? Promise.resolve(kept) : entry.req;
}

const OWNED_READS = [{ id: "life", what: "一生命书", on: () => lifeOnSale() }, { id: "yearBook", what: "年书", on: () => true }, { id: "plate", what: "完整版", on: () => true }];
const whenIdle = () => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 3000 }) : setTimeout(r, 1500)));
function useOwnedReadsAhead(data, rep) {
  const tick = useOwnTick();
  const key = useChartKey(data.sample ? null : chartOf(data, rep), [rep]);
  useAsync(async (alive) => {
    if (!key) return;
    const wanted = OWNED_READS.filter((r) => r.on() && covers(ownRead(), key, r.id));
    if (!wanted.length) return;
    await whenIdle();
    if (!alive()) return;
    wanted.forEach((r) => fetchContent(r.id, { ...chartOf(data, rep), holder: payHolder() }, r.what).catch(() => {}));
  }, [key, rep, tick]);
}

function usePaid(data, rep) {
  const [full, setFull] = useState(null);
  const [state, setState] = useState("idle");
  const loadGen = useRef(0);
  const resynced = useRef(null);
  const load = async () => {
    const gen = ++loadGen.current;
    setState("loading");
    let body = null;
    try {
      const chart = chartOf(data, rep);
      body = { ...chart };
      const onLocalServer = ON_LOCALHOST;
      if (onLocalServer) body.holder = payHolder();
      else {
        const key = await chartKeyOf(chart);
        const open = ["today", "year", "themes", "decade", "book"].some((id) => covers(ownRead(), key, id));
        if (open) body.holder = payHolder();
        else body.peek = true;
      }
      const content = await fetchContent("themes", body, "完整版");
      if (gen !== loadGen.current) return;
      if (body.peek) content.preview = true;
      setFull(content);
      publishPeek("chart", content);
      setState("idle");
    } catch (e) {
      if (gen !== loadGen.current) return;
      if (body?.holder && !body.peek && e.need === "sku" && resynced.current !== data) { resynced.current = data; syncOwn(); }
      setState(e.message || "完整版没有加载出来。刷新页面再试一次");
    }
  };
  const tick = useOwnTick();
  const chart = chartOf(data, rep);
  useSlot(paidReg, { chart, load, rep }, [rep]);
  const chartKey = useChartKey(chart, [rep]);
  const owned = (id) => covers(ownRead(), chartKey, id);
  useAsync(() => load(), [rep, tick]);
  return { full, state, load, owned };
}

function TodayText({ t }) {
  return html`<section id="today" className="today">
    <p className="today-head"><b>今天</b><span>${t.date} · <${Gz} s=${t.gz} />日</span>${t.weather && html`<span className=${"wx wx-" + t.hits}>${t.weather}</span>`}</p>
    <p className="today-say">${t.note}</p>
    <p className="today-links"><a className="back-link" href="/yiyang#dangling-qu">颐养 · ${t.term}</a><a className="back-link" href=${"/shufang#" + t.book.id}>书房 · ${t.book.name}</a></p>
  </section>`;
}
const TodayWait = () => html`<section id="today" className="today"><${Wait} /></section>`;
function Today({ paid, data, rep, only }) {
  const tick = useOwnTick();
  const owned = paid.owned("today");
  const firstWeek = !owned && inFirstWeek();
  const [opened] = useAsync(() => firstWeek && fetchContent("todayOpen", { ...chartOf(data, rep), holder: payHolder() }, "今天").then((c) => c || false, () => false), [rep, firstWeek, tick], { keep: true });
  const open = firstWeek ? opened ?? null : null;
  const buy = !owned && (!firstWeek || open === false);
  if (only === "buy") return buy ? html`<section id="today" className="today"><h2>今天</h2><${BuyRow} id="today" /></section>` : null;
  if (only === "text") return firstWeek && open?.note ? html`<${TodayText} t=${open} />` : firstWeek && open === null ? html`<${TodayWait} />` : null;
  if (!owned) return null;
  if (fullArrived(paid, "today") && paid.full?.today?.note) return html`<${TodayText} t=${paid.full.today} />`;
  return paid.state === "loading" || paid.full?.todayLater ? html`<${TodayWait} />` : null;
}

function Comfort({ data, rep }) {
  const c = useMemo(() => comfortFree(rep), [rep]);
  return html`
  <section id="comfort">
    <h2>缓一缓</h2>
    <div className="cf">
      <div className="cf-block">
        <p>${c.stuck}</p>
      </div>
      <div className="cf-block">
        <h3>先做这一件</h3>
        <p>${c.ease}</p>
      </div>
      <div className="cf-block">
        <h3>做这些事能缓过来</h3>
        <dl className="cf-list" aria-label=${c.fromXiyong ? "按喜用神挑的小事" : "按日主的五行挑的小事"}>${c.restore.map((r) => html`<div key=${r.element}>
          <dt className=${"cf-el e-" + r.element}>${r.element}</dt>
          <dd><ul>${r.list.map((x) => html`<li key=${x}>${x}</li>`)}</ul></dd>
        </div>`)}</dl>
      </div>
      <p className="cf-help">心里难受、一个人承受不住时，找信任的人说说，或拨打心理援助热线 <a href="tel:12356">12356</a>。</p>
    </div>
  </section>`;
}

