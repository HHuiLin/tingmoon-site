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
  const [modal, setModal] = useState(null); // { kind: "auth", reason } 或 { kind: "credits" }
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
  return { ...st, refresh, modal, setModal, note, setNote, offer, askLogin: (reason) => TmId.login(reason), openPanel: () => TmId.panel(), openCredits: () => setOffer({ id: "catalog" }), openBuy: (id, extra) => setOffer({ id, ...(extra || {}) }), closeBuy: () => setOffer(null) };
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

// 两个弹窗共用的外壳：一直挂着、只切换 open，关闭时才播得了反向动画；关掉后里面的内容销毁，下次打开是干净的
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

// 我的额度：看余额 → 选额度 → 下单 → 把订单号发给我付款，确认后我开通（人工开通，以后接上收款只换这一步）
// 一个套餐：会员显示“xxx 积分/月”，首次开通时划掉原价、显示首充价
function PackRow({ id, p, on, pick, first, perUse, single }) {
  const cut = first && p.firstFen;
  // 会员：折合每次八字多少钱，和单买比
  const each = perUse ? (cut ? p.firstFen : p.fen) / (p.credits / perUse) : 0;
  const per = each ? `折合八字 ${yuan(Math.round(each))} 一次，比单买省 ${Math.round((1 - each / single) * 100)}%` : null;
  return html`<button type="button" role="radio" aria-checked=${on} className="acct-pack" onClick=${() => pick(id)}>
    <i aria-hidden="true"></i>
    <span><b>${p.title}${p.kind === "member" ? ` · ${p.credits} 积分/月` : ""}</b>${(p.note || per) && html`<small className="cap">${p.note || per}</small>`}</span>
    <em>${cut ? html`<s>${yuan(p.fen)}</s> 首充 ${yuan(p.firstFen)}` : yuan(p.fen)}</em>
    ${(cut || p.best) && html`<span className="acct-badge">${[cut && `首充立减 ${yuan(p.fen - p.firstFen)}`, p.best && "最划算"].filter(Boolean).join(" · ")}</span>`}
  </button>`;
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

// 两步：1 选套餐 → 2 付款。第 1 步永远能点回去；第 2 步有订单时才能点进去。
function Steps({ step, canPay, go, settled, a = "选套餐" }) {
  return html`<ol className="bu-steps" aria-label="付款步骤">
    <li><button type="button" className="bu-step" data-state=${step === 1 ? "now" : "done"} aria-current=${step === 1 ? "step" : undefined} onClick=${() => go(1)}>
      <b>${step === 2 ? html`<${Ico} d=${ICON.check} />` : "1"}</b><span>${a}</span></button></li>
    <li className="bu-line" data-on=${step === 2} aria-hidden="true"></li>
    <li><button type="button" className="bu-step" data-state=${settled ? "done" : step === 2 ? "now" : "todo"} aria-current=${step === 2 && !settled ? "step" : undefined} disabled=${!canPay} onClick=${() => go(2)}>
      <b>${settled ? html`<${Ico} d=${ICON.check} />` : "2"}</b><span>付款</span></button></li>
  </ol>`;
}

// 付款流程的状态和动作：选套餐 → 下单 → 付款 → 点“我已付款”。界面只管显示，不碰这些
function useCheckout(acct) {
  const [pack, setPack] = useState("m1");
  const [order, setOrder] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [tip, setTip] = useState(null);
  const [paidId, setPaidId] = useState(null); // 这次点过“我已付款”的订单
  const [repick, setRepick] = useState(true); // 打开时总是先到“选套餐”；有没付完的订单，在那一页顶上提示，选“继续付款”才去第 2 步
  const [dir, setDir] = useState("fwd"); // 切换方向，决定内容从下面升起还是从上面落下
  const panel = useRef(null);
  const mounted = useRef(false);
  const existing = order || acct.user?.pending; // 已经下好、还没开通的单
  const shown = repick ? null : existing;
  const step = shown ? 2 : 1;
  // 换步骤后，键盘和读屏用户的焦点跟着走
  useEffect(() => { if (mounted.current) panel.current?.focus({ preventScroll: true }); mounted.current = true; }, [step]);
  const go = (n) => {
    setErr(null); setTip(null);
    setDir(n > step ? "fwd" : "back");
    setRepick(n === 1);
  };
  const buy = async () => {
    setErr(null);
    if (existing && existing.pack === pack) { go(2); return; } // 选的还是同一个套餐，直接回到那张单，不重复下单
    setBusy(true);
    try { const j = await accountApi("order", { pack }); setOrder(j.order); setDir("fwd"); setRepick(false); await acct.refresh(); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  };
  // 取消没付的单。点过“我已付款”的单服务器不让取消
  const cancel = async () => {
    setBusy(true); setErr(null);
    try { await accountApi("order-cancel", { orderId: existing.id }); setOrder(null); setPaidId(null); setTip(null); setDir("back"); setRepick(true); await acct.refresh(); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const copyText = async (text, ok, fail) => {
    try { await navigator.clipboard.writeText(text); setTip(ok); }
    catch { setTip(fail); }
  };
  const copy = () => copyText(shown.id, "已复制订单号", "没复制成功，手动选中订单号吧");
  // 微信号不直接显示：点一下复制；手机浏览器里复制完直接打开微信（系统会先问“要打开微信吗”），本来就在微信里、或在电脑上，只复制
  const copyWechat = async () => {
    try { await navigator.clipboard.writeText(acct.supportWechat); }
    catch { return setTip(`没复制成功，请手动记下微信号 ${acct.supportWechat}`); }
    if (IN_WECHAT) return setTip("已复制微信号，到“添加朋友”里搜索。加我时把订单号发过来");
    if (!IS_PHONE) return setTip("已复制微信号，打开微信搜索添加。加我时把订单号发过来");
    setTip("已复制微信号，正在打开微信。到“添加朋友”里粘贴搜索，加我时把订单号发过来");
    location.href = "weixin://";
  };
  const check = async () => {
    setBusy(true);
    await acct.refresh();
    setBusy(false);
    setTip("已刷新。到账后数字会更新；还没变的话，等我确认一下。");
  };
  const devPay = async () => {
    try { await accountApi("dev-pay", { orderId: shown.id }); setOrder(null); setTip(null); await acct.refresh(); }
    catch (e) { setErr(e.message); }
  };
  const paid = async () => {
    setBusy(true); setErr(null);
    try { await accountApi("order-paid", { orderId: shown.id }); setPaidId(shown.id); await acct.refresh(); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const claimed = shown && (shown.claimedAt || (paidId === shown.id));
  return { pack, setPack, err, setErr, tip, busy, dir, panel, existing, shown, step, claimed, go, buy, cancel, copy, copyWechat, check, devPay, paid };
}

// 顶上的余额：会员积分、八字次数、合盘段数
function BalanceCard({ acct, mem, cost }) {
  return html`<div className="acct-bal">
    <div className="acct-bal-grid">
      <div><span className="cap">会员积分</span><p className="acct-num"><b>${mem.active ? mem.active.pointsLeft : 0}</b></p></div>
      <div><span className="cap">八字</span><p className="acct-num"><b>${acct.user.credits}</b> 次</p></div>
      <div><span className="cap">合盘</span><p className="acct-num"><b>${acct.user.pairCredits}</b> 段</p></div>
    </div>
    <p className="cap">解锁一张命盘的八字完整版，先用会员积分（${cost.themes.points} 分），不够再用 1 次八字额度。解锁后这张命盘一直能看。</p>
  </div>`;
}

// 第 2 步：付款。有收款码就扫码，没有就加微信发订单号
function PayStep({ acct, c }) {
  const { shown, claimed, tip, err, busy } = c;
  return html`<${React.Fragment}>
    <div className="bu-sum">
      <span className="cap">${shown.title}</span>
      <b className="acct-amount">${yuan(shown.fen)}</b>
    </div>
    ${acct.payQr
      ? html`<${React.Fragment}>
          <div className="acct-qr"><img src=${acct.payQr} alt="支付宝收款码" /></div>
          <ol className="acct-how">
            <li>用支付宝扫码，或截图后到支付宝里识别。</li>
            <li>金额填 ${yuan(shown.fen)}，备注填订单号：<code>${shown.id}</code> <${Bu} variant="ghost" size="xs" onClick=${c.copy}>复制<//></li>
            <li>付完点下面的“我已付款”。每天 8:00–22:00 核对，到账后才开通。</li>
          </ol>
        <//>`
      : html`<${React.Fragment}>
          <p className="acct-order">订单号 <code>${shown.id}</code> <${Bu} variant="ghost" size="xs" onClick=${c.copy}>复制<//></p>
          <p className="cap">${acct.supportWechat ? "点下面的“联系微信”，把订单号发给我。" : "把订单号发给我。"}我告诉你怎么付款，确认收到后手动开通。</p>
        <//>`}
    ${claimed && html`<p className="bu-done" role="status"><${Ico} d=${ICON.check} /> 已通知我，核对后给你开通。</p>`}
    ${tip && html`<p className="cap" role="status">${tip}</p>`}
    <p className="cap acct-contact">等太久或付款遇到问题，把订单号发给我：
      ${acct.supportWechat && html`<${Bu} variant="ghost" size="xs" onClick=${c.copyWechat}>联系微信<//>`}
      ${acct.support && html`<a href=${acct.support} target="_blank" rel="noopener">Telegram</a>`}
      ${acct.supportEmail && html`<a href=${"mailto:" + acct.supportEmail}>${acct.supportEmail}</a>`}
    </p>
    ${err && html`<${Alert} type="error" message=${err} showIcon />`}
    <div className="bu-bar">
      <${Bu} variant="ghost" icon="left" onClick=${() => c.go(1)}>重新选套餐<//>
      <span className="bu-bar-gap"></span>
      <${Bu} variant="secondary" icon="refresh" onClick=${c.check}>刷新额度<//>
      ${acct.payQr
        ? (claimed
          ? html`<${Bu} variant="primary" icon="check" disabled=${true}>已通知<//>`
          : html`<${Bu} variant="primary" loading=${busy} onClick=${c.paid}>我已付款<//>`)
        : (acct.supportWechat
          ? html`<${Bu} variant="primary" onClick=${c.copyWechat}>联系微信<//>`
          : html`<${Bu} variant="primary" onClick=${() => window.open(acct.support, "_blank", "noopener")}>联系我付款<//>`)}
    </div>
    ${!claimed && html`<p className="cap"><${Bu} variant="ghost" size="xs" loading=${busy} onClick=${c.cancel}>不要了，取消这张订单<//></p>`}
    ${acct.payDev && html`<${Bu} variant="ghost" size="xs" onClick=${c.devPay}>模拟付款（只在本机）<//>`}
  <//>`;
}

const dateCn = (t) => new Date(t).toLocaleDateString("zh-CN");
const packsOf = (acct, kind) => Object.entries(acct.packs || {}).filter(([, p]) => p.kind === kind);

function MemberPlans({ acct, mem, cost, c }) {
  return html`<${React.Fragment}>
    <p className="acct-status">${mem.active
      ? `${mem.active.title} · 剩 ${mem.active.pointsLeft} 积分 · ${dateCn(mem.active.endsAt)} 到期`
      : "当前未开通月会员"}</p>
    ${mem.queued?.length > 0 && html`<p className="cap">已排好下一期：${mem.queued.map((q) => `${q.title}（${dateCn(q.startsAt)} 起）`).join("、")}</p>`}
    <p className="acct-costs">八字 ${cost.themes.points} 分 · 合盘 ${cost.pair.points} 分</p>
    <ul className="acct-rules">
      ${mem.firstCharge && html`<li>首充优惠只在账号第一次开通会员时有，积分和有效期不变；之后购买恢复原价。</li>`}
      <li>有效期一个月，到期没用完的积分不累积；提前续费，从当前这期结束后开始。</li>
      <li>积分不够时，自动用对应的次数（八字 1 次，合盘 1 段）；两边都不够，需要购买。</li>
    </ul>
    <div className="acct-packs" role="radiogroup" aria-label="选会员">${packsOf(acct, "member").map(([k, p]) => html`<${PackRow} key=${k} id=${k} p=${p} on=${c.pack === k} pick=${c.setPack} first=${mem.firstCharge} perUse=${cost.themes.points} single=${acct.packs.one.fen} />`)}</div>
  <//>`;
}

function OncePlans({ acct, c }) {
  const groups = [["bazi", "八字 · 人生完整解读", `剩余 ${acct.user.credits} 次`], ["pair", "合盘 · 关系走向分析", `剩余 ${acct.user.pairCredits} 段`]];
  return html`<${React.Fragment}>
    ${groups.map(([kind, name, left]) => html`<div key=${kind}>
      <p className="acct-group"><span>${name}</span><span className="cap">${left}</span></p>
      <div className="acct-packs" role="radiogroup" aria-label=${name}>${packsOf(acct, kind).map(([k, p]) => html`<${PackRow} key=${k} id=${k} p=${p} on=${c.pack === k} pick=${c.setPack} />`)}</div>
    </div>`)}
  <//>`;
}

// 第 1 步：选套餐（月会员 / 单次购买）
function PickStep({ acct, mem, cost, tab, switchTab, c }) {
  const same = !!c.existing && c.existing.pack === c.pack;
  const pk = acct.packs?.[c.pack];
  const price = pk ? (pk.kind === "member" && mem.firstCharge ? pk.firstFen : pk.fen) : 0;
  const ex = c.existing;
  return html`<${React.Fragment}>
    ${ex && html`<div className="bu-pend" role="status">
      <p><b>你有一张没付完的订单</b><span>${ex.title} · ${yuan(ex.fen)}</span></p>
      <p className="cap">${ex.claimedAt || c.claimed ? "已通知我核对，到账后会给你开通。" : "付完了就点“继续付款”；不想要了可以取消这张单。"}</p>
      <div className="bu-pend-acts">
        <${Bu} variant="secondary" size="small" onClick=${() => c.go(2)}>${ex.claimedAt ? "查看订单" : "继续付款"}<//>
        ${!ex.claimedAt && html`<${Bu} variant="ghost" size="small" loading=${c.busy} onClick=${c.cancel}>取消这单<//>`}
      </div>
    </div>`}
    <${Segmented} block value=${tab} onChange=${switchTab} options=${[{ label: "月会员", value: "member" }, { label: "单次购买", value: "once" }]} />
    <div className="bu-fade" key=${tab}>
      ${tab === "member" ? html`<${MemberPlans} acct=${acct} mem=${mem} cost=${cost} c=${c} />` : html`<${OncePlans} acct=${acct} c=${c} />`}
    </div>
    ${c.err && html`<${Alert} type="error" message=${c.err} showIcon />`}
    <div className="bu-bar">
      <span></span>
      <${Bu} variant="primary" after="right" loading=${c.busy} onClick=${c.buy}>${same ? "继续付款" : `下单 · ${yuan(price)}`}<//>
    </div>
  <//>`;
}

function CreditsBody() {
  const acct = useContext(AcctCtx);
  const c = useCheckout(acct);
  const [tab, setTab] = useState("member"); // member 月会员 / once 单次购买
  if (!acct.user) return null;
  const mem = acct.user.member || {};
  const cost = acct.costs || { themes: { points: 20 }, pair: { points: 10 } };
  const switchTab = (t) => { setTab(t); c.setPack(t === "member" ? "m1" : "one"); c.setErr(null); };
  return html`<${React.Fragment}>
    <${ShanShui} className="acct-ss" />
    <h2 className="acct-title">额度与会员</h2>
    <${BalanceCard} acct=${acct} mem=${mem} cost=${cost} />
    <${Steps} step=${c.step} canPay=${!!c.existing} go=${c.go} />
    <div className=${"bu-panel bu-" + c.dir} key=${c.step} ref=${c.panel} tabIndex="-1" role="region" aria-label=${c.step === 1 ? "选套餐" : "付款"}>
      ${c.step === 2
        ? html`<${PayStep} acct=${acct} c=${c} />`
        : html`<${PickStep} acct=${acct} mem=${mem} cost=${cost} tab=${tab} switchTab=${switchTab} c=${c} />`}
    </div>
    <div className="acct-foot"><span className="cap">${acct.user.email}</span><${Bu} variant="ghost" size="xs" onClick=${() => { acct.setModal(null); TmId.panel(); }}>我的账号<//></div>
  <//>`;
}

function AccountLayer() {
  const acct = useContext(AcctCtx);
  const close = () => acct.setModal(null);
  return html`<${React.Fragment}>
    <${AcctDialog} open=${acct.modal?.kind === "credits"} width=${460} onClose=${close} label="我的额度"><${CreditsBody} /><//>
    <${AcctDialog} open=${!!acct.offer} width=${460} onClose=${acct.closeBuy} label="定价和付款"><${BuyDialog} /><//>
  <//>`;
}

