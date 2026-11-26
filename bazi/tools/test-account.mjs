import { ok, log, done, testDb, codes, clearCodes, notices, CHART } from "./test-kit.mjs";
import { onRequest } from "../functions/api/account/[action].js";
import { ORDER_RE, randomOrderId } from "../paid/order-id.js";
import { onRequestPost as contentPost } from "../functions/api/content/[module].js";

const { mf, DB } = await testDb();
const env = { DB, ACCOUNT_OPEN: "1", MAIL_DEV: "1", ADMIN_TOKEN: "test-admin" };

const BASE = "http://localhost:8799";
const hit = async (action, body, cookie, e = env, headers = {}) => {
  const init = body === undefined ? {} : { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } };
  init.headers = { ...init.headers, ...headers, ...(cookie ? { cookie } : {}) };
  const r = await onRequest({ request: new Request(`${BASE}/api/account/${action}`, init), env: e, params: { action } });
  return { status: r.status, json: await r.json(), cookie: (r.headers.get("set-cookie") || "").split(";")[0] };
};
const read = async (module, extra, cookie, e = env) => {
  const r = await contentPost({ request: new Request(`${BASE}/api/content/${module}`, { method: "POST", body: JSON.stringify({ ...CHART, ...extra }), headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) } }), env: e, params: { module } });
  return { status: r.status, json: await r.json() };
};

const email = "someone@example.test", pass = "test-pass-1234";

const closed = await hit("me", undefined, null, { DB });
ok("没开开关时 me 返回 open: false", closed.json.open === false);
ok("没开开关时不能注册", (await hit("send-code", { email, purpose: "register" }, null, { DB })).status === 403);
ok("没开开关时完整版要按项目开通", (await read("themes", {}, null, { DB })).json.need === "sku");
ok("没开开关时没有选难事这项", (await read("scene", { scene: "x" }, null, { DB })).status === 404);

ok("没有选难事这项内容", (await read("scene", { scene: "x" })).status === 404);
await hit("send-code", { email, purpose: "register" });
ok("发出了验证码", codes.length === 1);
const wrong = codes[0] === "000000" ? "111111" : "000000";
ok("验证码错了不能注册", (await hit("register", { email, code: wrong, password: pass, agree: true })).status === 400);
ok("不同意不能注册", (await hit("register", { email, code: codes[0], password: pass })).status === 400);
ok("密码太短不能注册", (await hit("register", { email, code: codes[0], password: "short", agree: true })).status === 400);
const reg = await hit("register", { email, code: codes[0], password: pass, agree: true });
ok("注册成功并登录", reg.status === 200 && reg.cookie.startsWith("tm_session="));
ok("验证码不能用第二次", (await hit("register", { email: email, code: codes[0], password: pass, agree: true })).status === 400);
const c = reg.cookie;
const me = await hit("me", undefined, c);
ok("me 认出这个人，只回邮箱", me.json.user?.email === email && Object.keys(me.json.user).join() === "email" && !("packs" in me.json) && !("costs" in me.json));
ok("注册过的邮箱再发验证码不发信，回复一样", (await DB.prepare("DELETE FROM email_codes").run(), clearCodes(), await hit("send-code", { email, purpose: "register" })).status === 200 && codes.length === 0);

ok("旧的次数、积分、会员已删：看完整版不看登录，没开通回 need: sku", (await read("themes", {}, c)).json.need === "sku" && (await read("themes", { spend: true }, c)).json.need === "sku");
for (const action of ["order", "order-paid", "order-cancel", "invite-redeem", "dev-pay"]) ok(`旧接口 ${action} 已删除`, (await hit(action, {}, c)).status === 404);

ok("退出成功", (await hit("logout", {}, c)).status === 200);
ok("退出后旧令牌失效", (await hit("me", undefined, c)).json.user === null);
for (let i = 0; i < 4; i++) ok(`第 ${i + 1} 次密码错不能登录`, (await hit("login", { email, password: "wrong-password" })).status === 401);
ok("没注册的邮箱提示一样", (await hit("login", { email: "nobody@example.test", password: "wrong-password" })).json.error === "邮箱或密码不对");
const c2 = (await hit("login", { email, password: pass, remember: true })).cookie;
ok("密码对能登录，且清零前面的失败次数", (await hit("me", undefined, c2)).json.user?.email === email && (await hit("login", { email, password: "wrong-password" })).status === 401);
for (let i = 0; i < 4; i++) await hit("login", { email, password: "wrong-password" });
ok("连错 5 次锁定，对的密码也进不去", (await hit("login", { email, password: pass })).status === 429);
clearCodes();
await hit("send-code", { email, purpose: "reset" });
const r2 = await hit("reset", { email, code: codes[0], password: "new-pass-5678" });
ok("重设密码成功", r2.status === 200);
ok("重设后其他设备退出", (await hit("me", undefined, c2)).json.user === null);
ok("新密码能登录", (await hit("login", { email, password: "new-pass-5678" })).status === 200);

