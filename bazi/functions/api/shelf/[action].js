// /api/shelf/<动作>：书房的读后感和讨论区。
// 读（list）不用登录；写都要登录，账号就是全站那一个。
// 机器先看一遍（server/shelf-guard.js）：直接上架 / 拿不准进“待看” / 直接退回。
// 举报满 3 个不同的人自动折叠；我用 ADMIN_TOKEN 在后台一键通过或隐藏、封人。

import { currentUser, accountOpen, overLimit, clientIp, sameSecret } from "../../../paid/account.js";
import { originOkFor, corsHeaders } from "../../../server/origin.js";
import { reply, readJson, withCors } from "../../../server/http.js";
import { screen, bookIdOk, targetOk } from "../../../server/shelf-guard.js";
import { BOOKS } from "../../../server/shelf-books.js";

const MAX_BODY = 4096;
const DAY = 86400000, HOUR = 3600000;
const REPORT_FOLD = 3; // 几个不同的人举报就折叠
const SLOW = "操作太频繁，过一会儿再试";
const iso = () => new Date().toISOString();

// 每个动作：每个账号每天/每小时最多几次。[次数, 窗口毫秒]
const USER_LIMITS = { "notice-read": [600, HOUR], note: [5, DAY], comment: [30, DAY], like: [300, HOUR], report: [30, HOUR], read: [60, HOUR], nick: [5, DAY], "note-del": [30, DAY], "comment-del": [60, DAY] };

async function profileOf(env, user) {
  let p = await env.DB.prepare("SELECT nick, banned FROM shelf_profiles WHERE user_id = ?").bind(user.id).first();
  if (!p) {
    const nick = "读者" + String(Math.floor(Math.random() * 9000) + 1000);
    await env.DB.prepare("INSERT OR IGNORE INTO shelf_profiles (user_id, nick, created_at) VALUES (?, ?, ?)").bind(user.id, nick, iso()).run();
    p = await env.DB.prepare("SELECT nick, banned FROM shelf_profiles WHERE user_id = ?").bind(user.id).first();
  }
  return p;
}
const isOwner = (env, email) => !!env.SHELF_OWNER_EMAIL && String(email || "").toLowerCase() === String(env.SHELF_OWNER_EMAIL).toLowerCase();

