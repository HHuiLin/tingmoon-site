function Report({ data, page, go }) {
  const rep = useMemo(() => buildReport(data.result, data.result.solarDate.year, data.result.currentYear), [data]);
  // 当前这一页马上搭。去过的页留着，切回来不用重画。没打开过的合盘、命盘、大运先不搭，免得第一次出结果时把用不到的页也算一遍
  const [seen, setSeen] = useState(() => new Set([page]));
  if (!seen.has(page)) setSeen(new Set(seen).add(page));
  // 改了出生信息再排一次：内容是原地换的，用户常看不出变了没有。让正在看的这页各节再淡入一次（第一次显示时 CSS 已经淡入过）
  const shown = useRef(false);
  useEffect(() => {
    if (!shown.current) { shown.current = true; return; }
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    document.querySelectorAll("main .page:not([hidden]) > section").forEach((s) => s.animate(
      [{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }],
      { duration: 220, easing: "cubic-bezier(0.2, 0, 0, 1)" },
    ));
  }, [data]);
  const paid = usePaid(data, rep);
  // 发给朋友的弹层：start 是先显示哪一张。示例命盘不给存。双人匹配度只给自己看，不做分享图
  const [share, setShare] = useState(null);
  const onShare = data.sample ? null : (start) => setShare({ start });
  return html`<div className="report">
    ${seen.has("main") && html`<div className="page" hidden=${page !== "main"}>
      ${paid.owned("today") && html`<${Today} paid=${paid} data=${data} rep=${rep} />`}
      <${Cover} data=${data} rep=${rep} onShare=${onShare} />
      ${!paid.owned("today") && html`<${Today} paid=${paid} data=${data} rep=${rep} only="text" />`}
      <${Cycle} rep=${rep} />
      <${Voices} data=${data} rep=${rep} go=${go} onShare=${onShare} />
      ${/* 不顺的时候放在十神后面：很多人是状态不好时来的，不该滑过十几屏才看到这一节和热线 */ ""}
      <${Comfort} data=${data} rep=${rep} />
      <${Stages} data=${data} rep=${rep} paid=${paid} />
      <${LifeTopics} data=${data} rep=${rep} paid=${paid} />
      ${!paid.owned("today") && html`<${Today} paid=${paid} data=${data} rep=${rep} only="buy" />`}
      <${ThisYear} data=${data} rep=${rep} paid=${paid} />
      <${ThisMonth} data=${data} rep=${rep} />
      <${YearBookEntry} data=${data} rep=${rep} go=${go} />
      <${Themes} paid=${paid} />
      ${!data.sample && html`<${Feedback} data=${data} part="report" question="这份解读，和你对得上吗？" onShare=${() => onShare("summary")} />`}
    </div>`}
    ${seen.has("book") && html`<div className="page" hidden=${page !== "book"}><${YearBookPage} data=${data} rep=${rep} go=${go} /></div>`}
    ${seen.has("life") && html`<div className="page" hidden=${page !== "life"}><${LifePage} data=${data} rep=${rep} go=${go} /></div>`}
    ${seen.has("pair") && html`<div className="page" hidden=${page !== "pair"}><${PairPage} data=${data} rep=${rep} go=${go} /></div>`}
    ${seen.has("chart") && html`<div className="page" hidden=${page !== "chart"}><${ChartPage} data=${data} rep=${rep} /><${LuckPage} data=${data} rep=${rep} paid=${paid} /><${ChartWordsPart} data=${data} rep=${rep} /></div>`}
    ${share && html`<${ShareSheet} cards=${shareCards(data, rep)} start=${share.start} onClose=${() => setShare(null)} />`}
  </div>`;
}