const adminHit = (action, body, token = "test-admin") => hit(action, body, null, env, { authorization: `Bearer ${token}` });
const drawn = new Set(Array.from({ length: 5000 }, () => randomOrderId()));
ok("连抽 5000 个订单号不重复，格式都对", drawn.size === 5000 && [...drawn].every((id) => ORDER_RE.test(id)));
ok("开通页要口令", (await adminHit("admin-orders", {}, "nope")).status === 403);
ok("没有的订单号查不到", (await adminHit("admin-order", { orderId: "TM000000000" })).json.order === null);
ok("开通页只列不登录付款的订单", Array.isArray((await adminHit("admin-orders", {})).json.orders));

ok("开了开关但没配发信时不算开放，免得所有人都收不到验证码", (await hit("me", undefined, null, { DB, ACCOUNT_OPEN: "1" })).json.open === false);
ok("配好发信才算开放", (await hit("me", undefined, null, { DB, ACCOUNT_OPEN: "1", RESEND_API_KEY: "x", MAIL_FROM: "a@b.test" })).json.open === true);
ok("没配发信时也没有选难事这项", (await read("scene", { scene: "x" }, null, { DB, ACCOUNT_OPEN: "1" })).status === 404);

{
  await DB.prepare("DELETE FROM email_codes").run(); clearCodes();
  const e1 = "set1@example.test", e2 = "set2@example.test", p1 = "old-pass-1234", p2 = "new-pass-5678";
  const mk = async (em) => {
    await hit("send-code", { email: em, purpose: "register" });
    const code = codes.pop();
    return (await hit("register", { email: em, code, password: p1, agree: true })).cookie;
  };
  const a = await mk(e1), a2 = (await hit("login", { email: e1, password: p1 })).cookie;
  await mk("other@example.test");
  ok("没登录不能改密码", (await hit("change-password", { old: p1, password: p2 })).status === 401);
  ok("旧密码不对不能改", (await hit("change-password", { old: "wrong-pass-0000", password: p2 }, a)).status === 401);
  ok("新密码太短不能改", (await hit("change-password", { old: p1, password: "short" }, a)).status === 400);
  const cp = await hit("change-password", { old: p1, password: p2 }, a);
  ok("改密码成功并换了新凭证", cp.status === 200 && cp.cookie.startsWith("tm_session=") && cp.cookie !== a);
  ok("其他设备的登录失效", (await hit("me", undefined, a2)).json.user === null);
  ok("新凭证有效", (await hit("me", undefined, cp.cookie)).json.user?.email === e1);
  ok("旧密码不能再登录、新密码可以", (await hit("login", { email: e1, password: p1 })).status === 401 && (await hit("login", { email: e1, password: p2 })).status === 200);
  const c1 = cp.cookie;
  ok("没登录不能改邮箱", (await hit("change-email-code", { email: e2, password: p2 })).status === 401);
  ok("改邮箱发码要密码", (await hit("change-email-code", { email: e2, password: "wrong-pass-0000" }, c1)).status === 401);
  ok("改成现在的邮箱会被拒", (await hit("change-email-code", { email: e1, password: p2 }, c1)).status === 400);
  clearCodes();
  ok("发码成功", (await hit("change-email-code", { email: e2, password: p2 }, c1)).status === 200 && codes.length === 1);
  ok("验证码错了不能改", (await hit("change-email", { email: e2, code: codes[0] === "000000" ? "111111" : "000000", password: p2 }, c1)).status === 400);
  ok("密码错了不能改", (await hit("change-email", { email: e2, code: codes[0], password: "wrong-pass-0000" }, c1)).status === 401);
  const ce = await hit("change-email", { email: e2, code: codes[0], password: p2 }, c1);
  ok("改邮箱成功", ce.status === 200 && (await hit("me", undefined, c1)).json.user.email === e2);
  ok("用新邮箱能登录、旧邮箱不能", (await hit("login", { email: e2, password: p2 })).status === 200 && (await hit("login", { email: e1, password: p2 })).status === 401);
  ok("改成别人已注册的邮箱：不发信，回复一样", (clearCodes(), await hit("change-email-code", { email: "other@example.test", password: p2 }, c1)).status === 200 && codes.length === 0);
}

