// 反馈接口测试：node --test tools/test-feedback.mjs
// 用 Miniflare 的内存 D1，跑真实的建表语句和接口代码。

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { Miniflare } from "miniflare";
import { onRequestPost } from "../functions/api/feedback.js";

let mf, DB;
before(async () => {
  mf = new Miniflare({ modules: true, script: "export default { fetch() { return new Response('') } }", d1Databases: ["DB"] });
  DB = await mf.getD1Database("DB");
  const dir = new URL("../migrations/", import.meta.url);
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    const sql = readFileSync(new URL(f, dir), "utf8").replace(/--.*$/gm, "");
    for (const s of sql.split(";").map((x) => x.trim()).filter(Boolean)) await DB.prepare(s).run();
  }
});
after(() => mf.dispose());

const ID = "6f1c2a4e-1b2c-4d3e-8f90-123456789abc";
const post = (body, headers = {}, env = {}) => onRequestPost({
  request: new Request("https://example.test/api/feedback", {
    method: "POST", headers: { "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }),
  env: { DB, ...env },
});
const rows = async () => (await DB.prepare("SELECT id, part, answer, reasons FROM feedback ORDER BY id").all()).results;

test("对得上：存一条，原因为空", async () => {
  assert.equal((await post({ id: ID, part: "summary", answer: "yes", reasons: [] })).status, 204);
  assert.deepEqual(await rows(), [{ id: ID, part: "summary", answer: "yes", reasons: "[]" }]);
});

test("改选：同一个 id 覆盖，不多出一条", async () => {
  assert.equal((await post({ id: ID, part: "summary", answer: "no", reasons: ["没看懂", "说得太笼统"] })).status, 204);
  const r = await rows();
  assert.equal(r.length, 1);
  assert.equal(r[0].answer, "no");
  assert.deepEqual(JSON.parse(r[0].reasons), ["没看懂", "说得太笼统"]);
});

test("同一个 id 撞到别的段落：不改原来那条", async () => {
  assert.equal((await post({ id: ID, part: "year", answer: "yes", reasons: [] })).status, 204);
  const r = await rows();
  assert.equal(r.length, 1);
  assert.equal(r[0].part, "summary");
});

test("后加的几节也能收（要先跑 migrations/0004、0005）", async () => {
  const ids = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222", "33333333-3333-4333-8333-333333333333", "44444444-4444-4444-8444-444444444444", "55555555-5555-4555-8555-555555555555", "66666666-6666-4666-8666-666666666666"];
  for (const [i, part] of ["voices", "comfort", "combos", "council", "months", "pair"].entries()) {
    assert.equal((await post({ id: ids[i], part, answer: "half", reasons: ["说得太笼统"] })).status, 204);
  }
  assert.equal((await rows()).length, 7);
  // 后面的测试按条数判断，收完把这几条删掉
  for (const id of ids) await DB.prepare("DELETE FROM feedback WHERE id = ?").bind(id).run();
});

test("不合规的内容一律拒绝", async () => {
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
  assert.equal((await rows()).length, 1);
});

test("经 EdgeOne 转发：服务器看到的是 pages.dev，按浏览器带的 Origin 判断", async () => {
  // 内容和“改选”那条一样，只是换个路径再交一次，不改变后面统计测试要用的数据
  const body = JSON.stringify({ id: ID, part: "summary", answer: "no", reasons: ["没看懂", "说得太笼统"] });
  const viaEdge = (origin) => onRequestPost({
    request: new Request("https://bazi-cece.pages.dev/api/feedback", { method: "POST", headers: { "content-type": "application/json", origin }, body }),
    env: { DB },
  });
  assert.equal((await viaEdge("https://bazi.tingmoon.com")).status, 204);
  assert.equal((await viaEdge("https://bazi-cn.tingmoon.com")).status, 204);
  assert.equal((await viaEdge("https://tingmoon.com.evil.test")).status, 403);
  assert.equal((await viaEdge("http://bazi.tingmoon.com")).status, 403);
  assert.equal((await rows()).length, 1);
});

test("统计语句能跑", async () => {
  const sql = readFileSync(new URL("./feedback-stats.sql", import.meta.url), "utf8").replace(/--.*$/gm, "");
  const [byDay, byAnswer, byReason] = sql.split(";").map((x) => x.trim()).filter(Boolean);
  assert.deepEqual((await DB.prepare(byDay).all()).results.map((r) => r.新增), [1]);
  assert.deepEqual((await DB.prepare(byAnswer).all()).results, [{ 段落: "性格", 选项: "对不上", 人数: 1 }]);
  assert.equal((await DB.prepare(byReason).all()).results.length, 2);
});

test("每日上限：满了就不收新的，但老 id 还能改选", async () => {
  const cap = { DAILY_MAX: "2" }; // 今天已经有 1 条（ID）
  const other = "0b1c2a4e-1b2c-4d3e-8f90-123456789abc";
  assert.equal((await post({ id: other, part: "stages", answer: "yes", reasons: [] }, {}, cap)).status, 204);
  const res = await post({ id: "1b1c2a4e-1b2c-4d3e-8f90-123456789abc", part: "year", answer: "yes", reasons: [] }, {}, cap);
  assert.equal(res.status, 429);
  assert.equal((await post({ id: ID, part: "summary", answer: "half", reasons: ["没看懂"] }, {}, cap)).status, 204);
  assert.equal((await rows()).length, 2);
});

test("四个生活主题（themes）也收", async () => {
  const id = "2b1c2a4e-1b2c-4d3e-8f90-123456789abc";
  assert.equal((await post({ id, part: "themes", answer: "half", reasons: ["说得太笼统"] })).status, 204);
  assert.equal((await rows()).find((r) => r.id === id).part, "themes");
});

test("0003 迁移重跑一遍（换表搬数据）：一条都不少", async () => {
  const before = await rows();
  const sql = readFileSync(new URL("../migrations/0003_feedback_themes.sql", import.meta.url), "utf8").replace(/--.*$/gm, "");
  for (const s of sql.split(";").map((x) => x.trim()).filter(Boolean)) await DB.prepare(s).run();
  assert.deepEqual(await rows(), before);
});