// ---------------------------------------------------------------------------
// 两页：八字测算（默认）和完整命盘（网址带 #chart）。同一张命盘，切换不重新排盘；
// 双人匹配度（#pair）是八字测算下面的一页，不单独占一个标签：它要另一个人的生日，和前两页“看你自己”不是一类事。
// 在这一页时，八字测算的标签亮着，点它回去
// 出生信息不进网址，转发链接不会带出别人的生日。浏览器的返回键能回到上一页
// ---------------------------------------------------------------------------
// 完整命盘页：四柱表、大运流年、逐柱解释。合盘页：近期关系在最上面（有对方时）。旧网址 #luck、#near 照样能打开，停在那一节（见 SECTION_OF）
const PAGES = [{ key: "main", title: "八字测算" }, { key: "chart", title: "完整命盘" }, { key: "life", title: "一生" }, { key: "book", title: "年书" }, { key: "pair", title: "合盘" }];
// 年书和「一生」一样是一本要来回读的书，所以是标签。少年没有这一本。没开卖、也没买过时不放这个标签，测算页上的样章照旧能看。本机预览按已开卖。
function useYearBookTab(data) {
  useOwnTick();
  const [key, setKey] = useState(null);
  const sig = !data?.result ? "" : [data.input.sex, ...["year", "month", "day", "hour"].map((k) => { const q = data.result.pillars[k]; return q ? q.gan + q.zhi : "--"; })].join("|");
  useEffect(() => {
    if (!data?.result) { setKey(null); return; }
    let stop = false;
    const p = data.result.pillars;
    const pick = (q) => (q ? { gan: q.gan, zhi: q.zhi } : null);
    chartKeyInBrowser({ sex: data.input.sex, pillars: { year: pick(p.year), month: pick(p.month), day: pick(p.day), hour: pick(p.hour) } }).then((k) => { if (!stop) setKey(k); });
    return () => { stop = true; };
  }, [sig]);
  if (!data?.result || data.sample) return false;
  if (!CATALOG.yearBook.ages.includes(ageBand(data.result.solarDate.year, data.result.currentYear))) return false;
  if (key && covers(ownRead(), key, "yearBook")) return true;
  return bookOnSale();
}
const SECTION_OF = { "#luck": "luck", "#near": "near" };
const pageOfUrl = () => (location.hash === "#book" ? "book" : location.hash === "#life" && lifeOnSale() ? "life" : location.hash === "#chart" || location.hash === "#luck" ? "chart" : /^#(baike|learn)(\/|$)/.test(location.hash) ? "baike" : /^#(pair|near)(\/|$)/.test(location.hash) ? "pair" : "main");

// 报告哪一块显示出错时，只把报告换成一句提示，顶部栏和表单照常能用；不然 React 会把整页清空，只剩底色
// 换了一张命盘（reset 变了）就再试一次
class Guard extends React.Component {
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

// 两页是并列的，用标签页切换（不用面包屑：面包屑表示上下级）
function PageTabs({ page, go, yearBook }) {
  return html`<div className="page-tabs-in">
    <${Tabs} className="page-tabs" activeKey=${page} onTabClick=${go} items=${PAGES.filter((p) => (p.key !== "life" || lifeOnSale()) && (p.key !== "book" || yearBook)).map((p) => ({ key: p.key, label: p.title }))} />
  </div>`;
}

function App() {
  const dark = useDark();
  const uiTheme = useMemo(() => themeFor(dark), [dark]);
  const [data, setData] = useState(restoredChart);
  const [page, setPage] = useState(pageOfUrl);
  useEffect(() => {
    const back = () => setPage((cur) => { scrollOf.current[cur] = scrollY; return pageOfUrl(); });
    addEventListener("popstate", back);
    return () => removeEventListener("popstate", back);
  }, []);
  // 每页记住看到哪：切走再回来停在原处，第一次进的页从顶上开始。在画面显示之前就滚好，看不到跳动
  const scrollOf = useRef({});
  const go = (p) => {
    if (p === page) return;
    scrollOf.current[page] = scrollY;
    history.pushState(null, "", p === "main" ? location.pathname + location.search : "#" + p);
    setPage(p);
  };
  useLayoutEffect(() => {
    const part = SECTION_OF[location.hash] && document.getElementById(SECTION_OF[location.hash]);
    if (!part) { scrollTo({ top: scrollOf.current[page] || 0 }); return; }
    // 上面一节的内容是后加载的，高度会变。2 秒内跟着对齐这一节；用户自己一滚就不再管
    const align = () => part.scrollIntoView({ block: "start" });
    align();
    const ro = new ResizeObserver(align);
    ro.observe(part.parentElement);
    const quit = ["wheel", "touchstart", "keydown"];
    const stop = () => { ro.disconnect(); quit.forEach((e) => removeEventListener(e, stop)); };
    quit.forEach((e) => addEventListener(e, stop, { passive: true }));
    const t = setTimeout(stop, 2000);
    return () => { clearTimeout(t); stop(); };
  }, [page]);
  const acct = useAccountState();
  const [editing, setEditing] = useState(false);
  const jumpTitle = useRef(false);
  // 算完就显示。以前会故意再等 1 秒多，只为了让人看见“正在排盘”，结果已经出来了还在空等
  const onResult = useCallback((d) => {
    const first = !data;
    if (!d.sample) mineSave(d);
    if (!d.sample && !d.restored) track("report");
    scrollOf.current = {};
    if (first && !d.sample && !d.restored) {
      // 网址停在“合盘首页”“完整命盘”这些页上时，第一次排完盘还是先看自己的八字；只有点邀请链接（#pair/编号）进来的，才直接进合盘
      if (page !== "main" && !/^#pair\/[\w-]{16,40}$/.test(location.hash)) { history.replaceState(null, "", location.pathname + location.search); setPage("main"); }
    }
    jumpTitle.current = !d.sample;
    setEditing(false);
    setData(d);
  }, [data, page]);
  // 成功后停在性格那句标题上，不要停在表单上
  useLayoutEffect(() => {
    if (!jumpTitle.current) return;
    if (page !== "main") { jumpTitle.current = false; return; }
    const title = document.querySelector("main .page:not([hidden]) .sum-title");
    if (!title) return;
    jumpTitle.current = false;
    title.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [data, page]);
  // 还没有命盘：页面上只有填写出生信息的表单。排过以后收成一行
  // 百科没排盘也能看：这时不显示表单，页面只有百科
  const intro = !data && page !== "baike";
  const showForm = !data || data.sample || editing;
  const order = intro ? " intro" : "";
  // 排过盘以后，出生信息只在八字测算这一页，其他标签页不放
  const showSide = intro || page === "main";
  const inviteId = (location.hash.match(/^#pair\/([\w-]{16,40})$/) || [])[1];
  const yearBook = useYearBookTab(data);
  // 记下这一屏的块有多大。下次打开时，占位就按这个画，不再每次都是同一套条。只记宽高，不记文字。
  useEffect(() => {
    let t = 0;
    const shot = () => {
      const side = document.querySelector(".side");
      const main = document.querySelector("main");
      if (!side || !main) return;
      const liang = (nodes) => {
        const list = [...nodes];
        if (!list.length) return [];
        const top = list[0].parentElement.getBoundingClientRect().top;
        const out = [];
        for (const el of list) {
          const r = el.getBoundingClientRect();
          if (r.width < 8 || r.height < 8) continue;
          if (r.top - top > 760) break;
          out.push({ w: Math.round(r.width), h: Math.round(Math.min(r.height, 360)) });
          if (out.length >= 6) break;
        }
        return out;
      };
      const pageEl = main.querySelector(".page:not([hidden])");
      const cols = [
        liang(side.children),
        liang(pageEl ? pageEl.querySelectorAll(":scope > section") : main.querySelectorAll(":scope > .foot")),
      ];
      if (!cols[0].length) return;
      try { localStorage.setItem("bazi-boot-shape", JSON.stringify({ w: Math.round(innerWidth), cols })); } catch {}
    };
    const later = () => { clearTimeout(t); t = setTimeout(shot, 400); };
    later();
    addEventListener("pagehide", shot);
    addEventListener("resize", later);
    return () => { clearTimeout(t); removeEventListener("pagehide", shot); removeEventListener("resize", later); };
  }, [data, page, editing]);
  return html`
  <${ConfigProvider} theme=${uiTheme}>
  <${AcctCtx.Provider} value=${acct}>
    <${AccountLayer} />
    <header className="bar">
      <div className="bar-in"><${BackHome} /><span className="brand" role="heading" aria-level="1">白话命书</span><a className="bar-buy bar-link" href="#baike" aria-current=${page === "baike" ? "page" : undefined}>百科</a><${BarBuys} /><${AccountChip} /></div>
      ${data && html`<${PageTabs} page=${page} go=${go} yearBook=${yearBook} />`}
    </header>
    ${intro && html`<div className="intro-ss" aria-hidden="true"><${ShanShui} /></div>`}
    <div className="wrap"><div className=${"layout" + order}>
      ${showSide && html`<aside className="side" aria-label="出生信息">
        ${showForm ? html`<${React.Fragment}>
          <h1 style=${{ marginBottom: 16 }}>${intro && inviteId ? "先填你的出生信息" : "出生信息"}</h1>
          <${BirthForm} onResult=${onResult} />
        <//>` : html`<div className="birth-line">
          <p>${birthParts(data.raw).map((part, i) => html`<span key=${i} className=${part.place ? "place" : ""}>${part.t}</span>`)}</p>
          <button type="button" onClick=${() => setEditing(true)}>改一下</button>
        </div>`}
      </aside>`}
      <main>
      ${data && html`<${Guard} reset=${data}><${Report} data=${data} page=${page} go=${go} /><//>`}
      ${page === "baike" && html`<${BaikePage} data=${data} go=${go} />`}
      ${data && html`<${WallPick} />`}
      <div className="foot">
        <p>这是认识自己的工具，按传统八字写成，不是对未来的保证，也不作为医疗、投资、婚姻或重大决定的依据。<a href="/legal">服务条款和隐私说明</a></p>
        <p>命理只能陪你想一想，代替不了身边的人。心里难受、一个人扛不住时，找信任的人说说，或拨打心理援助热线 <a href="tel:12356">12356</a>。</p>
      </div>
    </main></div></div>
  <//>
  <//>`;
}

// /#haibao：十张日主海报，只在本机给自己出图用，线上照常是试算页
const posterOnly = ["localhost", "127.0.0.1"].includes(location.hostname) && location.hash === "#haibao";
ReactDOM.createRoot(document.getElementById("root")).render(posterOnly ? html`<${PosterSet} />` : html`<${App} />`);
