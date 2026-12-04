import { ok, done, testDb, root } from "./test-kit.mjs";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { onRequest } from "../functions/api/account/[action].js";
import { onRequestPost as contentPost } from "../functions/api/content/[module].js";
import { onRequestPost as funnelPost } from "../functions/api/funnel.js";
import { SKU_PACKS, holderHasPaid, priceNote, DEVICE_MAX, SEAT_DAY } from "../paid/sku-pay.js";
import { CATALOG } from "../engine/catalog.js";
import { ORDER_RE, allocOrderId, randomOrderId } from "../paid/order-id.js";
import { chartKeyOf } from "../paid/entitlement.js";
import { roundChars } from "../paid/themes-full.js";

const { mf, DB } = await testDb();
const env = { DB, ADMIN_TOKEN: "test-admin" };
const BASE = "http://127.0.0.1:8799";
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
ok("页面和服务器共用一份价目", src.includes("const SKUS = CATALOG") && Object.entries(SKU_PACKS).every(([id, p]) => CATALOG[id].fen === p.fen && CATALOG[id].name === p.name));
ok("定价里可以查订单", src.includes("兑换或找回") && src.includes("sku-lookup") && src.includes("sku-mine") && src.includes("换设备时，用订单号找回。同时最多 ${DEVICES} 台设备能看。"));
ok("等核对的单存在浏览器里，可以同时等几张", src.includes("localStorage.setItem(PAY_WAIT") && src.includes("const waitAdd") && !src.includes("sessionStorage.setItem(PAY_WAIT"));
ok("窗口关着时开通，打开窗口停在已开通", /useSlot\(paidShow,[\s\S]{0,80}done:\s*order/.test(readFileSync(join(root, "src/ui/10-account.js"), "utf8")) && /useState\(\s*shown\s*\?\s*"done"/.test(src));
ok("已开通那一屏看过就不再查这张单", src.includes('useWhenTrue(phase === "done", () => { track("opened"); if (slip?.id) waitDrop(slip.id); })'));
{
  const gapSrc = src.match(/const askGap = (\(w\) => \{[^\n]+\});/)?.[1];
  const askGap = gapSrc && new Function(`return ${gapSrc}`)();
  const room = Number(readFileSync(join(root, "functions/api/account/[action].js"), "utf8").match(/action === "sku-status" \? (\d+)/)?.[1]);
  let polls = 0;
  if (askGap) {
    const realNow = Date.now;
    try { for (let t = 0, at = 0; t < 3600e3; polls++) { Date.now = () => at + t; t += askGap({ at }); } } finally { Date.now = realNow; }
  }
  ok("等核对一小时，网页查单次数在服务器给 sku-status 的限制以内，等开通时查得到", polls > 0 && room > 0 && polls * 3 <= room);
}
ok("付费遮挡只有一种样子，没有本机预览切换", !/wall-pick|bazi-wall-preview|data-wall/.test(src));
const botFile = fileURLToPath(new URL("../../../lintingmoon-contact/src/bazi.js", import.meta.url));
const bot = existsSync(botFile) ? readFileSync(botFile, "utf8") : null;
if (!bot) console.log("跳过  和机器人的订单号规则（这台电脑上没有 lintingmoon-contact）");
const botOrder = bot?.match(/const ORDER = (\/\^TM\[0-9A-Z\]\{6,30\}\$\/);/);
const botButton = bot?.match(/isBaziCallback = \(data\) => (\/\^b\[zkuv\]:TM\[0-9A-Z\]\{6,30\}\$\/)/);
if (bot) ok("和机器人的订单号规则一致", botOrder?.[1] === ORDER_RE.toString());
const buttonRe = bot ? new RegExp(botButton[1].slice(1, -1)) : /^b[zkuv]:TM[0-9A-Z]{6,30}$/;
const drawn = new Set();
for (let i = 0; i < 300; i++) drawn.add(randomOrderId());
ok("连抽 300 个都不重复，并且机器人认得出", drawn.size === 300 && [...drawn].every((id) => ORDER_RE.test(id) && buttonRe.test("bz:" + id) && buttonRe.test("bk:" + id)));
const stuck = "TM" + "A".repeat(12);
await DB.prepare("INSERT INTO sku_orders (id, holder_hash, sku, amount_fen, status, created_at) VALUES (?, 'h', 'themes', 1990, 'pending', ?)").bind(stuck, new Date().toISOString()).run();
let drawN = 0;
const queue = [stuck, "TM" + "B".repeat(12)];
const freshId = await allocOrderId({ DB }, () => queue[drawN++]);
ok("和已有订单重号就换一个", freshId === "TM" + "B".repeat(12));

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
ok("开通页的单带着名称（单次购买的单没有 title，不能显示成 undefined）", list.json.orders.length > 0 && list.json.orders.every((o) => typeof o.name === "string" && o.name && !/undefined/.test(o.name)));
ok("开通页只读名称，不读旧单的 title", /o\.name \|\| o\.sku/.test(readFileSync(new URL("../admin.html", import.meta.url), "utf8")) && !/o\.title/.test(readFileSync(new URL("../admin.html", import.meta.url), "utf8")));
ok("开通后客人查到已开通", (await hit("grant", { orderId: id2 }, { auth: env.ADMIN_TOKEN })).json.granted === true && (await hit("sku-status", { id: id2, holder })).json.order?.status === "paid");
ok("撤回后客人查到已撤回", (await hit("revoke", { orderId: id2 }, { auth: env.ADMIN_TOKEN })).json.revoked === true && (await hit("sku-status", { id: id2, holder })).json.order?.status === "revoked");

const fresh = (await hit("sku-order", { sku: "month", holder }, { e: { DB } })).json.order;
ok("没对上可以关掉", (await hit("revoke", { orderId: fresh.id }, { auth: env.ADMIN_TOKEN })).json.closed === true && (await hit("sku-status", { id: fresh.id, holder }, { e: { DB } })).status === 404);

for (const t of ["orders", "credit_log", "unlocks", "extra_credits", "member_periods", "order_claims", "order_revokes", "invites", "invite_codes", "invite_redeems", "welcome_gifts"]) {
  ok(`旧表 ${t} 已删（migrations/0025）`, !(await DB.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").bind(t).first()));
}
ok("users 表没有次数这一列", !(await DB.prepare("SELECT 1 FROM pragma_table_info('users') WHERE name = 'credits'").first()));

const CHART = { sex: "女", pillars: { year: { gan: "丙", zhi: "子" }, month: { gan: "乙", zhi: "未" }, day: { gan: "戊", zhi: "戌" }, hour: { gan: "辛", zhi: "酉" } }, dayun: [{ gz: "丙申", startAge: 5 }], birthYear: 1996, currentYear: 2026, currentGz: "丙午" };
const read = async (extra, e = { DB, ACCOUNT_OPEN: "1", MAIL_DEV: "1" }) => {
  const r = await contentPost({
    request: new Request(`${BASE}/api/content/themes`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...CHART, ...extra }) }),
    env: e, params: { module: "themes" },
  });
  return { status: r.status, json: await r.json() };
};
const mine = await chartKeyOf(CHART);
ok("没开通不给完整版", (await read({})).json.need === "sku");
const peeked = await read({ peek: true });
const peekBody = peeked.json.content || {};
ok("没付款只给遮挡开头", peeked.status === 200 && peeked.json.peek === true && !peekBody.career?.basis && peekBody.today?.note && !peekBody.today.date && !peekBody.today.gz && !peekBody.today.weather && peekBody.today.note.split("。").filter(Boolean).length <= 3 && !peekBody.comfort && !peekBody.combos && (peekBody.months?.list || []).length <= 5 && (peekBody.career?.deep?.length || peekBody.months?.list?.length));
const tooLong = (s) => /[。；！？]./.test(String(s || ""));
ok("没付款时每段只发第一句", !tooLong(peekBody.today?.note) && !(peekBody.stages || []).some((s) => tooLong(s.career) || tooLong(s.love) || tooLong(s.mind)) && !(peekBody.months?.list || []).some((m) => tooLong(m.note)) && !tooLong(peekBody.career?.deep?.[0]) && !peekBody.career?.year && (peekBody.stages || []).length <= 3 && (peekBody.months?.list || []).length <= 3);
ok("字数是整数，整本比这一段多，回复里没有长文", Number.isInteger(peekBody.size?.decade) && peekBody.size.decade > 0 && Number.isInteger(peekBody.size.book) && peekBody.size.book > peekBody.size.decade && Number.isInteger(peekBody.size.month) && !peekBody.comfort);
ok("字数四舍五入取整", roundChars(1.5) === 2 && roundChars(1.4) === 1 && roundChars(0) === 0 && roundChars(1643) === 1643);
const yearId = (await hit("sku-order", { sku: "year", holder, chartKey: mine }, { e: { DB } })).json.order.id;
ok("买了今年每个月能看每个月", (await hit("grant", { orderId: yearId }, { auth: env.ADMIN_TOKEN })).json.granted === true);
const yearView = (await read({ holder })).json.content;
ok("买了今年每个月看不到四主题全文，今天只留短句", yearView.months.list.length > 5 && !yearView.career?.basis && yearView.today?.note && !yearView.today.date && !yearView.today.gz && yearView.today.note.split("。").filter(Boolean).length <= 3);
const themeId = (await hit("sku-order", { sku: "themes", holder, chartKey: mine }, { e: { DB } })).json.order.id;
await hit("grant", { orderId: themeId }, { auth: env.ADMIN_TOKEN });
const themeView = (await read({ holder })).json.content;
ok("买了四主题能看全文，看不到长信", !!themeView.career?.basis && !themeView.comfort);
ok("买过的项目认得出，没买的认不出", await holderHasPaid({ DB }, holder, ["themes"], [mine]) && !(await holderHasPaid({ DB }, holder, ["pair"], [mine])) && !(await holderHasPaid({ DB }, other, ["themes"], [mine])));
ok("别人的凭证拿不到正文", (await read({ holder: other })).json.need === "sku");
const phone = "12".repeat(16);
const pend = (await hit("sku-order", { sku: "pair", holder, chartKey: mine }, { e: { DB } })).json.order;
ok("没开通的单只能看状态，不能在别的设备上取消", (await hit("sku-lookup", { id: pend.id, holder: phone })).json.order?.status === "pending" && (await hit("sku-cancel", { id: pend.id, holder: phone })).status === 404);
ok("订单号不对", (await hit("sku-lookup", { id: "不是订单", holder: phone })).status === 400);
ok("没有这张订单", (await hit("sku-lookup", { id: "TM" + "Z".repeat(12), holder: phone })).status === 404);
const looked = await hit("sku-lookup", { id: themeId, holder: other });
ok("用订单号能查到已开通", looked.status === 200 && looked.json.order?.status === "paid" && looked.json.order?.name === "事业、财运、感情、人际");
ok("查出之后这台设备能看正文", !!(await read({ holder: other })).json.content?.career?.basis);
ok("原来的设备还看得到", !!(await read({ holder })).json.content?.career?.basis);
const decadeId = (await hit("sku-order", { sku: "decade", holder: other, chartKey: mine }, { e: { DB } })).json.order.id;
ok("换设备之后新买的，原来的设备也能认", (await hit("grant", { orderId: decadeId }, { auth: env.ADMIN_TOKEN })).json.granted === true && await holderHasPaid({ DB }, holder, ["decade"], [mine]));
const bookId = (await hit("sku-order", { sku: "book", holder: phone, chartKey: mine }, { e: { DB } })).json.order.id;
await hit("grant", { orderId: bookId }, { auth: env.ADMIN_TOKEN });
const third = await hit("sku-lookup", { id: themeId, holder: phone });
ok("第三台找回：两组并在一起，最早打开的下单那台退出", third.json.order?.status === "paid" && third.json.kicked === 1 && await holderHasPaid({ DB }, phone, ["themes"], [mine]) && await holderHasPaid({ DB }, other, ["book"], [mine]) && !(await holderHasPaid({ DB }, holder, ["themes"], [mine])));
ok("退出的设备打开页面时知道自己退出了，组里的不会", typeof (await hit("sku-mine", { holder })).json.mine?.outAt === "string" && (await hit("sku-mine", { holder: phone })).json.mine?.outAt === null);
const back = await hit("sku-lookup", { id: themeId, holder });
ok("退出的设备再输订单号能回来，顶掉另一台最早的", back.json.kicked === 1 && await holderHasPaid({ DB }, holder, ["themes"], [mine]) && await holderHasPaid({ DB }, holder, ["book"], [mine]) && !(await holderHasPaid({ DB }, other, ["themes"], [mine])) && await holderHasPaid({ DB }, phone, ["themes"], [mine]));
ok("回来以后不再提示退出", (await hit("sku-mine", { holder })).json.mine?.outAt === null);
ok("已经在组里的设备再查一次，不顶掉谁", (await hit("sku-lookup", { id: themeId, holder: phone })).json.kicked === 0 && await holderHasPaid({ DB }, holder, ["themes"], [mine]));
const seeing = (await Promise.all([holder, other, phone].map((h) => holderHasPaid({ DB }, h, ["themes"], [mine])))).filter(Boolean).length;
ok(`任何时候最多 ${DEVICE_MAX} 台能看`, DEVICE_MAX === 2 && seeing === DEVICE_MAX);
const acctSrc = readFileSync(join(root, "src/ui/10-account.js"), "utf8");
const legal = readFileSync(join(root, "legal.html"), "utf8");
ok("退出的设备打开网页时，弹出“兑换或找回”并说明原因", src.includes("这台设备已经退出：同时最多 ${DEVICES} 台设备能看。可以用订单号或兑换码找回。") && /useSlot\(outShow,[\s\S]{0,80}out:\s*true/.test(acctSrc) && /useState\(!!o\?\.out\)/.test(src));
ok("找回时顶掉了别的设备，页面上说一句", src.includes("最早打开的那台设备已经退出。"));
ok("条款里的设备数和代码一致", legal.includes(`同时最多 ${DEVICE_MAX} 台设备能看`) && legal.includes(`每天最多换 ${SEAT_DAY} 次设备`) && !legal.includes("5 台设备"));
const dev = (n) => String(n).repeat(32);
const capId = "TM" + "CAP".repeat(4);
await DB.prepare("INSERT INTO sku_orders (id, holder_hash, sku, amount_fen, chart_key, status, created_at, paid_at) VALUES (?, ?, 'plate', 990, ?, 'paid', ?, ?)").bind(capId, [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(dev(1))))].map((b) => b.toString(16).padStart(2, "0")).join(""), mine, new Date().toISOString(), new Date().toISOString()).run();
for (let n = 2; n < 2 + SEAT_DAY; n++) await hit("sku-lookup", { id: capId, holder: dev(n) });
const tooMany = await hit("sku-lookup", { id: capId, holder: dev(9) });
ok(`每张订单每天最多并进 ${SEAT_DAY} 次，再换设备回固定代码`, tooMany.status === 409 && tooMany.json.code === "device_limit" && !(await holderHasPaid({ DB }, dev(9), ["plate"], [mine])));
ok("清设备要口令", (await hit("reset-devices", { orderId: capId })).status === 403);
const wiped = await hit("reset-devices", { orderId: capId }, { auth: env.ADMIN_TOKEN });
const leftCap = (await Promise.all([1, 2, 3, 4, 5].map((n) => holderHasPaid({ DB }, dev(n), ["plate"], [mine])))).filter(Boolean).length;
ok("人工清设备后只剩一台，其余要重新找回", wiped.json.reset === true && wiped.json.removed === 1 && leftCap === 1);
const bag = await hit("sku-mine", { holder });
ok("打开页面能对上已经开通的", bag.json.mine?.charts?.[mine]?.themes === 1 && bag.json.mine?.charts?.[mine]?.book === 1);
const expH = "ef".repeat(16);
const exp = (await hit("sku-order", { sku: "month", holder: expH }, { e: { DB } })).json.order;
await hit("grant", { orderId: exp.id }, { auth: env.ADMIN_TOKEN });
await DB.prepare("UPDATE sku_orders SET paid_at = ? WHERE id = ?").bind(new Date(Date.now() - 40 * 86400000).toISOString(), exp.id).run();
ok("过期的月会员不再算开通", !(await holderHasPaid({ DB }, expH, ["month", "yearMember"])));
const live = (await hit("sku-order", { sku: "month", holder: expH }, { e: { DB } })).json.order;
const liveGrant = (await hit("grant", { orderId: live.id }, { auth: env.ADMIN_TOKEN })).json;
ok("开通会员时告诉机器人商品名和到期时间", liveGrant.granted === true && liveGrant.name === "月会员" && liveGrant.until > Date.now() + 29 * 86400000);
ok("通知机器人时写明补差价、第二本和预售价", priceNote("life", 13810) === "补差价" && priceNote("decade", 2000) === "补差价" && priceNote("book", 3000) === "补差价" && priceNote("decade", 2990) === "" && priceNote("pair", 2990) === "" && priceNote("yearBook", 8800) === "第二本" && priceNote("yearBook", 9800) === "预售价" && priceNote("month", 2490) === "");
const paidAt = Date.parse((await DB.prepare("SELECT paid_at FROM sku_orders WHERE id = ?").bind(live.id).first()).paid_at);
ok("月会员从开通那天算 30 天", (await hit("sku-mine", { holder: expH })).json.mine?.memberUntil === paidAt + 30 * 86400000 && (await hit("sku-mine", { holder: expH })).json.mine?.tier === "month");
const monthSeen = (await read({ holder: expH })).json.content;
ok("月会员 ¥24.9，只含今天和近期关系", live.fen === 2490 && !!monthSeen.today?.date && !monthSeen.career?.basis && !(monthSeen.months?.list?.length > 5) && await holderHasPaid({ DB }, expH, ["month"]));
const sha256 = async (text) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const oldMonthH = "4c".repeat(16);
const oldMonthAt = new Date(Date.now() - 5 * 86400000).toISOString();
await DB.prepare("INSERT INTO sku_orders (id, holder_hash, sku, amount_fen, status, created_at, paid_at) VALUES (?, ?, 'month', 3990, 'paid', ?, ?)").bind("TM" + "M".repeat(12), await sha256(oldMonthH), oldMonthAt, oldMonthAt).run();
const oldMonthSeen = (await read({ holder: oldMonthH })).json.content;
ok("已经按 ¥39.9 开通的月会员，到期前照旧能看今天、现在这段和四主题", (await hit("sku-mine", { holder: oldMonthH })).json.mine?.tier === "monthOld" && !!oldMonthSeen.today?.date && oldMonthSeen.months.list.length > 5 && !!oldMonthSeen.career?.basis && !oldMonthSeen.comfort && await holderHasPaid({ DB }, oldMonthH, ["month"]));
ok("月会员看不了合盘", !(await holderHasPaid({ DB }, expH, ["pair"], [mine])));
const famH = "56".repeat(16);
const fam = (await hit("sku-order", { sku: "family3", holder: famH, chartKey: mine }, { e: { DB } })).json.order;
ok("家人包 3 张 ¥129，不绑下单时那张盘", fam?.fen === 12900 && !fam.chartKey);
await hit("grant", { orderId: fam.id }, { auth: env.ADMIN_TOKEN });
const famMine = (await hit("sku-mine", { holder: famH })).json.mine;
ok("家人包有 3 张，不算会员", famMine?.slotsLeft === 3 && famMine.slotsTotal === 3 && famMine.tier === "" && !famMine.memberUntil);
ok("没用额度之前看不到每一段", !(await read({ holder: famH })).json.content?.comfort);
const spent = await hit("sku-slot", { holder: famH, chartKey: mine });
const famSeen = (await read({ holder: famH })).json.content;
ok("用 1 张才能看这一盘，还剩 2 张", spent.status === 200 && spent.json.mine?.slotsLeft === 2 && spent.json.mine?.charts?.[mine]?.book === 1 && !!famSeen.comfort?.letter);
ok("同一张不重复扣", (await hit("sku-slot", { holder: famH, chartKey: mine })).json.mine?.slotsLeft === 2);
await DB.prepare("UPDATE sku_orders SET paid_at = ? WHERE id = ?").bind(new Date(Date.now() - 400 * 86400000).toISOString(), fam.id).run();
ok("家人包一年后还能用", (await hit("sku-slot", { holder: famH, chartKey: "b".repeat(64) })).json.mine?.slotsLeft === 1);
ok("用到最后一张", (await hit("sku-slot", { holder: famH, chartKey: "c".repeat(64) })).json.mine?.slotsLeft === 0);
ok("用完就不能再换", (await hit("sku-slot", { holder: famH, chartKey: "d".repeat(64) })).status === 402);
const fam5 = (await hit("sku-order", { sku: "family5", holder: famH }, { e: { DB } })).json.order;
await hit("grant", { orderId: fam5.id }, { auth: env.ADMIN_TOKEN });
ok("再买 5 张接着用，用过的不变", fam5?.fen === 19900 && (await hit("sku-mine", { holder: famH })).json.mine?.slotsLeft === 5);
ok("没有家人包不能用额度", (await hit("sku-slot", { holder: "98".repeat(16), chartKey: mine })).status === 402);
ok("高级月会员不再卖", (await hit("sku-order", { sku: "monthHigh", holder: famH }, { e: { DB } })).status === 400);
ok("旧套餐的下单接口已经删掉", (await hit("order", { pack: "one" }, { e: { DB, ACCOUNT_OPEN: "1", MAIL_DEV: "1" } })).status === 404);
const newYearH = "9a".repeat(16);
const newYear = (await hit("sku-order", { sku: "yearMember", holder: newYearH }, { e: { DB } })).json.order;
await hit("grant", { orderId: newYear.id }, { auth: env.ADMIN_TOKEN });
const newYearMine = (await hit("sku-mine", { holder: newYearH })).json.mine;
ok("年会员 ¥298，管 365 天", newYear?.fen === 29800 && newYearMine?.tier === "year" && newYearMine.memberUntil > Date.now() + 364 * 86400000);
ok("邮箱可以不留，留了要对", (await hit("sku-email", { holder: newYearH, email: "不是邮箱" })).status === 400 && (await hit("sku-email", { holder: newYearH, email: "A@Example.com" })).json.saved === true);
ok("邮箱存小写，传空就删除", (await DB.prepare("SELECT email FROM sku_contacts").first())?.email === "a@example.com" && (await hit("sku-email", { holder: newYearH, email: "" })).json.saved === false && !(await DB.prepare("SELECT email FROM sku_contacts").first()));
const funnel = (b, h = { "content-type": "application/json" }) => funnelPost({ request: new Request(`${BASE}/api/funnel`, { method: "POST", headers: h, body: JSON.stringify(b) }), env: { DB } });
ok("漏斗只收固定步骤", (await funnel({ e: "report" })).status === 204 && (await funnel({ e: "report" })).status === 204 && (await funnel({ e: "别的" })).status === 400);
const funnelRow = await DB.prepare("SELECT * FROM funnel_daily WHERE event = 'report'").first();
ok("漏斗只存日期、步骤和次数", funnelRow?.n === 2 && Object.keys(funnelRow).sort().join() === "day,event,n");
const yearH = "67".repeat(16);
const oldYearId = "TM" + "Y".repeat(12);
const yearNow = new Date().toISOString();
await DB.prepare("INSERT INTO sku_orders (id, holder_hash, sku, amount_fen, status, created_at, paid_at) VALUES (?, ?, 'yearMember', 39900, 'paid', ?, ?)").bind(oldYearId, await sha256(yearH), yearNow, yearNow).run();
const yearMine = (await hit("sku-mine", { holder: yearH })).json.mine;
const yearSeen = (await read({ holder: yearH })).json.content;
ok("已经买过的年会员按原来的范围，到明年", yearMine?.tier === "year" && yearMine.memberUntil === Date.parse(yearNow) + 365 * 86400000 && yearSeen.months.list.length > 5 && !!yearSeen.today?.date && !yearSeen.career?.basis);
const stackH = "78".repeat(16);
const stackMonth = (await hit("sku-order", { sku: "month", holder: stackH }, { e: { DB } })).json.order;
await hit("grant", { orderId: stackMonth.id }, { auth: env.ADMIN_TOKEN });
await DB.prepare("UPDATE sku_orders SET paid_at = ? WHERE id = ?").bind(new Date(Date.now() - 10 * 86400000).toISOString(), stackMonth.id).run();
const stackYear = (await hit("sku-order", { sku: "yearMember", holder: stackH }, { e: { DB } })).json.order;
await hit("grant", { orderId: stackYear.id }, { auth: env.ADMIN_TOKEN });
ok("月会员还剩几天时，年会员还没开始", (await hit("sku-mine", { holder: stackH })).json.mine?.tier === "month");
const catalogSrc = readFileSync(join(root, "engine/catalog.js"), "utf8");
ok("页面不再堆说明", src.includes("MemberCompare") && src.includes("pack-ladder") && src.includes("用家人包 · 剩") && !src.includes("高级月会员") && !src.includes("familyNote") && !src.includes("这里是付费内容"));
ok("年会员有新功能先开放", catalogSrc.includes("新功能先开放") && src.includes('toggleAttribute("data-early", tierOf(s) === "year")') && CATALOG.yearMember.perks.includes("early") && !CATALOG.month.perks.includes("early"));
ok("付费按钮保留字数，年会员领年书时不写价格", src.includes('字` : ""}${gift ? "" : ` · ${price}`}') && !src.includes("用年会员领") && !src.includes('"免费"'));
const drop = (await hit("sku-order", { sku: "month", holder }, { e: { DB } })).json.order;
await hit("grant", { orderId: drop.id }, { auth: env.ADMIN_TOKEN });
await hit("revoke", { orderId: drop.id }, { auth: env.ADMIN_TOKEN });
const stranger = "34".repeat(16);
const seen = await hit("sku-lookup", { id: drop.id, holder: stranger });
ok("撤回的单查得到，但认领不了别的购买", seen.json.order?.status === "revoked" && !(await holderHasPaid({ DB }, stranger, ["themes"], [mine])));

