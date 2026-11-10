// ---------------------------------------------------------------------------
// 合盘（#pair）：两个人的四柱放在一起，一项一项对比，并说清楚谁是谁、谁照顾谁。内容和算法在 engine/pair.js。
// 两种来源：
//   1. TA 在身边：在这台手机上把 TA 的出生信息填全（日期、时分秒、性别、出生地），马上看。TA 的信息只在浏览器里算，不上传；记在这台设备上，下次打开还在。
//   2. TA 不在身边：发一个链接给 TA。链接里只有一个随机编号；TA 打开后登录、填好自己的出生信息，点“加入”，两个人就都能看合盘，
//      不用再填对方的信息。服务器只存四柱、性别、大运，不存生日和出生地，30 天后删除（functions/api/pair/[[path]].js）。
//   加入以后，两个人能看到对方的四柱和合盘结果，看不到生日、出生地：加入前页面上写明了。
// 发起人和加入的人各拿一个凭证，只存在各自的浏览器里（localStorage），服务器只存凭证的摘要
// ---------------------------------------------------------------------------
const PAIR_STORE = "bazi-pair-v1";
const pairLoad = () => { try { const j = JSON.parse(localStorage.getItem(PAIR_STORE)); return Array.isArray(j) ? j : []; } catch { return []; } };
const pairSave = (list) => { try { localStorage.setItem(PAIR_STORE, JSON.stringify(list.slice(0, 100))); } catch {} };
// “TA 在身边”填的那个人：也记在这台设备上（只在浏览器里，不上传），下次打开直接显示；点“再看一个人”只是回到首页，记录留在“我的合盘”里
const TA_KEY = "bazi-pair-ta-v1";
const taLoad = () => {
  try {
    const j = JSON.parse(localStorage.getItem(TA_KEY));
    if (!j || j.v !== 1 || !j.input) return null;
    return { input: j.input, result: paiPan(j.input), name: j.name, relation: j.relation, me: j.me || null };
  } catch { return null; }
};
const taSave = (ta, relation) => {
  try {
    const next = ta ? JSON.stringify({ v: 1, input: ta.input, name: ta.name, relation, me: ta.me || null }) : "";
    const prev = localStorage.getItem(TA_KEY) || "";
    if (prev === next) return;
    if (next) localStorage.setItem(TA_KEY, next); else localStorage.removeItem(TA_KEY);
  } catch { return; }
  dispatchEvent(new Event("bazi-ta"));
};
function usePairTa() {
  const [ta, setTa] = useState(taLoad);
  const [relation, setRelation] = useState(() => taLoad()?.relation || "lover");
  useEffect(() => {
    const f = () => { const n = taLoad(); setTa(n); if (n?.relation) setRelation(n.relation); };
    addEventListener("bazi-ta", f);
    return () => removeEventListener("bazi-ta", f);
  }, []);
  const saveTa = (next) => { setTa(next); if (next?.relation) setRelation(next.relation); taSave(next, next?.relation || relation); };
  const saveRel = (rel) => { setRelation(rel); if (ta) taSave(ta, rel); };
  return { ta, relation, saveTa, saveRel };
}
const pairRemember =(rec) => pairSave([rec, ...pairLoad().filter((x) => x.id !== rec.id)]);
const pairForget = (id) => pairSave(pairLoad().filter((x) => x.id !== id));
// 当面填的合盘也进“我的合盘”。记下当时用的是谁的命盘，这台设备上换了命盘后，旧记录里的“你”也不会变成另一个人
const sameBirth = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const birthText = (i) => `${i.calendar === "solar" ? "" : "农历 "}${i.year} 年 ${i.month} 月 ${i.day} 日`;
function useRememberTa(ta, relation, data) {
  const me = data.sample ? null : ta?.me || data.input;
  const taSig = ta ? JSON.stringify(ta.input) : "", meSig = me ? JSON.stringify(me) : "";
  useEffect(() => {
    if (!taSig || !meSig) return;
    pairRemember({ id: "ta:" + JSON.stringify([me, ta.input]), ta: true, input: ta.input, me, name: ta.name?.trim() || "", relation, at: Date.now() });
  }, [taSig, ta?.name, relation, meSig]);
}
// 打开的是旧记录、当时用的是另一份命盘时，这一页的“你”按当时那份算
function pairMeOf(ta, data, rep) {
  if (!ta?.me || sameBirth(ta.me, data.input)) return { data, rep };
  try {
    const d = { input: ta.me, result: paiPan(ta.me) };
    return { data: d, rep: buildReport(d.result, d.result.solarDate.year, d.result.currentYear) };
  } catch { return { data, rep }; }
}
// 邀请里的那一对：近三周只在「近期关系」里看。合盘页不再放这一段。
let inviteNear = null;
const setInviteNear = (next) => { inviteNear = next; dispatchEvent(new Event("bazi-invite-near")); };
function useInviteNear() {
  const [v, setV] = useState(inviteNear);
  useEffect(() => {
    const f = () => setV(inviteNear);
    addEventListener("bazi-invite-near", f);
    return () => removeEventListener("bazi-invite-near", f);
  }, []);
  return v;
}
const pillarKey = (chart) => ["year", "month", "day", "hour"].map((k) => {
  const p = chart?.pillars?.[k];
  return p ? p.gan + p.zhi : "-";
}).join("");
const pairApi = async (path, body) => {
  // 断网时 fetch 抛出的是英文的 “Failed to fetch”，换成一句人话
  const payload = body === undefined ? undefined : { ...body, holder: payHolder() };
  const res = await fetch("/api/pair" + path, payload === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) })
    .catch(() => { throw new Error("网络不太好，过一会儿再试"); });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(j.error || "网络不太好，过一会儿再试"), { status: res.status, need: j.need });
  return j;
};
const sha256Hex = async (text) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");
// 这一对的摘要：和服务器一样，两张命盘各算一串、排序后拼起来。本机填的和邀请里的同一对人，摘要一样，解锁一次两边都认
const pairKey = async (a, b) => sha256Hex("pair|" + [await chartKeyInBrowser(a), await chartKeyInBrowser(b)].sort().join("|"));
const PAIR_REL_LABEL = Object.fromEntries(PAIR_RELATIONS.map((r) => [r.value, r.label]));
const personOfData = (data, rep, name) => ({ name, rep, sex: data.input.sex, birthYear: data.result.solarDate.year });
const personOfChart = (chart, name) => ({ name, rep: repOfChart(chart), sex: chart.sex, birthYear: chart.birthYear });
const EL_VAR = { 木: "wood", 火: "fire", 土: "earth", 金: "metal", 水: "water" };
const REL_CLASS = { 合: "he", 半合: "he", 同: "tong", 冲: "chong", 刑: "chong", 害: "chong", 破: "chong", 生: "sheng", 管: "guan" };

