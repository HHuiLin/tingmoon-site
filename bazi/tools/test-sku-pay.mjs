// 不登录的付款单：下单、备注用的订单号、取消、说付了、人工开通、撤回。
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Miniflare } from "miniflare";
import { onRequest } from "../functions/api/account/[action].js";
import { onRequestPost as contentPost } from "../functions/api/content/[module].js";
import { SKU_PACKS, holderHasPaid } from "../paid/sku-pay.js";
import { ORDER_RE, allocOrderId, randomOrderId } from "../paid/order-id.js";
import { chartKeyOf } from "../paid/entitlement.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const mf = new Miniflare({ modules: true, script: "export default { fetch() { return new Response('') } }", d1Databases: ["DB"] });
const DB = await mf.getD1Database("DB");
for (const stmt of readdirSync(join(root, "migrations")).filter((f) => f.endsWith(".sql")).sort()
  .flatMap((f) => readFileSync(join(root, "migrations", f), "utf8").replace(/--.*$/gm, "").split(";")).map((s) => s.trim()).filter(Boolean)) {
  await DB.prepare(stmt).run();
}
const env = { DB, ADMIN_TOKEN: "test-admin" };
const BASE = "http://127.0.0.1:8799";
let failed = 0;
const ok = (name, cond) => { console.log(`${cond ? "通过" : "失败"}  ${name}`); if (!cond) failed++; };
const hit = async (action, body, { auth, origin, e = env } = {}) => {
  const r = await onRequest({
    request: new Request(`${BASE}/api/account/${action}`, {
      method: "POST", headers: { "content-type": "application/json", ...(origin ? { origin } : {}), ...(auth ? { authorization: "Bearer " + auth } : {}) },
      body: JSON.stringify(body || {}),
    }),
    env: e, params: { action },
  });
  return { status: r.status, json: await r.json() };
};
const holder = "ab".repeat(16);
const other = "cd".repeat(16);
const chart = "a".repeat(64);

const src = readFileSync(join(root, "src/ui/15-buy.js"), "utf8");
ok("页面价钱和服务器一致", Object.entries(SKU_PACKS).every(([id, p]) => src.includes(`${id}: { name: "${p.name}", fen: ${p.fen}`)));
ok("正式页面用上清楚", src.includes('const wall = wallHost() ? picked : "gate"'));
const bot = readFileSync(fileURLToPath(new URL("../../../lintingmoon-contact/src/bazi.js", import.meta.url)), "utf8");
const botOrder = bot.match(/const ORDER = (\/\^TM\[0-9A-Z\]\{6,30\}\$\/);/);
const botButton = bot.match(/isBaziCallback = \(data\) => (\/\^b\[zkuv\]:TM\[0-9A-Z\]\{6,30\}\$\/)/);
ok("和机器人的订单号规则一致", botOrder?.[1] === ORDER_RE.toString());
const buttonRe = new RegExp(botButton[1].slice(1, -1));
const drawn = new Set();
for (let i = 0; i < 300; i++) drawn.add(randomOrderId());
ok("连抽 300 个都不重复，并且机器人认得出", drawn.size === 300 && [...drawn].every((id) => ORDER_RE.test(id) && buttonRe.test("bz:" + id) && buttonRe.test("bk:" + id)));
const stuck = "TM" + "A".repeat(12);
await DB.prepare("INSERT INTO sku_orders (id, holder_hash, sku, amount_fen, status, created_at) VALUES (?, 'h', 'themes', 1990, 'pending', ?)").bind(stuck, new Date().toISOString()).run();
await DB.prepare("INSERT INTO orders (id, user_id, pack, credits, amount_fen, status, created_at) VALUES (?, 'u', 'one', 1, 990, 'pending', ?)").bind("TM" + "C".repeat(12), new Date().toISOString()).run();
let drawN = 0;
const queue = [stuck, "TM" + "C".repeat(12), "TM" + "B".repeat(12)];
const freshId = await allocOrderId({ DB }, () => queue[drawN++]);
ok("和已有订单撞号就换一个", freshId === "TM" + "B".repeat(12));

const closed = await hit("sku-order", { sku: "themes", holder, chartKey: chart }, { e: { DB } });
ok("没开登录也能下单", closed.status === 200 && closed.json.order?.fen === 1990 && ORDER_RE.test(closed.json.order.id));
const id = closed.json.order.id;
ok("同一张没付的单不重复生成", (await hit("sku-order", { sku: "themes", holder, chartKey: chart }, { e: { DB } })).json.order?.id === id);
ok("不能自己改金额", (await hit("sku-order", { sku: "themes", holder, chartKey: chart, fen: 1 }, { e: { DB } })).json.order?.fen === 1990);
ok("没有的项目下不了", (await hit("sku-order", { sku: "__proto__", holder }, { e: { DB } })).status === 400);
ok("别的网站下不了单", (await hit("sku-order", { sku: "year", holder }, { origin: "https://evil.example", e: { DB } })).status === 403);

ok("别人不能取消这张单", (await hit("sku-cancel", { id, holder: other }, { e: { DB } })).status === 404);
ok("取消后订单没了", (await hit("sku-cancel", { id, holder }, { e: { DB } })).status === 200 && (await hit("sku-status", { id, holder }, { e: { DB } })).status === 404);

