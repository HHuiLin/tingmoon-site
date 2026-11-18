// 兑换码：生成、校验位、兑换前确认、兑换成订单、换设备找回、作废、对账、和原有规则的衔接。
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Miniflare } from "miniflare";
import { onRequest } from "../functions/api/account/[action].js";
import { makeCode, normCode, showCode } from "../paid/redeem.js";
import { grantSkuOrder, DEVICE_MAX, SEAT_DAY } from "../paid/sku-pay.js";
import { CATALOG, CODE_SKUS, shopPrice } from "../engine/catalog.js";
import { ORDER_RE } from "../paid/order-id.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const mf = new Miniflare({ modules: true, script: "export default { fetch() { return new Response('') } }", d1Databases: ["DB"] });
const DB = await mf.getD1Database("DB");
for (const stmt of readdirSync(join(root, "migrations")).filter((f) => f.endsWith(".sql")).sort()
  .flatMap((f) => readFileSync(join(root, "migrations", f), "utf8").replace(/--.*$/gm, "").split(";")).map((s) => s.trim()).filter(Boolean)) {
  await DB.prepare(stmt).run();
}
const env = { DB, ADMIN_TOKEN: "test-admin" };
let failed = 0;
const ok = (name, cond, extra = "") => { console.log(`${cond ? "通过" : "失败"}  ${name}${cond ? "" : " " + extra}`); if (!cond) failed++; };
const hit = async (action, body, { auth, e = env } = {}) => {
  const r = await onRequest({
    request: new Request(`http://127.0.0.1:8799/api/account/${action}`, {
      method: "POST", headers: { "content-type": "application/json", ...(auth ? { authorization: "Bearer " + auth } : {}) },
      body: JSON.stringify(body || {}),
    }),
    env: e, params: { action },
  });
  return { status: r.status, json: await r.json() };
};
const admin = (action, body) => hit(action, body, { auth: "test-admin" });
const redeem = (body) => hit("sku-redeem", body);
const holder = (n) => n.toString(16).padStart(2, "0").repeat(16);
const chartA = "a".repeat(64), chartB = "b".repeat(64);

// ---- 码的样子 ----
const many = Array.from({ length: 2000 }, makeCode);
ok("连抽 2000 个不重复，都能认出来", new Set(many).size === 2000 && many.every((c) => normCode(c) === c));
ok("码里没有容易看错的字，也不以 T 开头", many.every((c) => !/[01OIL]/.test(c) && c[0] !== "T" && c.length === 12));
const one = many[0];
ok("带横线、空格、小写都认", normCode(showCode(one).toLowerCase()) === one && normCode(` ${one.slice(0, 4)} ${one.slice(4)} `) === one);
const swapAt = 5;
const swapped = one.slice(0, swapAt) + one[swapAt + 1] + one[swapAt] + one.slice(swapAt + 2);
const typo = one.slice(0, 3) + (one[3] === "A" ? "B" : "A") + one.slice(4);
ok("打错一个字、相邻两个字对调都认得出", normCode(typo) === null && (one[swapAt] === one[swapAt + 1] || normCode(swapped) === null));
ok("订单号不会被当成兑换码", normCode("TM" + "A".repeat(10)) === null && !ORDER_RE.test(one));
ok("能做码的商品都有平台售价，且扣 0.6% 后不少于网站价", CODE_SKUS.length >= 5 && CODE_SKUS.every((id) => {
  const s = CATALOG[id];
  return Math.floor(s.shop * 0.994) >= s.fen && (!s.early || Math.floor(s.early.shop * 0.994) >= s.early.fen);
}));
ok("预售期内按预售价卖码", shopPrice("yearBook", Date.parse("2027-01-10T00:00:00Z")) === 9900 && shopPrice("yearBook", Date.parse("2027-02-10T00:00:00Z")) === 12900);
ok("合盘、命盘这些不做码", !CODE_SKUS.includes("pair") && !CODE_SKUS.includes("plate") && !CODE_SKUS.includes("month"));

