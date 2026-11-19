import { allocOrderId, normOrderId } from "./order-id.js";

// 账号和额度：登录状态、密码、邮箱验证码、订单、加减额度。只在服务器上运行。
// 开关都在环境变量里，线上没设时一律关闭，页面和现在一样，不用登录、完整版显示“即将开放”：
//   ACCOUNT_OPEN=1      开放注册、登录、买额度，同时所有功能都要先登录
//   RESEND_API_KEY、MAIL_FROM  发验证码邮件（本机 MAIL_DEV=1 时打印在服务器窗口里）
//   ALIPAY_QR           支付宝收款码图片的路径（如 share/alipay-qr.png）。设了就在下单页显示
//   NOTIFY_EMAIL        用户点“我已付款”时通知谁（加密变量，不写进仓库）
//   SUPPORT_WECHAT、SUPPORT_URL、SUPPORT_EMAIL  用户有问题时联系谁：微信号、Telegram 网址、邮箱（有几个显示几个）
//   ADMIN_TOKEN         人工开通额度用的口令（机器人和 POST /api/account/grant）
//   SHELF_ADMIN_TOKEN   书房后台的口令。没设时沿用 ADMIN_TOKEN；设了以后书房只认它
//   RATE_SALT           限流摘要的盐。没设时沿用 ADMIN_TOKEN
//   PAY_DEV=1           只给本机：页面上出现“模拟付款”

// kind：bazi 八字次数（users.credits）、pair 合盘次数（extra_credits）、member 月会员（credits 是积分；firstFen 是首次开通的价格）
// 订单表的 credits 列：次数套餐是次数，会员是积分
export const PACKS = {
  one: { kind: "bazi", title: "八字 1 次", credits: 1, fen: 990 },
  five: { kind: "bazi", title: "八字 5 次", credits: 5, fen: 3900, note: "给家人朋友也看看", best: true },
  pair1: { kind: "pair", title: "合盘 1 段", credits: 1, fen: 699 },
  pair5: { kind: "pair", title: "合盘 5 段", credits: 5, fen: 1999 },
  pair10: { kind: "pair", title: "合盘 10 段", credits: 10, fen: 2999, best: true },
  m1: { kind: "member", title: "普通月会员", credits: 450, fen: 10900, firstFen: 9900 },
  m2: { kind: "member", title: "高级月会员", credits: 1000, fen: 19900, firstFen: 16800, best: true },
};
// 功能 → 用哪种次数、扣几次、折成几积分（会员的积分优先，不够再用次数）
export const COSTS = {
  themes: { kind: "bazi", credits: 1, points: 20 },
  pair: { kind: "pair", credits: 1, points: 10 },
};
export const SUPPORT_URL = "https://t.me/LinTingMoon_bot";
// 每邀请几位新用户换 1 次额度，每月最多换几次（北京时间按自然月算）
export const INVITE_NEED = 3;
export const INVITE_MONTH_MAX = 5;

// 开了开关、数据库和发信都就绪才算开放。开放后所有功能都要登录，发不出验证码等于谁都用不了网站，所以发信没配好时宁可当没开
export const accountOpen = (env) => env.ACCOUNT_OPEN === "1" && !!env.DB && (env.MAIL_DEV === "1" || (!!env.RESEND_API_KEY && !!env.MAIL_FROM));

const DAY = 86400000;
const CODE_TTL = 10 * 60000, CODE_GAP = 60000, CODE_TRIES = 5;
const LOCK_FAILS = 5, LOCK_TIME = 15 * 60000;
const PASS_ITERS = 100000; // Cloudflare Workers 的 PBKDF2 最多 10 万次
const DAILY_MAIL_MAX = 100; // Resend 免费版每天 100 封
// 全站账号：登录凭证叫 tm_session，环境变量 COOKIE_DOMAIN（线上是 .tingmoon.com）让主站、八字、书房、颐养都认同一个登录。本机不设就只认当前地址
const COOKIE = "tm_session";

const iso = (t = Date.now()) => new Date(t).toISOString();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const randomHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha256 = async (text) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));

export const normEmail = (s) => {
  const e = typeof s === "string" ? s.trim().toLowerCase() : "";
  return e.length <= 254 && /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(e) ? e : null;
};