function PairRelation({ relation, onChange, label = "你们是什么关系" }) {
  return html`<div className="pm-rel">
    <h3>${label}</h3>
    <div className="cf-chips" role="group" aria-label=${label}>
      ${PAIR_RELATIONS.map((r) => html`<button type="button" key=${r.value} className="cf-chip" aria-pressed=${relation === r.value} onClick=${() => onChange(r.value)}>${r.label}</button>`)}
    </div>
  </div>`;
}

// 一对字之间的关系标记：点开看这一对具体是什么，再加一句这种关系的通用解释
function RelBadge({ r, nm }) {
  const dir = r.dir ? (r.kind === "生" ? (r.dir === "ab" ? "是你这边在滋养对方那边。" : "是对方这边在滋养你这边。") : r.dir === "ab" ? "是你这边更常管着对方那边。" : "是对方这边更常管着你这边。") : "";
  return html`<${Tip} className=${"rel rel-" + REL_CLASS[r.kind]} title=${r.name} text=${nm(dir) + TERMS[r.kind]}>${r.kind}<//>`;
}

// 两个人的命盘各一张：十神、天干、地支、地支里的主要十神，和主页的命盘同一套叫法
function PairCharts({ me, ta, tn }) {
  const one = (p, who) => html`<div className="pm-chart" key=${who}>
    <p className="pm-chart-h">${who}</p>
    <div className="pm-ct">
      <span></span>${["年", "月", "日", "时"].map((x) => html`<span key=${x} className="pm-ch">${x}</span>`)}
      <span className="pm-k"><${Term} t="十神" /></span>${p.rep.table.map((t) => html`<span key=${t.key}>${t.unknown ? "—" : t.shishen}</span>`)}
      <span className="pm-k">天干</span>${p.rep.table.map((t) => html`<span key=${t.key} className="pm-gz">${t.unknown ? "—" : html`<${Gz} s=${t.gan} />`}</span>`)}
      <span className="pm-k">地支</span>${p.rep.table.map((t) => html`<span key=${t.key} className="pm-gz">${t.unknown ? "—" : html`<${Gz} s=${t.zhi} />`}</span>`)}
      <span className="pm-k">支神</span>${p.rep.table.map((t) => html`<span key=${t.key}>${t.unknown ? "—" : t.cangShishen[0]}</span>`)}
    </div>
  </div>`;
  return html`<div className="pm-charts">${one(me, "你")}${one(ta, tn)}</div>`;
}

// 左右对比条：中间是名字，左边是你、右边是 TA，条的长度按占比
function PairBars({ rows, tn }) {
  const max = Math.max(1, ...rows.flatMap((r) => [r.a, r.b]));
  const tag = (t) => t && html`<i className=${"pm-tag " + (t === "最强" ? "hi" : "lo")}>${t}</i>`;
  return html`<div className="pm-bars">
    <div className="pm-bh"><span>你</span><span>${tn}</span></div>
    ${rows.map((r) => html`<div className="pm-bar" key=${r.key}>
      <span className="pm-n">${r.a}%${tag(r.aTag)}</span>
      <span className="pm-track l"><b style=${{ width: (r.a / max) * 100 + "%", background: r.color }} /></span>
      <span className="pm-mid">${r.mid}</span>
      <span className="pm-track r"><b style=${{ width: (r.b / max) * 100 + "%", background: r.color }} /></span>
      <span className="pm-n r">${tag(r.bTag)}${r.b}%</span>
    </div>`)}
  </div>`;
}

// 合盘的详细解读是付费内容，在服务器上生成（paid/pair-full.js）。页面里直接算的只有：搭配类型、一句话、两个人的命盘。
// req(spend, relation)：向服务器要详细解读（本机填的两个人发两张命盘；邀请里的两个人发凭证）；keyOf()：这一对的摘要，用来认出解锁过的
function usePairFull({ req, keyOf, relation, reset, tn, said }) {
  const acct = useContext(AcctCtx);
  const [d, setD] = useState(null);
  const [state, setState] = useState("idle");
  const peekGen = useRef(0);
  const ownTick = useOwnTick();
  useEffect(() => { setD(null); setState("idle"); }, [reset]);
  const load = async (spend = false, rel = relation) => {
    setState("loading");
    try {
      const j = await req(spend, rel);
      if (j?.peek) { setState("idle"); return; }
      setD(j.detail);
      setState("idle");
      if (spend) acct.refresh();
    } catch (e) {
      if (e.need === "login") { setState("合盘还没开放"); return; }
      if (e.need === "credits") { setState("idle"); acct.refresh(); acct.openCredits(); return; }
      setState(e.message || "详细合盘没有加载出来，刷新页面再试一次");
    }
  };
  // 没解锁也先要开头几句。新的一句到了再换，不要先清掉，不然会闪成假横线。
  useEffect(() => {
    const gen = ++peekGen.current;
    let stop = false;
    req(false, relation, true).then((j) => {
      if (stop || gen !== peekGen.current || j?.peek !== true) return;
      const lines = (j.detail?.lines || []).map(pairNamer(tn || "TA")).filter(Boolean);
      if (lines.length) publishPeek("pair", { lines, said });
    }).catch(() => {});
    return () => { stop = true; };
  }, [reset, relation, tn]);
  // 解锁过的：打开就显示（不扣额度）；换了关系只重新生成，也不扣
  const unlocks = acct.user?.unlocks;
  useEffect(() => {
    if (d) { load(false, relation); return; }
    if (acct.preview || !unlocks?.length || !crypto.subtle) return;
    let stale = false;
    keyOf().then((keys) => { if (!stale && unlocks.some((u) => [].concat(keys).includes(u.chartKey) && u.module === "pair")) load(false, relation); });
    return () => { stale = true; };
  }, [reset, relation, unlocks?.length]);
  useEffect(() => {
    let stale = false;
    keyOf().then((keys) => {
      const ids = [].concat(keys);
      if (!stale && ids.some((k) => covers(ownRead(), k, "pair"))) load(false, relation);
    }).catch(() => {});
    return () => { stale = true; };
  }, [reset, ownTick]);
  return { d, state, load };
}

