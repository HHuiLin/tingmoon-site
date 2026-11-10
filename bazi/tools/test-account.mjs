// 测账号和额度：注册、登录、锁定、解锁扣费、重复扣费、人工开通。用 Miniflare 的内存 D1，不碰本地数据。
// 用法：node tools/test-account.mjs（在 tools/ 能找到 miniflare 的地方跑）

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Miniflare } from "miniflare";
import { onRequest } from "../functions/api/account/[action].js";
import { createOrder } from "../paid/account.js";
import { onRequestPost as contentPost } from "../functions/api/content/[module].js";

const root = fileURLToPath(new URL("..", import.meta.url));
const mf = new Miniflare({ modules: true, script: "export default { fetch() { return new Response('') } }", d1Databases: ["DB"] });
const DB = await mf.getD1Database("DB");
for (const stmt of readdirSync(join(root, "migrations")).filter((f) => f.endsWith(".sql")).sort()
  .flatMap((f) => readFileSync(join(root, "migrations", f), "utf8").replace(/--.*$/gm, "").split(";")).map((s) => s.trim()).filter(Boolean)) {
  await DB.prepare(stmt).run();
}
const env = { DB, ACCOUNT_OPEN: "1", MAIL_DEV: "1", ADMIN_TOKEN: "test-admin", LEGACY_PACKS: "1" };

let codes = [];
const log = console.log;
console.log = (...a) => { const m = String(a[0]).match(/本机验证码.*?(\d{6})$/); if (m) codes.push(m[1]); else log(...a); };

let failed = 0;
const ok = (name, cond) => { log(`${cond ? "通过" : "失败"}  ${name}`); if (!cond) failed++; };
const BASE = "http://localhost:8799";
const hit = async (action, body, cookie, e = env, headers = {}) => {
  const init = body === undefined ? {} : { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } };
  init.headers = { ...init.headers, ...headers, ...(cookie ? { cookie } : {}) };
  const r = await onRequest({ request: new Request(`${BASE}/api/account/${action}`, init), env: e, params: { action } });
  return { status: r.status, json: await r.json(), cookie: (r.headers.get("set-cookie") || "").split(";")[0] };
};
const CHART = { sex: "女", pillars: { year: { gan: "丙", zhi: "子" }, month: { gan: "乙", zhi: "未" }, day: { gan: "戊", zhi: "戌" }, hour: { gan: "辛", zhi: "酉" } }, dayun: [{ gz: "丙申", startAge: 5 }], birthYear: 1996, currentYear: 2026, currentGz: "丙午" };
const read = async (module, extra, cookie, e = env) => {
  const r = await contentPost({ request: new Request(`${BASE}/api/content/${module}`, { method: "POST", body: JSON.stringify({ ...CHART, ...extra }), headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) } }), env: e, params: { module } });
  return { status: r.status, json: await r.json() };
};

const email = "someone@example.test", pass = "test-pass-1234";

// 没开放时：和现在的线上一样
const closed = await hit("me", undefined, null, { DB });
ok("没开开关时 me 返回 open: false", closed.json.open === false);
ok("没开开关时不能注册", (await hit("send-code", { email, purpose: "register" }, null, { DB })).status === 403);
ok("没开开关时完整版仍是“没开放”", (await read("themes", {}, null, { DB })).json.need === "closed");
ok("没开开关时选难事不要登录", (await read("scene", { scene: "x" }, null, { DB })).json.need !== "login");

// 注册
ok("没登录看选难事要登录", (await read("scene", { scene: "x" })).json.need === "login");
await hit("send-code", { email, purpose: "register" });
ok("发出了验证码", codes.length === 1);
ok("一分钟内不能重发", (await hit("send-code", { email, purpose: "register" })).status === 429);
const wrong = codes[0] === "000000" ? "111111" : "000000";
ok("验证码错了不能注册", (await hit("register", { email, code: wrong, password: pass, agree: true })).status === 400);
ok("不同意不能注册", (await hit("register", { email, code: codes[0], password: pass })).status === 400);
ok("密码太短不能注册", (await hit("register", { email, code: codes[0], password: "short", agree: true })).status === 400);
const reg = await hit("register", { email, code: codes[0], password: pass, agree: true });
ok("注册成功并登录", reg.status === 200 && reg.cookie.startsWith("tm_session="));
ok("验证码不能用第二次", (await hit("register", { email: email, code: codes[0], password: pass, agree: true })).status === 400);
const c = reg.cookie;
const me = await hit("me", undefined, c);
ok("me 认出这个人，额度 0", me.json.user?.email === email && me.json.user.credits === 0);
ok("注册过的邮箱再发验证码不发信，回复一样", (await DB.prepare("DELETE FROM email_codes").run(), codes = [], await hit("send-code", { email, purpose: "register" })).status === 200 && codes.length === 0);

