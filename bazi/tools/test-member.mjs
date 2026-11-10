// 测月会员和合盘次数：首充价只有一次、开通后积分、提前续费排队、积分优先于次数、积分不够用次数、到期作废、合盘次数到账。
// 用 Miniflare 的内存 D1。用法：node tools/test-member.mjs（在 tools/ 能找到 miniflare 的地方跑）

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Miniflare } from "miniflare";
import { onRequest } from "../functions/api/account/[action].js";
import { onRequestPost as contentPost } from "../functions/api/content/[module].js";
import { spendCredit } from "../paid/account.js";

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
const hit = async (action, body, cookie, headers = {}) => {
  const init = body === undefined ? {} : { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } };
  init.headers = { ...init.headers, ...headers, ...(cookie ? { cookie } : {}) };
  const r = await onRequest({ request: new Request(`${BASE}/api/account/${action}`, init), env, params: { action } });
  return { status: r.status, json: await r.json(), cookie: (r.headers.get("set-cookie") || "").split(";")[0] };
};
const admin = { authorization: "Bearer test-admin" };
const CHART = { sex: "女", pillars: { year: { gan: "丙", zhi: "子" }, month: { gan: "乙", zhi: "未" }, day: { gan: "戊", zhi: "戌" }, hour: { gan: "辛", zhi: "酉" } }, dayun: [{ gz: "丙申", startAge: 5 }], birthYear: 1996, currentYear: 2026, currentGz: "丙午" };
const read = async (extra, cookie) => {
  const r = await contentPost({ request: new Request(`${BASE}/api/content/themes`, { method: "POST", body: JSON.stringify({ ...CHART, ...extra }), headers: { "content-type": "application/json", cookie } }), env, params: { module: "themes" } });
  return { status: r.status, json: await r.json() };
};
const signup = async (email) => {
  codes = [];
  await hit("send-code", { email, purpose: "register" });
  return (await hit("register", { email, code: codes[0], password: "test-pass-1234", agree: true })).cookie;
};
const me = async (c) => (await hit("me", undefined, c)).json.user;
const buy = async (c, pack) => { const o = (await hit("order", { pack }, c)).json.order; await hit("grant", { orderId: o.id }, null, admin); return o; };

const c = await signup("member@example.test");
let u = await me(c);
ok("新账号：没有会员，有首充资格", u.member.active === null && u.member.firstCharge === true && u.pairCredits === 0);

// 首充价
const o1 = (await hit("order", { pack: "m1" }, c)).json.order;
ok("普通月会员首充 ¥99，450 积分", o1.fen === 9900 && o1.credits === 450);
const o2 = (await hit("order", { pack: "m2" }, c)).json.order;
ok("换高级会员：首充 ¥168，1000 积分", o2.fen === 16800 && o2.credits === 1000);
ok("重新下单作废了没付款的旧会员单", !(await DB.prepare("SELECT 1 FROM orders WHERE id = ?").bind(o1.id).first()));
ok("没付款不到账", (await me(c)).member.active === null);
await hit("order-paid", { orderId: o2.id }, c);
ok("说付好了以后下会员单，不再是首充价", (await hit("order", { pack: "m1" }, c)).json.order.fen === 10900);
ok("开通高级会员成功", (await hit("grant", { orderId: o2.id }, null, admin)).json.granted === true);
ok("同一张会员单不会开通两次", (await hit("grant", { orderId: o2.id }, null, admin)).json.granted === false);
u = await me(c);
ok("到账 1000 积分，一个月有效", u.member.active?.pointsLeft === 1000 && u.member.active.title === "高级月会员" && u.member.firstCharge === false);
const days = (Date.parse(u.member.active.endsAt) - Date.now()) / 86400000;
ok("有效期约一个月", days > 27 && days < 32);
ok("之后买恢复原价", (await hit("order", { pack: "m1" }, c)).json.order.fen === 10900);

// 积分优先
ok("没点解锁不扣", (await read({}, c)).json.need === "spend");
const r1 = await read({ spend: true }, c);
u = await me(c);
ok("用积分解锁：扣 20 分，次数不动", r1.status === 200 && u.member.active.pointsLeft === 980 && u.credits === 0);
ok("同一张再看不再扣", (await read({ spend: true }, c)).status === 200 && (await me(c)).member.active.pointsLeft === 980);
await Promise.all([1, 2, 3].map(() => read({ spend: true, pillars: { ...CHART.pillars, hour: null } }, c)));
ok("同一张新命盘连点三下只扣 20 分", (await me(c)).member.active.pointsLeft === 960);

