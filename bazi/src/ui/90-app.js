function Report({ data, page, go }) {
  const rep = useMemo(() => buildReport(data.result, data.result.solarDate.year, data.result.currentYear), [data]);
  const [builtPages, setBuiltPages] = useState(() => new Set([page]));
  if (!builtPages.has(page)) setBuiltPages(new Set(builtPages).add(page));
  useRevealOnChange(data);
  const paid = usePaid(data, rep);
  useOwnedReadsAhead(data, rep);
  const [share, setShare] = useState(null);
  const onShare = data.sample ? null : (start) => setShare({ start });
  return html`<div className="report">
    ${builtPages.has("main") && html`<div className="page" hidden=${page !== "main"}>
      ${paid.owned("today") && html`<${Today} paid=${paid} data=${data} rep=${rep} />`}
      <${Cover} data=${data} rep=${rep} onShare=${onShare} />
      ${!paid.owned("today") && html`<${Today} paid=${paid} data=${data} rep=${rep} only="text" />`}
      <${Cycle} rep=${rep} />
      <${Voices} data=${data} rep=${rep} go=${go} onShare=${onShare} />
      <${Comfort} data=${data} rep=${rep} />
      <${Stages} data=${data} rep=${rep} paid=${paid} />
      <${LifeTopics} data=${data} rep=${rep} paid=${paid} />
      ${!paid.owned("today") && html`<${Today} paid=${paid} data=${data} rep=${rep} only="buy" />`}
      <${ThisYear} data=${data} rep=${rep} paid=${paid} />
      <${ThisMonth} data=${data} rep=${rep} />
      <${PublishYearBookPeek} data=${data} rep=${rep} />
      <${Themes} paid=${paid} />
      ${!data.sample && html`<${Feedback} data=${data} part="report" question="这份解读，和你对得上吗？" onShare=${() => onShare("summary")} />`}
    </div>`}
    ${builtPages.has("book") && html`<div className="page" hidden=${page !== "book"}><${YearBookPage} data=${data} rep=${rep} go=${go} /></div>`}
    ${builtPages.has("life") && html`<div className="page" hidden=${page !== "life"}><${LifePage} data=${data} rep=${rep} go=${go} /></div>`}
    ${builtPages.has("pair") && html`<div className="page" hidden=${page !== "pair"}><${PairPage} data=${data} rep=${rep} go=${go} /></div>`}
    ${builtPages.has("chart") && html`<div className="page" hidden=${page !== "chart"}><${ChartPage} data=${data} rep=${rep} /><${LuckPage} data=${data} rep=${rep} paid=${paid} /><${ChartWordsPart} data=${data} rep=${rep} /></div>`}
    ${share && html`<${ShareSheet} cards=${shareCards(data, rep)} start=${share.start} onClose=${() => setShare(null)} />`}
  </div>`;
}

const PAGES = [{ key: "main", title: "八字测算" }, { key: "chart", title: "完整命盘" }, { key: "life", title: "一生" }, { key: "book", title: "年书" }, { key: "pair", title: "合盘" }];
function useYearBookTab(data) {
  useOwnTick();
  const sig = !data?.result ? "" : [data.input.sex, ...["year", "month", "day", "hour"].map((k) => { const q = data.result.pillars[k]; return q ? q.gan + q.zhi : "--"; })].join("|");
  const pick = (q) => (q ? { gan: q.gan, zhi: q.zhi } : null);
  const p = data?.result?.pillars;
  const key = useChartKey(p && { sex: data.input.sex, pillars: { year: pick(p.year), month: pick(p.month), day: pick(p.day), hour: pick(p.hour) } }, [sig]);
  if (!data?.result || data.sample) return false;
  if (!CATALOG.yearBook.ages.includes(ageBand(data.result.solarDate.year, data.result.currentYear))) return false;
  if (key && covers(ownRead(), key, "yearBook")) return true;
  return bookOnSale();
}
const SECTION_OF = { "#luck": "luck", "#near": "near" };
const pageOfUrl = () => (location.hash === "#book" ? "book" : location.hash === "#life" && lifeOnSale() ? "life" : location.hash === "#chart" || location.hash === "#luck" ? "chart" : /^#(baike|learn)(\/|$)/.test(location.hash) ? "baike" : /^#(pair|near)(\/|$)/.test(location.hash) ? "pair" : "main");

class ReportCrashGuard extends React.Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e) { console.error(e); }
  componentDidUpdate(prev) { if (prev.reset !== this.props.reset && this.state.failed) this.setState({ failed: false }); }
  render() {
    return this.state.failed
      ? html`<section className="crash"><p>报告没有显示出来。</p><p className="cap">刷新页面再试一次；还不行，换个浏览器打开。</p></section>`
      : this.props.children;
  }
}