// 没解锁时看到的：四柱、五行、大运，下面是合盘长文的购买。近期关系在单独的标签里
function PairOpen({ me, ta, tn }) {
  const els = ["木", "火", "土", "金", "水"];
  const pct = (rep, e) => Math.round((rep.wuxing.find((x) => x.element === e)?.share || 0) * 100);
  const rows = els.map((e) => ({ key: e, a: pct(me.rep, e), b: pct(ta.rep, e), color: `var(--${EL_VAR[e]})`, mid: html`<${El} e=${e} />` }));
  const cell = (t, part) => (!t || t.unknown ? "—" : html`<${Gz} s=${t[part]} />`);
  return html`<${React.Fragment}>
    <div className="pm-sec">
      <h3>四柱</h3>
      <div className="pm-table pm-pillars">
        <div className="pm-tr pm-th"><span></span>${["年", "月", "日", "时"].map((x) => html`<span key=${x}>${x}</span>`)}</div>
        ${["gan", "zhi"].map((part) => html`<div className="pm-tr" key=${part}>
          <span className="pm-k">${part === "gan" ? "天干" : "地支"}</span>
          ${["year", "month", "day", "hour"].map((k) => {
            const a = me.rep.table.find((t) => t.key === k), b = ta.rep.table.find((t) => t.key === k);
            return html`<span key=${k} className="pm-pair">${cell(a, part)}<span className="cap">/</span>${cell(b, part)}</span>`;
          })}
        </div>`)}
      </div>
    </div>
    <div className="pm-sec">
      <h3>五行</h3>
      <${PairBars} tn=${tn} rows=${rows} />
    </div>
    <div className="pm-sec">
      <h3>大运</h3>
      <div className="pm-luck">
        ${[[me, "你"], [ta, tn]].map(([p, label]) => html`<div className="pm-lrow" key=${label}>
          <span className="pm-lk">${label}</span>
          ${p.rep.dayun.map((l) => html`<span key=${l.gz + l.startAge} className=${"pm-ls" + (l.isNow ? " now" : "")}>
            <small>${l.startAge} 岁</small><b className="pm-gz"><${Gz} s=${l.gz} /></b>
          </span>`)}
        </div>`)}
      </div>
    </div>
  <//>`;
}

function PairLocked({ full, onBuy }) {
  return html`<div className="pm-sec">
    <${BuyRow} id="pair" extra=${{ onPaid: onBuy }} />
    ${typeof full.state === "string" && full.state !== "idle" && full.state !== "loading" && html`<${Alert} type="error" message=${full.state} showIcon style=${{ marginTop: 14 }} />`}
  </div>`;
}

// 引擎里写的是“TA ”（前后可能带空格），换成对方的称呼，连空格一起去掉：“在 TA 身边”→“在小林身边”
const pairNamer = (tn) => (s) => (tn === "TA" ? String(s) : String(s).replace(/ ?TA ?/g, tn));

// 下面每一块是合盘结果里的一节：拿到整理好的数据 d、对方的称呼 tn、换称呼的函数 nm，只管显示

function PairWho({ me, ta, d, tn }) {
  return html`<div className="pm-sec">
    <h3>谁是谁</h3>
    <div className="pm-who">
      ${[[me, d.me, "你"], [ta, d.ta, tn]].map(([p, x, label]) => html`<div className="pm-card" key=${label}>
        <p className="pm-card-n">${label}</p>
        <p className="pm-card-gz"><${Gz} s=${x.gan + x.zhi} /></p>
        <p className="cap"><${Term} t="日主" />${" "}<b className=${"e-" + x.el}>${x.gan}${x.el}</b>，像${x.picture}</p>
        <p className="cap"><${Term} t="格局" />${" "}${x.geju}</p>
        <p className="cap">${label === "你" ? `对${tn}来说，你是` : `对你来说，${tn}是`}<${Term} t=${label === "你" ? d.roles.iGod : d.roles.tGod} /></p>
      </div>`)}
    </div>
  </div>`;
}

function PairRoles({ d, tn, nm }) {
  const row = (title, r, label) => html`<div className="pm-role">
    <p className="pm-role-k">${title}<span className="pm-role-who">${label[r.who === "both" ? 2 : r.who[0] === "a" ? 0 : 1]}</span></p>
    <p>${nm(r.text)}</p>
  </div>`;
  return html`<div className="pm-sec">
    <h3>在这段关系里：谁照顾谁</h3>
    <div className="pm-roles">
      ${row("谁照顾谁", d.roles.care, [`你照顾${tn}`, `${tn}照顾你`, "互相照顾"])}
      ${row("谁拿主意", d.roles.lead, ["你拿主意", `${tn}拿主意`, "商量着来"])}
    </div>
    <${Basis}><ul className="pm-basis">${[...d.roles.care.why, ...d.roles.lead.why].map((s) => html`<li key=${s}><${Rich} s=${nm(s)} /></li>`)}</ul><//>
  </div>`;
}