const again = await hit("sku-order", { sku: "themes", holder, chartKey: chart }, { e: { DB } });
const id2 = again.json.order.id;
ok("说付了但还没开通", (await hit("sku-paid", { id: id2, holder }, { e: { DB } })).status === 200 && (await hit("sku-status", { id: id2, holder }, { e: { DB } })).json.order?.status === "pending");
ok("说付了就不能自己取消", (await hit("sku-cancel", { id: id2, holder }, { e: { DB } })).status === 409);
ok("没口令看不到待核对的单", (await hit("admin-orders", {}, { e: { DB } })).status === 403);
const list = await hit("admin-orders", {}, { auth: env.ADMIN_TOKEN, e: env });
ok("开通页看得到这张单", list.status === 200 && list.json.orders.some((o) => o.id === id2 && o.claimedAt && o.fen === 1990));
ok("开通后客人查到已开通", (await hit("grant", { orderId: id2 }, { auth: env.ADMIN_TOKEN })).json.granted === true && (await hit("sku-status", { id: id2, holder })).json.order?.status === "paid");
ok("撤回后客人查到已撤回", (await hit("revoke", { orderId: id2 }, { auth: env.ADMIN_TOKEN })).json.revoked === true && (await hit("sku-status", { id: id2, holder })).json.order?.status === "revoked");

const fresh = (await hit("sku-order", { sku: "month", holder }, { e: { DB } })).json.order;
ok("没对上可以关掉", (await hit("revoke", { orderId: fresh.id }, { auth: env.ADMIN_TOKEN })).json.closed === true && (await hit("sku-status", { id: fresh.id, holder }, { e: { DB } })).status === 404);

const legacy = "TMLEGACY01";
await DB.prepare("INSERT INTO users (id, email, pass_hash, pass_salt, pass_iters, created_at) VALUES ('u-legacy', 'legacy@example.com', 'h', 's', 1, ?)").bind(new Date().toISOString()).run();
await DB.prepare("INSERT INTO orders (id, user_id, pack, credits, amount_fen, status, created_at) VALUES (?, 'u-legacy', 'one', 1, 990, 'pending', ?)").bind(legacy, new Date().toISOString()).run();
const legacyGrant = await hit("grant", { orderId: legacy }, { auth: env.ADMIN_TOKEN });
const legacyUser = await DB.prepare("SELECT credits FROM users WHERE id = 'u-legacy'").first();
ok("旧的额度订单仍按原来的方式开通", legacyGrant.json.granted === true && legacyUser.credits === 1 && !(await DB.prepare("SELECT 1 FROM sku_orders WHERE id = ?").bind(legacy).first()));

const CHART = { sex: "女", pillars: { year: { gan: "丙", zhi: "子" }, month: { gan: "乙", zhi: "未" }, day: { gan: "戊", zhi: "戌" }, hour: { gan: "辛", zhi: "酉" } }, dayun: [{ gz: "丙申", startAge: 5 }], birthYear: 1996, currentYear: 2026, currentGz: "丙午" };
const read = async (extra, e = { DB, ACCOUNT_OPEN: "1", MAIL_DEV: "1" }) => {
  const r = await contentPost({
    request: new Request(`${BASE}/api/content/themes`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...CHART, ...extra }) }),
    env: e, params: { module: "themes" },
  });
  return { status: r.status, json: await r.json() };
};
const mine = await chartKeyOf(CHART);
ok("没登录不给完整版", (await read({})).json.need === "login");
const peeked = await read({ peek: true });
const peekBody = peeked.json.content || {};
ok("没付款只给遮挡开头", peeked.status === 200 && peeked.json.peek === true && !peekBody.career?.advice && !peekBody.today && !peekBody.comfort && !peekBody.combos && (peekBody.months?.list || []).length <= 5 && (peekBody.career?.deep?.length || peekBody.months?.list?.length));
const yearId = (await hit("sku-order", { sku: "year", holder, chartKey: mine }, { e: { DB } })).json.order.id;
ok("买了今年每个月能看每个月", (await hit("grant", { orderId: yearId }, { auth: env.ADMIN_TOKEN })).json.granted === true);
const yearView = (await read({ holder })).json.content;
ok("买了今年每个月看不到建议和每天一句", yearView.months.list.length > 5 && !yearView.career?.advice && !yearView.today);
const themeId = (await hit("sku-order", { sku: "themes", holder, chartKey: mine }, { e: { DB } })).json.order.id;
await hit("grant", { orderId: themeId }, { auth: env.ADMIN_TOKEN });
const themeView = (await read({ holder })).json.content;
ok("买了四主题能看建议，看不到长信", !!themeView.career?.advice && !themeView.comfort);
ok("买过的项目认得出，没买的认不出", await holderHasPaid({ DB }, holder, ["themes"], [mine]) && !(await holderHasPaid({ DB }, holder, ["pair"], [mine])) && !(await holderHasPaid({ DB }, other, ["themes"], [mine])));
ok("别人的凭证拿不到正文", (await read({ holder: other })).json.need === "login");
const preview = await read({}, { DB, PAID_PREVIEW: "1" });
ok("本机预览仍给完整版", preview.status === 200 && !!preview.json.content?.today && !!preview.json.content?.career?.advice);

await mf.dispose();
if (failed) { console.log(`\n${failed} 项失败`); process.exit(1); }
console.log("\n全部通过");