{
  const mh = "ef".repeat(16), sent = [], afterResponse = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { if (String(url).includes("resend")) { sent.push(JSON.parse(init.body)); return new Response("{}"); } return realFetch(url, init); };
  const me = { ...env, RESEND_API_KEY: "k", MAIL_FROM: "白话命书 <noreply@example.com>" };
  const grantVia = (orderId) => onRequest({ request: new Request(`${BASE}/api/account/grant`, { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + env.ADMIN_TOKEN }, body: JSON.stringify({ orderId }) }), env: me, params: { action: "grant" }, waitUntil: (p) => afterResponse.push(p) });
  await DB.prepare("DELETE FROM rate_limits").run();
  const o1 = (await hit("sku-order", { sku: "themes", holder: mh, chartKey: chart }, { e: { DB } })).json.order;
  await hit("sku-paid", { id: o1.id, holder: mh }, { e: { DB } });
  await grantVia(o1.id); await Promise.all(afterResponse.splice(0));
  ok("没留邮箱，开通时不发信", sent.length === 0);
  await hit("revoke", { orderId: o1.id }, { auth: env.ADMIN_TOKEN });
  await hit("sku-email", { holder: mh, email: "Me@Example.com" });
  const o2 = (await hit("sku-order", { sku: "themes", holder: mh, chartKey: chart }, { e: { DB } })).json.order;
  await hit("sku-paid", { id: o2.id, holder: mh }, { e: { DB } });
  await grantVia(o2.id); await Promise.all(afterResponse.splice(0));
  ok("留了邮箱，开通后发一封开通邮件", sent.length === 1 && sent[0].to === "me@example.com" && sent[0].text.includes(o2.id) && sent[0].subject.includes("已开通"));
  await grantVia(o2.id); await Promise.all(afterResponse.splice(0));
  ok("重复点开通不重复发信", sent.length === 1);
  globalThis.fetch = realFetch;
  await hit("sku-email", { holder: mh, email: "" });
}
const preview = await read({}, { DB, PAID_PREVIEW: "1" });
ok("本机预览仍给完整版", preview.status === 200 && !!preview.json.content?.today && !!preview.json.content?.career?.basis);

