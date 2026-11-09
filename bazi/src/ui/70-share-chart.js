// ---------------------------------------------------------------------------
// 发给朋友：把“最像你的一句话”画成一张图，图上带二维码，朋友扫一下就能打开，不用输网址。
// 入口不放顶部栏，放在读到被说中的那一刻：性格卡片右上角、搭配结果右上角、选了“对得上”之后。
// 图上不放生日、出生地、完整八字，也不放“不顺的时候”的内容。
// 微信里的网页调不起系统分享，也不能下载文件，只能长按图片保存；其他手机浏览器能直接“发给朋友”。另有“复制链接”，带一句话
// ---------------------------------------------------------------------------
// 每张图的内容。图是发给别人看的：不写“我的日主是……”这种自我介绍，开头就是一句被说中的话，结尾问对方“你是哪一种”
// 竖排标题按意思断开，一列最多 7 个字；没登记的按逗号断，再不行从中间断
const VERT_BREAK = {
  规矩里长出来的体面: ["规矩里", "长出来的体面"], 踏实挣来的才安心: ["踏实挣来的", "才安心"],
  才华就是你的锋芒: ["才华", "就是你的锋芒"], 靠自己站起来的人: ["靠自己", "站起来的人"], 心里有股不服输的劲: ["心里有股", "不服输的劲"],
};
function vertCols(t) {
  if (VERT_BREAK[t]) return VERT_BREAK[t];
  if (t.includes("，")) return t.split("，");
  if (t.length <= 7) return [t];
  const h = Math.ceil(t.length / 2);
  return [t.slice(0, h), t.slice(h)];
}
function shareCards(data, rep) {
  const g = rep.geju, gan = data.result.pillars.day.gan, t = GEJU_TEXT[g.god];
  return [
    { key: "summary", label: "性格", gan, me: rep.me, title: t.title, text: t.trait + (g.combo ? COMBO_TEXT[g.combo] : ""),
      hook: "扫码，看看你是哪一种", url: siteLink(), copy: `八字说我是“${t.title}”，有点准。你是哪一种？` },
  ];
}

// 按字折行；标点不放到行首，挤在上一行末尾
function wrapText(ctx, text, maxW) {
  const lines = [];
  let line = "";
  for (const ch of text) {
    if (line && ctx.measureText(line + ch).width > maxW && !"，。、；：？！”’）".includes(ch)) { lines.push(line); line = ch; }
    else line += ch;
  }
  if (line) lines.push(line);
  return lines;
}

// 分享图的画法：国风底图 + 一句大字 + 一句性格 + 左下角日主印章 + 右下角二维码。
// 底图按日主五行挑（share/art-*.jpg），印章按日主天干挑（share/seal-*.png，在 Figma「八字印章纹理」里一枚枚加的磨损）。
// 图上不放“你会……吗？”这种问自己的话，只放对外展示的文案。颜色克制：大字用跟着底图走的哑色，金色只留给细线和小字。
const SHARE_ART = {
  水: { src: "share/art-shui.jpg", txt: "#F9F4DC", gold: "#d2ae78", h1: "#EFEBDD", h2: "#CFCDC4" },
  木: { src: "share/art-mu.jpg", txt: "#F9F4DC", gold: "#d6b983", h1: "#EEF0DA", h2: "#C9D0B4" },
  火: { src: "share/art-huo.jpg", txt: "#F9F4DC", gold: "#e0be8a", h1: "#F6E4CB", h2: "#E2BE98" },
  土: { src: "share/art-tu.jpg", txt: "#F9F4DC", gold: "#e0be8a", h1: "#F7E8CC", h2: "#E7C896" },
  金: { src: "share/art-jin.jpg", txt: "#2B3340", gold: "#8B6B3A", h1: "#3A3F47", h2: "#575B60", light: true },
};
// 每枚印章在卡上的大小（含四周 10px 留白）和歪的角度，像手盖的
const SHARE_SEAL = {
  甲: ["jia", 96, 170, 2], 乙: ["yi", 140, 140, 0], 丙: ["bing", 128, 128, 3], 丁: ["ding", 112, 154, -4], 戊: ["wu", 120, 120, -2],
  己: ["ji", 120, 120, 2], 庚: ["geng", 120, 120, -3], 辛: ["xin", 238, 90, 2], 壬: ["ren", 116, 154, -2], 癸: ["gui", 128, 128, -3],
};
const imgCache = {};
function loadImg(src) {
  return (imgCache[src] ||= new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = src; }));
}
// 二维码脚本大约 58KB，只有画分享图才用。不放进打开页面时要等的那一批
let qrLib = null;
function loadQrLib() {
  if (window.qrcode) return Promise.resolve();
  if (!qrLib) {
    qrLib = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "vendor/qrcode-generator-1.4.4.js";
      s.onload = () => (window.qrcode ? resolve() : reject());
      s.onerror = () => reject();
      document.head.appendChild(s);
    });
  }
  return qrLib;
}

