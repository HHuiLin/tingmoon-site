// /api/account/<动作>：注册、登录、账号设置（paid/account.js），不登录的付款和兑换码（paid/sku-pay.js、paid/redeem.js），人工开通。
// 除了 me 和 grant，都要开放后才能用（paid/account.js 的 accountOpen）；没开时 me 只回 open: false，页面和现在一样。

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
const isCode = (s) => typeof s === "string" && /^\d{6}$/.test(s);
// 同一个来源每小时最多试几次：挡住脚本刷验证码、猜密码、批量注册
const LIMITS = { "send-code": 5, register: 10, login: 20, reset: 10, logout: 60, "change-password": 10, "change-email-code": 5, "change-email": 10, "logout-others": 20 };
const SLOW = "操作太频繁，过一会儿再试";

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
    // 同一个邮箱每天最多 5 封，不管从哪儿发起：不能拿我们的网站去轰炸别人的邮箱
    if (await overLimit(env, "mail-to", email, 5, 86400000)) return reply(429, { error: SLOW });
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
    // 先看这个邮箱是不是被试太多次：注册过没有都一样处理，所以探测不出谁注册过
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
    const p = await newPass(body.password);
    // 改了密码，其他设备上的登录一起退出
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET pass_hash = ?, pass_salt = ?, pass_iters = ?, fails = 0, locked_until = NULL WHERE id = ?").bind(p.pass_hash, p.pass_salt, p.pass_iters, user.id),
      env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(user.id),
    ]);
    await clearLoginFails(env, email);
    const notice = sendNotice(env, email, "重设了密码");
    if (bg) bg(notice); else await notice;
    return reply(200, { ok: true }, await startSession(env, request, user.id, true));
  },
  async logout({ env, request }) {
    return reply(200, { ok: true }, await endSession(env, request));
  },
  // ---- 账号设置（登录后）：改密码、改邮箱。都要再输一次现在的密码，免得别人拿着没退出的电脑改掉你的账号 ----
  async "change-password"({ env, request, body, bg }) {
    const user = await currentUser(env, request);
    if (!user) return reply(401, { error: "先登录" });
    const bad = passBad(body.password);
    if (bad) return reply(400, { error: bad });
    if (loginLocked(user)) return reply(429, { error: "试错太多次了，15 分钟后再试" });
    const ok = typeof body.old === "string" && (await passOk(user, body.old.slice(0, 72)));
    await noteLogin(env, user, ok);
    if (!ok) return reply(401, { error: "现在的密码不对" });
    const p = await newPass(body.password);
    // 改了密码，其他设备上的登录一起退出，当前设备换一个新的
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET pass_hash = ?, pass_salt = ?, pass_iters = ? WHERE id = ?").bind(p.pass_hash, p.pass_salt, p.pass_iters, user.id),
      env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(user.id),
    ]);
    await clearLoginFails(env, user.email);
    const notice = sendNotice(env, user.email, "修改了密码");
    if (bg) bg(notice); else await notice;
    return reply(200, { ok: true }, await startSession(env, request, user.id, true));
  },
  // 验证码发到“新邮箱”。新邮箱已被注册时不发信、回复一样（和注册验证码同一套规则）
  async "change-email-code"({ env, request, body }) {
    const user = await currentUser(env, request);
    if (!user) return reply(401, { error: "先登录" });
    const email = normEmail(body.email);
    if (!email) return reply(400, { error: "邮箱格式不对" });
    if (email === user.email) return reply(400, { error: "这就是现在的邮箱" });
    if (loginLocked(user)) return reply(429, { error: "试错太多次了，15 分钟后再试" });
    const ok = typeof body.password === "string" && (await passOk(user, body.password.slice(0, 72)));
    await noteLogin(env, user, ok);
    if (!ok) return reply(401, { error: "密码不对" });
    if (await overLimit(env, "mail-to", email, 5, 86400000)) return reply(429, { error: SLOW });
    const bad = await sendCode(env, email, "email");
    return bad ? reply(429, { error: bad }) : reply(200, { ok: true });
  },
  async "change-email"({ env, request, body, bg }) {
    const user = await currentUser(env, request);
    if (!user) return reply(401, { error: "先登录" });
    const email = normEmail(body.email);
    if (!email) return reply(400, { error: "邮箱格式不对" });
    if (!isCode(body.code)) return reply(400, { error: "验证码是 6 位数字" });
    if (loginLocked(user)) return reply(429, { error: "试错太多次了，15 分钟后再试" });
    const ok = typeof body.password === "string" && (await passOk(user, body.password.slice(0, 72)));
    await noteLogin(env, user, ok);
    if (!ok) return reply(401, { error: "密码不对" });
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

// 所有回复都带上跨站头；主站页面（linyii.xin）靠它调账号接口
export const onRequest = (ctx) => withCors(ctx.request, ctx.env, corsHeaders, () => handle(ctx));

async function handle(ctx) {
  const { request, env, params } = ctx;
  const action = params.action;
  if (request.method === "GET" && action === "me") return me({ env, request });
  if (request.method !== "POST") return reply(405, { error: "请求方式不对" });
  const { body, err } = await readJson(request, { max: MAX_BODY });
  if (err) return err;

  // 兑换码的后台（tools/codes.mjs）：生成、查、作废、对账。凭开通用的同一个口令
  if (action === "code-make" || action === "code-find" || action === "code-void" || action === "code-stats") {
    const token = (request.headers.get("authorization") || "").replace(/^Bearer /, "");
    if (!env.DB) return reply(403, { error: "口令不对" });
    if (await overLimit(env, "admin", clientIp(request), 120)) return reply(429, { error: SLOW });
    if (!(await sameSecret(token, env.ADMIN_TOKEN))) return reply(403, { error: "口令不对" });
    if (action === "code-find") {
      const found = await findCode(env, body.code);
      return found ? reply(200, { code: found }) : reply(404, { error: "没有这个兑换码" });
    }
    const r = action === "code-make" ? await makeCodes(env, body) : action === "code-void" ? await voidCodes(env, body) : await codeStats(env);
    return r.error ? reply(r.status || 400, { error: r.error }) : reply(200, r);
  }
  // 人工开通（admin.html 或命令行）：凭口令，所以不看来源
  if (action === "grant" || action === "revoke" || action === "admin-orders" || action === "admin-order" || action === "reset-devices") {
    const token = (request.headers.get("authorization") || "").replace(/^Bearer /, "");
    if (!env.DB) return reply(403, { error: "口令不对" });
    if (await overLimit(env, "admin", clientIp(request), 120)) return reply(429, { error: SLOW });
    if (!(await sameSecret(token, env.ADMIN_TOKEN))) return reply(403, { error: "口令不对" });
    if (action === "admin-orders") {
      const orders = await pendingSkuOrders(env);
      // guard：线上有没有设 ORIGIN_SECRET。没设时访客能伪造来源 IP，限流不起作用，核对订单时顺便看一眼
      return reply(200, { orders, guard: !!env.ORIGIN_SECRET });
    }
    const id = normSkuId(body.orderId);
    if (action === "admin-order") return reply(200, { order: (id && await findSkuOrder(env, id)) || null });
    if (!body.orderId) return reply(400, { error: "缺订单号" });
    if (!id) return reply(404, { error: "没有这张订单" });
    if (action === "reset-devices") {
      const r = await resetDevices(env, id);
      return r ? reply(200, r) : reply(404, { error: "没有这张订单" });
    }
    if (!(await findSkuOrder(env, id))) return reply(404, { error: "没有这张订单" });
    if (action === "revoke") {
      const r = await closeSkuOrder(env, id);
      return r ? reply(200, r) : reply(404, { error: "没有这张订单" });
    }
    const granted = await grantSkuOrder(env, id);
    const info = await skuGrantInfo(env, id);
    // 邮件放到回复之后发，机器人那边的按钮不用多等
    if (granted) { const mail = mailGranted(env, id, info); if (ctx.waitUntil) ctx.waitUntil(mail); else await mail; }
    return reply(200, { granted, ...info });
  }
  if (action === "sku-order" || action === "sku-paid" || action === "sku-cancel" || action === "sku-status" || action === "sku-lookup" || action === "sku-mine" || action === "sku-slot" || action === "sku-gift" || action === "sku-email" || action === "sku-redeem") {
    if (!originOkFor(request, env)) return reply(403, { error: "来源不对" });
    if (!env.DB) return reply(503, { error: "暂时下不了单" });
    // 等核对的网页会一直查 sku-status；同一个 IP 后面常有很多人（手机网络），所以给得宽
    // 兑换每次要问两回（先看是什么，再确认）；校验位挡住了打错的码，猜中一个码要试上亿次，30 次足够防猜
    const room = action === "sku-lookup" || action === "sku-redeem" ? 30 : action === "sku-status" ? 600 : action === "sku-mine" ? 120 : 20;
    if (await overLimit(env, action, clientIp(request) || "local", room)) return reply(429, { error: SLOW });
    const bg = ctx.waitUntil ? (p) => ctx.waitUntil(p) : null;
    const run = action === "sku-order" ? createSkuOrder : action === "sku-paid" ? claimSkuOrder : action === "sku-cancel" ? cancelSkuOrder : action === "sku-lookup" ? lookupSkuOrder : action === "sku-mine" ? skuMine : action === "sku-slot" ? spendSlot : action === "sku-gift" ? spendBookGift : action === "sku-email" ? saveSkuEmail : action === "sku-redeem" ? redeemCode : skuStatus;
    const r = await run(env, body, { bg });
    if (r.order?.claimedAt && r.order.status === "pending" && action !== "sku-lookup") r.order.ask = await askLink(env, r.order.id);
    return r.error ? reply(r.status || 400, { error: r.error }) : reply(200, r);
  }
  if (!originOkFor(request, env)) return reply(403, { error: "来源不对" });
  if (!accountOpen(env)) return reply(403, { error: "登录还没开放" });
  const run = Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : null;
  if (!run) return reply(404, { error: "没有这项内容" });
  if (await overLimit(env, action, clientIp(request), LIMITS[action] || 30)) return reply(429, { error: SLOW });
  const bg = ctx.waitUntil ? (p) => ctx.waitUntil(p) : null;
  return run({ env, request, body, bg });
}