{
  await DB.prepare("DELETE FROM email_codes").run(); clearCodes();
  notices.length = 0;
  const reg = "enum1@example.test", ghost = "ghost1@example.test", pw = "enum-pass-1234";
  await hit("send-code", { email: reg, purpose: "register" });
  ok("注册成功", (await hit("register", { email: reg, code: codes.pop(), password: pw, agree: true })).status === 200);
  const seq = async (em) => { const r = []; for (let i = 0; i < 7; i++) r.push((await hit("login", { email: em, password: "wrong-pass-" + i })).status); return r.join(","); };
  const a = await seq(reg), b = await seq(ghost);
  ok("注册过和没注册过的邮箱，连错 7 次的表现完全一样（探测不出来）", a === b && a === "401,401,401,401,401,429,429");
  ok("被试太多次时，即使密码对也先不让登录", (await hit("login", { email: reg, password: pw })).status === 429);
  await hit("send-code", { email: reg, purpose: "reset" });
  ok("重设密码后解除，立刻能登录", (await hit("reset", { email: reg, code: codes.pop(), password: pw + "x" })).status === 200 && (await hit("login", { email: reg, password: pw + "x" })).status === 200);
  ok("重设密码给邮箱发了提醒", notices.some((n) => n.includes(reg) && n.includes("重设了密码")));
  const d1 = (await hit("login", { email: reg, password: pw + "x" })).cookie, d2 = (await hit("login", { email: reg, password: pw + "x" })).cookie;
  ok("没登录不能退出其他设备", (await hit("logout-others", {})).status === 401);
  const lo = await hit("logout-others", {}, d1);
  ok("退出其他设备：踢掉别的，留下当前", lo.status === 200 && lo.json.count >= 1 && (await hit("me", undefined, d1)).json.user !== null && (await hit("me", undefined, d2)).json.user === null);
  const cp = await hit("change-password", { old: pw + "x", password: pw + "y" }, d1);
  ok("改密码给邮箱发了提醒", cp.status === 200 && notices.some((n) => n.includes("修改了密码")));
  const NEW = "enum1new@example.test";
  ok("新邮箱先收到一张注册验证码", (await hit("send-code", { email: NEW, purpose: "register" })).status === 200 && codes.length > 0);
  const regCode = codes.pop();
  ok("改邮箱的验证码和注册码各算各的：一分钟内仍能发改邮箱的验证码", (await hit("change-email-code", { email: NEW, password: pw + "y" }, cp.cookie)).status === 200 && codes.length > 0);
  const mailCode = codes.pop();
  ok("注册验证码不能拿来改邮箱", regCode === mailCode || (await hit("change-email", { email: NEW, code: regCode, password: pw + "y" }, cp.cookie)).status === 400);
  ok("改邮箱的验证码不能拿来注册", regCode === mailCode || (await hit("register", { email: NEW, code: mailCode, password: "other-pass-1234", agree: true })).status === 400);
  ok("改邮箱成功，新邮箱能登录", (await hit("change-email", { email: NEW, code: mailCode, password: pw + "y" }, cp.cookie)).status === 200
    && (await hit("login", { email: NEW, password: pw + "y" })).status === 200);
  ok("改邮箱给旧邮箱发了提醒，且新邮箱只露一部分", notices.some((n) => n.startsWith(`[本机通知] ${reg}`) && n.includes("en***@example.test")) && !notices.some((n) => n.includes("enum1new@")));
}

{
  const { passOk, sendCode } = await import("../paid/account.js");
  const subtle = globalThis.crypto.subtle;
  const realDerive = subtle.deriveBits;
  let runs = 0;
  subtle.deriveBits = function (...args) { runs++; return realDerive.apply(this, args); };
  const missing = await passOk(null, "whatever-pass-1");
  delete subtle.deriveBits;
  ok("邮箱不存在时也算一遍密码摘要，响应快慢看不出谁注册过", missing === false && runs === 1);
  const realFetch = globalThis.fetch;
  const mails = [];
  globalThis.fetch = async (url, init) => { mails.push(JSON.parse(init.body)); return new Response('{"id":"x"}', { status: 200 }); };
  const err = await sendCode({ DB, RESEND_API_KEY: "k", MAIL_FROM: "白话命书 <a@b.test>" }, "subject-check@example.test", "register");
  globalThis.fetch = realFetch;
  ok("验证码邮件的主题带网站名，不只是一串数字", err === null && /^白话命书验证码：\d{6}$/.test(mails[0]?.subject || ""));
}

await done(mf);
