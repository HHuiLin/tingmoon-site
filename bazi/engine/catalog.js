// 价目只写在这里。页面和服务器都读这一份，改价格、名称、包含关系只改这里。
// open：付费按钮上的动作。pay：付款页标题。has：写给读屏和代理的包含关系，页面上靠阶梯排列表达。
export const CATALOG = {
  plate: { name: "完整命盘", fen: 990, open: "看这张盘", pay: "这张盘" },
  year: { name: "今年每个月", fen: 990 },
  themes: { name: "事业、财运、感情、人际", fen: 1990 },
  decade: { name: "现在这段大运", fen: 2990, open: "看这一段", pay: "这一段", has: "完整命盘、今年每个月、事业、财运、感情、人际" },
  book: { name: "全部大运", fen: 5990, open: "看每一段", pay: "每一段", has: "现在这段大运的全部内容，再加每一段大运" },
  life: { name: "一生命书", fen: 19800, open: "看一生", pay: "这一本", has: "全部大运的全部内容，再加这是你、你的一生、一生的路和总论" },
  // early：预售价和最后一天（北京时间）。second：同一账号再买一本。from：开卖日。
  // ages：能读的年龄段（themes.js 的 ageBand）。成年读成年版，old 读长者版，少年没有年书。
  yearBook: { name: "2027 丁未年书", fen: 12800, early: { fen: 9800, until: "2027-02-03" }, second: 8800, from: "2027-01-01", open: "看这一年", pay: "这一本", ages: ["adult", "old"] },
  pair: { name: "合盘", fen: 2990, open: "看合盘", pay: "合盘" },
  month: { name: "月会员", fen: 2490, days: 30, open: "30 天", pay: "30 天", perks: ["today", "near"] },
  yearMember: { name: "年会员", fen: 29800, days: 365, pay: "1 年", perks: ["today", "near", "months", "book", "early"] },
  family3: { name: "全部大运 × 3", fen: 12900, slots: 3, pay: "家人包" },
  family5: { name: "全部大运 × 5", fen: 19900, slots: 5, pay: "家人包" },
};
// 停售的档位：已经付过钱的照旧能看到到期，不能再下单。
// monthOld：2026-11-11 以前按 ¥39.9 开通的月会员，比现在的月会员多出完整命盘、今年每个月、四主题和现在这段。
export const LEGACY = {
  monthOld: { name: "月会员", fen: 3990, days: 30, perks: ["today", "near", "months", "decade"] },
};
// 每项内容能被哪些项目打开，页面和服务器都读这一份。today 和 month 是会员内容，不单独卖。
export const OPEN_BY = {
  plate: ["plate", "themes", "decade", "book", "life", "monthOld"],
  year: ["year", "themes", "decade", "book", "life", "monthOld", "yearMember"],
  themes: ["themes", "decade", "book", "life", "monthOld"],
  decade: ["decade", "book", "life", "monthOld"],
  book: ["book", "life"],
  life: ["life"],
  today: ["month", "monthOld", "yearMember"],
  month: ["month", "monthOld", "yearMember"],
  pair: ["pair"],
  yearBook: ["yearBook"],
};
const bjDate = (ms) => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
export const saleOpen = (id, nowMs = Date.now()) => !CATALOG[id]?.from || bjDate(nowMs) >= CATALOG[id].from;
// 单次的阶梯：后一档包含前面所有档。同一张盘买过低档，再买高档只付差价：原价减去已买最高那一档的原价。
// 家人包用在这张盘上算全部大运。合盘、年书、家人包、会员不在阶梯上，不补差价。
export const LADDER = ["plate", "decade", "book", "life"];
export function upCredit(id, owned = []) {
  const at = LADDER.indexOf(id);
  for (let i = at - 1; i >= 0; i--) if (owned.includes(LADDER[i])) return CATALOG[LADDER[i]].fen;
  return 0;
}
// owned：这张盘已经开通的项目（服务器从订单算，页面从本机记录算），用来算补差价
export function priceOf(id, { nowMs = Date.now(), second = false, owned = [] } = {}) {
  const sku = CATALOG[id];
  const credit = upCredit(id, owned);
  if (credit) return sku.fen - credit;
  if (second && sku.second) return sku.second;
  return sku.early && bjDate(nowMs) <= sku.early.until ? sku.early.fen : sku.fen;
}
export const opensWith = (owned, id) => (OPEN_BY[id] || []).some((sku) => owned.has(sku));
export const MEMBER_PERKS = [["today", "今天"], ["near", "近期关系"], ["months", "今年每个月"], ["book", "2027 年书一本"], ["early", "新功能先开放"]];