// 提前续费排队
const o3 = await buy(c, "m1");
u = await me(c);
ok("提前续费：当前周期积分不变，下一期排队", u.member.active.pointsLeft === 960 && u.member.queued.length === 1 && u.member.queued[0].plan === "m1");
const cur = await DB.prepare("SELECT ends_at FROM member_periods WHERE order_id = ?").bind(o2.id).first();
const next = await DB.prepare("SELECT starts_at FROM member_periods WHERE order_id = ?").bind(o3.id).first();
ok("下一期从当前周期结束那一刻开始", cur.ends_at === next.starts_at);

// 积分不够，用次数；两者都不够
const c2 = await signup("small@example.test");
const uid = (await DB.prepare("SELECT id FROM users WHERE email = ?").bind("small@example.test").first()).id;
await buy(c2, "m1");
await DB.prepare("UPDATE member_periods SET points_left = 10 WHERE user_id = ?").bind(uid).run();
ok("积分和次数都不够：要求购买", (await read({ spend: true }, c2)).json.need === "credits");
await buy(c2, "one");
const r2 = await read({ spend: true }, c2);
u = await me(c2);
ok("积分不够时自动用 1 次八字额度，积分原样", r2.status === 200 && u.credits === 0 && u.member.active.pointsLeft === 10);

// 到期作废
const c3 = await signup("expired@example.test");
const uid3 = (await DB.prepare("SELECT id FROM users WHERE email = ?").bind("expired@example.test").first()).id;
await buy(c3, "m2");
await DB.prepare("UPDATE member_periods SET starts_at = ?, ends_at = ? WHERE user_id = ?").bind("2026-01-01T00:00:00.000Z", "2026-02-01T00:00:00.000Z", uid3).run();
u = await me(c3);
ok("过期后会员不显示，积分用不了", u.member.active === null && (await read({ spend: true }, c3)).json.need === "credits");
ok("过期后再买，不再是首充价", (await hit("order", { pack: "m1" }, c3)).json.order.fen === 10900);

// 合盘次数
const c4 = await signup("pair@example.test");
const p1 = (await hit("order", { pack: "pair10" }, c4)).json.order;
ok("合盘 10 段 ¥29.99", p1.fen === 2999 && p1.credits === 10);
ok("合盘 1 段 ¥6.99、5 段 ¥19.99", (await hit("order", { pack: "pair1" }, c4)).json.order.fen === 699 && (await hit("order", { pack: "pair5" }, c4)).json.order.fen === 1999);
await hit("grant", { orderId: p1.id }, null, admin);
await hit("grant", { orderId: p1.id }, null, admin);
u = await me(c4);
ok("合盘到账 10 段，只加一次，八字次数不变", u.pairCredits === 10 && u.credits === 0);
const uid4 = (await DB.prepare("SELECT id FROM users WHERE email = ?").bind("pair@example.test").first()).id;
ok("合盘按段扣", (await spendCredit(env, uid4, "k1", "pair", 1, { points: 10, kind: "pair" })) && (await me(c4)).pairCredits === 9);
ok("合盘解锁同一张不重复扣", (await spendCredit(env, uid4, "k1", "pair", 1, { points: 10, kind: "pair" })) && (await me(c4)).pairCredits === 9);

// 开通页看得懂是什么单
const list = (await hit("admin-orders", {}, null, admin)).json.orders;
ok("开通页的单带套餐名", list.length > 0 && list.every((o) => typeof o.title === "string" && o.title.length > 1 && !/^\d+$/.test(o.title)));

// 新账号送额度
const regRaw = async (email) => {
  codes = [];
  await hit("send-code", { email, purpose: "register" });
  return hit("register", { email, code: codes[0], password: "test-pass-1234", agree: true });
};
ok("没开 WELCOME_GIFT 时不送", (await me(await signup("nogift@example.test"))).credits === 0);
env.WELCOME_GIFT = "1"; env.GIFT_DAILY_MAX = "3";
ok("me 告诉页面送额度开着", (await hit("me", undefined, null)).json.welcomeGift === true);
const g1 = await regRaw("gift.one@gmail.com");
ok("新账号送 1 次八字额度", g1.json.gift === true && (await me(g1.cookie)).credits === 1);
ok("流水记了一条 welcome", (await DB.prepare("SELECT COUNT(*) AS n FROM credit_log WHERE reason = 'welcome'").first()).n === 1);
await DB.prepare("DELETE FROM users WHERE email = ?").bind("gift.one@gmail.com").run();
const g2 = await regRaw("giftone+x@gmail.com");
ok("同一个人换写法（去点、+别名）再注册，不再送", g2.json.gift === false && (await me(g2.cookie)).credits === 0);
ok("另一个人照送", (await regRaw("gift.two@example.test")).json.gift === true);
ok("每天最多送 3 个，超了注册照常但不送", (await regRaw("gift.three@example.test")).json.gift === true && (await regRaw("gift.four@example.test")).json.gift === false);
env.WELCOME_GIFT = "";

