// /api/account/<动作>：注册、登录、看额度、下单。具体做法都在 paid/account.js。
// 除了 me 和 grant，都要 ACCOUNT_OPEN=1 才开放；线上没开时 me 只回 open: false，页面和现在一样。

import {
  PACKS, SUPPORT_URL, normEmail, passBad, newPass, passOk, loginLocked, noteLogin, startSession, endSession, currentUser,
  sendCode, useCode, createOrder, grantOrder, accountView, sameSecret,
} from "../../../paid/account.js";
import { originOk } from "../../../server/origin.js";

const MAX_BODY = 2048;
const reply = (status, body, cookie) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...(cookie ? { "set-cookie": cookie } : {}) },
});
const isCode = (s) => typeof s === "string" && /^\d{6}$/.test(s);

async function me({ env, request }) {
  const open = env.ACCOUNT_OPEN === "1" && !!env.DB;
  const body = { open, preview: env.PAID_PREVIEW === "1", payDev: env.PAY_DEV === "1" };
  if (!open) return reply(200, { ...body, user: null });
  return reply(200, { ...body, packs: PACKS, support: SUPPORT_URL, user: await accountView(env, await currentUser(env, request)) });
}

const ACTIONS = {
  async "send-code"({ env, body }) {
    const email = normEmail(body.email);
    if (!email) return reply(400, { error: "邮箱格式不对" });
    if (!["register", "reset"].includes(body.purpose)) return reply(400, { error: "格式不对" });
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
    const user = await env.DB.prepare("SELECT * FROM users WHERE email = ?").bind(email).first();
    if (loginLocked(user)) return reply(429, { error: "试错太多次了，15 分钟后再试，或者重设密码" });
    const ok = await passOk(user, body.password.slice(0, 72));
    await noteLogin(env, user, ok);
    if (!ok) return reply(401, { error: "邮箱或密码不对" });
    return reply(200, { ok: true }, await startSession(env, request, user.id, body.remember === true));
  },
  async reset({ env, request, body }) {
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
    return reply(200, { ok: true }, await startSession(env, request, user.id, true));
  },
  async logout({ env, request }) {
    return reply(200, { ok: true }, await endSession(env, request));
  },
  async order({ env, request, body }) {
    const user = await currentUser(env, request);
    if (!user) return reply(401, { error: "先登录，才能买额度" });
    if (!Object.hasOwn(PACKS, body.pack ?? "")) return reply(400, { error: "没有这个选项" });
    const r = await createOrder(env, user.id, body.pack);
    return r.error ? reply(429, { error: r.error }) : reply(200, r);
  },
  // 只给本机：模拟“已收到钱”
  async "dev-pay"({ env, request, body }) {
    if (env.PAY_DEV !== "1") return reply(404, { error: "没有这项内容" });
    const user = await currentUser(env, request);
    const row = user && typeof body.orderId === "string" && await env.DB.prepare("SELECT id FROM orders WHERE id = ? AND user_id = ?").bind(body.orderId, user.id).first();
    if (!row) return reply(404, { error: "没有这张订单" });
    await grantOrder(env, row.id);
    return reply(200, { ok: true });
  },
};

export async function onRequest({ request, env, params }) {
  const action = params.action;
  if (request.method === "GET" && action === "me") return me({ env, request });
  if (request.method !== "POST") return reply(405, { error: "请求方式不对" });
  if (!(request.headers.get("content-type") || "").startsWith("application/json")) return reply(415, { error: "只收 JSON" });
  const text = await request.text();
  if (text.length > MAX_BODY) return reply(413, { error: "内容太长" });
  let body;
  try { body = JSON.parse(text); } catch { return reply(400, { error: "格式不对" }); }
  if (!body || typeof body !== "object") return reply(400, { error: "格式不对" });

  // 人工开通：确认收到钱后用口令调用，不走页面，所以不看来源
  if (action === "grant") {
    const token = (request.headers.get("authorization") || "").replace(/^Bearer /, "");
    if (!(await sameSecret(token, env.ADMIN_TOKEN))) return reply(403, { error: "口令不对" });
    if (typeof body.orderId !== "string") return reply(400, { error: "缺订单号" });
    return reply(200, { granted: await grantOrder(env, body.orderId) });
  }
  if (!originOk(request)) return reply(403, { error: "来源不对" });
  if (env.ACCOUNT_OPEN !== "1" || !env.DB) return reply(403, { error: "登录还没开放" });
  const run = Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : null;
  if (!run) return reply(404, { error: "没有这项内容" });
  return run({ env, request, body });
}