// ---- 后台 ----
ok("没有口令生成不了", (await hit("code-make", { sku: "life", count: 1, batch: "x" })).status === 403);
ok("口令不对生成不了", (await hit("code-make", { sku: "life", count: 1, batch: "x" }, { auth: "wrong" })).status === 403);
ok("不能做码的商品不给生成", (await admin("code-make", { sku: "pair", count: 1, batch: "x" })).json.code === "sku_not_found");
ok("数量有上限", (await admin("code-make", { sku: "life", count: 501, batch: "x" })).json.code === "bad_count");
ok("批次名要规整", (await admin("code-make", { sku: "life", count: 1, batch: "a b/c" })).json.code === "bad_batch");
const lifeBatch = await admin("code-make", { sku: "life", count: 5, batch: "xhs-life-1" });
const lifeCodes = lifeBatch.json.codes || [];
ok("生成一批，售价默认用 shop", lifeBatch.status === 200 && lifeCodes.length === 5 && lifeBatch.json.saleFen === 20000 && lifeCodes.every((c) => /^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/.test(c)));
const stored = await DB.prepare("SELECT code_hash, tail FROM redeem_codes").all();
ok("服务器只存摘要和最后 4 位", stored.results.length === 5 && stored.results.every((r) => /^[0-9a-f]{64}$/.test(r.code_hash) && r.tail.length === 4) && !JSON.stringify(stored.results).includes(normCode(lifeCodes[0])));
const priced = await admin("code-make", { sku: "book", count: 2, batch: "xy-book-1", saleFen: 6500 });
ok("可以改平台售价", priced.json.saleFen === 6500 && priced.json.codes.length === 2);

// ---- 兑换 ----
const [L1, L2, L3, L4, L5] = lifeCodes;
ok("打错的码直接说输错", (await redeem({ code: "ABCD-EFGH-JKMN", holder: holder(1), chartKey: chartA })).json.code === "bad_redeem_code");
const fake = makeCode();
ok("没有这个码", (await redeem({ code: fake, holder: holder(1), chartKey: chartA })).json.code === "redeem_code_not_found");
ok("绑盘的商品没有盘就问要盘", (await redeem({ code: L1, holder: holder(1) })).json.code === "chart_required");
const ask = await redeem({ code: L1, holder: holder(1), chartKey: chartA });
ok("先问一次：说是什么，不用掉码", ask.status === 200 && ask.json.code.sku === "life" && ask.json.code.state === "new" && ask.json.code.chart === true && ask.json.code.credit === 0 && !ask.json.order);
ok("问过以后码还是新的", (await DB.prepare("SELECT COUNT(*) AS n FROM redeem_codes WHERE status = 'new'").first()).n === 7);
const used = await redeem({ code: L1, holder: holder(1), chartKey: chartA, confirm: true });
ok("确认后开通：生成已开通的订单，按网站价记", used.status === 200 && used.json.code.state === "used" && used.json.order.status === "paid" && used.json.order.fen === 19800 && ORDER_RE.test(used.json.order.id) && used.json.mine.charts[chartA].life === 1);
const lifeRow = await DB.prepare("SELECT status, order_id FROM redeem_codes WHERE tail = ?").bind(normCode(L1).slice(-4)).first();
ok("码记下兑换出的订单号", lifeRow.status === "used" && lifeRow.order_id === used.json.order.id);
ok("内容接口认这张订单", (await hit("sku-mine", { holder: holder(1) })).json.mine.charts[chartA].life === 1);
ok("同一张盘再兑一生命书，说已经能看", (await redeem({ code: L2, holder: holder(1), chartKey: chartA })).json.code === "already_owned");
ok("全部大运的码用在有一生命书的盘上，也说已经能看", (await redeem({ code: priced.json.codes[0], holder: holder(1), chartKey: chartA })).json.code === "already_owned");

