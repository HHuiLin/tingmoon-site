// 合盘的详细解读是付费内容：POST /api/pair/full（本机填的两个人）和 POST /api/pair/<id>/full（邀请链接的两个人）都先过 paid/entitlement.js，
// 这台设备买过这一对的合盘才给全文，没买只给遮挡用的开头（peek）。免费部分（搭配类型、两张命盘）在页面里直接算。
// /api/pair：合盘邀请。A 发起（POST /api/pair），B 打开链接看称呼（GET /api/pair/<id>）、填完加入（POST /api/pair/<id>/join），
// 两个人凭各自的凭证看结果（POST /api/pair/<id>/result），A 可以删除（POST /api/pair/<id>/delete）。
// 服务器只存四柱、性别、大运、称呼；不存生日、出生地。凭证只存摘要。30 天过期。
// 测算不登录。发起和加入直接可用；看结果凭证就行。

import { chartProblem } from "../../../server/chart-check.js";
import { chartKeyOf, hasPaid, preview } from "../../../paid/entitlement.js";
import { clientIp, overLimit, currentUser } from "../../../paid/account.js";
import { pairDetail, pairPeek, pairWeeks, weeksPeek } from "../../../paid/pair-full.js";
import { repOfChart } from "../../../engine/pair.js";
import { reply, readJson as readBody } from "../../../server/http.js";

const DAY = 86400000;
const KEEP = 30 * DAY;
const RELATIONS = ["lover", "friend", "family", "work"];
const SLOW = "操作太频繁，过一会儿再试";

const sha256 = async (text) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const random = (n) => b64url(crypto.getRandomValues(new Uint8Array(n)));
// 称呼：去掉控制字符，最多 10 个字；没填就用默认的
const cleanName = (s, fallback) => {
  const t = typeof s === "string" ? s.replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, 10) : "";
  return t || fallback;
};

const readJson = (request) => readBody(request, { sameSiteOnly: true });

// 取一条没过期的邀请；过期的当没有，并顺手清掉一批过期的
async function find(env, id) {
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{16,40}$/.test(id)) return null;
  const now = new Date().toISOString();
  if (Math.random() < 0.02) await env.DB.prepare("DELETE FROM pair_invites WHERE expires_at < ?").bind(now).run();
  return env.DB.prepare("SELECT * FROM pair_invites WHERE id = ? AND expires_at > ?").bind(id, now).first();
}

const metaOf = (c) => ({ sex: c.sex, birthYear: c.birthYear });
// preview：本机预览时，还没审定的合盘素材也显示出来；线上没审定的取不到，合盘用原来的文字
const metaFor = (env, a, b) => ({ a: metaOf(a), b: metaOf(b), preview: preview(env) });
// “这一对”的摘要：两张命盘各算一串、排序后拼起来。解锁和关系都绑在它上面，本机填的和邀请里的同一对人是同一串
const pairKeyOf = async (a, b) => sha256("pair|" + [await chartKeyOf(a), await chartKeyOf(b)].sort().join("|"));
// 关系看之前选好：第一次交出详细解读时定下来（pair_locks），之后这一对只按这个关系写，换设备、清浏览器记录、改请求都换不了。
// 表还没建（迁移没跑）时当作没定，不让合盘整个打不开。
const lockOf = async (env, key) => {
  try { return (await env.DB.prepare("SELECT relation FROM pair_locks WHERE pair_key = ?").bind(key).first())?.relation || null; } catch { return null; }
};
// 写进去再读一次：两个请求同时来，以先写进去的为准
const lockIn = async (env, key, relation) => {
  try { await env.DB.prepare("INSERT OR IGNORE INTO pair_locks (pair_key, relation, created_at) VALUES (?, ?, ?)").bind(key, relation, new Date().toISOString()).run(); } catch { return relation; }
  return (await lockOf(env, key)) || relation;
};
// 交出详细解读，同时把关系定下来。回给页面的 relation 是定下来的那个，页面拿它对齐
const give = async (env, a, b, key, relation) => {
  const rel = await lockIn(env, key, relation);
  return reply(200, { detail: pairDetail(repOfChart(a), repOfChart(b), rel, metaFor(env, a, b)), relation: rel });
};
// 这台设备买过这一对的合盘就交出全文；没买只给遮挡用的开头，不把长文交出去，也不定关系。
// keys 是两张命盘各自的摘要：买合盘时订单绑在其中一张上
async function full({ env, a, b, relation, key, keys, holder, peek }) {
  if (peek !== true && (await hasPaid(env, holder, ["pair"], keys))) return give(env, a, b, key, relation);
  if (peek !== true) return reply(402, { error: "还没有开通这项内容", need: "sku" });
  return reply(200, { detail: pairPeek(pairDetail(repOfChart(a), repOfChart(b), relation, metaFor(env, a, b))), peek: true, relation });
}

