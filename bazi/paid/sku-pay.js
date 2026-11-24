// 不登录的付款：下单、客人说付了、取消、核对后开通、撤回、用订单号换设备。
// 价钱只认 engine/catalog.js，页面和这里读同一份。
// 每台浏览器有自己的凭证，服务器只存摘要。换设备时凭订单号认领同一组购买，不用再买一次。
import { overLimit } from "./account.js";
import { allocOrderId, normOrderId } from "./order-id.js";
import { CATALOG, LEGACY, LADDER, DEVICES, priceOf, saleOpen } from "../engine/catalog.js";

export const SKU_PACKS = Object.fromEntries(Object.entries(CATALOG).map(([id, p]) => [id, { name: p.name, fen: p.fen, member: !!p.days, slots: p.slots }]));

const DAY = 86400000;
const MEMBER_DAYS = Object.fromEntries(Object.entries(CATALOG).filter(([, p]) => p.days).map(([id, p]) => [id, p.days]));
const FAMILY_SQL = Object.keys(SKU_PACKS).filter((k) => SKU_PACKS[k].slots).map((k) => `'${k}'`).join(", ");
const MEMBER_SQL = Object.keys(MEMBER_DAYS).map((k) => `'${k}'`).join(", ");
const iso = (t = Date.now()) => new Date(t).toISOString();
const sha256 = async (text) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");
export const holderOk = (h) => typeof h === "string" && /^[0-9a-f]{32}$/.test(h);
export const keyOk = (k) => k == null || k === "" || (typeof k === "string" && /^[0-9a-f]{64}$/.test(k));

// 这台浏览器认的是哪一组购买。没认领过，就是它自己下的那组。
export async function holderPurse(env, holder) {
  if (!holderOk(holder)) return null;
  const hash = await sha256(holder);
  const link = await env.DB.prepare("SELECT purse FROM sku_links WHERE holder_hash = ?").bind(hash).first();
  return { hash, purse: link?.purse || hash };
}

// 会员从开通那天起算，续费接在还没到期的后面。和页面上的天数一致。
// 现在这段是正在生效的那一档。后面排着的，要等前面到期才算。
function memberState(rows, now = Date.now()) {
  let until = 0;
  let sku = "";
  let start = 0;
  let id = "";
  let old = false;
  const list = rows.filter((r) => MEMBER_DAYS[r.sku] && r.paid_at).sort((a, b) => String(a.paid_at).localeCompare(String(b.paid_at)));
  for (const row of list) {
    const paid = Date.parse(row.paid_at);
    if (!Number.isFinite(paid)) continue;
    const from = Math.max(until, paid);
    const end = from + MEMBER_DAYS[row.sku] * DAY;
    if (now >= from && now < end) { sku = row.sku; start = from; id = row.id || ""; old = row.sku === "month" && row.amount_fen >= LEGACY.monthOld.fen; }
    until = end;
  }
  return { until, sku, start, id, old };
}

// 把一组购买（订单、家人包用掉的名额、留的邮箱）从 from 搬到 to。并组和换组名都用它。
const movePurse = (env, from, to) => [
  env.DB.prepare("UPDATE sku_orders SET holder_hash = ? WHERE holder_hash = ?").bind(to, from),
  env.DB.prepare("INSERT INTO sku_slots (holder_hash, chart_key, order_id, created_at) SELECT ?, chart_key, order_id, created_at FROM sku_slots WHERE holder_hash = ? ON CONFLICT(holder_hash, chart_key) DO NOTHING").bind(to, from),
  env.DB.prepare("DELETE FROM sku_slots WHERE holder_hash = ?").bind(from),
  env.DB.prepare("INSERT INTO sku_contacts (holder_hash, email, created_at, updated_at) SELECT ?, email, created_at, updated_at FROM sku_contacts WHERE holder_hash = ? ON CONFLICT(holder_hash) DO NOTHING").bind(to, from),
  env.DB.prepare("DELETE FROM sku_contacts WHERE holder_hash = ?").bind(from),
];

