import { contentEntry } from "./content/index.js";

// 没付款时只发一段话的第一句。下面糊住的部分由页面样式生成，正文不出服务器。
export function firstSay(text) {
  const m = String(text || "").trim().match(/^[^。；！？]*[。；！？]?/);
  return (m ? m[0] : "").slice(0, 48);
}

// 性格卡上的日柱第一句，免费。全文在一生命书里，这里只给第一句；没审定时给空，页面就不显示这一行。
export function dayLine(rep, sex, chart, { preview = false } = {}) {
  const d = chart.pillars.day;
  const e = contentEntry(`rizhu.${d.gan}${d.zhi}`, { preview });
  return { first: e ? firstSay(e.body) : "" };
}