// ---- 防刷 ----
// 按来源计次，超了返回 true。IP 只在这里用来算摘要（带当天的盐，算不回原文），不存原文。
// 真实 IP：优先用 EdgeOne 以“设置”方式写入的 x-tm-client-ip（访客自带的同名头会被覆盖），其次是它默认的 eo-connecting-ip，再次是 cf-connecting-ip。
// 配了 ORIGIN_SECRET 后，不经过 EdgeOne 的请求到不了这里（functions/api/_middleware.js），所以这些头不能被伪造
const HOUR = 3600000;
// 摘要里加的盐。RATE_SALT 没设时沿用 ADMIN_TOKEN（以前的做法），设了以后两样就分开：换开通口令不会清掉限流计数，反过来也一样
const saltOf = (env) => env.RATE_SALT || env.ADMIN_TOKEN || "";
export const clientIp = (request) => request.headers.get("x-tm-client-ip") || request.headers.get("eo-connecting-ip") || request.headers.get("cf-connecting-ip") || null;
export async function overLimit(env, action, subject, max, windowMs = HOUR) {
  if (!subject) return false; // 本机测试没有 IP；线上 Cloudflare 一定会带
  const now = Date.now();
  const key = await sha256(`${saltOf(env)}|${iso(now).slice(0, 10)}|${action}|${subject}|${Math.floor(now / windowMs)}`);
  const row = await env.DB.prepare("INSERT INTO rate_limits (key, n, expires_at) VALUES (?, 1, ?) ON CONFLICT (key) DO UPDATE SET n = n + 1 RETURNING n")
    .bind(key, iso(now + windowMs + DAY)).first();
  if (Math.random() < .01) await env.DB.prepare("DELETE FROM rate_limits WHERE expires_at < ?").bind(iso(now)).run();
  return row.n > max;
}

// 免费版“选一种难事”：每张命盘只能选一种，每个账号每天最多看 10 张新命盘。解锁过的不限。
// 返回出错信息；没问题返回 null
export async function freeScenePick(env, userId, chartKey, scene) {
  if (await hasUnlock(env, userId, chartKey, "themes")) return null;
  const old = await env.DB.prepare("SELECT scene FROM scene_picks WHERE user_id = ? AND chart_key = ?").bind(userId, chartKey).first();
  if (old) return old.scene === scene ? null : { status: 402, need: "spend", error: "免费版每张命盘只能选一种，解锁后能看全部" };
  const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM scene_picks WHERE user_id = ? AND created_at > ?").bind(userId, iso(Date.now() - DAY)).first();
  if (n >= 10) return { status: 429, error: "今天看得太多了，明天再来" };
  await env.DB.prepare("INSERT OR IGNORE INTO scene_picks (user_id, chart_key, scene, created_at) VALUES (?, ?, ?, ?)").bind(userId, chartKey, scene, iso()).run();
  const now = await env.DB.prepare("SELECT scene FROM scene_picks WHERE user_id = ? AND chart_key = ?").bind(userId, chartKey).first();
  return now.scene === scene ? null : { status: 402, need: "spend", error: "免费版每张命盘只能选一种，解锁后能看全部" };
}
// 登录失败按邮箱计数（只存摘要）：不管这个邮箱注册没注册过，表现完全一样，所以没法靠“被锁了”来探测谁注册过。
// 连错 LOCK_FAILS 次，LOCK_TIME 内不再验密码（也就不再做耗时的加密运算）。重设密码成功后清零
const failKey = async (env, email) => sha256(`${saltOf(env)}|login-fail|${email}`);
export async function loginBlocked(env, email) {
  const row = await env.DB.prepare("SELECT n FROM rate_limits WHERE key = ? AND expires_at > ?").bind(await failKey(env, email), iso()).first();
  return !!row && row.n >= LOCK_FAILS;
}
export async function noteLoginFail(env, email) {
  // 第一次错误起算 15 分钟窗口；窗口内累加，过期后重新开始
  await env.DB.prepare("INSERT INTO rate_limits (key, n, expires_at) VALUES (?1, 1, ?2) ON CONFLICT (key) DO UPDATE SET n = CASE WHEN expires_at > ?3 THEN n + 1 ELSE 1 END, expires_at = CASE WHEN expires_at > ?3 THEN expires_at ELSE ?2 END")
    .bind(await failKey(env, email), iso(Date.now() + LOCK_TIME), iso()).run();
}
export const clearLoginFails = async (env, email) => { await env.DB.prepare("DELETE FROM rate_limits WHERE key = ?").bind(await failKey(env, email)).run(); };
export const passBad = (p) => (typeof p !== "string" || p.length < 8 || p.length > 72 ? "密码要 8 到 72 位" : null);

async function passHash(password, salt, iters) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: iters }, key, 256));
}
export async function newPass(password) {
  const salt = randomHex(16);
  return { pass_hash: await passHash(password, salt, PASS_ITERS), pass_salt: salt, pass_iters: PASS_ITERS };
}
// 邮箱不存在时也算一遍，免得靠响应快慢猜出谁注册过
export async function passOk(user, password) {
  const hash = await passHash(password, user?.pass_salt || "x", user?.pass_iters || PASS_ITERS);
  return !!user && hash === user.pass_hash;
}
export const loginLocked = (user) => !!user?.locked_until && user.locked_until > iso();
export async function noteLogin(env, user, ok) {
  if (!user) return;
  if (ok) { await env.DB.prepare("UPDATE users SET fails = 0, locked_until = NULL WHERE id = ?").bind(user.id).run(); return; }
  const fails = user.fails + 1;
  await env.DB.prepare("UPDATE users SET fails = ?, locked_until = ? WHERE id = ?")
    .bind(fails >= LOCK_FAILS ? 0 : fails, fails >= LOCK_FAILS ? iso(Date.now() + LOCK_TIME) : null, user.id).run();
}

