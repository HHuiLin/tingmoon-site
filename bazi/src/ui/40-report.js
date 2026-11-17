// ---------------------------------------------------------------------------
// 报告各节
// ---------------------------------------------------------------------------
const POS_LABEL = { year: "年", month: "月", day: "日", hour: "时" };
const fmtMin = (m) => {
  const r = Math.round(m);
  if (r === 0) return "约 0 分";
  const a = Math.abs(r);
  return (r > 0 ? "+" : "−") + (a >= 60 ? `${Math.floor(a / 60)} 小时 ${a % 60} 分` : `${a} 分`);
};

const WARN_TEXT = {
  "节气交界": "你出生在换月的节气前后一天内。出生时间差一点，月柱就可能不同。",
  "立春前后": "你出生在立春前后一天内。八字按立春换年，出生时间差一点，年柱就可能不同。",
  "时辰未知": "不知道出生时间，只排年、月、日三柱。时柱空着，和它有关的内容先不看。",
  "未提供具体时刻，子时按早子时（当日日柱）处理": "子时跨两天。没有具体钟点，按当天的日柱算。",
};

// 一句话总结：日主是什么样的“东西”，格局定下的性格基调，外格是附加的小特点
const STEM_IMAGE = {
  甲: "参天大树", 乙: "花草藤蔓", 丙: "当空的太阳", 丁: "灯火星光", 戊: "高山城墙",
  己: "田园沃土", 庚: "刀剑矿石", 辛: "珠玉首饰", 壬: "江河大海", 癸: "雨露霜雪",
};
// 每种格局：标题、一句性格、一个留给读者自己想的问题
const GEJU_TEXT = {
  正官: { title: "规矩里长出来的体面", trait: "做事有分寸、守承诺，容易在组织里被看见、被托付。", ask: "规矩给你体面，也可能成了束缚。你会为了稳妥，放过一次想冒的险吗？" },
  七杀: { title: "压力越大，越能打", trait: "敢扛事、能拍板，难关会把你逼成能镇住场面的人。", ask: "可弦一直绷着也会累。你能允许自己偶尔松一口气吗？" },
  正财: { title: "踏实得来的才安心", trait: "看重实在的回报，财富和日子都过得有数。", ask: "稳是你的底气，也可能是你的边界。你会为一个没把握的机会多走一步吗？" },
  偏财: { title: "机会来了，你接得住", trait: "对财富和人脉都敏感，待人大方，会抓机会。", ask: "来得快的也去得快。你会给自己留一份不动的底吗？" },
  正印: { title: "被好好托着的人", trait: "有人照应、肯学习，心里有安全感。", ask: "被照顾惯了，也容易等别人帮忙。你会自己先迈出那一步吗？" },
  偏印: { title: "想得深，走自己的路", trait: "直觉强，爱钻研冷门的东西，常有别人想不到的点子。", ask: "也容易想得多、做得少。你会把脑子里的东西拿出来试一试吗？" },
  食神: { title: "会享受，也会创造", trait: "性子松弛，有口福也有手艺，做喜欢的事时最出彩。", ask: "舒服久了，动力会慢下来。你会为了更好的作品再要求自己吗？" },
  伤官: { title: "才华就是你的锋芒", trait: "聪明、敢说、不服管，表达和创作是你的天赋。", ask: "锋芒太露也容易得罪人。你会为了把事做成，收一收棱角吗？" },
  比肩: { title: "靠自己站起来的人", trait: "独立、有主见，不太依赖别人，越做越稳。", ask: "什么都自己扛也累。你愿意把一部分交给别人吗？" },
  劫财: { title: "心里有股不服输的劲", trait: "冲劲足、好胜心强，认准的事拼到底。", ask: "太着急时，财富和关系都容易受影响。你会在冲之前先停一秒吗？" },
};
const COMBO_TEXT = {
  官印相生: "身边又有印星托着，容易得到认可和帮助。",
  财官相生: "财富和事业能互相带动，得到的也容易守住。",
  财官双美: "财富和事业能互相带动，得到的也容易守住。",
  杀印相生: "压力能慢慢化成本事，难的局面里也找得到办法。",
  食神制杀: "能用才华和手艺化解压力，遇强不慌。",
  食伤生财: "点子和手艺能直接带来收入。",
  食神生财: "手艺和口碑会慢慢带来收入。",
  伤官佩印: "锋芒有学识托着，聪明用得更稳。",
  伤官生财: "才华能换成收入，适合靠本事做事。",
  建禄用官: "自立之后也守规矩，容易被委以重任。",
  建禄用财: "靠自己的双手获得收入，越做越有底。",
  羊刃驾杀: "狠劲有地方用，压力越大越能镇住场面。",
  羊刃用官: "冲劲有规矩约束，是能担事的人。",
};

