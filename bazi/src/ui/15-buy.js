// 价钱只写在这里。命盘上每一行、顶上的「定价」，都读这一份。
// 高档含低档：每段大运含四主题、完整命盘、眼下十年和十二个月；十年含四主题、完整命盘和十二个月；四主题含完整命盘和十二个月。
// 会员看会变的：今天、今年每个月、近期关系。年会员这一段里，新功能先开放。
// 不包含完整命盘、四主题、十年、每段大运、合盘长文。
const SKUS = {
  plate: { name: "完整命盘", fen: 990 },
  year: { name: "今年每个月", fen: 990 },
  themes: { name: "事业、财运、感情、人际", fen: 1990 },
  decade: { name: "现在这段大运", fen: 2990 },
  book: { name: "全部大运", fen: 5990 },
  pair: { name: "合盘", fen: 2990 },
  month: { name: "月会员", fen: 3990, days: 30 },
  yearMember: { name: "年会员", fen: 39900, days: 365 },
};
const OWN_KEY = "bazi-own-v1";
// 这里只是缓存。本机预览先清掉，避免上次留下的开通盖住这一次；接着再向服务器对。
if (location.hostname === "localhost" || location.hostname === "127.0.0.1") {
  try { localStorage.removeItem(OWN_KEY); } catch {}
}
const ownBus = new Set();
const ownRead = () => { try { return JSON.parse(localStorage.getItem(OWN_KEY)) || {}; } catch { return {}; } };
const memberOn = (s) => (s.memberUntil || 0) > Date.now();
// 年会员这一段还没过，新功能先开放。月会员没有。页面上用 html[data-early] 认。
const earlyOn = (s = ownRead()) => memberOn(s) && !!s.early;
const ownWrite = (s) => {
  try { localStorage.setItem(OWN_KEY, JSON.stringify(s)); } catch {}
  document.documentElement.toggleAttribute("data-early", earlyOn(s));
  ownBus.forEach((fn) => fn());
};
let mineGen = 0;
function applyMine(mine) {
  if (!mine || typeof mine !== "object") return;
  const charts = mine.charts && typeof mine.charts === "object" ? mine.charts : {};
  const pairs = mine.pairs && typeof mine.pairs === "object" ? mine.pairs : {};
  ownWrite({ memberUntil: Number(mine.memberUntil) || 0, early: !!mine.early, charts, pairs });
}
async function syncOwn() {
  const gen = ++mineGen;
  try {
    const j = await accountApi("sku-mine", { holder: payHolder() });
    if (gen !== mineGen) return false;
    applyMine(j.mine);
    return true;
  } catch { return false; }
}
function useOwnTick() {
  const [n, setN] = useState(0);
  useEffect(() => { const fn = () => setN((x) => x + 1); ownBus.add(fn); return () => ownBus.delete(fn); }, []);
  return n;
}
function covers(s, key, id) {
  const c = (s.charts || {})[key] || {};
  const member = memberOn(s);
  if (id === "today" || id === "month" || id === "yearMember") return member;
  if (id === "plate") return !!(c.plate || c.themes || c.decade || c.book);
  if (id === "year") return member || !!(c.year || c.themes || c.decade || c.book);
  if (id === "themes") return !!(c.themes || c.decade || c.book);
  if (id === "decade") return !!(c.decade || c.book);
  if (id === "book") return !!c.book;
  if (id === "pair") return !!(s.pairs || {})[key];
  return false;
}
function grantOwn(id, key) {
  const s = ownRead();
  const sku = SKUS[id];
  if (sku?.days) {
    const base = Math.max(Date.now(), s.memberUntil || 0);
    s.memberUntil = base + sku.days * 86400000;
    if (id === "yearMember") s.early = true;
  } else if (id === "pair") {
    s.pairs = { ...(s.pairs || {}), [key]: 1 };
  } else if (key) {
    s.charts = s.charts || {};
    s.charts[key] = { ...(s.charts[key] || {}), [id]: 1 };
  }
  ownWrite(s);
}

// 正在看的这张盘。付款成功后从这里把正文取回来
let paidReg = null;

const priceLabel = (id) => {
  const sku = SKUS[id];
  if (sku.days === 30) return yuan(sku.fen) + " / 30 天";
  if (sku.days === 365) return yuan(sku.fen) + " / 1 年";
  return yuan(sku.fen);
};