// ---- 登录状态：浏览器只拿随机令牌（HttpOnly，脚本读不到），库里只存它的摘要 ----
const cookieOf = (request) => (request.headers.get("cookie") || "").split(/;\s*/).find((x) => x.startsWith(COOKIE + "="))?.slice(COOKIE.length + 1);
const secure = (request) => (new URL(request.url).protocol === "https:" ? "; Secure" : "");
const cookieDomain = (env) => (/^\.?[a-z0-9.-]+$/.test(env.COOKIE_DOMAIN || "") ? `; Domain=${env.COOKIE_DOMAIN}` : "");
export async function startSession(env, request, userId, remember) {
  const token = randomHex(32), ttl = remember ? 30 * DAY : DAY;
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND expires_at < ?").bind(userId, iso()),
    env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").bind(await sha256(token), userId, iso(Date.now() + ttl)),
  ]);
  return `${COOKIE}=${token}; Path=/${cookieDomain(env)}; HttpOnly; SameSite=Lax${secure(request)}${remember ? `; Max-Age=${ttl / 1000}` : ""}`;
}
export async function endSession(env, request) {
  const token = cookieOf(request);
  if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
  return `${COOKIE}=; Path=/${cookieDomain(env)}; HttpOnly; SameSite=Lax${secure(request)}; Max-Age=0`;
}
// 退出其他设备：只留当前这一个
export async function endOtherSessions(env, request, userId) {
  const token = cookieOf(request);
  if (!token) return 0;
  const r = await env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND token_hash != ?").bind(userId, await sha256(token)).run();
  return r.meta.changes;
}
export async function currentUser(env, request) {
  const token = cookieOf(request);
  if (!token || !env.DB) return null;
  return env.DB.prepare("SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?")
    .bind(await sha256(token), iso()).first();
}

// ---- 邮箱验证码 ----
const codeHash = (email, purpose, code) => sha256(`${email}|${purpose}|${code}`);
async function sendMail(env, email, code, purpose) {
  const what = { register: "注册白话命书", reset: "重设白话命书的密码", email: "把白话命书的登录邮箱改成这个邮箱" }[purpose];
  if (env.MAIL_DEV === "1") { console.log(`[本机验证码] ${email} ${what}：${code}`); return true; }
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) return false;
  // 主题带上网站名、正文说清是谁发的：光是“验证码 123456”容易被 QQ、163 当成垃圾邮件
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: env.MAIL_FROM, to: email, subject: `白话命书验证码：${code}`,
      text: `你好，

你正在${what}（bazi.tingmoon.com），验证码是：${code}
10 分钟内有效，只能用一次。

不是你本人操作的话，不用理会这封邮件，你的账号不会有任何变化。

白话命书 · 临听月` }),
    signal: AbortSignal.timeout(8000),
  }).catch((e) => { console.error("验证码邮件没发出去：连不上发信服务", String(e).slice(0, 120)); return null; });
  // 发信失败时记下原因（Resend 的出错说明里没有验证码），方便在 Cloudflare 日志里查
  if (res && !res.ok) console.error("验证码邮件被发信服务拒绝", res.status, (await res.text().catch(() => "")).slice(0, 200));
  return !!res && res.ok;
}
// 账号有重要变动时给邮箱发一封提醒（改密码、改邮箱、重设密码）。发不出去不影响操作；不写验证码、不放链接
export async function sendNotice(env, to, what, when = new Date()) {
  const t = new Date(when.getTime() + 8 * 3600000).toISOString().replace("T", " ").slice(0, 16);
  const text = `你的白话命书账号刚刚${what}（北京时间 ${t}）。
如果是你本人操作的，不用理会这封邮件。
如果不是你，请马上用“忘记密码”重设密码，并联系我们。`;
  try {
    if (env.MAIL_DEV === "1") { console.log(`[本机通知] ${to}：${what}`); return true; }
    if (!env.RESEND_API_KEY || !env.MAIL_FROM) return false;
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST", headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from: env.MAIL_FROM, to, subject: `账号提醒：${what}`, text }), signal: AbortSignal.timeout(8000),
    });
    return res.ok;
  } catch { return false; }
}
// 返回出错提示，没问题返回 null。邮箱状态不对（注册、改邮箱时已存在，重设时不存在）时不发信，但回复一样，免得被拿来试谁注册过
// purpose：register 注册、reset 重设密码、email 改邮箱。三类各存一行，互不顶替，一类的码不能拿去做另一类的事
export async function sendCode(env, email, purpose) {
  const now = Date.now();
  const last = await env.DB.prepare("SELECT sent_at FROM email_codes WHERE email = ? AND purpose = ?").bind(email, purpose).first();
  if (last && now - Date.parse(last.sent_at) < CODE_GAP) return "刚发过，等一分钟再试";
  const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM email_codes WHERE sent_at > ?").bind(iso(now - DAY)).first();
  if (n >= (Number(env.DAILY_MAIL_MAX) || DAILY_MAIL_MAX)) return "今天发的验证码太多了，明天再试";
  const exists = await env.DB.prepare("SELECT 1 FROM users WHERE email = ?").bind(email).first();
  const should = purpose === "reset" ? !!exists : !exists;
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
  await env.DB.prepare("INSERT OR REPLACE INTO email_codes (email, purpose, code_hash, tries, sent_at, expires_at) VALUES (?, ?, ?, 0, ?, ?)")
    .bind(email, purpose, should ? await codeHash(email, purpose, code) : "-", iso(now), iso(now + CODE_TTL)).run();
  if (should && !(await sendMail(env, email, code, purpose))) return "验证码没有发出去，过一会儿再试";
  return null;
}
// 对了就作废，同一个码不能用两次
export async function useCode(env, email, purpose, code) {
  const row = await env.DB.prepare("SELECT * FROM email_codes WHERE email = ? AND purpose = ?").bind(email, purpose).first();
  if (!row || row.expires_at < iso() || row.tries >= CODE_TRIES) return false;
  if (typeof code !== "string" || (await codeHash(email, purpose, code)) !== row.code_hash) {
    await env.DB.prepare("UPDATE email_codes SET tries = tries + 1 WHERE email = ? AND purpose = ?").bind(email, purpose).run();
    return false;
  }
  await env.DB.prepare("DELETE FROM email_codes WHERE email = ? AND purpose = ?").bind(email, purpose).run();
  return true;
}