// 凭一张已开通的订单，把这台设备并进那一组。原来的设备还能看，之后两边新买的也在一起。
async function joinPurse(env, who, orderPurse) {
  if (!who || who.purse === orderPurse) return;
  await env.DB.batch([
    env.DB.prepare("INSERT INTO sku_links (holder_hash, purse) VALUES (?, ?) ON CONFLICT(holder_hash) DO UPDATE SET purse = excluded.purse").bind(who.purse, orderPurse),
    ...movePurse(env, who.purse, orderPurse),
    env.DB.prepare("UPDATE sku_links SET purse = ? WHERE purse = ?").bind(orderPurse, who.purse),
  ]);
  await seatSafe(() => env.DB.prepare("UPDATE sku_seats SET purse = ? WHERE purse = ? AND out_at IS NULL").bind(orderPurse, who.purse).run());
}
// sku_seats 是 0022 加的。线上忘了跑迁移时不能连找回都坏掉：设备数先不限，照常并进来
async function seatSafe(fn, fallback) {
  try { return await fn(); } catch (e) { console.error("设备记录没写上，先放行", String(e).slice(0, 120)); return fallback; }
}

// ---- 一组购买同时最多在 DEVICE_MAX 台设备上看 ----
// 一组里的设备：下单的那台（它的摘要就是组名），加上凭订单号、兑换码并进来的（sku_links）。
// 新设备并进来超过上限时，最早打开的那台退出，不用人工清。退出的设备要看，再输一次订单号或兑换码，
// 这时又会顶掉另一台。几个人轮流共用一张订单会一直互相顶掉；另外每张订单每天最多并进 SEAT_DAY 次（按订单号算，组名会变）。
// 每台设备什么时候并进来的记在 sku_seats；没有记录的老设备算最早的，下单那台按第一张订单的时间算。
// 下单那台要退出时，组名换成留下的那台设备，下单那台就只剩它自己的空组（renamePurse）。
export const DEVICE_MAX = DEVICES;
export const SEAT_DAY = 4;

async function seatsOf(env, purse) {
  const [links, seats, first] = await Promise.all([
    env.DB.prepare("SELECT holder_hash FROM sku_links WHERE purse = ? AND holder_hash <> ?").bind(purse, purse).all(),
    env.DB.prepare("SELECT holder_hash, at FROM sku_seats WHERE purse = ? AND out_at IS NULL").bind(purse).all(),
    env.DB.prepare("SELECT MIN(created_at) AS at FROM sku_orders WHERE holder_hash = ?").bind(purse).first(),
  ]);
  const at = new Map(seats.results.map((r) => [r.holder_hash, r.at]));
  const owner = { hash: purse, at: at.get(purse) || first?.at || "" };
  return [owner, ...links.results.map((r) => ({ hash: r.holder_hash, at: at.get(r.holder_hash) || "" }))];
}

async function renamePurse(env, from, to) {
  await env.DB.batch([
    ...movePurse(env, from, to),
    env.DB.prepare("DELETE FROM sku_links WHERE holder_hash = ?").bind(to),
    env.DB.prepare("UPDATE sku_links SET purse = ? WHERE purse = ?").bind(to, from),
    env.DB.prepare("UPDATE sku_seats SET purse = ? WHERE purse = ? AND out_at IS NULL").bind(to, from),
  ]);
}

// 这台设备坐进 purse 这一组；超出上限就让最早的退出。返回最后的组名（下单那台退出时会变）和退出了几台。
async function takeSeat(env, hash, purse) {
  const t = iso();
  await env.DB.prepare("INSERT INTO sku_seats (holder_hash, purse, at, out_at) VALUES (?, ?, ?, NULL) ON CONFLICT(holder_hash) DO UPDATE SET purse = excluded.purse, at = excluded.at, out_at = NULL").bind(hash, purse, t).run();
  const all = await seatsOf(env, purse);
  const out = all.filter((d) => d.hash !== hash).sort((a, b) => String(a.at).localeCompare(String(b.at))).slice(0, Math.max(0, all.length - DEVICE_MAX));
  let group = purse;
  for (const d of out) {
    if (d.hash === group) {
      const stay = all.find((x) => x.hash !== group && !out.includes(x)) || { hash };
      await renamePurse(env, group, stay.hash);
      group = stay.hash;
    } else {
      await env.DB.prepare("DELETE FROM sku_links WHERE holder_hash = ?").bind(d.hash).run();
    }
    await env.DB.prepare("INSERT INTO sku_seats (holder_hash, purse, at, out_at) VALUES (?, ?, ?, ?) ON CONFLICT(holder_hash) DO UPDATE SET purse = excluded.purse, out_at = excluded.out_at").bind(d.hash, group, d.at || t, t).run();
  }
  return { purse: group, kicked: out.length };
}

