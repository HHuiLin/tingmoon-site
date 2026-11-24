// 兑换码：在小红书、闲鱼卖出，客人在网站上兑换。
// 兑换的那一刻生成一张“已开通”的订单，之后开通、换设备找回、撤回、家人包、年会员领书都走 sku-pay.js 原来的路，不另写一套。
// 兑换过的码就是这组购买的收据：在别的设备上再输一次，等于用订单号找回，设备数一样有上限。
import { allocOrderId } from "./order-id.js";
import { overLimit } from "./account.js";
import { holderOk, keyOk, holderPurse, view, paidSkus, skuMine, lookupSkuOrder, SEAT_DAY } from "./sku-pay.js";
import { CATALOG, CODE_SKUS, shopPrice, saleOpen, opensWith, upCredit, CODE_ALPH, CODE_FIRST, CODE_LEN, codeCheck, normCode, showCode } from "../engine/catalog.js";

export { normCode, showCode };

// 码的样子和校验位见 engine/catalog.js。字母表 31 个字，每位用一个随机字节取余，
// 256 不是 31 的倍数，前 8 个字略多一点点，对猜码没有实际帮助，换来实现简单。
export function makeCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LEN - 1));
  const body = [...bytes].map((b, i) => (i ? CODE_ALPH : CODE_FIRST)[b % (i ? CODE_ALPH : CODE_FIRST).length]).join("");
  return body + codeCheck(body);
}

const sha256 = async (text) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");
// 摘要：设了 CODE_SECRET 就用它做 HMAC，数据库万一泄露，也没法离线一个个试出没用过的码；没设时用普通摘要。
// 查的时候两种都试，所以先生成、后加密钥的码照样认得出。CODE_SECRET 设了以后不要改，改了之前生成的码就认不出了。
async function hmacHex(secret, text) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function codeHashes(env, code) {
  const plain = await sha256(`code|${code}`);
  return env.CODE_SECRET ? [await hmacHex(env.CODE_SECRET, `code|${code}`), plain] : [plain];
}
async function findRow(env, code) {
  const hs = await codeHashes(env, code);
  return env.DB.prepare(`SELECT * FROM redeem_codes WHERE code_hash IN (${hs.map(() => "?").join(", ")}) LIMIT 1`).bind(...hs).first();
}
const iso = (t = Date.now()) => new Date(t).toISOString();
// 全部大运、一生命书、年书绑在一张盘上；会员和家人包不绑盘，用的时候再选。
const needsChart = (sku) => !CATALOG[sku].slots && !CATALOG[sku].days;

