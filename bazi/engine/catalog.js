// 价目只写在这里。页面和服务器都读这一份，改价格、名称、包含关系只改这里。
// open：付费按钮上的动作。pay：付款页标题。has：写给读屏和代理的包含关系，页面上靠阶梯排列表达。
// shop：兑换码在小红书、闲鱼上的售价。平台抽成按 0.6% 算，网站价除以 0.994 往上取整，扣完不少于网站价。
// 只有带 shop 的项目能做兑换码。兑换出来的订单按网站价记账，平台售价记在兑换码上。
export const CATALOG = {
  plate: { name: "完整命盘", fen: 990, open: "看这张盘", pay: "这张盘" },
  year: { name: "今年每个月", fen: 990 },
  themes: { name: "事业、财运、感情、人际", fen: 1990 },
  decade: { name: "现在这段大运", fen: 2990, open: "看这一段", pay: "这一段", has: "完整命盘、今年每个月、事业、财运、感情、人际" },
  book: { name: "全部大运", fen: 5990, shop: 6090, open: "看每一段", pay: "每一段", has: "现在这段大运的全部内容，再加每一段大运" },
  life: { name: "一生命书", fen: 19800, shop: 20000, open: "看一生", pay: "这一本", has: "全部大运的全部内容，再加这是你、你的一生、一生的路和总论" },
  // early：预售价和最后一天（北京时间）。second：同一账号再买一本。from：开卖日，不写就是已经在卖。
  // 年书 2026-11-19 起就能买（原定 2027-01-01），页面上写明这一本是 2027 年的。
  // ages：能读的年龄段（themes.js 的 ageBand）。成年读成年版，old 读长者版，少年没有年书。
  yearBook: { name: "2027 丁未年书", fen: 12800, shop: 12900, early: { fen: 9800, shop: 9900, until: "2027-02-03" }, second: 8800, open: "看这一年", pay: "这一本", ages: ["adult", "old"] },
  pair: { name: "合盘", fen: 2990, open: "看合盘", pay: "合盘" },
  month: { name: "月会员", fen: 2490, days: 30, open: "30 天", pay: "30 天", perks: ["today", "near"] },
  yearMember: { name: "年会员", fen: 29800, shop: 30000, days: 365, pay: "1 年", perks: ["today", "near", "months", "book", "early"] },
  // 家人包：名字写“几张盘”。原来叫“全部大运 × 3”，有客人读成买 3 份送人（2026-11-22 改）
  family3: { name: "3 张盘的全部大运", fen: 12900, shop: 13000, slots: 3, pay: "家人包" },
  family5: { name: "5 张盘的全部大运", fen: 19900, shop: 20100, slots: 5, pay: "家人包" },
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
// 「今年每个月」「四主题」不再单卖。已经买过的，再买高档时按当时的价格抵。高档已经包含低档时不重复加：
// 买过完整命盘又买过四主题，只按四主题抵，因为四主题里已经有完整命盘。
// 家人包用在这张盘上算全部大运。合盘、年书、家人包、会员不在阶梯上，不补差价。
export const LADDER = ["plate", "decade", "book", "life"];
const RETIRED = ["themes", "year"];
const openedBy = (sku) => Object.keys(OPEN_BY).filter((content) => OPEN_BY[content].includes(sku));
const coversAll = (sku, by) => { const opened = openedBy(sku); return opened.length > 0 && opened.every((content) => OPEN_BY[content].includes(by)); };
export function upCredit(id, owned = []) {
  const at = LADDER.indexOf(id);
  if (at < 0) return 0;
  let base = null, credit = 0;
  for (let i = at - 1; i >= 0; i--) if (owned.includes(LADDER[i])) { base = LADDER[i]; credit = CATALOG[base].fen; break; }
  const retired = RETIRED.filter((k) => owned.includes(k) && coversAll(k, id)).sort((a, b) => CATALOG[b].fen - CATALOG[a].fen);
  for (const k of retired) {
    if (base && coversAll(k, base)) continue;
    credit += base && coversAll(base, k) ? CATALOG[k].fen - CATALOG[base].fen : CATALOG[k].fen;
    base = k;
  }
  return Math.min(credit, CATALOG[id].fen);
}
// owned：这张盘已经开通的项目（服务器从订单算，页面从本机记录算），用来算补差价
export function priceOf(id, { nowMs = Date.now(), second = false, owned = [] } = {}) {
  const sku = CATALOG[id];
  const credit = upCredit(id, owned);
  if (credit) return sku.fen - credit;
  if (second && sku.second) return sku.second;
  return sku.early && bjDate(nowMs) <= sku.early.until ? sku.early.fen : sku.fen;
}
// 同一组购买最多几台设备同时能看。新设备找回时，最早打开的那台退出（paid/sku-pay.js 的 takeSeat）。页面上的提醒也读这个数。
export const DEVICES = 2;
// 兑换码的平台售价。年书在预售期内按预售价卖码。
export const CODE_SKUS = Object.keys(CATALOG).filter((id) => CATALOG[id].shop);
export function shopPrice(id, nowMs = Date.now()) {
  const sku = CATALOG[id];
  if (!sku?.shop) return 0;
  return sku.early && bjDate(nowMs) <= sku.early.until ? sku.early.shop : sku.shop;
}
// 兑换码的样子：12 位，4 位一组。去掉 0、O、1、I、L 这些容易看错的字；第一位不用 T，免得和 TM 开头的订单号混在一起。
// 最后一位是校验位：前 11 位按位置加权求和，除以 31 取余。打错一个字、相邻两个字对调，网页上当场就认得出，不用问服务器。
// 生成在 paid/redeem.js；页面和服务器都用这里的 normCode 认码。
export const CODE_ALPH = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const CODE_FIRST = CODE_ALPH.replace("T", "");
export const CODE_LEN = 12;
export const codeCheck = (body) => CODE_ALPH[[...body].reduce((n, ch, i) => n + (i + 1) * CODE_ALPH.indexOf(ch), 0) % CODE_ALPH.length];
// 客人可能带空格、横线、小写。认不出来就是 null。
export function normCode(text) {
  const s = typeof text === "string" ? text.toUpperCase().replace(/[\s\-_]/g, "") : "";
  if (s.length !== CODE_LEN || !CODE_FIRST.includes(s[0]) || [...s].some((ch) => !CODE_ALPH.includes(ch))) return null;
  return codeCheck(s.slice(0, -1)) === s.at(-1) ? s : null;
}
export const showCode = (code) => code.match(/.{4}/g).join("-");
export const opensWith = (owned, id) => (OPEN_BY[id] || []).some((sku) => owned.has(sku));
export const MEMBER_PERKS = [["today", "今天"], ["near", "近期关系"], ["months", "今年每个月"], ["book", "2027 年书一本"], ["early", "新功能先开放"]];