export const normSkuId = normOrderId;

export const view = (row) => {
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
  const now = Number(env.TEST_NOW_MS) || Date.now();
  if (env.PAID_PREVIEW !== "1" && !saleOpen(sku, now)) return { status: 400, error: "这一项还没有开始" };
  const second = CATALOG[sku].second ? !!(await env.DB.prepare("SELECT 1 AS n FROM sku_orders WHERE holder_hash = ? AND sku = ? AND status = 'paid' AND IFNULL(chart_key, '') <> IFNULL(?, '')").bind(who.purse, sku, chartKey || null).first()) : false;
  const owned = LADDER.includes(sku) && chartKey ? await paidSkus(env, holder, chartKey) : [];
  const fen = priceOf(sku, { nowMs: now, second, owned });
  // 家人包买的是次数，用的时候才选命盘，不绑在下单时这一张上。
  const key = SKU_PACKS[sku].slots ? null : chartKey || null;
  const hash = who.purse;
  if (await overLimit(env, "sku-order-h", who.hash, 10)) return { status: 429, error: "操作太频繁，过一会儿再试" };
  const old = await env.DB.prepare("SELECT id, sku, amount_fen, chart_key, status, claimed_at FROM sku_orders WHERE holder_hash = ? AND sku = ? AND IFNULL(chart_key, '') = IFNULL(?, '') AND status = 'pending' ORDER BY created_at DESC LIMIT 1").bind(hash, sku, key).first();
  if (old && normOrderId(old.id) && old.amount_fen === fen) return { order: view(old) };
  if (old && !old.claimed_at) await env.DB.prepare("DELETE FROM sku_orders WHERE id = ? AND claimed_at IS NULL AND status = 'pending'").bind(old.id).run();
  const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM sku_orders WHERE holder_hash = ? AND status = 'pending' AND created_at > ?").bind(hash, iso(Date.now() - DAY)).first();
  if (n >= 5) return { status: 429, error: "没付的订单太多了。先取消不要的，或等我处理" };
  const pack = SKU_PACKS[sku];
  for (let i = 0; i < 5; i++) {
    const id = await allocOrderId(env);
    if (!id) return { status: 500, error: "没生成订单号，再试一次" };
    try {
      await env.DB.prepare("INSERT INTO sku_orders (id, holder_hash, sku, amount_fen, chart_key, status, created_at) VALUES (?, ?, ?, ?, ?, 'pending', ?)").bind(id, hash, sku, fen, key, iso()).run();
      return { order: view({ id, sku, amount_fen: fen, chart_key: key, status: "pending", claimed_at: null }) };
    } catch (e) {
      if (!/UNIQUE|constraint/i.test(String(e))) throw e;
    }
  }
  return { status: 500, error: "没生成订单号，再试一次" };
}

// 同一个商品有几种价时，告诉机器人这是哪一种，核对金额时不用再算。
export function priceNote(sku, fen) {
  const p = CATALOG[sku];
  if (!p) return "";
  if (LADDER.includes(sku) && fen < p.fen) return "补差价";
  if (p.second === fen) return "第二本";
  if (p.early?.fen === fen) return "预售价";
  return "";
}

async function notify(env, row) {
  const name = SKU_PACKS[row.sku]?.name || row.sku;
  const yuan = row.amount_fen / 100;
  const note = priceNote(row.sku, row.amount_fen);
  const text = `订单号 ${row.id}，${name}${note ? `（${note}）` : ""}，¥${yuan}。\n先到支付宝核对到账和备注，再到 Telegram 里点开通。`;
  const jobs = [];
  if (env.BOT_NOTIFY_URL && env.BAZI_BOT_SECRET) {
    jobs.push(fetch(env.BOT_NOTIFY_URL, {
      method: "POST", headers: { "x-bazi-secret": env.BAZI_BOT_SECRET, "content-type": "application/json" },
      body: JSON.stringify({ orderId: row.id, email: "", credits: 0, title: name, note, fen: row.amount_fen }),
      signal: AbortSignal.timeout(8000),
    }).catch((e) => console.error("机器人通知没发出去", e)));
  }
  if (env.NOTIFY_EMAIL && env.RESEND_API_KEY && env.MAIL_FROM) {
    jobs.push(fetch("https://api.resend.com/emails", {
      method: "POST", headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from: env.MAIL_FROM, to: env.NOTIFY_EMAIL, subject: `有人付款待确认 ¥${yuan}`, text }),
      signal: AbortSignal.timeout(8000),
    }).catch((e) => console.error("付款通知没发出去", e)));
  }
  if (jobs.length) await Promise.allSettled(jobs);
}