// ---- 额度 ----
// 下面两处的 changes()=1：只有前一句真的改到了才往下走。D1 的 batch 是一个事务，要么都成要么都不成，重复点、并发点都不会多扣多加
// 先用会员积分（本周期里够扣的那一份），积分不够再用对应的次数。两步各自是一个事务，第二步会再确认没解锁过，所以不会扣两次
export async function spendCredit(env, userId, chartKey, module, cost, { points = 0, kind = "bazi" } = {}) {
  const now = iso();
  if (points > 0) {
    await env.DB.batch([
      env.DB.prepare(`UPDATE member_periods SET points_left = points_left - ?1 WHERE id = (SELECT id FROM member_periods WHERE user_id = ?2 AND starts_at <= ?3 AND ends_at > ?3 AND points_left >= ?1 ORDER BY ends_at LIMIT 1)
        AND NOT EXISTS (SELECT 1 FROM unlocks WHERE user_id = ?2 AND chart_key = ?4 AND module = ?5)`).bind(points, userId, now, chartKey, module),
      env.DB.prepare("INSERT INTO credit_log (id, user_id, delta, reason, ref, created_at) SELECT ?, ?, ?, 'unlock-points', ?, ? WHERE changes() = 1")
        .bind(randomHex(12), userId, -points, module, now),
      env.DB.prepare("INSERT INTO unlocks (user_id, chart_key, module, created_at) SELECT ?, ?, ?, ? WHERE changes() = 1")
        .bind(userId, chartKey, module, now),
    ]);
    if (await hasUnlock(env, userId, chartKey, module)) return true;
  }
  const take = kind === "pair"
    ? env.DB.prepare("UPDATE extra_credits SET credits = credits - ? WHERE user_id = ? AND kind = 'pair' AND credits >= ? AND NOT EXISTS (SELECT 1 FROM unlocks WHERE user_id = ? AND chart_key = ? AND module = ?)")
    : env.DB.prepare("UPDATE users SET credits = credits - ? WHERE id = ? AND credits >= ? AND NOT EXISTS (SELECT 1 FROM unlocks WHERE user_id = ? AND chart_key = ? AND module = ?)");
  await env.DB.batch([
    take.bind(cost, userId, cost, userId, chartKey, module),
    env.DB.prepare("INSERT INTO credit_log (id, user_id, delta, reason, ref, created_at) SELECT ?, ?, ?, ?, ?, ? WHERE changes() = 1")
      .bind(randomHex(12), userId, -cost, kind === "pair" ? "unlock-pair" : "unlock", module, now),
    env.DB.prepare("INSERT INTO unlocks (user_id, chart_key, module, created_at) SELECT ?, ?, ?, ? WHERE changes() = 1")
      .bind(userId, chartKey, module, now),
  ]);
  return hasUnlock(env, userId, chartKey, module);
}
export const hasUnlock = async (env, userId, chartKey, module) =>
  !!(await env.DB.prepare("SELECT 1 FROM unlocks WHERE user_id = ? AND chart_key = ? AND module = ?").bind(userId, chartKey, module).first());

const MEMBER_KEYS = Object.keys(PACKS).filter((k) => PACKS[k].kind === "member");
const inList = (keys) => keys.map(() => "?").join(", ");
// 会员首充优惠：这个账号还没成功付过会员的钱，也没有“说付好了、等着开通”的会员单
const firstChargeStmt = (env, userId) => env.DB.prepare(`SELECT 1 FROM orders o WHERE o.user_id = ? AND o.pack IN (${inList(MEMBER_KEYS)})
    AND (o.status = 'paid' OR EXISTS (SELECT 1 FROM order_claims c WHERE c.order_id = o.id))
    AND NOT EXISTS (SELECT 1 FROM order_revokes r WHERE r.order_id = o.id) LIMIT 1`).bind(userId, ...MEMBER_KEYS);
