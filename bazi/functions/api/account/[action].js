import {
  SUPPORT_URL, accountOpen, normEmail, passBad, newPass, passOk, loginLocked, noteLogin, loginBlocked, noteLoginFail, clearLoginFails, sendNotice, endOtherSessions, startSession, endSession, currentUser,
  sendCode, useCode, clientIp, overLimit, accountView, sameSecret,
} from "../../../paid/account.js";
import { createSkuOrder, claimSkuOrder, cancelSkuOrder, skuStatus, pendingSkuOrders, findSkuOrder, grantSkuOrder, closeSkuOrder, normSkuId, lookupSkuOrder, skuMine, spendSlot, spendBookGift, saveSkuEmail, skuGrantInfo, mailGranted, askLink, resetDevices } from "../../../paid/sku-pay.js";
import { redeemCode, makeCodes, findCode, voidCodes, codeStats } from "../../../paid/redeem.js";
import { originOkFor, corsHeaders } from "../../../server/origin.js";
import { reply as send, readJson, withCors } from "../../../server/http.js";

const MAX_BODY = 2048;
const reply = (status, body, cookie) => send(status, body, cookie ? { "set-cookie": cookie } : undefined);
const outcome = (r) => (r.error ? reply(r.status || 400, { error: r.error }) : reply(200, r));
const noOrder = () => reply(404, { error: "没有这张订单" });
const isCode = (s) => typeof s === "string" && /^\d{6}$/.test(s);
const HOURLY_LIMITS_PER_IP = { "send-code": 5, register: 10, login: 20, reset: 10, logout: 60, "change-password": 10, "change-email-code": 5, "change-email": 10, "logout-others": 20 };
const SLOW = "操作太频繁，过一会儿再试";

const mailToFull = (env, email) => overLimit(env, "mail-to", email, 5, 86400000);

async function replacePassword(env, user, password, { unlock }) {
  const p = await newPass(password);
  const clearFails = unlock ? ", fails = 0, locked_until = NULL" : "";
  await env.DB.batch([
    env.DB.prepare(`UPDATE users SET pass_hash = ?, pass_salt = ?, pass_iters = ?${clearFails} WHERE id = ?`).bind(p.pass_hash, p.pass_salt, p.pass_iters, user.id),
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(user.id),
  ]);
}

async function recheckPassword(env, user, given, wrongText) {
  if (loginLocked(user)) return reply(429, { error: "试错太多次了，15 分钟后再试" });
  const ok = typeof given === "string" && (await passOk(user, given.slice(0, 72)));
  await noteLogin(env, user, ok);
  return ok ? null : reply(401, { error: wrongText });
}

async function me({ env, request }) {
  const open = accountOpen(env);
  const body = { open, preview: env.PAID_PREVIEW === "1" };
  if (!open) return reply(200, { ...body, user: null });
  return reply(200, { ...body, support: env.SUPPORT_URL || SUPPORT_URL, supportWechat: env.SUPPORT_WECHAT || null, supportEmail: env.SUPPORT_EMAIL || null, payQr: env.ALIPAY_QR || null, user: accountView(await currentUser(env, request)) });
}

