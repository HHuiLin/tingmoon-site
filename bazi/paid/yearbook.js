// 模块 sample：年书的样章，免费，跟着当下这个节气月走。
// 这个月的组合没有文字或没审定时返回 null，页面仍显示原来的这个月。少年没有年书，也返回 null。
// 成年（18–59 岁）读成年版，60 岁及以上读长者版：素材 id 前面多一个 elder.，标题和版式一样。
import { liuyueOf } from "../engine/luck.js";
import { liunianYearOf } from "../engine/bazi.js";
import { usToBeijing } from "../engine/bazi-core.js";
import { ageBand, gzGods } from "../engine/themes.js";
import { ganEl, zhiEl } from "../engine/report.js";
import { CATALOG, opensWith } from "../engine/catalog.js";
import { bookIds, bookNodes, bookPrefix, contentEntry, monthOneId } from "./content/index.js";
import { firstSay } from "./peek.js";

const BLOCKS = [["career", "事业"], ["wealth", "财富"], ["love", "感情"], ["health", "健康"]];
const DAY_US = 86400e6;

const BOOK_YEAR = 2027;
const md = (m) => `${m.month} 月 ${m.day} 日`;
const dayBefore = (us) => usToBeijing(us - DAY_US);
// 能读年书的年龄段写在 CATALOG.yearBook.ages，页面也读这一份
const reads = (chart) => CATALOG.yearBook.ages.includes(ageBand(chart.birthYear, chart.currentYear));
const prefixOf = (chart) => bookPrefix({ age: chart.currentYear - chart.birthYear });

// 一个月的版式：样章和整本共用。pre 是 "" 或 "elder."
function monthPage(rep, m, nextStartUs, opts, pre) {
  const day = rep.table.find((t) => t.key === "day");
  const [gan, zhi] = gzGods(day.gan, m.gz);
  const base = `month.${zhi}.${gan}`;
  const one = contentEntry(monthOneId(pre, base), opts);
  const blocks = BLOCKS.map(([key, title]) => {
    const e = contentEntry(`${pre}${base}.${key}`, opts);
    return e && { key, title, body: e.body, do: e.do, skip: e.skip };
  });
  // 节气：这个月的“节”和“气”的日期，加一句当季起居。成年版和长者版共用一条，按月支取
  const jq = contentEntry(`yb.jq.${m.gz[1]}`, opts);
  if (!one || !jq || blocks.some((b) => !b)) return null;
  const fav = rep.xiyong.elements;
  const helped = [ganEl(m.gz[0]), zhiEl(m.gz[1])].some((e) => fav.includes(e));
  return { gz: m.gz, range: `${md(m)} – ${md(dayBefore(nextStartUs))}`, one: one.body, blocks, doFirst: helped,
    jq: { terms: `${m.term} ${md(m)} · ${m.qi.term} ${md(m.qi)}`, text: jq.body } };
}

const han = (s) => (String(s || "").match(/[一-鿿]/g) || []).length;

// 整本：¥128。全部文字都审定过才返回内容（ready 为真），少年没有这一本。
export function yearbookFull(rep, sex, chart, { preview = false } = {}) {
  if (!reads(chart)) return { ready: false };
  const opts = { preview };
  const text = (id) => contentEntry(id, opts)?.body || "";
  const { pre, 全年总论, 这一年在这步大运里 = [] } = bookIds(rep, { age: chart.currentYear - chart.birthYear });
  const months = liuyueOf(BOOK_YEAR);
  const after = liuyueOf(BOOK_YEAR + 1)[0];
  const startOf = (i) => (months[i] || after).startUs;
  const pages = months.map((m, i) => monthPage(rep, m, startOf(i + 1), opts, pre));
  if (pages.some((p) => !p)) return { ready: false };
  // 关键节点不另成一章：放进它开始的那个月，读到那个月就知道这个月和别的月哪里不同。跨两个月的标出起止日期
  let nodeMissing = false;
  for (const n of bookNodes(rep)) {
    const a = months.findIndex((m) => m.gz === n.months[0]);
    const b = months.findIndex((m) => m.gz === n.months[n.months.length - 1]);
    const body = text(n.id);
    if (!body) nodeMissing = true;
    pages[a].node = { text: body, range: a === b ? null : `${md(months[a])} – ${md(dayBefore(startOf(b + 1)))}` };
  }
  const day = rep.table.find((t) => t.key === "day");
  // 流年的十神放在“这一年”的标题旁（点开看解释），正文里报十神的那一句不再读
  const gods = [...new Set(gzGods(day.gan, "丁未"))];
  const overview = 全年总论.map(text).map((x, i) => (i ? x : x.split(/(?<=。)/).filter((s) => !/^丁(对你是|和你相同)/.test(s.trim())).join("")));
  const step = 这一年在这步大运里.map(text);
  const ask = text(`yb.ask.${day.gan}`);
  const start = text("yb.page.年初"), middle = text(`${pre}yb.page.年中`), end = text(`${pre}yb.page.年底`);
  if (nodeMissing || overview.some((x) => !x) || step.some((x) => !x) || !start || !middle || !end || !ask) return { ready: false };
  const lines = [...overview, ...pages.slice(0, 3).map((m) => m.one)].map(firstSay).filter(Boolean);
  return { ready: true, gz: "丁未", year: BOOK_YEAR, gods, start, overview, step, months: pages, middle, end, ask, lines };
}

export function yearbookSize(full) {
  if (!full?.ready) return { yearBook: 0 };
  const bits = [full.start, ...full.overview, ...full.step, full.middle, full.end, full.ask];
  for (const m of full.months) { bits.push(m.node?.text, m.one, m.jq?.text); for (const b of m.blocks) bits.push(b.body, ...b.do, ...b.skip); }
  return { yearBook: bits.reduce((n, x) => n + han(x), 0) };
}
// 没买时的遮挡照买了以后的页面排：第一章露一句试读，其余各章只列章名。章名是固定的几章，不按命盘写，不含付费正文
const YB_MONTHS = liuyueOf(BOOK_YEAR);
const YB_TITLES = ["这一年", `${YB_MONTHS[0].gz}月到${YB_MONTHS[YB_MONTHS.length - 1].gz}月`, "年初、年中、年底"];
export const yearbookPeek = (full) => ({ lines: full?.lines || [], titles: full?.ready ? YB_TITLES : [] });
export const yearbookFor = (full, skus) => (opensWith(new Set(skus), "yearBook") ? full : yearbookPeek(full));

export function yearbookSample(rep, sex, chart, { preview = false, nowUs = Date.now() * 1000 } = {}) {
  if (!reads(chart)) return null;
  const year = liunianYearOf(nowUs / 1000);
  const months = liuyueOf(year);
  const after = liuyueOf(year + 1)[0];
  const i = months.reduce((cur, m, n) => (m.startUs <= nowUs ? n : cur), 0);
  return monthPage(rep, months[i], (months[i + 1] || after).startUs, { preview }, prefixOf(chart));
}