function PairOverview({ d, tn, nm }) {
  return html`<div className="pm-sec">
    <h3>综合对比</h3>
    <p className="cap">点中间的小标记，看这一对具体是什么关系。</p>
    <div className="pm-table">
      <div className="pm-tr pm-th"><span></span><span>你</span><span></span><span>${tn}</span></div>
      ${d.overview.map((o) => html`<div className="pm-tr" key=${o.key}>
        <span className="pm-k"><${Term} t=${o.key} /></span>
        <span className="pm-v"><${Gz} s=${o.a} /></span>
        <span className="pm-rel">${o.rel && html`<${RelBadge} r=${o.rel} nm=${nm} />`}</span>
        <span className="pm-v"><${Gz} s=${o.b} /></span>
      </div>`)}
    </div>
  </div>`;
}

function PairPillars({ d, tn, nm }) {
  return html`<div className="pm-sec">
    <h3>四柱对比</h3>
    <div className="pm-table pm-pillars">
      <div className="pm-tr pm-th"><span></span>${d.pillars.map((p) => html`<span key=${p.key}><${Term} t=${p.label} /></span>`)}</div>
      ${["gan", "zhi"].map((part) => html`<div className="pm-tr" key=${part}>
        <span className="pm-k">${part === "gan" ? "天干" : "地支"}</span>
        ${d.pillars.map((p) => (p.skipped ? html`<span key=${p.key} className="pm-v">—</span>`
          : html`<span key=${p.key} className="pm-pair"><${Gz} s=${p.a[part]} /><${RelBadge} r=${p[part + "Rel"]} nm=${nm} /><${Gz} s=${p.b[part]} /></span>`))}
      </div>`)}
    </div>
    <p className="cap" style=${{ marginTop: 6 }}>每格左边是你，右边是${tn}。</p>
    ${!d.hourOk && html`<p className="cap" style=${{ marginTop: 10 }}>有一方没填出生时间，没有时柱：四柱对比、“对未来的打算”这两项少看了一柱，五行和十神的占比也少算了一柱。</p>`}
  </div>`;
}

function PairWuxing({ d, tn, nm }) {
  const rows = d.wuxing.map((w) => ({ key: w.element, a: w.a, b: w.b, aTag: w.aTag, bTag: w.bTag, color: `var(--${EL_VAR[w.element]})`, mid: html`<${El} e=${w.element} />` }));
  return html`<div className="pm-sec">
    <h3><${Term} t="五行" />对比</h3>
    <${PairBars} tn=${tn} rows=${rows} />
    ${d.wuxingNotes.map((s) => html`<p key=${s} className="pm-note">${nm(s)}</p>`)}
  </div>`;
}

function PairGods({ d, tn }) {
  const rows = d.gods.map((g) => ({ key: g.god, a: g.a, b: g.b, aTag: g.aTag, bTag: g.bTag, color: "var(--copper)", mid: html`<${Term} t=${g.god} />` }));
  return html`<div className="pm-sec">
    <h3><${Term} t="十神" />对比</h3>
    <p className="cap">十神是 10 种性格倾向，占比越高，越习惯用那种方式想事、做事。点名字看解释。</p>
    <${PairBars} tn=${tn} rows=${rows} />
  </div>`;
}

const RichList = ({ items, nm }) => items.map((s) => html`<p key=${s}><${Rich} s=${nm(s)} /></p>`);
const BasisList = ({ items, nm }) => html`<${Basis}><ul className="pm-basis">${items.map((x) => html`<li key=${x}><${Rich} s=${nm(x)} /></li>`)}</ul><//>`;

function PairReading({ d, nm }) {
  return html`<div className="pm-sec">
    <h3>相处解读</h3>
    ${d.sections.map((s) => html`<div className="pm-block" key=${s.key}>
      <h4>${s.title}</h4>
      ${s.paras.map((x, i) => html`<p key=${i}><${Rich} s=${nm(x)} /></p>`)}
      ${s.basis.length > 0 && html`<${BasisList} items=${s.basis} nm=${nm} />`}
    </div>`)}
  </div>`;
}

function PairGoodRub({ d, nm }) {
  return html`<div className="pm-sec cf">
    <div className="cf-block"><h3>合得来的地方</h3><${RichList} items=${d.good} nm=${nm} /></div>
    <div className="cf-block"><h3>容易卡住的地方</h3><${RichList} items=${d.rub} nm=${nm} /></div>
    <div className="cf-block"><h3>相处时可以做的一件事</h3><p>${nm(d.tip)}</p></div>
  </div>`;
}

function PairLuck({ d, tn, nm }) {
  return html`<div className="pm-sec">
    <h3>一起走的路：<${Term} t="大运" />对照</h3>
    ${d.luck.now.map((s) => html`<p key=${s} className="pm-note"><${Rich} s=${nm(s)} /></p>`)}
    <div className="pm-luck">
      ${[[d.luck.a, "你"], [d.luck.b, tn]].map(([steps, label]) => html`<div className="pm-lrow" key=${label}>
        <span className="pm-lk">${label}</span>
        ${steps.map((l) => html`<span key=${l.gz + l.startAge} className=${"pm-ls" + (l.isNow ? " now" : "")}>
          <small>${l.startAge} 岁</small><b className="pm-gz"><${Gz} s=${l.gz} /></b><small>${l.year}</small>
        </span>`)}
      </div>`)}
    </div>
    <p className="cap" style=${{ marginTop: 6 }}>亮着的是现在走的那一步。每步 10 年，下面是开始的年份。</p>
  </div>`;
}

