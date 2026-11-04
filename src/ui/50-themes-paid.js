// ---------------------------------------------------------------------------
// 四个生活主题：免费版每个主题一句倾向 + 命盘依据（engine/themes.js）；
// 完整版是付费内容，只在服务器上生成（POST /api/content/themes，见 paid/），页面里没有这些文字。
// 线上没开登录时显示“即将开放”；本机默认有预览按钮，方便检查完整版内容（ACCOUNT=1 启动时走真实流程）。
// ---------------------------------------------------------------------------
const FULL_INCLUDES = ["每天一句：今天适合把力气花在哪，解锁后放在页面最上面",
  "不顺的时候，每一种难事都能选来看",
  "事业、财运、感情、人际：你的优势、要留意的地方、具体怎么做",
  "每一块不顺的时候怎么办",
  "今年 12 个月：每个月宜什么，哪几个月适合发力",
  "你命盘里的十神组合：是什么搭配、在哪一柱、怎么用",
  "哪几段要多花些力气、怎么准备，每 10 年的事业、感情和心态"];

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

function FullTheme({ title, t }) {
  const list = (label, items) => items.length > 0 && html`<${React.Fragment}><h4>${label}</h4><ul>${items.map((x, i) => html`<li key=${i}>${x}。</li>`)}</ul><//>`;
  return html`<div className="full-theme">
    <h3>${title}</h3>
    ${t.deep.map((x, i) => html`<p key=${i} className="ft-deep">${x}</p>`)}
    ${list("不顺的时候", t.hard)}
    ${list("你的优势", t.strengths)}
    ${list("可以留意的地方", t.cautions)}
    ${list("建议", t.advice)}
    <h4>今年</h4><p>${t.year}</p>
    <${Basis}>${t.basis}<//>
  </div>`;
}