const ACTIONS = {
  // 本机填的两个人：浏览器发来两张命盘（四柱、性别、大运）
  async fullLocal({ env, request }) {
    const { body, err } = await readJson(request);
    if (err) return err;
    if (!RELATIONS.includes(body.relation)) return reply(400, { error: "关系不对" });
    const bad = chartProblem(body.a) || chartProblem(body.b);
    if (bad) return reply(400, { error: bad });
    if (await overLimit(env, "pair-full", clientIp(request), 120)) return reply(429, { error: SLOW });
    const keys = [await chartKeyOf(body.a), await chartKeyOf(body.b)].sort();
    const key = await pairKeyOf(body.a, body.b);
    const relation = (await lockOf(env, key)) || body.relation;
    return full({ env, a: body.a, b: body.b, relation, key, keys, holder: body.holder, peek: body.peek });
  },
  // 近期关系：会变，归会员。线上会员还没接上，只有本机预览返回内容；页面上再按会员是否开通决定显示
  async weeksLocal({ env, request }) {
    const { body, err } = await readJson(request);
    if (err) return err;
    if (!RELATIONS.includes(body.relation)) return reply(400, { error: "关系不对" });
    const bad = chartProblem(body.a) || chartProblem(body.b);
    if (bad) return reply(400, { error: bad });
    if (await overLimit(env, "pair-weeks", clientIp(request), 120)) return reply(429, { error: SLOW });
    // 定过关系的一对，近期关系也按定下来的写
    const relation = (await lockOf(env, await pairKeyOf(body.a, body.b))) || body.relation;
    if (body.peek === true) return reply(200, { weeks: weeksPeek(pairWeeks(repOfChart(body.a), repOfChart(body.b), relation)), peek: true, relation });
    if (!(await hasPaid(env, body.holder, ["month", "yearMember"]))) return reply(402, { error: "近期关系还没开放", need: "closed" });
    return reply(200, { weeks: pairWeeks(repOfChart(body.a), repOfChart(body.b), relation), relation });
  },
  // 邀请里的两个人：凭各自的凭证
  async fullInvite({ env, request, id }) {
    const { body, err } = await readJson(request);
    if (err) return err;
    if (typeof body.token !== "string" || body.token.length > 64) return reply(400, { error: "格式不对" });
    if (await overLimit(env, "pair-full", clientIp(request), 120)) return reply(429, { error: SLOW });
    const row = await find(env, id), h = await sha256(body.token);
    if (!row || !row.b_chart || (row.a_hash !== h && row.b_hash !== h)) return reply(404, { error: "这个邀请不存在，或已经过期" });
    // 详细合盘里“你”永远是 a、“TA”永远是 b：加入的人（b）来看，要把两张盘对调，不然“你”和“朋友”会反
    let a = JSON.parse(row.a_chart), b = JSON.parse(row.b_chart);
    if (row.b_hash === h) [a, b] = [b, a];
    const keys = [await chartKeyOf(a), await chartKeyOf(b)].sort();
    const key = await pairKeyOf(a, b);
    // 邀请的关系是发起时选的，请求里带的不认；这一对定过关系就按定下来的
    const relation = (await lockOf(env, key)) || row.relation;
    return full({ env, a, b, relation, key, keys, holder: body.holder, peek: body.peek });
  },

  // A 创建邀请
  async create({ env, request }) {
    const { body, err } = await readJson(request);
    if (err) return err;
    if (!RELATIONS.includes(body.relation)) return reply(400, { error: "关系不对" });
    const bad = chartProblem(body.chart);
    if (bad) return reply(400, { error: bad });
    // 测算不登录。有账号就按账号再限一次，没有账号只按来源限
    const user = await currentUser(env, request);
    if (await overLimit(env, "pair-create", clientIp(request), 10, DAY) || (user && await overLimit(env, "pair-create-user", user.id, 10, DAY))) return reply(429, { error: SLOW });
    const id = random(18), token = random(24), now = Date.now();
    await env.DB.prepare("INSERT INTO pair_invites (id, a_hash, relation, a_name, a_chart, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(id, await sha256(token), body.relation, cleanName(body.name, "你的朋友"), JSON.stringify(body.chart), new Date(now).toISOString(), new Date(now + KEEP).toISOString()).run();
    return reply(200, { id, token, expiresAt: new Date(now + KEEP).toISOString() });
  },

  // B 打开链接：只看到称呼、关系、有没有人填过，看不到命盘
  async info({ env, request, id }) {
    if (await overLimit(env, "pair-info", clientIp(request), 120)) return reply(429, { error: SLOW });
    const row = await find(env, id);
    if (!row) return reply(404, { error: "这个邀请不存在，或已经过期" });
    return reply(200, { name: row.a_name, relation: row.relation, joined: Boolean(row.b_chart), expiresAt: row.expires_at });
  },

  // B 填完自己的命盘，加入。一个邀请只能有一个人加入
  async join({ env, request, id }) {
    const { body, err } = await readJson(request);
    if (err) return err;
    const bad = chartProblem(body.chart);
    if (bad) return reply(400, { error: bad });
    if (await overLimit(env, "pair-join", clientIp(request), 30)) return reply(429, { error: SLOW });
    const row = await find(env, id);
    if (!row) return reply(404, { error: "这个邀请不存在，或已经过期" });
    if (row.b_chart) return reply(409, { error: "这个邀请已经有人填过了" });
    const token = random(24);
    // 条件写入：同时有两个人点加入，只有第一个成功
    const r = await env.DB.prepare("UPDATE pair_invites SET b_hash = ?, b_name = ?, b_chart = ?, joined_at = ? WHERE id = ? AND b_chart IS NULL")
      .bind(await sha256(token), cleanName(body.name, "对方"), JSON.stringify(body.chart), new Date().toISOString(), id).run();
    if (!r.meta.changes) return reply(409, { error: "这个邀请已经有人填过了" });
    return reply(200, { token });
  },

  // 两个人看结果：凭各自的凭证。没人加入时，A 只会看到“还没填”
  async result({ env, request, id }) {
    const { body, err } = await readJson(request);
    if (err) return err;
    if (typeof body.token !== "string" || body.token.length > 64) return reply(400, { error: "格式不对" });
    if (await overLimit(env, "pair-result", clientIp(request), 120)) return reply(429, { error: SLOW });
    const row = await find(env, id);
    const h = await sha256(body.token);
    const who = row && (row.a_hash === h ? "a" : row.b_hash === h ? "b" : null);
    if (!who) return reply(404, { error: "这个邀请不存在，或已经过期" }); // 没有、过期、凭证不对，说法一样，探测不出邀请存不存在
    if (!row.b_chart) return reply(200, { waiting: true, who, relation: row.relation, name: row.a_name, expiresAt: row.expires_at });
    const a = JSON.parse(row.a_chart), b = JSON.parse(row.b_chart);
    return reply(200, {
      who, relation: (await lockOf(env, await pairKeyOf(a, b))) || row.relation, expiresAt: row.expires_at,
      a: { name: row.a_name, chart: a }, b: { name: row.b_name, chart: b },
    });
  },

  // A 删除邀请（连带 B 填的内容）
  async delete({ env, request, id }) {
    const { body, err } = await readJson(request);
    if (err) return err;
    if (typeof body.token !== "string" || body.token.length > 64) return reply(400, { error: "格式不对" });
    if (await overLimit(env, "pair-delete", clientIp(request), 60)) return reply(429, { error: SLOW });
    const row = await find(env, id);
    if (!row || row.a_hash !== (await sha256(body.token))) return reply(404, { error: "这个邀请不存在，或已经过期" });
    await env.DB.prepare("DELETE FROM pair_invites WHERE id = ?").bind(id).run();
    return reply(200, { ok: true });
  },
};

// 路径：[] → 创建（POST）；[id] → 看邀请（GET）；[id, join | result | delete] → 对应动作（POST）
export async function onRequest({ request, env, params }) {
  const path = [].concat(params.path || []);
  const method = request.method;
  if (!path.length) return method === "POST" ? ACTIONS.create({ env, request }) : reply(405, { error: "不支持这种请求" });
  if (path.length === 1 && path[0] === "full") return method === "POST" ? ACTIONS.fullLocal({ env, request }) : reply(405, { error: "不支持这种请求" });
  if (path.length === 1 && path[0] === "weeks") return method === "POST" ? ACTIONS.weeksLocal({ env, request }) : reply(405, { error: "不支持这种请求" });
  const [id, action] = path;
  if (path.length === 1) return method === "GET" ? ACTIONS.info({ env, request, id }) : reply(405, { error: "不支持这种请求" });
  if (path.length === 2 && ["join", "result", "delete", "full"].includes(action)) return method === "POST" ? ACTIONS[action === "full" ? "fullInvite" : action]({ env, request, id }) : reply(405, { error: "不支持这种请求" });
  return reply(404, { error: "没有这个接口" });
}
