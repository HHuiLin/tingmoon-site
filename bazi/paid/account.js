// 账号：登录状态、密码、邮箱验证码。只在服务器上运行。付款和开通不在账号上，见 sku-pay.js。
// 开关都在环境变量里，线上没设时一律关闭，页面和现在一样，不用登录、完整版显示“即将开放”：
//   ACCOUNT_OPEN=1      开放注册、登录（书房发言、反馈要登录）
//   RESEND_API_KEY、MAIL_FROM  发验证码邮件（本机 MAIL_DEV=1 时打印在服务器窗口里）
//   ALIPAY_QR           支付宝收款码图片的路径（如 share/alipay-qr.png）。设了就在下单页显示
//   NOTIFY_EMAIL        用户点“我已付款”时通知谁（加密变量，不写进仓库）
//   SUPPORT_WECHAT、SUPPORT_URL、SUPPORT_EMAIL  用户有问题时联系谁：微信号、Telegram 网址、邮箱（有几个显示几个）
//   ADMIN_TOKEN         人工开通订单用的口令（机器人和 POST /api/account/grant）
//   SHELF_ADMIN_TOKEN   书房后台的口令。没设时沿用 ADMIN_TOKEN；设了以后书房只认它
//   RATE_SALT           限流摘要的盐。没设时沿用 ADMIN_TOKEN

export const SUPPORT_URL = "https://t.me/LinTingMoon_bot";

// 开了开关、数据库和发信都就绪才算开放。开放后所有功能都要登录，发不出验证码等于谁都用不了网站，所以发信没配好时宁可当没开
export const accountOpen = (env) => env.ACCOUNT_OPEN === "1" && !!env.DB && (env.MAIL_DEV === "1" || (!!env.RESEND_API_KEY && !!env.MAIL_FROM));

