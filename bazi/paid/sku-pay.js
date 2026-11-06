// 不登录的付款：下单、客人说付了、取消、核对后开通、撤回。
// 价钱只认这里。页面上的价钱要和这一份一样，测试会对照。
import { overLimit } from "./account.js";
import { allocOrderId, normOrderId } from "./order-id.js";

export const SKU_PACKS = {
  year: { name: "今年每个月", fen: 990 },
  themes: { name: "事业、财运、感情、人际", fen: 1990 },
  decade: { name: "现在这段大运", fen: 2990 },
  book: { name: "全部大运", fen: 5990 },
  pair: { name: "合盘", fen: 2990 },
  month: { name: "月会员", fen: 2990, member: true },
  yearMember: { name: "年会员", fen: 29900, member: true },
};

const DAY = 86400000;
const iso = (t = Date.now()) => new Date(t).toISOString();
const sha256 = async (text) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const holderOk = (h) => typeof h === "string" && /^[0-9a-f]{32}$/.test(h);
const keyOk = (k) => k == null || k === "" || (typeof k === "string" && /^[0-9a-f]{64}$/.test(k));

export const normSkuId = normOrderId;

const view = (row) => {
  const pack = SKU_PACKS[row.sku] || {};
  return {
    id: row.id, sku: row.sku, name: pack.name || row.sku, fen: row.amount_fen, member: !!pack.member,
    status: row.status, claimedAt: row.claimed_at || null, chartKey: row.chart_key || null,
  };
};

async function ownRow(env, id, holder) {
  const oid = normSkuId(id);
  if (!oid || !holderOk(holder)) return null;
  return env.DB.prepare("SELECT id, sku, amount_fen, chart_key, status, claimed_at FROM sku_orders WHERE id = ? AND holder_hash = ?").bind(oid, await sha256(holder)).first();
}

export async function createSkuOrder(env, { sku, chartKey, holder }) {
  if (!Object.hasOwn(SKU_PACKS, sku ?? "")) return { status: 400, error: "没有这个选项" };
  if (!holderOk(holder) || !keyOk(chartKey)) return { status: 400, error: "格式不对" };
  const key = chartKey || null;
  const hash = await sha256(holder);
  if (await overLimit(env, "sku-order-h", hash, 10)) return { status: 429, error: "操作太频繁，过一会儿再试" };
  const old = await env.DB.prepare("SELECT id, sku, amount_fen, chart_key, status, claimed_at FROM sku_orders WHERE holder_hash = ? AND sku = ? AND IFNULL(chart_key, '') = IFNULL(?, '') AND status = 'pending' ORDER BY created_at DESC LIMIT 1").bind(hash, sku, key).first();
  if (old && normOrderId(old.id)) return { order: view(old) };
  if (old && !old.claimed_at) await env.DB.prepare("DELETE FROM sku_orders WHERE id = ? AND claimed_at IS NULL AND status = 'pending'").bind(old.id).run();
  const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM sku_orders WHERE holder_hash = ? AND status = 'pending' AND created_at > ?").bind(hash, iso(Date.now() - DAY)).first();
  if (n >= 5) return { status: 429, error: "没付的订单太多了。先取消不要的，或等我处理" };
  const pack = SKU_PACKS[sku];
  for (let i = 0; i < 5; i++) {
    const id = await allocOrderId(env);
    if (!id) return { status: 500, error: "没生成订单号，再试一次" };
    try {
      await env.DB.prepare("INSERT INTO sku_orders (id, holder_hash, sku, amount_fen, chart_key, status, created_at) VALUES (?, ?, ?, ?, ?, 'pending', ?)").bind(id, hash, sku, pack.fen, key, iso()).run();
      return { order: view({ id, sku, amount_fen: pack.fen, chart_key: key, status: "pending", claimed_at: null }) };
    } catch (e) {
      if (!/UNIQUE|constraint/i.test(String(e))) throw e;
    }
  }
  return { status: 500, error: "没生成订单号，再试一次" };
}

async function notify(env, row) {
  const name = SKU_PACKS[row.sku]?.name || row.sku;
  const yuan = row.amount_fen / 100;
  const text = `订单号 ${row.id}，${name}，¥${yuan}。\n先到支付宝核对到账和备注，再到 Telegram 里点开通。`;
  if (env.BOT_NOTIFY_URL && env.BAZI_BOT_SECRET) {
    await fetch(env.BOT_NOTIFY_URL, {
      method: "POST", headers: { "x-bazi-secret": env.BAZI_BOT_SECRET, "content-type": "application/json" },
      body: JSON.stringify({ orderId: row.id, email: "", credits: 0, title: name, fen: row.amount_fen }),
      signal: AbortSignal.timeout(8000),
    }).catch((e) => console.error("机器人通知没发出去", e));
  }
  if (env.NOTIFY_EMAIL && env.RESEND_API_KEY && env.MAIL_FROM) {
    await fetch("https://api.resend.com/emails", {
      method: "POST", headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from: env.MAIL_FROM, to: env.NOTIFY_EMAIL, subject: `有人付款待确认 ¥${yuan}`, text }),
    }).catch((e) => console.error("付款通知没发出去", e));
  }
}

