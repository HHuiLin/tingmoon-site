// 不登录的付款：下单、客人说付了、取消、核对后开通、撤回、用订单号换设备。
// 价钱只认这里。页面上的价钱要和这一份一样，测试会对照。
// 每台浏览器有自己的凭证，服务器只存摘要。换设备时凭订单号认领同一组购买，不用再买一次。
import { overLimit } from "./account.js";
import { allocOrderId, normOrderId } from "./order-id.js";

export const SKU_PACKS = {
  plate: { name: "完整命盘", fen: 990 },
  year: { name: "今年每个月", fen: 990 },
  themes: { name: "事业、财运、感情、人际", fen: 1990 },
  decade: { name: "现在这段大运", fen: 2990 },
  book: { name: "全部大运", fen: 5990 },
  pair: { name: "合盘", fen: 2990 },
  month: { name: "月会员", fen: 3990, member: true },
  yearMember: { name: "年会员", fen: 39900, member: true },
};

const DAY = 86400000;
const MEMBER_DAYS = { month: 30, yearMember: 365 };
const iso = (t = Date.now()) => new Date(t).toISOString();
const sha256 = async (text) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const holderOk = (h) => typeof h === "string" && /^[0-9a-f]{32}$/.test(h);
const keyOk = (k) => k == null || k === "" || (typeof k === "string" && /^[0-9a-f]{64}$/.test(k));

// 这台浏览器认的是哪一组购买。没认领过，就是它自己下的那组。
async function holderPurse(env, holder) {
  if (!holderOk(holder)) return null;
  const hash = await sha256(holder);
  const link = await env.DB.prepare("SELECT purse FROM sku_links WHERE holder_hash = ?").bind(hash).first();
  return { hash, purse: link?.purse || hash };
}

// 会员从开通那天起算，续费接在还没到期的后面。和页面上的天数一致。
// 年会员那一段里，新功能先开放。月会员、以及年会员还没轮到或已经过了的日子，没有这项。
function memberState(rows, now = Date.now()) {
  let until = 0;
  let early = false;
  const list = rows.filter((r) => MEMBER_DAYS[r.sku] && r.paid_at).sort((a, b) => String(a.paid_at).localeCompare(String(b.paid_at)));
  for (const row of list) {
    const paid = Date.parse(row.paid_at);
    if (!Number.isFinite(paid)) continue;
    const start = Math.max(until, paid);
    until = start + MEMBER_DAYS[row.sku] * DAY;
    if (row.sku === "yearMember" && now >= start && now < until) early = true;
  }
  return { until, early };
}

// 凭一张已开通的订单，把这台设备并进那一组。原来的设备还能看，之后两边新买的也在一起。
async function joinPurse(env, who, orderPurse) {
  if (!who || who.purse === orderPurse) return;
  await env.DB.batch([
    env.DB.prepare("INSERT INTO sku_links (holder_hash, purse) VALUES (?, ?) ON CONFLICT(holder_hash) DO UPDATE SET purse = excluded.purse").bind(who.purse, orderPurse),
    env.DB.prepare("UPDATE sku_orders SET holder_hash = ? WHERE holder_hash = ?").bind(orderPurse, who.purse),
    env.DB.prepare("UPDATE sku_links SET purse = ? WHERE purse = ?").bind(orderPurse, who.purse),
  ]);
}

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
  const who = await holderPurse(env, holder);
  if (!oid || !who) return null;
  return env.DB.prepare("SELECT id, sku, amount_fen, chart_key, status, claimed_at FROM sku_orders WHERE id = ? AND holder_hash = ?").bind(oid, who.purse).first();
}

