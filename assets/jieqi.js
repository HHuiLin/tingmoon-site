/* 节气和干支：全站只在这里取。首页、颐养都用它，日历脚本（tools/make-ics.py）读的是同一份数据。
   数据在 assets/jieqi-data.js，由 tools/make-jieqi.mjs 用八字站的精确引擎算好；这里只查表、不算节气。
   节气序号 i 从小寒数起：0 小寒、1 大寒、2 立春……23 冬至。
   要比页面里别的脚本先执行，所以引用时不要加 defer，并且放在 jieqi-data.js 之后。
     Jieqi.riqi(年, i)   第 i 个节气在这一年的日期（本地时间 0 点的 Date）
     Jieqi.dang(日期)    现在是哪个节气：[序号, 那天的日期]
     Jieqi.xia(日期)     下一个节气：[序号, 那天的日期]
     Jieqi.ganzhi(日期)  这一天的干支，如“甲子”
   年份超出数据范围（2023–2100）时，借最近一年的日期，最多差一天，不会报错。 */
window.Jieqi = (() => {
  const D = window.JIEQI_DATA;
  const GAN = "甲乙丙丁戊己庚辛壬癸", ZHI = "子丑寅卯辰巳午未申酉戌亥";
  const row = (nian) => D.ri[Math.min(D.to, Math.max(D.from, nian))];
  const riqi = (nian, i) => { const r = row(nian)[i]; return new Date(nian, +r.slice(0, 2) - 1, +r.slice(2)); };
  // 按时间顺序一个个看：去年、今年、明年的 72 个节气，找最后一个不晚于 jin 的 / 第一个晚于 jin 的
  const walk = (jin) => {
    const y = jin.getFullYear(), all = [];
    for (const nian of [y - 1, y, y + 1]) for (let i = 0; i < 24; i++) all.push([i, riqi(nian, i)]);
    return all;
  };
  const dang = (jin) => { let hit = null; for (const t of walk(jin)) if (t[1] <= jin) hit = t; return hit; };
  const xia = (jin) => walk(jin).find((t) => t[1] > jin);
  const ganzhi = (d) => {
    const [y, m, dd] = D.gz0.date.split("-").map(Number);
    const n = Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(y, m - 1, dd)) / 864e5);
    const i = (((D.gz0.i + n) % 60) + 60) % 60;
    return GAN[i % 10] + ZHI[i % 12];
  };
  return { riqi, dang, xia, ganzhi };
})();
