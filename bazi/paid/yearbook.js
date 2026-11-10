// 模块 yearbook：年书的样章，免费，跟着当下这个节气月走。
// 这个月的组合没有文字或没审定时返回 null，页面仍显示原来的这个月；少年和长者还没有这一版，也返回 null。
import { liuyueOf } from "../engine/luck.js";
import { liunianYearOf } from "../engine/bazi.js";
import { usToBeijing } from "../engine/bazi-core.js";
import { ageBand, gzGods } from "../engine/themes.js";
import { ganEl, zhiEl } from "../engine/report.js";
import { contentEntry } from "./content/index.js";

const BLOCKS = [["career", "事业"], ["wealth", "财富"], ["love", "感情"], ["health", "健康"]];
const DAY_US = 86400e6;

export function yearbookSample(rep, sex, chart, { preview = false, nowUs = Date.now() * 1000 } = {}) {
  if (ageBand(chart.birthYear, chart.currentYear) !== "adult") return null;
  const year = liunianYearOf(nowUs / 1000);
  const months = liuyueOf(year);
  const after = liuyueOf(year + 1)[0];
  const i = months.reduce((cur, m, n) => (m.startUs <= nowUs ? n : cur), 0);
  const m = months[i];
  const day = rep.table.find((t) => t.key === "day");
  const [gan, zhi] = gzGods(day.gan, m.gz);
  const base = `month.${zhi}.${gan}`;
  const one = contentEntry(`${base}.one`, { preview });
  const blocks = BLOCKS.map(([key, title]) => {
    const e = contentEntry(`${base}.${key}`, { preview });
    return e && { key, title, body: e.body, do: e.do, skip: e.skip };
  });
  if (!one || blocks.some((b) => !b)) return null;
  const last = usToBeijing((months[i + 1] || after).startUs - DAY_US);
  const fav = rep.xiyong.elements;
  const helped = [ganEl(m.gz[0]), zhiEl(m.gz[1])].some((e) => fav.includes(e));
  return { gz: m.gz, range: `${m.month} 月 ${m.day} 日 – ${last.month} 月 ${last.day} 日`, one: one.body, blocks, doFirst: helped };
}
