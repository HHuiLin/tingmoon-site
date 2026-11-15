// ---------------------------------------------------------------------------
// 大运流年（在完整命盘页下面一节）：大运一排 → 点一段，下面出这 10 年的流年 → 点一年，再出 12 个月的流月。
// 每一层选中的那一格，下面有白话解析，和命盘四柱（以及上一层）的合、冲、刑、害、破也一条条列出来
// ---------------------------------------------------------------------------
const LK_AREA = {
  year: ["年柱", "家里和长辈"], month: ["月柱", "工作、收入和父母兄弟"], day: ["日柱", "你自己和最亲近的人"], hour: ["时柱", "子女、晚辈和你的打算"],
  dayun: ["这步大运", "这 10 年的大环境"], liunian: ["流年", "这一年的大环境"],
};
const LK_KIND = {
  合: "牵绊和合作变多，容易有人牵线、帮一把",
  冲: "这一块变动多，常带来走动、搬动或转机",
  刑: "说话的方式和分寸可以多留意",
  害: "有些小处不容易直说，可以早一点说出来",
  破: "计划可能要调整，多留一条后路",
  伏吟: "同样的字又来一遍，像旧事重来，这一块容易反复",
  反吟: "天克地冲，变化来得快、起伏大，先稳住节奏",
};
// 一条关系的白话：落在哪一块生活，再说这一类关系通常是什么样
// short：同一页里这一类关系前面已经写过一遍，这次只写落在哪一块（合局的话整句都不再写）
function lkText(r, short) {
  if (["三合", "半合", "三会"].includes(r.kind)) return short ? "" : `把命盘里的${r.el}聚到一起，这段时间${r.el}的力量更旺${r.kind === "半合" ? "，但比三合弱" : ""}。`;
  const who = r.key === "day" ? (r.part === "干" ? "你自己" : "配偶宫，也就是你最亲近的关系") : LK_AREA[r.key][1];
  const hua = r.kind === "合" && r.part === "干" ? (r.huaOk ? `有化${r.hua}的条件` : "多半合而不化") : "";
  if (short) return `牵到${who}${hua ? "：" + hua : ""}。`;
  return `牵到${who}：${hua ? hua + "，" : ""}${LK_KIND[r.kind]}。`;
}
// 大运、流年、流月三层摆在同一页：同一类关系只在第一次写全句。合局按名字算，同一个合局不重复写
function dedupeRels(...lists) {
  const kinds = new Set(), names = new Set();
  return lists.map((list) => list.map((r) => {
    const multi = ["三合", "半合", "三会"].includes(r.kind), key = multi ? r.kind + r.name : r.kind;
    const seen = multi ? names : kinds, short = seen.has(key);
    seen.add(key);
    return short ? { ...r, short } : r;
  }));
}
function LkRelations({ list, sub }) {
  if (!list.length) return html`<p className="cap">没有和命盘里的字发生合、冲、刑、害、破，变动相对少。</p>`;
  return html`<ul className="gz-rels">${list.map((r, i) => html`<li key=${i}>
    <span className=${"rel-tag " + (["合", "三合", "半合", "三会"].includes(r.kind) ? "good" : "clash")}>${r.kind}</span>
    <div>
      <p className="gz-name"><b><${Gz} s=${r.name} /></b><span className="gz-where">${sub} ${r.key === "all" ? "· 和命盘合起来" : `· ${LK_AREA[r.key][0]}${r.part === "柱" ? "" : r.part === "干" ? "的天干" : "的地支"}`}</span></p>
      ${lkText(r, r.short) && html`<p className="gz-text">${lkText(r, r.short)}</p>`}
    </div>
  </li>`)}</ul>`;
}

// 一格：上面写年龄 / 年份 / 月日，中间干支上下两个字，下面是两个十神
function LkCell({ top, sub, gz, gods, on, now, onClick }) {
  const ref = useRef(null);
  useEffect(() => {
    if (on) ref.current?.scrollIntoView({ inline: "center", block: "nearest", behavior: "auto" });
  }, [on]);
  return html`<button ref=${ref} type="button" className=${"lk-cell" + (on ? " on" : "") + (now ? " now" : "")} aria-pressed=${on} onClick=${onClick}>
    <span className="lk-top">${top}</span>
    <span className="lk-sub">${sub}</span>
    <span className="lk-gz"><span className=${"e-" + ganEl(gz[0])}>${gz[0]}</span><span className=${"e-" + zhiEl(gz[1])}>${gz[1]}</span></span>
    <span className="lk-god">${gods[0]}</span><span className="lk-god">${gods[1]}</span>
    ${now && html`<i className="lk-now">现在</i>`}
  </button>`;
}