// 付款后等核对时给的 Telegram 链接：带上订单号和签名，机器人认出是这笔订单，不用再做验证题。
// 签名用和机器人共用的 BAZI_BOT_SECRET；没设就只给普通链接。Telegram 的 start 参数最多 64 个字符。
export async function askLink(env, orderId) {
  const base = env.SUPPORT_URL || "https://t.me/LinTingMoon_bot";
  if (!env.BAZI_BOT_SECRET || !/^TM[0-9A-Z]{6,30}$/.test(orderId)) return base;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.BAZI_BOT_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`ask:${orderId}`)));
  const sig = btoa(String.fromCharCode(...mac)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "").slice(0, 16);
  return `${base}?start=o_${orderId}_${sig}`;
}

export async function claimSkuOrder(env, { id, holder }, { bg } = {}) {
  const row = await ownRow(env, id, holder);
  if (!row || row.status !== "pending") return { status: 404, error: "没有这张待付款的订单" };
  if (!row.claimed_at) {
    const now = iso();
    const r = await env.DB.prepare("UPDATE sku_orders SET claimed_at = ? WHERE id = ? AND claimed_at IS NULL AND status = 'pending'").bind(now, row.id).run();
    if (r.meta.changes) { const p = notify(env, row); if (bg) bg(p); else await p; }
  }
  return { ok: true, ask: await askLink(env, row.id) };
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

const adminView = (row) => ({ ...view(row), createdAt: row.created_at, paidAt: row.paid_at || null, claimedAt: row.claimed_at || null });

export async function pendingSkuOrders(env) {
  const { results } = await env.DB.prepare(`SELECT id, sku, amount_fen, chart_key, status, claimed_at, created_at, paid_at
    FROM sku_orders WHERE status = 'pending' AND created_at > ? ORDER BY claimed_at IS NULL, COALESCE(claimed_at, created_at) DESC LIMIT 50`).bind(iso(Date.now() - 14 * DAY)).all();
  return results.map(adminView);
}

// 这台浏览器已经开通的项目。会员不绑命盘，过期不算；其余只认这张命盘。
export async function paidSkus(env, holder, chartKey) {
  const who = await holderPurse(env, holder);
  if (!who) return [];
  const { results } = await env.DB.prepare(`SELECT id, sku, paid_at, amount_fen FROM sku_orders WHERE holder_hash = ? AND status = 'paid' AND (sku IN (${MEMBER_SQL}) OR chart_key = ?)`).bind(who.purse, chartKey || "").all();
  const mem = memberState(results);
  const skus = results.filter((r) => !MEMBER_DAYS[r.sku]).map((r) => r.sku);
  if (chartKey && await env.DB.prepare("SELECT 1 AS n FROM sku_slots WHERE holder_hash = ? AND chart_key = ?").bind(who.purse, chartKey).first()) skus.push("book");
  if (mem.until > Date.now() && mem.sku) skus.push(mem.sku);
  if (mem.until > Date.now() && mem.old) skus.push("monthOld");
  return [...new Set(skus)];
}

// 这台浏览器有没有买过这些项目里的一个。chartKeys 给出才按命盘对，不给就只认人。
export async function holderHasPaid(env, holder, skus, chartKeys) {
  const who = await holderPurse(env, holder);
  if (!who || !Array.isArray(skus) || !skus.length) return false;
  const keys = Array.isArray(chartKeys) ? chartKeys.filter((k) => typeof k === "string" && /^[0-9a-f]{64}$/.test(k)) : null;
  if (keys && !keys.length) return false;
  const once = skus.filter((s) => !MEMBER_DAYS[s]);
  const member = skus.filter((s) => MEMBER_DAYS[s]);
  if (once.length) {
    const skuMarks = once.map(() => "?").join(",");
    const keySql = keys ? ` AND chart_key IN (${keys.map(() => "?").join(",")})` : "";
    const { results } = await env.DB.prepare(`SELECT sku FROM sku_orders WHERE holder_hash = ? AND status = 'paid' AND sku IN (${skuMarks})${keySql}`).bind(who.purse, ...once, ...(keys || [])).all();
    if (results.length) return true;
  }
  if (!member.length) return false;
  const { results } = await env.DB.prepare(`SELECT sku, paid_at, amount_fen FROM sku_orders WHERE holder_hash = ? AND status = 'paid' AND sku IN (${MEMBER_SQL}) ORDER BY paid_at`).bind(who.purse).all();
  const mem = memberState(results);
  if (!(mem.until > Date.now()) || !mem.sku) return false;
  return member.includes(mem.sku);
}

// 打开页面时对一下：这台设备已经开通了什么。会员给到期时间，单次按命盘记。
export async function skuMine(env, { holder } = {}) {
  const who = await holderPurse(env, holder);
  if (!who) return { status: 400, error: "格式不对" };
  const { results } = await env.DB.prepare("SELECT id, sku, chart_key, paid_at, amount_fen FROM sku_orders WHERE holder_hash = ? AND status = 'paid' ORDER BY paid_at").bind(who.purse).all();
  const charts = {};
  const pairs = {};
  for (const row of results) {
    if (MEMBER_DAYS[row.sku] || !row.chart_key) continue;
    if (row.sku === "pair") pairs[row.chart_key] = 1;
    else charts[row.chart_key] = { ...(charts[row.chart_key] || {}), [row.sku]: 1 };
  }
  const used = await env.DB.prepare("SELECT chart_key FROM sku_slots WHERE holder_hash = ?").bind(who.purse).all();
  for (const row of used.results) charts[row.chart_key] = { ...(charts[row.chart_key] || {}), book: 1 };
  const mem = memberState(results);
  const tierName = { month: "month", yearMember: "year" };
  const tier = mem.until > Date.now() && mem.sku ? (mem.old ? "monthOld" : tierName[mem.sku] || "") : "";
  const slotsTotal = results.reduce((n, r) => n + (SKU_PACKS[r.sku]?.slots || 0), 0);
  // 这台设备因为别的设备并进来而退出了：页面上告诉一次怎么找回。自己又买了东西就不用再说
  const seat = results.length ? null : await seatSafe(() => env.DB.prepare("SELECT out_at FROM sku_seats WHERE holder_hash = ?").bind(who.hash).first(), null);
  return { mine: { memberUntil: mem.until, tier, slotsLeft: Math.max(0, slotsTotal - used.results.length), slotsTotal, charts, pairs, bookGift: bookGiftLeft(results), outAt: seat?.out_at || null } };
}

// 付了钱的年会员含本人年书一本（catalog.js 的 MEMBER_PERKS），用的时候选哪张盘。同一组购买只送一次；领到的是一张 0 元的已开通订单。
// 不按金额认：年会员改价以后，之前按原价买的照样能领
const bookGiftLeft = (rows) => rows.some((r) => r.sku === "yearMember" && r.amount_fen > 0) && !rows.some((r) => r.sku === "yearBook" && r.amount_fen === 0);
export async function spendBookGift(env, { holder, chartKey }) {
  const who = await holderPurse(env, holder);
  if (!who || !keyOk(chartKey) || !chartKey) return { status: 400, error: "格式不对" };
  if (await overLimit(env, "sku-gift", who.hash, 30)) return { status: 429, error: "操作太频繁，过一会儿再试" };
  const { results } = await env.DB.prepare("SELECT sku, chart_key, amount_fen FROM sku_orders WHERE holder_hash = ? AND status = 'paid'").bind(who.purse).all();
  if (results.some((r) => r.sku === "yearBook" && r.chart_key === chartKey)) return skuMine(env, { holder });
  if (!bookGiftLeft(results)) return { status: 402, error: "没有可以领的年书" };
  const id = await allocOrderId(env);
  if (!id) return { status: 500, error: "没生成订单号，再试一次" };
  const t = iso();
  // 条件写入：并发点两次领书时，只有第一次满足条件，不会领出两本 0 元年书
  const r = await env.DB.prepare(
    `INSERT INTO sku_orders (id, holder_hash, sku, amount_fen, chart_key, status, created_at, paid_at)
     SELECT ?1, ?2, 'yearBook', 0, ?3, 'paid', ?4, ?4
     WHERE EXISTS (SELECT 1 FROM sku_orders WHERE holder_hash = ?2 AND sku = 'yearMember' AND amount_fen > 0 AND status = 'paid')
       AND NOT EXISTS (SELECT 1 FROM sku_orders WHERE holder_hash = ?2 AND sku = 'yearBook' AND amount_fen = 0 AND status = 'paid')`,
  ).bind(id, who.purse, chartKey, t).run();
  if (r.meta.changes !== 1) return { status: 402, error: "没有可以领的年书" };
  return skuMine(env, { holder });
}

// 家人包：用一张额度，换这张盘的全部大运。不设期限，用过的一直能看，同一张不重复扣。
export async function spendSlot(env, { holder, chartKey }) {
  const who = await holderPurse(env, holder);
  if (!who || !keyOk(chartKey) || !chartKey) return { status: 400, error: "格式不对" };
  if (await overLimit(env, "sku-slot", who.hash, 30)) return { status: 429, error: "操作太频繁，过一会儿再试" };
  const bought = await env.DB.prepare("SELECT 1 AS n FROM sku_orders WHERE holder_hash = ? AND status = 'paid' AND sku = 'book' AND chart_key = ?").bind(who.purse, chartKey).first();
  const had = await env.DB.prepare("SELECT 1 AS n FROM sku_slots WHERE holder_hash = ? AND chart_key = ?").bind(who.purse, chartKey).first();
  if (bought || had) return skuMine(env, { holder });
  const { results } = await env.DB.prepare(`SELECT id, sku FROM sku_orders WHERE holder_hash = ? AND status = 'paid' AND sku IN (${FAMILY_SQL}) ORDER BY paid_at`).bind(who.purse).all();
  if (!results.length) return { status: 402, error: "还没有家人包" };
  const spent = await env.DB.prepare("SELECT order_id, COUNT(*) AS n FROM sku_slots WHERE holder_hash = ? GROUP BY order_id").bind(who.purse).all();
  const usedOf = Object.fromEntries(spent.results.map((r) => [r.order_id, r.n]));
  for (const order of results) {
    const cap = SKU_PACKS[order.sku].slots;
    if ((usedOf[order.id] || 0) >= cap) continue;
    // 条件写入：按该订单已用额度实时核对，并发点不同命盘不会超过总名额
    const r = await env.DB.prepare(
      `INSERT OR IGNORE INTO sku_slots (holder_hash, chart_key, order_id, created_at)
       SELECT ?1, ?2, ?3, ?4
       WHERE (SELECT COUNT(*) FROM sku_slots WHERE order_id = ?3) < ?5`,
    ).bind(who.purse, chartKey, order.id, iso(), cap).run();
    if (r.meta.changes === 1) return skuMine(env, { holder });
    if (await env.DB.prepare("SELECT 1 AS n FROM sku_slots WHERE holder_hash = ? AND chart_key = ?").bind(who.purse, chartKey).first()) return skuMine(env, { holder });
  }
  return { status: 402, error: "家人包用完了" };
}

// 付款时自愿留的邮箱，只用来发开通、到期和节气提醒。传空就是不要了，直接删掉。
const MAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export async function saveSkuEmail(env, { holder, email }) {
  const who = await holderPurse(env, holder);
  if (!who || typeof email !== "string") return { status: 400, error: "格式不对" };
  if (await overLimit(env, "sku-email", who.hash, 10)) return { status: 429, error: "操作太频繁，过一会儿再试" };
  const mail = email.trim().toLowerCase();
  if (!mail) {
    await env.DB.prepare("DELETE FROM sku_contacts WHERE holder_hash = ?").bind(who.purse).run();
    return { ok: true, saved: false };
  }
  if (mail.length > 120 || !MAIL_RE.test(mail)) return { status: 400, error: "邮箱格式不对" };
  const now = iso();
  await env.DB.prepare("INSERT INTO sku_contacts (holder_hash, email, created_at, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(holder_hash) DO UPDATE SET email = excluded.email, updated_at = excluded.updated_at").bind(who.purse, mail, now, now).run();
  return { ok: true, saved: true };
}

// 新用户前 7 天看完整的“今天”。第一次来的日期记在服务器上（按设备凭证的摘要），改浏览器里的日期不管用。
// 清掉浏览器数据会换一个凭证，等于一台新设备，不登录拦不住；所以每个来源每天能开始的新试用有上限，脚本没法成批地换凭证。
// 表还没建（忘了跑 0020）或数据库出错时放行：宁可多给几天，也不让“今天”整块打不开。
export const TRIAL_DAYS = 7;
const TRIAL_NEW_MAX = 20;
const bjDay = (ms) => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
export async function trialOpen(env, holder, ip) {
  if (!holderOk(holder)) return { ok: false, status: 400, error: "格式不对" };
  if (!env.DB) return { ok: true };
  const today = bjDay(Number(env.TEST_NOW_MS) || Date.now());
  try {
    const hash = await sha256(holder);
    let row = await env.DB.prepare("SELECT first_day FROM today_trials WHERE holder_hash = ?").bind(hash).first();
    if (!row) {
      if (await overLimit(env, "trial-new", ip, TRIAL_NEW_MAX, DAY)) return { ok: false, status: 429, error: "操作太频繁，过一会儿再试" };
      await env.DB.prepare("INSERT OR IGNORE INTO today_trials (holder_hash, first_day) VALUES (?, ?)").bind(hash, today).run();
      row = { first_day: today };
    }
    const gap = (Date.parse(today) - Date.parse(row.first_day)) / DAY;
    return gap >= 0 && gap < TRIAL_DAYS ? { ok: true } : { ok: false, status: 402, need: "sku", error: "还没有开通这项内容" };
  } catch (e) { console.error("试用天数没查到，先放行", String(e).slice(0, 120)); return { ok: true }; }
}

// 有新设备并进来时，给付款时留的邮箱发一封提醒。没留邮箱就不发；发不出去不影响找回。
// 用兑换码找回时不写码本身：邮件可能被别人看到，码和订单号一样能拿来找回。
async function mailJoined(env, purse, orderId, kicked) {
  const row = await env.DB.prepare("SELECT email FROM sku_contacts WHERE holder_hash = ?").bind(purse).first();
  if (!row?.email) return false;
  const text = `你好，

刚才有一台新设备找回了你在白话命书（bazi.linyii.xin）买的内容，订单号 ${orderId}。
同时最多 ${DEVICE_MAX} 台设备能看。${kicked ? "最早打开的那台已经退出，回到那台可以再用订单号或兑换码找回。" : ""}
是你本人的话，不用理会这封邮件。
不是你的话，把订单号发给我。

白话命书 · 临听月`;
  if (env.MAIL_DEV === "1") { console.log(`[本机找回提醒] ${row.email}：${orderId}`); return true; }
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST", headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from: env.MAIL_FROM, to: row.email, subject: "白话命书：有新设备找回了你的订单", text }), signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch { return false; }
}

// 人工清设备：只留下单的那一台，其余凭订单号并进来的都要重新找回。
// 设备自己会顶掉最早的那台，这个只在怀疑订单号被人拿去用时清一次。
export async function resetDevices(env, orderId) {
  const id = normSkuId(orderId);
  const row = id && await env.DB.prepare("SELECT holder_hash FROM sku_orders WHERE id = ?").bind(id).first();
  if (!row) return null;
  const t = iso();
  await seatSafe(() => env.DB.prepare("UPDATE sku_seats SET out_at = ? WHERE holder_hash IN (SELECT holder_hash FROM sku_links WHERE purse = ?)").bind(t, row.holder_hash).run());
  const r = await env.DB.prepare("DELETE FROM sku_links WHERE purse = ?").bind(row.holder_hash).run();
  return { reset: true, removed: r.meta.changes };
}

// 订单号就是换设备的收据。查得到状态；已经开通的，把这台设备认进那一组购买。
// 超过 DEVICE_MAX 台时最早打开的那台退出（takeSeat），kicked 告诉页面退出了几台。
export async function lookupSkuOrder(env, { id, holder }, { bg } = {}) {
  const oid = normSkuId(id);
  if (!oid || !holderOk(holder)) return { status: 400, error: "格式不对" };
  const row = await env.DB.prepare("SELECT id, sku, amount_fen, chart_key, holder_hash, status, claimed_at, paid_at FROM sku_orders WHERE id = ?").bind(oid).first();
  if (!row) return { status: 404, error: "没有这张订单" };
  let kicked = 0;
  if (row.status === "paid") {
    const who = await holderPurse(env, holder);
    if (who.purse !== row.holder_hash) {
      if (await overLimit(env, "seat-join", row.id, SEAT_DAY, DAY)) return { status: 409, error: `今天已经换了 ${SEAT_DAY} 次设备，明天可以再换。着急的话，把订单号发给我。` };
      await joinPurse(env, who, row.holder_hash);
      const seat = await seatSafe(() => takeSeat(env, who.hash, row.holder_hash), { purse: row.holder_hash, kicked: 0 });
      kicked = seat.kicked;
      const p = mailJoined(env, seat.purse, row.id, kicked);
      if (bg) bg(p); else await p;
    }
  }
  const mine = await skuMine(env, { holder });
  return mine.error ? mine : { order: view(row), mine: mine.mine, kicked };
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

// 开通后给机器人看的：商品名；会员另给到期时间（毫秒），续费排在后面的按排好的算。
export async function skuGrantInfo(env, orderId) {
  const id = normSkuId(orderId);
  const row = id && await env.DB.prepare("SELECT id, sku, holder_hash, status FROM sku_orders WHERE id = ?").bind(id).first();
  if (!row) return {};
  const info = { name: SKU_PACKS[row.sku]?.name || row.sku };
  if (!MEMBER_DAYS[row.sku] || row.status !== "paid") return info;
  const { results } = await env.DB.prepare(`SELECT id, sku, paid_at, amount_fen FROM sku_orders WHERE holder_hash = ? AND status = 'paid' AND sku IN (${MEMBER_SQL}) ORDER BY paid_at`).bind(row.holder_hash).all();
  let end = 0;
  for (const r of results) {
    const paid = Date.parse(r.paid_at);
    if (!Number.isFinite(paid)) continue;
    end = Math.max(end, paid) + MEMBER_DAYS[r.sku] * DAY;
    if (r.id === row.id) return { ...info, until: end };
  }
  return info;
}

// 开通后给付款时留的邮箱发一封提醒。没留邮箱就不发；发不出去不影响开通。
const bjDate = (ms) => { const d = new Date(ms + 8 * 3600e3); return `${d.getUTCFullYear()} 年 ${d.getUTCMonth() + 1} 月 ${d.getUTCDate()} 日`; };
export async function mailGranted(env, orderId, info = {}) {
  const id = normSkuId(orderId);
  const row = id && await env.DB.prepare("SELECT c.email FROM sku_orders o JOIN sku_contacts c ON c.holder_hash = o.holder_hash WHERE o.id = ? AND o.status = 'paid'").bind(id).first();
  if (!row?.email) return false;
  const name = info.name || "购买的内容";
  const until = Number.isSafeInteger(info.until) ? `，到 ${bjDate(info.until)}` : "";
  const text = `你好，

你在白话命书（bazi.linyii.xin）买的${name}已经开通${until}。订单号 ${id}。
在付款时用的设备上打开网站就能看。换了设备，在付款页用订单号找回。

白话命书 · 临听月`;
  if (env.MAIL_DEV === "1") { console.log(`[本机开通邮件] ${row.email}：${name}`); return true; }
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST", headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from: env.MAIL_FROM, to: row.email, subject: `白话命书：${name}已开通`, text }), signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) console.error("开通邮件被发信服务拒绝", res.status);
    return res.ok;
  } catch (e) { console.error("开通邮件没发出去", String(e).slice(0, 120)); return false; }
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
  if (r.meta.changes === 1) await env.DB.prepare("DELETE FROM sku_slots WHERE order_id = ?").bind(id).run();
  return r.meta.changes === 1 ? { revoked: true, sku: true } : { already: true, sku: true };
}
