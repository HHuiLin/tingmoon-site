// ---------------------------------------------------------------------------
// 发给朋友：把“最像你的一句话”画成一张图，图上带二维码，朋友扫一下就能打开，不用输网址。
// 入口不放顶部栏，放在读到被说中的那一刻：性格卡片右上角、搭配结果右上角、选了“对得上”之后。
// 图上不放生日、出生地、完整八字，也不放“缓一缓”的内容。
// 微信里的网页调不起系统分享，也不能下载文件，只能长按图片保存；其他手机浏览器能直接“发给朋友”。另有“复制链接”，带一句话
// ---------------------------------------------------------------------------
// 每张图的内容。图是发给别人看的：不写“我的日主是……”这种自我介绍，开头就是一句被说中的话，结尾问对方“你是哪一种”
// 竖排标题按意思断开，一列最多 7 个字；没登记的按逗号断，再不行从中间断
const VERT_BREAK = {
  规矩里长出来的体面: ["规矩里", "长出来的体面"], 踏实得来的才安心: ["踏实得来的", "才安心"],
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
    { key: "summary", label: "性格", gan, me: rep.me, title: t.title, url: siteLink(), copy: `八字说我是“${t.title}”，有点准。你是哪一种？` },
  ];
}

// 十个日主各一张的海报（小红书、朋友圈的系列图）：一句话、日主印章、二维码，版式和上面的分享图是同一套。
// 句子写的是这个日主的人，按逗号断成两列。二维码用不带邀请码的首页地址
const STEM_LINE = {
  甲: "站得直，也替人挡风", 乙: "看着柔软，其实很韧", 丙: "心热，照着身边的人", 丁: "不声不响，一直亮着", 戊: "话不多，靠得住",
  己: "把身边的人，照顾好", 庚: "说到做到，讲义气", 辛: "讲究，也经得起打磨", 壬: "心宽，走得远", 癸: "细心，懂人不说破",
};
const stemCards = () => [...GAN].map((gan) => ({ key: gan, label: `日主-${gan}`, gan, me: ganEl(gan), title: STEM_LINE[gan], url: "https://bazi.linyii.xin/" }));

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

// 分享图的画法：国风底图 + 一句大字 + 左下角日主印章 + 右下角二维码。只留这三样，不加小标题、说明和邀请语。
// 底图按日主五行挑（share/art-*.jpg），印章按日主天干挑（share/seal-*.png，在 Figma「八字印章纹理」里一枚枚加的磨损）。
// 颜色克制：大字用跟着底图走的哑色。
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
  return (imgCache[src] ||= new Promise((ok, no) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = (e) => { delete imgCache[src]; no(e); };
    im.src = src;
  }));
}
// 二维码脚本大约 58KB，只有画分享图才用。不放进打开页面时要等的那一批；加载失败时清掉缓存，下次还能重试
let qrLib = null;
function loadQrLib() {
  if (window.qrcode) return Promise.resolve();
  if (!qrLib) {
    qrLib = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "vendor/qrcode-generator-1.4.4.js";
      const fail = () => { qrLib = null; s.remove(); reject(new Error("qrcode load failed")); };
      s.onload = () => (window.qrcode ? resolve() : fail());
      s.onerror = fail;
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

  // 大字：按意思断行，字号按最长那行算，不超出画面
  const lines = vertCols(card.title), most = Math.max(...lines.map((l) => l.length));
  const FS = Math.min(122, Math.floor((W - M * 2) / (most * 1.1))), LH = FS * 1.35, top = 240;
  const g = x.createLinearGradient(0, top, 0, top + LH * lines.length);
  g.addColorStop(0, A.h1); g.addColorStop(1, A.h2);
  x.fillStyle = g; x.font = `500 ${FS}px ${SERIF}`; spacing(FS * 0.08); x.textBaseline = "top";
  lines.forEach((l, k) => x.fillText(l, M - 4, top + k * LH));

  // 左下：日主印章，像落款
  x.save();
  x.globalAlpha = 0.94; if (A.light) x.globalCompositeOperation = "multiply";
  x.translate(86 + sw / 2, H - 90 - sh / 2); x.rotate(srot * Math.PI / 180);
  x.drawImage(seal, -sw / 2, -sh / 2, sw, sh);
  x.restore();

  // 右下：二维码放在一张浅色小笺上，和印章底边对齐
  const Q = 168, qx = W - M - Q, qy = H - 90 - Q;
  x.fillStyle = "#F4ECDA"; x.beginPath(); x.roundRect(qx, qy, Q, Q, 6); x.fill();
  if (window.qrcode) {
    const q = qrcode(0, "M"); q.addData(card.url); q.make();
    const n = q.getModuleCount(), cell = (Q - 20) / n;
    x.fillStyle = "#1E1E1E";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) x.fillRect(qx + 10 + c * cell, qy + 10 + r * cell, cell + 0.4, cell + 0.4);
  }
  return cv;
}

