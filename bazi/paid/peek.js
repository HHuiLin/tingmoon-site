import { contentEntry } from "./content/index.js";

export function firstSay(text) {
  const m = String(text || "").trim().match(/^[^。；！？]*[。；！？]?/);
  return (m ? m[0] : "").slice(0, 48);
}

export function dayLine(rep, sex, chart, { preview = false } = {}) {
  const d = chart.pillars.day;
  const e = contentEntry(`rizhu.${d.gan}${d.zhi}`, { preview });
  return { first: e ? firstSay(e.body) : "" };
}
