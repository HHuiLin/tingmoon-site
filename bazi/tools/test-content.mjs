// 素材库和内容权限：真实素材过检查；检查规则本身能发现问题；页面和服务器的开通规则一致；新模块只登记不改接口。
import { ok, done, testDb, root } from "./test-kit.mjs";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { checkContent, makeCharts } from "./check-content.mjs";
import { CATALOG, LEGACY, OPEN_BY, opensWith } from "../engine/catalog.js";
import { themesFor, themesFull, todayOf } from "../paid/themes-full.js";
import { Phenology } from "../engine/tyme4ts.js";
import { BOOKS } from "../server/shelf-books.js";
import { gzGods } from "../engine/themes.js";
import { MODULES } from "../paid/registry.js";
import { LAYERS, contentEntry, reviewed, monthOneId } from "../paid/content/index.js";
import { liuyueOf } from "../engine/luck.js";
import { onRequestPost as contentPost } from "../functions/api/content/[module].js";
import { createSkuOrder, grantSkuOrder, skuMine, spendBookGift } from "../paid/sku-pay.js";
import { chartKeyOf } from "../paid/entitlement.js";
import { yearbookFull, yearbookSample, yearbookSize } from "../paid/yearbook.js";
import { pairWeeks } from "../paid/pair-full.js";
import { ERROR_PREFIXES, withCode } from "../server/error-codes.js";
import { approve, merge, parse, render } from "./content-md.mjs";
import { repOfChart } from "../engine/pair.js";
import { paiPan } from "../engine/bazi.js";
import { lifeFull, lifeSize } from "../paid/life-book.js";
import { voiceProblems, READING } from "./check-voice.mjs";
import { wordHits } from "../../tools/writing-rules.mjs";
import { TERMS } from "../engine/terms.js";
import { SHENSHA_ALL } from "../engine/shensha.js";


// 真实素材
const charts = makeCharts();
const real = checkContent(undefined, charts);
ok("真实素材没有问题", real.problems.length === 0, real.problems.join("\n"));
// 临时把一条标为未审定，不依赖哪些素材已经审完
const sample = Object.values(LAYERS)[0].entries[0];
const sampleOk = sample.ok;
sample.ok = false;
ok("没审定的条目取不到", reviewed(sample.id) === null);
ok("没审定的条目本机预览能取到", contentEntry(sample.id, { preview: true }) === sample);
sample.ok = true;
ok("审定后的条目能取到", reviewed(sample.id) === sample);
sample.ok = sampleOk;

// 性格卡上的日柱第一句：60 条都能取到，只给第一句，没审定时不给
const dayLineOf = (gz) => MODULES.dayLine.build(null, "男", { pillars: { day: { gan: gz[0], zhi: gz[1] } } });
const dayEntries = LAYERS.rizhu.entries;
ok("日柱第一句免费，不用开通", MODULES.dayLine.open === true && !MODULES.dayLine.forSkus);
ok("60 条日柱都只给第一句", dayEntries.length === 60 && dayEntries.every((e) => {
  const gz = e.id.slice("rizhu.".length);
  const { first } = dayLineOf(gz);
  return first.startsWith(`${gz}日的人`) && first.endsWith("。") && first.split("。").length === 2 && e.body.startsWith(first) && first.length < e.body.length;
}), dayEntries.map((e) => dayLineOf(e.id.slice("rizhu.".length)).first).join("\n"));
const dayRow = dayEntries[0], dayRowOk = dayRow.ok;
dayRow.ok = false;
ok("没审定的日柱不给第一句", dayLineOf(dayRow.id.slice("rizhu.".length)).first === "");
dayRow.ok = dayRowOk;

// 检查规则
const entry = (id, body, more = {}) => ({ id, body, src: "测试", ok: true, ...more });
const layer = (entries, more = {}) => ({ t: { title: "测试", entries, release: true, pick: () => ({ 章: entries.map((e) => e.id).filter((id) => !id.startsWith("skip")) }), ...more } });
const few = charts.slice(0, 6);
const finds = (name, layers, word) => { const { problems } = checkContent(layers, few); ok(`发现${name}`, problems.some((p) => p.includes(word)), problems.join("；") || "没有报告"); };
finds("禁用词", layer([entry("a", "这件事一定会成功。")]), "禁用词");
finds("身体感动词", layer([entry("a", "这个问题让你吃不消。")]), "身体感动词");
ok("人工放行的词不报告", !checkContent(layer([entry("a", "一起吃饭很开心，心情也很好。", { allow: ["吃"] })]), few).problems.some((p) => p.includes("身体感动词")));
finds("负面标签", layer([entry("a", "你不是读书的料。")]), "负面标签");
finds("来源为空", layer([entry("a", "一段文字。", { src: "" })]), "来源为空");
finds("id 重复", layer([entry("a", "一段文字。"), entry("a", "另一段。")]), "id 重复");
finds("整段重复", layer([entry("a", "完全一样的文字。"), entry("b", "完全一样的文字。")]), "整段重复");
finds("季节词", layer([entry("a", "立春之后可以开始。")], { noSeason: true }), "季节词");
finds("未审定", layer([entry("a", "一段文字。", { ok: false })]), "未审定");
finds("缺文字", { t: { title: "测试", entries: [], release: false, pick: () => ({ 章: ["没有这条"] }) } }, "缺文字");
const sameEveryBook = checkContent(layer([entry("a", "每本都读到这句话，内容完全相同。")]), few).problems;
ok("重合超过门槛能发现", sameEveryBook.some((p) => p.includes("重合超过")));

