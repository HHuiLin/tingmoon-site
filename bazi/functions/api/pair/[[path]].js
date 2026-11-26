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
const cleanName = (s, fallback) => {
  const t = typeof s === "string" ? Array.from(s.replace(/[\u0000-\u001f\u007f<>]/g, "").trim()).slice(0, 10).join("") : "";
  return t || fallback;
};

const pickPillar = (q) => (q ? { gan: q.gan, zhi: q.zhi } : null);
const pickChart = (c) => ({
  sex: c.sex,
  pillars: { year: pickPillar(c.pillars.year), month: pickPillar(c.pillars.month), day: pickPillar(c.pillars.day), hour: pickPillar(c.pillars.hour) },
  dayun: c.dayun.map((d) => ({ gz: d.gz, startAge: d.startAge, startYear: d.startYear, startMonth: d.startMonth, startDay: d.startDay })),
  birthYear: c.birthYear, currentYear: c.currentYear, currentGz: c.currentGz,
});

const readJson = (request) => readBody(request, { sameSiteOnly: true });

async function liveInvite(env, id) {
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{16,40}$/.test(id)) return null;
  const now = new Date().toISOString();
  if (Math.random() < 0.02) await env.DB.prepare("DELETE FROM pair_invites WHERE expires_at < ?").bind(now).run();
  return env.DB.prepare("SELECT * FROM pair_invites WHERE id = ? AND expires_at > ?").bind(id, now).first();
}

const metaOf = (c) => ({ sex: c.sex, birthYear: c.birthYear });
const metaFor = (env, a, b) => ({ a: metaOf(a), b: metaOf(b), preview: preview(env) });
const pairKeyOf = async (a, b) => sha256("pair|" + [await chartKeyOf(a), await chartKeyOf(b)].sort().join("|"));
const lockedRelation = async (env, key) => {
  try { return (await env.DB.prepare("SELECT relation FROM pair_locks WHERE pair_key = ?").bind(key).first())?.relation || null; } catch { return null; }
};
const relationFor = async (env, key, fallback) => (await lockedRelation(env, key)) || fallback;
const lockRelation = async (env, key, relation) => {
  try { await env.DB.prepare("INSERT OR IGNORE INTO pair_locks (pair_key, relation, created_at) VALUES (?, ?, ?)").bind(key, relation, new Date().toISOString()).run(); } catch { return relation; }
  return relationFor(env, key, relation);
};
const detailAndLock = async (env, a, b, key, relation) => {
  const rel = await lockRelation(env, key, relation);
  return reply(200, { detail: pairDetail(repOfChart(a), repOfChart(b), rel, metaFor(env, a, b)), relation: rel });
};
async function full({ env, a, b, relation, key, chartKeys, holder, peek }) {
  if (peek === true) return reply(200, { detail: pairPeek(pairDetail(repOfChart(a), repOfChart(b), relation, metaFor(env, a, b))), peek: true, relation });
  if (await hasPaid(env, holder, ["pair"], chartKeys)) return detailAndLock(env, a, b, key, relation);
  return reply(402, { error: "还没有开通这项内容", need: "sku" });
}
const viewerFirst = (row, tokenHash) => {
  const a = JSON.parse(row.a_chart), b = JSON.parse(row.b_chart);
  return row.b_hash === tokenHash ? [b, a] : [a, b];
};