// ---- 撤回开通：开错了、退款了，扣回额度 ----
{
  const revoke = (orderId, headers = admin) => hit("revoke", { orderId }, null, headers);
  const cr = await signup("revoke1@example.test");
  const before = await me(cr);
  // 八字次数：买 5 次、开通、撤回
  const o5 = await buy(cr, "five");
  ok("开通后到账 5 次", (await me(cr)).credits === before.credits + 5);
  ok("撤回要口令", (await revoke(o5.id, {})).status === 403 && (await revoke(o5.id, { authorization: "Bearer wrong" })).status === 403);
  const r1 = await revoke(o5.id);
  ok("撤回成功：扣回 5 次、没有短缺", r1.status === 200 && r1.json.revoked === true && r1.json.deducted === 5 && r1.json.shortfall === 0 && r1.json.email === "revoke1@example.test");
  ok("余额回到开通前", (await me(cr)).credits === before.credits);
  ok("同一张订单不能撤回两次、也不会再扣", (await revoke(o5.id)).json.already === true && (await me(cr)).credits === before.credits);
  const lg = await DB.prepare("SELECT delta, reason FROM credit_log WHERE ref = ? AND reason = 'revoke'").bind(o5.id).all();
  ok("留下一条撤回流水", lg.results.length === 1 && lg.results[0].delta === -5);
  ok("没开通过的订单、乱写的订单号撤回不了", (await revoke("TMNOTEXIST1234")).status === 404 && (await revoke("abc")).status === 404
    && (await revoke((await hit("order", { pack: "one" }, cr)).json.order.id)).status === 404);
  ok("撤回后查单能看到撤回记录", (await hit("admin-order", { orderId: o5.id }, null, admin)).json.order.revokedAt != null);

  // 额度已经被用掉一部分：只扣剩下的，不扣成负数，如实报告短缺
  const cs = await signup("revoke2@example.test");
  const base2 = (await me(cs)).credits;
  const o1 = await buy(cs, "five");
  await DB.prepare("UPDATE users SET credits = credits - 3 WHERE id = (SELECT id FROM users WHERE email = ?)").bind("revoke2@example.test").run(); // 用掉 3 次
  const r2 = await revoke(o1.id);
  ok("已用掉 3 次：只扣回剩下的，余额 0，如实报告短缺", r2.json.deducted === base2 + 2 && r2.json.shortfall === 5 - (base2 + 2) && (await me(cs)).credits === 0);

  // 合盘次数
  const cp = await signup("revoke3@example.test");
  const op = await buy(cp, "pair5");
  ok("合盘次数到账", (await me(cp)).pairCredits === 5);
  const r3 = await revoke(op.id);
  ok("撤回合盘：扣回 5 段", r3.json.kind === "pair" && r3.json.deducted === 5 && (await me(cp)).pairCredits === 0);

  // 会员：撤回后恢复首充资格，积分作废
  const cm = await signup("revoke4@example.test");
  ok("先有首充资格", (await me(cm)).member.firstCharge === true);
  const om = await buy(cm, "m1");
  const um = await me(cm);
  ok("开通会员：450 积分、已用掉首充资格", um.member.active?.pointsLeft === 450 && um.member.firstCharge === false);
  const r4 = await revoke(om.id);
  const um2 = await me(cm);
  ok("撤回会员：周期删除、积分作废、短缺 0", r4.json.kind === "member" && r4.json.deducted === 450 && r4.json.shortfall === 0 && um2.member.active === null);
  ok("撤回会员后恢复首充资格", um2.member.firstCharge === true);
  ok("重新下会员单是首充价", (await hit("order", { pack: "m1" }, cm)).json.order.fen === 9900);
  // 并发撤回只扣一次
  const cc = await signup("revoke5@example.test");
  const oc = await buy(cc, "five"); const bc = (await me(cc)).credits;
  const both = await Promise.all([revoke(oc.id), revoke(oc.id), revoke(oc.id)]);
  ok("同时点三次撤回，只成功一次、只扣一次", both.filter((x) => x.json.revoked).length === 1 && (await me(cc)).credits === bc - 5);
}

log(failed ? `\n${failed} 项失败` : "\n全部通过");
process.exit(failed ? 1 : 0);