// 一周七格：记号的颜色和形状都表示这一天的相处，点开某天才显示文字，默认今天
const NEAR_TONE = { good: "靠近", calm: "平常", rough: "摩擦" };
const bjToday = () => { const t = new Date(Date.now() + 8 * 3600e3); return `${t.getUTCMonth() + 1} 月 ${t.getUTCDate()} 日`; };
function NearDays({ days, nm }) {
  const today = days.findIndex((d) => d.date === bjToday());
  const [pick, setPick] = useState(today >= 0 ? today : 0);
  const d = days[pick] || days[0];
  return html`<${React.Fragment}>
    <div className="near-seven" role="group" aria-label="这一周">
      ${days.map((x, i) => html`<button key=${x.date} type="button" className=${"lk-cell" + (i === pick ? " on" : "") + (i === today ? " now" : "")} aria-pressed=${i === pick} aria-label=${`${x.w}，${NEAR_TONE[x.tone] || "平常"}`} onClick=${() => setPick(i)}>
        <span className="lk-top">${x.w}</span>
        <span className="lk-gz"><span className=${"e-" + ganEl(x.gz[0])}>${x.gz[0]}</span><span className=${"e-" + zhiEl(x.gz[1])}>${x.gz[1]}</span></span>
        <i className=${"near-mark " + x.tone} aria-hidden="true"></i>
      </button>`)}
    </div>
    ${d && html`<p className="near-day"><${Rich} s=${nm(`${d.date}，${d.gz}日。${d.line}`)} /></p>`}
  <//>`;
}

function NearWeeks({ weeks, nm }) {
  return html`<div className="pm-wk-list">
    ${weeks.map((w) => html`<div className=${"pm-week " + w.mood} key=${w.label}>
      <p className="pm-wk">${w.label}<small>${w.range}</small></p>
      <p className="pm-wh">${w.head}</p>
      <p><${Rich} s=${nm(w.read)} /></p>
      <${NearDays} days=${w.days} nm=${nm} />
      <div className="near-two">
        <div><h4>可以做</h4><ul>${w.do.map((x) => html`<li key=${x}>${x}</li>`)}</ul></div>
        <div><h4>先别做</h4><ul>${w.skip.map((x) => html`<li key=${x}>${x}</li>`)}</ul></div>
      </div>
    </div>`)}
  </div>`;
}

function NearBody({ charts, relation, tn = "TA", reset = "" }) {
  const tick = useOwnTick();
  const on = memberOn(ownRead());
  const [weeks, setWeeks] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => {
    if (!on || !charts) { setWeeks(null); setErr(null); return; }
    let stop = false;
    setErr(null);
    pairApi("/weeks", { relation, a: charts.a, b: charts.b })
      .then((j) => { if (!stop) setWeeks(j.weeks); })
      .catch((e) => { if (!stop) { setWeeks(null); setErr(e.message || "近期关系没有加载出来，刷新页面再试一次"); } });
    return () => { stop = true; };
  }, [on, tick, relation, reset]);
  useEffect(() => {
    if (on || !charts) return;
    let stop = false;
    pairApi("/weeks", { relation, a: charts.a, b: charts.b, peek: true })
      .then((j) => {
        if (stop || j.peek !== true) return;
        const nm = pairNamer(tn);
        const weeks = (j.weeks || []).map((w) => ({ label: w.label, read: nm(w.read || "") })).filter((w) => w.read);
        if (weeks.length) publishPeek("month", { weeks });
      })
      .catch(() => {});
    return () => { stop = true; };
  }, [on, relation, reset, tn]);
  if (!on) return html`<${BuyRow} id="month" />`;
  if (err) return html`<${Alert} type="error" message=${err} showIcon />`;
  if (!weeks) return html`<p className="cap">正在写</p>`;
  return html`<${NearWeeks} weeks=${weeks} nm=${pairNamer(tn)} />`;
}

// 付费内容解锁后的全部章节
function PairFull({ me, ta, d, tn, nm }) {
  return html`<${React.Fragment}>
    <${PairWho} me=${me} ta=${ta} d=${d} tn=${tn} />
    <${PairRoles} d=${d} tn=${tn} nm=${nm} />
    <${PairOverview} d=${d} tn=${tn} nm=${nm} />
    <${PairPillars} d=${d} tn=${tn} nm=${nm} />
    <${PairWuxing} d=${d} tn=${tn} nm=${nm} />
    <${PairGods} d=${d} tn=${tn} />
    <${PairReading} d=${d} nm=${nm} />
    <${PairGoodRub} d=${d} nm=${nm} />
    <${PairLuck} d=${d} tn=${tn} nm=${nm} />
    <${Basis} label="看全部依据"><ul className="pm-basis">${d.basis.map((s) => html`<li key=${s}>${nm(s)}</li>`)}</ul><//>
  <//>`;
}

