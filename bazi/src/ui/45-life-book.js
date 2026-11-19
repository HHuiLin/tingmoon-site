// ---------------------------------------------------------------------------
// 一生命书：没买时是商品页，买了是阅读页。同一个网址 #life。
// ---------------------------------------------------------------------------
const LIFE_AT = "bazi-life-at-";
const jumpTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "start" });

function LifeCover({ rep }) {
  const day = rep.table.find((t) => t.key === "day");
  const [sf, , , rot] = SHARE_SEAL[day.gan];
  const pillars = rep.table.filter((t) => !t.unknown);
  return html`<div className="lb-book">
    <div className="lb-ss" style=${maskStyle("shanshui-card.webp", "right bottom")} aria-hidden="true"></div>
    <div className="lb-sign">
      <${TextReveal} as="h1" className="lb-title" text="一生命书" />
      <img className="lb-seal" src=${`share/seal-${sf}.png`} alt="" style=${{ transform: `rotate(${rot}deg)` }} />
    </div>
    <p className="lb-gz" aria-label=${"四柱 " + pillars.map((t) => t.gan + t.zhi).join(" ")}>
      ${pillars.map((t) => html`<span key=${t.key} aria-hidden="true"><${Gz} s=${t.gan + t.zhi} /></span>`)}
    </p>
  </div>`;
}

// 第一屏、报告页和商品页共用一次请求。开通状态变了才重新取。
const lifeMemo = new WeakMap();
function useLifePeek(data, rep) {
  useOwnTick();
  const [peek, setPeek] = useState(null);
  const stamp = ownStamp;
  useEffect(() => {
    let stop = false;
    let m = lifeMemo.get(rep);
    if (!m || m.stamp !== stamp) {
      m = { stamp, req: fetchContent("life", { ...chartOf(data, rep), peek: true, holder: payHolder() }, "一生命书") };
      lifeMemo.set(rep, m);
    }
    m.req.then((c) => {
      if (stop || !c?.ready) return;
      setPeek(c);
      publishPeek("life", { lines: c.lines, size: c.size, said: freeSaid(rep) });
    }).catch(() => {});
    return () => { stop = true; };
  }, [rep, stamp]);
  return peek;
}

function LifeGo({ data, rep, go, peek, className = "" }) {
  const chartKey = useYearBookKey(data, rep);
  if (!peek || !chartKey || data.sample || !lifeOnSale()) return null;
  const chars = Math.round(Number(peek.size?.life) || 0);
  const label = covers(ownRead(), chartKey, "life") ? "读一生" : `${SKUS.life.open}${chars ? ` · ${chars} 字` : ""} · ${priceLabel("life")}`;
  return html`<button type="button" className=${"lb-go " + className} onClick=${() => go("life")}>${label}</button>`;
}

function SummaryLife({ data, rep, go }) {
  const peek = useLifePeek(data, rep);
  return html`<${LifeGo} data=${data} rep=${rep} go=${go} peek=${peek} />`;
}

// 测算页的“你的一生”：买过低档的能读每题第一段。入口只留第一屏那一个，这里不再放。
function LifeTopics({ data, rep, paid }) {
  const peek = useLifePeek(data, rep);
  if (data.sample || !lifeOnSale() || !peek?.topics?.length || !paid.owned("decade") || !peek.topics[0].first) return null;
  return html`<section id="life-topics">
    <h2>你的一生</h2>
    <${Accordion} first="t0" items=${peek.topics.map((t, i) => ({ id: "t" + i, title: t.title, body: html`<p className="lb-first">${t.first}</p>` }))} />
  </section>`;
}

function LifeShop({ data, rep, go, chartKey }) {
  const peek = useLifePeek(data, rep);
  return html`<div className="lb-shop">
    <section className="lb-top">
      <${LifeCover} rep=${rep} />
      ${data.sample
        ? html`<${Button} block size="large" onClick=${() => go("main")}>回到命盘<//>`
        : html`<${BuyRow} id="life" extra=${{ onPaid: async () => { if (chartKey) grantOwn("life", chartKey); } }} />`}
    </section>
    ${peek?.toc?.length > 0 && html`<section>
      <${Accordion} first=${peek.toc[0].id} items=${peek.toc.map((c) => ({
        id: c.id, title: c.title,
        body: html`<ul className="lb-list">${c.items.map((x, i) => html`<li key=${i} className=${x.now ? "now" : ""}><span>${x.title}</span>${x.gz && html`<b><${Gz} s=${x.gz} /></b>`}</li>`)}</ul>`,
      }))} />
    </section>`}
  </div>`;
}

// 依据不在每一节里各挂一个，整章合成章末一处（LifeReader 里的 BasisAll）
function LifeBlock({ b }) {
  if (b.basis) return null;
  return html`<${React.Fragment}>
    ${b.h && html`<h4>${b.h}</h4>`}
    ${b.text && paras(b.text).map((x, i) => html`<p key=${i}>${x}</p>`)}
    ${b.list && html`<ul>${b.list.map((x, i) => html`<li key=${i}>${x}。</li>`)}</ul>`}
  <//>`;
}