// 画一张 3:4 的图（1080×1440）
async function drawCard(card) {
  const W = 1080, H = 1440, M = 96;
  const A = SHARE_ART[card.me] || SHARE_ART.土, [sf, sw, sh, srot] = SHARE_SEAL[card.gan];
  const [bg, seal] = await Promise.all([loadImg(A.src), loadImg(`share/seal-${sf}.png`), loadQrLib().catch(() => {})]);
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const x = cv.getContext("2d");
  const SERIF = getComputedStyle(document.documentElement).getPropertyValue("--serif").trim() || "serif";
  const spacing = (px) => { if ("letterSpacing" in x) x.letterSpacing = `${px}px`; };
  x.drawImage(bg, 0, 0, W, H);

  // 左上：一道金线 + 小标题
  x.fillStyle = A.gold; x.globalAlpha = 0.7; x.fillRect(M, 122, 56, 1.5); x.globalAlpha = 1;
  x.font = `400 24px ${SERIF}`; spacing(8); x.textBaseline = "middle";
  x.fillText(`八字　${card.label}`, M + 72, 123);

  // 大字：按意思断行，字号按最长那行算，不超出画面
  const lines = vertCols(card.title), most = Math.max(...lines.map((l) => l.length));
  const FS = Math.min(122, Math.floor((W - M * 2) / (most * 1.1))), LH = FS * 1.35, top = 300;
  const g = x.createLinearGradient(0, top, 0, top + LH * lines.length);
  g.addColorStop(0, A.h1); g.addColorStop(1, A.h2);
  x.fillStyle = g; x.font = `500 ${FS}px ${SERIF}`; spacing(FS * 0.08); x.textBaseline = "top";
  lines.forEach((l, k) => x.fillText(l, M - 4, top + k * LH));

  // 一句性格
  let y = top + LH * lines.length + 60;
  x.fillStyle = A.txt; x.globalAlpha = 0.92; x.font = `400 30px ${SERIF}`; spacing(4);
  for (const l of wrapText(x, card.text, 560)) { x.fillText(l, M + 2, y); y += 57; }
  x.globalAlpha = 1;

  // 左下：日主印章，像落款
  x.save();
  x.globalAlpha = 0.94; if (A.light) x.globalCompositeOperation = "multiply";
  x.translate(86 + sw / 2, H - 90 - sh / 2); x.rotate(srot * Math.PI / 180);
  x.drawImage(seal, -sw / 2, -sh / 2, sw, sh);
  x.restore();

  // 右下：二维码放在一张浅色小笺上，下面两行邀请 + 网址
  const Q = 152, qx = W - M - Q, qy = H - 100 - 234;
  x.fillStyle = "#F4ECDA"; x.beginPath(); x.roundRect(qx, qy, Q, Q, 6); x.fill();
  if (window.qrcode) {
    const q = qrcode(0, "M"); q.addData(card.url); q.make();
    const n = q.getModuleCount(), cell = (Q - 20) / n;
    x.fillStyle = "#1E1E1E";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) x.fillRect(qx + 10 + c * cell, qy + 10 + r * cell, cell + 0.4, cell + 0.4);
  }
  x.textAlign = "center"; x.textBaseline = "top";
  x.fillStyle = A.txt; x.globalAlpha = 0.88; x.font = `400 18px ${SERIF}`; spacing(2);
  [card.hook.slice(0, 5), card.hook.slice(5)].forEach((l, k) => x.fillText(l, qx + Q / 2, qy + Q + 14 + k * 27));
  x.globalAlpha = 1; x.fillStyle = A.gold; x.font = `400 14px Georgia, serif`; spacing(1);
  x.fillText("bazi.tingmoon.com", qx + Q / 2, qy + Q + 14 + 2 * 27 + 6);
  return cv;
}

