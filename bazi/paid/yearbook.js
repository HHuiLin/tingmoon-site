import { liuyueOf } from "../engine/luck.js";
import { liunianYearOf } from "../engine/bazi.js";
import { usToBeijing } from "../engine/bazi-core.js";
import { ageBand, gzGods } from "../engine/themes.js";
import { CATALOG, opensWith } from "../engine/catalog.js";
import { bookIds, bookNodes, bookPrefix, contentEntry, monthOneId } from "./content/index.js";
import { firstSay } from "./peek.js";

const BLOCKS = [["career", "事业"], ["wealth", "财富"], ["love", "感情"], ["health", "健康"]];
const DAY_US = 86400e6;

const BOOK_YEAR = 2027;
const md = (m) => `${m.month} 月 ${m.day} 日`;
const dayBefore = (us) => usToBeijing(us - DAY_US);
const reads = (chart) => CATALOG.yearBook.ages.includes(ageBand(chart.birthYear, chart.currentYear));
const prefixOf = (chart) => bookPrefix({ age: chart.currentYear - chart.birthYear });

function monthPage(rep, m, nextStartUs, opts, pre) {
  const day = rep.table.find((t) => t.key === "day");
  const [gan, zhi] = gzGods(day.gan, m.gz);
  const base = `month.${zhi}.${gan}`;
  const one = contentEntry(monthOneId(pre, base), opts);
  const blocks = BLOCKS.map(([key, title]) => {
    const e = contentEntry(`${pre}${base}.${key}`, opts);
    return e && { key, title, body: e.body };
  });
  const jq = contentEntry(`yb.jq.${m.gz[1]}`, opts);
  if (!one || !jq || blocks.some((b) => !b)) return null;
  return { gz: m.gz, range: `${md(m)} – ${md(dayBefore(nextStartUs))}`, one: one.body, blocks,
    jq: { terms: `${m.term} ${md(m)} · ${m.qi.term} ${md(m.qi)}`, text: jq.body } };
}

const han = (s) => (String(s || "").match(/[一-鿿]/g) || []).length;
const withoutYearGodLine = (text) => text.split(/(?<=。)/).filter((s) => !/^丁(对你是|和你相同)/.test(s.trim())).join("");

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
  let nodeMissing = false;
  for (const n of bookNodes(rep)) {
    const a = months.findIndex((m) => m.gz === n.months[0]);
    const b = months.findIndex((m) => m.gz === n.months[n.months.length - 1]);
    const body = text(n.id);
    if (!body) nodeMissing = true;
    pages[a].node = { text: body, range: a === b ? null : `${md(months[a])} – ${md(dayBefore(startOf(b + 1)))}` };
  }
  const day = rep.table.find((t) => t.key === "day");
  const gods = [...new Set(gzGods(day.gan, "丁未"))];
  const overview = 全年总论.map(text).map((x, i) => (i ? x : withoutYearGodLine(x)));
  const step = 这一年在这步大运里.map(text);
  if (nodeMissing || overview.some((x) => !x) || step.some((x) => !x)) return { ready: false };
  const lines = [...overview, ...pages.slice(0, 3).map((m) => m.one)].map(firstSay).filter(Boolean);
  return { ready: true, gz: "丁未", year: BOOK_YEAR, gods, overview, step, months: pages, lines };
}

export function yearbookSize(full) {
  if (!full?.ready) return { yearBook: 0 };
  const bits = [...full.overview, ...full.step];
  for (const m of full.months) { bits.push(m.node?.text, m.one, m.jq?.text); for (const b of m.blocks) bits.push(b.body); }
  return { yearBook: bits.reduce((n, x) => n + han(x), 0) };
}
const YB_MONTHS = liuyueOf(BOOK_YEAR);
const YB_TITLES = ["这一年", `${YB_MONTHS[0].gz}月到${YB_MONTHS[YB_MONTHS.length - 1].gz}月`];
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