// 开通规则：把改动前的写法留在这里，所有组合都要一样
const once = ["plate", "year", "themes", "decade", "book"];
// 2026-11-11 起新开的月会员只含今天和近期关系；之前按 ¥39.9 开通的（monthOld）照旧
const old = (c, tier, id) => {
  const month = tier === "monthOld", legacy = tier === "year";
  if (id === "today" || id === "month") return month || legacy || tier === "month";
  if (id === "plate") return month || !!(c.plate || c.themes || c.decade || c.book);
  if (id === "year") return month || legacy || !!(c.year || c.themes || c.decade || c.book);
  if (id === "themes") return month || !!(c.themes || c.decade || c.book);
  if (id === "decade") return month || !!(c.decade || c.book);
  if (id === "book") return !!c.book;
  return false;
};
const buy = readFileSync(join(root, "src/ui/15-buy.js"), "utf8");
const body = buy.slice(buy.indexOf("function covers("), buy.indexOf("function grantOwn("));
const covers = new Function("tierOf", "CATALOG", "opensWith", `${body}; return covers;`)((s) => s.tier || "free", CATALOG, opensWith);
let same = true;
for (let mask = 0; mask < 32; mask++) {
  const c = Object.fromEntries(once.filter((_, i) => mask & (1 << i)).map((k) => [k, 1]));
  for (const tier of ["free", "month", "monthOld", "year"]) {
    for (const id of [...once, "today", "month", "nothing"]) {
      if (covers({ tier, charts: { k: c } }, "k", id) !== old(c, tier, id)) same = false;
    }
  }
}
ok("页面的开通规则和改动前完全一致", same);
ok("合盘按命盘单独算", covers({ pairs: { k: 1 } }, "k", "pair") === true && covers({ pairs: { k: 1 } }, "x", "pair") === false);
ok("OPEN_BY 里的项目都在目录里", Object.values(OPEN_BY).flat().every((s) => CATALOG[s] || LEGACY[s]));

const full = {
  career: { a: "正文" }, wealth: { a: "正文" }, love: { a: "正文" }, people: { a: "正文" },
  months: { list: [] }, today: { text: "今天的正文。" },
  stages: [{ now: true, text: "这一段" }, { now: false, text: "另一段" }], combos: "组合", comfort: "长信",
};
let serverSame = true;
const skuNames = [...once, "month", "monthOld", "yearMember"];
for (let mask = 0; mask < 256; mask++) {
  const skus = skuNames.filter((_, i) => mask & (1 << i));
  const set = new Set(skus);
  const month = set.has("monthOld"), legacy = set.has("yearMember"), book = set.has("book");
  const decade = book || month || set.has("decade"), themes = decade || set.has("themes"), year = themes || legacy || set.has("year");
  const out = themesFor(full, skus);
  const good = (out.months === full.months) === year && (out.today === full.today) === (month || legacy || set.has("month")) && (out.career === full.career) === themes
    && (out.combos === "组合") === book && (book ? out.stages === full.stages : decade ? out.stages.length === 1 && out.stages[0] === full.stages[0] : true);
  if (!good) serverSame = false;
}
ok("服务器的开通规则和改动前完全一致", serverSame);
const src = readFileSync(join(root, "functions/api/content/[module].js"), "utf8");
ok("接口里不再写死模块名", !src.includes('params.module === "themes"') && !src.includes("themesFor"));