// ---- 客人兑换 ----
// 先问一次（confirm 不是 true）：只告诉这是什么、要不要绑盘、这张盘买过低档会多付多少，什么都不改。
// 确认后才用掉这个码。
export async function redeemCode(env, { code, holder, chartKey, confirm } = {}, opts = {}) {
  const c = normCode(code);
  if (!c) return { status: 400, error: "兑换码不对，核对后再输一次" };
  if (!holderOk(holder) || !keyOk(chartKey)) return { status: 400, error: "格式不对" };
  const row = await findRow(env, c);
  const hash = row?.code_hash;
  if (!row || !CATALOG[row.sku]) return { status: 404, error: "没有这个兑换码" };
  if (row.status === "void") return { status: 410, error: "这个兑换码已作废" };
  const sku = CATALOG[row.sku];
  const base = { sku: row.sku, name: sku.name, fen: sku.fen, chart: needsChart(row.sku) };

  if (row.status === "used") {
    const r = await lookupSkuOrder(env, { id: row.order_id, holder }, opts);
    if (r.status === 409) return { status: 409, error: `今天已经换了 ${SEAT_DAY} 次设备，明天可以再换。着急的话，把兑换码发给我。` };
    if (r.error) return r;
    return { code: { ...base, state: r.order.status === "paid" ? "used" : r.order.status }, order: r.order, mine: r.mine, kicked: r.kicked };
  }

  if (base.chart && !chartKey) return { status: 400, need: "chart", error: "先排出要看的那张盘，再兑换。" };
  const now = Number(env.TEST_NOW_MS) || Date.now();
  if (env.PAID_PREVIEW !== "1" && !saleOpen(row.sku, now)) return { status: 400, error: "这一项还没有开始" };
  let credit = 0;
  if (base.chart) {
    const owned = await paidSkus(env, holder, chartKey);
    if (opensWith(new Set(owned), row.sku)) return { status: 409, error: "这张盘已经能看这些内容，这个码可以留给另一张盘。" };
    // 这张盘买过阶梯上的低档：在网站上补差价更便宜。告诉客人差多少，让他自己选
    credit = upCredit(row.sku, owned);
  }
  // 年会员还有一本年书没领：领那一本就行，不用兑换年书的码
  const gift = row.sku === "yearBook" && !!(await skuMine(env, { holder })).mine?.bookGift;
  const ask = { ...base, state: "new", credit, gift };
  if (confirm !== true) return { code: ask };

  const who = await holderPurse(env, holder);
  if (await overLimit(env, "code-use", who.hash, 10)) return { status: 429, error: "操作太频繁，过一会儿再试" };
  const id = await allocOrderId(env);
  if (!id) return { status: 500, error: "没生成订单号，再试一次" };
  const t = iso();
  // 先占住这个码，再写订单。两台设备同时点兑换，只有一台占得到
  const took = await env.DB.prepare("UPDATE redeem_codes SET status = 'used', order_id = ?, used_at = ? WHERE code_hash = ? AND status = 'new'").bind(id, t, hash).run();
  if (took.meta.changes !== 1) return { status: 409, error: "这个兑换码刚刚被用过了" };
  const chart = base.chart ? chartKey : null;
  try {
    // 按网站价记账：年会员领书、补差价这些按金额判断的规则，和网站上买的一样
    await env.DB.prepare("INSERT INTO sku_orders (id, holder_hash, sku, amount_fen, chart_key, status, created_at, paid_at) VALUES (?, ?, ?, ?, ?, 'paid', ?, ?)")
      .bind(id, who.purse, row.sku, sku.fen, chart, t, t).run();
  } catch (e) {
    await env.DB.prepare("UPDATE redeem_codes SET status = 'new', order_id = NULL, used_at = NULL WHERE code_hash = ? AND order_id = ?").bind(hash, id).run();
    throw e;
  }
  const mine = await skuMine(env, { holder });
  return { code: { ...ask, state: "used" }, order: view({ id, sku: row.sku, amount_fen: sku.fen, chart_key: chart, status: "paid", claimed_at: null }), mine: mine.mine };
}

// ---- 我的后台（凭 ADMIN_TOKEN） ----
// 批次名只用字母、数字、横线、下划线，开头是字母或数字：命令行工具拿它当文件名，机器人拿它放进按钮（最多 64 字节）。
export const BATCH_RE = /^[0-9A-Za-z][0-9A-Za-z_-]{0,39}$/;
export const CODE_MAX = 500;

