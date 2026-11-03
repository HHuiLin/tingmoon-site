// 账号和额度：登录状态、密码、邮箱验证码、订单、加减额度。只在服务器上运行。
// 开关都在环境变量里，线上没设时一律关闭，页面和现在一样，不用登录、完整版显示“即将开放”：
//   ACCOUNT_OPEN=1      开放注册、登录、买额度，同时所有功能都要先登录
//   RESEND_API_KEY、MAIL_FROM  发验证码邮件（本机 MAIL_DEV=1 时打印在服务器窗口里）
//   ADMIN_TOKEN         人工开通额度用的口令（POST /api/account/grant）
//   PAY_DEV=1           只给本机：页面上出现“模拟付款”

export const PACKS = {
  one: { title: "解锁 1 张命盘", credits: 1, fen: 990 },
  five: { title: "解锁 5 张命盘", credits: 5, fen: 3900, note: "给家人朋友也看看" },
};
export const SUPPORT_URL = "https://t.me/LinTingMoon_bot";

const DAY = 86400000;
const CODE_TTL = 10 * 60000, CODE_GAP = 60000, CODE_TRIES = 5;
const LOCK_FAILS = 5, LOCK_TIME = 15 * 60000;
const PASS_ITERS = 100000; // Cloudflare Workers 的 PBKDF2 最多 10 万次
const DAILY_MAIL_MAX = 300;
const COOKIE = "bazi_session";

const iso = (t = Date.now()) => new Date(t).toISOString();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const randomHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha256 = async (text) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));

export const normEmail = (s) => {
  const e = typeof s === "string" ? s.trim().toLowerCase() : "";
  return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
};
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
export async function startSession(env, request, userId, remember) {
  const token = randomHex(32), ttl = remember ? 30 * DAY : DAY;
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND expires_at < ?").bind(userId, iso()),
    env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").bind(await sha256(token), userId, iso(Date.now() + ttl)),
  ]);
  return `${COOKIE}=${token}; Path=/api; HttpOnly; SameSite=Lax${secure(request)}${remember ? `; Max-Age=${ttl / 1000}` : ""}`;
}
export async function endSession(env, request) {
  const token = cookieOf(request);
  if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
  return `${COOKIE}=; Path=/api; HttpOnly; SameSite=Lax${secure(request)}; Max-Age=0`;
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
  const what = purpose === "register" ? "注册白话命书" : "重设白话命书的密码";
  if (env.MAIL_DEV === "1") { console.log(`[本机验证码] ${email} ${what}：${code}`); return true; }
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) return false;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: env.MAIL_FROM, to: email, subject: `验证码 ${code}`, text: `你正在${what}，验证码是 ${code}，10 分钟内有效。\n不是你本人操作的话，不用理会这封邮件。` }),
  });
  return res.ok;
}
// 返回出错提示，没问题返回 null。邮箱状态不对（注册时已存在、重设时不存在）时不发信，但回复一样，免得被拿来试谁注册过
export async function sendCode(env, email, purpose) {
  const now = Date.now();
  const last = await env.DB.prepare("SELECT sent_at FROM email_codes WHERE email = ? AND purpose = ?").bind(email, purpose).first();
  if (last && now - Date.parse(last.sent_at) < CODE_GAP) return "刚发过，等一分钟再试";
  const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM email_codes WHERE sent_at > ?").bind(iso(now - DAY)).first();
  if (n >= (Number(env.DAILY_MAIL_MAX) || DAILY_MAIL_MAX)) return "今天发的验证码太多了，明天再试";
  const exists = await env.DB.prepare("SELECT 1 FROM users WHERE email = ?").bind(email).first();
  const should = purpose === "register" ? !exists : !!exists;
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
export async function spendCredit(env, userId, chartKey, module, cost) {
  const now = iso();
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET credits = credits - ? WHERE id = ? AND credits >= ? AND NOT EXISTS (SELECT 1 FROM unlocks WHERE user_id = ? AND chart_key = ? AND module = ?)")
      .bind(cost, userId, cost, userId, chartKey, module),
    env.DB.prepare("INSERT INTO credit_log (id, user_id, delta, reason, ref, created_at) SELECT ?, ?, ?, 'unlock', ?, ? WHERE changes() = 1")
      .bind(randomHex(12), userId, -cost, module, now),
    env.DB.prepare("INSERT INTO unlocks (user_id, chart_key, module, created_at) SELECT ?, ?, ?, ? WHERE changes() = 1")
      .bind(userId, chartKey, module, now),
  ]);
  return hasUnlock(env, userId, chartKey, module);
}
export const hasUnlock = async (env, userId, chartKey, module) =>
  !!(await env.DB.prepare("SELECT 1 FROM unlocks WHERE user_id = ? AND chart_key = ? AND module = ?").bind(userId, chartKey, module).first());

export async function createOrder(env, userId, packKey) {
  const pack = PACKS[packKey];
  const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM orders WHERE user_id = ? AND status = 'pending' AND created_at > ?").bind(userId, iso(Date.now() - DAY)).first();
  if (n >= 5) return { error: "待开通的订单太多了，先联系我处理一下" };
  const id = "TM" + Date.now().toString(36).toUpperCase() + randomHex(2).toUpperCase();
  await env.DB.prepare("INSERT INTO orders (id, user_id, pack, credits, amount_fen, status, created_at) VALUES (?, ?, ?, ?, ?, 'pending', ?)")
    .bind(id, userId, packKey, pack.credits, pack.fen, iso()).run();
  return { order: { id, pack: packKey, title: pack.title, credits: pack.credits, fen: pack.fen } };
}
// 确认收到钱以后开通：人工开通、以后的收款回调都走这里。同一张订单只会加一次
export async function grantOrder(env, orderId) {
  const now = iso();
  const res = await env.DB.batch([
    env.DB.prepare("UPDATE orders SET status = 'paid', paid_at = ? WHERE id = ? AND status = 'pending'").bind(now, orderId),
    env.DB.prepare("UPDATE users SET credits = credits + (SELECT credits FROM orders WHERE id = ?) WHERE id = (SELECT user_id FROM orders WHERE id = ?) AND changes() = 1").bind(orderId, orderId),
    env.DB.prepare("INSERT INTO credit_log (id, user_id, delta, reason, ref, created_at) SELECT ?, user_id, credits, 'order', id, ? FROM orders WHERE id = ? AND changes() = 1").bind(randomHex(12), now, orderId),
  ]);
  return res[0].meta.changes === 1;
}

// 页面要显示的账号信息
export async function accountView(env, user) {
  if (!user) return null;
  const { results: unlocks } = await env.DB.prepare("SELECT chart_key, module FROM unlocks WHERE user_id = ? ORDER BY created_at DESC LIMIT 200").bind(user.id).all();
  const pending = await env.DB.prepare("SELECT id, pack, credits, amount_fen AS fen FROM orders WHERE user_id = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 1").bind(user.id).first();
  return {
    email: user.email, credits: user.credits,
    unlocks: unlocks.map((u) => ({ chartKey: u.chart_key, module: u.module })),
    pending: pending ? { ...pending, title: PACKS[pending.pack]?.title } : null,
  };
}
export const sameSecret = async (a, b) => !!a && !!b && (await sha256(a)) === (await sha256(b));