const canShareFiles = (() => {
  try { return !IN_WECHAT && Boolean(navigator.canShare?.({ files: [new File([""], "a.png", { type: "image/png" })] })); } catch { return false; }
})();

// 复制文字：新浏览器用剪贴板接口，不行就退回老办法
async function copyText(s) {
  try { await navigator.clipboard.writeText(s); return true; } catch {}
  const ta = document.createElement("textarea");
  ta.value = s; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;opacity:0";
  document.body.appendChild(ta); ta.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch {}
  ta.remove();
  return ok;
}

function ShareSheet({ cards, start, onClose }) {
  const [i, setI] = useState(() => Math.max(0, cards.findIndex((c) => c.key === start)));
  const [img, setImg] = useState(null); // { url, canvas }。显示用 data: 地址：网站的安全规则不放行 blob: 图片
  const [note, setNote] = useState(null);
  useEffect(() => {
    setImg(null); setNote(null);
    // 让骨架先画出来再画图，切换时不卡
    let live = true;
    const t = setTimeout(async () => { const canvas = await drawCard(cards[i]); if (live) setImg({ url: canvas.toDataURL("image/png"), canvas }); }, 30);
    return () => { live = false; clearTimeout(t); };
  }, [i]);
  const card = cards[i];
  const name = `白话命书-${card.label}.png`;
  const send = async () => {
    if (!img) return;
    const blob = await new Promise((ok) => img.canvas.toBlob(ok, "image/png"));
    if (!blob) return setNote("没保存成功，长按图片也能保存。");
    if (canShareFiles) {
      try { await navigator.share({ files: [new File([blob], name, { type: "image/png" })], text: `${card.copy} ${card.url}` }); } catch {}
      return;
    }
    // 用临时地址下载。不要把 data: 设成链接再点，那样浏览器会把当前页换成这张图
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    setNote("已保存。没找到的话，长按图片也能保存。");
  };
  const copy = async () => setNote(await copyText(`${card.copy} ${card.url}`) ? "链接已复制，去微信粘贴给朋友" : "没复制成功，长按图片保存，图上有二维码");
  return html`<${Sheet} title="发给朋友" cancelText="返回" onCancel=${onClose}>
    ${cards.length > 1 && html`<div className="cf-chips share-pick" role="group" aria-label="选一张">
      ${cards.map((c, j) => html`<button type="button" key=${c.key} className="cf-chip" aria-pressed=${i === j} onClick=${() => setI(j)}>${c.label}</button>`)}
    </div>`}
    <div className="share-img">${img ? html`<img src=${img.url} alt=${card.title} />` : html`<${Skeleton.Image} active />`}</div>
    ${IN_WECHAT && html`<p className="share-tip">长按图片，保存或发给朋友</p>`}
    <div className="share-go">
      ${!IN_WECHAT && html`<${Button} color="primary" variant="filled" size="large" block disabled=${!img} onClick=${send}>${canShareFiles ? "发给朋友" : "保存图片"}<//>`}
      <${Button} size="large" block onClick=${copy}>复制链接<//>
    </div>
    <p className="sheet-note">${note || "图上有二维码，朋友扫一下就能打开，不用输网址。图上没有你的生日和出生地。"}</p>
  <//>`;
}

// 卡片右上角的小按钮：只占角落，不加长页面
const ShareMark = ({ onClick, label = "发给朋友" }) => html`<button type="button" className="share-mark" onClick=${onClick}>${label}</button>`;