function PairResult({ me, ta, relation, onRelation, feedbackInput, req, keyOf, top, children }) {
  // 这一对是谁：用四柱拼成的字符串认，邀请页每次渲染都会新建 me、ta 对象，不能直接拿它们当“变了没有”的依据
  const sig = [me, ta].map((x) => x.rep.table.map((t) => (t.unknown ? "-" : t.gan + t.zhi)).join("")).join("|");
  const base = useMemo(() => pairMatch(me.rep, ta.rep, relation), [sig, relation]);
  const tn = ta.name || "TA";
  const nm = pairNamer(tn);
  const said = [nm(base.line), freeSaid(me.rep), freeSaid(ta.rep)].filter(Boolean).join("\n");
  const full = usePairFull({ req, keyOf, relation, reset: sig, tn, said });
  return html`<div className="pm-result">
    ${top}
    <div className="pm-head">
      <p className="cap">你和${tn}是</p>
      <p className="pm-name">${base.name}</p>
      <p className="pm-line">${nm(base.line)}</p>
    </div>
    ${onRelation && html`<${PairRelation} relation=${relation} onChange=${onRelation} label="按这种关系来读" />`}

    <div className="pm-sec">
      <h3>两个人的命盘</h3>
      <${PairCharts} me=${me} ta=${ta} tn=${tn} />
    </div>
    ${full.d ? html`<${PairFull} me=${me} ta=${ta} d=${full.d} tn=${tn} nm=${nm} />` : html`<${React.Fragment}><${PairOpen} me=${me} ta=${ta} tn=${tn} /><${PairLocked} full=${full} onBuy=${async () => {
      const keys = [].concat(await keyOf());
      keys.forEach((k) => grantOwn("pair", k));
      await full.load(false);
    }} /><//>`}
    ${feedbackInput && html`<${Feedback} data=${{ input: feedbackInput }} part="pair" question="这份合盘，像你们俩吗？" />`}
    ${children}
  </div>`;
}

// 先发起邀请：选关系、写称呼，拿到链接和一句写好的话
function InviteCreate({ data, rep, relation, open }) {
  const acct = useContext(AcctCtx);
  const [name, setName] = useState(() => { try { return localStorage.getItem("bazi-pair-name") || ""; } catch { return ""; } });
  const [busy, setBusy] = useState(false), [err, setErr] = useState(null), [made, setMade] = useState(null), [again, setAgain] = useState(false);
  const create = async () => {
    setErr(null);
    setBusy(true);
    try {
      try { localStorage.setItem("bazi-pair-name", name.trim()); } catch {}
      const j = await pairApi("", { relation, name: name.trim(), chart: chartOf(data, rep) });
      pairRemember({ id: j.id, token: j.token, role: "a", name: "对方", relation, at: Date.now() });
      setMade(j.id);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  useEffect(() => { if (again && acct.user) { setAgain(false); create(); } }, [again, !!acct.user]);
  const url = made && siteLink("#pair/" + made);
  const text = `${name.trim() || "我"}想和你看看合盘：你填好自己的出生信息，就能直接看到我们俩的合盘。`;
  const [sheet, setSheet] = useState(false);
  return html`<div className="pm-invite">
    ${!made ? html`<${React.Fragment}>
      <label className="pm-label">你的称呼（对方会看到，可不填）
        <${Input} maxLength=${10} placeholder="比如 小林" value=${name} onChange=${(e) => setName(e.target.value)} />
      </label>
      <p className="cap" style=${{ margin: "10px 0 14px" }}>对方看不到你的生日。</p>
      <${Button} color="primary" variant="filled" size="large" loading=${busy} onClick=${create}>生成邀请链接<//>
      ${err && html`<${Alert} type="error" message=${err} showIcon style=${{ marginTop: 14 }} />`}
    <//>` : html`<${React.Fragment}>
      <p className="invite-text">${text}<span className="invite-url">${url}</span></p>
      <div className="share-go">
        <${Button} color="primary" variant="filled" size="large" block onClick=${() => setSheet(true)}>复制邀请，发给 TA<//>
        <${Button} size="large" block onClick=${() => open(made)}>看邀请的状态<//>
      </div>
      <p className="cap" style=${{ marginTop: 10 }}>对方填好以后，打开“看邀请的状态”，或回到合盘页的“我的合盘”，就能看到结果。</p>
      ${sheet && html`<${InviteSheet} text=${text} url=${url} onClose=${() => setSheet(false)} />`}
    <//>`}
  </div>`;
}

// 打开一个邀请链接（#pair/编号）：我是发起的人 → 看等没等到；我是加入过的人 → 直接看合盘；都不是 → 登录、填自己的、点“加入”
function PairInvite({ id, data, rep, open, go }) {
  const acct = useContext(AcctCtx);
  const [st, setSt] = useState({ phase: "loading" });
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false), [err, setErr] = useState(null), [again, setAgain] = useState(false), [sheet, setSheet] = useState(false);
  const load = async () => {
    const rec = pairLoad().find((x) => x.id === id);
    try {
      if (rec) {
        const j = await pairApi(`/${id}/result`, { token: rec.token });
        if (j.waiting) return setSt({ phase: "waiting", j, rec });
        const other = rec.role === "a" ? j.b : j.a;
        pairRemember({ ...rec, name: other.name, relation: j.relation });
        return setSt({ phase: "result", j, rec });
      }
      const j = await pairApi("/" + id);
      setSt({ phase: j.joined ? "taken" : "joinable", j });
    } catch (e) {
      if (e.status === 404) { pairForget(id); setSt({ phase: "missing" }); } else setSt({ phase: "error", msg: e.message });
    }
  };
  useEffect(() => { setSt({ phase: "loading" }); load(); }, [id]);
  const join = async () => {
    setErr(null);
    setBusy(true);
    try {
      const j = await pairApi(`/${id}/join`, { chart: chartOf(data, rep), name: name.trim() });
      pairRemember({ id, token: j.token, role: "b", name: st.j.name, relation: st.j.relation, at: Date.now() });
      await load();
    } catch (e) { setErr(e.message); if (e.status === 409) load(); }
    setBusy(false);
  };
  useEffect(() => { if (again && acct.user) { setAgain(false); join(); } }, [again, !!acct.user]);
  useEffect(() => {
    if (st.phase !== "result" || !st.j) return;
    const j = st.j;
    const mineSide = j.who === "a" ? j.a : j.b, other = j.who === "a" ? j.b : j.a;
    setInviteNear({ id, charts: { a: mineSide.chart, b: other.chart }, relation: j.relation, tn: (st.rec && st.rec.alias) || other.name });
  }, [st.phase, id, st.j, st.rec && st.rec.alias]);
  const remove = async () => {
    if (!confirm("删除这个邀请？对方填的内容也会一起删除，两个人都看不到了。")) return;
    try { await pairApi(`/${id}/delete`, { token: st.rec.token }); pairForget(id); if (inviteNear?.id === id) setInviteNear(null); open(null); } catch (e) { setErr(e.message); }
  };
  const note = (children) => html`<div className="sample-note" style=${{ marginTop: 16 }}>${children}</div>`;
  const fillMine = () => go("main");

  if (st.phase === "loading") return html`<p className="cap" style=${{ marginTop: 16 }}>正在打开邀请…</p>`;
  if (st.phase === "error") return note(html`<p>${st.msg}</p><${Button} onClick=${load}>再试一次<//>`);
  if (st.phase === "missing") return note(html`<p>这个邀请不存在，或已经过期（邀请只保留 30 天）。</p><${Button} onClick=${() => open(null)}>自己发起一个合盘<//>`);
  if (st.phase === "taken") return note(html`<p>这个邀请已经有人填过了，一个邀请只能一个人加入。</p><${Button} onClick=${() => open(null)}>自己发起一个合盘<//>`);

  if (st.phase === "joinable") {
    const j = st.j;
    return html`<div className="pm-invite">
      <p className="pm-name">${j.name}邀请你看合盘</p>
      <p className="pm-line">${PAIR_REL_LABEL[j.relation]}</p>
      ${data.sample ? html`<${Button} color="primary" variant="filled" size="large" onClick=${fillMine}>填我的出生信息<//>`
        : html`<label className="pm-label">你的称呼（对方会看到，可不填）
            <${Input} maxLength=${10} placeholder="比如 阿霖" value=${name} onChange=${(e) => setName(e.target.value)} />
          </label>
          <div style=${{ marginTop: 14 }}><${Button} color="primary" variant="filled" size="large" loading=${busy} onClick=${join}>加入，看合盘<//></div>
          <p className="cap" style=${{ marginTop: 8 }}>用的是你现在排好的命盘。不对的话，先改好再加入。</p>`}
      ${err && html`<${Alert} type="error" message=${err} showIcon style=${{ marginTop: 14 }} />`}
    </div>`;
  }

  if (st.phase === "waiting") {
    const url = siteLink("#pair/" + id), text = "我想和你看看合盘：你填好自己的出生信息，就能直接看到我们俩的合盘。";
    return html`<div className="pm-invite">
      <p className="pm-name">还在等对方填写</p>
      <p className="pm-line">关系：${PAIR_REL_LABEL[st.j.relation]}。对方打开链接、填好并点“加入”，这里就会出现合盘。</p>
      <p className="invite-text">${text}<span className="invite-url">${url}</span></p>
      <div className="share-go">
        <${Button} color="primary" variant="filled" size="large" block onClick=${() => setSheet(true)}>复制邀请，发给 TA<//>
        <${Button} size="large" block onClick=${load}>对方填好了，刷新看看<//>
        <${Button} size="large" block danger onClick=${remove}>删除这个邀请<//>
      </div>
      <p className="cap" style=${{ marginTop: 10 }}>邀请保留到 ${st.j.expiresAt.slice(0, 10)}。${err || ""}</p>
      ${sheet && html`<${InviteSheet} text=${text} url=${url} onClose=${() => setSheet(false)} />`}
    </div>`;
  }

  // result
  const j = st.j, mineSide = j.who === "a" ? j.a : j.b, other = j.who === "a" ? j.b : j.a;
  // 对方没填称呼时，服务器给的是“你的朋友”“对方”这类默认的；这里允许自己起一个，只存在这台设备上，下次进来还在
  const alias = st.rec.alias || "";
  const saveAlias = (v) => { const rec = { ...st.rec, alias: v.trim().slice(0, 10) }; pairRemember(rec); setSt({ ...st, rec }); };
  return html`<${PairResult} me=${personOfChart(mineSide.chart, "你")} ta=${personOfChart(other.chart, alias || other.name)} relation=${j.relation}
      req=${(spend, rel, peek) => pairApi(`/${id}/full`, { token: st.rec.token, relation: rel, spend, ...(peek ? { peek: true } : {}) })}
      keyOf=${async () => [await pairKey(mineSide.chart, other.chart), await sha256Hex("pair|invite|" + id), await chartKeyInBrowser(mineSide.chart), await chartKeyInBrowser(other.chart)]}
      top=${html`<${React.Fragment}>    <label className="pm-label" style=${{ margin: "0 0 14px" }}>给 TA 起个称呼（只存在这台设备上）
      <${Input} maxLength=${10} placeholder=${other.name} defaultValue=${alias} onBlur=${(e) => e.target.value.trim() !== alias && saveAlias(e.target.value)} onPressEnter=${(e) => e.target.blur()} />
    </label><//>`} feedbackInput=${{ invite: id, who: j.who }}>
    <p className="cap" style=${{ marginTop: 14 }}>这份合盘保存到 ${j.expiresAt.slice(0, 10)}，在这台设备上随时能打开。两个人看到的是同一份。</p>
    <div className="pm-actions">
      <${Button} onClick=${() => open(null)}>再看一个人<//>
      ${j.who === "a" && html`<${Button} danger onClick=${remove}>删除这份合盘<//>`}
    </div>
    ${err && html`<${Alert} type="error" message=${err} showIcon style=${{ marginTop: 14 }} />`}
  <//>`;
}