// 流年、流月的建议：天干、地支各按十神和是不是喜用神给一句
function lkAdvice(rep, g, z, gz) {
  const fav = rep.xiyong.elements;
  const a = GOD_DO[g][fav.includes(ganEl(gz[0])) ? 1 : 0], b = GOD_DO[z][fav.includes(zhiEl(gz[1])) ? 1 : 0];
  return a === b ? `${a}。` : `${a}；${b}。`;
}

// 一层的解析：标题、一行小字、宜进取 / 稳进 / 蓄力 + 一句白话、几行细节、和命盘的关系
function LkRead({ title, cap, f, lines, relTitle, rel, sub }) {
  return html`<div className="lk-read">
    <h3 className="gz-title">${title}</h3>
    <p className="cap">${cap}</p>
    <p className="lk-say"><${Weather} f=${f} />${f.text}</p>
    ${lines.length > 0 && html`<div className="dy-more">${lines.map((x, i) => html`<p key=${i}>${x}</p>`)}</div>`}
    <h4 className="lk-sub-h">${relTitle}</h4>
    <${LkRelations} list=${rel} sub=${sub} />
  </div>`;
}

// 起运那一行：2005年12月5日 (6.5)岁 起运。括号里是精确到一位小数的岁数，3 天折 1 岁
const qiyunLine = (q) => `${q.year}年${q.month}月${q.day}日 (${q.age})岁 起运`;

