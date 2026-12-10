const STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
const BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];

export const TERMS_RI_ORDER = [
  { name: "小寒", lon: 285, season: "winter", hou: ["雁北乡", "鹊始巢", "雉始雊"], tici: "听炉火噼啪" },
  { name: "大寒", lon: 300, season: "winter", hou: ["鸡始乳", "征鸟厉疾", "水泽腹坚"], tici: "听冰封的河" },
  { name: "立春", lon: 315, season: "spring", hou: ["东风解冻", "蛰虫始振", "鱼陟负冰"], tici: "听冰下有水" },
  { name: "雨水", lon: 330, season: "spring", hou: ["獭祭鱼", "候雁北", "草木萌动"], tici: "听雨落进泥里" },
  { name: "惊蛰", lon: 345, season: "spring", hou: ["桃始华", "仓庚鸣", "鹰化为鸠"], tici: "听第一声雷" },
  { name: "春分", lon: 0, season: "spring", hou: ["玄鸟至", "雷乃发声", "始电"], tici: "听风换了方向" },
  { name: "清明", lon: 15, season: "spring", hou: ["桐始华", "田鼠化为鴽", "虹始见"], tici: "听细雨打新叶" },
  { name: "谷雨", lon: 30, season: "spring", hou: ["萍始生", "鸣鸠拂其羽", "戴胜降于桑"], tici: "听雨催着种子" },
  { name: "立夏", lon: 45, season: "summer", hou: ["蝼蝈鸣", "蚯蚓出", "王瓜生"], tici: "听树叶变厚" },
  { name: "小满", lon: 60, season: "summer", hou: ["苦菜秀", "靡草死", "麦秋至"], tici: "听麦穗慢慢饱" },
  { name: "芒种", lon: 75, season: "summer", hou: ["螳螂生", "鵙始鸣", "反舌无声"], tici: "听田里的忙" },
  { name: "夏至", lon: 90, season: "summer", hou: ["鹿角解", "蜩始鸣", "半夏生"], tici: "听最长的一天" },
  { name: "小暑", lon: 105, season: "summer", hou: ["温风至", "蟋蟀居壁", "鹰始挚"], tici: "听热风过巷" },
  { name: "大暑", lon: 120, season: "summer", hou: ["腐草为萤", "土润溽暑", "大雨行时"], tici: "听午后一场雷雨" },
  { name: "立秋", lon: 135, season: "autumn", hou: ["凉风至", "白露降", "寒蝉鸣"], tici: "听第一阵凉风" },
  { name: "处暑", lon: 150, season: "autumn", hou: ["鹰乃祭鸟", "天地始肃", "禾乃登"], tici: "听暑气退去" },
  { name: "白露", lon: 165, season: "autumn", hou: ["鸿雁来", "玄鸟归", "群鸟养羞"], tici: "听露水落草尖" },
  { name: "秋分", lon: 180, season: "autumn", hou: ["雷始收声", "蛰虫坯户", "水始涸"], tici: "听秋声各半" },
  { name: "寒露", lon: 195, season: "autumn", hou: ["鸿雁来宾", "雀入大水为蛤", "菊有黄花"], tici: "听夜里变凉" },
  { name: "霜降", lon: 210, season: "autumn", hou: ["豺乃祭兽", "草木黄落", "蛰虫咸俯"], tici: "听霜落在瓦上" },
  { name: "立冬", lon: 225, season: "winter", hou: ["水始冰", "地始冻", "雉入大水为蜃"], tici: "听万物收起来" },
  { name: "小雪", lon: 240, season: "winter", hou: ["虹藏不见", "天气上升地气下降", "闭塞而成冬"], tici: "听雪还没落" },
  { name: "大雪", lon: 255, season: "winter", hou: ["鹖鴠不鸣", "虎始交", "荔挺出"], tici: "听雪压竹枝" },
  { name: "冬至", lon: 270, season: "winter", hou: ["蚯蚓结", "麋角解", "水泉动"], tici: "听最长的一夜" },
];

export const HOU_LABELS = ["初候", "二候", "三候"];

export const SEASON_PALETTES = {
  spring: {
    light: { a: [0.38, 0.57, 0.49], b: [0.76, 0.72, 0.56], c: [0.72, 0.31, 0.25] },
    dark: { a: [0.22, 0.42, 0.37], b: [0.46, 0.42, 0.31], c: [0.78, 0.39, 0.33] },
  },
  summer: {
    light: { a: [0.68, 0.58, 0.36], b: [0.42, 0.56, 0.48], c: [0.74, 0.33, 0.24] },
    dark: { a: [0.46, 0.38, 0.22], b: [0.24, 0.39, 0.34], c: [0.80, 0.41, 0.31] },
  },
  autumn: {
    light: { a: [0.71, 0.52, 0.34], b: [0.41, 0.49, 0.57], c: [0.71, 0.29, 0.23] },
    dark: { a: [0.48, 0.34, 0.22], b: [0.25, 0.34, 0.44], c: [0.82, 0.40, 0.32] },
  },
  winter: {
    light: { a: [0.27, 0.47, 0.55], b: [0.58, 0.63, 0.67], c: [0.72, 0.30, 0.24] },
    dark: { a: [0.19, 0.37, 0.47], b: [0.29, 0.35, 0.43], c: [0.81, 0.39, 0.32] },
  },
};