export async function firstCharge(env, userId) {
  return !(await firstChargeStmt(env, userId).first());
}
export async function createOrder(env, userId, packKey) {
  const pack = PACKS[packKey];
  const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM orders WHERE user_id = ? AND status = 'pending' AND created_at > ?").bind(userId, iso(Date.now() - DAY)).first();
  if (n >= 5) return { error: "待开通的订单太多了，先联系我处理一下" };
  let fen = pack.fen;
  if (pack.kind === "member") {
    if (await firstCharge(env, userId)) fen = pack.firstFen;
    // 换会员套餐重新下单时，作废还没说付款的旧会员单，免得两张首充价的单都付了
    await env.DB.prepare(`DELETE FROM orders WHERE user_id = ? AND status = 'pending' AND pack IN (${inList(MEMBER_KEYS)})
      AND NOT EXISTS (SELECT 1 FROM order_claims c WHERE c.order_id = orders.id)`).bind(userId, ...MEMBER_KEYS).run();
  }
  for (let i = 0; i < 5; i++) {
    const id = await allocOrderId(env);
    if (!id) return { status: 500, error: "没生成订单号，再试一次" };
    try {
      await env.DB.prepare("INSERT INTO orders (id, user_id, pack, credits, amount_fen, status, created_at) VALUES (?, ?, ?, ?, ?, 'pending', ?)")
        .bind(id, userId, packKey, pack.credits, fen, iso()).run();
      return { order: { id, pack: packKey, title: pack.title, credits: pack.credits, fen } };
    } catch (e) {
      if (!/UNIQUE|constraint/i.test(String(e))) throw e;
    }
  }
  return { status: 500, error: "没生成订单号，再试一次" };
}
// 用户说付好了：记一笔，第一次时发信提醒人工核对。不加额度
export async function claimOrder(env, userId, orderId) {
  if (typeof orderId !== "string") return false;
  const order = await env.DB.prepare("SELECT id, pack, credits, amount_fen FROM orders WHERE id = ? AND user_id = ? AND status = 'pending'").bind(orderId, userId).first();
  if (!order) return false;
  const r = await env.DB.prepare("INSERT OR IGNORE INTO order_claims (order_id, claimed_at) VALUES (?, ?)").bind(order.id, iso()).run();
  if (r.meta.changes && env.BOT_NOTIFY_URL && env.BAZI_BOT_SECRET) {
    // 通知 Telegram 机器人：机器人给阿霖发一条带“开通”按钮的消息。发不出去不影响用户，邮件和开通命令仍可用
    const u = await env.DB.prepare("SELECT email FROM users WHERE id = ?").bind(userId).first();
    await fetch(env.BOT_NOTIFY_URL, {
      method: "POST", headers: { "x-bazi-secret": env.BAZI_BOT_SECRET, "content-type": "application/json" },
      body: JSON.stringify({ orderId: order.id, email: u?.email ?? "", credits: order.credits, title: PACKS[order.pack]?.title ?? "", fen: order.amount_fen }),
      signal: AbortSignal.timeout(8000),
    }).catch((e) => console.error("机器人通知没发出去", e));
  }
  if (r.meta.changes && env.NOTIFY_EMAIL && env.RESEND_API_KEY && env.MAIL_FROM) {
    // 通知发不出去也不影响用户：开通页里照样能看到这张单
    await fetch("https://api.resend.com/emails", {
      method: "POST", headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from: env.MAIL_FROM, to: env.NOTIFY_EMAIL, subject: `有人付款待确认 ¥${order.amount_fen / 100}`,
        text: `订单号 ${order.id}，${PACKS[order.pack]?.title ?? order.credits}，¥${order.amount_fen / 100}。\n先到支付宝核对到账和备注，再到 Telegram 机器人收到的那条消息里点“开通”。` }),
    }).catch((e) => console.error("付款通知没发出去", e));
  }
  return true;
}
// 用户自己取消没付的单：只能取消自己的、还没点“我已付款”的单（点过的已经通知人工核对了，不能悄悄删）
export async function cancelOrder(env, userId, orderId) {
  if (typeof orderId !== "string") return "none";
  const order = await env.DB.prepare("SELECT id, EXISTS (SELECT 1 FROM order_claims c WHERE c.order_id = orders.id) AS claimed FROM orders WHERE id = ? AND user_id = ? AND status = 'pending'").bind(orderId, userId).first();
  if (!order) return "none";
  if (order.claimed) return "claimed";
  const r = await env.DB.prepare("DELETE FROM orders WHERE id = ? AND user_id = ? AND status = 'pending' AND NOT EXISTS (SELECT 1 FROM order_claims c WHERE c.order_id = orders.id)").bind(orderId, userId).run();
  return r.meta.changes ? "ok" : "claimed";
}
const withTitle = (o) => ({ ...o, title: PACKS[o.pack]?.title ?? `${o.credits}` });
// 开通页要看的单：说付好了的排最前面
export async function pendingOrders(env) {
  const { results } = await env.DB.prepare(`SELECT o.id, o.pack, o.credits, o.amount_fen AS fen, o.created_at AS createdAt, u.email, c.claimed_at AS claimedAt
    FROM orders o JOIN users u ON u.id = o.user_id LEFT JOIN order_claims c ON c.order_id = o.id
    WHERE o.status = 'pending' AND o.created_at > ? ORDER BY c.claimed_at IS NULL, COALESCE(c.claimed_at, o.created_at) DESC LIMIT 50`).bind(iso(Date.now() - 14 * DAY)).all();
  return results.map(withTitle);
}
// 按订单号查一张单，不管有没有开通、过了多久。粘贴时多了空格、大小写不对也能查到
export async function findOrder(env, orderId) {
  const id = normOrderId(orderId);
  if (!id) return null;
  return env.DB.prepare(`SELECT o.id, o.pack, o.status, o.credits, o.amount_fen AS fen, o.created_at AS createdAt, o.paid_at AS paidAt, u.email, c.claimed_at AS claimedAt, v.revoked_at AS revokedAt, v.deducted AS revokedDeducted, v.shortfall AS revokedShortfall
    FROM orders o JOIN users u ON u.id = o.user_id LEFT JOIN order_claims c ON c.order_id = o.id LEFT JOIN order_revokes v ON v.order_id = o.id WHERE o.id = ?`).bind(id).first().then((r) => r && withTitle(r));
}
// 确认收到钱以后开通：人工开通、以后的收款回调都走这里。同一张订单只会加一次
export async function grantOrder(env, orderId) {
  const now = iso();
  const order = await env.DB.prepare("SELECT pack FROM orders WHERE id = ?").bind(orderId).first();
  const kind = PACKS[order?.pack]?.kind || "bazi";
  // 第一句抢到“待开通 → 已开通”的才往下走（changes() = 1），所以同一张单只会加一次
  const take = env.DB.prepare("UPDATE orders SET status = 'paid', paid_at = ? WHERE id = ? AND status = 'pending'").bind(now, orderId);
  const give = kind === "pair"
    ? env.DB.prepare("INSERT INTO extra_credits (user_id, kind, credits) SELECT user_id, 'pair', credits FROM orders WHERE id = ? AND changes() = 1 ON CONFLICT (user_id, kind) DO UPDATE SET credits = credits + excluded.credits").bind(orderId)
    : kind === "member"
      // 新周期接在已有周期后面：还有没过期的会员时，从它结束的那一刻开始（提前续费不浪费，也不叠加积分）
      ? env.DB.prepare(`INSERT INTO member_periods (id, user_id, order_id, plan, points_total, points_left, starts_at, ends_at)
          SELECT ?1, o.user_id, o.id, o.pack, o.credits, o.credits, s.st, strftime('%Y-%m-%dT%H:%M:%fZ', s.st, '+1 month')
          FROM orders o, (SELECT MAX(?2, COALESCE((SELECT MAX(ends_at) FROM member_periods WHERE user_id = (SELECT user_id FROM orders WHERE id = ?3)), ?2)) AS st) s
          WHERE o.id = ?3 AND changes() = 1`).bind(randomHex(12), now, orderId)
      : env.DB.prepare("UPDATE users SET credits = credits + (SELECT credits FROM orders WHERE id = ?) WHERE id = (SELECT user_id FROM orders WHERE id = ?) AND changes() = 1").bind(orderId, orderId);
  const res = await env.DB.batch([
    take, give,
    env.DB.prepare("INSERT INTO credit_log (id, user_id, delta, reason, ref, created_at) SELECT ?, user_id, credits, ?, id, ? FROM orders WHERE id = ? AND changes() = 1")
      .bind(randomHex(12), kind === "member" ? "member" : kind === "pair" ? "order-pair" : "order", now, orderId),
  ]);
  return res[0].meta.changes === 1;
}

