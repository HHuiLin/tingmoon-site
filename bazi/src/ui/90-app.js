function Report({ data, page, go }) {
  const rep = useMemo(() => buildReport(data.result, data.result.solarDate.year, data.result.currentYear), [data]);
  // 两页都留在页面里，切换只是显示 / 隐藏，不用每次重新搭；完整命盘第一次打开时才搭，之后一直留着
  const [chartBuilt, setChartBuilt] = useState(page === "chart");
  if (page === "chart" && !chartBuilt) setChartBuilt(true);
  const [luckBuilt, setLuckBuilt] = useState(page === "luck");
  if (page === "luck" && !luckBuilt) setLuckBuilt(true);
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
    <div className="page" hidden=${page !== "main"}>
      <${Today} paid=${paid} />
      <${Cover} data=${data} rep=${rep} onShare=${onShare} />
      <${Cycle} rep=${rep} />
      <${Voices} data=${data} rep=${rep} go=${go} onShare=${onShare} />
      <${Stages} data=${data} rep=${rep} />
      <${ThisYear} data=${data} rep=${rep} />
      <${Themes} data=${data} rep=${rep} />
      <${Comfort} data=${data} rep=${rep} paid=${paid} />
      <${FullVersion} data=${data} rep=${rep} paid=${paid} />
    </div>
    <div className="page" hidden=${page !== "pair"}><${PairPage} data=${data} rep=${rep} go=${go} /></div>
    ${chartBuilt && html`<div className="page" hidden=${page !== "chart"}><${ChartPage} data=${data} rep=${rep} /></div>`}
    ${luckBuilt && html`<div className="page" hidden=${page !== "luck"}><${LuckPage} data=${data} rep=${rep} /></div>`}
    ${share && html`<${ShareSheet} cards=${shareCards(data, rep)} start=${share.start} onClose=${() => setShare(null)} />`}
  </div>`;
}

// ---------------------------------------------------------------------------
// 两页：八字测算（默认）和完整命盘（网址带 #chart）。同一张命盘，切换不重新排盘；
// 双人匹配度（#pair）是八字测算下面的一页，不单独占一个标签：它要另一个人的生日，和前两页“看你自己”不是一类事。
// 在这一页时，八字测算的标签亮着，点它回去
// 出生信息不进网址，转发链接不会带出别人的生日。浏览器的返回键能回到上一页
// ---------------------------------------------------------------------------
const PAGES = [{ key: "main", title: "八字测算" }, { key: "chart", title: "完整命盘" }, { key: "luck", title: "大运流年" }, { key: "pair", title: "合盘" }];
const pageOfUrl = () => (location.hash === "#chart" ? "chart" : location.hash === "#luck" ? "luck" : /^#pair(\/|$)/.test(location.hash) ? "pair" : "main");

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
function PageTabs({ page, go }) {
  return html`<div className="page-tabs-in">
    <${Tabs} className="page-tabs" activeKey=${page} onTabClick=${go} items=${PAGES.map((p) => ({ key: p.key, label: p.title }))} />
  </div>`;
}

// 排盘时右边先出的骨架屏：形状和报告的几大块对得上，淡淡地闪
function ReportSkeleton() {
  return html`<div className="skel" role="status" aria-label="正在排盘">
    <div className="skel-b skel-h" /><div className="skel-b skel-t" /><div className="skel-b skel-p" /><div className="skel-b skel-p short" />
    <div className="skel-row"><div className="skel-b skel-c" /><div className="skel-b skel-c" /><div className="skel-b skel-c" /><div className="skel-b skel-c" /></div>
    <div className="skel-b skel-t" /><div className="skel-b skel-big" />
    <div className="skel-b skel-t" /><div className="skel-b skel-p" /><div className="skel-b skel-p" /><div className="skel-b skel-p short" />
    <p className="cap skel-say">正在排盘，校正出生地的太阳时间…</p>
  </div>`;
}

function App() {
  const dark = useDark();
  const [data, setData] = useState(null);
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
  useLayoutEffect(() => { scrollTo({ top: scrollOf.current[page] || 0 }); }, [page]);
  const acct = useAccountState();
  // 第一次出结果：先换成两栏、右边是骨架屏，停一小会儿（让人觉得在排盘），再淡入报告；之后改了信息重排就直接原地换
  const [busy, setBusy] = useState(false);
  const show = (d) => {
    const first = !data;
    if (!d.sample) mineSave(d);
    scrollOf.current = {};
    if (first && !d.sample && !d.restored) {
      // 网址停在“合盘首页”“完整命盘”这些页上时，第一次排完盘还是先看自己的八字；只有点邀请链接（#pair/编号）进来的，才直接进合盘
      if (page !== "main" && !/^#pair\/[\w-]{16,40}$/.test(location.hash)) { history.replaceState(null, "", location.pathname + location.search); setPage("main"); }
      setBusy(true);
      scrollTo({ top: 0 });
      setTimeout(() => { setData(d); setBusy(false); }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1100);
      return;
    }
    setData(d);
    if (!first) requestAnimationFrame(() => document.querySelector("main .page:not([hidden]) section")?.scrollIntoView({ behavior: "smooth" }));
  };
  // 示例命盘谁都能看；排自己的命盘要先登录。填好的信息先留在这里，登录完接着显示，不用再填一遍
  const [waiting, setWaiting] = useState(null);
  const onResult = (d) => { if (d.sample || d.restored) show(d); else setWaiting(d); };
  useEffect(() => {
    if (!waiting || !acct.ready) return;
    if (acct.open && !acct.user) { acct.askLogin("登录后，才能排出你的命盘"); return; }
    show(waiting); setWaiting(null);
  }, [waiting, acct.ready, acct.open, !!acct.user]);
  // 手机上：第一页还是示例时，示例总结在表单前面；完整命盘页、双人匹配页，内容在表单前面
  const intro = !data && !busy; // 还没有命盘：页面上只有填写出生信息的表单
  const order = intro ? " intro" : page !== "main" ? " chart-first" : data?.sample ? " sample-first" : "";
  const inviteId = (location.hash.match(/^#pair\/([\w-]{16,40})$/) || [])[1];
  return html`
  <${ConfigProvider} theme=${themeFor(dark)}>
  <${AcctCtx.Provider} value=${acct}>
    <${AccountLayer} />
    <header className="bar">
      <div className="bar-in"><${BackHome} /><span className="brand">白话命书</span><${Tag} color="gold" bordered=${false}>试算<//><${AccountChip} /></div>
      ${!intro && html`<${PageTabs} page=${page} go=${go} />`}
    </header>
    ${intro && html`<div className="intro-ss" aria-hidden="true"><${ShanShui} /></div>`}
    <div className="wrap"><div className=${"layout" + order}>
      <aside className="side" aria-label="出生信息">
        <p className="eyebrow">八字试算</p>
        <h1>排出你的八字</h1>
        <p className="lead" style=${{ marginTop: 8 }}>${intro && inviteId ? "有人邀请你合盘。先填好你自己的出生信息，排完就直接进入合盘。" : "填好出生信息，看你的命盘、五行和每 10 年的大运。"}</p>
        <${BirthForm} onResult=${onResult} />
      </aside>
      <main>
      ${busy && html`<${ReportSkeleton} />`}
      ${data && html`<${Guard} reset=${data}><${Report} data=${data} page=${page} go=${go} /><//>`}
      <div className="foot">
        <p>这份报告按传统八字理论解读，是了解自己的一个角度，不是对未来的保证。健康、投资、婚姻这类大事，以现实情况和专业意见为准。</p>
        <p>命理只能陪你想一想，代替不了身边的人。心里难受、一个人扛不住时，找信任的人说说，或拨打心理援助热线 <a href="tel:12356">12356</a>。</p>
      </div>
    </main></div></div>
  <//>
  <//>`;
}

ReactDOM.createRoot(document.getElementById("root")).render(html`<${App} />`);