const ONCE = ["plate", "year", "themes", "decade", "book", "pair"];
const MEMBER_GET = [
  ["今天", "每天更新一句，就是今天适合做的事。"],
  ["今年每个月", "每个月更新一句，就是这个月适合做的事。一共 12 个月。"],
  ["近期关系", "每天更新，就是你和另一个人怎么相处。包括上周、这周、下周。"],
];
const YEAR_EARLY = ["新功能", "上线前可以先看。"];
function MemberGet({ early }) {
  const rows = early ? [...MEMBER_GET, YEAR_EARLY] : MEMBER_GET;
  return html`<ul className="member-get" aria-label="会员包含">${rows.map(([name, say]) => html`<li key=${name}><b>${name}</b><span>${say}</span></li>`)}</ul>`;
}
// 开通时从勾旁边散开的小纸屑。只这一下，颜色只用纸色、铜色、墨色。
const FLECK = [
  ["-18px", "-42px", "-28deg", "0ms"],
  ["24px", "-48px", "16deg", "30ms"],
  ["58px", "-34px", "32deg", "50ms"],
  ["78px", "-8px", "-12deg", "20ms"],
  ["64px", "22px", "24deg", "60ms"],
  ["-28px", "-16px", "-40deg", "40ms"],
  ["36px", "-22px", "8deg", "10ms"],
  ["8px", "28px", "-16deg", "70ms"],
  ["-8px", "-36px", "20deg", "45ms"],
  ["92px", "-24px", "-8deg", "25ms"],
];

function SkuPack({ id, on, pick, have, note }) {
  const sku = SKUS[id];
  return html`<button type="button" role="radio" aria-checked=${have ? false : on} className="acct-pack" disabled=${have || undefined} onClick=${() => { if (!have) pick(id); }}>
    <i aria-hidden="true"></i>
    <span><b>${sku.name}</b>${sku.days && html`<small className="cap">${sku.days === 30 ? "30 天" : "1 年"}</small>`}</span>
    <em>${have ? "已有" : yuan(sku.fen)}</em>
    ${note && html`<span className="pack-early">${note}</span>`}
  </button>`;
}