// 撤回开通：开错了、退款了，把这张订单加的额度扣回去。返回 null＝没有这张“已开通”的订单；{ already: true }＝之前已经撤回过；
// 否则 { revoked: true, kind, credits, deducted, shortfall, email }。额度已被用掉一部分时只扣剩下的（不会扣成负数），shortfall 是没法扣回的数量；
// 已经用额度解锁的命盘不撤销。会员单直接删掉那个周期（剩下的积分作废）。同一张订单只能撤回一次，放在一个事务里，连点也只扣一次
export async function revokeOrder(env, orderId, note = "") {
  const id = normOrderId(orderId);
  if (!id) return null;
  const order = await env.DB.prepare("SELECT o.id, o.user_id AS userId, o.pack, o.credits, u.email FROM orders o JOIN users u ON u.id = o.user_id WHERE o.id = ? AND o.status = 'paid'").bind(id).first();
  if (!order) return null;
  if (await env.DB.prepare("SELECT 1 FROM order_revokes WHERE order_id = ?").bind(id).first()) return { already: true };
  const kind = PACKS[order.pack]?.kind || "bazi";
  const have = kind === "member"
    ? (await env.DB.prepare("SELECT points_left AS n FROM member_periods WHERE order_id = ?").bind(id).first())?.n ?? 0
    : kind === "pair"
      ? (await env.DB.prepare("SELECT credits AS n FROM extra_credits WHERE user_id = ? AND kind = 'pair'").bind(order.userId).first())?.n ?? 0
      : (await env.DB.prepare("SELECT credits AS n FROM users WHERE id = ?").bind(order.userId).first())?.n ?? 0;
  const deducted = Math.min(order.credits, have), shortfall = order.credits - deducted;
  const rid = randomHex(12), now = iso();
  const mine = "EXISTS (SELECT 1 FROM order_revokes WHERE order_id = ?1 AND rid = ?2)";
  const take = kind === "member"
    ? env.DB.prepare(`DELETE FROM member_periods WHERE order_id = ?1 AND ${mine}`).bind(id, rid)
    : kind === "pair"
      ? env.DB.prepare(`UPDATE extra_credits SET credits = MAX(0, credits - ?3) WHERE user_id = ?4 AND kind = 'pair' AND ${mine}`).bind(id, rid, order.credits, order.userId)
      : env.DB.prepare(`UPDATE users SET credits = MAX(0, credits - ?3) WHERE id = ?4 AND ${mine}`).bind(id, rid, order.credits, order.userId);
  const res = await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO order_revokes (order_id, rid, user_id, kind, credits, deducted, shortfall, note, revoked_at) SELECT ?1, ?2, user_id, ?3, credits, ?4, ?5, ?6, ?7 FROM orders WHERE id = ?1 AND status = 'paid'")
      .bind(id, rid, kind, deducted, shortfall, String(note || "").slice(0, 80), now),
    take,
    env.DB.prepare(`INSERT INTO credit_log (id, user_id, delta, reason, ref, created_at) SELECT ?3, ?4, ?5, ?6, ?1, ?7 WHERE ${mine}`)
      .bind(id, rid, randomHex(12), order.userId, -deducted, kind === "member" ? "revoke-member" : kind === "pair" ? "revoke-pair" : "revoke", now),
  ]);
  return res[0].meta.changes === 1 ? { revoked: true, kind, credits: order.credits, deducted, shortfall, email: order.email } : { already: true };
}

