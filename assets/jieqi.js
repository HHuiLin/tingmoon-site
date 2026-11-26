window.Jieqi = (() => {
  const D = window.JIEQI_DATA;
  const GAN = "甲乙丙丁戊己庚辛壬癸", ZHI = "子丑寅卯辰巳午未申酉戌亥";
  const rowOfNearestYear = (nian) => D.ri[Math.min(D.to, Math.max(D.from, nian))];
  const riqi = (nian, i) => { const r = rowOfNearestYear(nian)[i]; return new Date(nian, +r.slice(0, 2) - 1, +r.slice(2)); };
  const termsFromLastYearToNext = (jin) => {
    const y = jin.getFullYear(), all = [];
    for (const nian of [y - 1, y, y + 1]) for (let i = 0; i < 24; i++) all.push([i, riqi(nian, i)]);
    return all;
  };
  const dang = (jin) => { let hit = null; for (const t of termsFromLastYearToNext(jin)) if (t[1] <= jin) hit = t; return hit; };
  const xia = (jin) => termsFromLastYearToNext(jin).find((t) => t[1] > jin);
  const ganzhi = (d) => {
    const [y, m, dd] = D.gz0.date.split("-").map(Number);
    const n = Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(y, m - 1, dd)) / 864e5);
    const i = (((D.gz0.i + n) % 60) + 60) % 60;
    return GAN[i % 10] + ZHI[i % 12];
  };
  return { riqi, dang, xia, ganzhi };
})();