function LifeReader({ data, rep, chartKey, tick }) {
  const [book, setBook] = useState(null);
  const [err, setErr] = useState("");
  const [at, setAt] = useState("");
  const [toc, setToc] = useState(false);
  const root = useRef(null);
  const line = useRef(null);
  const nav = useRef(null);
  const pending = useRef(null);
  useEffect(() => {
    let stop = false;
    setErr("");
    fetchContent("life", { ...chartOf(data, rep), holder: payHolder() }, "一生命书").then((c) => { if (!stop) setBook(c); }).catch((e) => { if (!stop) setErr(e.message); });
    return () => { stop = true; };
  }, [chartKey, rep, tick]);

  // 读到哪：滚动时更新进度条和章节，下次打开回到这一节。
  useEffect(() => {
    if (!book?.ready) return;
    const el = root.current;
    const secs = [...el.querySelectorAll(".lb-sec")];
    const io = new IntersectionObserver((list) => {
      const hit = list.find((e) => e.isIntersecting);
      if (!hit || !el.offsetParent) return;
      setAt(hit.target.id);
      try { localStorage.setItem(LIFE_AT + chartKey, hit.target.id); } catch {}
    }, { rootMargin: "-30% 0px -65% 0px" });
    secs.forEach((s) => io.observe(s));
    let raf = 0;
    const paint = () => {
      raf = 0;
      if (!el.offsetParent || !line.current) return;
      const r = el.getBoundingClientRect();
      line.current.style.transform = `scaleX(${Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)))})`;
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(paint); };
    const seat = () => { if (nav.current) nav.current.style.top = `${document.querySelector(".bar")?.offsetHeight || 0}px`; onScroll(); };
    const barBox = new ResizeObserver(seat);
    const barEl = document.querySelector(".bar");
    if (barEl) barBox.observe(barEl);
    seat();
    addEventListener("scroll", onScroll, { passive: true });
    let saved = null;
    try { saved = localStorage.getItem(LIFE_AT + chartKey); } catch {}
    if (saved && el.offsetParent && scrollY < 200) document.getElementById(saved)?.scrollIntoView({ block: "start" });
    return () => { io.disconnect(); cancelAnimationFrame(raf); removeEventListener("scroll", onScroll); barBox.disconnect(); };
  }, [book, chartKey]);

  if (err) return html`<section><p className="cap">${err}</p></section>`;
  if (!book?.ready) return html`<div className="lb"><header className="lb-top"><${LifeCover} rep=${rep} /></header><${Wait} /></div>`;
  const chapter = book.chapters.find((c) => c.sections.some((s) => s.id === at)) || book.chapters[0];
  const pick = (id) => { pending.current = id; setToc(false); };
  return html`<div className="lb" ref=${root}>
    <header className="lb-top"><${LifeCover} rep=${rep} /></header>
    <div className="lb-nav no-print" ref=${nav}>
      <${SpringTabs} label="章节" items=${book.chapters} value=${chapter.id} onPick=${jumpTo} />
      <button type="button" className="lb-open" onClick=${() => setToc(true)}>目录</button>
      <span className="lb-line" aria-hidden="true"><i ref=${line}></i></span>
    </div>
    ${book.chapters.map((c) => html`<section key=${c.id} id=${c.id} className="lb-ch">
      <${TextReveal} as="h2" inView=${true} text=${c.title} />
      ${c.sections.map((s) => html`<article key=${s.id} id=${s.id} className=${"lb-sec" + (s.now ? " now" : "")}>
        <h3>${s.title}${s.gz && html`<b><${Gz} s=${s.gz} /></b>`}${s.now && html`<span className="cap">现在</span>`}</h3>
        ${s.blocks.map((b, i) => html`<${LifeBlock} key=${i} b=${b} />`)}
      </article>`)}
      <${BasisAll} parts=${c.sections.flatMap((s) => s.blocks.filter((b) => b.basis).map((b) => [s.title, b.basis]))} />
    </section>`)}
    <div className="no-print lb-end"><${Button} block size="large" onClick=${printBook}>导出 PDF<//></div>
    <${SpringSheet} open=${toc} label="目录" onClose=${() => setToc(false)} onGone=${() => { if (pending.current) { jumpTo(pending.current); pending.current = null; } }}>
      ${book.chapters.map((c) => html`<div className="sh-ch" key=${c.id}>
        <h3>${c.title}</h3>
        ${c.sections.map((s) => html`<button type="button" key=${s.id} aria-current=${s.id === at ? "true" : undefined} className=${s.now ? "now" : ""} onClick=${() => pick(s.id)}>${s.title}${s.gz && html`<b><${Gz} s=${s.gz} /></b>`}</button>`)}
      </div>`)}
    <//>
  </div>`;
}

function LifePage({ data, rep, go }) {
  const tick = useOwnTick();
  const chartKey = useYearBookKey(data, rep);
  if (!chartKey) return null;
  return covers(ownRead(), chartKey, "life")
    ? html`<${LifeReader} data=${data} rep=${rep} chartKey=${chartKey} tick=${tick} />`
    : html`<${LifeShop} data=${data} rep=${rep} go=${go} chartKey=${chartKey} />`;
}
