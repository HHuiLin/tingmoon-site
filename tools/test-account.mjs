// 测账号和额度：注册、登录、锁定、解锁扣费、重复扣费、人工开通。用 Miniflare 的内存 D1，不碰本地数据。
// 用法：node tools/test-account.mjs（在 tools/ 能找到 miniflare 的地方跑）

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Miniflare } from "miniflare";
import { onRequest } from "../functions/api/account/[action].js";
import { onRequestPost as contentPost } from "../functions/api/content/[module].js";

const root = fileURLToPath(new URL("..", import.meta.url));
const mf = new Miniflare({ modules: true, script: "export default { fetch() { return new Response('') } }", d1Databases: ["DB"] });
const DB = await mf.getD1Database("DB");
for (const stmt of readdirSync(join(root, "migrations")).filter((f) => f.endsWith(".sql")).sort()
  .flatMap((f) => readFileSync(join(root, "migrations", f), "utf8").replace(/--.*$/gm, "").split(";")).map((s) => s.trim()).filter(Boolean)) {
  await DB.prepare(stmt).run();
}
const env = { DB, ACCOUNT_OPEN: "1", MAIL_DEV: "1", ADMIN_TOKEN: "test-admin" };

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
ok("注册成功并登录", reg.status === 200 && reg.cookie.startsWith("bazi_session="));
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

await mf.dispose();
log(failed ? `\n有 ${failed} 项失败` : "\n全部通过");
process.exit(failed ? 1 : 0);