const ACTIONS = {
  async fullLocal({ env, request }) {
    const { body, err } = await readJson(request);
    if (err) return err;
    if (!RELATIONS.includes(body.relation)) return reply(400, { error: "关系不对" });
    const bad = chartProblem(body.a) || chartProblem(body.b);
    if (bad) return reply(400, { error: bad });
    if (await overLimit(env, "pair-full", clientIp(request), 120)) return reply(429, { error: SLOW });
    const chartKeys = [await chartKeyOf(body.a), await chartKeyOf(body.b)].sort();
    const key = await pairKeyOf(body.a, body.b);
    const relation = await relationFor(env, key, body.relation);
    return full({ env, a: body.a, b: body.b, relation, key, chartKeys, holder: body.holder, peek: body.peek });
  },
  async weeksLocal({ env, request }) {
    const { body, err } = await readJson(request);
    if (err) return err;
    if (!RELATIONS.includes(body.relation)) return reply(400, { error: "关系不对" });
    const bad = chartProblem(body.a) || chartProblem(body.b);
    if (bad) return reply(400, { error: bad });
    if (await overLimit(env, "pair-weeks", clientIp(request), 120)) return reply(429, { error: SLOW });
    const relation = await relationFor(env, await pairKeyOf(body.a, body.b), body.relation);
    if (body.peek === true) return reply(200, { weeks: weeksPeek(pairWeeks(repOfChart(body.a), repOfChart(body.b), relation)), peek: true, relation });
    if (!(await hasPaid(env, body.holder, ["month", "yearMember"]))) return reply(402, { error: "近期关系还没开放", need: "closed" });
    return reply(200, { weeks: pairWeeks(repOfChart(body.a), repOfChart(body.b), relation), relation });
  },
  async fullInvite({ env, request, id }) {
    const { body, err } = await readJson(request);
    if (err) return err;
    if (typeof body.token !== "string" || body.token.length > 64) return reply(400, { error: "格式不对" });
    if (await overLimit(env, "pair-full", clientIp(request), 120)) return reply(429, { error: SLOW });
    const row = await liveInvite(env, id), h = await sha256(body.token);
    if (!row || !row.b_chart || (row.a_hash !== h && row.b_hash !== h)) return reply(404, { error: "这个邀请不存在，或已经过期" });
    const [a, b] = viewerFirst(row, h);
    const chartKeys = [await chartKeyOf(a), await chartKeyOf(b)].sort();
    const key = await pairKeyOf(a, b);
    const relation = await relationFor(env, key, row.relation);
    return full({ env, a, b, relation, key, chartKeys, holder: body.holder, peek: body.peek });
  },

  async create({ env, request }) {
    const { body, err } = await readJson(request);
    if (err) return err;
    if (!RELATIONS.includes(body.relation)) return reply(400, { error: "关系不对" });
    const bad = chartProblem(body.chart);
    if (bad) return reply(400, { error: bad });
    const user = await currentUser(env, request);
    if (await overLimit(env, "pair-create", clientIp(request), 10, DAY) || (user && await overLimit(env, "pair-create-user", user.id, 10, DAY))) return reply(429, { error: SLOW });
    const id = random(18), token = random(24), now = Date.now();
    await env.DB.prepare("INSERT INTO pair_invites (id, a_hash, relation, a_name, a_chart, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(id, await sha256(token), body.relation, cleanName(body.name, "你的朋友"), JSON.stringify(pickChart(body.chart)), new Date(now).toISOString(), new Date(now + KEEP).toISOString()).run();
    return reply(200, { id, token, expiresAt: new Date(now + KEEP).toISOString() });
  },

  async info({ env, request, id }) {
    if (await overLimit(env, "pair-info", clientIp(request), 120)) return reply(429, { error: SLOW });
    const row = await liveInvite(env, id);
    if (!row) return reply(404, { error: "这个邀请不存在，或已经过期" });
    return reply(200, { name: row.a_name, relation: row.relation, joined: Boolean(row.b_chart), expiresAt: row.expires_at });
  },

  async join({ env, request, id }) {
    const { body, err } = await readJson(request);
    if (err) return err;
    const bad = chartProblem(body.chart);
    if (bad) return reply(400, { error: bad });
    if (await overLimit(env, "pair-join", clientIp(request), 30)) return reply(429, { error: SLOW });
    const row = await liveInvite(env, id);
    if (!row) return reply(404, { error: "这个邀请不存在，或已经过期" });
    if (row.b_chart) return reply(409, { error: "这个邀请已经有人填过了" });
    const token = random(24);
    const r = await env.DB.prepare("UPDATE pair_invites SET b_hash = ?, b_name = ?, b_chart = ?, joined_at = ? WHERE id = ? AND b_chart IS NULL")
      .bind(await sha256(token), cleanName(body.name, "对方"), JSON.stringify(pickChart(body.chart)), new Date().toISOString(), id).run();
    if (!r.meta.changes) return reply(409, { error: "这个邀请已经有人填过了" });
    return reply(200, { token });
  },

  async result({ env, request, id }) {
    const { body, err } = await readJson(request);
    if (err) return err;
    if (typeof body.token !== "string" || body.token.length > 64) return reply(400, { error: "格式不对" });
    if (await overLimit(env, "pair-result", clientIp(request), 120)) return reply(429, { error: SLOW });
    const row = await liveInvite(env, id);
    const h = await sha256(body.token);
    const who = row && (row.a_hash === h ? "a" : row.b_hash === h ? "b" : null);
    if (!who) return reply(404, { error: "这个邀请不存在，或已经过期" });
    if (!row.b_chart) return reply(200, { waiting: true, who, relation: row.relation, name: row.a_name, expiresAt: row.expires_at });
    const a = JSON.parse(row.a_chart), b = JSON.parse(row.b_chart);
    return reply(200, {
      who, relation: await relationFor(env, await pairKeyOf(a, b), row.relation), expiresAt: row.expires_at,
      a: { name: row.a_name, chart: a }, b: { name: row.b_name, chart: b },
    });
  },

  async delete({ env, request, id }) {
    const { body, err } = await readJson(request);
    if (err) return err;
    if (typeof body.token !== "string" || body.token.length > 64) return reply(400, { error: "格式不对" });
    if (await overLimit(env, "pair-delete", clientIp(request), 60)) return reply(429, { error: SLOW });
    const row = await liveInvite(env, id);
    if (!row || row.a_hash !== (await sha256(body.token))) return reply(404, { error: "这个邀请不存在，或已经过期" });
    await env.DB.prepare("DELETE FROM pair_invites WHERE id = ?").bind(id).run();
    return reply(200, { ok: true });
  },
};

const ROUTES = {
  "/": { POST: ACTIONS.create },
  "/full": { POST: ACTIONS.fullLocal },
  "/weeks": { POST: ACTIONS.weeksLocal },
  "/:id": { GET: ACTIONS.info },
  "/:id/join": { POST: ACTIONS.join },
  "/:id/result": { POST: ACTIONS.result },
  "/:id/delete": { POST: ACTIONS.delete },
  "/:id/full": { POST: ACTIONS.fullInvite },
};

function routeOf(path) {
  if (path.length === 0) return "/";
  if (path.length === 1) return path[0] === "full" || path[0] === "weeks" ? "/" + path[0] : "/:id";
  return path.length === 2 ? "/:id/" + path[1] : null;
}

export async function onRequest({ request, env, params }) {
  const path = [].concat(params.path || []);
  const key = routeOf(path);
  const route = key && Object.hasOwn(ROUTES, key) ? ROUTES[key] : null;
  if (!route) return reply(404, { error: "没有这个接口" });
  const run = Object.hasOwn(route, request.method) ? route[request.method] : null;
  if (!run) return reply(405, { error: "不支持这种请求" });
  return run({ env, request, id: path[0] });
}