// 没有邀请编号时的合盘首页：选关系，选“TA 在身边”还是“TA 不在身边”
function PairHere({ data, rep, open, go }) {
  const { ta, relation, saveTa, saveRel } = usePairTa();
  const [mode, setMode] = useState(null); // here：TA 在身边，直接填；link：发链接
  const [, redraw] = useState(0);
  useRememberTa(ta, relation, data);
  const mine = pairLoad();
  const openTa = (x) => { saveTa({ input: x.input, result: paiPan(x.input), name: x.name, relation: x.relation, me: x.me }); scrollTo({ top: 0 }); };
  const removeTa = (x) => { if (confirm(`删除和${x.name || "TA"}的这份合盘？`)) { pairForget(x.id); redraw((n) => n + 1); } };
  const listed = mine.length > 0 && html`<${PairList} list=${mine} open=${open} openTa=${openTa} removeTa=${removeTa} meNow=${data.input} />`;
  if (data.sample) return html`<div className="sample-note" style=${{ marginTop: 16 }}>
    <p>先排出你自己的命盘。</p>
    <${Button} onClick=${() => go("main")}>填我的出生信息<//>
    ${listed}
  </div>`;
  if (ta) {
    const taRep = buildReport(ta.result, ta.result.solarDate.year, ta.result.currentYear);
    const me = pairMeOf(ta, data, rep);
    const chartA = chartOf(me.data, me.rep), chartB = chartOf(ta, taRep);
    return html`<${React.Fragment}><a className="back-link" href="#pair" onClick=${(e) => { e.preventDefault(); setMode(null); saveTa(null); scrollTo({ top: 0 }); }}>‹ 返回合盘首页</a>
      <${PairResult} me=${personOfData(me.data, me.rep, "你")} ta=${personOfData(ta, taRep, ta.name?.trim() || "TA")} relation=${relation} onRelation=${saveRel}
        top=${me.data !== data && html`<p className="cap">这份用的是 ${birthText(me.data.input)}的命盘</p>`}
        req=${(spend, rel, peek) => pairApi("/full", { relation: rel, a: chartA, b: chartB, spend, ...(peek ? { peek: true } : {}) })}
        keyOf=${async () => [await pairKey(chartA, chartB), await chartKeyInBrowser(chartA), await chartKeyInBrowser(chartB)]}
        feedbackInput=${{ me: me.data.input, ta: ta.input, relation }}>
      <div className="pm-actions">
        <${Button} onClick=${() => { saveTa(null); scrollTo({ top: 0, behavior: "smooth" }); }}>再看一个人<//>
        <${Button} onClick=${() => { saveTa(null); setMode("link"); scrollTo({ top: 0, behavior: "smooth" }); }}>改用链接发给对方<//>
      </div>
      <//>
    <//>`;
  }
  const card = (key, title, sub) => html`<button type="button" className="pm-mode" aria-pressed=${mode === key} onClick=${() => setMode(mode === key ? null : key)}>
    <span className="pm-mode-t">${title}</span><span className="cap">${sub}</span>
  </button>`;
  return html`<${React.Fragment}>
    <${PairRelation} relation=${relation} onChange=${saveRel} />
    <div className="pm-modes">
    ${card("here", "TA 在身边", "现在填")}
      ${card("link", "TA 不在身边", "发链接")}
    </div>
    ${mode === "here" && html`<${BirthForm} ta onResult=${saveTa} onCancel=${() => setMode(null)} />`}
    ${mode === "link" && html`<${InviteCreate} data=${data} rep=${rep} relation=${relation} open=${open} />`}
    ${listed}
  <//>`;
}

