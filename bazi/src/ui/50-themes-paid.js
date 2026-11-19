// ---------------------------------------------------------------------------
// 四主题和十二个月跟着「现在这段大运」。没买之前这两节不单独出现。
// ---------------------------------------------------------------------------

// 发给服务器的命盘：只有四柱、性别、大运和年份，不发生日、出生地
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

// bare：标题由外面的手风琴给，这里不再写一遍
function FullTheme({ title, t, bare }) {
  const list = (label, items) => Array.isArray(items) && items.length > 0 && html`<${React.Fragment}><h4>${label}</h4><ul>${items.map((x, i) => html`<li key=${i}>${x}。</li>`)}</ul><//>`;
  if (!t) return null;
  return html`<div className="full-theme">
    ${!bare && html`<h3>${title}</h3>`}
    ${(t.deep || []).map((x, i) => html`<p key=${i} className="ft-deep">${x}</p>`)}
    ${list("不顺的时候", t.hard)}
    ${list("你的优势", t.strengths)}
    ${list("可以留意的地方", t.cautions)}
    ${list("建议", t.advice)}
    ${t.year && html`<${React.Fragment}><h4>今年</h4><p>${t.year}</p><//>`}
  </div>`;
}

// 开通的一瞬间，手里还是遮挡用的开头。等全文到了再换，不要拿开头去画全文。
const ready = (paid, id) => paid.owned(id) && paid.full && !paid.full.preview;

function Themes({ paid }) {
  if (!paid.owned("themes")) return null;
  const full = paid.full;
  return html`
  <section id="themes">
    <h2>事业、财运、感情、人际</h2>
    ${ready(paid, "themes")
      // 四个主题收成四行，默认展开第一个。全部摊开在手机上有四屏多
      // 四个主题的依据合成四行下面的一处，不在每个主题里各挂一个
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
  if (!ready(paid, "year") || !full.months?.list) return html`<${Wait} />`;
  const m = full.months;
  const line = (row) => html`<li key=${row.gz} className=${row.now ? "now" : ""}>
      <span className="mo-date">${row.from}–${row.to}${row.now ? " · 现在" : ""}<b>${row.gz}</b></span>
      <p>${row.weather && html`<span className=${"wx wx-" + row.hits}>${row.weather}</span>`}${row.note}</p>
    </li>`;
  const now = m.list.filter((row) => row.now);
  // 只摊开现在这个月，全年收在下面。找不到“现在”时（跨年那几天）照旧全部列出
  return html`<div className="full-theme">
    ${now.length > 0
      ? html`<${React.Fragment}><ul className="mo-list">${now.map(line)}</ul><${Basis} label=${`看全年 ${m.list.length} 个月`}><ul className="mo-list">${m.list.map(line)}</ul><//><//>`
      : html`<ul className="mo-list">${m.list.map(line)}</ul>`}
    ${!data.sample && html`<${Feedback} data=${data} part="months" question="已经过去的几个月，和你的经历对得上吗？" />`}
  </div>`;
}

function PaidDecade({ paid }) {
  const s = paid.full?.stages?.find((x) => x.now) || paid.full?.stages?.[0];
  if (!paid.owned("decade")) return html`<${BuyRow} id="decade" />`;
  if (!ready(paid, "decade") || !s?.career) return html`<${Wait} />`;
  return html`<div className="dy-paid">
    <p>事业：${s.career}</p>
    <p>感情：${s.love}</p>
    ${s.mind && html`<p>心态：${s.mind}</p>`}
  </div>`;
}

function PaidBook({ data, paid }) {
  const full = paid.full;
  if (!paid.owned("book")) return null;
  if (!ready(paid, "book") || !Array.isArray(full.stages) || !full.comfort?.letter) return html`<${Wait} />`;
  return html`<${React.Fragment}>
    <div className="full-stages">
      <${Accordion} key=${full.stages.map((s) => s.gz).join("")} first=${(full.stages.find((s) => s.now) || full.stages[0])?.ages} items=${full.stages.map((s) => ({
        id: s.ages,
        title: html`<span className=${"st-age" + (s.now ? " now" : "")}>${s.ages}${s.now ? " · 现在" : ""}<b>${s.gz}</b></span>`,
        body: html`<div className="st-body"><p>事业：${s.career}</p><p>感情：${s.love}</p>${s.mind && html`<p>心态：${s.mind}</p>`}</div>`,
      }))} />
    </div>
    ${full.combos?.length > 0 && html`<div className="full-theme">
      ${full.combos.map((c) => html`<div className="cb" key=${c.name}>
        <h4>${c.name}</h4>
        <p>${c.what}</p>
        <p>${c.life}</p>
      </div>`)}
    </div>`}
    <div className="full-theme">
      ${full.comfort.letter.map((x, i) => html`<p key=${i}>${x}</p>`)}
    </div>
    ${!data.sample && html`<${Feedback} data=${data} part="book" question="这几段，和你对得上吗？" />`}
  <//>`;
}

