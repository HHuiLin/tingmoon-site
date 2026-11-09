// 价钱只写在这里。命盘上的按钮、顶上的「定价」，都读这一份。
// 高档含低档：每段大运含四主题、完整命盘、眼下十年和十二个月；十年含四主题、完整命盘和十二个月。
// 今年每个月、四主题不再单独卖。已经买过的，还能看。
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
// 价目里卖的单次。今年每个月、四主题买「现在这段大运」就有。
const SELL = ["plate", "decade", "book"];
const WITH = {
  decade: "完整命盘、今年每个月、事业、财运、感情、人际",
  book: "现在这段大运",
};
const OPEN_WORD = {
  plate: "看这张盘", decade: "看这一段", book: "看每一段", pair: "看合盘", month: "30 天", today: "30 天",
};
const PAY_TITLE = { plate: "这张盘", decade: "这一段", book: "每一段", pair: "合盘", month: "30 天" };
// 开通时从勾旁边散开的小纸屑。只这一下，颜色只用纸色、朱、墨色。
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

function SkuPack({ id, on, pick, have, note, apart }) {
  const sku = SKUS[id];
  return html`<button type="button" role="radio" aria-checked=${have ? false : on} className=${"acct-pack" + (apart ? " pack-apart" : "")} disabled=${have || undefined} onClick=${() => { if (!have) pick(id); }}>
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
// 免费版已经讲过的意思。同一组里的词换个说法也算重复，遮挡里整句拿掉。
const ECHO = [
  ["同辈", "朋友", "伙伴", "合伙", "比拼", "竞争", "拼实力", "合作", "人脉"],
  ["开销", "花钱", "借贷", "钱包"],
  ["学习", "充电", "进修", "考证", "照应", "请教"],
  ["手艺", "作品", "口碑"],
  ["表达", "突破", "换路", "换赛道", "创意"],
  ["挣钱", "业绩", "收入", "外快", "机会"],
  ["职位", "晋升", "责任"],
  ["压力", "挑战", "扛事", "难做"],
  ["独处", "钻研"],
  ["宜蓄力", "宜稳进", "宜进取", "有顺有卡"],
  ["好胜", "不服输", "想赢", "拼到底"],
  ["规矩"],
];
function freeSaid(rep) {
  if (!rep) return "";
  const bits = [];
  const g = rep.geju;
  const day = rep.table?.find((t) => t.key === "day");
  if (day && typeof STEM_IMAGE !== "undefined") bits.push(STEM_IMAGE[day.gan]);
  if (g && typeof GEJU_TEXT !== "undefined" && GEJU_TEXT[g.god]) {
    const t = GEJU_TEXT[g.god];
    bits.push(t.title, t.trait, t.ask);
    if (g.combo && typeof COMBO_TEXT !== "undefined") bits.push(COMBO_TEXT[g.combo]);
  }
  if (typeof godVoices === "function") godVoices(rep).slice(0, 2).forEach((v) => bits.push(v.tag, v.good, v.over));
  const say = (gz, gods) => { const f = fortune(rep, gz, gods); bits.push(f.text, f.weather); };
  for (const d of rep.dayun || []) if (d.shishen) say(d.gz, d.shishen);
  if (rep.year?.shishen) say(rep.year.gz, rep.year.shishen);
  if (rep.nowStep && typeof gzGods === "function" && typeof dyAdvice === "function") {
    const [gan, zhi] = gzGods(day.gan, rep.nowStep.gz);
    bits.push(dyAdvice(rep, rep.nowStep, gan, zhi));
  }
  if (typeof liuyueOf === "function" && rep.year && day) {
    const months = liuyueOf(rep.year.year);
    const nowUs = Date.now() * 1000;
    const m = months.reduce((cur, x) => (x.startUs <= nowUs ? x : cur), months[0]);
    if (m) say(m.gz, gzGods(day.gan, m.gz).join(" · "));
  }
  if (typeof comfortFree === "function") {
    const c = comfortFree(rep);
    bits.push(c.stuck, c.ease, c.now?.text);
  }
  return bits.filter(Boolean).join("\n");
}
function similarToFree(clause, said) {
  if (!said) return false;
  const body = String(clause)
    .replace(/^(事业|感情|心态|财运|人际)：/, "")
    .replace(/^\d+–\d+\s*岁/, "")
    .replace(/^[^\u4e00-\u9fff]*前\s*5\s*年/, "")
    .replace(/^[^\u4e00-\u9fff]*后\s*5\s*年/, "")
    .trim();
  const han = body.replace(/[^\u4e00-\u9fff]/g, "");
  if (han.length < 4) return false;
  for (let i = 0; i <= han.length - 4; i++) if (said.includes(han.slice(i, i + 4))) return true;
  return ECHO.some((g) => g.some((w) => body.includes(w)) && g.some((w) => said.includes(w)));
}
// 一句里和免费版重复或相近的分句去掉。剩下不够一句，就整句不要。
function unlike(text, said) {
  const raw = String(text || "");
  const label = (raw.match(/^(事业|感情|心态|财运|人际)：/) || [])[0] || "";
  const age = (raw.match(/^\d+–\d+\s*岁[\s　]*/) || [])[0] || "";
  const kept = raw.split(/(?<=[。；，])/).map((s) => s.trim()).filter((s) => s && !similarToFree(s, said));
  let body = tidyCut(kept.join(""));
  if (label && body && !body.startsWith(label)) body = label + body.replace(label, "");
  if (age && body && !body.startsWith(age.trim()) && !body.includes(age.trim())) body = age + body;
  return body.replace(/[^\u4e00-\u9fff]/g, "").length >= 8 ? body : "";
}
// 删掉半截括号，避免剩下「庚辰）：」这种残句。
function tidyCut(body) {
  return body
    .replace(/[（(][^）)]*$/g, "")
    .replace(/(^|[。；])[^。；]*[）)]：?/g, "$1")
    .replace(/^[，；。\s　]+/, "")
    .replace(/[，；]\s*$/, "");
}
function freshLines(lines, said) {
  return lines.map((s) => unlike(s, said)).filter(Boolean);
}
function gateBlocks(id, full) {
  if (!full) return null;
  const said = full.said || freeSaid(paidReg?.rep);
  const pack = (lines) => {
    const kept = freshLines(lines, said).slice(0, 5);
    return kept.length ? [{ lead: kept[0], rest: kept.slice(1) }] : null;
  };
  if (id === "decade") {
    const s = full.stages?.find((x) => x.now) || full.stages?.[0];
    if (!s) return null;
    // 事业和上面的免费大运是同一层意思。先用感情、心态，事业只留免费没写过的分句。
    return pack([s.love && `感情：${s.love}`, s.mind && `心态：${s.mind}`, s.career && `事业：${s.career}`]);
  }
  if (id === "themes") {
    const bits = ["love", "people", "wealth", "career"].flatMap((k) => {
      const t = full[k] || {};
      return [...(t.deep || []), t.year].filter(Boolean);
    });
    return pack(bits);
  }
  if (id === "year") {
    return pack((full.months?.list || []).slice(0, 5).map((row) => `${row.from}–${row.to}　${row.note || ""}`));
  }
  if (id === "book") {
    // 每一段的事业和免费大运同一句意思。遮挡用感情，免费时间表上没有这层。
    return pack((full.stages || []).filter((s) => !s.now && (s.love || s.career)).slice(0, 4).map((s) => `${s.ages}　${s.love || s.career}`));
  }
  if (id === "pair" || id === "plate") {
    return pack((full.lines || []).filter((x) => typeof x === "string" && x));
  }
  if (id === "month") {
    return pack((full.weeks || []).map((w) => [w.label, w.read].filter(Boolean).join("　")));
  }
  if (id === "today") {
    const body = unlike(full.today?.note, said);
    if (!body) return null;
    const parts = body.split(/(?<=。)/).map((s) => s.trim()).filter(Boolean);
    if (parts.length >= 2) return [{ lead: parts[0], rest: parts.slice(1) }];
    const head = splitLead(parts[0] || body);
    let lead = head.lead;
    let rest = [head.more].filter(Boolean);
    if (!rest.length && lead.length > 16) {
      const cut = lead.search(/[，；]/);
      const at = cut >= 8 ? cut + 1 : 12;
      rest = [lead.slice(at)];
      lead = lead.slice(0, at);
    }
    if (rest.length) lead = lead.replace(/[，；]+$/, "。");
    return [{ lead, rest }];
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
  // 正式页面不画假横线。句子还没到时先留一块空白，到了就上面清楚、下面糊住。
  if (wall === "gate") return html`<div className="pay-ghost" aria-hidden="true"><div className="pay-block"></div></div>`;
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
  const skuId = id === "today" ? "month" : id;
  const sku = SKUS[skuId];
  const wall = wallHost() ? picked : "gate";
  const price = sku.days === 30 ? yuan(sku.fen) : priceLabel(skuId);
  const raw = Number(peek?.size?.[id === "today" || id === "month" ? "month" : id]);
  const chars = Number.isFinite(raw) && raw > 0 ? Math.round(raw) : 0;
  const label = `${OPEN_WORD[id] || sku.name}${chars ? ` · ${chars} 字` : ""} · ${price}`;
  return html`<div className="pay-cover" data-wall=${wall}>
    <${PayGhost} id=${id} wall=${wall} peek=${peek} />
    <button type="button" className="pay-open" onClick=${() => acct.openBuy(skuId, extra)}>${label}</button>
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
  const [step, setStep] = useState(1);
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
  const [cancelled, setCancelled] = useState(null);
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
  const onceOpen = () => ["decade", "book", "plate", "pair"].find((id) => id === "pair" || !have(id)) || "decade";
  useEffect(() => {
    const one = o && SKUS[o.id];
    setStep(1); // 先选定价。确认以后才生成订单，点价钱不会直接出二维码
    setTab(!one || SKUS[o.id].days ? "member" : "once");
    setPick(one ? o.id : "month"); // 从某一行进来时，这一项先选上。定价打开时停在月会员
    setDir("fwd"); setBusy(false); setPhase("idle"); setErr(null); setSlip(null); setArm(false); setTip(null);
    setCancelled(null);
    setFind(false); setQ(""); setFound(null);
    clearTimeout(hold.current);
  }, [o?.id]);
  useEffect(() => { if (chartKey) setPick((cur) => (have(cur) ? onceOpen() : cur)); }, [chartKey, tick]);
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
  const switchTab = (t) => { setTab(t); setPick(t === "member" ? "month" : onceOpen()); };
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
      setSlip(null); setArm(false); setPhase("idle"); setCancelled("已取消"); setStep(1); setDir("back");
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
    <h2 className="acct-title">${find ? "找回订单" : step === 1 ? "定价" : done ? "已开通" : (direct ? (PAY_TITLE[o.id] || "付款") : "付款")}</h2>
    ${find ? null : html`<${Steps} step=${step} canPay=${step === 2} settled=${done} go=${go} a="选择" />`}
    <div className=${"bu-panel bu-" + dir} key=${find ? "find" : step}>
      ${find ? html`<div className="pay-find">
        <${Input} autoFocus value=${q} placeholder="订单号" aria-label="订单号" maxLength=${32} onChange=${(e) => setQ(e.target.value)} onPressEnter=${() => { if (!busy) look(); }} />
        ${found && html`<div className="bu-sum" role="status">
          <span><b>${found.name}</b><span className="cap">${orderState(found)}</span></span>
          <b className="acct-amount">${yuan(found.fen)}</b>
        </div>`}
      </div>` : step === 1 ? html`<${React.Fragment}>
        ${cancelled && html`<p className="cap" role="status">${cancelled}</p>`}
        <${Segmented} block value=${tab} onChange=${switchTab} options=${[{ label: "会员", value: "member" }, { label: "单次", value: "once" }]} />
        <div className="bu-fade" key=${tab}>
          ${tab === "member" ? html`<div className="acct-packs" role="radiogroup" aria-label="会员">
              ${["month", "yearMember"].map((id) => html`<${SkuPack} key=${id} id=${id} on=${pick === id} pick=${setPick} note=${id === "month" ? "今天、今年每个月、近期关系" : "管一年，新功能先开放"} />`)}
            </div>` : html`<div className="acct-packs" role="radiogroup" aria-label="单次">
            ${SELL.map((id) => html`<${SkuPack} key=${id} id=${id} on=${pick === id} pick=${setPick} have=${have(id)} note=${WITH[id] || ""} />`)}
            <${SkuPack} key="pair" id="pair" apart=${true} on=${pick === "pair"} pick=${setPick} />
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
        ${slip && html`<div className="pay-keep">
          <div className="pay-why-row">
            <p className="pay-why">保存订单号，换设备时，用它找回订单。</p>
            <${Bu} variant="ghost" size="xs" onClick=${openFind}>找回订单<//>
          </div>
          <div className="pay-oid">
            <button type="button" className="pay-oid-num" onClick=${copyId}>${slip.id}</button>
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
          ? html`<${Bu} variant="primary" after=${have(pick) ? undefined : "right"} disabled=${have(pick)} onClick=${() => { if (!have(pick)) { setCancelled(null); go(2); } }}>${have(pick) ? "已有" : "确认"}<//>`
          : done
            ? html`<${Bu} variant="primary" icon="check" onClick=${finish}>好<//>`
            : waiting
              ? html`<${Bu} variant="primary" disabled=${true}>已记下<//>`
              : html`<${Bu} variant="primary" loading=${busy} disabled=${!slip} onClick=${pay}>我已付款<//>`}
      </div>
    </div>
  </div>`;
}