const todayRead = async (holder, nowMs, ip) => {
  const r = await contentPost({
    request: new Request(`${BASE}/api/content/todayOpen`, { method: "POST", headers: { "content-type": "application/json", ...(ip ? { "x-tm-client-ip": ip } : {}) }, body: JSON.stringify({ ...CHART, ...(holder ? { holder } : {}) }) }),
    env: { DB, ACCOUNT_OPEN: "1", MAIL_DEV: "1", TEST_NOW_MS: String(nowMs) }, params: { module: "todayOpen" },
  });
  return { status: r.status, json: await r.json() };
};
const T0 = Date.UTC(2026, 10, 12, 4), DAY_MS = 86400000, trial = "c".repeat(32);
ok("不带设备凭证不给今天", (await todayRead(null, T0)).status === 400);
ok("新设备第一天能看今天", (await todayRead(trial, T0)).json.content?.note?.length > 0);
ok("第七天还能看", (await todayRead(trial, T0 + 6 * DAY_MS)).status === 200);
const day8 = await todayRead(trial, T0 + 7 * DAY_MS);
ok("第八天回固定代码，要开通", day8.status === 402 && day8.json.need === "sku" && day8.json.code === "sku_required");
ok("把时间拨回去也不重新算", (await DB.prepare("SELECT COUNT(*) AS n FROM today_trials").first()).n === 1 && (await todayRead(trial, T0 + 30 * DAY_MS)).status === 402);
let made = 0;
for (let i = 0; i < 22; i++) if ((await todayRead(i.toString(16).padStart(32, "d"), T0, "203.0.113.9")).status === 200) made++;
ok("同一个来源一天最多开始 20 个新试用", made === 20);

