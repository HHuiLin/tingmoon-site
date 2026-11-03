// 接口只收本站页面发来的请求（反馈、付费内容共用）。只在服务器上运行，不会发到网站上。
// 经过腾讯云 EdgeOne 转发时，Functions 看到的网址是 bazi-cece.pages.dev，不是 bazi.tingmoon.com，
// 所以不能比对网址，要看浏览器带来的 Origin：它始终是用户实际打开的页面地址。
// 放行：tingmoon.com 的各个 https 子域名（正式网址、EdgeOne 测试网址），以及同源（本机测试）。
// 不带 Origin 的（不是浏览器发的）照旧放行：Origin 只挡得住别的网站的页面，挡不住脚本，防刷靠每日上限。
const SITE = /^https:\/\/([a-z0-9-]+\.)*tingmoon\.com$/;

const sha256 = async (text) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
// 请求是不是 EdgeOne 转来的（见 functions/api/_middleware.js）。比较摘要，比对时间不随内容变化
export async function originSecretOk(request, env) {
  if (!env.ORIGIN_SECRET) return true;
  const [a, b] = await Promise.all([sha256(request.headers.get("x-tm-origin-secret") || ""), sha256(env.ORIGIN_SECRET)]);
  return a.every((x, i) => x === b[i]);
}

export function originOk(request) {
  const origin = request.headers.get("origin");
  return !origin || SITE.test(origin) || origin === new URL(request.url).origin;
}
