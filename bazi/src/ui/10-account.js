// ---------------------------------------------------------------------------
// 山水图不写进样式表。写进去的话，浏览器一解析样式就会把整张图下载下来，不管这块有没有画出来。
// 图只挂在真正出现的那一块上：没排过盘才下大图，出了结果才下卡片上的小图，打开定价才用同一张小图。
const maskStyle = (file, pos) => {
  const v = `url("share/${file}") ${pos} / cover no-repeat`;
  return { WebkitMask: v, mask: v };
};
const ShanShui = ({ className = "" }) => html`<div className=${"shanshui " + className} style=${maskStyle("shanshui.webp", "center bottom")} aria-hidden="true"></div>`;

// ---------------------------------------------------------------------------
// 账号。账号状态从 /api/account/me 来；接口没开（线上没设 ACCOUNT_OPEN）或读不到时 open 是 false，
// 排盘不登录。顶栏不放登录。写定的长文和会变的那一层标价格，购买还没开放。
// 这是页面上的门：排盘和双人匹配在浏览器里计算，懂技术的人绕得过去；付费内容的文字在服务器上，绕不过去。
// ---------------------------------------------------------------------------
const AcctCtx = React.createContext(null);

// 调接口，全站只用这一个：body 不给是 GET，给了是 POST JSON。出错时抛出给人看的一句话，带上 status、code、need。
// what 是这次要的东西（“完整版”“今天”），网络不好、本机预览没有接口时说清是哪一块
async function api(path, body, { what } = {}) {
  // 断网时 fetch 抛出的是英文的 “Failed to fetch”，换成一句人话
  const slow = (what ? `${what}没有加载出来，` : "") + "网络不太好，过一会儿再试";
  const res = await fetch("/api/" + path, body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
    .catch(() => { throw new Error(slow); });
  const j = await res.json().catch(() => ({}));
  if (res.ok) return j;
  // 只放静态文件的服务器（比如 python -m http.server）没有接口，会回 404 / 405 / 501，回复里没有 code
  if (what && !j.code && [404, 405, 501].includes(res.status)) throw new Error(`这个本机预览生成不了${what}。换成带付费预览的本机服务器再打开`);
  throw Object.assign(new Error(j.error || (what ? `${what}没有加载出来。刷新页面再试一次` : slow)), { status: res.status, code: j.code, need: j.need });
}
const accountApi = (action, body) => api("account/" + action, body || {});
// 我的命盘：排过自己的命盘就记在这台设备上（只在浏览器里，不上传），下次打开直接显示，不再显示示例。
// raw 是填的出生信息（农历、时辰、出生地都在），mark 是主站首页那张卡片的四柱记号要用的几个字：四柱、十神、起运岁数
const MINE_KEY = "bazi-mine-v1";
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
    localStorage.removeItem("bazi-pair-ta-v1");
    // 当面填的合盘记录里有对方的生日，退出时一起清掉
    const list = JSON.parse(localStorage.getItem("bazi-pair-v1") || "[]");
    if (Array.isArray(list)) localStorage.setItem("bazi-pair-v1", JSON.stringify(list.filter((x) => !x.ta)));
  } catch {}
};
const siteLink = (hash = "") => "https://bazi.linyii.xin/" + hash;
function useAccountState() {
  const [st, setSt] = useState({ ready: false, open: false, preview: false, user: null, support: null });
  const [offer, setOffer] = useState(null); // { id, onPaid? } 点某一行价钱，或「会员」「定价」
  const refresh = async () => {
    try {
      const j = await api("account/me").catch(() => ({}));
      setSt({ ready: true, open: !!j.open, preview: !!j.preview, user: j.user || null, support: j.support || null, supportWechat: j.supportWechat || null, supportEmail: j.supportEmail || null, payQr: j.payQr || null });
    } catch { setSt((s) => ({ ...s, ready: true })); }
  };
  useEffect(() => { refresh(); }, []);
  // 登录、注册、改密码、退出都在共用的账号组件（vendor/zhanghao.js）里做，这里只跟着它同步
  const [note, setNote] = useState(null); // 账号按钮下面那句提示，过一会儿自己消失
  useEffect(() => {
    const onId = (e) => {
      const t = e.detail?.type;
      if (t === "login" || t === "update") refresh();
      if (t === "logout") { mineClear(); location.reload(); } // 退出后把这台设备上刚排的命盘也清掉
    };
    window.addEventListener("tm-id", onId);
    return () => window.removeEventListener("tm-id", onId);
  }, []);
  // 付款后关了窗口或网页，开通时再打开付款窗口，停在“已开通”（15-buy.js 的 settleWait）
  useEffect(() => {
    onPaidShow((order) => setOffer((cur) => cur || { id: order.sku, done: order }));
    return () => onPaidShow(null);
  }, []);
  // 这台设备被新找回的设备顶掉了：打开“兑换或找回”，说怎么找回（15-buy.js 的 applyMine）
  useEffect(() => {
    onOutShow(() => setOffer((cur) => cur || { id: "catalog", out: true }));
    return () => onOutShow(null);
  }, []);
  // 旧链接带着 ?mai=1（原来的“买额度”）：只把参数去掉
  useEffect(() => {
    if (!st.ready) return;
    const u = new URL(location.href);
    if (u.searchParams.get("mai") !== "1") return;
    u.searchParams.delete("mai"); history.replaceState(null, "", u.pathname + u.search + u.hash);
  }, [st.ready]);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 2600);
    return () => clearTimeout(t);
  }, [note]);
  return { ...st, refresh, note, setNote, offer, askLogin: (reason) => TmId.login(reason), openPanel: () => TmId.panel(), openBuy: (id, extra) => setOffer({ id, ...(extra || {}) }), closeBuy: () => setOffer(null) };
}
const yuan = (fen) => "¥" + (fen / 100).toFixed(fen % 100 ? (fen % 10 ? 2 : 1) : 0);
// 回主站：主站（linyii.xin）和本站不同源，浏览器的换页动画用不了，所以和主站“往外走”的做法一样：先把这页淡成一张纸，再走
const HOME = "https://linyii.xin/";
// 按浏览器“后退”回到这页时，把淡掉的样子恢复
addEventListener("pageshow", (ev) => { if (ev.persisted) document.documentElement.classList.remove("lz-likai"); });
function BackHome() {
  const leave = (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // 新标签页打开等，照常
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    e.preventDefault();
    const href = e.currentTarget.href;
    document.documentElement.classList.add("lz-likai");
    setTimeout(() => { location.href = href; }, 280);
  };
  return html`<a className="bar-back" href=${HOME} onClick=${leave} aria-label="返回临听月主页">
    <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4l-6 6 6 6" /></svg>
    <span>临听月</span>
  </a>`;
}

function AccountChip() {
  return null;
}


// 关的时候 offer 已经清掉，定价弹窗里面会变成空的；收起的动画要看得见内容收回去，所以收起期间还给它上一次的 offer
function AccountLayer() {
  const acct = useContext(AcctCtx);
  const last = useRef(acct.offer);
  if (acct.offer) last.current = acct.offer;
  const held = useMemo(() => ({ ...acct, offer: acct.offer || last.current }), [acct]);
  return html`<${React.Fragment}>
    <${AcctDialog} open=${!!acct.offer} width=${460} onClose=${acct.closeBuy} label="定价和付款">
      <${AcctCtx.Provider} value=${held}><${BuyDialog} /><//>
    <//>
  <//>`;
}

