const LIFE_AT = "bazi-life-at-";
const jumpTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" });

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

const lifePeekRequests = new WeakMap();
function useLifePeek(data, rep) {
  useOwnTick();
  const [peek, setPeek] = useState(null);
  const stamp = ownStamp;
  useAsync(async (alive) => {
    let m = lifePeekRequests.get(rep);
    if (!m || m.stamp !== stamp) {
      m = { stamp, req: fetchContent("life", { ...chartOf(data, rep), peek: true, holder: payHolder() }, "一生命书") };
      lifePeekRequests.set(rep, m);
    }
    const c = await m.req.catch(() => null);
    if (!alive() || !c?.ready) return;
    setPeek(c);
    publishPeek("life", { lines: c.lines, size: c.size, said: freeSaid(rep) });
  }, [rep, stamp]);
  return peek;
}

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
        ? html`<${Bu} block size="large" onClick=${() => go("main")}>回到命盘<//>`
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

function LifeBlock({ b }) {
  if (b.basis) return null;
  return html`<${React.Fragment}>
    ${b.h && html`<h4><${Rich} s=${b.h} />${b.now && html`<span className="cap">现在</span>`}</h4>`}
    ${b.text && paras(b.text).map((x, i) => html`<p key=${i}><${Rich} s=${x} /></p>`)}
  <//>`;
}

function LifeReader({ data, rep, chartKey, tick }) {
  const [at, setAt] = useState("");
  const [toc, setToc] = useState(false);
  const root = useRef(null);
  const line = useRef(null);
  const nav = useRef(null);
  const pending = useRef(null);
  const [book, bookErr] = useAsync(() => fetchContent("life", { ...chartOf(data, rep), holder: payHolder() }, "一生命书"), [chartKey, rep, tick], { keep: true });
  const err = bookErr?.message || "";
  useReadingSpot({ ready: book?.ready, root, line, nav, storeKey: LIFE_AT + chartKey, onSection: setAt }, [book, chartKey]);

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
        <h3>${s.title}${s.gz && html`<b><${Gz} s=${s.gz} /></b>`}${s.gods && html`<span className="lb-gods"><${Rich} s=${s.gods.join(" ")} /></span>`}${s.now && html`<span className="cap">现在</span>`}</h3>
        ${s.blocks.map((b, i) => html`<${LifeBlock} key=${i} b=${b} />`)}
      </article>`)}
      <${BasisAll} parts=${c.sections.flatMap((s) => s.blocks.filter((b) => b.basis).map((b) => [s.title, b.basis]))} />
    </section>`)}
    <div className="no-print lb-end"><${Bu} block size="large" onClick=${printBook}>导出 PDF<//></div>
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