// 十张日主海报，只在本机打开（/#haibao），用来出系列图：每张能单独保存，文件名带日主
function PosterSet() {
  const [imgs, setImgs] = useState([]);
  useEffect(() => {
    let live = true;
    (async () => { for (const c of stemCards()) { const cv = await drawCard(c); if (!live) return; setImgs((a) => [...a, { c, url: cv.toDataURL("image/png") }]); } })();
    return () => { live = false; };
  }, []);
  return html`<main className="haibao">
    <h1>日主海报</h1>
    <div className="haibao-grid">${imgs.map(({ c, url }) => html`<figure key=${c.gan}>
      <img src=${url} alt=${`${c.gan}：${c.title}`} />
      <figcaption><a href=${url} download=${`临听月-日主-${c.gan}.png`}>保存${c.gan}</a></figcaption>
    </figure>`)}</div>
  </main>`;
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
    <div className="share-img">${img ? html`<img src=${img.url} alt=${card.title} />` : html`<span className="wait share-wait" aria-hidden="true"></span>`}</div>
    ${IN_WECHAT && html`<p className="share-tip">长按图片，保存或发给朋友</p>`}
    <div className="share-go">
      ${!IN_WECHAT && html`<${Bu} variant="soft" size="large" block disabled=${!img} onClick=${send}>${canShareFiles ? "发给朋友" : "保存图片"}<//>`}
      <${Bu} size="large" block onClick=${copy}>复制链接<//>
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
      <${Bu} variant="soft" size="large" block onClick=${copy}>复制邀请<//>
      ${!IN_WECHAT && navigator.share && html`<${Bu} size="large" block onClick=${other}>用其他方式发送<//>`}
    </div>
    <p className="sheet-note">${note || "对方打开链接，填好自己的出生信息，点“加入”。链接里没有生日。"}</p>
  <//>`;
}

function ChartWords({ data, rep }) {
  const tick = useOwnTick();
  const [key, setKey] = useState(null);
  const [words, setWords] = useState(null);
  const [err, setErr] = useState("");
  const [denied, setDenied] = useState(false);
  useEffect(() => {
    let stop = false;
    chartKeyOf(chartOf(data, rep)).then((k) => { if (!stop) setKey(k); });
    return () => { stop = true; };
  }, [rep]);
  const on = !!(key && covers(ownRead(), key, "plate"));
  useEffect(() => {
    if (!key) return;
    let stop = false;
    setErr("");
    setDenied(false);
    const chart = chartOf(data, rep);
    const body = on ? { ...chart, holder: payHolder() } : { ...chart, peek: true };
    fetchContent("plate", body, "完整版").then((c) => {
      if (stop) return;
      if (on) { setWords(c); return; }
      setWords(null);
      if (c.lines?.length) publishPeek("plate", { lines: c.lines, size: c.size, said: freeSaid(rep) });
    }).catch((e) => {
      if (stop) return;
      if (e.need === "sku") { setWords(null); setDenied(true); return; }
      if (on) setErr(e.message);
    });
    return () => { stop = true; };
  }, [key, on, rep, tick]);
  if (!on || denied) return html`<${BuyRow} id="plate" extra=${{ onPaid: async () => { if (key) grantOwn("plate", key); } }} />`;
  if (err) return html`<p className="cap">${err}</p>`;
  if (!words?.cards) return null;
  return html`<${React.Fragment}>
    <${PillarReading} words=${words} />
    <${ShenshaList} words=${words} />
    <${GanzhiRelations} words=${words} />
  <//>`;
}

function ChartPage({ data, rep }) {
  const NAME = { year: "年柱", month: "月柱", day: "日柱", hour: "时柱" };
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
  // 表免费。藏干旁边是这一字的支神，神煞按这一柱列全。三块字是单次「完整命盘」，在页面最下面（ChartWordsPart）。
  return html`
  <section id="chart">
    <h2>完整命盘</h2>
    <${Who} data=${data} />
    <table className="tb chart">
      <colgroup><col className="rowhead-col" />${rep.table.map((t) => html`<col key=${t.key} />`)}</colgroup>
      <thead><tr><th><span className="sr-only">项目</span></th>${rep.table.map((t) => html`<th key=${t.key} scope="col">${NAME[t.key]}</th>`)}</tr></thead>
      <tbody>${rows.map((r) => html`<tr key=${r.key}>
        <th scope="row" className="rowhead">${r.row}</th>
        ${rep.table.map((t) => html`<td key=${t.key} className=${t.key === "day" ? "me-col" : undefined}>${r[t.key]}</td>`)}
      </tr>`)}</tbody>
    </table>
  </section>`;
}