// 付款不登录。这台浏览器留一串凭证，服务器只存它的摘要。换设备用订单号认领，见查订单。
const PAY_HOLD = "bazi-pay-holder";
const PAY_WAIT = "bazi-pay-wait";
function payHolder() {
  try {
    let h = localStorage.getItem(PAY_HOLD);
    if (!/^[0-9a-f]{32}$/.test(h || "")) {
      h = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
      localStorage.setItem(PAY_HOLD, h);
    }
    return h;
  } catch {
    return [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
}
const waitRead = () => { try { return JSON.parse(sessionStorage.getItem(PAY_WAIT)) || null; } catch { return null; } };
const waitWrite = (v) => { try { if (v) sessionStorage.setItem(PAY_WAIT, JSON.stringify(v)); else sessionStorage.removeItem(PAY_WAIT); } catch {} };
function takeBack(id, key) {
  const s = ownRead();
  if (SKUS[id]?.days) { s.memberUntil = 0; s.early = false; }
  else if (id === "pair") { if (s.pairs && key) delete s.pairs[key]; }
  else if (key && s.charts?.[key]) delete s.charts[key][id];
  ownWrite(s);
}
let payHook = null;
let settling = false;
async function settleWait() {
  if (settling) return null;
  const w = waitRead();
  if (!w) return null;
  settling = true;
  try {
    const j = await accountApi("sku-status", { id: w.id, holder: w.holder });
    if (j.order.status === "paid") {
      if (!w.opened) {
        if (!(await syncOwn())) grantOwn(w.sku, w.chartKey);
        if (payHook?.id === w.id && payHook.fn) { const fn = payHook.fn; payHook = null; await fn(); }
        if (paidReg) await paidReg.load();
        waitWrite({ ...w, opened: true });
      }
      return "paid";
    }
    if (j.order.status === "revoked") {
      if (w.opened) {
        if (!(await syncOwn())) takeBack(w.sku, w.chartKey);
        if (paidReg) await paidReg.load();
      }
      waitWrite(null);
      return "revoked";
    }
    return j.order.claimedAt ? "wait" : "pending";
  } catch (e) {
    if (/没有这张/.test(e.message || "")) { waitWrite(null); return "gone"; }
    return "err";
  } finally {
    settling = false;
  }
}
setInterval(settleWait, 4000);
syncOwn();
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") syncOwn(); });

// 预览里可以对比另外两套。正式页面固定用「上清楚」：第一句清楚，其余糊住。
const WALLS = [
  { id: "gate", name: "上清楚" },
  { id: "band", name: "越往下越糊" },
  { id: "fog", name: "化进纸色" },
];
const WALL_KEY = "bazi-wall-preview";
const wallHost = () => location.hostname === "localhost" || location.hostname === "127.0.0.1";
const wallBus = new Set();
const wallRead = () => {
  try { const v = sessionStorage.getItem(WALL_KEY); if (WALLS.some((w) => w.id === v)) return v; } catch {}
  return "gate";
};
const wallWrite = (id) => { try { sessionStorage.setItem(WALL_KEY, id); } catch {} wallBus.forEach((fn) => fn()); };
function useWall() {
  const [n, setN] = useState(0);
  useEffect(() => { const fn = () => setN((x) => x + 1); wallBus.add(fn); return () => wallBus.delete(fn); }, []);
  return n >= 0 ? wallRead() : "gate";
}
function wallMask(stops) {
  return stops.length === 4
    ? `linear-gradient(to bottom, transparent ${stops[0]}%, #000 ${stops[1]}%, #000 ${stops[2]}%, transparent ${stops[3]}%)`
    : `linear-gradient(to bottom, transparent ${stops[0]}%, #000 ${stops[1]}%)`;
}
function PayBands({ layers }) {
  return html`<span className="pay-bands">${layers.map((layer, i) => html`<i key=${i} style=${{
    backdropFilter: `blur(${layer.blur}px)`,
    WebkitBackdropFilter: `blur(${layer.blur}px)`,
    maskImage: wallMask(layer.stops),
    WebkitMaskImage: wallMask(layer.stops),
  }}></i>`)}</span>`;
}
const peekBus = new Set();
// 八字、合盘、近期关系各留各的开头。合成一份的话，后到的会把前一个盖成假横线。
const peekNow = { chart: null, pair: null, month: null, plate: null };
function publishPeek(slot, full) { peekNow[slot] = full; peekBus.forEach((fn) => fn()); }
function usePeek(slot) {
  const [n, setN] = useState(0);
  useEffect(() => { const fn = () => setN((x) => x + 1); peekBus.add(fn); return () => peekBus.delete(fn); }, []);
  return n >= 0 ? peekNow[slot] : null;
}
function splitLead(text) {
  const s = String(text || "").trim();
  for (let i = 18; i < s.length && i < 48; i++) {
    if ("。；".includes(s[i])) return { lead: s.slice(0, i + 1), more: s.slice(i + 1) };
  }
  for (let i = 16; i < s.length && i < 32; i++) {
    if (s[i] === "，") return { lead: s.slice(0, i + 1), more: s.slice(i + 1) };
  }
  return s.length <= 28 ? { lead: s, more: "" } : { lead: s.slice(0, 28), more: s.slice(28) };
}
function gateBlocks(id, full) {
  if (!full) return null;
  if (id === "decade") {
    const s = full.stages?.find((x) => x.now) || full.stages?.[0];
    if (!s) return null;
    const bits = [`事业：${s.career}`, `感情：${s.love}`, s.mind && `心态：${s.mind}`].filter(Boolean);
    return [{ lead: bits[0], rest: bits.slice(1) }];
  }
  if (id === "themes") {
    const bits = ["career", "wealth", "love", "people"].flatMap((k) => {
      const t = full[k] || {};
      return [...(t.deep || []), t.year].filter(Boolean);
    });
    if (!bits.length) return null;
    return [{ lead: bits[0], rest: bits.slice(1, 5) }];
  }
  if (id === "year") {
    const lines = (full.months?.list || []).slice(0, 5).map((row) => `${row.from}–${row.to}　${row.note || ""}`);
    if (!lines.length) return null;
    return [{ lead: lines[0], rest: lines.slice(1) }];
  }
  if (id === "book") {
    const lines = (full.stages || []).filter((s) => s.career).slice(0, 4).map((s) => `${s.ages}　${s.career}`);
    if (!lines.length) return null;
    return [{ lead: lines[0], rest: lines.slice(1) }];
  }
  if (id === "pair" || id === "plate") {
    const lines = (full.lines || []).filter((x) => typeof x === "string" && x);
    if (!lines.length) return null;
    return [{ lead: lines[0], rest: lines.slice(1, 5) }];
  }
  if (id === "month") {
    const lines = (full.weeks || []).map((w) => [w.label, w.read].filter(Boolean).join("　")).filter(Boolean);
    if (!lines.length) return null;
    return [{ lead: lines[0], rest: lines.slice(1) }];
  }
  return null;
}
function PayInk({ n, from = 0, cut = false }) {
  return html`<span className=${cut ? "pay-ink-cut" : "pay-ink"}>${[0, 1, 2, 3, 4].slice(from, n).map((k) => html`<i key=${k}></i>`)}</span>`;
}
function GateFace({ block }) {
  const head = splitLead(block.lead);
  const more = [head.more, ...(block.rest || [])].filter(Boolean);
  return html`<div className="pay-copy">
    <p className="pay-lead">${head.lead}</p>
    ${more.length ? html`<div className="pay-rest">${more.map((t, i) => html`<p key=${i}>${t}</p>`)}</div>` : null}
  </div>`;
}
function PayFace({ n, wall }) {
  const lines = html`<${PayInk} n=${n} />`;
  if (wall === "gate") return lines;
  if (wall === "band") return html`<${React.Fragment}>${lines}<${PayBands} layers=${[
    { blur: 0.5, stops: [0, 12, 25, 37] },
    { blur: 1, stops: [12, 25, 37, 50] },
    { blur: 2, stops: [25, 37, 50, 62] },
    { blur: 4, stops: [37, 50, 62, 75] },
    { blur: 8, stops: [50, 62, 75, 87] },
    { blur: 16, stops: [75, 100] },
  ]} /><//>`;
  if (wall === "fog") return html`<${React.Fragment}>${lines}<${PayBands} layers=${[
    { blur: 0.4, stops: [0, 22, 40, 52] },
    { blur: 1, stops: [28, 46, 62, 74] },
    { blur: 3, stops: [48, 66, 80, 90] },
    { blur: 10, stops: [68, 100] },
  ]} /><span className="pay-wash"></span><//>`;
  return html`<${React.Fragment}>${lines}<span className="pay-glass"></span><//>`;
}
function PayGhost({ id, wall, peek }) {
  const blocks = wall === "gate" ? gateBlocks(id, peek) : null;
  if (blocks) {
    if (blocks.length > 1) return html`<div className="pay-ghost" aria-hidden="true"><div className="pay-cards">${blocks.map((block, n) => html`<b key=${n}><${GateFace} block=${block} /></b>`)}</div></div>`;
    return html`<div className="pay-ghost" aria-hidden="true"><div className="pay-block"><${GateFace} block=${blocks[0]} /></div></div>`;
  }
  const face = (n) => html`<${PayFace} n=${n} wall=${wall} />`;
  if (id === "themes") return html`<div className="pay-ghost" aria-hidden="true"><div className="pay-cards">${[0, 1, 2, 3].map((n) => html`<b key=${n}>${face(4)}</b>`)}</div></div>`;
  if (id === "year" || id === "book") return html`<div className="pay-ghost pay-rows" aria-hidden="true">${[0, 1, 2, 3].map((n) => html`<span key=${n}>${face(2)}</span>`)}</div>`;
  return html`<div className="pay-ghost" aria-hidden="true"><div className="pay-block">${face(5)}</div><div className="pay-cards"><b>${face(3)}</b><b>${face(3)}</b></div></div>`;
}
function WallPick() {
  const wall = useWall();
  if (!wallHost()) return null;
  return ReactDOM.createPortal(html`<div className="wall-pick" role="radiogroup" aria-label="遮挡样子">
    ${WALLS.map((w) => html`<button type="button" role="radio" aria-checked=${wall === w.id} key=${w.id} onClick=${() => wallWrite(w.id)}>${w.name}</button>`)}
  </div>`, document.body);
}

function BuyRow({ id, owned, extra }) {
  const acct = useContext(AcctCtx);
  const picked = useWall();
  const peek = usePeek(id === "pair" ? "pair" : id === "month" ? "month" : id === "plate" ? "plate" : "chart");
  if (owned) return null;
  const sku = SKUS[id];
  const wall = wallHost() ? picked : "gate";
  return html`<div className="pay-cover" data-wall=${wall}>
    <${PayGhost} id=${id} wall=${wall} peek=${peek} />
    <button type="button" className="pay-open" onClick=${() => acct.openBuy(id, extra)}>${({ plate: "看解析", year: "看今年每个月", themes: "看全文", decade: "看这一段", book: "看全部", pair: "看长文", month: "开通会员" })[id] || "打开"} · ${priceLabel(id)}</button>
  </div>`;
}

function BarBuys() {
  const acct = useContext(AcctCtx);
  return html`<span className="bar-acts">
    <button type="button" className="bar-buy" onClick=${() => acct.openBuy("catalog")}>定价</button>
  </span>`;
}

function BuyDialog() {
  const acct = useContext(AcctCtx);
  const o = acct.offer;
  const direct = o && SKUS[o.id];
  const [step, setStep] = useState(direct ? 2 : 1);
  const [tab, setTab] = useState(!direct || SKUS[o?.id]?.days ? "member" : "once");
  const [pick, setPick] = useState(direct ? o.id : "month");
  const [dir, setDir] = useState("fwd");
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState("idle");
  const [err, setErr] = useState(null);
  const [slip, setSlip] = useState(null);
  const [slipTry, setSlipTry] = useState(0);
  const [arm, setArm] = useState(false);
  const [tip, setTip] = useState(null);
  const [find, setFind] = useState(false);
  const [q, setQ] = useState("");
  const [found, setFound] = useState(null);
  const hold = useRef(null);
  const tick = useOwnTick();
  const [chartKey, setChartKey] = useState(null);
  useEffect(() => () => clearTimeout(hold.current), []);
  useEffect(() => {
    if (!paidReg?.chart) { setChartKey(null); return; }
    let stop = false;
    chartKeyInBrowser(paidReg.chart).then((k) => { if (!stop) setChartKey(k); });
    return () => { stop = true; };
  }, [o?.id, tick]);
  const have = (id) => !!(chartKey && id !== "pair" && ONCE.includes(id) && covers(ownRead(), chartKey, id));
  const nextOnce = () => ONCE.find((id) => !have(id)) || "year";
  useEffect(() => {
    const one = o && SKUS[o.id];
    setStep(one ? 2 : 1);
    setTab(!one || SKUS[o.id].days ? "member" : "once");
    setPick(one ? o.id : "month");
    setDir("fwd"); setBusy(false); setPhase("idle"); setErr(null); setSlip(null); setArm(false); setTip(null);
    setFind(false); setQ(""); setFound(null);
    clearTimeout(hold.current);
  }, [o?.id]);
  useEffect(() => { if (chartKey) setPick((cur) => (have(cur) ? nextOnce() : cur)); }, [chartKey, tick]);
  useEffect(() => {
    if (step !== 2 || phase === "done") return;
    if (paidReg?.chart && !chartKey) return;
    let stop = false;
    setBusy(true); setErr(null);
    (async () => {
      try {
        const key = chartKey || null;
        const j = await accountApi("sku-order", { sku: pick, chartKey: key, holder: payHolder() });
        if (stop) return;
        setSlip(j.order);
        setPhase((p) => (p === "done" ? p : j.order.claimedAt ? "wait" : "idle"));
        if (j.order.claimedAt) waitWrite({ id: j.order.id, holder: payHolder(), sku: pick, chartKey: j.order.chartKey || key });
      } catch (e) { if (!stop) setErr(e.message); }
      if (!stop) setBusy(false);
    })();
    return () => { stop = true; };
  }, [step, pick, chartKey, slipTry]);
  useEffect(() => {
    if (phase !== "wait") return;
    let stop = false;
    const tickWait = async () => {
      const r = await settleWait();
      if (stop) return;
      if (r === "paid") setPhase("done");
      else if (r === "revoked" || r === "gone") {
        setErr(r === "revoked" ? "这张单已撤回" : "这张单已取消");
        setPhase("idle"); setSlip(null); setStep(1); setDir("back");
      }
    };
    tickWait();
    const t = setInterval(tickWait, 4000);
    return () => { stop = true; clearInterval(t); };
  }, [phase]);
  if (!o) return null;
  const go = (n) => { if (busy || phase === "done" || phase === "wait") return; setDir(n > step ? "fwd" : "back"); setStep(n); setErr(null); setArm(false); };
  const switchTab = (t) => { setTab(t); setPick(t === "member" ? "month" : nextOnce()); };
  const finish = () => { clearTimeout(hold.current); acct.closeBuy(); };
  const orderState = (order) => order.status === "paid" ? "已开通" : order.status === "revoked" ? "已撤回" : order.claimedAt ? "已付款，等核对" : "待付款";
  const look = async () => {
    const id = q.trim();
    if (!id) { setErr("填订单号"); return; }
    setBusy(true); setErr(null);
    try {
      const j = await accountApi("sku-lookup", { id, holder: payHolder() });
      setFound(j.order);
      if (j.mine) applyMine(j.mine);
      if (j.order.status === "paid" && paidReg) await paidReg.load();
    } catch (e) { setFound(null); setErr(e.message || "没有查到"); }
    setBusy(false);
  };
  const pay = async () => {
    if (!slip) return;
    setBusy(true); setErr(null);
    try {
      await accountApi("sku-paid", { id: slip.id, holder: payHolder() });
      waitWrite({ id: slip.id, holder: payHolder(), sku: pick, chartKey: slip.chartKey });
      if (o.onPaid) payHook = { id: slip.id, fn: o.onPaid };
      setSlip({ ...slip, claimedAt: new Date().toISOString() });
      setPhase("wait"); setArm(false);
    } catch (e) { setErr(e.message || "没有记下"); }
    setBusy(false);
  };
  const cancel = async () => {
    if (!slip) return;
    if (!arm) { setArm(true); return; }
    setBusy(true); setErr(null);
    try {
      await accountApi("sku-cancel", { id: slip.id, holder: payHolder() });
      if (waitRead()?.id === slip.id) waitWrite(null);
      setSlip(null); setArm(false); setPhase("idle"); setStep(1); setDir("back");
    } catch (e) { setErr(e.message); setArm(false); }
    setBusy(false);
  };
  const openFind = () => { setFind(true); setErr(null); setFound(null); setTip(null); };
  const copyId = async () => {
    try { await navigator.clipboard.writeText(slip.id); setTip(done ? "已复制。换设备时用它找回订单" : "已复制。付款备注里也填这个号"); }
    catch { setTip("没复制上。按住订单号，自己复制留着"); }
  };
  const sku = SKUS[pick];
  const done = phase === "done";
  const waiting = phase === "wait";
  const fen = slip?.fen ?? sku.fen;
  return html`<div className=${"buy-dlg" + (done ? " is-done" : "")}>
    <div className="buy-ss" style=${maskStyle("shanshui-card.webp", "right top")} aria-hidden="true"></div>
    <h2 className="acct-title">${find ? "找回订单" : step === 1 ? "定价" : done ? "已开通" : "付款"}</h2>
    ${find ? null : html`<${Steps} step=${step} canPay=${step === 2} settled=${done} go=${go} a="选择" />`}
    <div className=${"bu-panel bu-" + dir} key=${find ? "find" : step}>
      ${find ? html`<div className="pay-find">
        <${Input} autoFocus value=${q} placeholder="订单号" aria-label="订单号" maxLength=${32} onChange=${(e) => setQ(e.target.value)} onPressEnter=${() => { if (!busy) look(); }} />
        ${found && html`<div className="bu-sum" role="status">
          <span><b>${found.name}</b><span className="cap">${orderState(found)}</span></span>
          <b className="acct-amount">${yuan(found.fen)}</b>
        </div>`}
      </div>` : step === 1 ? html`<${React.Fragment}>
        <${Segmented} block value=${tab} onChange=${switchTab} options=${[{ label: "会员", value: "member" }, { label: "单次", value: "once" }]} />
        <div className="bu-fade" key=${tab}>
          ${tab === "member" ? html`<${React.Fragment}>
            <${MemberGet} />
            <div className="acct-packs" role="radiogroup" aria-label="会员">
              ${["month", "yearMember"].map((id) => html`<${SkuPack} key=${id} id=${id} on=${pick === id} pick=${setPick} note=${id === "yearMember" ? YEAR_EARLY.join("") : ""} />`)}
            </div>
          <//>` : html`<div className="acct-packs" role="radiogroup" aria-label="单次">
            ${ONCE.map((id) => html`<${SkuPack} key=${id} id=${id} on=${pick === id} pick=${setPick} have=${have(id)} />`)}
          </div>`}
        </div>
      <//>` : html`<${React.Fragment}>
      <div className=${"bu-sum" + (done ? " is-done" : "")} role=${done ? "status" : undefined}>
        ${done && html`<svg className="buy-mark" viewBox="0 0 28 28" aria-hidden="true">
          <circle cx="14" cy="14" r="11"></circle>
          <path d="M8 14.5l4 4 8-9"></path>
        </svg>`}
        ${done && html`<span className="buy-fleck" aria-hidden="true">${FLECK.map(([x, y, r, d], i) => html`<i key=${i} style=${{ "--x": x, "--y": y, "--r": r, "--d": d }}></i>`)}</span>`}
        <span><b>${done ? "已开通" : sku.name}</b>${done && html`<span className="cap">${sku.name}</span>`}</span>
        <b className="acct-amount">${yuan(fen)}</b>
      </div>
      ${sku.days && html`<${MemberGet} early=${pick === "yearMember"} />`}
        ${slip && html`<div className="pay-keep">
          <div className="pay-why-row">
            <p className="pay-why">保存订单号，换设备时，用它找回订单。</p>
            <${Bu} variant="ghost" size="xs" onClick=${openFind}>找回订单<//>
          </div>
          <div className="pay-oid">
            <b>${slip.id}</b>
            <${Bu} variant="ghost" size="xs" onClick=${copyId}>复制<//>
          </div>
        </div>`}
        ${!done && !slip && html`<p className="cap">${err ? "订单号没出来" : "正在生成订单号"}</p>`}
        ${tip && html`<p className="cap" role="status">${tip}</p>`}
        ${!done && html`<${React.Fragment}>
          <div className="pay-qr"><img src=${acct.payQr || "share/alipay-qr.png"} alt="支付宝收款码" /></div>
          <ol className="pay-guide">
            <li>用另一部手机打开支付宝，点右上角「扫一扫」，对准这个码。只有这一部手机：先截图，再在扫一扫里选「相册」。</li>
            <li>金额填 ${yuan(fen)}。备注里填上面的订单号。</li>
            <li>付好后点「我已付款」。还不付，点「取消订单」。</li>
          </ol>
          <p className="cap">点过「我已付款」就不能自己取消。每天 8:00–22:00，机器人自动复核。核对到账后才开通。</p>
        <//>`}
      <//>`}
      ${err && html`<${Alert} type="error" message=${err} showIcon />`}
      <div className="bu-bar">
        ${find
          ? html`<${Bu} variant="ghost" disabled=${busy} onClick=${() => { setFind(false); setErr(null); }}>返回<//>`
          : step === 2 && slip && !done && !waiting
            ? html`<${Bu} variant="ghost" disabled=${busy} onClick=${cancel}>${arm ? "再点一次，确认取消" : "取消订单"}<//>`
            : !slip && step === 2 && !busy && err
              ? html`<${Bu} variant="ghost" onClick=${() => setSlipTry((n) => n + 1)}>再试一次<//>`
              : step === 1
                ? html`<${Bu} variant="ghost" size="small" onClick=${openFind}>找回订单<//>`
                : html`<span></span>`}
        <span className="bu-bar-gap"></span>
        ${find
          ? found?.status === "paid"
            ? html`<${Bu} variant="primary" onClick=${finish}>好<//>`
            : html`<${Bu} variant="primary" loading=${busy} disabled=${!q.trim()} onClick=${look}>找回<//>`
          : step === 1
          ? html`<${Bu} variant="primary" after=${have(pick) ? undefined : "right"} disabled=${have(pick)} onClick=${() => { if (!have(pick)) go(2); }}>${have(pick) ? "已有" : `下单 · ${yuan(sku.fen)}`}<//>`
          : done
            ? html`<${Bu} variant="primary" icon="check" onClick=${finish}>好<//>`
            : waiting
              ? html`<${Bu} variant="primary" disabled=${true}>已记下<//>`
              : html`<${Bu} variant="primary" loading=${busy} disabled=${!slip} onClick=${pay}>我已付款<//>`}
      </div>
    </div>
  </div>`;
}