function LuckPage({ data, rep, paid }) {
  const birthYear = data.result.solarDate.year, nowYear = data.result.currentYear;
  const dayGan = rep.table.find((t) => t.key === "day").gan;
  const natal = rep.table.filter((t) => !t.unknown).map((t) => ({ key: t.key, gan: t.gan, zhi: t.zhi }));
  const monthZhi = rep.table.find((t) => t.key === "month").zhi;
  const steps = rep.dayun;
  const yearsOf = (s) => Array.from({ length: 10 }, (_, k) => s.startYear + k); // 按真实起运日期，不是出生年加整岁
  const [di, setDi] = useState(Math.max(0, steps.findIndex((s) => s.isNow)));
  const d = steps[di];
  const years = yearsOf(d);
  const [year, setYear] = useState(years.includes(nowYear) ? nowYear : years[0]);
  const months = useMemo(() => liuyueOf(year), [year]);
  const nowMonth = useMemo(() => monthIndexAt(year, Date.now() * 1000), [year]);
  const [mi, setMi] = useState(Math.max(nowMonth, 0));
  useEffect(() => { setMi(Math.max(nowMonth, 0)); }, [year]);

  const pickDi = (i) => {
    setDi(i);
    const ys = yearsOf(steps[i]);
    setYear(ys.includes(nowYear) ? nowYear : ys[0]);
  };
  const lyGz = liunianGz(year);
  const m = months[mi];
  const godsOf = (gz) => gzGods(dayGan, gz);
  const age = (y) => y - birthYear + 1; // 虚岁：出生那年算 1 岁，和常见命理 App 一致

  // 解析：大运、流年、流月各自和命盘比（流年再加大运，流月再加流年）
  const [dG, dZ] = godsOf(d.gz);
  const dyF = fortune(rep, d.gz, d.shishen);
  const dyRel = luckRelations(d.gz, natal, monthZhi);
  const [lyG, lyZ] = godsOf(lyGz);
  const lyF = fortune(rep, lyGz, `${lyG} · ${lyZ}`);
  const lyRel = luckRelations(lyGz, [...natal, { key: "dayun", gan: d.gz[0], zhi: d.gz[1] }], monthZhi);
  const [mG, mZ] = godsOf(m.gz);
  const mF = fortune(rep, m.gz, `${mG} · ${mZ}`);
  const mRel = luckRelations(m.gz, [...natal, { key: "liunian", gan: lyGz[0], zhi: lyGz[1] }], monthZhi);
  const [dyRelD, lyRelD, mRelD] = dedupeRels(dyRel, year === nowYear ? lyRel : [], year === nowYear && mi === nowMonth ? mRel : []);
  const nowDi = steps.findIndex((s) => s.isNow);
  const futureDy = nowDi >= 0 && di > nowDi;

  return html`
  <section id="luck">
    <h2>大运流年</h2>

    <div className="lk-block">
      <h3 className="lk-h">大运<span className="cap">${qiyunLine(data.result.qiyun)}</span></h3>
      <div className="lk-strip" role="group" aria-label="大运">
        ${steps.map((x, i) => html`<${LkCell} key=${x.index} top=${age(x.startYear) + " 岁"} sub=${x.startYear} gz=${x.gz} gods=${godsOf(x.gz)} on=${i === di} now=${x.isNow} onClick=${() => pickDi(i)} />`)}
      </div>
    </div>
    <div className="lk-block">
      <h3 className="lk-h">流年<span className="cap">${d.gz}运这 10 年</span></h3>
      <div className="lk-strip" role="group" aria-label="流年">
        ${years.map((y) => { const gz = liunianGz(y);
          return html`<${LkCell} key=${y} top=${age(y) + " 岁"} sub=${y} gz=${gz} gods=${godsOf(gz)} on=${y === year} now=${y === nowYear} onClick=${() => setYear(y)} />`; })}
      </div>
    </div>
    <div className="lk-block">
      <h3 className="lk-h">流月<span className="cap">${year} 年，按节气换月，不按初一</span></h3>
      <div className="lk-strip" role="group" aria-label="流月">
        ${months.map((x, i) => html`<${LkCell} key=${i} top=${x.month + "." + x.day} sub=${x.term} gz=${x.gz} gods=${godsOf(x.gz)} on=${i === mi} now=${i === nowMonth} onClick=${() => setMi(i)} />`)}
      </div>
    </div>

    ${futureDy
      ? paid?.owned("book")
        ? (() => {
            const hit = ready(paid, "book") && (paid.full.stages || []).find((s) => s.gz === d.gz);
            if (!hit) return html`<${Wait} />`;
            const labels = hit.labels || ["事业", "感情"];
            return html`<div className="dy-paid"><p>${labels[0]}：${hit.career}</p><p>${labels[1]}：${hit.love}</p>${hit.mind && html`<p>心态：${hit.mind}</p>`}</div>`;
          })()
        : html`<${BuyRow} id="book" />`
      : html`<${React.Fragment}>
          <${LkRead} title=${html`这步大运：<${Gz} s=${d.gz} />运 · ${age(d.startYear)}–${age(d.startYear) + 9} 岁`}
            cap=${`${d.startYear} 年 ${d.startMonth} 月 ${d.startDay} 日起 · 天干${dG}，地支${dZ}`}
            f=${dyF} lines=${[]} relTitle="和你命盘的关系" rel=${dyRelD} sub=${d.gz + "运"} />
          ${year === nowYear && html`<${LkRead} title=${html`${year} 年：<${Gz} s=${lyGz} />年 · ${age(year)} 岁`}
            cap=${`天干${lyG}，地支${lyZ}`}
            f=${lyF} lines=${[]} relTitle="和命盘、这步大运的关系" rel=${lyRelD} sub=${lyGz + "年"} />`}
          ${year === nowYear && mi === nowMonth && html`<${LkRead} title=${html`${m.term}月：<${Gz} s=${m.gz} />月`}
            cap=${`${m.month} 月 ${m.day} 日${m.term}起 · 天干${mG}，地支${mZ}`}
            f=${mF} lines=${[]} relTitle="和命盘、这一年的关系" rel=${mRelD} sub=${m.gz + "月"} />`}
        <//>`}

    <${Basis} label="怎么看大运、流年、流月">
      大运：${data.input.sex}命，大运${data.result.forward ? "顺着往后排" : "倒着往前排"}，${data.result.qiyun.text}（约 ${data.result.qiyun.age} 岁）起运（${data.result.qiyun.year} 年 ${data.result.qiyun.month} 月 ${data.result.qiyun.day} 日），之后每 10 年换一步。年龄按虚岁，出生那年算 1 岁。流年按立春换年，所以每年 2 月初以前还算上一年。流月按“节”换月（立春、惊蛰、清明……），不按农历初一。
      每一格下面的两个小字，是这组干支的天干、地支，对你的日主“${dayGan}”来说各是哪种十神。
      “${WEATHER.join("、")}”看的是这一格的天干、地支是不是你的喜用神。合、冲、刑、害、破看的是这一格的字，和你出生四柱（流年再加这步大运，流月再加这一年）有没有牵连。
      这些是传统说法里的“天气”，不是写好的剧本；时间越短参考越轻，月份只当个提醒。
    <//>
  </section>`;
}