const ACTIONS = {
  async "send-code"({ env, body }) {
    const email = normEmail(body.email);
    if (!email) return reply(400, { error: "邮箱格式不对" });
    if (!["register", "reset"].includes(body.purpose)) return reply(400, { error: "格式不对" });
    if (await mailToFull(env, email)) return reply(429, { error: SLOW });
    const bad = await sendCode(env, email, body.purpose);
    return bad ? reply(429, { error: bad }) : reply(200, { ok: true });
  },
  async register({ env, request, body }) {
    const email = normEmail(body.email);
    if (!email) return reply(400, { error: "邮箱格式不对" });
    if (!isCode(body.code)) return reply(400, { error: "验证码是 6 位数字" });
    const bad = passBad(body.password);
    if (bad) return reply(400, { error: bad });
    if (body.agree !== true) return reply(400, { error: "先勾选同意，才能注册" });
    if (!(await useCode(env, email, "register", body.code))) return reply(400, { error: "验证码不对或已过期，重新发一个试试" });
    const p = await newPass(body.password), id = crypto.randomUUID();
    const r = await env.DB.prepare("INSERT OR IGNORE INTO users (id, email, pass_hash, pass_salt, pass_iters, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(id, email, p.pass_hash, p.pass_salt, p.pass_iters, new Date().toISOString()).run();
    if (!r.meta.changes) return reply(409, { error: "这个邮箱已经注册过，直接登录就好" });
    return reply(200, { ok: true }, await startSession(env, request, id, true));
  },
  async login({ env, request, body }) {
    const email = normEmail(body.email);
    if (!email || typeof body.password !== "string") return reply(400, { error: "邮箱或密码不对" });
    if (await loginBlocked(env, email)) return reply(429, { error: "试错太多次了，15 分钟后再试，或者重设密码" });
    const user = await env.DB.prepare("SELECT * FROM users WHERE email = ?").bind(email).first();
    const ok = await passOk(user, body.password.slice(0, 72));
    if (!ok) { await noteLoginFail(env, email); return reply(401, { error: "邮箱或密码不对" }); }
    await clearLoginFails(env, email);
    return reply(200, { ok: true }, await startSession(env, request, user.id, body.remember === true));
  },
  async reset({ env, request, body, bg }) {
    const email = normEmail(body.email);
    if (!email) return reply(400, { error: "邮箱格式不对" });
    if (!isCode(body.code)) return reply(400, { error: "验证码是 6 位数字" });
    const bad = passBad(body.password);
    if (bad) return reply(400, { error: bad });
    if (!(await useCode(env, email, "reset", body.code))) return reply(400, { error: "验证码不对或已过期，重新发一个试试" });
    const user = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
    if (!user) return reply(400, { error: "验证码不对或已过期，重新发一个试试" });
    await replacePassword(env, user, body.password, { unlock: true });
    await clearLoginFails(env, email);
    const notice = sendNotice(env, email, "重设了密码");
    if (bg) bg(notice); else await notice;
    return reply(200, { ok: true }, await startSession(env, request, user.id, true));
  },
  async logout({ env, request }) {
    return reply(200, { ok: true }, await endSession(env, request));
  },
  async "change-password"({ env, request, body, bg }) {
    const user = await currentUser(env, request);
    if (!user) return reply(401, { error: "先登录" });
    const bad = passBad(body.password);
    if (bad) return reply(400, { error: bad });
    const denied = await recheckPassword(env, user, body.old, "现在的密码不对");
    if (denied) return denied;
    await replacePassword(env, user, body.password, { unlock: false });
    await clearLoginFails(env, user.email);
    const notice = sendNotice(env, user.email, "修改了密码");
    if (bg) bg(notice); else await notice;
    return reply(200, { ok: true }, await startSession(env, request, user.id, true));
  },
  async "change-email-code"({ env, request, body }) {
    const user = await currentUser(env, request);
    if (!user) return reply(401, { error: "先登录" });
    const email = normEmail(body.email);
    if (!email) return reply(400, { error: "邮箱格式不对" });
    if (email === user.email) return reply(400, { error: "这就是现在的邮箱" });
    const denied = await recheckPassword(env, user, body.password, "密码不对");
    if (denied) return denied;
    if (await mailToFull(env, email)) return reply(429, { error: SLOW });
    const bad = await sendCode(env, email, "email");
    return bad ? reply(429, { error: bad }) : reply(200, { ok: true });
  },
  async "change-email"({ env, request, body, bg }) {
    const user = await currentUser(env, request);
    if (!user) return reply(401, { error: "先登录" });
    const email = normEmail(body.email);
    if (!email) return reply(400, { error: "邮箱格式不对" });
    if (!isCode(body.code)) return reply(400, { error: "验证码是 6 位数字" });
    const denied = await recheckPassword(env, user, body.password, "密码不对");
    if (denied) return denied;
    if (!(await useCode(env, email, "email", body.code))) return reply(400, { error: "验证码不对或已过期，重新发一个试试" });
    try { await env.DB.prepare("UPDATE users SET email = ? WHERE id = ?").bind(email, user.id).run(); }
    catch { return reply(409, { error: "这个邮箱已经被注册过了" }); }
    const notice = sendNotice(env, user.email, `把登录邮箱改成了 ${email.replace(/^(.{2}).*(@.*)$/, "$1***$2")}`);
    if (bg) bg(notice); else await notice;
    return reply(200, { ok: true, email });
  },
  async "logout-others"({ env, request }) {
    const user = await currentUser(env, request);
    if (!user) return reply(401, { error: "先登录" });
    return reply(200, { ok: true, count: await endOtherSessions(env, request, user.id) });
  },
};

const CODE_ADMIN = {
  async "code-make"({ env, body }) { return outcome(await makeCodes(env, body)); },
  async "code-find"({ env, body }) {
    const found = await findCode(env, body.code);
    return found ? reply(200, { code: found }) : reply(404, { error: "没有这个兑换码" });
  },
  async "code-void"({ env, body }) { return outcome(await voidCodes(env, body)); },
  async "code-stats"({ env }) { return outcome(await codeStats(env)); },
};

function orderIdOf(body) {
  if (!body.orderId) return { err: reply(400, { error: "缺订单号" }) };
  const id = normSkuId(body.orderId);
  return id ? { id } : { err: noOrder() };
}

const ORDER_ADMIN = {
  async "admin-orders"({ env }) {
    const orders = await pendingSkuOrders(env);
    return reply(200, { orders, guard: !!env.ORIGIN_SECRET });
  },
  async "admin-order"({ env, body }) {
    const id = normSkuId(body.orderId);
    return reply(200, { order: (id && await findSkuOrder(env, id)) || null });
  },
  async "reset-devices"({ env, body }) {
    const { id, err } = orderIdOf(body);
    if (err) return err;
    const r = await resetDevices(env, id);
    return r ? reply(200, r) : noOrder();
  },
  async revoke({ env, body }) {
    const { id, err } = orderIdOf(body);
    if (err) return err;
    if (!(await findSkuOrder(env, id))) return noOrder();
    const r = await closeSkuOrder(env, id);
    return r ? reply(200, r) : noOrder();
  },
  async grant({ env, body, bg }) {
    const { id, err } = orderIdOf(body);
    if (err) return err;
    if (!(await findSkuOrder(env, id))) return noOrder();
    const granted = await grantSkuOrder(env, id);
    const info = await skuGrantInfo(env, id);
    if (granted) { const mail = mailGranted(env, id, info); if (bg) bg(mail); else await mail; }
    return reply(200, { granted, ...info });
  },
};

async function adminDenied(request, env) {
  const token = (request.headers.get("authorization") || "").replace(/^Bearer /, "");
  if (!env.DB) return reply(403, { error: "口令不对" });
  if (await overLimit(env, "admin", clientIp(request), 120)) return reply(429, { error: SLOW });
  if (!(await sameSecret(token, env.ADMIN_TOKEN))) return reply(403, { error: "口令不对" });
  return null;
}

export const onRequest = (ctx) => withCors(ctx.request, ctx.env, corsHeaders, () => handle(ctx));

async function handle(ctx) {
  const { request, env, params } = ctx;
  const action = params.action;
  const bg = ctx.waitUntil ? (p) => ctx.waitUntil(p) : null;
  if (request.method === "GET" && action === "me") return me({ env, request });
  if (request.method !== "POST") return reply(405, { error: "请求方式不对" });
  const { body, err } = await readJson(request, { max: MAX_BODY });
  if (err) return err;

  const admin = Object.hasOwn(CODE_ADMIN, action) ? CODE_ADMIN[action] : Object.hasOwn(ORDER_ADMIN, action) ? ORDER_ADMIN[action] : null;
  if (admin) return (await adminDenied(request, env)) || admin({ env, body, bg });
  if (action === "sku-order" || action === "sku-paid" || action === "sku-cancel" || action === "sku-status" || action === "sku-lookup" || action === "sku-mine" || action === "sku-slot" || action === "sku-gift" || action === "sku-email" || action === "sku-redeem") {
    if (!originOkFor(request, env)) return reply(403, { error: "来源不对" });
    if (!env.DB) return reply(503, { error: "暂时下不了单" });
    const room = action === "sku-lookup" || action === "sku-redeem" ? 30 : action === "sku-status" ? 600 : action === "sku-mine" ? 120 : 20;
    if (await overLimit(env, action, clientIp(request) || "local", room)) return reply(429, { error: SLOW });
    const run = action === "sku-order" ? createSkuOrder : action === "sku-paid" ? claimSkuOrder : action === "sku-cancel" ? cancelSkuOrder : action === "sku-lookup" ? lookupSkuOrder : action === "sku-mine" ? skuMine : action === "sku-slot" ? spendSlot : action === "sku-gift" ? spendBookGift : action === "sku-email" ? saveSkuEmail : action === "sku-redeem" ? redeemCode : skuStatus;
    const r = await run(env, body, { bg });
    if (r.order?.claimedAt && r.order.status === "pending" && action !== "sku-lookup") r.order.ask = await askLink(env, r.order.id);
    return outcome(r);
  }
  if (!originOkFor(request, env)) return reply(403, { error: "来源不对" });
  if (!accountOpen(env)) return reply(403, { error: "登录还没开放" });
  const run = Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : null;
  if (!run) return reply(404, { error: "没有这项内容" });
  if (await overLimit(env, action, clientIp(request), HOURLY_LIMITS_PER_IP[action] || 30)) return reply(429, { error: SLOW });
  return run({ env, request, body, bg });
}