// 合盘邀请只发链接，不做分享图：结果适合两个人自己看。点“复制邀请”弹出这个弹层，先看到要发的话，再一键复制。
// 复制成功后留在这一页，只告诉对方去微信粘贴。不跳 weixin://，那个地址会把人带离命盘。
// 链接里只有一个随机编号，不带任何人的生日
function InviteSheet({ text, url, onClose }) {
  const [note, setNote] = useState(null);
  const copy = async () => {
    if (!(await copyText(`${text} ${url}`))) return setNote("没复制成功，长按上面的文字也能复制");
    setNote(IN_WECHAT ? "已复制，回到聊天里粘贴给 TA" : "已复制，打开微信粘贴给 TA");
  };
  const other = async () => { try { await navigator.share({ title: "合盘邀请", text, url }); } catch {} };
  return html`<${Sheet} title="发给 TA" cancelText="返回" onCancel=${onClose}>
    <p className="invite-text">${text}<span className="invite-url">${url}</span></p>
    <div className="share-go">
      <${Button} color="primary" variant="filled" size="large" block onClick=${copy}>复制邀请<//>
      ${!IN_WECHAT && navigator.share && html`<${Button} size="large" block onClick=${other}>用其他方式发送<//>`}
    </div>
    <p className="sheet-note">${note || "对方打开链接，填好自己的出生信息，点“加入”。链接里没有生日。"}</p>
  <//>`;
}

function plateLines(rep) {
  const lines = [];
  // 神煞和干支关系先写：免费页已经讲过十神，这两样是另一层。
  for (const t of rep.table) {
    if (t.unknown) continue;
    const n = (t.shensha || []).find((x) => SHA_USE[x]);
    if (n) { lines.push(`${n}：${SHA_USE[n]}`); break; }
  }
  if (rep.ganzhi[0]) lines.push(relText(rep.ganzhi[0]));
  for (const t of rep.table) {
    if (t.unknown || t.key === "day") continue;
    const say = POS_SAY[t.key + "-gan"];
    if (say && GOD_HERE[t.shishen]) { lines.push(`${say}${GOD_HERE[t.shishen]}。`); break; }
  }
  for (const t of rep.table) {
    if (t.unknown) continue;
    const say = POS_SAY[t.key + "-zhi"], god = t.cangShishen[0];
    if (say && GOD_HERE[god]) { lines.push(`${say}${GOD_HERE[god]}。`); break; }
  }
  return lines.filter(Boolean);
}

function ChartWords({ data, rep }) {
  const tick = useOwnTick();
  const [key, setKey] = useState(null);
  useEffect(() => {
    let stop = false;
    chartKeyInBrowser(chartOf(data, rep)).then((k) => { if (!stop) setKey(k); });
    return () => { stop = true; };
  }, [rep]);
  const on = !!(key && covers(ownRead(), key, "plate"));
  useEffect(() => {
    if (on) return;
    const lines = plateLines(rep);
    if (lines.length) publishPeek("plate", { lines, said: freeSaid(rep) });
  }, [on, rep, tick]);
  if (!on) return html`<${BuyRow} id="plate" extra=${{ onPaid: async () => { if (key) grantOwn("plate", key); } }} />`;
  return html`<${React.Fragment}>
    <${PillarReading} rep=${rep} />
    <${ShenshaList} rep=${rep} />
    <${GanzhiRelations} rep=${rep} />
  <//>`;
}

