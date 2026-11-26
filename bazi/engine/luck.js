import { GAN, ZHI, solarTermUs, usToBeijing, liunianGz } from "./bazi-core.js";
import { luckRelations } from "./shensha.js";
export { luckRelations };

const JIE_FROM_LICHUN = [["立春", 315], ["惊蛰", 345], ["清明", 15], ["立夏", 45], ["芒种", 75], ["小暑", 105],
  ["立秋", 135], ["白露", 165], ["寒露", 195], ["立冬", 225], ["大雪", 255], ["小寒", 285]];
const QI_AFTER_JIE = ["雨水", "春分", "谷雨", "小满", "夏至", "大暑", "处暑", "秋分", "霜降", "小雪", "冬至", "大寒"];
const QI_DEGREES_AFTER_JIE = 15;
const XIAOHAN_INDEX = JIE_FROM_LICHUN.length - 1;

const yinMonthGanIndex = (yearGan) => ((GAN.indexOf(yearGan) % 5) * 2 + 2) % 10;

export function liuyueOf(year) {
  const first = yinMonthGanIndex(liunianGz(year)[0]);
  return JIE_FROM_LICHUN.map(([term, lon], i) => {
    const gregorianYear = i === XIAOHAN_INDEX ? year + 1 : year;
    const us = solarTermUs(gregorianYear, lon);
    const t = usToBeijing(us);
    const q = usToBeijing(solarTermUs(gregorianYear, (lon + QI_DEGREES_AFTER_JIE) % 360));
    return { gz: GAN[(first + i) % 10] + ZHI[(2 + i) % 12], term, month: t.month, day: t.day, startUs: us, qi: { term: QI_AFTER_JIE[i], month: q.month, day: q.day } };
  });
}

export function monthIndexAt(year, us) {
  const months = liuyueOf(year);
  if (us < months[0].startUs || us >= liuyueOf(year + 1)[0].startUs) return -1;
  return months.filter((m) => m.startUs <= us).length - 1;
}