// 解锁
ok("没登录看完整版要登录", (await read("themes", { spend: true })).json.need === "login");
ok("没点解锁不扣费", (await read("themes", {}, c)).json.need === "spend");
ok("额度不够不能解锁", (await read("themes", { spend: true }, c)).json.need === "credits");

// 下单和人工开通
ok("没有这个选项不能下单", (await hit("order", { pack: "constructor" }, c)).status === 400);
ok("没登录不能下单", (await hit("order", { pack: "five" })).status === 401);
const order = (await hit("order", { pack: "five" }, c)).json.order;
ok("下单成功，还没到账", order?.credits === 5 && (await hit("me", undefined, c)).json.user.credits === 0);
ok("待开通的订单能看到", (await hit("me", undefined, c)).json.user.pending?.id === order.id);
ok("线上没开模拟付款", (await hit("dev-pay", { orderId: order.id }, c)).status === 404);
ok("口令不对不能开通", (await hit("grant", { orderId: order.id }, null, env, { authorization: "Bearer nope" })).status === 403);
ok("没设口令时谁都不能开通", (await hit("grant", { orderId: order.id }, null, { ...env, ADMIN_TOKEN: "" }, { authorization: "Bearer " })).status === 403);
ok("人工开通成功", (await hit("grant", { orderId: order.id }, null, env, { authorization: "Bearer test-admin" })).json.granted === true);
ok("同一张订单不会加第二次", (await hit("grant", { orderId: order.id }, null, env, { authorization: "Bearer test-admin" })).json.granted === false);
ok("到账 5 次", (await hit("me", undefined, c)).json.user.credits === 5);

// 扣费
const full = await read("themes", { spend: true }, c);
ok("解锁成功，拿到完整版", full.status === 200 && !!full.json.content?.today);
ok("扣了 1 次", (await hit("me", undefined, c)).json.user.credits === 4);
ok("再看同一张不再扣", (await read("themes", { spend: true }, c)).status === 200 && (await hit("me", undefined, c)).json.user.credits === 4);
await Promise.all([1, 2, 3].map(() => read("themes", { spend: true, pillars: { ...CHART.pillars, hour: null } }, c)));
ok("同一张新命盘连点三下只扣 1 次", (await hit("me", undefined, c)).json.user.credits === 3);
ok("解锁记录是 2 张", (await hit("me", undefined, c)).json.user.unlocks.length === 2);
const { n } = await DB.prepare("SELECT COUNT(*) AS n FROM credit_log").first();
ok("流水 3 条（1 次到账 + 2 次扣费）", n === 3);

// 退出、登录、锁定、重设密码
ok("退出成功", (await hit("logout", {}, c)).status === 200);
ok("退出后旧令牌失效", (await hit("me", undefined, c)).json.user === null);
ok("密码错不能登录", (await hit("login", { email, password: "wrong-password" })).status === 401);
ok("没注册的邮箱提示一样", (await hit("login", { email: "nobody@example.test", password: "wrong-password" })).json.error === "邮箱或密码不对");
const c2 = (await hit("login", { email, password: pass, remember: true })).cookie;
ok("密码对能登录，换设备也有解锁记录", (await hit("me", undefined, c2)).json.user?.unlocks.length === 2);
for (let i = 0; i < 5; i++) await hit("login", { email, password: "wrong-password" });
ok("连错 5 次锁定，对的密码也进不去", (await hit("login", { email, password: pass })).status === 429);
codes = [];
await hit("send-code", { email, purpose: "reset" });
const r2 = await hit("reset", { email, code: codes[0], password: "new-pass-5678" });
ok("重设密码成功", r2.status === 200);
ok("重设后其他设备退出", (await hit("me", undefined, c2)).json.user === null);
ok("新密码能登录", (await hit("login", { email, password: "new-pass-5678" })).status === 200);