// ---- 邀请 ----
const monthCN = (t = Date.now()) => iso(t + 8 * 3600000).slice(0, 7);
// 同一个邮箱只算一次：a+1@x.com 和 a@x.com 算同一个；Gmail 的点也不算数（a.b@gmail.com 就是 ab@gmail.com）
export function inviteKey(email) {
  const [local, domain] = email.split("@");
  const base = local.split("+")[0];
  return `${domain === "gmail.com" || domain === "googlemail.com" ? base.replace(/\./g, "") : base}@${domain === "googlemail.com" ? "gmail.com" : domain}`;
}
// 先读；没有才写。大多数时候只读，打开页面就不会去写库
async function inviteCode(env, userId, known) {
  if (known) return known;
  await env.DB.prepare("INSERT OR IGNORE INTO invite_codes (user_id, code, created_at) VALUES (?, ?, ?)").bind(userId, randomHex(5), iso()).run();
  return (await env.DB.prepare("SELECT code FROM invite_codes WHERE user_id = ?").bind(userId).first()).code;
}
// 新用户注册成功后调用。邀请码不对、是自己、这个邮箱算过，都只是不计数，不影响注册
export async function recordInvite(env, inviteeId, email, code) {
  if (typeof code !== "string" || !/^[0-9a-f]{10}$/.test(code)) return false;
  const owner = await env.DB.prepare("SELECT user_id FROM invite_codes WHERE code = ?").bind(code).first();
  if (!owner || owner.user_id === inviteeId) return false;
  const r = await env.DB.prepare("INSERT OR IGNORE INTO invites (invitee_id, inviter_id, email_key, created_at) VALUES (?, ?, ?, ?)")
    .bind(inviteeId, owner.user_id, inviteKey(email), iso()).run();
  return r.meta.changes === 1;
}
const inviteStmt = (env, userId) => env.DB.prepare(`SELECT
    (SELECT COUNT(*) FROM invites WHERE inviter_id = ?1) AS total,
    (SELECT COUNT(*) FROM invite_redeems WHERE user_id = ?1) AS used,
    (SELECT COUNT(*) FROM invite_redeems WHERE user_id = ?1 AND month = ?2) AS monthUsed`).bind(userId, monthCN());
