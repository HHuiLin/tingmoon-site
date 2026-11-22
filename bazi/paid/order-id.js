// 订单号规则和 Telegram 机器人是同一条：lintingmoon-contact/src/bazi.js 里的 ORDER。
// 机器人用它认出订单号、生成开通按钮。改这里或改那边，测试都会对不上。
export const ORDER_RE = /^TM[0-9A-Z]{6,30}$/;

const ALPH = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export const normOrderId = (id) => {
  const s = typeof id === "string" ? id.trim().toUpperCase().replace(/\s+/g, "") : "";
  return ORDER_RE.test(s) ? s : null;
};

export const randomOrderId = () => "TM" + [...crypto.getRandomValues(new Uint8Array(12))].map((b) => ALPH[b % ALPH.length]).join("");

// 两张订单表一起查。重复了就换一个，不把重复号写进去。
export async function allocOrderId(env, draw = randomOrderId) {
  for (let i = 0; i < 8; i++) {
    const id = normOrderId(draw());
    if (!id) continue;
    const taken = await env.DB.prepare("SELECT 1 AS n FROM sku_orders WHERE id = ? UNION SELECT 1 FROM orders WHERE id = ?").bind(id, id).first();
    if (!taken) return id;
  }
  return null;
}
