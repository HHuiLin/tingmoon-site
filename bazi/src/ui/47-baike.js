// ---------------------------------------------------------------------------
// 百科（#baike）：七天入门和词典放在一页，顶栏“定价”旁边进来，没排盘也能看。免费。
// 七天：每天一个词，排过盘就用这张盘举例；第一次打开的那天算第一天，记在这台设备上，今天那一行默认展开。
// 词典：engine/terms.js 的全部词条，可以搜；#baike/日主 直接停在这个词。/ci 是同一份词条的静态页，给搜索引擎和代理读。
// 动效用 35-motion.js 里按 beUI 移植的：标题逐字浮现、两栏的弹簧指示条、七天的单开手风琴。
// ---------------------------------------------------------------------------
const LEARN_KEY = "bazi-learn-start";
const LEARN_POS = { year: "年", month: "月", day: "日", hour: "时" };
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function learnDay() {
  const today = ymd(new Date());
  let start = today;
  try {
    start = localStorage.getItem(LEARN_KEY) || today;
    if (start === today) localStorage.setItem(LEARN_KEY, today);
  } catch {}
  const days = Math.round((new Date(today) - new Date(start)) / 864e5);
  return Math.max(0, Math.min(6, days));
}

// 每一课：标题、讲哪个词、这张盘上的例子（几句话，词典里的词会变成可以点开的解释）
const LESSON_HEADS = [["哪个字是你", "日主"], ["五行的相生和相克", "五行"], ["别的字对你是什么", "十神"], ["地支里藏着什么", "藏干"], ["十年一段的大运", "大运"], ["今年的干支", "流年"], ["读出自己的一句", "格局"]];
function learnLessons(rep) {
  if (!rep) return LESSON_HEADS.map(([title, term]) => ({ title, term, lines: [] }));
  const t = Object.fromEntries(rep.table.filter((x) => x && !x.unknown).map((x) => [x.key, x]));
  const d = t.day, m = t.month;
  const same = (g) => GAN.indexOf(g) % 2 === GAN.indexOf(d.gan) % 2;
  const rel = (name) => rep.relations.find((r) => r.names.includes(name));
  const two = (s) => s.split(" · ");
  const steps = rep.dayun || [];
  const now = rep.nowStep;
  const next = steps[steps.indexOf(steps.find((s) => s.isNow)) + 1] || null;
  const ganOf = ["year", "month", "hour"].filter((k) => t[k]);
  const y = rep.year;
  const [yg, yz] = two(y.shishen);
  return [
    { title: "哪个字是你", term: "日主", lines: [
      `你的日柱是${d.gan}${d.zhi}，日主是${d.gan}，属${d.ganEl}。`,
      `后面六天说的，都是别的字和这个${d.gan}的关系。`,
    ] },
    { title: "五行的相生和相克", term: "五行", lines: [
      `你是${rep.me}。放到你身上，五种关系是：`,
    ], list: [...rep.relations.map((r) => `${r.label}：${r.element}。${r.picture}。`), `和你同类：${rep.me}。`] },
    { title: "别的字对你是什么", term: "十神", lines: [
      ganOf.map((k) => `${LEARN_POS[k]}干${t[k].gan}是${t[k].shishen}`).join("，") + "。",
      ...(rel(m.shishen) ? [`拿月干${m.gan}来看：它属${m.ganEl}，是${rel(m.shishen).label}的字，阴阳和你${same(m.gan) ? "相同" : "相反"}，所以叫${m.shishen}。`] : []),
    ] },
    { title: "地支里藏着什么", term: "藏干", lines: [
      `月支${m.zhi}属${m.zhiEl}，里面藏着${m.canggan.join("、")}，对你分别是${m.cangShishen.join("、")}。`,
      `月支是你出生的季节，看格局就从这里的藏干开始。`,
    ] },
    { title: "十年一段的大运", term: "大运", lines: now ? [
      `你现在走的是${now.gz}运，${now.ages}。天干对你是${two(now.shishen)[0]}，地支对你是${two(now.shishen)[1]}。`,
      ...(next ? [`${next.startYear} 年换成${next.gz}运。`] : []),
    ] : steps.length ? [
      `你的第一步大运从 ${steps[0].startAge} 岁开始，是${steps[0].gz}运。天干对你是${two(steps[0].shishen)[0]}，地支对你是${two(steps[0].shishen)[1]}。`,
    ] : [] },
    { title: "今年的干支", term: "流年", lines: [
      `${y.year} 年是${y.gz}年。天干对你是${yg}，地支对你是${yz}。`,
      y.chong.length ? `今年的${y.gz[1]}和你${y.chong.map((c) => c.pos).join("、")}的${y.chong[0].zhi}相冲，这一年变动会多一些。` : `今年的${y.gz[1]}和你命盘里的地支没有相冲。`,
    ] },
    { title: "读出自己的一句", term: "格局", lines: [
      `把前六天连起来：你是${d.gan}${d.ganEl}，生在${m.zhi}月，${rep.xiyong.deling ? "得令" : "不得令"}，按月令定下的是${rep.geju.name}。` +
        (now ? `现在走${now.gz}运，` : "") + `今年是${y.gz}年。`,
    ] },
  ];
}