function PageTabs({ page, go, yearBook }) {
  return html`<div className="page-tabs-in">
    <${TabBar} label="页面" active=${page} onPick=${go} items=${PAGES.filter((p) => (p.key !== "life" || lifeOnSale()) && (p.key !== "book" || yearBook)).map((p) => ({ key: p.key, label: p.title }))} />
  </div>`;
}

const BEIAN = html`<a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener">粤ICP备2026193867号-1</a>`;

function App() {
  const [data, setData] = useState(restoredChart);
  const [page, setPage] = useState(pageOfUrl);
  const scrollOf = useRef({});
  useListen(window, "popstate", () => setPage((cur) => { scrollOf.current[cur] = scrollY; return pageOfUrl(); }));
  const go = (p) => {
    if (p === page) return;
    scrollOf.current[page] = scrollY;
    history.pushState(null, "", p === "main" ? location.pathname + location.search : "#" + p);
    setPage(p);
  };
  usePageScroll(page, scrollOf, SECTION_OF);
  const acct = useAccountState();
  const [editing, setEditing] = useState(false);
  const jumpTitle = useRef(false);
  const onResult = useCallback((d) => {
    const first = !data;
    if (!d.sample) mineSave(d);
    if (!d.sample && !d.restored) track("report");
    scrollOf.current = {};
    if (first && !d.sample && !d.restored) {
      if (page !== "main" && !inviteIdOf(location.hash)) { history.replaceState(null, "", location.pathname + location.search); setPage("main"); }
    }
    jumpTitle.current = !d.sample;
    setEditing(false);
    setData(d);
  }, [data, page]);
  useJumpToTitle(jumpTitle, page, data);
  const intro = !data && page !== "baike";
  const showForm = !data || data.sample || editing;
  const introClass = intro ? " intro" : "";
  const showSide = intro || page === "main";
  const inviteId = inviteIdOf(location.hash);
  const yearBook = useYearBookTab(data);
  useBootShapeSaver([data, page, editing]);
  return html`
  <${AcctCtx.Provider} value=${acct}>
    <${AccountLayer} />
    <header className="bar">
      <div className="bar-in"><${BackHome} /><span className="brand" role="heading" aria-level="1">白话命书</span><a className="bar-buy bar-link" href="#baike" aria-current=${page === "baike" ? "page" : undefined}>百科</a><${BarBuys} /></div>
      ${data && html`<${PageTabs} page=${page} go=${go} yearBook=${yearBook} />`}
    </header>
    ${intro && html`<div className="intro-ss" aria-hidden="true"><${ShanShui} /></div>`}
    <div className="wrap lz-ru"><div className=${"layout" + introClass}>
      ${showSide && html`<aside className="side" aria-label="出生信息">
        ${showForm ? html`<${React.Fragment}>
          <h1 style=${{ marginBottom: 16 }}>${intro && inviteId ? "先填你的出生信息" : "出生信息"}</h1>
          <${BirthForm} onResult=${onResult} />
        <//>` : html`<div className="birth-line">
          <p>${birthParts(data.raw).map((part, i) => html`<span key=${i} className=${part.place ? "place" : ""}>${part.t}</span>`)}</p>
          <button type="button" onClick=${() => setEditing(true)}>改一下</button>
        </div>`}
      </aside>`}
      ${intro && html`<p className="intro-beian">${BEIAN}</p>`}
      <main>
      ${data && html`<${ReportCrashGuard} reset=${data}><${Report} data=${data} page=${page} go=${go} /><//>`}
      ${page === "baike" && html`<${BaikePage} data=${data} go=${go} />`}
      <div className="foot">
        <p>这是认识自己的工具，按传统八字写成，不是对未来的保证，也不作为医疗、投资、婚姻或重大决定的依据。<a href="/bazi/legal">服务条款和隐私说明</a></p>
        <p>命理只能陪你想一想，代替不了身边的人。心里难受、一个人承受不住时，找信任的人说说，或拨打心理援助热线 <a href="tel:12356">12356</a>。</p>
        <p>${BEIAN}</p>
      </div>
    </main></div></div>
  <//>`;
}

const posterOnly = ON_LOCALHOST && location.hash === "#haibao";
const rootEl = document.getElementById("root");
const takesOverPrerenderedIntro = () => rootEl.dataset.yu === "intro" && !posterOnly && !restoredChart() && pageOfUrl() === "main";
if (window.BaziPrerender) window.BaziPrerender(html`<${App} />`);
else {
  const takesOver = takesOverPrerenderedIntro();
  delete rootEl.dataset.yu;
  document.querySelector(".boot-deng")?.remove();
  if (takesOver) ReactDOM.hydrateRoot(rootEl, html`<${App} />`);
  else ReactDOM.createRoot(rootEl).render(posterOnly ? html`<${PosterSet} />` : html`<${App} />`);
}