// ---------------------------------------------------------------------------
// 反馈：每节问一句“和你对得上吗”，看哪一段写得不准。
// 这个标签页里记一份（换命盘再回来还能看到选过什么）；同时发给 /api/feedback（functions/api/feedback.js），
// 只发段落、选项、原因和一个随机 id，不发出生信息。双击打开或接口不在时发送失败，不影响页面
// 记录的名字里有出生信息，所以放 sessionStorage：关掉标签页就没了，共用电脑的下一个人看不到。
// 不用哈希代替：生日、时辰、城市的组合太少，几秒就能挨个试出来
// ---------------------------------------------------------------------------
const FB_KEY = "bazi-feedback";
// 旧版放在 localStorage 里会一直留着，打开页面时清掉
try { localStorage.removeItem(FB_KEY); } catch {}
const FB_ANSWERS = [{ v: "yes", t: "对得上" }, { v: "half", t: "一半对得上" }, { v: "no", t: "对不上" }];
const FB_REASONS = ["说得太笼统", "具体内容不对", "没看懂", "出生时间可能不准"];
const fbLoad = () => { try { return JSON.parse(sessionStorage.getItem(FB_KEY)) || {}; } catch { return {}; } };
const fbSave = (id, rec) => { try { const all = fbLoad(); all[id] = rec; sessionStorage.setItem(FB_KEY, JSON.stringify(all)); } catch {} };
const fbSend = (body) => {
  if (!location.protocol.startsWith("http")) return;
  fetch("/api/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), keepalive: true }).catch(() => {});
};
// 只有 https 或本机地址才有 randomUUID；没有就只在本机记，不发
const newId = () => crypto.randomUUID?.() ?? null;

function Feedback({ data, part, question, onShare }) {
  const id = part + "|" + JSON.stringify(data.input);
  const [rec, setRec] = useState(() => fbLoad()[id] || null);
  const [answer, setAnswer] = useState(null);
  const [reasons, setReasons] = useState([]);
  useEffect(() => { setRec(fbLoad()[id] || null); setAnswer(null); setReasons([]); }, [id]);
  // 改选时沿用同一个随机 id，后台覆盖原来那条，不重复计数
  const save = (a, rs) => {
    const sid = fbLoad()[id]?.sid || newId();
    const r = { sid, answer: a, reasons: rs, at: new Date().toISOString() };
    fbSave(id, r); setRec(r);
    if (sid) fbSend({ id: sid, part, answer: a, reasons: rs });
  };
  const pick = (v) => { if (v === "yes") save(v, []); else { setAnswer(v); setReasons([]); } };
  const toggle = (x) => setReasons((rs) => rs.includes(x) ? rs.filter((y) => y !== x) : [...rs, x]);

  if (rec) return html`<div className="fb">
    <p className="fb-done">已记下，谢谢<${Button} type="link" size="small" onClick=${() => { setRec(null); setAnswer(null); }}>改选<//>
      ${onShare && rec.answer === "yes" && html`<span className="fb-share">说中了？<${Button} type="link" size="small" onClick=${onShare}>发给朋友看看<//></span>`}</p>
    ${rec.reasons.includes("出生时间可能不准") && html`<p className="fb-tip">出生时间差十几分钟，时柱就可能变，性格和运势都会跟着变。可以改选“只知道时辰”，再排一次对比看看。</p>`}
  </div>`;
  return html`<div className="fb" role="group" aria-label=${question}>
    <div className="fb-opts">
      ${FB_ANSWERS.map((x) => html`<${Button} key=${x.v} size="small" color=${answer === x.v ? "primary" : "default"} variant=${answer === x.v ? "filled" : "outlined"} aria-pressed=${answer === x.v} onClick=${() => pick(x.v)}>${x.t}<//>`)}
    </div>
    ${answer && html`<div className="fb-why">
      <p className="fb-q">哪里对不上？可以多选</p>
      <div className="fb-opts">
        ${FB_REASONS.map((x) => html`<${Button} key=${x} size="small" color=${reasons.includes(x) ? "primary" : "default"} variant=${reasons.includes(x) ? "filled" : "outlined"} aria-pressed=${reasons.includes(x)} onClick=${() => toggle(x)}>${x}<//>`)}
      </div>
      <${Button} style=${{ marginTop: 10 }} color="primary" variant="filled" disabled=${!reasons.length} onClick=${() => save(answer, reasons)}>记下反馈<//>
    </div>`}
  </div>`;
}

// 日柱第一句：null 是还在取，空字符串是没有这一句（没审定或取失败），都不提示
function useDayLine(data, rep) {
  const day = data.result.pillars.day;
  const gz = day.gan + day.zhi;
  const [got, setGot] = useState(null);
  useEffect(() => {
    let stop = false;
    fetchContent("dayLine", chartOf(data, rep), "日柱")
      .then((c) => { if (!stop) setGot({ gz, text: c?.first || "" }); })
      .catch(() => { if (!stop) setGot({ gz, text: "" }); });
    return () => { stop = true; };
  }, [gz]);
  return got?.gz === gz ? got.text : null;
}

function Summary({ data, rep, onShare, go }) {
  const day = data.result.pillars.day;
  const g = rep.geju;
  const t = GEJU_TEXT[g.god];
  const line = useDayLine(data, rep);
  return html`<div className=${"summary e-" + rep.me}>
    <div className="sum-ss" style=${maskStyle("shanshui-card.webp", "right bottom")} aria-hidden="true"></div>
    <span className="sum-seal" aria-hidden="true">${day.gan}</span>
    ${onShare && html`<${ShareMark} onClick=${() => onShare("summary")} />`}
    <p className="sum-me">日主是<b className=${"e-" + rep.me}>${day.gan}</b>，属${g.yang ? "阳" : "阴"}${rep.me}，像${STEM_IMAGE[day.gan]}</p>
    <h2 className="sum-title">${t.title}</h2>
    ${line !== "" && html`<p className="sum-day">${line || " "}</p>`}
    ${line && html`<${SummaryLife} data=${data} rep=${rep} go=${go} />`}
    <div className="sum-row">
      <span className="sum-k"><${Term} t="格局" /></span>
      <span className="sum-geju">${g.name}${g.combo ? html`<i>·</i>${g.combo}` : ""}</span>
    </div>
    <p className="sum-text">${t.trait}${g.combo ? COMBO_TEXT[g.combo] : ""}</p>
    <p className="sum-ask">${t.ask}</p>
    ${g.outer.length > 0 && html`<div className="sum-row sum-outer">
      <span className="sum-k"><${Term} t="外格" /></span>
      <span className="sum-tags">${g.outer.map((n) => html`<${Term} key=${n} t=${n} className="tag" />`)}</span>
    </div>`}
  </div>`;
}

// 性别、公历、农历、出生地一行：封面和完整命盘页都用
function Who({ data }) {
  const { input, raw, result: r } = data;
  const sd = r.solarDate;
  const timeText = raw.timeMode === "clock" ? raw.clock.format("HH:mm") : raw.timeMode === "shichen" ? raw.shichen + "时" : "时间不详";
  return html`<div className="who">
    <span><b>${input.sex}</b></span>
    <span>公历 ${sd.year} 年 ${sd.month} 月 ${sd.day} 日 ${timeText}</span>
    <span>农历 ${r.lunarText}</span>
    ${input.city && html`<span>出生地 ${input.city.name}</span>`}
  </div>`;
}

function Cover({ data, rep, onShare, go }) {
  const { result: r } = data;
  const p = r.pillars;
  const c = r.correction;
  const notes = [...r.notes, ...r.warnings.map((w) => WARN_TEXT[w] || w)];
  if (r.zishi === "夜子时") notes.push("23 点以后出生，按“过了 23 点就算第二天”排日柱。也有流派仍算当天，两种说法都有。");

  return html`
  <section id="cover">
    ${data.sample && html`<div className="sample-note">
      <p>示例</p>
      <${Button} className="sample-go" onClick=${() => {
        document.querySelector(".side")?.scrollIntoView({ behavior: "smooth" });
        document.querySelector(".pick-row")?.focus({ preventScroll: true });
      }}>填我的出生信息<//>
    </div>`}
    <${Summary} data=${data} rep=${rep} onShare=${onShare} go=${go} />
    ${!data.sample && html`<${Feedback} data=${data} part="summary" question="这段性格，和你对得上吗？" onShare=${() => onShare("summary")} />`}
    <${Who} data=${data} />
    <div className="pillars" aria-label="四柱">
      ${["year", "month", "day", "hour"].map((k) => {
        const q = p[k];
        if (!q) return html`<div className="pillar unknown" key=${k}><span className="lab">${POS_LABEL[k]}</span><span className="gz">未知</span></div>`;
        return html`<div className=${"pillar" + (k === "day" ? " me" : "")} key=${k}>
          <span className="lab">${POS_LABEL[k]}</span>
          <span className=${"gz e-" + ganEl(q.gan)}>${q.gan}</span><${El} e=${ganEl(q.gan)} />
          <span className=${"gz e-" + zhiEl(q.zhi)}>${q.zhi}</span><${El} e=${zhiEl(q.zhi)} />
        </div>`;
      })}
    </div>
    ${c && html`<p className="time-note">${c.city}太阳时间 ${c.localText.slice(11)}，${r.shichen}时</p>`}
    ${c && html`<${Basis} label="看时间怎么换算">
      <div className="steps">
        <div><span>出生证上的时间</span><b>${c.clockText.slice(11)}</b></div>
        ${c.dst && html`<div><span>去掉夏令时</span><b>−1 小时</b></div>`}
        <div><span>${c.city}在东经 ${c.lon}°，${c.lon < 120 ? "比北京时间的基准线偏西，太阳来得晚" : "比北京时间的基准线偏东，太阳来得早"}</span><b>${fmtMin(c.longitudeMin)}</b></div>
        <div><span>这天地球公转带来的偏差</span><b>${fmtMin(c.eotMin)}</b></div>
        <div><span>当地太阳时间</span><b>${c.localText.slice(5)}</b></div>
      </div>
      <p style=${{ marginTop: 8 }}>年柱、月柱按真实出生时刻看节气（节气全国同一时刻）；日柱、时柱按当地太阳时间。</p>
    <//>`}
    ${notes.length > 0 && html`<div className="notes">${notes.map((n, i) => html`<${Alert} key=${i} type="info" showIcon message=${n} />`)}</div>`}
  </section>`;
}

// 五行占比取整后加起来正好 100（最大余数法），避免出现 99% 或 101%
function percents(wuxing) {
  const raw = wuxing.map((w) => ({ e: w.element, v: w.share * 100 }));
  const out = Object.fromEntries(raw.map((x) => [x.e, Math.floor(x.v)]));
  let left = 100 - Object.values(out).reduce((a, b) => a + b, 0);
  [...raw].sort((a, b) => (b.v % 1) - (a.v % 1)).forEach((x) => { if (left > 0) { out[x.e] += 1; left -= 1; } });
  return out;
}


// 五行关系图：五个圆围成一圈。外圈粗箭头是“生”（顺时针一路生下去），里面五角星的细线是“克”。
// 图上保留“克”这个本来的叫法，图上方那句说明“克”只是管住、不是坏事；关系名称（约束你、你掌控）不用“克”
// 圆里写五行和占比，旁边写它在你命盘里对应的十神；背景是一个慢慢顺时针转的十二地支罗盘。
function CycleSvg({ me, rep }) {
  // 手机上整张图只有 300 多像素宽，字号在样式里放大；两个十神上下叠时行距也跟着拉开
  const narrow = useMedia("(max-width: 599px)");
  // 背景转盘只在看得见时转：滚出屏幕就暂停，省手机的电和处理器
  const svg = useRef(null);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => svg.current?.classList.toggle("paused", !e.isIntersecting));
    io.observe(svg.current);
    return () => io.disconnect();
  }, []);
  const lh = narrow ? 25 : 18;
  const order = ["火", "土", "金", "水", "木"];
  const C = 240, R = 122, r = 36; // 画布 480：十神小字最远到离中心约 200，全落在转盘里面
  const ang = (i) => (-90 + i * 72) * Math.PI / 180;
  const pt = (a, rad = R) => [C + rad * Math.cos(a), C + rad * Math.sin(a)];
  const f = (n) => n.toFixed(1);
  const pct = percents(rep.wuxing);
  const upright = (deg) => (deg > 90 || deg < -90 ? deg + 180 : deg);

  // 外圈：相邻两个圆之间的弧线，两头让开圆的位置
  const trim = (r + 9) / R;
  const sheng = order.map((e, i) => {
    const a1 = ang(i) + trim, a2 = ang(i + 1) - trim, am = ang(i + 0.5);
    const [x1, y1] = pt(a1), [x2, y2] = pt(a2), [lx, ly] = pt(am, R + 21);
    return html`<g key=${"s" + e}>
      <path className="sheng" d=${`M${f(x1)},${f(y1)} A${R},${R} 0 0 1 ${f(x2)},${f(y2)}`} markerEnd="url(#wx-sheng)" />
      <text className="lk" x=${f(lx)} y=${f(ly)} transform=${`rotate(${f(upright(am * 180 / Math.PI + 90))} ${f(lx)} ${f(ly)})`}>生</text>
    </g>`;
  });

  // 里面：隔一个就是克，连成五角星
  const ke = order.map((e, i) => {
    const [x1, y1] = pt(ang(i)), [x2, y2] = pt(ang(i + 2));
    const d = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / d, uy = (y2 - y1) / d;
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, deg = upright(Math.atan2(uy, ux) * 180 / Math.PI);
    return html`<g key=${"k" + e}>
      <line className="ke" x1=${f(x1 + ux * (r + 6))} y1=${f(y1 + uy * (r + 6))} x2=${f(x2 - ux * (r + 8))} y2=${f(y2 - uy * (r + 8))} markerEnd="url(#wx-ke)" />
      <text className="lk lk-ke" x=${f(mx)} y=${f(my)} transform=${`rotate(${f(deg)} ${f(mx)} ${f(my)})`}>克</text>
    </g>`;
  });

  const relOf = (e) => SHENG[e] === me ? "滋养你" : SHENG[me] === e ? "你产出" : KE[e] === me ? "约束你" : "你掌控";
  const nodes = order.map((e, i) => {
    const a = ang(i), [x, y] = pt(a);
    // 十神统一一条规矩：顺着“圆心→这个圆”的方向往外推，落在圆的正外侧，居中摆放，两个名字上下叠
    const names = rep.gods[e].length ? rep.gods[e] : [e === me ? "" : relOf(e)].filter(Boolean);
    const muted = !rep.gods[e].length;
    let [gx, gyc] = pt(a, R + r + (narrow ? 26 : 22));
    // 日主的圆底下挂着“日主”小标签（宽 50）。圆在下半圈时十神正好落在标签旁边，横向再往外让开，别挤在一起
    if (e === me && Math.sin(a) > 0.3) {
      const w = (narrow ? 23 : 16) * Math.max(...names.map((n) => n.length));
      const minDx = 25 + 6 + w / 2;
      if (Math.abs(gx - x) < minDx) gx = x + Math.sign(Math.cos(a)) * minDx;
    }
    const gy0 = gyc - (names.length - 1) * lh / 2;
    const anchor = "middle";
    return html`<g key=${e} className=${"e-" + e}>
      <circle className="node" cx=${f(x)} cy=${f(y)} r=${r} />
      <text className="nt" x=${f(x)} y=${f(y - 9)}>${e}</text>
      <text className="np" x=${f(x)} y=${f(y + 16)}>${pct[e]}%</text>
      ${names.map((n, j) => html`<text key=${n} className=${"god" + (muted ? " god-muted" : "")} x=${f(gx)} y=${f(gy0 + j * lh)} textAnchor=${anchor}>${n}</text>`)}
      ${e === me && html`<g className="me-badge">
        <rect x=${f(x - 25)} y=${f(y + r - 7)} width="50" height="24" rx="12" />
        <text x=${f(x)} y=${f(y + r + 5)}>日主</text>
      </g>`}
    </g>`;
  });

  // 背景转盘：中间一个小太极（阴阳），外圈淡朱带上一圈十二地支（午在上、子在下，像罗盘那样字头朝外）。
  // 每个地支按它的五行上色；你命盘里出现的地支加一个小圈、颜色更实
  const mine = new Set(rep.table.filter((t) => !t.unknown).map((t) => t.zhi));
  const ZR = 212;
  const zhiRing = [...ZHI].map((z, i) => {
    const deg = 90 + i * 30; // 子在正下方，顺时针 丑 寅 卯……
    const on = mine.has(z);
    return html`<g key=${"z" + z} className=${"zhi e-" + zhiEl(z) + (on ? " zhi-on" : "")} transform=${`translate(${C} ${C}) rotate(${deg + 90})`}>
      ${on && html`<circle cx="0" cy=${-ZR} r="11.5" />`}
      <text x="0" y=${-ZR}>${z}</text>
    </g>`;
  });
  const zhiTicks = [...ZHI].map((z, i) => html`<circle key=${"t" + i} className="zhi-dot"
    cx=${f(C + ZR * Math.cos((105 + i * 30) * Math.PI / 180))} cy=${f(C + ZR * Math.sin((105 + i * 30) * Math.PI / 180))} r="1.6" />`);
  const TJ = 34;
  const taiji = html`<g>
    <path className="taiji-yin" d=${`M${C},${C - TJ} A${TJ},${TJ} 0 0 1 ${C},${C + TJ} A${TJ / 2},${TJ / 2} 0 0 1 ${C},${C} A${TJ / 2},${TJ / 2} 0 0 0 ${C},${C - TJ} Z`} />
    <circle className="taiji-dot" cx=${C} cy=${C - TJ / 2} r="4.5" />
    <circle className="taiji-hole" cx=${C} cy=${C + TJ / 2} r="4.5" />
    <circle className="tick" cx=${C} cy=${C} r=${TJ} />
  </g>`;

  const label = `五行关系图。外圈粗箭头是生，里面细线是克。你是${me}。` +
    order.map((e) => `${e} ${pct[e]}%${rep.gods[e].length ? "，" + rep.gods[e].join("、") : ""}`).join("；") + "。";
  return html`<svg ref=${svg} viewBox="0 0 480 480" role="img" aria-label=${label}>
    <defs>
      <radialGradient id="wx-disc">
        <stop offset="35%" className="disc-stop" stopOpacity="0" />
        <stop offset="78%" className="disc-stop" stopOpacity=".75" />
        <stop offset="100%" className="disc-stop" stopOpacity="0" />
      </radialGradient>
      <marker id="wx-sheng" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="13" markerHeight="13" markerUnits="userSpaceOnUse" orient="auto"><path className="ah-sheng" d="M0,0 L10,5 L0,10 L2.5,5 z" /></marker>
      <marker id="wx-ke" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path className="ah-ke" d="M0,0 L8,4 L0,8 z" /></marker>
    </defs>
    <g className="disc" aria-hidden="true">
      <circle cx=${C} cy=${C} r="236" fill="url(#wx-disc)" />
      <circle className="ring" cx=${C} cy=${C} r="226" />
      ${taiji}
      ${zhiTicks}
      ${zhiRing}
    </g>
    ${ke}
    ${sheng}
    ${nodes}
  </svg>`;
}

function Cycle({ rep }) {
  return html`
  <section id="cycle">
    <h2>五行</h2>
    <div className="cycle">
      <${CycleSvg} me=${rep.me} rep=${rep} />
      <${XiYong} rep=${rep} />
      <${Basis} label="看和你有关的 4 种关系">
        <dl className="rels">
          ${rep.relations.map((x) => html`<div key=${x.key}><dt>${x.label}</dt>
            <dd>${x.picture}。代表<b>${x.meaning.split("：")[0]}</b>：${x.meaning.split("：")[1]}<span className="pro">（${x.names}）</span></dd></div>`)}
        </dl>
      <//>
    </div>
  </section>`;
}

// 你性格里的 10 种倾向：十神当成 10 种性格倾向，命盘里哪种多，你就越习惯那样想事（engine/themes.js 的 godVoices）。
// 免费版给出 10 种倾向各占多少分量和最重的两个；它们在具体难事里会怎么想，在完整版的“遇到难事，你会怎么想”里。
// 不用“心里的声音”这种比喻：读的人要先翻译一遍，难过的人看了也容易多想
function Voices({ data, rep, go, onShare }) {
  const v = useMemo(() => godVoices(rep), [rep]);
  const max = v[0].score || 1;
  const top = v.filter((x) => x.level >= 2).slice(0, 2);
  return html`
  <section id="voices">
    <h2>十神</h2>
    ${rep.xiyong.hourUnknown && html`<p className="cap">没有时柱，分量可能偏少。</p>`}
    ${top.length > 0 && html`<div className="vc-top">${top.map((x) => html`<div className="vc-card" key=${x.god}>
      <p className="vc-name"><b>${x.god}</b><span>${x.tag}</span><span className="vc-vol">分量${x.volume}</span></p>
      <dl className="vc-two">
        <dt>用得好时</dt><dd>${x.good}。</dd>
        <dt>用过头时</dt><dd>${x.over}。</dd>
      </dl>
    </div>`)}</div>`}
    <${Basis} label="看全部 10 种的分量">
    <ul className="vc-list" aria-label="10 种倾向各占多少分量">
      ${v.map((x) => html`<li key=${x.god} className=${"vc-l" + x.level}>
        <span className="vc-god">${x.god}</span>
        <span className="vc-who">${x.tag}</span>
        <span className="vc-bar" aria-hidden="true"><i style=${{ width: Math.max(4, Math.round(x.score / max * 100)) + "%" }} /></span>
        <span className="vc-vol">${x.volume}</span>
      </li>`)}
    </ul>
    <//>
    <${Basis} label="看分量怎么算" learn>
      <p>每种十神在命盘里出现多少：天干上的算 1 份；地支里藏的天干，主要的算 1 份、次要的算半份或三成。你自己（日柱的天干）不算。到 2 份算多，1 到 2 份算适中，不到 1 份算少，没有算无。</p>
      <p style=${{ marginTop: 6 }}>分量多不代表好，少也不代表缺点，只说明你更习惯哪种想法。</p>
      <p style=${{ marginTop: 6 }}>和开头的格局不一样也正常：格局只看出生月，定的是底色；这里数的是整张命盘，说的是你平时更常用哪种想法。</p>
    <//>
    ${!data.sample && html`<${Feedback} data=${data} part="voices" question="分量最重的这两种，像平时的你吗？" />`}
  </section>`;
}

// 喜用神在生活里怎么用：传统上每种五行对应的行业方向（颜色、方位、数字在 engine/report.js 的 lucky）
const INDUSTRY = {
  木: "教育、文化出版、设计、园艺农林、医药健康",
  火: "传媒、互联网、能源、餐饮、演艺、美业",
  土: "房地产、建筑、农业、仓储物流、行政管理、咨询中介",
  金: "金融、法律、机械、汽车、珠宝、科技硬件",
  水: "贸易、物流、旅游、传播、航运、饮品",
};
// 中和的命盘偏向不明显，喜用神本身就不确定，这些对应只能当很弱的参考
function XiYongUse({ x }) {
  return html`<div className="xy-use">
    <h4>喜用神怎么用<span className="cap">　传统五行对应，作参考</span></h4>
    <div className="use-cols">
      ${x.elements.map((e, i) => html`<dl key=${e}>
        <dt className=${"use-el e-" + e}>${e}</dt><dd />
        <dt>颜色</dt><dd className="use-colors">${x.colors[i].list.map((c) => html`<span key=${c.name}><span className="swatch" style=${{ background: c.hex }} />${c.name}</span>`)}</dd>
        <dt>方位</dt><dd>${x.directions[i].dir}</dd>
        <dt>数字</dt><dd>${x.numbers[i].nums.join("、")}</dd>
        <dt>行业</dt><dd>${INDUSTRY[e]}</dd>
      </dl>`)}
    </div>
    <p className="cap">颜色用在衣服、随身物件、家居上；方位看选城市、座位朝向；数字看号码、楼层。${x.verdict.startsWith("中和") ? "你的命盘偏向不明显，这几项参考价值有限。" : ""}</p>
  </div>`;
}

// 喜用神（扶抑法，规则见 engine/report.js 的 xiyong）
function XiYong({ rep }) {
  const x = rep.xiyong;
  const pc = (n) => Math.round(n * 100) + "%";
  const REL = { [x.me]: "和你同类", [x.shengMe]: "滋养你", [SHENG[x.me]]: "你产出", [KE[x.me]]: "你掌控" };
  // 原来“五行多少”一节的算法说明并到这里：圆里的百分比就是这样算出来的
  const why = html`<${Basis} label="看喜用神怎么判断" learn>
    <p>图里的百分比：天干每个算 1 份；地支看里面藏的天干，主要的算 1 份、次要的算半份或三成；月支代表出生的季节，再多算一半。不同流派算法不一样，只看谁多谁少。</p>
    <p style=${{ marginTop: 6, marginBottom: 8 }}>${rep.wuxing.filter((w) => w.where.length).map((w) => `${w.element}：${w.where.join("、")}`).join("；")}。</p>
    <div className="steps">
      <div><span>和你同类的${x.me} + 生你的${x.shengMe}，占全盘</span><b>${pc(x.helpShare)}</b></div>
      <div><span>出生月的“<${Gz} s=${x.monthZhi} />”属${x.monthEl}，${x.deling ? html`<${Term} t="得令" />，再加 5%` : html`<${Term} t="不得令" />，不加`}</span><b>${pc(x.index)}</b></div>
    </div>
    <p style=${{ marginTop: 8 }}>到 55% 算身强，力量多了，要有地方用出去：你产出的、你掌控的五行；不到 45% 算身弱，需要滋养你的、和你同类的五行来帮；中间算中和，按偏向给。</p>
    <p style=${{ marginTop: 6 }}>这是流派里最常见的“扶抑”看法。别的流派还会看季节冷暖（调候）、特殊格局，结论可能不同。</p>
  <//>`;

  if (!x.elements.length) return html`
  <div className="xy" id="xiyong">
    <div className="xy-title"><i></i><h3>这类命盘说法不一</h3><i></i></div>
    <p className="xy-lead">你的命盘里${x.extreme}占了一大半，五行非常集中。这种情况各派说法差别很大，有的反而顺着${x.extreme}走，这里就不硬给结论了。</p>
    ${why}
  </div>`;

  const lean = x.verdict.startsWith("中和");
  return html`
  <div className="xy" id="xiyong">
    <div className="xy-title"><i></i><h3>喜用${x.elements.join("、")}</h3><i></i></div>
    <p className="xy-lead">你的<${Term} t="日主" />属${x.me}，帮你的力量占${pc(x.index)}，算<b>${x.verdict}</b>${lean ? "，偏向不明显" : ""}。
      所以对你有利的是${x.elements.map((e) => `${REL[e]}的${e}`).join("、")}，叫<${Term} t="喜用神" />。</p>
    ${x.hourUnknown && html`<p className="cap" style=${{ marginTop: 10 }}>不知道出生时间，少了时柱，这个判断可能不准。</p>`}
    <${XiYongUse} x=${x} />
    ${why}
  </div>`;
}

// 一段大运 / 一个流年的白话：天干地支里有几个是喜用神，定这段时间适合怎么做；两个十神各说一句这段时间多出来的事
// 标签只说“适合怎么做”，不说好坏：不写“顺风/逆风”这类让人不舒服的判断
const GOD_PLAIN = {
  比肩: "凡事靠自己，身边同辈、伙伴多",
  劫财: "同辈往来多，适合比拼实力，也要留意开销",
  食神: "适合发挥手艺，日子过得舒心",
  伤官: "想表达、想突破，要拿捏好和规矩的分寸",
  正财: "踏实积累，把日子经营好",
  偏财: "机会和额外收入多，也敢尝试",
  正官: "规矩、职位和责任变重",
  七杀: "挑战多，也是扛事成长的时候",
  正印: "有人照应，适合学习、充电",
  偏印: "想独处、钻研，换个角度想事",
};
// 这一段该收着的时候，“敢出手”“比拼”这类话要换成收着的说法，和“宜蓄力”对得上。
const GOD_HOLD = {
  劫财: "同辈往来多，先顾好自己的节奏，也要留意开销",
  偏财: "机会和额外收入看着多，先挑着接，不急着出手",
};
const WEATHER = ["宜蓄力", "宜稳进", "宜进取"];
function fortune(rep, gz, shishen) {
  const fav = rep.xiyong.elements;
  const hits = [ganEl(gz[0]), zhiEl(gz[1])].filter((e) => fav.includes(e)).length;
  const hold = fav.length > 0 && hits === 0;
  const themes = [...new Set(shishen.split(" · ").map((n) => (hold && GOD_HOLD[n]) || GOD_PLAIN[n]))];
  return { weather: fav.length ? WEATHER[hits] : null, hits, text: themes.join("；") + "。" };
}
const Weather = ({ f }) => f.weather && html`<span className=${"wx wx-" + f.hits}>${f.weather}</span>`;

// 大运每段的细节：传统上天干管前 5 年、地支管后 5 年；看这段的地支和命盘四柱有没有相冲。
// 建议按这段的十神来给，再看它是不是喜用神：[不是喜用时, 是喜用时]。以前只按“宜进取 / 宜稳进 / 宜蓄力”三档给一句，
// 同一档的大运建议全都一样，所以改成逐段不同。事业、感情逐段的说法在付费完整版里（paid/themes-full.js）
const GOD_DO = {
  比肩: ["凡事别全揽在自己身上，学会分给别人", "适合独立做事，也适合和伙伴一起闯"],
  劫财: ["合伙、借钱先把规矩说清，守住财富", "适合合伙、比拼实力，有竞争反而更想往前走"],
  食神: ["舒服的时候别停太久，给自己定个小目标", "适合发挥手艺、做作品，慢慢积累口碑"],
  伤官: ["想法多时挑一个做到底，和上级说话先缓一缓", "适合换赛道、做创意、大胆表达"],
  正财: ["财富上求稳，先存一份不动的底", "适合踏实积累，给几年后的日子做打算"],
  偏财: ["机会多也要挑，大额决定隔一晚再定", "机会来了可以接，适合做副业、谈合作"],
  正官: ["规矩和要求会变多，把分内事做稳就是成绩", "适合争取晋升、考证，承担更大的责任"],
  七杀: ["压力会变大，最重的事找人分担，别一个人硬扛", "适合接难做的事、带团队，事越难越能做出样子"],
  正印: ["学东西别只停在想，学一点就用一点", "适合进修、考证，找好平台和前辈带"],
  偏印: ["想得多时先动手做，别一个人闷着", "适合钻研专门的技术，换个角度想问题"],
};
function dyAdvice(rep, d, g, z) {
  if (d.startAge + 9 < 18) return "以学业为主，多试试感兴趣的事，慢慢找到自己喜欢的方向。";
  const fav = rep.xiyong.elements;
  const doOf = (god, el) => GOD_DO[god][fav.includes(el) ? 1 : 0];
  const a = doOf(g, ganEl(d.gz[0])), b = doOf(z, zhiEl(d.gz[1]));
  return a === b ? `${a}。` : `前 5 年${a}；后 5 年${b}。`;
}
const POS_NAME = { year: "年柱", month: "月柱", day: "日柱", hour: "时柱" };
// 一个字的白话：属什么五行，是不是喜用神，这个十神带来什么
const gzHalf = (rep, ch, el, god) => {
  const fav = rep.xiyong.elements;
  return `“${ch}”属${el}${fav.length ? (fav.includes(el) ? "，是你的喜用" : "，不是你的喜用") : ""}，${GOD_PLAIN[god]}`;
};
// 一段大运的几句话：前 5 年、后 5 年、和命盘相冲、建议
function dyLines(rep, d) {
  const [g, z] = gzGods(rep.table.find((t) => t.key === "day").gan, d.gz);
  const chong = rep.table.filter((t) => !t.unknown && chongWith(t.zhi, d.gz[1]));
  return [
    html`<b>前 5 年</b>：${gzHalf(rep, d.gz[0], ganEl(d.gz[0]), g)}。`,
    html`<b>后 5 年</b>：${gzHalf(rep, d.gz[1], zhiEl(d.gz[1]), z)}。`,
    chong.length > 0 && `这段的“${d.gz[1]}”和你${chong.map((t) => `${POS_NAME[t.key]}的“${t.zhi}”`).join("、")}相冲，这 10 年里这一块变动会多一些。`,
    html`<b>建议</b>：${dyAdvice(rep, d, g, z)}`,
  ].filter(Boolean);
}
function DyMore({ rep, d }) {
  const [open, setOpen] = useState(d.isNow);
  const lines = dyLines(rep, d);
  // 细节一直留在页面里，收起时高度为 0，这样展开 / 收起能平滑过渡；收起时 inert，键盘和读屏都跳过它。
  // “收起”接在最后一句后面，不单独占一行
  return html`<div className=${"dy-fold" + (open ? " open" : "")}>
    <div className="dy-fold-in" inert=${open ? undefined : ""} aria-hidden=${!open}>
      <div className="dy-more">
        ${lines.map((x, i) => html`<p key=${i}>${x}${i === lines.length - 1 && html`<${Button} type="link" className="dy-toggle" onClick=${() => setOpen(false)}>收起<//>`}</p>`)}
      </div>
    </div>
    ${!open && html`<${Button} type="link" className="dy-toggle" onClick=${() => setOpen(true)}>看这 10 年的细节<//>`}
  </div>`;
}

function Shelf({ rows, note }) {
  return html`<div className="sku-list">
    ${rows.map((r) => html`<div className="sku-row" key=${r.name}>
      <span><b>${r.name}</b><span className="cap">${r.what}</span></span>
      <b className="sku-price">${r.price}</b>
    </div>`)}
    ${note && html`<p className="cap">${note}</p>`}
  </div>`;
}

function Stages({ data, rep, paid }) {
  const r = data.result;
  const items = rep.dayun.map((d) => {
    const f = fortune(rep, d.gz, d.shishen);
    return {
      key: d.index,
      color: d.isNow ? "var(--copper)" : "var(--ink-3)",
      className: d.isNow ? "now" : "",
      children: html`<h3 aria-label=${`${d.ages.replace("-", " 到 ")}，${d.gz}${d.isNow ? "，现在" : ""}，${d.shishen}`}><span className="age">${d.ages.replace("-", "–").replace("岁", " 岁")}</span><span className="gzs"><${Gz} s=${d.gz} /></span>${d.isNow && html`<${Tag} color="gold" bordered=${false}>现在<//>`}<span className="pro">${d.shishen}</span></h3>
        <p className="dy-say"><${Weather} f=${f} />${f.text}</p>
        ${d.isNow && html`<${PaidDecade} paid=${paid} />`}`,
    };
  });
  return html`
  <section id="stages">
    <h2>大运</h2>
    <${Timeline} className="dayun" items=${items} />
    ${paid.owned("book") ? html`<${PaidBook} data=${data} paid=${paid} />` : html`<${BuyRow} id="book" />`}
    <${Basis} label="看大运怎么排" learn>
      ${data.input.sex}命，出生年天干“<${Gz} s=${r.pillars.year.gan} />”属${"甲丙戊庚壬".includes(r.pillars.year.gan) ? "阳" : "阴"}，大运${r.forward ? "顺着往后排" : "倒着往前排"}。从出生时刻${r.forward ? "往后数到下一个" : "往前数到上一个"}节气，按每 3 天折算 1 岁，${r.qiyun.text}（约 ${r.qiyun.age} 岁）起运，起运日期是 ${r.qiyun.year} 年 ${r.qiyun.month} 月 ${r.qiyun.day} 日。岁数都按虚岁算，出生那年算 1 岁。每段旁边的小字是这组干支对你来说是哪种十神，天干在前，地支在后。${rep.xiyong.elements.length ? `每段开头的小标签，看的是这一段的天干、地支是不是你的喜用神（${rep.xiyong.elements.join("、")}）：两个都是，助力多，宜进取；一个是，助力和消耗各半，宜稳进；都不是，宜蓄力。宜蓄力不是运气差，是做事要多下些功夫，适合打基础、积累实力。` : ""}
    <//>
    ${!data.sample && rep.nowStep?.index > 1 && html`<${Feedback} data=${data} part="stages" question="已经走过的几段，和你的经历对得上吗？" />`}
  </section>`;
}

// 年书样章：有文字时这一节就是整月正文，靠内容本身介绍年书
// fold：测算页上四块收成四行，默认展开第一块；整本年书里照旧全部摊开
function MonthBody({ rep, s, fold }) {
  const day = rep.table.find((t) => t.key === "day");
  const f = fortune(rep, s.gz, gzGods(day.gan, s.gz).join(" · "));
  const col = (title, items) => html`<div key=${title}><h4>${title}</h4><ul>${items.map((x, i) => html`<li key=${i}>${x}</li>`)}</ul></div>`;
  return html`<${React.Fragment}>
    <p className="cap"><${Weather} f=${f} />${s.range}</p>
    <p className="yr-say">${s.one}</p>
    ${fold
      ? html`<${Accordion} key=${s.gz} first=${s.blocks[0]?.key} items=${s.blocks.map((b) => ({ id: b.key, title: b.title, body: html`<div className="full-theme fold">
          <p className="ft-deep">${b.body}</p>
          <div className="near-two">${s.doFirst ? [col("可以做", b.do), col("先别做", b.skip)] : [col("先别做", b.skip), col("可以做", b.do)]}</div>
        </div>` }))} />`
      : s.blocks.map((b) => html`<div className="full-theme" key=${b.key}>
      <h3>${b.title}</h3>
      <p className="ft-deep">${b.body}</p>
      <div className="near-two">${s.doFirst ? [col("可以做", b.do), col("先别做", b.skip)] : [col("先别做", b.skip), col("可以做", b.do)]}</div>
    </div>`)}
  <//>`;
}

function SampleMonth({ data, rep, s }) {
  return html`
  <section id="month">
    <h2>${s.gz}月</h2>
    <${Card}>
      <${MonthBody} rep=${rep} s=${s} fold />
      ${!data.sample && html`<${Feedback} data=${data} part="sample" question="这个月，和你对得上吗？" />`}
    <//>
  </section>`;
}

function ThisMonth({ data, rep }) {
  const [sample, setSample] = useState(null);
  useEffect(() => {
    let stop = false;
    setSample(null);
    fetchContent("sample", chartOf(data, rep), "样章").then((c) => { if (!stop) setSample(c || null); }).catch(() => {});
    return () => { stop = true; };
  }, [rep]);
  if (sample) return html`<${SampleMonth} data=${data} rep=${rep} s=${sample} />`;
  const months = liuyueOf(rep.year.year);
  const nowUs = Date.now() * 1000;
  const m = months.reduce((cur, x) => (x.startUs <= nowUs ? x : cur), months[0]);
  const day = rep.table.find((t) => t.key === "day");
  const f = fortune(rep, m.gz, gzGods(day.gan, m.gz).join(" · "));
  return html`
  <section id="month">
    <h2>${m.gz}月</h2>
    <${Card}>
      <p className="yr-say"><${Weather} f=${f} />${f.text}</p>
    <//>
  </section>`;
}

// 整本年书的入口：样章下面一个按钮，买过就是一个进去读的按钮
function useYearBookKey(data, rep) {
  const [key, setKey] = useState(null);
  useEffect(() => {
    let stop = false;
    chartKeyInBrowser(chartOf(data, rep)).then((k) => { if (!stop) { setLiveKey(k); setKey(k); } });
    return () => { stop = true; };
  }, [rep]);
  return key;
}
function YearBookEntry({ data, rep, go }) {
  useOwnTick();
  const key = useYearBookKey(data, rep);
  const on = !!(key && covers(ownRead(), key, "yearBook"));
  const ages = CATALOG.yearBook.ages.includes(ageBand(data.result.solarDate.year, data.result.currentYear));
  const open = ages && !data.sample && bookOnSale();
  useEffect(() => {
    if (!open || !key || on) return;
    let stop = false;
    fetchContent("yearBook", { ...chartOf(data, rep), peek: true }, "年书").then((c) => {
      if (!stop && c?.lines?.length) publishPeek("yearBook", { lines: c.lines, size: c.size, said: freeSaid(rep) });
    }).catch(() => {});
    return () => { stop = true; };
  }, [key, on, rep, open]);
  if (!open && !on) return null;
  return html`<section id="yearbook">
    <h2>2027 丁未</h2>
    ${on ? html`<${Button} block size="large" onClick=${() => go("book")}>读这一本<//>`
      : html`<${BuyRow} id="yearBook" extra=${{ onPaid: async () => { if (key) grantOwn("yearBook", key); } }} />`}
  </section>`;
}

const paras = (text) => String(text || "").split(/\n\n+/).filter(Boolean);
const Paras = ({ text }) => paras(text).map((x, i) => html`<p key=${i} className="ft-deep">${x}</p>`);
function printBook() {
  const h = document.documentElement;
  const old = h.getAttribute("data-theme");
  h.setAttribute("data-theme", "light");
  const back = () => { if (old === null) h.removeAttribute("data-theme"); else h.setAttribute("data-theme", old); removeEventListener("afterprint", back); };
  addEventListener("afterprint", back);
  window.print();
}
function YearBookPage({ data, rep, go }) {
  const tick = useOwnTick();
  const key = useYearBookKey(data, rep);
  const on = !!(key && covers(ownRead(), key, "yearBook"));
  const [book, setBook] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!on) return;
    let stop = false;
    setErr("");
    fetchContent("yearBook", { ...chartOf(data, rep), holder: payHolder() }, "年书").then((c) => { if (!stop) setBook(c); }).catch((e) => { if (!stop) setErr(e.message); });
    return () => { stop = true; };
  }, [key, on, rep, tick]);
  if (!on) return html`<section><h2>2027 丁未</h2><${Button} block onClick=${() => go("main")}>回到命盘<//></section>`;
  if (err) return html`<section><p className="cap">${err}</p></section>`;
  if (!book?.ready) return null;
  return html`<div className="yb">
    <section><h2>2027 丁未</h2>
      <${Card}><h3>年初</h3><${Paras} text=${book.start} /><//>
    </section>
    <section><h2>这一年</h2><${Card}>
      ${[...book.overview, ...book.step].map((x, i) => html`<${Paras} key=${i} text=${x} />`)}
    <//></section>
    <section><h2>关键节点</h2><${Card}>
      ${book.nodes.map((n, i) => html`<div className="full-theme" key=${i}><p className="cap">${n.range}</p><p className="ft-deep">${n.text}</p></div>`)}
    <//></section>
    ${book.months.map((m, i) => html`<${React.Fragment} key=${m.gz}>
      <section><h2>${m.gz}月</h2><${Card}><${MonthBody} rep=${rep} s=${m} /><//></section>
      ${i === 5 && html`<section><h2>年中</h2><${Card}><${Paras} text=${book.middle} /><//></section>`}
    <//>`)}
    <section><h2>年底</h2><${Card}><${Paras} text=${book.end} /><p className="ft-deep">${book.ask}</p><//></section>
    <div className="no-print"><${Button} block size="large" onClick=${printBook}>导出 PDF<//></div>
  </div>`;
}

function ThisYear({ data, rep, paid }) {
  const y = rep.year;
  const f = fortune(rep, y.gz, y.shishen);
  return html`
  <section id="year">
    <h2>${y.year}</h2>
    <${Card}>
      <div className="year-head">
        <span className="big"><span className=${"e-" + y.els[0]}>${y.gz[0]}</span><span className=${"e-" + y.els[1]}>${y.gz[1]}</span></span>
        <span className="cap">今年的<${Term} t="流年" />：天干属${y.els[0]}，地支属${y.els[1]}；对你来说是 ${y.shishen}</span>
      </div>
      <p className="yr-say"><${Weather} f=${f} />今年对你来说：${f.text}</p>
      ${y.chong.length
        ? html`<p style=${{ marginTop: 12 }}>今年的“<${Gz} s=${y.gz[1]} />”和你${y.chong.map((c, i) => html`<${React.Fragment} key=${i}>${i ? "、" : ""}${c.pos}的“<${Gz} s=${c.zhi} />”<//>`)}方向相对，叫<${Term} t="冲" />。传统上表示这一块会有变动，具体是什么事没法提前说准。不如年底回头看看，这一块有没有哪件事今年“动”了。</p>`
        : html`<p style=${{ marginTop: 12 }}>今年的地支和你命盘里的字没有相冲，变动相对少。</p>`}
      ${new Date().getFullYear() !== y.year && html`<p className="cap" style=${{ marginTop: 12 }}>按节气，流年从立春换。现在还没到立春，所以仍算 ${y.year} 年（${y.gz}年）。</p>`}
      ${!data.sample && html`<${Feedback} data=${data} part="year" question="今年到现在，和你的经历对得上吗？" />`}
    <//>
    <${PaidYear} data=${data} paid=${paid} />
  </section>`;
}

