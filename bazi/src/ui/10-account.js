const maskStyle = (file, pos) => {
  const v = `url("share/${file}") ${pos} / cover no-repeat`;
  return { WebkitMask: v, mask: v };
};
const ShanShui = ({ className = "" }) => html`<div className=${"shanshui " + className} style=${maskStyle("shanshui.webp", "center bottom")} aria-hidden="true"></div>`;

const AcctCtx = React.createContext(null);

const READ_WAIT_MS = 8000;
const WRITE_WAIT_MS = 15000;
const READ_ONLY_POSTS = /^(content\/[\w-]+|account\/sku-(mine|status)|pair\/(full|weeks|[\w-]+\/full))$/;
async function askWithin(url, init, ms) {
  const stop = typeof AbortController === "function" ? new AbortController() : null;
  const timer = stop && setTimeout(() => stop.abort(), ms);
  try {
    const res = await fetch(url, stop ? { ...init, signal: stop.signal } : init);
    const j = await res.json().catch(() => ({}));
    if (stop?.signal.aborted) throw new Error("timeout");
    return { res, j };
  } finally { clearTimeout(timer); }
}
async function api(path, body, { what } = {}) {
  const offlineText = (what ? `${what}没有加载出来，` : "") + "网络不太好，过一会儿再试";
  const readOnly = body === undefined || READ_ONLY_POSTS.test(path);
  const init = body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
  const once = () => askWithin("/api/" + path, init, readOnly ? READ_WAIT_MS : WRITE_WAIT_MS);
  let got = await once().catch(() => null);
  if (readOnly && (!got || got.res.status >= 500)) got = await once().catch(() => got);
  if (!got) throw new Error(offlineText);
  const { res, j } = got;
  if (res.ok) return j;
  const staticServerOnly = what && !j.code && [404, 405, 501].includes(res.status);
  if (staticServerOnly) throw new Error(`这个本机预览生成不了${what}。换成带付费预览的本机服务器再打开`);
  throw Object.assign(new Error(j.error || (what ? `${what}没有加载出来。刷新页面再试一次` : offlineText)), { status: res.status, code: j.code, need: j.need });
}
const accountApi = (action, body) => api("account/" + action, body || {});
const MINE_KEY = "bazi-mine-v1";
const READ_KEY = "bazi-read-v1";
const mineLoad = () => {
  try {
    const j = JSON.parse(localStorage.getItem(MINE_KEY));
    if (!j || j.v !== 1 || !j.raw) return null;
    const r = j.raw;
    return { ...r, clock: r.clock ? clockOf(r.clock.h, r.clock.m, r.clock.s || 0) : undefined };
  } catch { return null; }
};
const mineSave = (d) => {
  try {
    const v = d.raw, p = d.result.pillars, day = p.day.gan;
    const col = (l, q) => (q ? { l, g: q.gan, z: q.zhi, gs: q.shishen === "—" ? "日主" : q.shishen, zs: shishenOf(GAN.indexOf(day), GAN.indexOf(CANGGAN[q.zhi][0])) } : { l, g: null });
    const dayun = d.result.dayun.filter((x) => !x.xiaoyun);
    const raw = { ...v, clock: v.clock ? { h: v.clock.hour(), m: v.clock.minute(), s: v.clock.second() } : undefined };
    localStorage.setItem(MINE_KEY, JSON.stringify({ v: 1, raw, ts: Date.now(),
      mark: { sex: d.input.sex, cols: [col("年", p.year), col("月", p.month), col("日", p.day), col("时", p.hour)], day, start: dayun[0]?.startAge ?? 0, birthYear: d.result.solarDate.year } }));
  } catch {}
};
const mineClear = () => {
  try {
    localStorage.removeItem(MINE_KEY);
    localStorage.removeItem(READ_KEY);
    localStorage.removeItem("bazi-pair-ta-v1");
    const list = JSON.parse(localStorage.getItem("bazi-pair-v1") || "[]");
    if (Array.isArray(list)) localStorage.setItem("bazi-pair-v1", JSON.stringify(list.filter((x) => !x.ta)));
  } catch {}
};
const siteLink = (hash = "") => "https://linyii.xin/bazi/" + hash;
const dropOldBuyParam = () => {
  const u = new URL(location.href);
  if (u.searchParams.get("mai") !== "1") return;
  u.searchParams.delete("mai"); history.replaceState(null, "", u.pathname + u.search + u.hash);
};
function useAccountState() {
  const [st, setSt] = useState({ ready: false, open: false, preview: false, user: null, support: null });
  const [offer, setOffer] = useState(null);
  const refresh = async () => {
    try {
      const j = await api("account/me").catch(() => ({}));
      setSt({ ready: true, open: !!j.open, preview: !!j.preview, user: j.user || null, support: j.support || null, supportWechat: j.supportWechat || null, supportEmail: j.supportEmail || null, payQr: j.payQr || null });
    } catch { setSt((s) => ({ ...s, ready: true })); }
    dropOldBuyParam();
  };
  useMount(refresh);
  const [note, setNote] = useState(null);
  useListen(window, "tm-id", (e) => {
    const t = e.detail?.type;
    if (t === "login" || t === "update") refresh();
    if (t === "logout") { mineClear(); location.reload(); }
  });
  useSlot(paidShow, (order) => setOffer((cur) => cur || { id: order.sku, done: order }), []);
  useSlot(outShow, () => setOffer((cur) => cur || { id: "catalog", out: true }), []);
  useTimeout(() => setNote(null), 2600, note);
  return { ...st, refresh, note, setNote, offer, askLogin: (reason) => TmId.login(reason), openPanel: () => TmId.panel(), openBuy: (id, extra) => setOffer({ id, ...(extra || {}) }), closeBuy: () => setOffer(null) };
}
const yuan = (fen) => "¥" + (fen / 100).toFixed(fen % 100 ? (fen % 10 ? 2 : 1) : 0);
const HOME = "/";
let homeFetched = false;
const fetchHomeAhead = () => {
  if (homeFetched) return;
  homeFetched = true;
  document.head.append(Object.assign(document.createElement("link"), { rel: "prefetch", href: HOME }));
};
function BackHome() {
  return html`<a className="bar-back" href=${HOME} onPointerEnter=${fetchHomeAhead} onTouchStart=${fetchHomeAhead} onFocus=${fetchHomeAhead} aria-label="返回安时主页">
    <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4l-6 6 6 6" /></svg>
    <span>安时</span>
  </a>`;
}

function AccountLayer() {
  const acct = useContext(AcctCtx);
  const lastOffer = useRef(acct.offer);
  if (acct.offer) lastOffer.current = acct.offer;
  const acctWhileClosing = useMemo(() => ({ ...acct, offer: acct.offer || lastOffer.current }), [acct]);
  return html`<${React.Fragment}>
    <${AcctDialog} open=${!!acct.offer} width=${460} onClose=${acct.closeBuy} label="定价和付款">
      <${AcctCtx.Provider} value=${acctWhileClosing}><${BuyDialog} key=${acctWhileClosing.offer?.id || ""} /><//>
    <//>
  <//>`;
}

