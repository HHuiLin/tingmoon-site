// ---------------------------------------------------------------------------
// 山水图不写进样式表。写进去的话，浏览器一解析样式就会把整张图下载下来，不管这块有没有画出来。
// 图只挂在真正出现的那一块上：没排过盘才下大图，出了结果才下卡片上的小图，打开定价才用同一张小图。
const maskStyle = (file, pos) => {
  const v = `url("share/${file}") ${pos} / cover no-repeat`;
  return { WebkitMask: v, mask: v };
};
const ShanShui = ({ className = "" }) => html`<div className=${"shanshui " + className} style=${maskStyle("shanshui.webp", "center bottom")} aria-hidden="true"></div>`;

// ---------------------------------------------------------------------------
// 账号和额度。账号状态从 /api/account/me 来；接口没开（线上没设 ACCOUNT_OPEN）或读不到时 open 是 false，
// 排盘不登录。顶栏不放登录。写定的长文和会变的那一层标价格，购买还没开放。
// 这是页面上的门：排盘和双人匹配在浏览器里计算，懂技术的人绕得过去；付费内容和选难事的文字在服务器上，绕不过去。
// ---------------------------------------------------------------------------
const AcctCtx = React.createContext(null);
// 我的命盘：排过自己的命盘就记在这台设备上（只在浏览器里，不上传），下次打开直接显示，不再显示示例。
// raw 是填的出生信息（农历、时辰、出生地都在），mark 是主站首页那张卡片的四柱记号要用的几个字：四柱、十神、起运岁数
const MINE_KEY = "bazi-mine-v1";
const mineLoad = () => {
  try {
    const j = JSON.parse(localStorage.getItem(MINE_KEY));
    if (!j || j.v !== 1 || !j.raw) return null;
    const r = j.raw;
    return { ...r, clock: r.clock ? dayjs(`${r.clock.h}:${r.clock.m}:${r.clock.s || 0}`, "H:m:s") : undefined };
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
// 邀请：别人点开带 ?yq=邀请码 的链接，先记在这台设备上，注册时一起发给服务器。记完把它从地址栏去掉，免得对方再转发时算错人。
// 分享出去的话里不提奖励，只说内容本身：微信不让诱导分享
const YQ_KEY = "bazi-invite";
(() => {
  const u = new URL(location.href), yq = u.searchParams.get("yq");
  if (!yq) return;
  if (/^[0-9a-f]{10}$/.test(yq)) try { localStorage.setItem(YQ_KEY, yq); } catch {}
  u.searchParams.delete("yq");
  history.replaceState(null, "", u.pathname + u.search + u.hash);
})();
let myYq = null; // 登录后自己的邀请码，所有发出去的链接都带上它
const siteLink = (hash = "") => "https://bazi.tingmoon.com/" + (myYq ? `?yq=${myYq}` : "") + hash;
const accountApi = async (action, body) => {
  // 断网时 fetch 抛出的是英文的 “Failed to fetch”，换成一句人话
  const res = await fetch("/api/account/" + action, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body || {}) })
    .catch(() => { throw new Error("网络不太好，过一会儿再试"); });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error || "网络不太好，过一会儿再试");
  return j;
};
function useAccountState() {
  const [st, setSt] = useState({ ready: false, open: false, preview: false, payDev: false, user: null, packs: null, support: null });
  const [offer, setOffer] = useState(null); // { id, onPaid? } 点某一行价钱，或「会员」「定价」
  const refresh = async () => {
    try {
      const res = await fetch("/api/account/me");
      const j = res.ok ? await res.json() : {};
      myYq = j.user?.invite?.code || null;
      setSt({ ready: true, open: !!j.open, preview: !!j.preview, payDev: !!j.payDev, user: j.user || null, packs: j.packs || null, costs: j.costs || null, welcomeGift: !!j.welcomeGift, support: j.support || null, supportWechat: j.supportWechat || null, supportEmail: j.supportEmail || null, payQr: j.payQr || null });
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
    TmId.onBuy = () => setOffer({ id: "catalog" }); // 旧的次数和积分套餐停售，买东西统一走定价
    return () => { window.removeEventListener("tm-id", onId); TmId.onBuy = null; };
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
  // 买额度先不做。地址上带着 ?mai=1 时只把参数去掉，不弹登录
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
  return { ...st, refresh, note, setNote, offer, askLogin: (reason) => TmId.login(reason), openPanel: () => TmId.panel(), openCredits: () => setOffer({ id: "catalog" }), openBuy: (id, extra) => setOffer({ id, ...(extra || {}) }), closeBuy: () => setOffer(null) };
}
const yuan = (fen) => "¥" + (fen / 100).toFixed(fen % 100 ? (fen % 10 ? 2 : 1) : 0);
// 和服务器 paid/entitlement.js 的 chartKeyOf 算法一样：只用来判断这张命盘解锁过没有
async function chartKeyInBrowser(chart) {
  const text = [chart.sex, ...["year", "month", "day", "hour"].map((k) => (chart.pillars[k] ? chart.pillars[k].gan + chart.pillars[k].zhi : "--"))].join("|");
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// 顶部栏右边：没登录是“登录”，登录后是剩余额度，点开看额度和退出
// 回主站：主站（tingmoon.com）和本站不同源，浏览器的换页动画用不了，所以和主站“往外走”的做法一样：先把这页淡成一张纸，再走
const HOME = "https://tingmoon.com/";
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

// 弹窗的外壳：一直挂着、只切换 open，关闭时才播得了反向动画；关掉后里面的内容销毁，下次打开是干净的
// label：读屏和代理读到的弹窗名字。弹窗里没有用 antd 的标题栏，不给名字就只读到“对话框”
function AcctDialog({ open, width, onClose, label, children }) {
  // 打开后光标直接进第一个输入框，能接着打字（手机上不抢焦点，免得键盘一下弹起来挡住面板）
  // 没有输入框时焦点落在弹窗本身，键盘和读屏从弹窗里开始，不会还停在背后的页面上
  const focusFirst = (shown) => {
    if (!shown) return;
    // antd 有的版本把 role 放在带 acct-modal 的那一层上，有的放在里面一层，两种都找
    const box = document.querySelector(".acct-modal[role=dialog]") || document.querySelector(".acct-modal [role=dialog]") || document.querySelector(".acct-wrap [role=dialog]");
    if (box && label) box.setAttribute("aria-label", label);
    const first = matchMedia("(hover: hover)").matches && document.querySelector(".acct-modal [data-first]");
    if (first) first.focus();
    else if (box && !box.contains(document.activeElement)) { box.tabIndex = -1; box.focus({ preventScroll: true }); }
  };
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  return html`<${Modal} open=${open} centered width=${width} footer=${null} title=${null} onCancel=${onClose} destroyOnClose=${true} afterOpenChange=${focusFirst}
    keyboard=${true} closable=${{ closeIcon: "关闭", "aria-label": "关闭" }}
    className="acct-modal" wrapClassName="acct-wrap" transitionName="acct-dlg" maskTransitionName="ant-fade">${children}<//>`;
}

// 付款弹窗里用的按钮和图标。尺寸、圆角、按压动效照 BoardUI 的 Button（h36 r10 / h32 r8 / h24 r4，按下缩到 .98），颜色仍用本页的朱
const Ico = ({ d }) => html`<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d=${d} /></svg>`;
const ICON = { left: "M12 4l-6 6 6 6M6 10h10", right: "M8 4l6 6-6 6M14 10H4", check: "M4 10.5l4 4 8-9", refresh: "M16 10a6 6 0 1 1-2-4.5M16 3v4h-4" };
function Bu({ variant = "secondary", size = "medium", icon, after, loading, children, className = "", ...rest }) {
  const name = [children].flat().filter((c) => typeof c === "string").join("").trim();
  return html`<button type="button" aria-label=${name || undefined} className=${`bu-btn bu-${variant} bu-${size} ${className}`} aria-busy=${loading || undefined} disabled=${loading || rest.disabled} ...${rest}>
    ${loading ? html`<i className="bu-spin" aria-hidden="true"></i>` : icon && html`<${Ico} d=${ICON[icon]} />`}
    <span className="bu-label">${children}</span>
    ${after && !loading && html`<${Ico} d=${ICON[after]} />`}
  </button>`;
}

function AccountLayer() {
  const acct = useContext(AcctCtx);
  return html`<${React.Fragment}>
    <${AcctDialog} open=${!!acct.offer} width=${460} onClose=${acct.closeBuy} label="定价和付款"><${BuyDialog} /><//>
  <//>`;
}

