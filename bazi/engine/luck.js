// 大运、流年、流月的排列：流年看立春换年，流月看每个“节”换月。
// 和命盘的关系（合冲刑害破）在 shensha.js 的 luckRelations。

import { GAN, ZHI, solarTermUs, usToBeijing, liunianGz } from "./bazi-core.js";
import { luckRelations } from "./shensha.js";
export { luckRelations };

// 十二个“节”（月的开头）：名称和太阳黄经；小寒落在下一个公历年的一月
const JIE = [["立春", 315], ["惊蛰", 345], ["清明", 15], ["立夏", 45], ["芒种", 75], ["小暑", 105],
  ["立秋", 135], ["白露", 165], ["寒露", 195], ["立冬", 225], ["大雪", 255], ["小寒", 285]];
// 每个月中间的“气”，比这个月的“节”晚 15 度
const QI = ["雨水", "春分", "谷雨", "小满", "夏至", "大暑", "处暑", "秋分", "霜降", "小雪", "冬至", "大寒"];

/** 某个流年（立春到下一个立春）的 12 个月：{ gz, term, month, day, startUs, qi: { term, month, day } } */
export function liuyueOf(year) {
  const yg = liunianGz(year)[0];
  const first = ((GAN.indexOf(yg) % 5) * 2 + 2) % 10; // 五虎遁：寅月的天干
  return JIE.map(([term, lon], i) => {
    const us = solarTermUs(i === 11 ? year + 1 : year, lon);
    const t = usToBeijing(us);
    const q = usToBeijing(solarTermUs(i === 11 ? year + 1 : year, (lon + 15) % 360));
    return { gz: GAN[(first + i) % 10] + ZHI[(2 + i) % 12], term, month: t.month, day: t.day, startUs: us, qi: { term: QI[i], month: q.month, day: q.day } };
  });
}

/** 某个时刻（UTC 微秒）落在这个流年的第几个月（0–11）；不在这一年里（立春前、下一个立春后）返回 -1 */
export function monthIndexAt(year, us) {
  const months = liuyueOf(year);
  if (us < months[0].startUs || us >= liuyueOf(year + 1)[0].startUs) return -1;
  return months.filter((m) => m.startUs <= us).length - 1;
}
