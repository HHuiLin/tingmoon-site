// 反馈接口测试：node --test tools/test-feedback.mjs
// 用 Miniflare 的内存 D1，跑真实的建表语句和接口代码。
// 每条用例开始前清空反馈表，自己写进要用的数据，所以可以单独跑：node --test --test-name-pattern="每日上限" tools/test-feedback.mjs

import { testDb, root } from "./test-kit.mjs";
import { test, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { onRequestPost } from "../functions/api/feedback.js";

let mf, DB;
before(async () => { ({ mf, DB } = await testDb()); });
beforeEach(async () => { await DB.prepare("DELETE FROM feedback").run(); });
after(() => mf.dispose());

const ID = "6f1c2a4e-1b2c-4d3e-8f90-123456789abc";
const post = (body, headers = {}, env = {}, db = DB) => onRequestPost({
  request: new Request("https://example.test/api/feedback", {
    method: "POST", headers: { "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }),
  env: { DB: db, ...env },
});
const rows = async (db = DB) => (await db.prepare("SELECT id, part, answer, reasons FROM feedback ORDER BY id").all()).results;
// 先存一条，并确认存进去了
const seed = async (body, db = DB) => assert.equal((await post(body, {}, {}, db)).status, 204);

test("对得上：存一条，原因为空", async () => {
  assert.equal((await post({ id: ID, part: "summary", answer: "yes", reasons: [] })).status, 204);
  assert.deepEqual(await rows(), [{ id: ID, part: "summary", answer: "yes", reasons: "[]" }]);
});

test("改选：同一个 id 覆盖，不多出一条", async () => {
  await seed({ id: ID, part: "summary", answer: "yes", reasons: [] });
  assert.equal((await post({ id: ID, part: "summary", answer: "no", reasons: ["没看懂", "说得太笼统"] })).status, 204);
  const r = await rows();
  assert.equal(r.length, 1);
  assert.equal(r[0].answer, "no");
  assert.deepEqual(JSON.parse(r[0].reasons), ["没看懂", "说得太笼统"]);
});

test("同一个 id 和别的段落重复：不改原来那条", async () => {
  await seed({ id: ID, part: "summary", answer: "yes", reasons: [] });
  assert.equal((await post({ id: ID, part: "year", answer: "yes", reasons: [] })).status, 204);
  assert.deepEqual(await rows(), [{ id: ID, part: "summary", answer: "yes", reasons: "[]" }]);
});

test("后加的几节也能收（要先跑 migrations/0004、0005、0026）", async () => {
  const parts = ["voices", "comfort", "combos", "council", "months", "pair", "sample", "report"];
  const ids = parts.map((_, i) => `${i + 1}`.repeat(8) + `-${i + 1}${i + 1}${i + 1}${i + 1}-4${i + 1}${i + 1}${i + 1}-8${i + 1}${i + 1}${i + 1}-` + `${i + 1}`.repeat(12));
  for (const [i, part] of parts.entries()) {
    assert.equal((await post({ id: ids[i], part, answer: "half", reasons: ["说得太笼统"] })).status, 204, part);
  }
  assert.deepEqual((await rows()).map((r) => r.part).sort(), [...parts].sort());
});

test("页面里每个 Feedback 的 part，接口和表都认得", async () => {
  const ui = readdirSync(join(root, "src/ui")).filter((f) => f.endsWith(".js")).map((f) => readFileSync(join(root, "src/ui", f), "utf8")).join("\n");
  const found = [...new Set([...ui.matchAll(/<\$\{Feedback\}[^>]*\bpart="([a-z0-9_-]+)"/g)].map((m) => m[1]))];
  assert.ok(found.includes("report") && found.includes("pair"), `页面里的反馈段落：${found.join(",")}`);
  for (const [i, part] of found.entries()) {
    const id = `a000000${i}-0000-4000-8000-00000000000${i}`;
    assert.equal((await post({ id, part, answer: "yes", reasons: [] })).status, 204, `页面段落 ${part} 应该能写入`);
  }
});

test("不合规的内容一律拒绝，一条都不进库", async () => {
  const bad = [
    { id: "abc", part: "summary", answer: "yes", reasons: [] },
    { id: ID, part: "birthday", answer: "yes", reasons: [] },
    { id: ID, part: "summary", answer: "maybe", reasons: [] },
    { id: ID, part: "summary", answer: "no", reasons: [] },
    { id: ID, part: "summary", answer: "yes", reasons: ["没看懂"] },
    { id: ID, part: "summary", answer: "no", reasons: ["我生于 1996 年"] },
    { id: ID, part: "summary", answer: "no", reasons: ["没看懂", "没看懂"] },
  ];
  for (const b of bad) assert.equal((await post(b)).status, 400, JSON.stringify(b));
  assert.equal((await post("{不是 JSON")).status, 400);
  assert.equal((await post("x".repeat(2000))).status, 413);
  assert.equal((await post({ id: ID, part: "summary", answer: "yes", reasons: [] }, { origin: "https://evil.test" })).status, 403);
  assert.equal((await onRequestPost({ request: new Request("https://example.test/api/feedback", { method: "POST", body: "{}" }), env: { DB } })).status, 415);
  assert.deepEqual(await rows(), []);
});

test("经 ESA 转发：服务器看到的是 pages.dev，按浏览器带的 Origin 判断", async () => {
  const body = JSON.stringify({ id: ID, part: "summary", answer: "no", reasons: ["没看懂", "说得太笼统"] });
  const viaEdge = (origin) => onRequestPost({
    request: new Request("https://bazi-cece.pages.dev/api/feedback", { method: "POST", headers: { "content-type": "application/json", origin }, body }),
    env: { DB },
  });
  assert.equal((await viaEdge("https://linyii.xin.evil.test")).status, 403);
  assert.equal((await viaEdge("http://bazi.linyii.xin")).status, 403);
  assert.equal((await viaEdge("https://bazi.tingmoon.com")).status, 403, "旧域名已弃用");
  assert.deepEqual(await rows(), [], "别的来源一条都没进库");
  assert.equal((await viaEdge("https://bazi.linyii.xin")).status, 204);
  assert.equal((await viaEdge("https://www.linyii.xin")).status, 204);
  assert.equal((await rows()).length, 1);
});

test("统计语句能跑", async () => {
  await seed({ id: ID, part: "summary", answer: "no", reasons: ["没看懂", "说得太笼统"] });
  const sql = readFileSync(new URL("./feedback-stats.sql", import.meta.url), "utf8").replace(/--.*$/gm, "");
  const [byDay, byAnswer, byReason] = sql.split(";").map((x) => x.trim()).filter(Boolean);
  assert.deepEqual((await DB.prepare(byDay).all()).results.map((r) => r.新增), [1]);
  assert.deepEqual((await DB.prepare(byAnswer).all()).results, [{ 段落: "性格", 选项: "对不上", 人数: 1 }]);
  assert.deepEqual((await DB.prepare(byReason).all()).results.map((r) => r.原因).sort(), ["说得太笼统", "没看懂"].sort());
});

test("每日上限：满了就不收新的，但老 id 还能改选", async () => {
  await seed({ id: ID, part: "summary", answer: "no", reasons: ["没看懂"] }); // 今天已经有 1 条
  const cap = { DAILY_MAX: "2" };
  const other = "0b1c2a4e-1b2c-4d3e-8f90-123456789abc";
  assert.equal((await post({ id: other, part: "stages", answer: "yes", reasons: [] }, {}, cap)).status, 204);
  assert.equal((await post({ id: "1b1c2a4e-1b2c-4d3e-8f90-123456789abc", part: "year", answer: "yes", reasons: [] }, {}, cap)).status, 429);
  assert.equal((await post({ id: ID, part: "summary", answer: "half", reasons: ["没看懂"] }, {}, cap)).status, 204);
  const r = await rows();
  assert.equal(r.length, 2);
  assert.equal(r.find((x) => x.id === ID).answer, "half");
});

test("四个生活主题（themes）也收", async () => {
  const id = "2b1c2a4e-1b2c-4d3e-8f90-123456789abc";
  assert.equal((await post({ id, part: "themes", answer: "half", reasons: ["说得太笼统"] })).status, 204);
  assert.equal((await rows()).find((r) => r.id === id).part, "themes");
});

test("0003 迁移重跑一遍（换表搬数据）：一条都不少", async () => {
  // 重跑 0003 会把表的段落范围改回当时的样子，所以用单独的库，不影响别的用例
  const own = await testDb();
  try {
    await seed({ id: ID, part: "summary", answer: "no", reasons: ["没看懂"] }, own.DB);
    await seed({ id: "2b1c2a4e-1b2c-4d3e-8f90-123456789abc", part: "themes", answer: "half", reasons: ["说得太笼统"] }, own.DB);
    const before = await rows(own.DB);
    const sql = readFileSync(new URL("../migrations/0003_feedback_themes.sql", import.meta.url), "utf8").replace(/--.*$/gm, "");
    for (const s of sql.split(";").map((x) => x.trim()).filter(Boolean)) await own.DB.prepare(s).run();
    assert.deepEqual(await rows(own.DB), before);
    assert.equal(before.length, 2);
  } finally {
    await own.mf.dispose();
  }
});