{
  const rh = "aa".repeat(16);
  const ym = (await hit("sku-order", { sku: "yearMember", holder: rh }, { e: { DB } })).json.order;
  const fm = (await hit("sku-order", { sku: "family3", holder: rh }, { e: { DB } })).json.order;
  await hit("grant", { orderId: ym.id }, { auth: env.ADMIN_TOKEN });
  await hit("grant", { orderId: fm.id }, { auth: env.ADMIN_TOKEN });
  const keys = Array.from({ length: 5 }, (_, i) => String(i + 1).repeat(64));
  const gifts = await Promise.all(keys.slice(0, 3).map((k) => hit("sku-gift", { holder: rh, chartKey: k })));
  const giftRows = await DB.prepare("SELECT COUNT(*) AS n FROM sku_orders WHERE sku = 'yearBook' AND amount_fen = 0 AND chart_key IN (?, ?, ?)").bind(keys[0], keys[1], keys[2]).first();
  ok("年会员赠书并发请求只领出一本", gifts.filter((r) => r.status === 200).length === 1 && giftRows.n === 1);
  const slots = await Promise.all(keys.map((k) => hit("sku-slot", { holder: rh, chartKey: k })));
  const slotRows = await DB.prepare("SELECT COUNT(*) AS n FROM sku_slots WHERE order_id = ?").bind(fm.id).first();
  ok("家人包并发扣额度不超过总名额", slots.filter((r) => r.status === 200).length === 3 && slotRows.n === 3);
}

