import { GAN, ZHI } from "../engine/bazi-core.js";

const isGz = (s) => typeof s === "string" && s.length === 2 && GAN.includes(s[0]) && ZHI.includes(s[1]);
const isPillar = (q) => q && typeof q === "object" && typeof q.gan === "string" && typeof q.zhi === "string" && isGz(q.gan + q.zhi);
const isInt = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;

const startDateAbsent = (d) => d.startYear === undefined && d.startMonth === undefined && d.startDay === undefined;
const startDateValid = (d) => isInt(d.startYear, 1900, 2300) && isInt(d.startMonth, 1, 12) && isInt(d.startDay, 1, 31);
const validStep = (d) => d && isGz(d.gz) && isInt(d.startAge, 0, 120) && (startDateAbsent(d) || startDateValid(d));

export function chartProblem(c) {
  if (!c || typeof c !== "object") return "格式不对";
  if (!["男", "女"].includes(c.sex)) return "性别不对";
  const p = c.pillars;
  if (!p || !["year", "month", "day"].every((k) => isPillar(p[k])) || !(p.hour === null || isPillar(p.hour))) return "四柱不对";
  if (!Array.isArray(c.dayun) || c.dayun.length > 12 || !c.dayun.every(validStep)) return "大运不对";
  if (!isInt(c.birthYear, 1900, 2100) || !isInt(c.currentYear, 1900, 2100) || !isGz(c.currentGz)) return "年份不对";
  return null;
}