// 同一个码再输一次：等于找回
const again = await redeem({ code: L1, holder: holder(1), chartKey: chartB });
ok("自己再输一次，只回已开通，不再开一张", again.status === 200 && again.json.code.state === "used" && again.json.order.id === used.json.order.id && (await DB.prepare("SELECT COUNT(*) AS n FROM sku_orders WHERE sku = 'life'").first()).n === 1);
const moved = await redeem({ code: L1, holder: holder(2) });
ok("别的设备输这个码，找回同一组购买", moved.status === 200 && moved.json.mine.charts[chartA].life === 1);
const third = await redeem({ code: L1, holder: holder(50) });
ok(`第 ${DEVICE_MAX + 1} 台用同一个码找回，最早打开的那台退出`, third.status === 200 && third.json.kicked === 1 && third.json.mine.charts[chartA].life === 1 && !(await hit("sku-mine", { holder: holder(1) })).json.mine.charts[chartA]);
ok("退出的那台知道自己退出了", typeof (await hit("sku-mine", { holder: holder(1) })).json.mine.outAt === "string");
for (let i = 51; i < 51 + SEAT_DAY - 2; i++) await redeem({ code: L1, holder: holder(i) });
const full = await redeem({ code: L1, holder: holder(60 + 9) });
ok("一天里换设备太多次，提示把兑换码发给我", full.status === 409 && full.json.code === "device_limit" && full.json.error.includes("兑换码"));

// 补差价的提醒：这张盘买过全部大运，再兑一生命书会多付
await DB.prepare("INSERT INTO sku_orders (id, holder_hash, sku, amount_fen, chart_key, status, created_at, paid_at) VALUES ('TMBOOK0000001', ?, 'book', 5990, ?, 'paid', ?, ?)")
  .bind(await sha(holder(60)), chartA, new Date().toISOString(), new Date().toISOString()).run();
const over = await redeem({ code: L2, holder: holder(60), chartKey: chartA });
ok("这张盘买过全部大运：告诉客人多付了多少", over.json.code.credit === 5990);
ok("换一张盘就没有多付", (await redeem({ code: L2, holder: holder(60), chartKey: chartB })).json.code.credit === 0);

// 两台设备同时点兑换，只有一台成功
const race = await Promise.all([redeem({ code: L3, holder: holder(70), chartKey: chartA, confirm: true }), redeem({ code: L3, holder: holder(71), chartKey: chartB, confirm: true })]);
const wins = race.filter((r) => r.json.order?.status === "paid" && r.json.code?.state === "used");
const paidLife = await DB.prepare("SELECT COUNT(*) AS n FROM sku_orders WHERE sku = 'life' AND holder_hash IN (?, ?)").bind(await sha(holder(70)), await sha(holder(71))).first();
ok("同一个码同时兑两次，只开通一张", paidLife.n === 1 && wins.length >= 1);

// 家人包和会员不绑盘
const fam = await admin("code-make", { sku: "family3", count: 1, batch: "xhs-fam-1" });
const famUse = await redeem({ code: fam.json.codes[0], holder: holder(80), confirm: true });
ok("家人包的码不用盘，兑换后有 3 张", famUse.status === 200 && famUse.json.code.chart === false && famUse.json.mine.slotsLeft === 3);
const mem = await admin("code-make", { sku: "yearMember", count: 1, batch: "xhs-year-1" });
const memUse = await redeem({ code: mem.json.codes[0], holder: holder(81), confirm: true });
ok("年会员的码从兑换那天算一年，还能领一本年书", memUse.status === 200 && memUse.json.mine.tier === "year" && memUse.json.mine.memberUntil > Date.now() + 364 * 86400000 && memUse.json.mine.bookGift === true);
const yb = await admin("code-make", { sku: "yearBook", count: 1, batch: "xhs-yb-1" });
const ybEarly = await redeem({ code: yb.json.codes[0], holder: holder(81), chartKey: chartA }, { e: env });
ok("年书没开卖前兑换不了", ybEarly.json.code === "not_on_sale" || Date.now() >= Date.parse("2027-01-01T00:00:00+08:00"));
const ybAsk = await hit("sku-redeem", { code: yb.json.codes[0], holder: holder(81), chartKey: chartA }, { e: { ...env, TEST_NOW_MS: String(Date.parse("2027-01-05T00:00:00Z")) } });
ok("年会员还有书没领时，兑年书前提醒", ybAsk.json.code?.gift === true);