{
  const { trialOpen, lookupSkuOrder } = await import("../paid/sku-pay.js");
  const broken = { DB: { prepare() { throw new Error("no such table: today_trials"); } } };
  ok("没跑 0020 或数据库出错时，前 7 天的今天照常打开", (await trialOpen(broken, "e".repeat(32), "203.0.113.50")).ok === true);
  const owner = "ee".repeat(16), phone2 = "ef".repeat(16), key = "e".repeat(64);
  const o = (await hit("sku-order", { sku: "themes", holder: owner, chartKey: key }, { e: { DB } })).json.order;
  await hit("grant", { orderId: o.id }, { auth: env.ADMIN_TOKEN });
  const noSeats = { prepare: (sql) => { if (/sku_seats/.test(sql)) throw new Error("no such table: sku_seats"); return DB.prepare(sql); }, batch: (list) => DB.batch(list) };
  const found = await lookupSkuOrder({ DB: noSeats }, { id: o.id, holder: phone2 });
  ok("没跑 0022 时找回照常，设备数先不限", found.order?.status === "paid" && found.kicked === 0 && await holderHasPaid({ DB }, phone2, ["themes"], [key]));
  const gh = "f1".repeat(16);
  const gOrder = (await hit("sku-order", { sku: "yearMember", holder: gh }, { e: { DB } })).json.order;
  await DB.prepare("UPDATE sku_orders SET amount_fen = 12345 WHERE id = ?").bind(gOrder.id).run();
  await hit("grant", { orderId: gOrder.id }, { auth: env.ADMIN_TOKEN });
  ok("年会员改价以后，按别的价买的照样能领年书", (await hit("sku-mine", { holder: gh })).json.mine?.bookGift === true);
}

await done(mf);