function ChartPage({ data, rep }) {
  const cols = [{ title: "", dataIndex: "row", key: "row", className: "rowhead", width: 80 }];
  const NAME = { year: "年柱", month: "月柱", day: "日柱", hour: "时柱" };
  for (const t of rep.table) {
    cols.push({ title: NAME[t.key], dataIndex: t.key, key: t.key, className: t.key === "day" ? "me-col" : "" });
  }
  const cell = (fn) => Object.fromEntries(rep.table.map((t) => [t.key, fn(t)]));
  const hidden = (t) => t.unknown ? "—" : html`<div className="cell-stack">${t.canggan.map((g, i) => html`<span key=${i} className="cg-line"><b className=${"e-" + ganEl(g)}>${g}</b><i>${t.cangShishen[i]}</i></span>`)}</div>`;
  const marks = (t) => {
    if (t.unknown) return "—";
    const names = t.shenshaAll?.length ? t.shenshaAll : (t.shensha || []);
    return names.length ? html`<div className="cell-stack sha">${names.map((n) => TERMS[n] ? html`<${Term} key=${n} t=${n} />` : html`<span key=${n}>${n}</span>`)}</div>` : html`<span className="none">—</span>`;
  };
  const rows = [
    { key: "ss", row: html`<${Term} t="干神" />`, ...cell((t) => t.unknown ? "—" : t.shishen) },
    { key: "gan", row: "天干", ...cell((t) => t.unknown ? "—" : html`<span className=${"gzc e-" + t.ganEl}>${t.gan}</span>`) },
    { key: "zhi", row: "地支", ...cell((t) => t.unknown ? "—" : html`<span className=${"gzc e-" + t.zhiEl}>${t.zhi}</span>`) },
    { key: "cg", row: html`<${Term} t="藏干" />`, ...cell(hidden) },
    { key: "sha", row: html`<${Term} t="神煞" />`, ...cell(marks) },
  ];
  // 表免费。藏干旁边是这一字的支神，神煞按这一柱列全。下面三块字是单次「完整命盘」。
  return html`
  <section id="chart">
    <h2>完整命盘</h2>
    <${Who} data=${data} />
    <${Table} className="chart" size="small" bordered columns=${cols} dataSource=${rows} pagination=${false} tableLayout="fixed" />
    <${ChartWords} data=${data} rep=${rep} />
  </section>`;
}

