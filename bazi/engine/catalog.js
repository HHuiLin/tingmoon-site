export const CATALOG = {
  plate: { name: "完整命盘", fen: 990, open: "看这张盘", pay: "这张盘" },
  year: { name: "今年每个月", fen: 990 },
  themes: { name: "事业、财运、感情、人际", fen: 1990 },
  decade: { name: "现在这段大运", fen: 2990, open: "看这一段", pay: "这一段", has: "完整命盘、今年每个月、事业、财运、感情、人际" },
  book: { name: "全部大运", fen: 5990, shop: 6090, open: "看每一段", pay: "每一段", has: "现在这段大运的全部内容，再加每一段大运" },
  life: { name: "一生命书", fen: 19800, shop: 20000, open: "看一生", pay: "这一本", has: "全部大运的全部内容，再加这是你、你的一生、一生的路和总论" },
  yearBook: { name: "2027 丁未年书", fen: 12800, shop: 12900, early: { fen: 9800, shop: 9900, until: "2027-02-03" }, second: 8800, open: "看这一年", pay: "这一本", ages: ["adult", "old"] },
  pair: { name: "合盘", fen: 2990, open: "看合盘", pay: "合盘" },
  month: { name: "月会员", fen: 2490, days: 30, open: "30 天", pay: "30 天", perks: ["today", "near"] },
  yearMember: { name: "年会员", fen: 29800, shop: 30000, days: 365, pay: "1 年", perks: ["today", "near", "months", "book", "early"] },
  family3: { name: "3 张盘的全部大运", fen: 12900, shop: 13000, slots: 3, pay: "家人包" },
  family5: { name: "5 张盘的全部大运", fen: 19900, shop: 20100, slots: 5, pay: "家人包" },
};
export const LEGACY = {
  monthOld: { name: "月会员", fen: 3990, days: 30, perks: ["today", "near", "months", "decade"] },
};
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
export function priceOf(id, { nowMs = Date.now(), second = false, owned = [] } = {}) {
  const sku = CATALOG[id];
  const credit = upCredit(id, owned);
  if (credit) return sku.fen - credit;
  if (second && sku.second) return sku.second;
  return sku.early && bjDate(nowMs) <= sku.early.until ? sku.early.fen : sku.fen;
}
export const DEVICES = 2;
export const CODE_SKUS = Object.keys(CATALOG).filter((id) => CATALOG[id].shop);
export function shopPrice(id, nowMs = Date.now()) {
  const sku = CATALOG[id];
  if (!sku?.shop) return 0;
  return sku.early && bjDate(nowMs) <= sku.early.until ? sku.early.shop : sku.shop;
}
export const CODE_ALPH = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const CODE_FIRST = CODE_ALPH.replace("T", "");
export const CODE_LEN = 12;
export const codeCheck = (body) => CODE_ALPH[[...body].reduce((n, ch, i) => n + (i + 1) * CODE_ALPH.indexOf(ch), 0) % CODE_ALPH.length];
export function normCode(text) {
  const s = typeof text === "string" ? text.toUpperCase().replace(/[\s\-_]/g, "") : "";
  if (s.length !== CODE_LEN || !CODE_FIRST.includes(s[0]) || [...s].some((ch) => !CODE_ALPH.includes(ch))) return null;
  return codeCheck(s.slice(0, -1)) === s.at(-1) ? s : null;
}
export const showCode = (code) => code.match(/.{4}/g).join("-");
export const opensWith = (owned, id) => (OPEN_BY[id] || []).some((sku) => owned.has(sku));
export const MEMBER_PERKS = [["today", "今天"], ["near", "近期关系"], ["months", "今年每个月"], ["book", "2027 年书一本"], ["early", "新功能先开放"]];