const NUM = "一二三四五六七";
const BAIKE_TABS = [{ id: "seven", title: "七天" }, { id: "ci", title: "词典" }];
const termOfHash = () => { try { return decodeURIComponent((location.hash.match(/^#baike\/(.+)$/) || [])[1] || ""); } catch { return ""; } };

function BaikePage({ data, go }) {
  const rep = useMemo(() => (data ? buildReport(data.result, data.result.solarDate.year, data.result.currentYear) : null), [data]);
  const [tab, setTab] = useState(() => (termOfHash() ? "ci" : "seven"));
  // 从报告里点“想系统学”或词条链接进来：网址变了，这一页要跟着换到对应的栏
  useEffect(() => {
    const f = () => { if (termOfHash()) setTab("ci"); else if (/^#(learn|baike)$/.test(location.hash)) setTab("seven"); };
    addEventListener("popstate", f);
    addEventListener("hashchange", f);
    return () => { removeEventListener("popstate", f); removeEventListener("hashchange", f); };
  }, []);
  return html`<section id="baike">
    <${TextReveal} as="h2" text="百科" />
    <${SpringTabs} label="百科" items=${BAIKE_TABS} value=${tab} onPick=${setTab} />
    <div className="bk-body">
      ${tab === "seven" ? html`<${Seven} rep=${rep} sample=${!data || data.sample} go=${go} />` : html`<${Ci} />`}
    </div>
  </section>`;
}

function Seven({ rep, sample, go }) {
  const today = useMemo(learnDay, []);
  const lessons = useMemo(() => (rep && !sample ? learnLessons(rep) : learnLessons(null)), [rep, sample]);
  const items = lessons.map((l, i) => ({
    id: i,
    title: html`<span className=${"d7" + (i < today ? " done" : "")}><span className="d7-n">${NUM[i]}</span>${l.title}</span>`,
    body: html`<div className="d7-body">
      <p><b className="d7-term">${l.term}</b>${TERMS[l.term]}</p>
      ${l.lines.map((s, k) => html`<p key=${k}><${Rich} s=${s} /></p>`)}
      ${l.list && html`<ul>${l.list.map((s) => html`<li key=${s}>${s}</li>`)}</ul>`}
    </div>`,
  }));
  return html`<${React.Fragment}>
    <${Accordion} items=${items} first=${today} />
    ${sample && html`<div className="d7-own">
      <p>排出自己的命盘，每天的例子就换成你的。</p>
      <${Bu} onClick=${() => go("main")}>填我的出生信息<//>
    </div>`}
  <//>`;
}

function Ci() {
  const [q, setQ] = useState("");
  const all = useMemo(() => Object.entries(TERMS), []);
  const w = q.trim();
  const list = w ? all.filter(([k, v]) => k.includes(w) || v.includes(w)) : all;
  // #baike/日主：停在这个词，词名用朱色标出来
  const [hit, setHit] = useState(termOfHash);
  useEffect(() => {
    const f = () => setHit(termOfHash());
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  // 等外层换页时的滚动定位做完（它在这之后执行），下一帧再停到这个词
  useEffect(() => {
    if (!hit) return;
    const f = requestAnimationFrame(() => document.getElementById("ci-" + hit)?.scrollIntoView({ block: "center" }));
    return () => cancelAnimationFrame(f);
  }, [hit]);
  return html`<${React.Fragment}>
    <label className="ci-find"><span className="sr">查一个词</span>
      <input type="search" value=${q} placeholder="查一个词" autoComplete="off" onInput=${(e) => setQ(e.target.value)} />
    </label>
    ${list.length ? html`<dl className="ci">${list.map(([k, v]) => html`<${React.Fragment} key=${k}>
      <dt id=${"ci-" + k} className=${k === hit ? "hit" : ""}>${k}</dt><dd>${v}</dd>
    <//>`)}</dl>` : html`<p className="ci-none">没有找到这个词。</p>`}
  <//>`;
}