export async function claimSkuOrder(env, { id, holder }) {
  const row = await ownRow(env, id, holder);
  if (!row || row.status !== "pending") return { status: 404, error: "没有这张待付款的订单" };
  if (!row.claimed_at) {
    const now = iso();
    const r = await env.DB.prepare("UPDATE sku_orders SET claimed_at = ? WHERE id = ? AND claimed_at IS NULL AND status = 'pending'").bind(now, row.id).run();
    if (r.meta.changes) await notify(env, row);
  }
  return { ok: true };
}

export async function cancelSkuOrder(env, { id, holder }) {
  const row = await ownRow(env, id, holder);
  if (!row || row.status !== "pending") return { status: 404, error: "没有这张待付款的订单" };
  if (row.claimed_at) return { status: 409, error: "已经说付好了，不能自己取消。要退就把订单号发给我" };
  const r = await env.DB.prepare("DELETE FROM sku_orders WHERE id = ? AND status = 'pending' AND claimed_at IS NULL").bind(row.id).run();
  return r.meta.changes ? { ok: true } : { status: 409, error: "已经说付好了，不能自己取消。要退就把订单号发给我" };
}

export async function skuStatus(env, { id, holder }) {
  const row = await ownRow(env, id, holder);
  if (!row) return { status: 404, error: "没有这张订单" };
  return { order: view(row) };
}

const adminView = (row) => ({ ...view(row), skuOrder: true, email: "", createdAt: row.created_at, paidAt: row.paid_at || null, claimedAt: row.claimed_at || null });

export async function pendingSkuOrders(env) {
  const { results } = await env.DB.prepare(`SELECT id, sku, amount_fen, chart_key, status, claimed_at, created_at, paid_at
    FROM sku_orders WHERE status = 'pending' AND created_at > ? ORDER BY claimed_at IS NULL, COALESCE(claimed_at, created_at) DESC LIMIT 50`).bind(iso(Date.now() - 14 * DAY)).all();
  return results.map(adminView);
}

// 这台浏览器已经开通的项目。会员不绑命盘，其余只认这张命盘。
export async function paidSkus(env, holder, chartKey) {
  if (!holderOk(holder)) return [];
  const hash = await sha256(holder);
  const { results } = await env.DB.prepare("SELECT sku FROM sku_orders WHERE holder_hash = ? AND status = 'paid' AND (sku IN ('month', 'yearMember') OR chart_key = ?)").bind(hash, chartKey || "").all();
  return [...new Set(results.map((r) => r.sku))];
}

// 这台浏览器有没有买过这些项目里的一个。chartKeys 给出才按命盘对，不给就只认人。
export async function holderHasPaid(env, holder, skus, chartKeys) {
  if (!holderOk(holder) || !Array.isArray(skus) || !skus.length) return false;
  const keys = Array.isArray(chartKeys) ? chartKeys.filter((k) => typeof k === "string" && /^[0-9a-f]{64}$/.test(k)) : null;
  if (keys && !keys.length) return false;
  const hash = await sha256(holder);
  const skuMarks = skus.map(() => "?").join(",");
  const keySql = keys ? ` AND chart_key IN (${keys.map(() => "?").join(",")})` : "";
  const row = await env.DB.prepare(`SELECT 1 AS n FROM sku_orders WHERE holder_hash = ? AND status = 'paid' AND sku IN (${skuMarks})${keySql} LIMIT 1`).bind(hash, ...skus, ...(keys || [])).first();
  return !!row;
}

export async function findSkuOrder(env, orderId) {
  const id = normSkuId(orderId);
  if (!id) return null;
  const row = await env.DB.prepare("SELECT id, sku, amount_fen, chart_key, status, claimed_at, created_at, paid_at FROM sku_orders WHERE id = ?").bind(id).first();
  return row ? adminView(row) : null;
}

export async function grantSkuOrder(env, orderId) {
  const id = normSkuId(orderId);
  if (!id) return false;
  const r = await env.DB.prepare("UPDATE sku_orders SET status = 'paid', paid_at = ? WHERE id = ? AND status = 'pending'").bind(iso(), id).run();
  return r.meta.changes === 1;
}

// 没开通的单：关掉。已开通的单：撤回，客人那边会收回。钱要在支付宝里退。
export async function closeSkuOrder(env, orderId) {
  const id = normSkuId(orderId);
  if (!id) return null;
  const row = await env.DB.prepare("SELECT status FROM sku_orders WHERE id = ?").bind(id).first();
  if (!row) return null;
  if (row.status === "revoked") return { already: true, sku: true };
  if (row.status === "pending") {
    await env.DB.prepare("DELETE FROM sku_orders WHERE id = ? AND status = 'pending'").bind(id).run();
    return { closed: true, sku: true };
  }
  const r = await env.DB.prepare("UPDATE sku_orders SET status = 'revoked' WHERE id = ? AND status = 'paid'").bind(id).run();
  return r.meta.changes === 1 ? { revoked: true, sku: true } : { already: true, sku: true };
}