// 完整版（付费）：放在“不顺的时候”后面，先给安慰，再给细讲
// 向服务器要内容：完整版（themes）和免费的“选一种难事”（scene）都走这里。出错时抛出给人看的提示
async function fetchContent(module, body, what) {
  // 断网时 fetch 抛出的是英文的 “Failed to fetch”，换成一句人话
  const res = await fetch("/api/content/" + module, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
    .catch(() => { throw new Error(`${what}没有加载出来，网络不太好，过一会儿再试`); });
  // 只放静态文件的服务器（比如 python -m http.server）没有这个接口，会回 404 / 501
  if ([404, 405, 501].includes(res.status)) throw new Error(`这个本机预览生成不了${what}。换成带付费预览的本机服务器再打开`);
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    throw Object.assign(new Error(j.error || `${what}没有加载出来。刷新页面再试一次`), { need: j.need });
  }
  return (await res.json()).content;
}

// 完整版的内容放在 Report 里：页面最上面的“今天”、不顺的时候的选难事、完整版本身三处共用
function usePaid(data, rep) {
  const acct = useContext(AcctCtx);
  const [full, setFull] = useState(null);
  const [state, setState] = useState("idle"); // idle / loading / 出错时的提示文字
  const loadGen = useRef(0);
  const resynced = useRef(null);
  // spend：客户点了“解锁”才是 true，服务器这时才扣额度；打开页面自动读已解锁的那张不扣
  // 再排一次先留着上一句。清掉的话，同一张盘不会重新取，遮挡会闪成假横线。
  const load = async (spend = false) => {
    const gen = ++loadGen.current;
    setState("loading");
    let sent = null;
    try {
      const chart = chartOf(data, rep);
      const body = { ...chart, spend };
      sent = body;
      const local = location.hostname === "localhost" || location.hostname === "127.0.0.1";
      // 本机带上设备凭证：走真实付款流程的本机服务器（ACCOUNT=1）靠它认出开通过的订单，付费预览的服务器不看它
      if (local) body.holder = payHolder();
      else {
        const key = await chartKeyInBrowser(chart);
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
      if (spend) acct.refresh();
    } catch (e) {
      if (gen !== loadGen.current) return;
      // 本机记着开通了，服务器说没有（订单被撤回、会员到期）：向服务器再对一次，页面回到没开通的样子。每张盘只对一次，免得来回请求
      if (sent?.holder && !sent.peek && ["login", "sku", "spend"].includes(e.need) && resynced.current !== data) { resynced.current = data; syncOwn(); }
      if (e.need === "login") { setState("idle"); return; }
      if (e.need === "credits") { setState("idle"); acct.refresh(); acct.openCredits(); return; }
      setState(e.message || "完整版没有加载出来。刷新页面再试一次");
    }
  };
  // 这张命盘解锁过：打开就显示，换设备登录也一样。解锁时已经告诉过客户会把命盘发到服务器
  const unlocks = acct.user?.unlocks;
  useEffect(() => {
    if (!unlocks?.length || data.sample || !crypto.subtle) return;
    let stale = false;
    chartKeyInBrowser(chartOf(data, rep)).then((key) => {
      if (!stale && unlocks.some((u) => u.chartKey === key && u.module === "themes")) load();
    });
    return () => { stale = true; };
  }, [rep, unlocks?.length]);
  const tick = useOwnTick();
  const [chartKey, setChartKey] = useState(null);
  const chart = chartOf(data, rep);
  useEffect(() => { paidReg = { chart, load, rep }; return () => { if (paidReg?.load === load) paidReg = null; }; }, [rep]);
  useEffect(() => { let stale = false; chartKeyInBrowser(chart).then((k) => { if (!stale) setChartKey(k); }); return () => { stale = true; }; }, [rep]);
  const owned = (id) => covers(ownRead(), chartKey, id);
  useEffect(() => { load(false); }, [rep, tick]);
  return { full, state, load, owned };
}

// 页面最上面的“今天”：买了完整版以后才有，每天打开都不一样
function Today({ paid, data, rep }) {
  const owned = paid.owned("today");
  const firstWeek = !owned && inFirstWeek();
  const [open, setOpen] = useState(null);
  useEffect(() => {
    if (!firstWeek) return;
    let stop = false;
    fetchContent("todayOpen", { ...chartOf(data, rep), holder: payHolder() }, "今天").then((c) => { if (!stop) setOpen(c || false); }).catch(() => { if (!stop) setOpen(false); });
    return () => { stop = true; };
  }, [rep, firstWeek]);
  if (!owned && (!firstWeek || open === false)) return html`<section id="today" className="today"><h2>今天</h2><${BuyRow} id="today" /></section>`;
  if (owned && !ready(paid, "today")) return null;
  const t = owned ? paid.full?.today : open;
  if (!t?.note) return null;
  return html`<section id="today" className="today">
    <p className="today-head"><b>今天</b><span>${t.date} · <${Gz} s=${t.gz} />日</span>${t.weather && html`<span className=${"wx wx-" + t.hits}>${t.weather}</span>`}</p>
    <p className="today-say">${t.note}</p>
    ${t.ask && html`<p className="sum-ask">${t.ask}</p>`}
    <p className="today-links"><a className="back-link" href="https://tingmoon.com/yiyang.html#dangling-qu">颐养 · ${t.term}</a><a className="back-link" href=${"https://tingmoon.com/shufang.html#" + t.book.id}>书房 · ${t.book.name}</a></p>
  </section>`;
}


// 难的时候：很多人是在不顺时来看命盘的。按格局说容易被什么卡住、先做什么；按喜用神说怎么缓过来；再看现在这段大运（engine/themes.js 的 comfortFree）
// 这一节不放购买按钮。第一段的句子自己就说了“你通常卡在……”，上面不再加小标题；小事按五行分行，左边的字就是依据，不另写说明。
// 这一节排在十神后面，离页脚的热线远了，所以热线在这里再写一次，句子和页脚的一样
function Comfort({ data, rep }) {
  const c = useMemo(() => comfortFree(rep), [rep]);
  return html`
  <section id="comfort">
    <h2>不顺的时候</h2>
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
      ${c.now && html`<div className="cf-block">
        <h3>现在这段大运</h3>
        <p><span className=${"wx wx-" + c.now.hits}>${c.now.weather}</span>${c.now.text}</p>
        ${c.next && html`<p className="cap" style=${{ marginTop: 6 }}>${c.next.age} 岁换下一段大运，是“${c.next.weather}”${c.next.better ? "，助力比现在多" : ""}。</p>`}
      </div>`}
      <p className="cf-help">心里难受、一个人扛不住时，找信任的人说说，或拨打心理援助热线 <a href="tel:12356">12356</a>。</p>
    </div>
    ${!data.sample && html`<${Feedback} data=${data} part="comfort" question="你卡住时的样子，这里说得对吗？" />`}
  </section>`;
}