async function inviteView(env, userId, row, knownCode) {
  const left = row.total - row.used * INVITE_NEED;
  return {
    code: await inviteCode(env, userId, knownCode), total: row.total, left, need: INVITE_NEED,
    monthUsed: row.monthUsed, monthMax: INVITE_MONTH_MAX,
    canRedeem: left >= INVITE_NEED && row.monthUsed < INVITE_MONTH_MAX,
  };
}
// 换 1 次额度。和扣额度一样放在一个事务里，连点也只换一次
export async function redeemInvite(env, userId) {
  const now = iso(), month = monthCN(), id = randomHex(12);
  const res = await env.DB.batch([
    env.DB.prepare(`INSERT INTO invite_redeems (id, user_id, month, created_at) SELECT ?, ?, ?, ?
      WHERE (SELECT COUNT(*) FROM invites WHERE inviter_id = ?) - ? * (SELECT COUNT(*) FROM invite_redeems WHERE user_id = ?) >= ?
        AND (SELECT COUNT(*) FROM invite_redeems WHERE user_id = ? AND month = ?) < ?`)
      .bind(id, userId, month, now, userId, INVITE_NEED, userId, INVITE_NEED, userId, month, INVITE_MONTH_MAX),
    env.DB.prepare("UPDATE users SET credits = credits + 1 WHERE id = ? AND changes() = 1").bind(userId),
    env.DB.prepare("INSERT INTO credit_log (id, user_id, delta, reason, ref, created_at) SELECT ?, ?, 1, 'invite', ?, ? WHERE changes() = 1").bind(randomHex(12), userId, id, now),
  ]);
  return res[0].meta.changes === 1;
}

// 会员：现在有效的那个周期，以及排在后面的周期
const memberStmt = (env, userId) => env.DB.prepare("SELECT plan, points_total, points_left, starts_at, ends_at FROM member_periods WHERE user_id = ? AND ends_at > ? ORDER BY starts_at").bind(userId, iso());
function memberView(results, firstCharge) {
  const now = iso();
  const cur = results.find((r) => r.starts_at <= now);
  return {
    active: cur ? { plan: cur.plan, title: PACKS[cur.plan]?.title, pointsLeft: cur.points_left, pointsTotal: cur.points_total, endsAt: cur.ends_at } : null,
    queued: results.filter((r) => r.starts_at > now).map((r) => ({ plan: r.plan, title: PACKS[r.plan]?.title, startsAt: r.starts_at })),
    firstCharge,
  };
}

// 新账号送 1 次八字额度（WELCOME_GIFT=1 才送）。同一个邮箱（按邀请的规则归一）只送一次；每天最多送 GIFT_DAILY_MAX 个（默认 50），免得被批量注册刷空。
// 三句在一个事务里，主键冲突或超上限时后两句都不执行（changes() = 0）
export const giftOn = (env) => env.WELCOME_GIFT === "1";
export async function giveWelcome(env, userId, email) {
  if (!giftOn(env)) return false;
  const now = iso(), max = Number(env.GIFT_DAILY_MAX) || 50;
  const res = await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO welcome_gifts (email_key, user_id, created_at) SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM welcome_gifts WHERE created_at > ?4) < ?5")
      .bind(inviteKey(email), userId, now, iso(Date.now() - DAY), max),
    env.DB.prepare("UPDATE users SET credits = credits + 1 WHERE id = ? AND changes() = 1").bind(userId),
    env.DB.prepare("INSERT INTO credit_log (id, user_id, delta, reason, ref, created_at) SELECT ?, ?, 1, 'welcome', NULL, ? WHERE changes() = 1").bind(randomHex(12), userId, now),
  ]);
  return res[0].meta.changes === 1;
}

// 页面要显示的账号信息
// 账号状态每次打开页面都要读：七条查询合成一次批量请求（一趟往返），不要一条一条排队
export async function accountView(env, user) {
  if (!user) return null;
  const [unlocks, pending, pair, periods, charged, inv, code] = await env.DB.batch([
    env.DB.prepare("SELECT chart_key, module FROM unlocks WHERE user_id = ? ORDER BY created_at DESC LIMIT 200").bind(user.id),
    env.DB.prepare(`SELECT o.id, o.pack, o.credits, o.amount_fen AS fen, c.claimed_at AS claimedAt FROM orders o LEFT JOIN order_claims c ON c.order_id = o.id
      WHERE o.user_id = ? AND o.status = 'pending' ORDER BY o.created_at DESC LIMIT 1`).bind(user.id),
    env.DB.prepare("SELECT credits FROM extra_credits WHERE user_id = ? AND kind = 'pair'").bind(user.id),
    memberStmt(env, user.id),
    firstChargeStmt(env, user.id),
    inviteStmt(env, user.id),
    env.DB.prepare("SELECT code FROM invite_codes WHERE user_id = ?").bind(user.id),
  ]);
  const pend = pending.results[0];
  return {
    email: user.email, credits: user.credits, pairCredits: pair.results[0]?.credits ?? 0,
    member: memberView(periods.results, charged.results.length === 0),
    unlocks: unlocks.results.map((u) => ({ chartKey: u.chart_key, module: u.module })),
    pending: pend ? { ...pend, title: PACKS[pend.pack]?.title } : null,
    invite: await inviteView(env, user.id, inv.results[0], code.results[0]?.code),
  };
}
export const sameSecret = async (a, b) => !!a && !!b && (await sha256(a)) === (await sha256(b));