// 四柱各说什么：每一柱传统上对应的人生阶段和关系，再看这一柱天干、地支对你是哪种十神
const PILLAR_AREA = {
  year: { name: "年柱", ages: "大约 1–16 岁", area: "祖上、父母和你小时候的家", say: "它说的是你从哪里来：小时候家里的氛围，长辈给你留下了什么。" },
  month: { name: "月柱", ages: "大约 17–32 岁", area: "父母兄弟、工作和收入", say: "它是整张命盘的根，也最能看出你出去闯的那些年，靠什么立足。" },
  day: { name: "日柱", ages: "大约 33–48 岁", area: "你自己和伴侣", say: "天干就是你，地支是配偶宫，说的是你最亲近的关系和中年的日子。" },
  hour: { name: "时柱", ages: "大约 49 岁以后", area: "子女、晚辈和晚年", say: "它说的是你往后的日子，和你留给下一代的东西。" },
};
// 某种十神落在某一柱时，这一块生活多出来的样子
const GOD_HERE = {
  比肩: "这一块里同辈多、靠自己，凡事想自己拿主意",
  劫财: "这一块里有竞争、有比较，也有一起拼的伙伴",
  食神: "这一块里有享受、有手艺，日子过得有滋味",
  伤官: "这一块里有才华、有想法，也容易和规矩较劲",
  正财: "这一块里讲实在、讲经营，钱和日子都过得有数",
  偏财: "这一块里机会多、往来多，出手也大方",
  正官: "这一块里讲规矩、讲名声，有人管也有人托付",
  七杀: "这一块里压力大、挑战多，也逼出本事",
  正印: "这一块里有人照顾、有人教，心里有依靠",
  偏印: "这一块里想得深、爱独处，常有独特的看法",
};
// 生辰解析卡片：一个位置一张卡（年干、年支、月干、月支、日柱、时干、时支），写位置、十神、这个十神的意思，再说落在这里是什么样
const POS_SAY = {
  "year-gan": "年干看小时候外面看到的家境，和长辈给你的印象。",
  "year-zhi": "年支看家里的根基，和祖辈留给你的东西。",
  "month-gan": "月干看你在外做事、工作上露出来的样子。",
  "month-zhi": "月支是整张命盘的根，也最能看出你靠什么立足。",
  "day-zhi": "日支是配偶宫，看你最亲近的关系，和中年的日子。",
  "hour-gan": "时干看你对往后的打算，和你与晚辈的关系。",
  "hour-zhi": "时支看晚年的日子，和你留给下一代的东西。",
};
function PillarCard({ pos, name, gz, el, god, say }) {
  const [more, setMore] = useState(false);
  const v = VOICES[god];
  // 整张卡都能点：点哪儿都展开 / 收起；点十神名字（要看解释）不触发
  const flip = (e) => { if (v && !e.target.closest("button")) setMore(!more); };
  return html`<div className=${"pc" + (v ? " pc-tap" : "")} onClick=${flip}>
    <div className="pc-head"><span className=${"pc-ico e-" + el} aria-hidden="true">${gz}</span><p className="pc-t">${name}<i>·</i><${Term} t=${god} /></p></div>
    <p className="pc-def">${TERMS[god]}</p>
    <p className="pc-body">${say} ${GOD_HERE[god]}。${more && v ? `用得好时，${v.good}；用过头时，${v.over}。` : ""}${v && html`<button type="button" className="pc-more" onClick=${() => setMore(!more)}>${more ? "收起" : "…全文"}</button>`}</p>
  </div>`;
}
function PillarReading({ rep }) {
  const cards = [];
  for (const t of rep.table) {
    const a = PILLAR_AREA[t.key];
    if (t.unknown) continue;
    if (t.key !== "day") cards.push({ key: t.key + "-gan", name: a.name.replace("柱", "干"), gz: t.gan, el: t.ganEl, god: t.shishen });
    cards.push({ key: t.key + "-zhi", name: a.name.replace("柱", "支"), gz: t.zhi, el: t.zhiEl, god: t.cangShishen[0] });
  }
  const dayEl = rep.table.find((t) => t.key === "day");
  const unknown = rep.table.filter((t) => t.unknown).map((t) => PILLAR_AREA[t.key].name);
  return html`<div className="pr">
    <h3 className="gz-title">生辰解析</h3>
    <p className="lead">每个位置一张卡：先看它落了哪种十神，再看这一块生活因此多出来的样子。天干是露在外面的，地支里主要藏着的那个字是里面的。</p>
    <p className="cap">日干“<${Gz} s=${dayEl.gan} />”就是你自己，不单列。</p>
    <div className="pc-list">${cards.map((c) => html`<${PillarCard} key=${c.key} ...${c} say=${POS_SAY[c.key]} />`)}</div>
    ${unknown.length > 0 && html`<p className="cap" style=${{ marginTop: 10 }}>不知道出生时间，${unknown.join("、")}空着，对应的两张卡没有。</p>`}
  </div>`;
}