const signup = async (mail, invite) => {
  codes = [];
  await hit("send-code", { email: mail, purpose: "register" });
  return hit("register", { email: mail, code: codes[0], password: pass, agree: true, invite });
};
// 我已付款 → 开通页 → 人工开通
const buyer = (await signup("buyer@example.test")).cookie;
const adminHit = (action, body, token = "test-admin") => hit(action, body, null, env, { authorization: `Bearer ${token}` });
const bo = (await hit("order", { pack: "one" }, buyer)).json.order;
const stranger = (await hit("login", { email, password: "new-pass-5678" })).cookie;
ok("别人不能替这张单点已付款", (await hit("order-paid", { orderId: bo.id }, stranger)).status === 404);
ok("没登录不能点已付款", (await hit("order-paid", { orderId: bo.id })).status === 401);
ok("开通页要口令", (await adminHit("admin-orders", {}, "nope")).status === 403);
ok("没点已付款时也列出，但没标记", (await adminHit("admin-orders", {})).json.orders.find((o) => o.id === bo.id)?.claimedAt === null);
ok("点已付款成功", (await hit("order-paid", { orderId: bo.id }, buyer)).status === 200);
ok("点已付款不加额度", (await hit("me", undefined, buyer)).json.user.credits === 0);
ok("买家能看到已点过", !!(await hit("me", undefined, buyer)).json.user.pending.claimedAt);
const listed = (await adminHit("admin-orders", {})).json.orders;
ok("说付好了的排最前面，带邮箱和金额", listed[0].id === bo.id && listed[0].email === "buyer@example.test" && listed[0].fen === 990);
ok("开通成功", (await adminHit("grant", { orderId: bo.id })).json.granted === true);
ok("到账 1 次，订单从列表消失", (await hit("me", undefined, buyer)).json.user.credits === 1 && !(await adminHit("admin-orders", {})).json.orders.some((o) => o.id === bo.id));
ok("开通后不能再点已付款", (await hit("order-paid", { orderId: bo.id }, buyer)).status === 404);

// 订单号：批量下单不重复，每张都查得到，查到的就是这张单
const ids = [];
for (let i = 0; i < 500; i += 25) { // 每批 25 单同时下，本机的模拟数据库一次扛不住 500 个并发
  const batch = await Promise.all(Array.from({ length: 25 }, (_, k) => createOrder(env, `load-${i + k}`, (i + k) % 2 ? "one" : "five")));
  ids.push(...batch.map((m) => m.order.id));
}
ok("下 500 单（每批 25 单同时下），订单号都不一样", new Set(ids).size === 500);
for (let i = 0; i < 500; i += 1) await DB.prepare("INSERT OR IGNORE INTO users (id, email, pass_hash, pass_salt, pass_iters, created_at) VALUES (?, ?, 'x', 'x', 1, 'x')").bind(`load-${i}`, `load-${i}@example.test`).run();
let found = 0;
for (let i = 0; i < 500; i += 1) {
  const r = (await adminHit("admin-order", { orderId: ids[i] })).json.order;
  if (r && r.id === ids[i] && r.email === `load-${i}@example.test` && r.status === "pending" && r.fen === (i % 2 ? 990 : 3900)) found++;
}
ok("500 张都能按订单号查到，人和金额都对", found === 500);
ok("多空格、小写也能查", (await adminHit("admin-order", { orderId: `  ${ids[0].toLowerCase()} ` })).json.order?.id === ids[0]);
ok("没有的订单号查不到", (await adminHit("admin-order", { orderId: "TM000000000" })).json.order === null);
ok("乱填的不会报错", (await adminHit("admin-order", { orderId: "'; DROP TABLE orders;--" })).json.order === null);
ok("没口令不能查", (await adminHit("admin-order", { orderId: ids[0] }, "nope")).status === 403);
const paidOne = (await adminHit("admin-order", { orderId: bo.id })).json.order;
ok("已开通的单也查得到，显示已开通", paidOne?.status === "paid" && !!paidOne.paidAt);
await DB.prepare("UPDATE orders SET created_at = '2020-01-01T00:00:00.000Z' WHERE id = ?").bind(ids[1]).run();
ok("很久以前的单不在待开通列表，但查得到", !(await adminHit("admin-orders", {})).json.orders.some((o) => o.id === ids[1]) && (await adminHit("admin-order", { orderId: ids[1] })).json.order?.id === ids[1]);
await DB.prepare("DELETE FROM orders WHERE user_id LIKE 'load-%'").run();

// 发信没配好：开关开着也当没开，免得所有人都收不到验证码、网站锁死
ok("开了开关但没配发信时不算开放", (await hit("me", undefined, null, { DB, ACCOUNT_OPEN: "1" })).json.open === false);
ok("配好发信才算开放", (await hit("me", undefined, null, { DB, ACCOUNT_OPEN: "1", RESEND_API_KEY: "x", MAIL_FROM: "a@b.test" })).json.open === true);
ok("没开放时选难事不要登录", (await read("scene", { scene: "x" }, null, { DB, ACCOUNT_OPEN: "1" })).json.need !== "login");