const DAY = 86400000;
const CODE_TTL = 10 * 60000, CODE_GAP = 60000, CODE_TRIES = 5;
const LOCK_FAILS = 5, LOCK_TIME = 15 * 60000;
const PASS_ITERS = 100000; // Cloudflare Workers 的 PBKDF2 最多 10 万次
const DAILY_MAIL_MAX = 100; // Resend 免费版每天 100 封
// 全站账号：登录凭证叫 tm_session，环境变量 COOKIE_DOMAIN（线上是 .linyii.xin）让主站、八字、书房、颐养都认同一个登录。本机不设就只认当前地址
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
// 真实 IP：优先用阿里云 ESA 写入的 x-tm-client-ip（托管转换“添加真实客户端 IP 标头”），没有时用 cf-connecting-ip。
// 原来还认 EdgeOne 的 eo-connecting-ip，换 ESA 后去掉了：ESA 不会改写这个头，访客可以自己带。
// 配了 ORIGIN_SECRET 后，不经过 ESA 的请求到不了这里（functions/api/_middleware.js），所以这些头不能被伪造
const HOUR = 3600000;
// 摘要里加的盐。RATE_SALT 没设时沿用 ADMIN_TOKEN（以前的做法），设了以后两样就分开：换开通口令不会清掉限流计数，反过来也一样
const saltOf = (env) => env.RATE_SALT || env.ADMIN_TOKEN || "";
export const clientIp = (request) => request.headers.get("x-tm-client-ip") || request.headers.get("cf-connecting-ip") || null;
export async function overLimit(env, action, subject, max, windowMs = HOUR) {
  if (!subject) return false; // 本机测试没有 IP；线上 Cloudflare 一定会带
  const now = Date.now();
  const key = await sha256(`${saltOf(env)}|${iso(now).slice(0, 10)}|${action}|${subject}|${Math.floor(now / windowMs)}`);
  const row = await env.DB.prepare("INSERT INTO rate_limits (key, n, expires_at) VALUES (?, 1, ?) ON CONFLICT (key) DO UPDATE SET n = n + 1 RETURNING n")
    .bind(key, iso(now + windowMs + DAY)).first();
  if (Math.random() < .01) await env.DB.prepare("DELETE FROM rate_limits WHERE expires_at < ?").bind(iso(now)).run();
  return row.n > max;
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
// 每天实际发出的验证码计数（记在 rate_limits 里，不随验证成功删掉，也没法靠空邮箱探测打满上限）
const mailDayKey = (env, now) => sha256(`${saltOf(env)}|mail-day|${iso(now).slice(0, 10)}`);
async function mailDayFull(env, now) {
  const row = await env.DB.prepare("SELECT n FROM rate_limits WHERE key = ?").bind(await mailDayKey(env, now)).first();
  return (row?.n || 0) >= (Number(env.DAILY_MAIL_MAX) || DAILY_MAIL_MAX);
}
async function noteMailSent(env, now) {
  await env.DB.prepare("INSERT INTO rate_limits (key, n, expires_at) VALUES (?, 1, ?) ON CONFLICT (key) DO UPDATE SET n = n + 1")
    .bind(await mailDayKey(env, now), iso(now + 2 * DAY)).run();
}
async function sendMail(env, email, code, purpose) {
  const what = { register: "注册白话命书", reset: "重设白话命书的密码", email: "把白话命书的登录邮箱改成这个邮箱" }[purpose];
  if (env.MAIL_DEV === "1") { console.log(`[本机验证码] ${email} ${what}：${code}`); return true; }
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) return false;
  // 主题带上网站名、正文说清是谁发的：光是“验证码 123456”容易被 QQ、163 当成垃圾邮件
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: env.MAIL_FROM, to: email, subject: `白话命书验证码：${code}`,
      text: `你好，

你正在${what}（bazi.linyii.xin），验证码是：${code}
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
  if (await mailDayFull(env, now)) return "今天发的验证码太多了，明天再试";
  const exists = await env.DB.prepare("SELECT 1 FROM users WHERE email = ?").bind(email).first();
  const should = purpose === "reset" ? !!exists : !exists;
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
  await env.DB.prepare("INSERT OR REPLACE INTO email_codes (email, purpose, code_hash, tries, sent_at, expires_at) VALUES (?, ?, ?, 0, ?, ?)")
    .bind(email, purpose, should ? await codeHash(email, purpose, code) : "-", iso(now), iso(now + CODE_TTL)).run();
  if (should) {
    if (!(await sendMail(env, email, code, purpose))) return "验证码没有发出去，过一会儿再试";
    await noteMailSent(env, now);
  }
  return null;
}
// 对了就作废，同一个码不能用两次；按删掉的行数确认，并发提交也只放过一次
export async function useCode(env, email, purpose, code) {
  const row = await env.DB.prepare("SELECT * FROM email_codes WHERE email = ? AND purpose = ?").bind(email, purpose).first();
  if (!row || row.expires_at < iso() || row.tries >= CODE_TRIES) return false;
  if (typeof code !== "string" || (await codeHash(email, purpose, code)) !== row.code_hash) {
    await env.DB.prepare("UPDATE email_codes SET tries = tries + 1 WHERE email = ? AND purpose = ?").bind(email, purpose).run();
    return false;
  }
  const del = await env.DB.prepare("DELETE FROM email_codes WHERE email = ? AND purpose = ? AND code_hash = ?").bind(email, purpose, row.code_hash).run();
  return del.meta.changes === 1;
}

// 页面要显示的账号信息
export const accountView = (user) => (user ? { email: user.email } : null);

// 开放登录后，反馈这类写入只收登录的人；没开放、本机预览时不拦
export async function signedIn(env, request) {
  if (env.PAID_PREVIEW === "1" || !accountOpen(env)) return true;
  return !!(await currentUser(env, request));
}
export const sameSecret = async (a, b) => !!a && !!b && (await sha256(a)) === (await sha256(b));