// 作废
ok("已经兑换的码不能作废，告诉订单号", (await admin("code-void", { code: L1 })).json.used === true);
ok("作废一个没用过的码", (await admin("code-void", { code: L4, note: "退款" })).json.voided === 1);
ok("作废的码兑换不了", (await redeem({ code: L4, holder: holder(90), chartKey: chartA })).json.code === "redeem_code_void");
ok("整批作废只动没用过的", (await admin("code-void", { batch: "xhs-life-1" })).json.voided === 2 && (await redeem({ code: L5, holder: holder(90), chartKey: chartA })).json.code === "redeem_code_void");
const found = await admin("code-find", { code: L1 });
ok("查码看得到批次、订单号和订单状态", found.json.code.batch === "xhs-life-1" && found.json.code.orderId === used.json.order.id && found.json.code.orderStatus === "paid");

// 撤回兑换出的订单：内容收回，码不能再用
await admin("revoke", { orderId: used.json.order.id });
ok("撤回订单后内容收回", !(await hit("sku-mine", { holder: holder(1) })).json.mine.charts[chartA]?.life);
ok("撤回后码也不能再兑一次", (await redeem({ code: L1, holder: holder(91), chartKey: chartB, confirm: true })).json.order?.status === "revoked");

// 对账
const stats = (await admin("code-stats")).json.batches;
const lifeStat = stats.find((b) => b.batch === "xhs-life-1");
ok("对账：一批里兑换、作废、没用各多少", lifeStat.total === 5 && lifeStat.used === 2 && lifeStat.void === 3 && lifeStat.new === 0 && lifeStat.usedFen === 40000);

// 加了 CODE_SECRET：新码用带密钥的摘要存，之前生成的码照样能用
const secretEnv = { ...env, CODE_SECRET: "test-secret" };
const before = await admin("code-make", { sku: "book", count: 1, batch: "before-secret" });
const keyed = await hit("code-make", { sku: "book", count: 1, batch: "after-secret" }, { auth: "test-admin", e: secretEnv });
const plainHash = await sha(`code|${normCode(keyed.json.codes[0])}`);
ok("加了密钥后，库里存的不是普通摘要", !(await DB.prepare("SELECT 1 AS n FROM redeem_codes WHERE code_hash = ?").bind(plainHash).first()) && (await DB.prepare("SELECT COUNT(*) AS n FROM redeem_codes WHERE batch = 'after-secret'").first()).n === 1);
ok("加了密钥后，新码和之前的码都能兑换", (await hit("sku-redeem", { code: keyed.json.codes[0], holder: holder(95), chartKey: chartB }, { e: secretEnv })).json.code?.state === "new" && (await hit("sku-redeem", { code: before.json.codes[0], holder: holder(95), chartKey: chartB }, { e: secretEnv })).json.code?.state === "new");
ok("没有密钥认不出带密钥的码", (await redeem({ code: keyed.json.codes[0], holder: holder(95), chartKey: chartB })).json.code === "redeem_code_not_found");
ok("批次名不能带点和斜杠，不会被当成别处的文件路径", (await admin("code-make", { sku: "life", count: 1, batch: ".." })).json.code === "bad_batch" && (await admin("code-make", { sku: "life", count: 1, batch: "a/b" })).json.code === "bad_batch");

// 网页和说明
const ui = readFileSync(join(root, "src/ui/15-buy.js"), "utf8");
ok("定价里能兑换", ui.includes("sku-redeem") && ui.includes("兑换码或订单号"));
ok("兑换前在页面上认出打错的码，和服务器同一套校验", ui.includes("normCode(text)") && readFileSync(join(root, "src/ui/00-setup.js"), "utf8").includes("normCode") && readFileSync(join(root, "paid/redeem.js"), "utf8").includes('from "../engine/catalog.js"'));
ok("确认前给人看是哪张盘，确认后才用掉", ui.includes("chartLine(paidReg?.chart)") && ui.includes("redeem(ask.code, true)") && ui.includes("兑换到这张盘"));
ok("说明写进 paid/README", readFileSync(join(root, "paid/README.md"), "utf8").includes("## 兑换码"));

async function sha(text) { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join(""); }

await mf.dispose();
console.log(failed ? `\n${failed} 项失败` : "\n全部通过");
process.exit(failed ? 1 : 0);