// —— 消息：有人回复你、对你的读后感同感、你的话通过审核或被折叠 ——
const snip = (t) => Array.from(String(t || "")).slice(0, 40).join("");
// 回复、通过、折叠：同一件事只会发生一次，直接记一行（重复就忽略）
async function notify(env, userId, { kind, book, target, from, text }) {
  const now = iso();
  await env.DB.prepare("INSERT OR IGNORE INTO shelf_notices (id, user_id, kind, book_id, target, from_nick, snippet, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(crypto.randomUUID(), userId, kind, book, target, from || null, snip(text), now, now).run();
}
// 同感：同一条只留一行，数字往上涨才重新标成没看过；降到 0 就撤掉这条消息
async function noticeLike(env, ownerId, { book, target, text, likes }) {
  if (likes <= 0) { await env.DB.prepare("DELETE FROM shelf_notices WHERE user_id = ? AND kind = 'like' AND target = ?").bind(ownerId, target).run(); return; }
  const now = iso();
  await env.DB.prepare(`INSERT INTO shelf_notices (id, user_id, kind, book_id, target, snippet, n, created_at, updated_at) VALUES (?, ?, 'like', ?, ?, ?, ?, ?, ?)
    ON CONFLICT (user_id, kind, target) DO UPDATE SET unread = CASE WHEN excluded.n > shelf_notices.n THEN 1 ELSE shelf_notices.unread END, updated_at = CASE WHEN excluded.n > shelf_notices.n THEN excluded.updated_at ELSE shelf_notices.updated_at END, n = excluded.n`)
    .bind(crypto.randomUUID(), ownerId, book, target, snip(text), likes, now, now).run();
}
const noticeView = (r) => ({ id: r.id, kind: r.kind, book: r.book_id, bookName: BOOKS[r.book_id] || "", target: r.target, from: r.from_nick || "", snip: r.snippet || "", n: r.n, unread: !!r.unread, at: r.updated_at });
async function noticeCount({ env, request }) {
  const user = accountOpen(env) ? await currentUser(env, request) : null;
  if (!user) return reply(200, { unread: 0 });
  if (await overLimit(env, "shelf-notice-count", user.id, 600, HOUR)) return reply(429, { error: SLOW });
  const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM shelf_notices WHERE user_id = ? AND unread = 1").bind(user.id).first();
  return reply(200, { unread: r.n });
}
async function noticeList({ env, request }) {
  const user = accountOpen(env) ? await currentUser(env, request) : null;
  if (!user) return reply(401, { error: "先登录" });
  if (await overLimit(env, "shelf-notice-list", user.id, 300, HOUR)) return reply(429, { error: SLOW });
  if (Math.random() < .01) await env.DB.prepare("DELETE FROM shelf_notices WHERE updated_at < ?").bind(new Date(Date.now() - 90 * DAY).toISOString()).run();
  const [rows, un] = await env.DB.batch([
    env.DB.prepare("SELECT id, kind, book_id, target, from_nick, snippet, n, unread, updated_at FROM shelf_notices WHERE user_id = ? ORDER BY updated_at DESC LIMIT 50").bind(user.id),
    env.DB.prepare("SELECT COUNT(*) AS n FROM shelf_notices WHERE user_id = ? AND unread = 1").bind(user.id),
  ]);
  return reply(200, { unread: un.results[0].n, items: rows.results.map(noticeView) });
}

// —— 读：一本书的读后感 + 讨论 ——
async function list({ env, request, url }) {
  const book = url.searchParams.get("book");
  if (!bookIdOk(book)) return reply(400, { error: "没有这本书" });
  const sort = url.searchParams.get("sort") === "new" ? "new" : "hot";
  const user = accountOpen(env) ? await currentUser(env, request) : null;
  const me = user ? user.id : "";
  const [notes, comments, reads, myRead, myLikes] = await env.DB.batch([
    // 自己的“审核中”也要让自己看见；别人只看 ok
    env.DB.prepare(`SELECT n.id, n.user_id, n.body, n.status, n.likes, n.created_at, p.nick, u.email FROM shelf_notes n
      LEFT JOIN shelf_profiles p ON p.user_id = n.user_id LEFT JOIN users u ON u.id = n.user_id
      WHERE n.book_id = ? AND (n.status = 'ok' OR (n.user_id = ? AND n.status = 'hold'))
      ORDER BY CASE WHEN n.user_id = ? THEN 0 ELSE 1 END, n.likes DESC, n.created_at DESC LIMIT 30`).bind(book, me, me),
    env.DB.prepare(`SELECT c.id, c.user_id, c.parent_id, c.body, c.status, c.likes, c.created_at, p.nick, u.email FROM shelf_comments c
      LEFT JOIN shelf_profiles p ON p.user_id = c.user_id LEFT JOIN users u ON u.id = c.user_id
      WHERE c.book_id = ? AND (c.status = 'ok' OR (c.user_id = ? AND c.status = 'hold'))
      ORDER BY c.created_at ASC LIMIT 400`).bind(book, me),
    env.DB.prepare("SELECT COUNT(*) AS n FROM shelf_reads WHERE book_id = ?").bind(book),
    env.DB.prepare("SELECT 1 AS y FROM shelf_reads WHERE book_id = ? AND user_id = ?").bind(book, me),
    env.DB.prepare(`SELECT target FROM shelf_likes WHERE user_id = ? AND (target IN (SELECT 'n:' || id FROM shelf_notes WHERE book_id = ?) OR target IN (SELECT 'c:' || id FROM shelf_comments WHERE book_id = ?))`).bind(me, book, book),
  ]);
  const liked = new Set(myLikes.results.map((r) => r.target));
  const view = (r, kind) => ({
    id: r.id, nick: r.nick || "读者", body: r.body, likes: r.likes, at: r.created_at,
    liked: liked.has(kind + ":" + r.id), mine: !!me && r.user_id === me, review: r.status === "hold", author: isOwner(env, r.email),
    ...(kind === "c" ? { parent: r.parent_id } : {}),
  });
  const cs = comments.results.map((r) => view(r, "c"));
  // 讨论：顶层按“最热 / 最新”排，回复跟在各自顶层后面，旧的在前
  const tops = cs.filter((c) => !c.parent).sort((a, b) => sort === "new" ? (a.at < b.at ? 1 : -1) : (b.likes - a.likes) || (a.at < b.at ? 1 : -1));
  const kids = (id) => cs.filter((c) => c.parent === id);
  const prof = user ? await profileOf(env, user) : null;
  return reply(200, {
    book, readers: reads.results[0].n, sort,
    me: user ? { nick: prof.nick, read: !!myRead.results.length, banned: !!prof.banned, owner: isOwner(env, user.email) } : null,
    notes: notes.results.map((r) => view(r, "n")),
    comments: tops.map((t) => ({ ...t, replies: kids(t.id) })),
  });
}

// 状态最终由这里定：ok 上架；机器拿不准（hold）也先别让别人看到
const statusOf = (v) => (v.verdict === "ok" ? "ok" : "hold");

const ACTIONS = {
  // 我读过 / 取消（写了读后感就不能取消，先删读后感）
  async read({ env, user, body }) {
    if (!bookIdOk(body.book)) return reply(400, { error: "没有这本书" });
    if (body.on === false) {
      const has = await env.DB.prepare("SELECT 1 AS y FROM shelf_notes WHERE book_id = ? AND user_id = ?").bind(body.book, user.id).first();
      if (has) return reply(409, { error: "你在这本书下写了读后感，先删掉它才能取消" });
      await env.DB.prepare("DELETE FROM shelf_reads WHERE user_id = ? AND book_id = ?").bind(user.id, body.book).run();
      return reply(200, { ok: true, read: false });
    }
    await env.DB.prepare("INSERT OR IGNORE INTO shelf_reads (user_id, book_id, created_at) VALUES (?, ?, ?)").bind(user.id, body.book, iso()).run();
    return reply(200, { ok: true, read: true });
  },
  async note({ env, user, body }) {
    if (!bookIdOk(body.book)) return reply(400, { error: "没有这本书" });
    const read = await env.DB.prepare("SELECT 1 AS y FROM shelf_reads WHERE user_id = ? AND book_id = ?").bind(user.id, body.book).first();
    if (!read) return reply(403, { error: "先点“我读过”，再写读后感" });
    const v = screen("note", body.body, env);
    if (v.verdict === "reject") return reply(400, { error: v.error });
    if (await env.DB.prepare("SELECT 1 AS y FROM shelf_notes WHERE book_id = ? AND body = ?").bind(body.book, v.text).first()) return reply(409, { error: "这一句已经有人写过了，换成你自己的话" });
    const id = crypto.randomUUID(), status = statusOf(v);
    const r = await env.DB.prepare("INSERT OR IGNORE INTO shelf_notes (id, book_id, user_id, body, status, hold_reason, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(id, body.book, user.id, v.text, status, v.reason || null, iso()).run();
    if (!r.meta.changes) return reply(409, { error: "你已经写过这本书的读后感了，想改就先删掉再写" });
    return reply(200, { ok: true, id, review: status === "hold" });
  },
  async "note-del"({ env, user, body }) {
    if (typeof body.id !== "string") return reply(400, { error: "格式不对" });
    const r = await env.DB.prepare("DELETE FROM shelf_notes WHERE id = ? AND user_id = ?").bind(body.id, user.id).run();
    if (!r.meta.changes) return reply(404, { error: "没有这一条" });
    await env.DB.batch([
      env.DB.prepare("DELETE FROM shelf_likes WHERE target = ?").bind("n:" + body.id),
      env.DB.prepare("DELETE FROM shelf_reports WHERE target = ?").bind("n:" + body.id),
      env.DB.prepare("DELETE FROM shelf_notices WHERE target = ?").bind("n:" + body.id),
    ]);
    return reply(200, { ok: true });
  },
  async comment({ env, user, body }) {
    if (!bookIdOk(body.book)) return reply(400, { error: "没有这本书" });
    const v = screen("comment", body.body, env);
    if (v.verdict === "reject") return reply(400, { error: v.error });
    let parent = null, parentUser = null;
    if (body.parent != null) {
      if (typeof body.parent !== "string") return reply(400, { error: "格式不对" });
      const p = await env.DB.prepare("SELECT id, user_id FROM shelf_comments WHERE id = ? AND book_id = ? AND parent_id IS NULL AND status = 'ok'").bind(body.parent, body.book).first();
      if (!p) return reply(404, { error: "要回复的那一条没有了" });
      parent = p.id; parentUser = p.user_id;
    }
    // 同一个人连着发一模一样的，直接拒
    if (await env.DB.prepare("SELECT 1 AS y FROM shelf_comments WHERE user_id = ? AND book_id = ? AND body = ?").bind(user.id, body.book, v.text).first()) return reply(409, { error: "这一句你刚发过了" });
    const id = crypto.randomUUID(), status = statusOf(v);
    await env.DB.prepare("INSERT INTO shelf_comments (id, book_id, user_id, parent_id, body, status, hold_reason, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(id, body.book, user.id, parent, v.text, status, v.reason || null, iso()).run();
    // 回复别人的话：通知对方（机器拿不准的先不通知）
    if (parentUser && parentUser !== user.id && status === "ok") await notify(env, parentUser, { kind: "reply", book: body.book, target: "c:" + id, from: (await profileOf(env, user)).nick, text: v.text });
    return reply(200, { ok: true, id, review: status === "hold" });
  },
  async "comment-del"({ env, user, body }) {
    if (typeof body.id !== "string") return reply(400, { error: "格式不对" });
    const mine = await env.DB.prepare("SELECT id FROM shelf_comments WHERE id = ? AND user_id = ?").bind(body.id, user.id).first();
    if (!mine) return reply(404, { error: "没有这一条" });
    // 顶层被删，底下的回复一起删（回复只有一层）
    const ids = (await env.DB.prepare("SELECT id FROM shelf_comments WHERE id = ? OR parent_id = ?").bind(body.id, body.id).all()).results.map((r) => r.id);
    await env.DB.batch(ids.flatMap((i) => [
      env.DB.prepare("DELETE FROM shelf_comments WHERE id = ?").bind(i),
      env.DB.prepare("DELETE FROM shelf_likes WHERE target = ?").bind("c:" + i),
      env.DB.prepare("DELETE FROM shelf_reports WHERE target = ?").bind("c:" + i),
      env.DB.prepare("DELETE FROM shelf_notices WHERE target = ?").bind("c:" + i),
    ]));
    return reply(200, { ok: true });
  },
  // 同感：点一下加，再点一下取消；不能给自己点
  async like({ env, user, body }) {
    if (!targetOk(body.target)) return reply(400, { error: "格式不对" });
    const [kind, id] = [body.target[0], body.target.slice(2)];
    const table = kind === "n" ? "shelf_notes" : "shelf_comments";
    const row = await env.DB.prepare(`SELECT user_id, book_id, body FROM ${table} WHERE id = ? AND status = 'ok'`).bind(id).first();
    if (!row) return reply(404, { error: "没有这一条" });
    if (row.user_id === user.id) return reply(400, { error: "不用给自己点同感" });
    const had = await env.DB.prepare("DELETE FROM shelf_likes WHERE target = ? AND user_id = ?").bind(body.target, user.id).run();
    if (!had.meta.changes) await env.DB.prepare("INSERT OR IGNORE INTO shelf_likes (target, user_id, created_at) VALUES (?, ?, ?)").bind(body.target, user.id, iso()).run();
    // 数量永远从同感表数出来，不做加减，防止对不上
    const n = await env.DB.prepare(`UPDATE ${table} SET likes = (SELECT COUNT(*) FROM shelf_likes WHERE target = ?) WHERE id = ? RETURNING likes`).bind(body.target, id).first();
    await noticeLike(env, row.user_id, { book: row.book_id, target: body.target, text: row.body, likes: n?.likes ?? 0 });
    return reply(200, { ok: true, liked: !had.meta.changes, likes: n?.likes ?? 0 });
  },
  async report({ env, user, body }) {
    if (!targetOk(body.target)) return reply(400, { error: "格式不对" });
    const table = body.target[0] === "n" ? "shelf_notes" : "shelf_comments", id = body.target.slice(2);
    const row = await env.DB.prepare(`SELECT user_id, book_id, body FROM ${table} WHERE id = ?`).bind(id).first();
    if (!row) return reply(404, { error: "没有这一条" });
    if (row.user_id === user.id) return reply(400, { error: "这是你自己写的，想撤回就直接删掉" });
    const reason = typeof body.reason === "string" ? body.reason.slice(0, 60) : null;
    await env.DB.prepare("INSERT OR IGNORE INTO shelf_reports (target, user_id, reason, created_at) VALUES (?, ?, ?, ?)").bind(body.target, user.id, reason, iso()).run();
    const n = (await env.DB.prepare("SELECT COUNT(*) AS n FROM shelf_reports WHERE target = ?").bind(body.target).first()).n;
    if (n >= REPORT_FOLD) {
      const r = await env.DB.prepare(`UPDATE ${table} SET status = 'hidden' WHERE id = ? AND status = 'ok'`).bind(id).run();
      if (r.meta.changes) await notify(env, row.user_id, { kind: "fold", book: row.book_id, target: body.target, text: row.body });
    }
    return reply(200, { ok: true, hidden: n >= REPORT_FOLD });
  },
  async "notice-read"({ env, user, body }) {
    if (body.all === true) await env.DB.prepare("UPDATE shelf_notices SET unread = 0 WHERE user_id = ? AND unread = 1").bind(user.id).run();
    else if (typeof body.id === "string") await env.DB.prepare("UPDATE shelf_notices SET unread = 0 WHERE user_id = ? AND id = ?").bind(user.id, body.id).run();
    else return reply(400, { error: "格式不对" });
    const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM shelf_notices WHERE user_id = ? AND unread = 1").bind(user.id).first();
    return reply(200, { ok: true, unread: r.n });
  },
  async nick({ env, user, body }) {
    const v = screen("nick", body.nick, env);
    if (v.verdict !== "ok") return reply(400, { error: v.error || "这个昵称不能用" });
    await profileOf(env, user);
    const r = await env.DB.prepare("UPDATE shelf_profiles SET nick = ? WHERE user_id = ?").bind(v.text, user.id).run();
    return reply(200, { ok: !!r.meta.changes, nick: v.text });
  },
};

// —— 我的后台：凭口令（SHELF_ADMIN_TOKEN，没设时和人工开通同一个 ADMIN_TOKEN） ——
const ADMIN = {
  // 待看的（机器拿不准）和被举报折叠的
  async "admin-queue"({ env }) {
    const q = (t, extra) => env.DB.prepare(`SELECT '${t}' AS kind, id, book_id, user_id, body, status, hold_reason, created_at FROM ${t === "note" ? "shelf_notes" : "shelf_comments"} WHERE status IN ('hold', 'hidden') ORDER BY created_at DESC LIMIT 50`);
    const [n, c] = await env.DB.batch([q("note"), q("comment")]);
    return reply(200, { items: [...n.results, ...c.results].sort((a, b) => (a.created_at < b.created_at ? 1 : -1)) });
  },
  // target 写 n:<id> / c:<id>；status 写 ok（通过）/ hidden（隐藏）/ gone（删掉）
  async "admin-set"({ env, body }) {
    if (!targetOk(body.target) || !["ok", "hidden", "gone"].includes(body.status)) return reply(400, { error: "格式不对" });
    const table = body.target[0] === "n" ? "shelf_notes" : "shelf_comments", id = body.target.slice(2);
    if (body.status === "gone") {
      if (body.target[0] === "c") {
        // 删顶层讨论时连同底下的回复一起删，免得留下孤立的回复
        const ids = (await env.DB.prepare("SELECT id FROM shelf_comments WHERE id = ? OR parent_id = ?").bind(id, id).all()).results.map((r) => r.id);
        if (ids.length) {
          await env.DB.batch(ids.flatMap((i) => [
            env.DB.prepare("DELETE FROM shelf_comments WHERE id = ?").bind(i),
            env.DB.prepare("DELETE FROM shelf_likes WHERE target = ?").bind("c:" + i),
            env.DB.prepare("DELETE FROM shelf_reports WHERE target = ?").bind("c:" + i),
            env.DB.prepare("DELETE FROM shelf_notices WHERE target = ?").bind("c:" + i),
          ]));
        }
      } else {
        await env.DB.batch([
          env.DB.prepare("DELETE FROM shelf_notes WHERE id = ?").bind(id),
          env.DB.prepare("DELETE FROM shelf_likes WHERE target = ?").bind(body.target),
          env.DB.prepare("DELETE FROM shelf_reports WHERE target = ?").bind(body.target),
          env.DB.prepare("DELETE FROM shelf_notices WHERE target = ?").bind(body.target),
        ]);
      }
      return reply(200, { ok: true });
    }
    // 通过时顺手清掉举报，不然下一次举报又立刻折叠；原来在“待看”的，通知作者“上架了”
    const before = await env.DB.prepare(`SELECT user_id, book_id, body, status FROM ${table} WHERE id = ?`).bind(id).first();
    const r = await env.DB.prepare(`UPDATE ${table} SET status = ? WHERE id = ?`).bind(body.status, id).run();
    if (body.status === "ok") await env.DB.prepare("DELETE FROM shelf_reports WHERE target = ?").bind(body.target).run();
    if (body.status === "ok" && before?.status === "hold") await notify(env, before.user_id, { kind: "pass", book: before.book_id, target: body.target, text: before.body });
    return r.meta.changes ? reply(200, { ok: true }) : reply(404, { error: "没有这一条" });
  },
  async "admin-ban"({ env, body }) {
    if (typeof body.userId !== "string") return reply(400, { error: "格式不对" });
    const on = body.on === false ? 0 : 1;
    await env.DB.prepare("INSERT INTO shelf_profiles (user_id, nick, banned, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET banned = excluded.banned")
      .bind(body.userId, "读者" + String(Math.floor(Math.random() * 9000) + 1000), on, iso()).run();
    // 封人时顺手把他在书房里还没通过的东西藏起来
    if (on) await env.DB.batch([env.DB.prepare("UPDATE shelf_notes SET status = 'hidden' WHERE user_id = ? AND status <> 'hidden'").bind(body.userId), env.DB.prepare("UPDATE shelf_comments SET status = 'hidden' WHERE user_id = ? AND status <> 'hidden'").bind(body.userId)]);
    return reply(200, { ok: true });
  },
};

export const onRequest = (ctx) => withCors(ctx.request, ctx.env, corsHeaders, () => handle(ctx));

async function handle({ request, env, params }) {
  const action = params.action;
  if (!env.DB) return reply(503, { error: "暂时用不了" });
  const url = new URL(request.url);
  if (request.method === "GET" && action === "list") {
    if (await overLimit(env, "shelf-list", clientIp(request), 300)) return reply(429, { error: SLOW });
    return list({ env, request, url });
  }
  if (request.method === "GET" && action === "notice-count") return noticeCount({ env, request });
  if (request.method === "GET" && action === "notices") return noticeList({ env, request });
  if (request.method !== "POST") return reply(405, { error: "请求方式不对" });
  const { body, err } = await readJson(request, { max: MAX_BODY });
  if (err) return err;

  if (Object.hasOwn(ADMIN, action)) {
    const token = (request.headers.get("authorization") || "").replace(/^Bearer /, "");
    if (await overLimit(env, "admin", clientIp(request), 120)) return reply(429, { error: SLOW });
    // 书房后台有自己的口令；没设时沿用开通口令。分开以后，书房口令漏了也开通不了订单
    if (!(await sameSecret(token, env.SHELF_ADMIN_TOKEN || env.ADMIN_TOKEN))) return reply(403, { error: "口令不对" });
    return ADMIN[action]({ env, body });
  }
  if (!originOkFor(request, env)) return reply(403, { error: "来源不对" });
  if (!accountOpen(env)) return reply(403, { error: "登录还没开放" });
  const run = Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : null;
  if (!run) return reply(404, { error: "没有这项内容" });
  const user = await currentUser(env, request);
  if (!user) return reply(401, { error: "先登录" });
  if (await overLimit(env, "shelf-write", clientIp(request), 120)) return reply(429, { error: SLOW });
  const [max, win] = USER_LIMITS[action] || [60, HOUR];
  if (await overLimit(env, "shelf-" + action, user.id, max, win)) return reply(429, { error: action === "note" ? "今天写得够多了，明天再来" : SLOW });
  const prof = await profileOf(env, user);
  if (prof.banned) return reply(403, { error: "这个账号暂时不能在书房发言" });
  return run({ env, user, body });
}