// 新模块只登记
const { mf, DB } = await testDb();
const env = { DB, ADMIN_TOKEN: "test-admin" };
MODULES.__test = { title: "测试模块", build: () => ({ whole: "全文" }), forSkus: (x, skus) => ({ whole: x.whole, skus }), peek: () => ({ first: "开头" }), size: () => 123 };
const holder = "ab".repeat(16);
const CHART = {
  sex: "男", birthYear: 1984, currentYear: 2026, currentGz: "丙午", holder,
  pillars: { year: { gan: "甲", zhi: "子" }, month: { gan: "丙", zhi: "寅" }, day: { gan: "戊", zhi: "辰" }, hour: { gan: "庚", zhi: "申" } },
  dayun: [{ gz: "丁卯", startAge: 5 }, { gz: "戊辰", startAge: 15 }],
};
const post = async (module, extra = {}, e = env) => {
  const r = await contentPost({ request: new Request(`http://127.0.0.1/api/content/${module}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...CHART, ...extra }) }), env: e, params: { module } });
  return { status: r.status, json: await r.json() };
};
const none = await post("__test");
ok("没开通回固定代码", none.status === 402 && none.json.need === "sku" && !JSON.stringify(none.json).includes("全文"), JSON.stringify(none));
const peek = await post("__test", { peek: true });
ok("没开通时只给开头和字数", peek.status === 200 && peek.json.peek === true && peek.json.content.first === "开头" && peek.json.content.size === 123 && !peek.json.content.whole);
const key = await chartKeyOf(CHART);
const order = await createSkuOrder(env, { sku: "book", chartKey: key, holder });
await grantSkuOrder(env, order.order.id);
const paid = await post("__test");
ok("开通后按项目给内容", paid.status === 200 && paid.json.content.whole === "全文" && paid.json.content.size === 123 && paid.json.content.skus.includes("book"), JSON.stringify(paid));
const preview = await post("__test", {}, { ...env, PAID_PREVIEW: "1" });
ok("本机预览给全文和字数", preview.status === 200 && preview.json.content.whole === "全文" && preview.json.content.size === 123);
ok("没登记的模块还是 404", (await post("nothing")).status === 404);
delete MODULES.__test;

// 年书样章
const pending = LAYERS.month.entries.find((e) => !e.ok);
ok("没审定的流月取不到", !pending || contentEntry(pending.id) === null);
const stems = ["甲子", "乙丑", "丙寅", "丁卯", "戊辰", "己巳", "庚午", "辛未", "壬申", "癸酉"];
const inYin = Date.UTC(2027, 1, 20, 4) * 1000;
ok("十个日干的壬寅月都已审定，能上线", stems.every((d) => {
  const c = { ...CHART, pillars: { ...CHART.pillars, day: { gan: d[0], zhi: d[1] } } };
  return yearbookSample(repOfChart(c), "男", c, { nowUs: inYin })?.blocks?.length === 4;
}));
ok("样章本机预览能看", (await post("sample", {}, { ...env, PAID_PREVIEW: "1" })).json.content?.blocks?.length === 4);
const fakeRep = repOfChart(CHART);
const sampleAt = (y, m, d) => yearbookSample(fakeRep, "男", CHART, { preview: true, nowUs: Date.UTC(y, m - 1, d, 4) * 1000 });
ok("样章跟着当下的节气月", sampleAt(2026, 11, 10).gz === "己亥" && sampleAt(2026, 12, 20).gz === "庚子" && sampleAt(2027, 1, 20).gz === "辛丑" && sampleAt(2027, 3, 20).gz === "癸卯");
ok("2028 年每个月都有样章（本机预览）", Array.from({ length: 12 }, (_, i) => sampleAt(2028, i + 2, 20)).every((x) => x?.blocks?.length === 4));
ok("这个月的组合没写时没有样章", sampleAt(2029, 6, 20) === null);
ok("样章带日期和一句", /^2 月 \d+ 日 – 3 月 \d+ 日$/.test(sampleAt(2027, 2, 20).range) && sampleAt(2027, 2, 20).one.length > 0);
const reviewedMonth = new Set(LAYERS.month.entries.filter((e) => e.ok && e.id.endsWith(".one")).map((e) => e.id));
const repAdult = repOfChart({ ...CHART, currentYear: 2027, currentGz: "丁未" });
const list2027 = themesFull(repAdult, "男", { ...CHART, currentYear: 2027, currentGz: "丁未" }).months.list;
const dayGan = CHART.pillars.day.gan;
ok("今年每个月用审定过的每月一句", list2027.every((m) => { const [g, z] = gzGods(dayGan, m.gz); const id = `month.${z}.${g}.one`; return reviewedMonth.has(id) && m.note.startsWith(contentEntry(id).body.replace(/。$/, "")); }));
const listKid = themesFull(repOfChart({ ...CHART, birthYear: 2015 }), "男", { ...CHART, birthYear: 2015 }).months.list;
ok("少年不读成年版的每月一句", listKid.every((m) => { const [g, z] = gzGods(dayGan, m.gz); const e = contentEntry(`month.${z}.${g}.one`); return !e || !m.note.startsWith(e.body.replace(/。$/, "")); }));
ok("少年没有样章", yearbookSample(fakeRep, "男", { ...CHART, birthYear: 2015 }, { preview: true }) === null);
const elderBodies = new Set(LAYERS.elderMonth.entries.map((e) => e.body));
const oldSample = yearbookSample(fakeRep, "男", { ...CHART, birthYear: 1950 }, { nowUs: inYin });
ok("60 岁以上的样章读长者版", oldSample?.blocks?.length === 4 && oldSample.blocks.every((b) => elderBodies.has(b.body)), JSON.stringify(oldSample?.blocks?.[0]));
const adultSample = yearbookSample(fakeRep, "男", CHART, { nowUs: inYin });
ok("成年的样章不读长者版", adultSample?.blocks?.every((b) => !elderBodies.has(b.body)));
ok("长者版每月一句：写到工作的那几组换成长者版，其余沿用", LAYERS.elderMonth.entries.filter((e) => e.id.endsWith(".one")).every((e) => !/工作|主业/.test(e.body) && /工作|主业/.test(contentEntry(e.id.slice(6))?.body || "")));
const openEnv = { ...env, ACCOUNT_OPEN: "1", RESEND_API_KEY: "x", MAIL_FROM: "x@example.test" };
ok("开放登录后样章仍不用登录", (await post("sample", {}, openEnv)).status === 200);
ok("选难事这项已经没有", (await post("scene", { scene: "work" }, openEnv)).status === 404 && !MODULES.scene);

// 整本年书
const bookOrder = (who, sku, e = env, k = key) => createSkuOrder(e, { sku, chartKey: k, holder: who });
const at = (ms) => ({ ...env, TEST_NOW_MS: String(ms) });
const bj = (d) => Date.parse(d + "T12:00:00+08:00");
const B1 = "a1".repeat(16), B2 = "b2".repeat(16), B3 = "c3".repeat(16), B4 = "d4".repeat(16);
// 年书 2026-11-19 起就能买，不等 2027-01-01；用另一个人下单，免得影响下面 B1 的预售价
const preBook = await bookOrder("f6".repeat(16), "yearBook", at(bj("2026-11-20")));
ok("年书现在就能下单，按预售价", preBook.order?.fen === 9800, JSON.stringify(preBook));
const early = await bookOrder(B1, "yearBook", at(bj("2027-02-03")));
ok("截止日当天还是预售价", early.order?.fen === 9800, JSON.stringify(early));
const normal = await bookOrder(B2, "yearBook", at(bj("2027-02-04")));
ok("截止日之后恢复原价", normal.order?.fen === 12800, JSON.stringify(normal));
await grantSkuOrder(env, early.order.id);
const key2 = "e5".repeat(32);
const secondBook = await bookOrder(B1, "yearBook", at(bj("2027-03-01")), key2);
ok("同一账号第二本 ¥88", secondBook.order?.fen === 8800, JSON.stringify(secondBook));
const fullDayun = [["丁卯", 5], ["戊辰", 15], ["己巳", 25], ["庚午", 35], ["辛未", 45]].map(([gz, startAge]) => ({ gz, startAge }));
const bookFull = await post("yearBook", { holder: B1, dayun: fullDayun });
const bf = bookFull.json.content;
ok("买过能读整本", bookFull.status === 200 && bf.ready === true && bf.months.length === 12 && bf.months.every((m) => m.blocks.length === 4) && bf.months.filter((m) => m.node?.text).length >= 2 && bf.months.filter((m) => m.node).length <= 4 && !bf.nodes && bf.overview.length === 2 && bf.step.length === 1 && bf.gods?.length >= 1 && !/丁(对你是|和你相同)/.test(bf.overview[0]) && !bf.start && !bf.ask && bf.months.every((m) => m.blocks.every((b) => !b.do && !b.skip)), JSON.stringify(bookFull.json).slice(0, 300));
// 2026-11-22 起不读年初年中年底和“可以做、先别做”，不为凑字数补写，成年版每本约 7000 字
// 2026-11-22 流月、关键节点去掉建议、按自然长度改写，用户定不为凑字数补写，成年版每本约 4800 字（差 5% 以内算够）
ok("整本约 4800 字", bf.size.yearBook >= Math.round(4800 * 0.95) && bf.size.yearBook < 20000, String(bf.size.yearBook));
const bookPeek = await post("yearBook", { holder: undefined, peek: true });
ok("没买只有开头和字数", bookPeek.status === 200 && bookPeek.json.content.lines.length > 0 && bookPeek.json.content.lines.every((l) => l.length <= 48) && !bookPeek.json.content.months && bookPeek.json.content.size.yearBook > 0);
ok("没买不给全文", (await post("yearBook", { holder: undefined })).json.need === "sku");
ok("没买的遮挡列出章名，章名里没有正文", bookPeek.json.content.titles?.length === 2 && bookPeek.json.content.titles[1] === "壬寅月到癸丑月" && bookPeek.json.content.titles.every((t) => t.length <= 12), JSON.stringify(bookPeek.json.content.titles));
ok("少年没有这一本", (await post("yearBook", { peek: true, birthYear: 2015, holder: undefined })).json.content.lines.length === 0);
// 一生命书
const lifeOpen = env;
const L1 = "e1".repeat(16), L2 = "f2".repeat(16);
ok("一生命书原价 ¥198", (await bookOrder(L1, "life", lifeOpen)).order?.fen === 19800);
const lifeBase = await bookOrder(L2, "book"); await grantSkuOrder(env, lifeBase.order.id);
const lifeUp = await bookOrder(L2, "life", lifeOpen);
ok("买过全部大运补差价 ¥138.1", lifeUp.order?.fen === 13810, JSON.stringify(lifeUp));
ok("差价只算同一张盘", (await bookOrder(L2, "life", lifeOpen, "e5".repeat(32))).order?.fen === 19800);
// 阶梯上每一档都能补差价：原价减去这张盘已买最高那一档的原价
const U1 = "a7".repeat(16), U2 = "b7".repeat(16);
const upPlate = await bookOrder(U1, "plate"); await grantSkuOrder(env, upPlate.order.id);
ok("买过完整命盘，现在这段大运补差价 ¥20", (await bookOrder(U1, "decade")).order?.fen === 2000);
ok("买过完整命盘，全部大运补差价 ¥50", (await bookOrder(U1, "book")).order?.fen === 5000);
ok("买过完整命盘，一生命书补差价 ¥188.1", (await bookOrder(U1, "life", lifeOpen)).order?.fen === 18810);
const upDecade = await bookOrder(U2, "decade"); await grantSkuOrder(env, upDecade.order.id);
ok("买过现在这段大运，全部大运补差价 ¥30", (await bookOrder(U2, "book")).order?.fen === 3000);
ok("买过现在这段大运，一生命书补差价 ¥168.1", (await bookOrder(U2, "life", lifeOpen)).order?.fen === 16810);
ok("合盘不补差价", (await bookOrder(U2, "pair")).order?.fen === 2990);
const T1 = "d7".repeat(16);
await grantSkuOrder(env, (await bookOrder(T1, "themes")).order.id);
ok("买过四主题，现在这段大运补差价 ¥10", (await bookOrder(T1, "decade")).order?.fen === 1000);
ok("买过四主题，全部大运补差价 ¥40", (await bookOrder(T1, "book")).order?.fen === 4000);
const Y1 = "e7".repeat(16);
await grantSkuOrder(env, (await bookOrder(Y1, "year")).order.id);
ok("买过今年每个月，现在这段大运补差价 ¥20", (await bookOrder(Y1, "decade")).order?.fen === 2000);
const P1 = "f7".repeat(16);
await grantSkuOrder(env, (await bookOrder(P1, "plate")).order.id);
await grantSkuOrder(env, (await bookOrder(P1, "themes")).order.id);
ok("买过完整命盘和四主题，只按四主题抵", (await bookOrder(P1, "decade")).order?.fen === 1000);
const PY = "a8".repeat(16);
await grantSkuOrder(env, (await bookOrder(PY, "plate")).order.id);
await grantSkuOrder(env, (await bookOrder(PY, "year")).order.id);
ok("买过完整命盘和今年每个月，两笔都抵", (await bookOrder(PY, "decade")).order?.fen === 1010);
await grantSkuOrder(env, (await bookOrder(U2, "themes")).order.id);
ok("买过现在这段大运和四主题，全部大运仍补差价 ¥30", (await bookOrder(U2, "book")).order?.fen === 3000);
ok("完整命盘是最低一档，没有差价", (await bookOrder("c7".repeat(16), "plate")).order?.fen === 990);
const lifePeeked = (await post("life", { peek: true, holder: undefined, dayun: fullDayun })).json.content;
ok("没买一生命书只有开头、目录和字数", lifePeeked.lines.length > 0 && lifePeeked.lines.every((l) => l.length <= 48) && lifePeeked.toc.length === 4 && !lifePeeked.chapters && lifePeeked.size.life > 0);
ok("没买一生命书不给全文", (await post("life", { holder: undefined, dayun: fullDayun })).json.need === "sku");
ok("没买看不到话题第一段", lifePeeked.topics.length > 0 && lifePeeked.topics.every((t) => t.title && !t.first));
const lifeDecade = (await post("life", { peek: true, holder: L2, dayun: fullDayun })).json.content;
ok("买过低档能读话题第一段，读不到全文", !lifeDecade.chapters && lifeDecade.topics.every((t) => t.first?.length > 100 && !t.first.includes("\n")), JSON.stringify(lifeDecade.topics?.[0]));
ok("只买全部大运读不到一生命书", !(await post("life", { holder: L2, dayun: fullDayun })).json.content?.chapters);
await grantSkuOrder(env, lifeUp.order.id);
const lifeRead = (await post("life", { holder: L2, dayun: fullDayun })).json.content;
ok("买过按四章读整本", lifeRead.chapters?.map((c) => c.title).join() === "这是你,你的一生,一生的路,总论" && lifeRead.chapters[2].sections.length === fullDayun.length, JSON.stringify(lifeRead.chapters?.map((c) => c.title)));
ok("每段正文都是字符串", lifeRead.chapters.flatMap((c) => c.sections.flatMap((s) => s.blocks)).every((b) => b.text === undefined || typeof b.text === "string"));
ok("正文里没有没填的占位符", !JSON.stringify(lifeRead.chapters).includes("{喜用}"));
const lifeSample = (n) => {
  let seed = 20261110;
  const R = (k) => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed % k; };
  const picks = [];
  for (let i = 0; i < n; i++) {
    const y = 1950 + R(75), sex = i % 2 ? "男" : "女";
    const r = paiPan({ calendar: "solar", year: y, month: 1 + R(12), day: 1 + R(28), time: { hour: R(24), minute: R(60) }, sex, city: null, now: { year: 2026 } });
    const x = r.result || r, pk = (q) => ({ gan: q.gan, zhi: q.zhi });
    const c = { sex, pillars: { year: pk(x.pillars.year), month: pk(x.pillars.month), day: pk(x.pillars.day), hour: pk(x.pillars.hour) }, birthYear: y, currentYear: 2026, currentGz: "丙午",
      dayun: (x.dayun?.steps || x.dayun).filter((d) => d.startAge !== undefined).map((d) => ({ gz: d.gz, startAge: d.startAge, startYear: d.startYear, startMonth: d.startMonth, startDay: d.startDay })) };
    picks.push(lifeSize(lifeFull(repOfChart(c), sex, c)).life);
  }
  return picks;
};
const lifeSizes = lifeSample(500);
// 字数只要“约多少字”，不写死（2026-11-20 定）：比目标少 5% 以内都算够。删讲名词这类改动会少几百字，不为凑数补空话。
const about = (n) => Math.round(n * 0.95);
// 长者版年书：60 岁以上的盘都能出书。2026-11-22 长者版流月去掉建议、按自然长度改写，每本约 4600 字。
// 年纪超出已排出的大运时没有“这十年”和“这一年在这步大运里”两段，少 300 多字，单独看。
const elderBooks = (n) => {
  let seed = 20271101;
  const R = (k) => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed % k; };
  const out = [];
  for (let i = 0; i < n; i++) {
    const y = 1940 + R(28), sex = i % 2 ? "男" : "女";
    const r = paiPan({ calendar: "solar", year: y, month: 1 + R(12), day: 1 + R(28), time: { hour: R(24), minute: R(60) }, sex, city: null, now: { year: 2027 } });
    const x = r.result || r, pk = (q) => ({ gan: q.gan, zhi: q.zhi });
    const c = { sex, pillars: { year: pk(x.pillars.year), month: pk(x.pillars.month), day: pk(x.pillars.day), hour: pk(x.pillars.hour) }, birthYear: y, currentYear: 2027, currentGz: "丁未",
      dayun: (x.dayun?.steps || x.dayun).filter((d) => d.startAge !== undefined).map((d) => ({ gz: d.gz, startAge: d.startAge })) };
    const full = yearbookFull(repOfChart(c), sex, c);
    out.push({ ready: full.ready, step: !!full.step?.length, size: yearbookSize(full).yearBook, elder: full.months?.every((m) => m.blocks.every((b) => elderBodies.has(b.body))) });
  }
  return out;
};
const elderSet = elderBooks(1000);
ok("1000 张 60 岁以上的盘都能出长者版年书", elderSet.every((b) => b.ready && b.elder));
const elderStep = elderSet.filter((b) => b.step).map((b) => b.size);
ok("还在大运里的长者版每本约 4600 字", Math.min(...elderStep) >= about(4600), String(Math.min(...elderStep)));
ok("超出已排大运的长者版约 4400 字", Math.min(...elderSet.map((b) => b.size)) >= about(4400), String(Math.min(...elderSet.map((b) => b.size))));
// 一本年书 12 个月，每一块（一句话、事业、财富、感情、健康）的开头前 3 个字，同一个最多出现 3 次。
// 页面上每个月已有月份标题和日期，正文不用“这个月”开头；10 个日干、成年版和长者版各排一遍 2027 年。
const openRepeats = [];
for (const pre of ["", "elder."]) for (const g of "甲乙丙丁戊己庚辛壬癸") for (const field of ["one", "career", "wealth", "love", "health"]) {
  const seen = {};
  for (const m of liuyueOf(2027)) {
    const [gan, zhi] = gzGods(g, m.gz);
    const base = `month.${zhi}.${gan}`;
    const id = field === "one" ? monthOneId(pre, base) : `${pre}${base}.${field}`;
    const body = contentEntry(id)?.body;
    if (body) (seen[body.slice(0, 3)] ||= new Set()).add(id);
  }
  for (const [head, ids] of Object.entries(seen)) if (ids.size > 3) openRepeats.push(`${pre || "成年"} ${g} ${field} “${head}” ${ids.size} 次`);
}
ok("每本年书同一块的开头最多重复 3 次", openRepeats.length === 0, openRepeats.join("\n"));
// 年书正文不在结尾总结、许诺结果或者叫人回头看：“……才能长久”“十年结束时，你会……”“年底回来看看”。情形和做法说完就停。
const ENDING = /才能|才会|才敢|才容易|才踏实|才知道|反而|更有效|更容易被|会更|也会更|都会|就会|就能|你会发现|十年结束时|到了年底|留下了什么|会感谢|这一年的分寸|回来看|回来读|回头看|做了几回|就有了|更能让|最能让|是值得的|会轻松|心里会|心里就|心里才|自然看得到/;
const bookLayers = [LAYERS.month, LAYERS.elderMonth, LAYERS.yearbook, LAYERS.elderBook];
const badEndings = bookLayers.flatMap((l) => l.entries).filter((e) => ENDING.test(e.body.trim().split(/(?<=[。！？])/).filter((x) => x.trim()).pop() || "")).map((e) => e.id);
ok("年书正文的结尾不总结、不许诺、不叫人回头看", badEndings.length === 0, badEndings.join(" "));
// 合盘方案“动笔前先读”同样用在年书：建议用“可以”，不用“不要”“别”“必须”开头；不写“具体来说”这类过渡说明；不写“不是……是……”
const bookSents = bookLayers.flatMap((l) => l.entries).flatMap((e) => e.body.replace(/\n/g, "").split(/(?<=[。！？])/).map((s) => [e.id, s.trim()]));
const orders = bookSents.filter(([, s]) => /^(不要|别(?!人)|必须|务必|一定要|千万)/.test(s)).map(([id, s]) => `${id}：${s}`);
ok("年书正文不用命令口气开头", orders.length === 0, orders.slice(0, 5).join("\n"));
const fillers = bookSents.filter(([, s]) => /具体来说|具体可以这样做|总的来说|换句话说/.test(s) || /不是[^。；，]{0,20}，?(而是|是)/.test(s)).map(([id, s]) => `${id}：${s}`);
ok("年书正文没有过渡说明和“不是……是……”", fillers.length === 0, fillers.slice(0, 5).join("\n"));
// 正文验收（tools/check-voice.mjs）：每一句都要从命盘来，不留建议，不猜，不回看，不拿天气、吃饭、睡觉、聚会凑情形。
ok("验收规则认得出无厘头的话", ["吃饭、聚会多，胃口也好。", "六月到八月最热，那段时间你在家待得久。", "拿不准的事，先和一两个信得过的人说一说，再定。", "你的命盘里自身的力量偏少。"].every((x) => voiceProblems(x).length > 0) && voiceProblems("同行、同学、和你情况差不多的朋友，来往比往年密。").length === 0);
// 已经按这套规则改写完的素材，一句都不能报。改完一层就把 id 前缀加进来。
const VOICE_DONE = ["yb.year.", "yb.strength.", "yb.pair.", "elder.yb.year.", "elder.yb.strength.", "elder.yb.pair.", "today.hou.", "zonglun.", "life.", "dayun.", "shishen.", "yueling.", "rizhu.", "pair.", "month.", "elder.month.", "yb.node.", "yb.jq."]; // 年书各层、七十二候、一生命书各层和合盘，2026-11-22 改写
const voiceDone = Object.values(LAYERS).flatMap((l) => l.entries).filter((e) => VOICE_DONE.some((p) => e.id.startsWith(p))).flatMap((e) => voiceProblems(e.body, e.id).map((x) => `${e.id}｜${x.rule}｜${x.sentence}`));
ok("改写完的素材通过正文验收", voiceDone.length === 0, voiceDone.slice(0, 5).join("\n"));
// 还没改写的素材：不过关的条数只能变少（2026-11-22 全部付费素材 2192 条里有 1441 条不过关，改完“这一年”剩 1361 条，删掉合盘不显示的旧版日主、照顾、五行剩 1293 条，七十二候改写、每天一问删掉剩 1201 条，一生命书六层全部改写剩 802 条，合盘改完剩 682 条）。改完一批就把这个数调低
// 词典是解释名词的，“盘里”这类说法照常用；只查不教人怎么看盘、不用“争”这类说法和身体感动词
const termBad = Object.entries(TERMS).filter(([, v]) => v.split(/(?<=[。！？])/).some((s) => READING.test(s.trim())) || wordHits(v, { scope: "bazi" }).some((h) => h.rule === "对立的说法" || h.rule === "身体感动词")).map(([k]) => k);
ok("词典不教人怎么看盘、不用对立说法和身体感动词", termBad.length === 0, termBad.join("、"));
// 完整命盘的神煞一行列出全部 45 种，每一种都要能点开看解释（2026-11-22 补齐）
const shaNoTerm = SHENSHA_ALL.filter((n) => !TERMS[n]);
ok("神煞每一种都有解释", shaNoTerm.length === 0, shaNoTerm.join("、"));
const VOICE_LEFT = 39; // 只剩“今天”的干神配支神
const voiceLeft = Object.values(LAYERS).flatMap((l) => l.entries).filter((e) => voiceProblems(e.body, e.id).length).length;
ok("不过正文验收的素材只减不增", voiceLeft <= VOICE_LEFT, `现在 ${voiceLeft} 条，上限 ${VOICE_LEFT}`);
// 年书素材里不再有“可以做”“先别做”，也不再有年初年中年底、年底一问和整步大运那一层（2026-11-22 删掉）
const leftover = [...LAYERS.month.entries, ...LAYERS.elderMonth.entries, ...LAYERS.yearbook.entries, ...LAYERS.elderBook.entries].filter((e) => e.do || e.skip || /^(elder\.)?yb\.(page|ask|decade)\./.test(e.id)).map((e) => e.id);
ok("年书素材里没有不显示的条目和字段", leftover.length === 0, leftover.slice(0, 5).join(" "));
const thisMonthHeads = [...LAYERS.month.entries, ...LAYERS.elderMonth.entries].filter((e) => /^(你?这个月|你?本月)/.test(e.body)).map((e) => e.id);
ok("每月内容不用“这个月”开头", thisMonthHeads.length === 0, thisMonthHeads.slice(0, 5).join(" "));
// 2026-11-22 起一生的路不重复事业感情、少年和长者的大运不再放成年人的正文，不为凑字数补写，所以按 1.4 万算；
// 同一天事业、财富、人际改成一段正文，书里不再放感情，最少的一本约 1.31 万字，用户定按约 1.3 万算；
// 同一天一生命书六层去掉建议、按自然长度改写，用户定不为凑字数补写，最少的一本约 8800 字，按约 9000 算
ok("500 张知道时辰的盘每本约 9000 字", Math.min(...lifeSizes) >= about(9000), String(Math.min(...lifeSizes)));
ok("一生命书能打开低档内容", ["plate", "year", "themes", "decade", "book"].every((id) => opensWith(new Set(["life"]), id)) && !opensWith(new Set(["book"]), "life"));
const member = await bookOrder(B3, "yearMember"); await grantSkuOrder(env, member.order.id);
ok("年会员可以领一本", (await skuMine(env, { holder: B3 })).mine.bookGift === true);
const gifted = await spendBookGift(env, { holder: B3, chartKey: key });
ok("领到后这张盘能读，不能再领", gifted.mine.charts[key].yearBook === 1 && gifted.mine.bookGift === false && (await post("yearBook", { holder: B3 })).json.content.ready === true);
ok("第二张盘领不了", (await spendBookGift(env, { holder: B3, chartKey: key2 })).status === 402);
ok("没买年会员领不了", (await spendBookGift(env, { holder: B4, chartKey: key })).status === 402);

// 近期关系按身份写
const weekA = repOfChart(CHART), weekB = repOfChart({ ...CHART, pillars: { ...CHART.pillars, day: { gan: "癸", zhi: "酉" } } });
const reads = ["lover", "friend", "family", "work"].map((r) => pairWeeks(weekA, weekB, r, { year: 2026, month: 11, day: 10 }).map((w) => w.read).join(""));
ok("四种身份的一周总结都不一样", new Set(reads).size === 4);

// 接口错误的固定代码
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === "node_modules" || e.name === "content" ? [] : walk(join(d, e.name))) : e.name.endsWith(".js") ? [join(d, e.name)] : []));
const literals = [...new Set(["functions", "paid", "server"].flatMap((d) => walk(join(root, d))).flatMap((f) => [...readFileSync(f, "utf8").matchAll(/error: "([^"]+)"/g)].map((m) => m[1])))];
const noCode = literals.filter((x) => !ERROR_PREFIXES.some(([p]) => x.startsWith(p)));
ok("每个接口错误都有固定代码", literals.length > 60 && noCode.length === 0, noCode.join("、"));
ok("错误带代码，正常返回不变", withCode(429, { error: "操作太频繁，过一会儿再试" }).code === "rate_limited" && withCode(200, { a: 1 }).code === undefined && withCode(418, { error: "别的" }).code === "error");
const coded = await post("plate", { holder: undefined });
ok("接口实际返回代码", coded.json.code === "sku_required" && coded.json.need === "sku", JSON.stringify(coded.json));

// 审稿工具
for (const layer of Object.values(LAYERS)) {
  const back = merge(layer.entries, parse(render(layer.entries)));
  ok(`${layer.title} 导出再导入没有变化`, back.changed.length === 0, back.changed.slice(0, 3).join(" "));
}
const toEdit = [{ id: "x.a", body: "第一段。\n\n第二段。", src: "测试", ok: true }, { id: "x.b", body: "不动的。", src: "测试", ok: true }];
const edited = merge(toEdit, parse(render(toEdit).replace("第二段", "改过的第二段")));
ok("改过的条目取消审定，其余不动", edited.changed.join() === "x.a" && edited.list[0].ok === false && edited.list[0].body.includes("改过") && edited.list[1].ok === true);
let threw = false;
try { merge(toEdit, [{ id: "没有这条", body: "x" }]); } catch { threw = true; }
ok("对不上的条目不写入", threw);
ok("可以只审定一部分", approve([{ id: "a.1", ok: false }, { id: "b.1", ok: false }], ["a."]).map((e) => e.ok).join() === "true,false");

// 完整命盘搬到服务器
const page =readFileSync(join(root, "try.html"), "utf8");
ok("页面里搜不到完整命盘的解释", ["这一块里同辈多", "遇到难处别一个人担着", "两个天干互相吸引", "牵到日柱", "年干看小时候"].every((w) => !page.includes(w)));
const platePeekRes = await post("plate", { peek: true, holder: undefined });
ok("完整命盘没开通只有首句和字数", platePeekRes.status === 200 && platePeekRes.json.peek === true && platePeekRes.json.content.lines.length > 0
  && platePeekRes.json.content.lines.every((l) => l.length <= 48 && !/[。；！？]./.test(l)) && !platePeekRes.json.content.cards && platePeekRes.json.content.size.plate > 0, JSON.stringify(platePeekRes.json).slice(0, 300));
ok("完整命盘没开通不给全文", (await post("plate", { holder: undefined })).json.need === "sku");
const buyAs = async (who, sku) => { const o = await createSkuOrder(env, { sku, chartKey: key, holder: who }); await grantSkuOrder(env, o.order.id); };
const plateFor2 = async (who) => (await post("plate", { holder: who })).json.content;
ok("买过全部大运能看完整命盘", (await plateFor2(holder)).cards?.length > 0);
const h1 = "11".repeat(16), h2 = "22".repeat(16), h3 = "33".repeat(16), h4 = "44".repeat(16);
await buyAs(h1, "plate"); await buyAs(h2, "decade"); await buyAs(h3, "month"); await buyAs(h4, "yearMember");
const full1 = await plateFor2(h1);
ok("买过完整命盘看到全文", full1.cards?.[0]?.say && full1.cards[0].here && Array.isArray(full1.rels) && Array.isArray(full1.sha));
ok("买过现在这段能看完整命盘", (await plateFor2(h2)).cards?.length > 0);
ok("¥24.9 月会员看不到完整命盘", !((await plateFor2(h3)).cards?.length > 0));
const h5 = "55".repeat(16);
const o5 = await createSkuOrder(env, { sku: "month", chartKey: key, holder: h5 });
await env.DB.prepare("UPDATE sku_orders SET amount_fen = 3990 WHERE id = ?").bind(o5.order.id).run();
await grantSkuOrder(env, o5.order.id);
ok("¥39.9 开通的月会员照旧能看完整命盘", (await plateFor2(h5)).cards?.length > 0);
ok("只有年会员仍只给开头", !(await plateFor2(h4)).cards);
const bookSize = (await post("themes", { holder })).json.content.size;
ok("全部大运的字数已含完整命盘", bookSize.book > 0 && bookSize.book - full1.size.plate > 0 && full1.size.plate > 0);

// 今天
{
  const ids = (p) => [...LAYERS.todayHou.entries, ...LAYERS.todayGod.entries].filter((e) => e.id.startsWith(p));
  ok("七十二候和排盘引擎的名字一一对应", Phenology.NAMES.every((n) => contentEntry(`today.hou.${n}`, { preview: true })) && ids("today.hou.").length === 72);
  ok("干神配支神 100 组，每天一问已删掉", ids("today.god.").length === 100 && !Object.values(LAYERS).some((l) => l.entries.some((e) => e.id.startsWith("today.ask."))));
  const { rep } = makeCharts(1)[0];
  const year = Array.from({ length: 365 }, (_, i) => todayOf(rep, { preview: true, now: Date.UTC(2027, 0, 1, 4) + i * 86400000 }));
  ok("一年内每天的正文都不重样，没有问题那一句", new Set(year.map((t) => t.note)).size === 365 && year.every((t) => !("ask" in t)));
  ok("每天都有节气，书都在书单里", year.every((t) => t.term && BOOKS[t.book.id] === t.book.name));
  ok("前 7 天用的开放模块已登记，不走付费", MODULES.todayOpen.open && MODULES.todayOpen.trial && !MODULES.todayOpen.forSkus);
}

await done(mf);
