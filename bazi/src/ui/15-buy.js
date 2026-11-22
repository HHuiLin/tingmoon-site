// 命盘上的按钮、顶上的「定价」，都读 engine/catalog.js。
// 高档含低档：全部大运含现在这段；现在这段含完整命盘、今年每个月、事业、财运、感情、人际。
// 今年每个月、四主题不再单独卖。已经买过的还能看。再买高档时，按已付的钱补差价。
// 月会员：只有今天和近期关系，不含完整命盘、十二个月、四主题、现在这段。30 天。
// 年会员：今天、近期关系、今年每个月、年书一本。会员期内新功能先开放，页面上用 html[data-early] 认。
// 家人包：一次买几张额度，一张换一张盘的「全部大运」。不设期限，用过的一直能看。合盘不含。
const SKUS = CATALOG; // 价目在 engine/catalog.js，页面和服务器共用
// 漏斗：只记“今天这一步发生过”，不带身份和命盘。同一台浏览器同一步每天只报一次。
const FUNNEL_KEY = "bazi-funnel-v1";
const LAST_SEEN = "bazi-last-seen";
const FIRST_SEEN = "bazi-first-seen";
const bjDay = (t = Date.now()) => new Date(t + 8 * 3600e3).toISOString().slice(0, 10);
function track(e) {
  try {
    const day = bjDay();
    let s = JSON.parse(localStorage.getItem(FUNNEL_KEY) || "{}");
    if (s.day !== day) s = { day, seen: {} };
    if (s.seen[e]) return;
    s.seen[e] = 1;
    localStorage.setItem(FUNNEL_KEY, JSON.stringify(s));
    fetch("/api/funnel", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ e }), keepalive: true }).catch(() => {});
  } catch {}
}
// 回访按“隔了多少天”分档，这台浏览器只留最后来的日期。
(function funnelVisit() {
  try {
    const today = bjDay(), last = localStorage.getItem(LAST_SEEN);
    // 这个键上线前来过的不算新用户，记成 old，读出来算不出天数
    if (!localStorage.getItem(FIRST_SEEN)) localStorage.setItem(FIRST_SEEN, last ? "old" : today);
    if (last === today) return;
    localStorage.setItem(LAST_SEEN, today);
    if (!last) { track("new"); return; }
    const gap = Math.round((Date.parse(today) - Date.parse(last)) / 86400000);
    track(gap <= 7 ? "back_7" : gap <= 30 ? "back_30" : "back_old");
  } catch {}
})();
// 新用户前 7 天直接看完整的“今天”，第 8 天才出现价格。天数以服务器记的为准（paid/sku-pay.js 的 trialOpen），
// 这里只是先看一眼，过了 7 天就不去问服务器
const inFirstWeek = () => {
  try { const gap = (Date.parse(bjDay()) - Date.parse(localStorage.getItem(FIRST_SEEN))) / 86400000; return gap >= 0 && gap < 7; } catch { return false; }
};
const OWN_KEY = "bazi-own-v1";
// 这里只是缓存。本机预览先清掉，避免上次留下的开通盖住这一次；接着再向服务器对。
if (location.hostname === "localhost" || location.hostname === "127.0.0.1") {
  try { localStorage.removeItem(OWN_KEY); } catch {}
}
const ownBus = new Set();
const ownRead = () => { try { return JSON.parse(localStorage.getItem(OWN_KEY)) || {}; } catch { return {}; } };
const memberOn = (s) => (s.memberUntil || 0) > Date.now();
const tierOf = (s) => (memberOn(s) ? (s.tier || "") : "");
let ownStamp = 0;
// 从缓存起步：打开页面后的第一次对账内容没变，就不再通知，付费正文和一生命书不用重新取一遍
let ownLast = null;
try { ownLast = localStorage.getItem(OWN_KEY); } catch {}
document.documentElement.toggleAttribute("data-early", tierOf(ownRead()) === "year");
// 内容没变就不通知。每次打开页面、切回页面都会向服务器对一次开通记录，
// 以前对完不管变没变都通知，付费正文和一生命书跟着各重新取一遍，一次打开要取三遍，容易顶到内容接口的限流
const ownWrite = (s) => {
  const text = JSON.stringify(s);
  if (text === ownLast) return;
  ownLast = text;
  try { localStorage.setItem(OWN_KEY, text); } catch {}
  ownStamp += 1;
  document.documentElement.toggleAttribute("data-early", tierOf(s) === "year");
  ownBus.forEach((fn) => fn());
};
let mineGen = 0;
function applyMine(mine) {
  if (!mine || typeof mine !== "object") return;
  const charts = mine.charts && typeof mine.charts === "object" ? mine.charts : {};
  const pairs = mine.pairs && typeof mine.pairs === "object" ? mine.pairs : {};
  ownWrite({ memberUntil: Number(mine.memberUntil) || 0, tier: mine.tier || "", slotsLeft: Number(mine.slotsLeft) || 0, slotsTotal: Number(mine.slotsTotal) || 0, charts, pairs, bookGift: !!mine.bookGift });
  // 这台设备因为别的设备找回而退出了（同时最多 DEVICES 台）：打开一次“兑换或找回”，说清楚怎么回来。同一次退出只说一次
  if (typeof mine.outAt === "string" && outShow) {
    let seen = null;
    try { seen = localStorage.getItem(OUT_SEEN); localStorage.setItem(OUT_SEEN, mine.outAt); } catch {}
    if (seen !== mine.outAt) outShow();
  }
}
const OUT_SEEN = "bazi-pay-out";
let outShow = null;
function onOutShow(fn) { outShow = fn; }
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
  const chart = (s.charts || {})[key] || {};
  const owned = new Set(Object.keys(chart).filter((k) => chart[k] && !CATALOG[k]?.days));
  const tier = tierOf(s);
  if (tier === "month" || tier === "monthOld") owned.add("month");
  if (tier === "monthOld") owned.add("monthOld");
  if (tier === "year") owned.add("yearMember");
  if ((s.pairs || {})[key]) owned.add("pair");
  return opensWith(owned, id);
}
function grantOwn(id, key) {
  const s = ownRead();
  const sku = SKUS[id];
  if (sku?.days) {
    const live = (s.memberUntil || 0) > Date.now();
    const base = Math.max(Date.now(), s.memberUntil || 0);
    s.memberUntil = base + sku.days * 86400000;
    if (!live) s.tier = id === "yearMember" ? "year" : "month";
  } else if (sku?.slots) {
    s.slotsLeft = (s.slotsLeft || 0) + sku.slots;
    s.slotsTotal = (s.slotsTotal || 0) + sku.slots;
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

let liveKey = null;
// 认出正在看哪张盘以后，让价钱按钮重画一次：补差价要按这张盘算，不然先显示原价
const setLiveKey = (k) => { if (k === liveKey) return; liveKey = k; ownBus.forEach((fn) => fn()); };
// 补差价：这张盘买过阶梯上的低档，高档按差价卖（规则在 engine/catalog.js 的 LADDER）。按钮上直接是差价，不解释
const upFen = (id) => (liveKey ? priceOf(id, { owned: Object.keys(ownRead().charts?.[liveKey] || {}) }) : SKUS[id].fen);
const upgradable = (id) => !!SKUS[id] && !SKUS[id].early && !SKUS[id].days && upFen(id) < SKUS[id].fen;
const priceLabel = (id) => {
  const sku = SKUS[id];
  if (upgradable(id)) return yuan(upFen(id));
  if (sku.days === 30) return yuan(sku.fen) + " / 30 天";
  if (sku.days === 365) return yuan(sku.fen) + " / 1 年";
  if (sku.early) return yuan(priceOf(id, { second: bookSecond() }));
  return yuan(sku.fen);
};
// 名字下面一行小字，只写价格：年书写预售截止日期和第二本的价格，家人包写每张盘合多少。
// 年书比原价便宜时（预售、第二本），原价划线放在现价前面（wasFen），不用字说“原价”。
function packNote(id) {
  const sku = SKUS[id];
  if (sku?.slots) return `家人包 · 每张 ${yuan(Math.round(sku.fen / sku.slots))}`;
  if (!sku?.early) return "";
  if (bookSecond()) return "第二本";
  const next = `第二本起 ${yuan(sku.second)}`;
  if (priceOf(id) !== sku.early.fen) return next;
  const [, m, d] = sku.early.until.split("-").map(Number);
  return `预售到 ${m} 月 ${d} 日 · ${next}`;
}
const wasFen = (id) => { const sku = SKUS[id]; return sku?.early && priceOf(id, { second: bookSecond() }) < sku.fen ? sku.fen : 0; };
const bookSecond = () => Object.values(ownRead().charts || {}).some((c) => c.yearBook);
const bookOnSale = () => ["localhost", "127.0.0.1"].includes(location.hostname) || saleOpen("yearBook");
const lifeOnSale = () => ["localhost", "127.0.0.1"].includes(location.hostname) || saleOpen("life");

const ONCE = ["plate", "year", "themes", "decade", "book", "life", "pair", "yearBook"];
// 单次的阶梯：下面一档包含上面所有档。今年每个月、四主题买「现在这段大运」就有。
const ladderNow = () => (lifeOnSale() ? ["plate", "decade", "book", "life"] : ["plate", "decade", "book"]);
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

function SkuPack({ id, on, pick, have, within, apart }) {
  const sku = SKUS[id];
  const note = have ? "" : packNote(id), was = have ? 0 : wasFen(id);
  return html`<button type="button" role="radio" aria-checked=${have ? false : on} aria-label=${`${sku.name} ${have ? "已有" : priceLabel(id)}${was ? `，原价 ${yuan(was)}` : ""}${note ? `，${note}` : ""}${sku.has ? `，含${sku.has}` : ""}`} className=${"acct-pack" + (apart ? " pack-apart" : "") + (within ? " pack-within" : "")} disabled=${have || undefined} onClick=${() => { if (!have) pick(id); }}>
    <i aria-hidden="true"></i>
    <span><b>${sku.name}</b>${note && html`<span className="cap">${note}</span>`}</span>
    <em>${was > 0 && html`<s>${yuan(was)}</s>`}${have ? "已有" : priceLabel(id)}</em>
  </button>`;
}

// 会员：两列对照，有的项打勾。点列头选这一档。
function MemberCompare({ pick, setPick }) {
  const ids = ["month", "yearMember"];
  return html`<div className="mem-grid">
    <span aria-hidden="true"></span>
    <div className="mem-heads" role="radiogroup" aria-label="会员">
      ${ids.map((id) => html`<button type="button" key=${id} role="radio" aria-checked=${pick === id} aria-label=${`${SKUS[id].name} ${yuan(SKUS[id].fen)}，${SKUS[id].pay}`} className="mem-head" onClick=${() => setPick(id)}>
        <b>${SKUS[id].name}</b><em>${yuan(SKUS[id].fen)}</em><span className="cap">${SKUS[id].pay}</span>
      </button>`)}
    </div>
    ${MEMBER_PERKS.map(([k, label]) => html`<${React.Fragment} key=${k}>
      <span className="mem-perk">${label}</span>
      ${ids.map((id) => html`<span key=${id} className=${"mem-cell" + (pick === id ? " on" : "")} role="img" aria-label=${SKUS[id].perks.includes(k) ? "有" : "没有"}>${SKUS[id].perks.includes(k) ? html`<${Ico} d=${ICON.check} />` : "—"}</span>`)}
    <//>`)}
  </div>`;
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
// 说付好了、还在等核对的单。存在这台浏览器里，关掉网页再打开也接着查，可以同时等几张。
// “已开通”那一屏给人看过就删掉，不再查。
const waitList = () => { try { const v = JSON.parse(localStorage.getItem(PAY_WAIT)); return Array.isArray(v) ? v.filter((w) => w && w.id) : []; } catch { return []; } };
const waitSave = (list) => { try { if (list.length) localStorage.setItem(PAY_WAIT, JSON.stringify(list)); else localStorage.removeItem(PAY_WAIT); } catch {} };
const waitAdd = (w) => waitSave([...waitList().filter((x) => x.id !== w.id), { ...w, at: Date.now() }].slice(-5));
const waitDrop = (id) => waitSave(waitList().filter((x) => x.id !== id));
const waitSet = (id, patch) => waitSave(waitList().map((x) => (x.id === id ? { ...x, ...patch } : x)));
// 旧版本记在 sessionStorage 里，只有一张
try {
  const old = JSON.parse(sessionStorage.getItem(PAY_WAIT));
  if (old?.id) waitAdd(old);
  sessionStorage.removeItem(PAY_WAIT);
} catch {}
const WAIT_DAYS = 7; // 说付好了 7 天还没开通，不再在这台浏览器上查
function takeBack(id, key) {
  const s = ownRead();
  if (SKUS[id]?.days) { s.memberUntil = 0; s.tier = ""; }
  else if (SKUS[id]?.slots) {
    s.slotsLeft = Math.max(0, (s.slotsLeft || 0) - SKUS[id].slots);
    s.slotsTotal = Math.max(0, (s.slotsTotal || 0) - SKUS[id].slots);
  }
  else if (id === "pair") { if (s.pairs && key) delete s.pairs[key]; }
  else if (key && s.charts?.[key]) delete s.charts[key][id];
  ownWrite(s);
}
let payHook = null;
// 后台查到开通时调它。账号状态（10-account.js）登记：付款窗口关着，就打开窗口停在“已开通”。
// 不放在付款窗口里登记：窗口没打开过时那个组件还不在页面上。
let paidShow = null;
function onPaidShow(fn) { paidShow = fn; }
let settling = false;
// 查得越久隔得越长：头 3 分钟每 4 秒，20 分钟内每 20 秒，之后每分钟。服务器按 IP 限次数，
// 一直每 4 秒查，几分钟就被拦住，等真开通了反而查不到。回到这个网页时马上查一次。
const lastAsk = new Map();
const askGap = (w) => { const age = Date.now() - (w.at || 0); return age < 3 * 60e3 ? 4e3 : age < 20 * 60e3 ? 20e3 : 60e3; };
// 挨张查等核对的单。返回 { 订单号: "paid" | "wait" | "pending" | "revoked" | "gone" | "err" }，没到时间的不查
async function settleWait(force = false) {
  if (settling) return null;
  const list = waitList();
  if (!list.length) return null;
  settling = true;
  const out = {};
  try {
    for (const w of list) {
      if (Date.now() - (w.at || 0) > WAIT_DAYS * 86400000) { waitDrop(w.id); continue; }
      // 已经查到开通、只差给人看的，不用再问服务器
      if (w.order) { out[w.id] = "paid"; if (paidShow) paidShow(w.order); continue; }
      if (!force && Date.now() - (lastAsk.get(w.id) || 0) < askGap(w) - 500) continue;
      lastAsk.set(w.id, Date.now());
      try {
        const j = await accountApi("sku-status", { id: w.id, holder: w.holder });
        if (j.order.status === "paid") {
          if (!w.opened) {
            if (!(await syncOwn())) grantOwn(w.sku, w.chartKey);
            if (payHook?.id === w.id && payHook.fn) { const fn = payHook.fn; payHook = null; await fn(); }
            if (paidReg) await paidReg.load();
          }
          waitSet(w.id, { opened: true, order: j.order });
          out[w.id] = "paid";
          if (!SKUS[j.order.sku]) waitDrop(w.id);
          else if (paidShow) paidShow(j.order);
        } else if (j.order.status === "revoked") {
          if (w.opened) {
            if (!(await syncOwn())) takeBack(w.sku, w.chartKey);
            if (paidReg) await paidReg.load();
          }
          waitDrop(w.id);
          out[w.id] = "revoked";
        } else out[w.id] = j.order.claimedAt ? "wait" : "pending";
      } catch (e) {
        if (/没有这张/.test(e.message || "")) { waitDrop(w.id); out[w.id] = "gone"; }
        else out[w.id] = "err";
      }
    }
    return out;
  } finally {
    settling = false;
  }
}
setInterval(() => { if (!document.hidden) settleWait(); }, 4000);
syncOwn();
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { syncOwn(); settleWait(true); } });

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
// 正文还没到时的等待条。样子由样式生成，页面文字里不放“正在写”这类占位的话；读屏读到的是“正在加载”
function Wait() { return html`<p className="wait" role="status" aria-label="正在加载"></p>`; }
const peekBus = new Set();
// 八字、合盘、近期关系各留各的开头。合成一份的话，后到的会把前一个盖成假横线。
const peekNow = { chart: null, pair: null, month: null, plate: null, yearBook: null, life: null };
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
  ["同辈", "朋友", "伙伴", "合伙", "比拼", "对手", "拼实力", "合作", "人脉"],
  ["开销", "花钱", "借贷", "钱包"],
  ["学习", "充电", "进修", "考证", "照应", "请教"],
  ["手艺", "作品", "口碑"],
  ["表达", "突破", "换路", "换赛道", "创意"],
  ["挣钱", "业绩", "收入", "外快", "机会"],
  ["职位", "晋升", "责任"],
  ["压力", "挑战", "担事", "难做"],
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
    bits.push(c.stuck, c.ease);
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
    return [{ lead: freshLines(lines, said)[0] || "", fill: 3 }];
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
      return t.deep || [];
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
  if (id === "pair" || id === "plate" || id === "yearBook" || id === "life") {
    return pack((full.lines || []).filter((x) => typeof x === "string" && x));
  }
  if (id === "month") {
    return pack((full.weeks || []).map((w) => [w.label, w.read].filter(Boolean).join("　")));
  }
  if (id === "today") {
    const body = unlike(full.today?.note, said);
    if (!body) return [{ lead: "", fill: 1 }];
    const head = splitLead(body);
    let lead = head.lead;
    let rest = [head.more].filter(Boolean);
    if (!rest.length && lead.length > 16) {
      const cut = lead.search(/[，；]/);
      const at = cut >= 8 ? cut + 1 : 12;
      rest = [lead.slice(at)];
      lead = lead.slice(0, at);
    }
    if (rest.length) lead = lead.replace(/[，；]+$/, "。");
    return [{ lead, rest, fill: 1 }];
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
    ${head.lead && html`<p className="pay-lead">${head.lead}</p>`}
    <div className="pay-rest">${more.map((t, i) => html`<p key=${i}>${t}</p>`)}${[...Array(block.fill || 0).keys()].map((i) => html`<p key=${"f" + i} className="pay-fill"></p>`)}</div>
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
// 合盘和年书的遮挡照付费后的页面排：第一章小标题、试读、下面糊住；其余各章只列小标题，看得出买到的分成哪几章。
// 小标题读屏也读得到。糊住的是占位句，不是真的正文，付费内容不发到没付款的页面上。
// 每章都糊一段会拉到一千多像素高，按钮落在屏幕外，所以其余章只留标题。
function PairToc({ titles, lead }) {
  return html`<div className="pay-ghost"><div className="pay-block pay-toc">
    <h4>${titles[0]}</h4>
    ${lead && html`<p className="pay-lead">${lead}</p>`}
    <div className="pay-rest" aria-hidden="true"><p className="pay-fill"></p></div>
    ${titles.length > 1 && html`<ul className="pay-toc-more">${titles.slice(1).map((t, i) => html`<li key=${i}><h4>${t}</h4></li>`)}</ul>`}
  </div></div>`;
}
// 试读：合盘给三句整句，年书只露一句。和免费版重复的整句不要，不在句子中间删分句，免得读成半句。
function tocTrial(id, peek) {
  const said = peek.said || freeSaid(paidReg?.rep);
  const fresh = (peek.lines || []).filter((s) => !String(s).split(/(?<=[。；，])/).some((c) => c.trim() && similarToFree(c.trim(), said)));
  return (id === "yearBook" ? fresh.slice(0, 1) : fresh).join("");
}
function PayGhost({ id, wall, peek }) {
  if ((id === "pair" || id === "yearBook") && wall === "gate" && peek?.titles?.length) return html`<${PairToc} titles=${peek.titles} lead=${tocTrial(id, peek)} />`;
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

function BuyRow({ id, owned, extra, row }) {
  const acct = useContext(AcctCtx);
  const picked = useWall();
  useOwnTick();
  const [busy, setBusy] = useState(false);
  const peek = usePeek(["pair", "month", "plate", "yearBook", "life"].includes(id) ? id : "chart");
  if (owned) return null;
  const skuId = id === "today" ? "month" : id;
  const sku = SKUS[skuId];
  const wall = wallHost() ? picked : "gate";
  const left = id === "book" ? ownRead().slotsLeft || 0 : 0;
  const price = sku.days === 30 ? yuan(sku.fen) : priceLabel(skuId);
  const raw = Number(peek?.size?.[id === "today" || id === "month" ? "month" : id]);
  const chars = Number.isFinite(raw) && raw > 0 ? Math.round(raw) : 0;
  // 年会员还有一本年书没领：年书算在年会员里，已经付过钱，按钮和别人的一样，只是不写价格
  const gift = id === "yearBook" && ownRead().bookGift;
  const label = left > 0 ? `用家人包 · 剩 ${left} 张` : `${sku.open || sku.name}${chars ? ` · ${chars} 字` : ""}${gift ? "" : ` · ${price}`}`;
  const spend = async () => {
    if (busy || !paidReg?.chart) return;
    setBusy(true);
    try {
      const chartKey = await chartKeyInBrowser(paidReg.chart);
      applyMine((await accountApi(gift ? "sku-gift" : "sku-slot", { holder: payHolder(), chartKey })).mine);
      await paidReg.load();
    } catch (e) {
      if (/用完|还没有/.test(e?.message || "")) acct.openBuy(skuId, extra);
    }
    setBusy(false);
  };
  const act = () => { if (left > 0 || gift) spend(); else acct.openBuy(skuId, extra); };
  // row：阶梯的下一档，跟在上一档遮挡下面，不再铺第二块遮挡
  if (row) {
    const name = left > 0 ? `用家人包 · 剩 ${left} 张` : `${sku.open || sku.name}${chars ? ` · ${chars} 字` : ""}`;
    return html`<button type="button" className="sku-row" disabled=${busy || undefined} aria-label=${label} onClick=${act}>
      <span><b>${name}</b></span>
      <b className="sku-price">${price}</b>
    </button>`;
  }
  return html`<div className="pay-cover" data-wall=${wall}>
    <${PayGhost} id=${id} wall=${wall} peek=${peek} />
    <button type="button" className="pay-open" disabled=${busy || undefined} onClick=${act}>${label}</button>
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
  const [tab, setTab] = useState(direct && SKUS[o?.id]?.days ? "member" : "once");
  const [pick, setPick] = useState(direct ? o.id : "decade");
  const [mail, setMail] = useState("");
  const [mailOk, setMailOk] = useState(false);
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
  const [ask, setAsk] = useState(null);
  const [cancelled, setCancelled] = useState(null);
  const hold = useRef(null);
  const tick = useOwnTick();
  const [chartKey, setChartKey] = useState(null);
  useEffect(() => () => clearTimeout(hold.current), []);
  useEffect(() => {
    if (!paidReg?.chart) { setChartKey(null); return; }
    let stop = false;
    chartKeyInBrowser(paidReg.chart).then((k) => { if (!stop) { setLiveKey(k); setChartKey(k); } });
    return () => { stop = true; };
  }, [o?.id, tick]);
  const have = (id) => !!(chartKey && id !== "pair" && ONCE.includes(id) && covers(ownRead(), chartKey, id));
  const onceOpen = () => ["decade", "book", "plate", "pair"].find((id) => id === "pair" || !have(id)) || "decade";
  useEffect(() => {
    const one = o && SKUS[o.id];
    const shown = one && o.done; // 关着窗口时开通的单，直接给看“已开通”
    setStep(shown ? 2 : 1); // 先选定价。确认以后才生成订单，点价钱不会直接出二维码
    if (o && !shown) track("price_open");
    setMail(""); setMailOk(false);
    setTab(one && SKUS[o.id].days ? "member" : "once");
    setPick(one ? o.id : onceOpen()); // 从某一行进来时，这一项先选上。定价打开时停在单次
    setDir("fwd"); setBusy(false); setPhase(shown ? "done" : "idle"); setErr(null); setSlip(shown ? o.done : null); setArm(false); setTip(null);
    setCancelled(null);
    setFind(!!o?.out); setQ(""); setFound(null); setAsk(null);
    clearTimeout(hold.current);
  }, [o?.id]);
  // 选的这档已经有了，换到下一档没买的。只在第一步（选商品）换：付款这一步刚开通时这档也算“已有”，
  // 换了会另开一张单，“已开通”那一屏就被顶掉（单次商品出过这个问题，会员不算单次所以没事）
  useEffect(() => { if (chartKey && step === 1) setPick((cur) => (have(cur) ? onceOpen() : cur)); }, [chartKey, tick, step]);
  useEffect(() => {
    if (step !== 2 || phase === "done") return;
    if (paidReg?.chart && !chartKey) return;
    track("pay_step");
    let stop = false;
    setBusy(true); setErr(null);
    (async () => {
      try {
        const key = chartKey || null;
        const j = await accountApi("sku-order", { sku: pick, chartKey: key, holder: payHolder() });
        if (stop) return;
        setSlip(j.order);
        setPhase((p) => (p === "done" ? p : j.order.claimedAt ? "wait" : "idle"));
        if (j.order.claimedAt) waitAdd({ id: j.order.id, holder: payHolder(), sku: pick, chartKey: j.order.chartKey || key });
      } catch (e) { if (!stop) setErr(e.message); }
      if (!stop) setBusy(false);
    })();
    return () => { stop = true; };
  }, [step, pick, chartKey, slipTry]);
  useEffect(() => {
    if (phase !== "wait") return;
    let stop = false;
    const tickWait = async () => {
      const r = (await settleWait())?.[slip?.id];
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
  useEffect(() => { if (phase === "done") track("opened"); }, [phase]);
  useEffect(() => { if (phase === "done" && slip?.id) waitDrop(slip.id); }, [phase, slip?.id]);
  if (!o) return null;
  const go = (n) => { if (busy || phase === "done" || phase === "wait") return; setDir(n > step ? "fwd" : "back"); setStep(n); setErr(null); setArm(false); };
  const switchTab = (t) => { setTab(t); setPick(t === "member" ? "month" : onceOpen()); };
  const finish = () => { clearTimeout(hold.current); acct.closeBuy(); };
  const orderState = (order) => order.status === "paid" ? "已开通" : order.status === "revoked" ? "已撤回" : order.claimedAt ? "已付款，等核对" : "待付款";
  // 同一个框：TM 开头的是订单号，其余当兑换码。兑换码先问一次服务器是什么，确认后才用掉（paid/redeem.js）。
  // 用过的兑换码再输一次，和订单号一样是找回。
  const look = async () => {
    const text = q.trim();
    if (!text) { setErr("填兑换码或订单号"); return; }
    setErr(null); setFound(null); setAsk(null);
    if (/^TM/i.test(text.replace(/\s/g, ""))) {
      setBusy(true);
      try {
        const j = await accountApi("sku-lookup", { id: text, holder: payHolder() });
        setFound({ ...j.order, kicked: j.kicked || 0 });
        if (j.mine) applyMine(j.mine);
        if (j.order.status === "paid" && paidReg) await paidReg.load();
      } catch (e) { setErr(e.message || "没有查到"); }
      setBusy(false);
      return;
    }
    const code = normCode(text);
    if (!code) { setErr("兑换码不对，核对后再输一次"); return; }
    await redeem(code, false);
  };
  const redeem = async (code, confirm) => {
    setBusy(true); setErr(null);
    try {
      const j = await accountApi("sku-redeem", { code, holder: payHolder(), chartKey: chartKey || null, confirm });
      if (j.code.state === "new") {
        if (j.code.sku === "yearBook" && paidReg?.chart && !CATALOG.yearBook.ages.includes(ageBand(paidReg.chart.birthYear, paidReg.chart.currentYear))) setErr("这张盘还没有年书，这个码可以留给另一张盘。");
        else setAsk({ ...j.code, code });
      } else {
        setAsk(null);
        setFound({ ...j.order, byCode: true, kicked: j.kicked || 0 });
        if (j.mine) applyMine(j.mine);
        if (j.order.status === "paid") { if (confirm) track("opened"); if (paidReg) await paidReg.load(); }
      }
    } catch (e) { setAsk(null); setErr(e.message || "没有查到"); }
    setBusy(false);
  };
  // 兑换前给人看的是哪张盘：出生年、性别、四柱。不知道时辰的盘没有时柱
  const chartLine = (c) => c && [`${c.birthYear} 年生`, c.sex, ["year", "month", "day", "hour"].map((k) => c.pillars[k] && c.pillars[k].gan + c.pillars[k].zhi).filter(Boolean).join(" ")].join(" · ");
  const pay = async () => {
    if (!slip) return;
    setBusy(true); setErr(null);
    try {
      const j = await accountApi("sku-paid", { id: slip.id, holder: payHolder() });
      track("paid_click");
      waitAdd({ id: slip.id, holder: payHolder(), sku: pick, chartKey: slip.chartKey });
      if (o.onPaid) payHook = { id: slip.id, fn: o.onPaid };
      setSlip({ ...slip, claimedAt: new Date().toISOString(), ask: j.ask || null });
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
      waitDrop(slip.id);
      setSlip(null); setArm(false); setPhase("idle"); setCancelled("已取消"); setStep(1); setDir("back");
    } catch (e) { setErr(e.message); setArm(false); }
    setBusy(false);
  };
  // 微信是主要的联系方式（很多人打不开 Telegram），复制微信号，加好友时把订单号发过来
  const copyWechat = async () => {
    try { await navigator.clipboard.writeText(acct.supportWechat); setTip("已复制微信号。加我时把订单号发过来"); }
    catch { setTip(`微信号 ${acct.supportWechat}，加我时把订单号发过来`); }
  };
  const saveMail = async () => {
    if (!mail.trim() || mailOk) return;
    setErr(null);
    try { await accountApi("sku-email", { holder: payHolder(), email: mail }); setMailOk(true); }
    catch (e) { setErr(e.message); }
  };
  const openFind = () => { setFind(true); setErr(null); setFound(null); setAsk(null); setTip(null); };
  const copyId = async () => {
    try { await navigator.clipboard.writeText(slip.id); setTip(done ? "已复制。换设备时用它找回订单" : "已复制。付款备注里也填这个号"); }
    catch { setTip("没复制上。按住订单号，自己复制留着"); }
  };
  const sku = SKUS[pick];
  const done = phase === "done";
  const waiting = phase === "wait";
  const fen = slip?.fen ?? (sku.early ? priceOf("yearBook", { second: bookSecond() }) : upgradable(pick) ? upFen(pick) : sku.fen);
  return html`<div className=${"buy-dlg" + (done ? " is-done" : "")}>
    <div className="buy-ss" style=${maskStyle("shanshui-card.webp", "right top")} aria-hidden="true"></div>
    <h2 className="acct-title">${find ? "兑换或找回" : step === 1 ? "定价" : done ? "已开通" : (direct ? (SKUS[o.id].pay || "付款") : "付款")}</h2>
    <div className=${"bu-panel bu-" + dir} key=${find ? "find" : step}>
      ${find ? html`<div className="pay-find">
        ${o.out && !found && html`<p className="cap" role="status">这台设备已经退出：同时最多 ${DEVICES} 台设备能看。可以用订单号或兑换码找回。</p>`}
        <${Field} autoFocus invalid=${!!err} value=${q} placeholder="兑换码或订单号" aria-label="兑换码或订单号" autoComplete="off" autoCapitalize="characters" spellCheck=${false} maxLength=${32} disabled=${!!ask || found?.status === "paid"} onChange=${(e) => { setQ(e.target.value); setAsk(null); }} onPressEnter=${() => { if (!busy && !ask) look(); }} />
        ${ask && html`<div className="bu-sum" role="status">
          <span><b>${ask.name}</b>${ask.chart && html`<span className="cap">${chartLine(paidReg?.chart)}</span>`}</span>
        </div>`}
        ${ask?.credit > 0 && html`<p className="cap">这张盘在网站上补差价是 ${yuan(ask.fen - ask.credit)}，这个码可以留给另一张盘。</p>`}
        ${ask?.gift && html`<p className="cap">年会员可以领一本年书，不用兑换这个码。</p>`}
        ${found && html`<div className="bu-sum" role="status">
          <span><b>${found.name}</b><span className="cap">${orderState(found)}</span></span>
          ${!found.byCode && html`<b className="acct-amount">${yuan(found.fen)}</b>`}
        </div>`}
        ${found?.status === "paid" && html`<p className="cap" role=${found.kicked ? "status" : undefined}>${found.kicked ? "最早打开的那台设备已经退出。" : ""}换设备时，用${found.byCode ? "兑换码" : "订单号"}找回。同时最多 ${DEVICES} 台设备能看。</p>`}
      </div>` : step === 1 ? html`<${React.Fragment}>
        ${cancelled && html`<p className="cap" role="status">${cancelled}</p>`}
        <${Seg} block aria-label="会员或单次" value=${tab} onChange=${switchTab} options=${[{ label: "会员", value: "member" }, { label: "单次", value: "once" }]} />
        <div className="bu-fade" key=${tab}>
          ${tab === "member" ? html`<${MemberCompare} pick=${pick} setPick=${setPick} />` : html`<div className="acct-packs" role="radiogroup" aria-label="单次">
            <div className="pack-ladder">
              ${ladderNow().map((id, n) => html`<${SkuPack} key=${id} id=${id} on=${pick === id} pick=${setPick} have=${have(id)} within=${n < ladderNow().indexOf(pick)} />`)}
            </div>
            ${bookOnSale() && paidReg?.chart && CATALOG.yearBook.ages.includes(ageBand(paidReg.chart.birthYear, paidReg.chart.currentYear)) && html`<${SkuPack} key="yearBook" id="yearBook" apart=${true} on=${pick === "yearBook"} pick=${setPick} have=${have("yearBook")} />`}
            <${SkuPack} key="pair" id="pair" apart=${true} on=${pick === "pair"} pick=${setPick} />
            <${SkuPack} key="family3" id="family3" apart=${true} on=${pick === "family3"} pick=${setPick} />
            <${SkuPack} key="family5" id="family5" on=${pick === "family5"} pick=${setPick} />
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
        ${!done && html`<div className="pay-qr"><img src=${acct.payQr || "share/alipay-qr.png"} alt="支付宝收款码" /></div>
        <p className="cap pay-scan">用支付宝扫码。只有一部手机就先截图，再从相册扫。</p>`}
        ${slip && html`<div className="pay-oid">
          <span className="cap">${done ? "订单号" : "付款备注"}</span>
          <button type="button" className="pay-oid-num" onClick=${copyId}>${slip.id}</button>
          <${Bu} variant="ghost" size="xs" onClick=${copyId}>复制<//>
        </div>`}
        ${done && slip && html`<p className="cap">换设备时，用订单号找回。同时最多 ${DEVICES} 台设备能看。</p>`}
        ${!done && !slip && html`<p className="cap">${err ? "订单号没出来" : "正在生成订单号"}</p>`}
        ${tip && html`<p className="cap" role="status">${tip}</p>`}
        ${waiting && html`<p className="cap" role="status">每天 8:00–22:00 核对，到账后这里会自动开通。</p>`}
        ${waiting && (acct.supportWechat || slip?.ask) && html`<p className="cap acct-contact">等太久，带上订单号问我：
          ${acct.supportWechat && html`<${Bu} variant="ghost" size="xs" onClick=${copyWechat}>复制微信号<//>`}
          ${slip?.ask && html`<a href=${slip.ask} target="_blank" rel="noopener">Telegram</a>`}
        </p>`}
        ${(waiting || done) && html`<div className="pay-mail">
          <${Field} type="email" inputMode="email" autoComplete="email" maxLength=${120} placeholder="邮箱" aria-label="邮箱" value=${mail} disabled=${mailOk} onChange=${(e) => setMail(e.target.value)} onPressEnter=${saveMail} />
          <${Bu} variant="ghost" size="small" disabled=${mailOk || !mail.trim()} onClick=${saveMail}>${mailOk ? "已记下" : waiting ? "开通后告诉我" : sku.days ? "到期提醒我" : "换大运时提醒我"}<//>
        </div>`}
      <//>`}
      ${err && html`<${Note} type="error">${err}<//>`}
      <div className="bu-bar">
        ${find
          ? html`<${Bu} variant="ghost" disabled=${busy} onClick=${() => { if (ask) { setAsk(null); setErr(null); } else { setFind(false); setErr(null); } }}>返回<//>`
          : step === 2 && slip && !done && !waiting
            ? html`<${Bu} variant="ghost" disabled=${busy} onClick=${cancel}>${arm ? "再点一次，确认取消" : "取消订单"}<//>`
            : !slip && step === 2 && !busy && err
              ? html`<${Bu} variant="ghost" onClick=${() => setSlipTry((n) => n + 1)}>再试一次<//>`
              : step === 1
                ? html`<${Bu} variant="ghost" size="small" onClick=${openFind}>兑换或找回<//>`
                : html`<span></span>`}
        <span className="bu-bar-gap"></span>
        ${find
          ? found?.status === "paid"
            ? html`<${Bu} variant="primary" onClick=${finish}>好<//>`
            : ask
              ? html`<${Bu} variant="primary" loading=${busy} onClick=${() => redeem(ask.code, true)}>${ask.chart ? "兑换到这张盘" : "兑换"}<//>`
              : html`<${Bu} variant="primary" loading=${busy} disabled=${!q.trim()} onClick=${look}>确定<//>`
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