function PairList({ list, open, openTa, removeTa, meNow }) {
  const chev = html`<span className="chev" aria-hidden="true">›</span>`;
  return html`<div className="pm-list">
    <h3>我的合盘</h3>
    ${list.map((x) => (x.ta ? html`<div className="pm-li-row" key=${x.id}>
      <button type="button" className="pm-li" onClick=${() => openTa(x)}>
        <span>${x.name || "TA"} · ${PAIR_REL_LABEL[x.relation] || ""} · ${birthText(x.input)}${!sameBirth(x.me, meNow) && html`<small className="cap">和 ${birthText(x.me)}的命盘</small>`}</span>${chev}
      </button>
      <button type="button" className="pm-li-x" aria-label=${`删除和${x.name || "TA"}的合盘`} onClick=${() => removeTa(x)}>删除</button>
    </div>` : html`<button type="button" key=${x.id} className="pm-li" onClick=${() => open(x.id)}>
      <span>${x.role === "a" ? "我发出的邀请" : "我加入的"} · ${x.alias || x.name} · ${PAIR_REL_LABEL[x.relation] || ""}</span>${chev}
    </button>`))}
  </div>`;
}

function NearInvite({ invite }) {
  return html`<${React.Fragment}>
    <h3>${invite.tn}</h3>
    <${NearBody} charts=${invite.charts} relation=${invite.relation} tn=${invite.tn} reset=${invite.id + invite.tn} />
  <//>`;
}

function NearPage({ data, rep }) {
  const { ta, relation, saveTa, saveRel } = usePairTa();
  const invite = useInviteNear();
  useRememberTa(ta, relation, data);
  const toSide = () => document.querySelector(".side")?.scrollIntoView({ behavior: "smooth" });
  if (data.sample) return html`<section id="near">
    <h2>近期关系</h2>
    <div className="sample-note" style=${{ marginTop: 16 }}>
      <p>先排出你自己的命盘。</p>
      <${Button} onClick=${toSide}>填我的出生信息<//>
    </div>
  </section>`;
  const taRep = ta && buildReport(ta.result, ta.result.solarDate.year, ta.result.currentYear);
  const me = pairMeOf(ta, data, rep);
  const charts = taRep && { a: chartOf(me.data, me.rep), b: chartOf(ta, taRep) };
  const showInvite = invite && !(charts && pillarKey(charts.b) === pillarKey(invite.charts.b));
  const who = ta && [relation, pillarKey(charts.a), ta.input.year, ta.input.month, ta.input.day, ta.input.sex, ta.input.time && ta.input.time.hour, ta.name].join("|");
  return html`<section id="near">
    <h2>近期关系</h2>
    ${charts ? html`<${React.Fragment}>
      <${PairRelation} relation=${relation} onChange=${saveRel} label="按这种关系来读" />
      <${NearBody} charts=${charts} relation=${relation} tn=${ta.name?.trim() || "TA"} reset=${who} />
      <div className="pm-actions"><${Button} onClick=${() => saveTa(null)}>再看一个人<//></div>
    <//>` : showInvite ? html`<${NearInvite} invite=${invite} />` : html`<${BirthForm} ta submit="看近期关系" onResult=${saveTa} />`}
    ${charts && showInvite && html`<${NearInvite} invite=${invite} />`}
  </section>`;
}

function PairPage({ data, rep, go }) {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const f = () => setHash(location.hash);
    addEventListener("popstate", f); addEventListener("hashchange", f);
    return () => { removeEventListener("popstate", f); removeEventListener("hashchange", f); };
  }, []);
  const id = (hash.match(/^#pair\/([\w-]{16,40})$/) || [])[1] || null;
  const open = (to) => { history.pushState(null, "", to ? "#pair/" + to : "#pair"); setHash(location.hash); scrollTo({ top: 0 }); };
  return html`<section id="pair">
    <h2>合盘</h2>
    ${id && html`<a className="back-link" href="#pair" onClick=${(e) => { e.preventDefault(); open(null); }}>‹ 返回合盘首页</a>`}
    ${id ? html`<${PairInvite} key=${id} id=${id} data=${data} rep=${rep} open=${open} go=${go} />` : html`<${PairHere} data=${data} rep=${rep} open=${open} go=${go} />`}
  </section>`;
}