// 一次生成一批。原文只在这一次回给你，服务器只存摘要。
export async function makeCodes(env, { sku, count, batch, saleFen } = {}) {
  if (!CODE_SKUS.includes(sku)) return { status: 400, error: "没有这个选项" };
  if (!Number.isInteger(count) || count < 1 || count > CODE_MAX) return { status: 400, error: `数量不对，一次 1 到 ${CODE_MAX} 个` };
  if (typeof batch !== "string" || !BATCH_RE.test(batch)) return { status: 400, error: "批次名不对，用字母、数字和横线，40 个字以内" };
  const sale = saleFen == null ? shopPrice(sku, Number(env.TEST_NOW_MS) || Date.now()) : saleFen;
  if (!Number.isInteger(sale) || sale < 1 || sale > 1e6) return { status: 400, error: "格式不对" };
  const t = iso();
  const out = [];
  for (let tries = 0; out.length < count && tries < 5; tries++) {
    const want = Array.from({ length: count - out.length }, makeCode);
    for (let i = 0; i < want.length; i += 50) {
      const part = want.slice(i, i + 50);
      const rows = await Promise.all(part.map(async (c) => [c, (await codeHashes(env, c))[0]]));
      const res = await env.DB.batch(rows.map(([c, h]) => env.DB.prepare("INSERT OR IGNORE INTO redeem_codes (code_hash, tail, sku, sale_fen, batch, status, created_at) VALUES (?, ?, ?, ?, ?, 'new', ?)").bind(h, c.slice(-4), sku, sale, batch, t)));
      res.forEach((r, n) => { if (r.meta.changes === 1) out.push(rows[n][0]); });
    }
  }
  return { sku, name: CATALOG[sku].name, saleFen: sale, batch, codes: out.map(showCode) };
}

const adminCode = (r) => ({ tail: r.tail, sku: r.sku, name: CATALOG[r.sku]?.name || r.sku, saleFen: r.sale_fen, batch: r.batch, status: r.status, orderId: r.order_id || null, createdAt: r.created_at, usedAt: r.used_at || null, voidAt: r.void_at || null, note: r.note || null });

export async function findCode(env, code) {
  const c = normCode(code);
  if (!c) return null;
  const row = await findRow(env, c);
  if (!row) return null;
  const order = row.order_id && await env.DB.prepare("SELECT status FROM sku_orders WHERE id = ?").bind(row.order_id).first();
  return { ...adminCode(row), orderStatus: order?.status || null };
}

// 作废没用过的码：平台上退了款，或者一批码外泄了。已经兑换的码不能作废，要撤回它的订单（revoke）。
export async function voidCodes(env, { code, batch, note } = {}) {
  const memo = typeof note === "string" ? note.slice(0, 80) : null;
  const t = iso();
  if (code) {
    const c = normCode(code);
    if (!c) return { status: 400, error: "兑换码不对，核对后再输一次" };
    const row = await findRow(env, c);
    if (!row) return { status: 404, error: "没有这个兑换码" };
    if (row.status === "used") return { voided: 0, used: true, orderId: row.order_id };
    const r = await env.DB.prepare("UPDATE redeem_codes SET status = 'void', void_at = ?, note = ? WHERE code_hash = ? AND status = 'new'").bind(t, memo, row.code_hash).run();
    return { voided: r.meta.changes };
  }
  if (typeof batch !== "string" || !BATCH_RE.test(batch)) return { status: 400, error: "批次名不对，用字母、数字和横线，40 个字以内" };
  const r = await env.DB.prepare("UPDATE redeem_codes SET status = 'void', void_at = ?, note = ? WHERE batch = ? AND status = 'new'").bind(t, memo, batch).run();
  return { voided: r.meta.changes };
}

// 对账：每一批生成了多少、兑换了多少、作废了多少，按平台售价算出已兑换的金额。
export async function codeStats(env) {
  const { results } = await env.DB.prepare("SELECT batch, sku, sale_fen, status, COUNT(*) AS n, MIN(created_at) AS made FROM redeem_codes GROUP BY batch, sku, sale_fen, status").all();
  const by = new Map();
  for (const r of results) {
    const k = `${r.batch}|${r.sku}|${r.sale_fen}`;
    const b = by.get(k) || { batch: r.batch, sku: r.sku, name: CATALOG[r.sku]?.name || r.sku, saleFen: r.sale_fen, made: r.made, total: 0, new: 0, used: 0, void: 0 };
    b.total += r.n; b[r.status] += r.n; if (r.made < b.made) b.made = r.made;
    by.set(k, b);
  }
  return { batches: [...by.values()].sort((a, b) => String(b.made).localeCompare(String(a.made))).map((b) => ({ ...b, usedFen: b.used * b.saleFen })) };
}