// 逐柱解释（单次「完整命盘」）：放在完整命盘页最下面，四柱表和大运流年在它上面。表和大运会常回来看，长文读一遍就够
const ChartWordsPart = ({ data, rep }) => html`<section id="chart-words"><h2>逐柱解释</h2><${ChartWords} data=${data} rep=${rep} /></section>`;

function PillarCard({ name, gz, el, god, say, here }) {
  const [more, setMore] = useState(false);
  const v = VOICES[god];
  // 整张卡都能点：点哪儿都展开 / 收起；点十神名字（要看解释）不触发
  const flip = (e) => { if (v && !e.target.closest("button")) setMore(!more); };
  return html`<div className=${"pc" + (v ? " pc-tap" : "")} onClick=${flip}>
    <div className="pc-head"><span className=${"pc-ico e-" + el} aria-hidden="true">${gz}</span><p className="pc-t">${name}<i>·</i><${Term} t=${god} /></p></div>
    <p className="pc-def">${TERMS[god]}</p>
    <p className="pc-body">${say} ${here}。${more && v ? `用得好时，${v.good}；用过头时，${v.over}。` : ""}${v && html`<button type="button" className="pc-more" onClick=${() => setMore(!more)}>${more ? "收起" : "…全文"}</button>`}</p>
  </div>`;
}
function PillarReading({ words }) {
  return html`<div className="pr">
    <h3 className="gz-title">生辰解析</h3>
    <p className="lead">${words.text.cardLead}</p>
    <p className="cap">日干“<${Gz} s=${words.dayGan} />”就是你自己，不单列。</p>
    <div className="pc-list">${words.cards.map((c) => html`<${PillarCard} key=${c.key} ...${c} />`)}</div>
    ${words.text.unknown && html`<p className="cap" style=${{ marginTop: 10 }}>${words.text.unknown}</p>`}
  </div>`;
}

function ShenshaList({ words }) {
  return html`<div className="pr">
    <h3 className="gz-title">你命盘里的神煞</h3>
    ${words.sha.length ? html`<${React.Fragment}>
      <p className="lead">${words.text.shaLead}</p>
      <ul className="gz-rels">${words.sha.map((x) => html`<li key=${x.name}>
        <span className=${"rel-tag " + (["羊刃", "魁罡", "空亡"].includes(x.name) ? "clash" : "good")}>${x.name.replace("贵人", "")}</span>
        <div>
          <p className="gz-name"><b>${x.name}</b><span className="gz-where">${x.at.join(" · ")}</span></p>
          <p className="gz-text">${TERMS[x.name]}${x.use}</p>
        </div>
      </li>`)}</ul><//>`
      : html`<p className="cap">${words.text.shaNone}</p>`}
  </div>`;
}

// 四柱之间的合、冲、刑、害、破：天干一组、地支一组，每条一句白话
const REL_GOOD = ["合", "三合", "半合", "三会"];
function GanzhiRelations({ words }) {
  const where = (w) => [...w].map((c) => c + "柱").join(" · ");
  const group = (part, empty) => {
    const items = words.rels.filter((x) => x.part === part);
    return html`<div className="gz-group">
      <h3>${part === "干" ? "天干" : "地支"}</h3>
      ${items.length ? html`<ul className="gz-rels">${items.map((x, i) => html`<li key=${i}>
        <span className=${"rel-tag " + (REL_GOOD.includes(x.kind) ? "good" : "clash")}>${x.kind}</span>
        <div>
          <p className="gz-name"><b><${Gz} s=${x.name} /></b><span className="gz-where">${where(x.where)}${x.near ? "" : "，隔着一柱，作用弱一些"}</span></p>
          <p className="gz-text">${x.text}${x.tip}</p>
        </div>
      </li>`)}</ul>` : html`<p className="cap">${empty}</p>`}
    </div>`;
  };
  return html`<div className="gz-analysis">
    <h3 className="gz-title">干支之间的关系</h3>
    ${words.text.relLead && html`<p className="lead">${words.text.relLead}</p>`}
    ${group("干", words.text.noGan)}
    ${group("支", words.text.noZhi)}
  </div>`;
}