// 邀请
const host = (await signup("inviter@example.test")).cookie;
const inv = async (ck = host) => (await hit("me", undefined, ck)).json.user.invite;
const code = (await inv()).code;
ok("每个账号有自己的邀请码，刷新不变", /^[0-9a-f]{10}$/.test(code) && (await inv()).code === code);
await signup("nobody1@example.test", "0000000000");
await signup("nobody2@example.test", "../../etc");
ok("邀请码不对不计数，也不影响注册", (await inv()).total === 0);
await signup("friend1@example.test", code);
ok("朋友注册后算 1 位", (await inv()).total === 1 && (await inv()).canRedeem === false);
await signup("friend1+x@example.test", code);
ok("同一邮箱加别名不重复算", (await inv()).total === 1);
await signup("f.g@gmail.com", code);
await signup("fg@gmail.com", code);
ok("Gmail 加点不重复算", (await inv()).total === 2);
ok("人数不够不能换", (await hit("invite-redeem", {}, host)).status === 409);
await signup("friend3@example.test", code);
const before = (await inv());
ok("够 3 位可以换", before.total === 3 && before.canRedeem === true);
const rs = await Promise.all([1, 2, 3].map(() => hit("invite-redeem", {}, host)));
ok("连点三下只换 1 次", rs.filter((r) => r.status === 200).length === 1);
const after = (await hit("me", undefined, host)).json.user;
ok("换到 1 次额度，人数扣掉 3 位", after.credits === 1 && after.invite.left === 0 && after.invite.total === 3);
ok("没登录不能换", (await hit("invite-redeem", {})).status === 401);
for (let i = 0; i < 15; i++) await signup(`bulk${i}@example.test`, code);
for (let i = 0; i < 6; i++) await hit("invite-redeem", {}, host);
const capped = (await hit("me", undefined, host)).json.user;
ok("每月最多换 5 次", capped.credits === 5 && capped.invite.monthUsed === 5 && capped.invite.canRedeem === false);
ok("超出的邀请留着下月换", capped.invite.total === 18 && capped.invite.left === 3);
const { n: logs } = await DB.prepare("SELECT COUNT(*) AS n FROM credit_log WHERE reason = 'invite'").first();
ok("每次兑换都有流水", logs === 5);

// ---- 账号设置：改密码、改邮箱 ----
{
  await DB.prepare("DELETE FROM email_codes").run(); codes = [];
  const e1 = "set1@example.test", e2 = "set2@example.test", p1 = "old-pass-1234", p2 = "new-pass-5678";
  const mk = async (em) => {
    await hit("send-code", { email: em, purpose: "register" });
    const code = codes.pop();
    return (await hit("register", { email: em, code, password: p1, agree: true })).cookie;
  };
  const a = await mk(e1), a2 = (await hit("login", { email: e1, password: p1 })).cookie, b = await mk("other@example.test");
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
  codes = [];
  ok("发码成功", (await hit("change-email-code", { email: e2, password: p2 }, c1)).status === 200 && codes.length === 1);
  ok("验证码错了不能改", (await hit("change-email", { email: e2, code: codes[0] === "000000" ? "111111" : "000000", password: p2 }, c1)).status === 400);
  ok("密码错了不能改", (await hit("change-email", { email: e2, code: codes[0], password: "wrong-pass-0000" }, c1)).status === 401);
  const ce = await hit("change-email", { email: e2, code: codes[0], password: p2 }, c1);
  ok("改邮箱成功", ce.status === 200 && (await hit("me", undefined, c1)).json.user.email === e2);
  ok("用新邮箱能登录、旧邮箱不能", (await hit("login", { email: e2, password: p2 })).status === 200 && (await hit("login", { email: e1, password: p2 })).status === 401);
  ok("改成别人已注册的邮箱：不发信，回复一样", (codes = [], await hit("change-email-code", { email: "other@example.test", password: p2 }, c1)).status === 200 && codes.length === 0);
  void b;
}

// ---- 登录失败按邮箱计数：注册过没有都一样，探测不出来；通知邮件；退出其他设备 ----
{
  await DB.prepare("DELETE FROM email_codes").run(); codes = [];
  const notices = []; const old = console.log;
  console.log = (...a) => { const t = String(a[0]); const m = t.match(/本机验证码.*?(\d{6})$/); if (m) codes.push(m[1]); else if (t.startsWith("[本机通知]")) notices.push(t); else old(...a); };
  const reg = "enum1@example.test", ghost = "ghost1@example.test", pw = "enum-pass-1234";
  await hit("send-code", { email: reg, purpose: "register" });
  const c1 = (await hit("register", { email: reg, code: codes.pop(), password: pw, agree: true })).cookie;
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
  await hit("send-code", { email: "enum1new@example.test", purpose: "register" }).catch(() => {});
  await hit("change-email-code", { email: "enum1new@example.test", password: pw + "y" }, cp.cookie);
  await hit("change-email", { email: "enum1new@example.test", code: codes.pop(), password: pw + "y" }, cp.cookie);
  ok("改邮箱给旧邮箱发了提醒，且新邮箱只露一部分", notices.some((n) => n.startsWith(`[本机通知] ${reg}`) && n.includes("en***@example.test")) && !notices.some((n) => n.includes("enum1new@")));
  void c1;
  console.log = old;
}

await mf.dispose();
log(failed ? `\n有 ${failed} 项失败` : "\n全部通过");
process.exit(failed ? 1 : 0);