function utcDayNum(y, m, d) {
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

export function formatYmd(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseYmd(ymd) {
  const [y, m, d] = ymd.split("-").map(Number);
  return { y, m, d, dn: utcDayNum(y, m, d) };
}

function buildYearEntries(year, jieqiData) {
  const arr = jieqiData.ri[String(year)];
  if (!arr) return [];
  return arr.map((mmdd, idx) => {
    const m = Number(mmdd.slice(0, 2));
    const d = Number(mmdd.slice(2, 4));
    const meta = TERMS_RI_ORDER[idx];
    return {
      year,
      month: m,
      day: d,
      dn: utcDayNum(year, m, d),
      riIndex: idx,
      name: meta.name,
      lon: meta.lon,
      season: meta.season,
      hou: meta.hou,
      tici: meta.tici,
      dateLabel: `${m} 月 ${d} 日`,
    };
  });
}

export function ganzhiForYmd(ymd, jieqiData) {
  const base = parseYmd(jieqiData.gz0.date);
  const cur = parseYmd(ymd);
  const offset = (((cur.dn - base.dn + jieqiData.gz0.i) % 60) + 60) % 60;
  return STEMS[offset % 10] + BRANCHES[offset % 12];
}

export function getSolarSnapshot(dateInput, jieqiData) {
  const ymd = typeof dateInput === "string" ? dateInput : formatYmd(dateInput || new Date());
  const { y, m, d, dn } = parseYmd(ymd);

  const clampedYear = Math.max(jieqiData.from, Math.min(jieqiData.to, y));
  const prevEntries = buildYearEntries(Math.max(jieqiData.from, clampedYear - 1), jieqiData);
  const curEntries = buildYearEntries(clampedYear, jieqiData);
  const nextEntries = buildYearEntries(Math.min(jieqiData.to, clampedYear + 1), jieqiData);

  const timeline = [
    ...(clampedYear > jieqiData.from ? prevEntries.slice(-2) : []),
    ...curEntries,
    ...(clampedYear < jieqiData.to ? nextEntries.slice(0, 2) : []),
  ];

  let curIdx = 0;
  for (let i = 0; i < timeline.length; i++) {
    if (timeline[i].dn <= dn) curIdx = i;
    else break;
  }

  const current = timeline[curIdx] || curEntries[0];
  const next = timeline[curIdx + 1] || current;
  const termLength = Math.max(14, next.dn - current.dn || 15);
  const dayInTerm = Math.max(1, dn - current.dn + 1);
  const daysUntilNext = Math.max(1, next.dn - dn);
  const pentadIndex = Math.min(2, Math.floor((dayInTerm - 1) / 5));
  const exactLongitude = (current.lon + (15 * Math.min(dayInTerm - 1, termLength)) / termLength) % 360;

  const seasonalEntries = [...curEntries.slice(2), ...curEntries.slice(0, 2)];

  return {
    ymd,
    year: y,
    month: m,
    day: d,
    dateText: `${y} 年 ${m} 月 ${d} 日`,
    ganzhiDay: ganzhiForYmd(ymd, jieqiData),
    termName: current.name,
    termTici: current.tici,
    termRiIndex: current.riIndex,
    season: current.season,
    longitude: current.lon,
    exactLongitude,
    dayInTerm,
    termLength,
    pentadIndex,
    pentadLabel: HOU_LABELS[pentadIndex],
    pentads: current.hou,
    currentPentad: current.hou[pentadIndex],
    nextTermName: next.name,
    nextTermDate: next.dateLabel,
    daysUntilNext,
    yearTerms: curEntries,
    seasonalTerms: seasonalEntries,
    palette: SEASON_PALETTES[current.season] || SEASON_PALETTES.winter,
  };
}

export function countTermsBetween(fromYmd, toYmd, jieqiData) {
  const a = parseYmd(fromYmd);
  const b = parseYmd(toYmd);
  if (b.dn <= a.dn) return { days: 0, terms: 0 };
  const days = b.dn - a.dn;
  let terms = 0;
  for (let yr = Math.max(jieqiData.from, a.y); yr <= Math.min(jieqiData.to, b.y); yr++) {
    const entries = buildYearEntries(yr, jieqiData);
    for (const e of entries) {
      if (e.dn > a.dn && e.dn <= b.dn) terms += 1;
    }
  }
  return { days, terms };
}

export const STEM_ELEMENT = {
  甲: { el: "木", cls: "wx-mu" },
  乙: { el: "木", cls: "wx-mu" },
  丙: { el: "火", cls: "wx-huo" },
  丁: { el: "火", cls: "wx-huo" },
  戊: { el: "土", cls: "wx-tu" },
  己: { el: "土", cls: "wx-tu" },
  庚: { el: "金", cls: "wx-jin" },
  辛: { el: "金", cls: "wx-jin" },
  壬: { el: "水", cls: "wx-shui" },
  癸: { el: "水", cls: "wx-shui" },
};

export const BRANCH_ELEMENT = {
  子: { el: "水", cls: "wx-shui" },
  丑: { el: "土", cls: "wx-tu" },
  寅: { el: "木", cls: "wx-mu" },
  卯: { el: "木", cls: "wx-mu" },
  辰: { el: "土", cls: "wx-tu" },
  巳: { el: "火", cls: "wx-huo" },
  午: { el: "火", cls: "wx-huo" },
  未: { el: "土", cls: "wx-tu" },
  申: { el: "金", cls: "wx-jin" },
  酉: { el: "金", cls: "wx-jin" },
  戌: { el: "土", cls: "wx-tu" },
  亥: { el: "水", cls: "wx-shui" },
};