// 命盘里有的神煞：说明 + 落在哪一柱 + 怎么用
const SHA_USE = {
  天乙贵人: "遇到难处别一个人扛，开口求助，往往有人愿意帮。",
  天德贵人: "多行善、多帮人，这份厚道会回到你身上。",
  月德贵人: "待人和气，就是你最好的护身符。",
  太极贵人: "可以给自己留一点读哲学、想大问题的时间。",
  文昌贵人: "适合多读书、多写东西，考试和学习容易出成绩。",
  禄神: "把一门本事练扎实，它会一直养着你。",
  将星: "有机会带人、管事时，不妨接下来。",
  华盖: "独处不是孤僻，给自己留一块安静的地方。",
  驿马: "换城市、出差、远行，常常带来新机会。",
  桃花: "好人缘可以用在工作和交友上，感情里留意分寸。",
  红鸾: "遇到合适的人，可以大方往前走。",
  羊刃: "冲劲用在正事上是魄力，冲之前先缓一秒。",
  魁罡: "有主见是好事，关键时刻也听听别人的话。",
  空亡: "不用太担心，它只是提醒：这一柱对应的人和事，别想当然，多确认一次。",
};
function ShenshaList({ rep }) {
  const NAME = { year: "年柱", month: "月柱", day: "日柱", hour: "时柱" };
  const at = {};
  for (const t of rep.table) if (!t.unknown) for (const n of t.shensha) (at[n] ||= []).push(NAME[t.key]);
  const names = Object.keys(at);
  return html`<div className="pr">
    <h3 className="gz-title">你命盘里的神煞</h3>
    ${names.length ? html`<${React.Fragment}>
      <p className="lead">神煞是古人归纳的记号，当作性格和运势的提示看。落在哪一柱，就和那一柱对应的人生阶段、身边的人更有关。</p>
      <ul className="gz-rels">${names.map((n) => html`<li key=${n}>
        <span className=${"rel-tag " + (["羊刃", "魁罡", "空亡"].includes(n) ? "clash" : "good")}>${n.replace("贵人", "")}</span>
        <div>
          <p className="gz-name"><b>${n}</b><span className="gz-where">${at[n].join(" · ")}</span></p>
          <p className="gz-text">${TERMS[n]}${SHA_USE[n]}</p>
        </div>
      </li>`)}</ul><//>`
      : html`<p className="cap">常见的 14 个神煞，你的命盘里都没有。这不是坏事，说明命盘比较“素”，更看五行和十神本身。</p>`}
  </div>`;
}

// 四柱之间的合、冲、刑、害、破：天干一组、地支一组，每条一句白话
const REL_GOOD = ["合", "三合", "半合", "三会"];
function relText(x) {
  switch (x.kind) {
    case "合": return x.part === "干"
      ? `两个天干互相吸引、绑在一起，各自原本的作用会变弱。合起来有往${x.hua}转化的倾向，${x.huaOk ? `出生月正好属${x.hua}，有真正化成${x.hua}的条件。` : `但出生月不属${x.hua}，多半只合不化。`}`
      : "两个地支互相吸引、合在一起，表示牵绊、合作，关系比较融洽。";
    case "冲": return x.part === "干" ? "两个天干方向相反、互相顶着，表示想法上会来回权衡。" : "方向正好相对，表示变动多，也常带来走动和转机。";
    case "刑": return x.name.includes("自刑") ? "同一个字重复出现，表示对自己要求高、容易想得多。"
      : `互相较劲，叫“${x.sub}”。传统上表示人际上容易有摩擦，多沟通就能化解。`;
    case "害": return "暗中互相牵制，像关系里没说开的小心结。";
    case "破": return "力量较轻的冲撞，表示计划可能要调整，留点余地会更从容。";
    case "三合": return `三个地支合成一股${x.el}的力量，命盘里的${x.el}因此更旺。`;
    case "半合": return `三合局只凑齐两个字，也会聚出一股${x.el}的力量，但比三合弱。`;
    case "三会": return `同一个季节的三个字会齐，${x.el}的力量非常集中。`;
    default: return "";
  }
}
// 每条关系后面再接一句：落到生活里可以怎么做。涉及日柱时，多半和你自己、伴侣有关
function relTip(x) {
  const me = x.where.includes("日");
  switch (x.kind) {
    case "合": case "三合": case "半合": case "三会":
      return me ? "牵到日柱，说明你和身边亲近的人缘分深，值得好好珍惜。" : "这股合力是助力，相关的人和事容易互相成全。";
    case "冲": return me ? "冲到日柱，你自己或亲密关系里节奏多变，变的时候先稳住自己，再一起商量。" : "变动不全是坏事，很多转机就藏在变动里，留一点弹性就好。";
    case "刑": return "遇到摩擦时，先把话说开，比憋着强。";
    case "害": return "心里有疙瘩时，早点说出来，小结就不会变大。";
    case "破": return "做计划时多留一条后路，变了也不慌。";
    default: return "";
  }
}
function GanzhiRelations({ rep }) {
  const where = (w) => [...w].map((c) => c + "柱").join(" · ");
  const group = (part, empty) => {
    const items = rep.ganzhi.filter((x) => x.part === part);
    return html`<div className="gz-group">
      <h3>${part === "干" ? "天干" : "地支"}</h3>
      ${items.length ? html`<ul className="gz-rels">${items.map((x, i) => html`<li key=${i}>
        <span className=${"rel-tag " + (REL_GOOD.includes(x.kind) ? "good" : "clash")}>${x.kind}</span>
        <div>
          <p className="gz-name"><b><${Gz} s=${x.name} /></b><span className="gz-where">${where(x.where)}${x.near ? "" : "，隔着一柱，作用弱一些"}</span></p>
          <p className="gz-text">${relText(x)}${relTip(x)}</p>
        </div>
      </li>`)}</ul>` : html`<p className="cap">${empty}</p>`}
    </div>`;
  };
  return html`<div className="gz-analysis">
    <h3 className="gz-title">干支之间的关系</h3>
    <p className="lead">只看四柱之间，不含大运、流年。</p>
    ${group("干", "四柱天干之间没有相合或相冲。")}
    ${group("支", "四柱地支之间没有合、冲、刑、害、破。")}
  </div>`;
}
// 完整命盘解锁后能读到的字：生辰解析的每张卡（含点开的全文）、神煞、干支关系。上面的命盘表免费，不算。
function plateChars(rep) {
  if (!rep?.table) return 0;
  const han = (s) => (String(s || "").match(/[\u4e00-\u9fff]/g) || []).length;
  const bits = ["生辰解析", "每个位置一张卡：先看它落了哪种十神，再看这一块生活因此多出来的样子。天干是露在外面的，地支里主要藏着的那个字是里面的。"];
  const dayEl = rep.table.find((t) => t.key === "day");
  if (dayEl) bits.push(`日干${dayEl.gan}就是你自己，不单列。`);
  for (const t of rep.table) {
    const a = PILLAR_AREA[t.key];
    if (!a || t.unknown) continue;
    const card = (key, name, god) => {
      const v = VOICES[god];
      bits.push(name, god, TERMS[god], POS_SAY[key], GOD_HERE[god]);
      if (v) bits.push(`用得好时，${v.good}；用过头时，${v.over}。`);
    };
    if (t.key !== "day") card(t.key + "-gan", a.name.replace("柱", "干"), t.shishen);
    card(t.key + "-zhi", a.name.replace("柱", "支"), t.cangShishen[0]);
  }
  const unknown = rep.table.filter((t) => t.unknown).map((t) => PILLAR_AREA[t.key]?.name).filter(Boolean);
  if (unknown.length) bits.push(`不知道出生时间，${unknown.join("、")}空着，对应的两张卡没有。`);
  bits.push("你命盘里的神煞");
  const pillarName = { year: "年柱", month: "月柱", day: "日柱", hour: "时柱" };
  const at = {};
  for (const t of rep.table) if (!t.unknown) for (const n of t.shensha || []) (at[n] ||= []).push(pillarName[t.key]);
  const sha = Object.keys(at);
  if (sha.length) {
    bits.push("神煞是古人归纳的记号，当作性格和运势的提示看。落在哪一柱，就和那一柱对应的人生阶段、身边的人更有关。");
    for (const n of sha) bits.push(n, at[n].join(""), TERMS[n], SHA_USE[n]);
  } else bits.push("常见的 14 个神煞，你的命盘里都没有。这不是坏事，说明命盘比较“素”，更看五行和十神本身。");
  bits.push("干支之间的关系", "只看四柱之间，不含大运、流年。");
  for (const part of ["干", "支"]) {
    bits.push(part === "干" ? "天干" : "地支");
    const items = (rep.ganzhi || []).filter((x) => x.part === part);
    if (!items.length) bits.push(part === "干" ? "四柱天干之间没有相合或相冲。" : "四柱地支之间没有合、冲、刑、害、破。");
    for (const x of items) {
      const where = [...x.where].map((c) => c + "柱").join("");
      bits.push(x.kind, x.name, where, x.near ? "" : "隔着一柱，作用弱一些", relText(x), relTip(x));
    }
  }
  return bits.reduce((n, s) => n + han(s), 0);
}