export async function createSkuOrder(env, { sku, chartKey, holder }) {
  if (!Object.hasOwn(SKU_PACKS, sku ?? "")) return { status: 400, error: "没有这个选项" };
  const who = await holderPurse(env, holder);
  if (!who || !keyOk(chartKey)) return { status: 400, error: "格式不对" };
  const key = chartKey || null;
  const hash = who.purse;
  if (await overLimit(env, "sku-order-h", who.hash, 10)) return { status: 429, error: "操作太频繁，过一会儿再试" };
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

// 这台浏览器已经开通的项目。会员不绑命盘，过期不算；其余只认这张命盘。
export async function paidSkus(env, holder, chartKey) {
  const who = await holderPurse(env, holder);
  if (!who) return [];
  const { results } = await env.DB.prepare("SELECT sku, paid_at FROM sku_orders WHERE holder_hash = ? AND status = 'paid' AND (sku IN ('month', 'yearMember') OR chart_key = ?)").bind(who.purse, chartKey || "").all();
  const live = memberState(results).until > Date.now();
  return [...new Set(results.filter((r) => !MEMBER_DAYS[r.sku] || live).map((r) => r.sku))];
}

// 这台浏览器有没有买过这些项目里的一个。chartKeys 给出才按命盘对，不给就只认人。
export async function holderHasPaid(env, holder, skus, chartKeys) {
  const who = await holderPurse(env, holder);
  if (!who || !Array.isArray(skus) || !skus.length) return false;
  const keys = Array.isArray(chartKeys) ? chartKeys.filter((k) => typeof k === "string" && /^[0-9a-f]{64}$/.test(k)) : null;
  if (keys && !keys.length) return false;
  const skuMarks = skus.map(() => "?").join(",");
  const keySql = keys ? ` AND chart_key IN (${keys.map(() => "?").join(",")})` : "";
  const { results } = await env.DB.prepare(`SELECT sku, paid_at FROM sku_orders WHERE holder_hash = ? AND status = 'paid' AND sku IN (${skuMarks})${keySql}`).bind(who.purse, ...skus, ...(keys || [])).all();
  if (results.some((r) => !MEMBER_DAYS[r.sku])) return true;
  if (!results.length) return false;
  const members = await env.DB.prepare("SELECT sku, paid_at FROM sku_orders WHERE holder_hash = ? AND status = 'paid' AND sku IN ('month', 'yearMember') ORDER BY paid_at").bind(who.purse).all();
  return memberState(members.results).until > Date.now();
}

// 打开页面时对一下：这台设备已经开通了什么。会员给到期时间，单次按命盘记。
export async function skuMine(env, { holder } = {}) {
  const who = await holderPurse(env, holder);
  if (!who) return { status: 400, error: "格式不对" };
  const { results } = await env.DB.prepare("SELECT sku, chart_key, paid_at FROM sku_orders WHERE holder_hash = ? AND status = 'paid' ORDER BY paid_at").bind(who.purse).all();
  const charts = {};
  const pairs = {};
  for (const row of results) {
    if (MEMBER_DAYS[row.sku] || !row.chart_key) continue;
    if (row.sku === "pair") pairs[row.chart_key] = 1;
    else charts[row.chart_key] = { ...(charts[row.chart_key] || {}), [row.sku]: 1 };
  }
  const mem = memberState(results);
  return { mine: { memberUntil: mem.until, early: mem.early, charts, pairs } };
}

// 订单号就是换设备的收据。查得到状态；已经开通的，把这台设备认进那一组购买。
export async function lookupSkuOrder(env, { id, holder }) {
  const oid = normSkuId(id);
  if (!oid || !holderOk(holder)) return { status: 400, error: "格式不对" };
  const row = await env.DB.prepare("SELECT id, sku, amount_fen, chart_key, holder_hash, status, claimed_at, paid_at FROM sku_orders WHERE id = ?").bind(oid).first();
  if (!row) return { status: 404, error: "没有这张订单" };
  if (row.status === "paid") await joinPurse(env, await holderPurse(env, holder), row.holder_hash);
  const mine = await skuMine(env, { holder });
  return mine.error ? mine : { order: view(row), mine: mine.mine };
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