function Themes({ data, rep }) {
  const free = useMemo(() => themesFree(rep, data.input.sex), [rep, data]);
  return html`
  <section id="themes">
    <p className="eyebrow">四个生活主题</p>
    <h2>事业、财运、感情、人际</h2>
    ${free.hourUnknown && html`<p className="lead">不知道出生时间，少了时柱，这几条可能不全。</p>`}
    <div className="th-grid">
      ${THEMES.map(({ key, title }) => html`<div className="th-card" key=${key}>
        <h3>${title}</h3>
        <p>${free[key].line}</p>
        ${free[key].more.map((x, i) => html`<p key=${i} className="th-more">${x}</p>`)}
        <p className="cap">命盘依据：${free[key].sign}</p>
      </div>`)}
    </div>
    ${!data.sample && html`<${Feedback} data=${data} part="themes" question="这四条，和你对得上吗？" />`}
  </section>`;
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
  useEffect(() => { setFull(null); setState("idle"); }, [rep]);
  // spend：客户点了“解锁”才是 true，服务器这时才扣额度；打开页面自动读已解锁的那张不扣
  const load = async (spend = false) => {
    setState("loading");
    try {
      setFull(await fetchContent("themes", { ...chartOf(data, rep), spend }, "完整版"));
      setState("idle");
      if (spend) acct.refresh();
    } catch (e) {
      if (e.need === "login") { setState("idle"); acct.askLogin(e.message); return; }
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
  return { full, state, load };
}

// 页面最上面的“今天”：买了完整版以后才有，每天打开都不一样
function Today({ paid }) {
  const t = paid.full?.today;
  if (!t) return null;
  return html`<section id="today" className="today">
    <p className="today-head"><b>今天</b><span>${t.date} · <${Gz} s=${t.gz} />日</span>${t.weather && html`<span className=${"wx wx-" + t.hits}>${t.weather}</span>`}</p>
    <p className="today-say">${t.note}</p>
    <p className="cap">按今天的干支和你的日主算，每天更新。</p>
  </section>`;
}

// 完整版还没解锁时，这块按账号状态说下一步该做什么
function UnlockAction({ data, paid }) {
  const acct = useContext(AcctCtx);
  if (acct.preview) return html`<${React.Fragment}>
    <${Button} color="primary" variant="filled" onClick=${() => paid.load()}>预览完整版<//>
    <p className="cap" style=${{ marginTop: 8 }}>这个按钮只在本机出现，用来检查内容。</p>
  <//>`;
  if (!acct.open) return html`<p className="cap">即将开放</p>`;
  if (!acct.user) return html`<${Button} color="primary" variant="filled" onClick=${() => acct.askLogin("登录后，才能解锁完整版")}>登录后解锁<//>`;
  if (data.sample) return html`<p className="cap">这是示例命盘。排出你自己的命盘后，就能解锁。</p>`;
  const pts = acct.user.member?.active?.pointsLeft ?? 0, need = acct.costs?.themes.points ?? 20;
  const byPoints = pts >= need;
  if (!byPoints && acct.user.credits < 1) return html`<${React.Fragment}>
    <${Button} color="primary" variant="filled" onClick=${acct.openCredits}>开会员或买额度<//>
    <p className="cap" style=${{ marginTop: 8 }}>解锁一张命盘用 ${need} 积分或 1 次额度，解锁后一直能看。</p>
  <//>`;
  return html`<${React.Fragment}>
    <${Button} color="primary" variant="filled" onClick=${() => paid.load(true)}>${byPoints ? `用 ${need} 积分解锁这张命盘` : "用 1 次额度解锁这张命盘"}<//>
    <p className="cap" style=${{ marginTop: 8 }}>${byPoints ? `会员积分还剩 ${pts}。` : `还剩 ${acct.user.credits} 次。`}解锁和查看时，会把四柱、性别和大运发到服务器生成文字，不保存这些内容，只记下由它们算出的摘要，用来认出这张命盘。</p>
  <//>`;
}

function FullVersion({ data, rep, paid }) {
  const { full, state } = paid;
  return html`
  <section id="full">
    <p className="eyebrow">完整版</p>
    <h2>按你的命盘，每一块细讲</h2>
    ${state === "loading"
      // 等服务器生成完整版时：四个主题各一块骨架屏（Ant Design Skeleton），内容到了再替换
      ? html`<div className="full-loading" aria-busy="true" aria-label="正在生成完整版">
          ${THEMES.map(({ key }) => html`<div className="full-theme" key=${key}><${Skeleton} active title=${{ width: "20%" }} paragraph=${{ rows: 4 }} /></div>`)}
        </div>`
      : full
      ? html`<${React.Fragment}>
          ${THEMES.map(({ key, title }) => html`<${FullTheme} key=${key} title=${title} t=${full[key]} />`)}
          <div className="full-theme">
            <h3>今年 12 个月</h3>
            <p className="ft-deep">按节气分月，${full.months.year} 年（${full.months.gz}年）从 2 月立春算起，到明年立春前为止。每个月只说适合把力气花在哪，具体会发生什么，没法提前说准。</p>
            ${full.months.best.length > 0 && html`<p className="ft-deep">最适合发力的：${full.months.best.join("、")}。</p>`}
            ${full.months.slow.length > 0 && html`<p className="ft-deep">宜缓一缓、打基础的：${full.months.slow.join("、")}。</p>`}
            <ul className="mo-list">${full.months.list.map((m) => html`<li key=${m.gz} className=${m.now ? "now" : ""}>
              <span className="mo-date">${m.from}–${m.to}${m.now ? " · 现在" : ""}<b>${m.gz}</b></span>
              <p>${m.weather && html`<span className=${"wx wx-" + m.hits}>${m.weather}</span>`}${m.note}</p>
            </li>`)}</ul>
            ${!data.sample && html`<${Feedback} data=${data} part="months" question="已经过去的几个月，和你的经历对得上吗？" />`}
          </div>
          <div className="full-stages">
            <h3>每 10 年里的事业和感情</h3>
            ${full.stages.map((s) => html`<div className=${"st" + (s.now ? " now" : "")} key=${s.ages}>
              <span className="st-age">${s.ages}${s.now ? " · 现在" : ""}<b>${s.gz}</b></span>
              <div><p>${s.labels ? s.labels[0] : "事业"}：${s.career}</p><p>${s.labels ? s.labels[1] : "感情"}：${s.love}</p>${s.mind && html`<p>心态：${s.mind}</p>`}</div>
            </div>`)}
          </div>
          <div className="full-theme">
            <h3>你命盘里的十神组合</h3>
            ${full.combos.length
              ? html`<${React.Fragment}>
                  <p className="ft-deep">十神不只看多少，还看怎么搭配。下面是你命盘里最明显的${full.combos.length > 1 ? ` ${full.combos.length} 种` : "一种"}搭配，每条都写了在哪一柱。</p>
                  ${full.combos.map((c) => html`<div className="cb" key=${c.name}>
                    <h4>${c.name}</h4>
                    <p className="cb-where">${c.where}</p>
                    <p>${c.what}</p>
                    <p>${c.life}</p>
                    <p><b>可以这样用</b>：${c.use}</p>
                  </div>`)}
                <//>`
              : html`<p className="ft-deep">你命盘里的十神分得比较散，没有特别突出的搭配。好处是不容易被某一种习惯带着走，更看你自己选的方向。</p>`}
            ${!data.sample && html`<${Feedback} data=${data} part="combos" question="这几种搭配，和你对得上吗？" />`}
          </div>
          <div className="full-theme">
            <h3>不顺的时候</h3>
            <h4>哪几段要多花些力气</h4>
            ${full.comfort.lows.length > 0 && html`<p className="cap">这几段宜蓄力，或者变动多。提前知道，就能提前准备。</p>`}
            ${full.comfort.lows.length
              ? html`<ul className="periods">${full.comfort.lows.map((p) => html`<li key=${p.ages}>${p.ages}<b>${p.gz}</b>${p.now ? "（现在）" : ""}${p.note}</li>`)}</ul>`
              : html`<p>从现在往后，没有哪一段特别费力。不顺多半是一阵子的事，不是一整段。</p>`}
            ${full.comfort.less && html`<${React.Fragment}><h4>不顺时少做的事</h4><p>${full.comfort.less}</p><//>`}
            <h4>写给你的话</h4>
            ${full.comfort.letter.map((x, i) => html`<p key=${i} className="ft-deep">${x}</p>`)}
          </div>
        <//>`
      : html`<div className="lock">
          <h3>完整版会细讲</h3>
          <ul>${FULL_INCLUDES.map((x) => html`<li key=${x}>${x}</li>`)}</ul>
          <${UnlockAction} data=${data} paid=${paid} />
          ${state !== "idle" && state !== "loading" && html`<p className="cap" style=${{ marginTop: 8 }}>${state}。</p>`}
          <${ShanShui} className="lock-ss" />
        </div>`}
  </section>`;
}

// 选一种难事：按你的命盘，你最常用的几种想法会怎么看。
// 免费版每张命盘能选一种（话在服务器上生成，页面源代码里没有）；买了完整版以后随便切换。
// 选过哪一种记在这个标签页里（sessionStorage），刷新后还是那一种；读写失败就当没选过
const SCENE_KEY = "bazi-scene";
const sceneLoad = (id) => { try { return JSON.parse(sessionStorage.getItem(SCENE_KEY) || "{}")[id] || null; } catch { return null; } };
const sceneSave = (id, key) => { try { const all = JSON.parse(sessionStorage.getItem(SCENE_KEY) || "{}"); all[id] = key; sessionStorage.setItem(SCENE_KEY, JSON.stringify(all)); } catch {} };
function ScenePicker({ data, rep, paid }) {
  const acct = useContext(AcctCtx);
  const band = ageBand(data.result.solarDate.year, data.result.currentYear);
  const keys = SCENE_KEYS[band];
  const id = JSON.stringify(data.input);
  const [picked, setPicked] = useState(() => sceneLoad(id));
  const [free, setFree] = useState(null); // 免费拿到的那一种
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const full = paid.full;
  const get = async (key) => {
    setBusy(true); setErr(null);
    try { setFree(await fetchContent("scene", { ...chartOf(data, rep), scene: key }, "这一段")); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  };
  useEffect(() => { const k = sceneLoad(id); setPicked(k); setFree(null); setErr(null); if (k && !full) get(k); }, [id]);
  const choose = (key) => {
    if (acct.open && !acct.user) { acct.askLogin("登录后，才能选一种难事来看"); return; }
    if (busy || (!full && picked && picked !== key)) return;
    setPicked(key); sceneSave(id, key);
    if (!full) get(key);
  };
  const shown = full ? full.council.scenes.find((x) => x.key === picked) : free?.scene;
  const loudest = full ? full.council.loudest : free?.loudest;
  const locked = !full && picked;
  return html`<div className="cf-block">
    <h3>你现在遇到的是哪种难事？</h3>
    <p className="cap">选一种，看看按你的命盘，你最常用的几种想法会怎么看。${full ? "" : "免费版能选一种，完整版能看全部。"}</p>
    <div className="cf-chips" role="group" aria-label="选一种难事">
      ${keys.map((k) => html`<button type="button" key=${k} className="cf-chip" aria-pressed=${picked === k}
        disabled=${locked && picked !== k} onClick=${() => choose(k)}>${SCENE_ASK[k]}</button>`)}
    </div>
    ${busy && html`<${Skeleton} active title=${false} paragraph=${{ rows: 3 }} />`}
    ${err && html`<p className="cap" style=${{ marginTop: 8 }}>${err}。</p>`}
    ${!busy && shown && html`<${React.Fragment}>
      <p className="ft-deep" style=${{ marginTop: 10 }}>你命盘里分量最重的是${loudest.join("、")}。遇到这种事，你最先冒出来的多半是这几种想法。最后一句来自你平时少用的那种倾向，换个角度供你参考。</p>
      <ul className="cc-list">${shown.voices.map((x) => html`<li key=${x.god} className=${x.quiet ? "cc-quiet" : ""}>
        <span className="cc-god">${x.god}<small>${x.tag}</small>${x.quiet && html`<small>平时少用</small>`}</span>
        <span>${x.line}</span>
      </li>`)}</ul>
      <p className="cap" style=${{ marginTop: 8 }}>不用每句都照做。看清自己是从哪个角度在想，心里就不那么乱。${locked ? "其他几种难事，完整版里都能看。" : ""}</p>
      ${!data.sample && html`<${Feedback} data=${data} part="council" question="这几句，像你平时会想的吗？" />`}
    <//>`}
  </div>`;
}

// 难的时候：很多人是在不顺时来看命盘的。按格局说容易被什么卡住、先做什么；按喜用神说怎么回血；再看现在这段大运（engine/themes.js 的 comfortFree）
function Comfort({ data, rep, paid }) {
  const c = useMemo(() => comfortFree(rep), [rep]);
  return html`
  <section id="comfort">
    <p className="eyebrow">不顺的时候</p>
    <h2>不顺的时候，看看这里</h2>
    <p className="lead">每个人都有卡住的时候。命盘说不准事情哪天转好，但能看出你通常卡在哪、做什么能缓过来。</p>
    <div className="cf">
      <div className="cf-block">
        <h3>你通常卡在哪</h3>
        <p>${c.stuck}</p>
      </div>
      <div className="cf-block">
        <h3>卡住时，先做这一件</h3>
        <p>${c.ease}</p>
      </div>
      <${ScenePicker} data=${data} rep=${rep} paid=${paid} />
      <div className="cf-block">
        <h3>做这些事能缓过来</h3>
        <p className="cap">${c.fromXiyong ? `按你的喜用神（${c.restore.map((r) => r.element).join("、")}）挑的，都是马上能做的小事：` : `你的命盘五行很集中，喜用神说法不一，先按你日主的${rep.me}来挑：`}</p>
        <dl className="cf-list">${c.restore.map((r) => html`<div key=${r.element}>
          <dt className=${"cf-el e-" + r.element}>${r.element}</dt>
          <dd><ul>${r.list.map((x) => html`<li key=${x}>${x}</li>`)}</ul></dd>
        </div>`)}</dl>
      </div>
      ${c.now && html`<div className="cf-block">
        <h3>你现在走到哪一段</h3>
        <p><span className=${"wx wx-" + c.now.hits}>${c.now.weather}</span>${c.now.text}</p>
        ${c.next && html`<p className="cap" style=${{ marginTop: 6 }}>${c.next.age} 岁换下一段大运，是“${c.next.weather}”${c.next.better ? "，助力比现在多" : ""}。</p>`}
      </div>`}
    </div>
    ${!data.sample && html`<${Feedback} data=${data} part="comfort" question="你卡住时的样子，这里说得对吗？" />`}
  </section>`;
}

