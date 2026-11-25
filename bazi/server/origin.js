const SITE = /^https:\/\/([a-z0-9-]+\.)*linyii\.xin$/;
const LOCAL_PAGE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

const sha256 = async (text) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));

async function sameSecret(given, expected) {
  const [a, b] = await Promise.all([sha256(given), sha256(expected)]);
  return a.every((x, i) => x === b[i]);
}

export async function originSecretOk(request, env) {
  return !env.ORIGIN_SECRET || sameSecret(request.headers.get("x-tm-origin-secret") || "", env.ORIGIN_SECRET);
}

// 外部：阿里云 ESA 回源时 Host 要设成 bazi-cece.pages.dev，Cloudflare Pages 才接，所以 request.url 不是访客打开的网址，只能看浏览器带来的 Origin。
export function notFromOtherSite(request) {
  const origin = request.headers.get("origin");
  return !origin || SITE.test(origin) || origin === new URL(request.url).origin;
}

const localDevPage = (origin, env) => env?.MAIL_DEV === "1" && LOCAL_PAGE.test(origin || "");

export function corsHeaders(request, env) {
  const origin = request.headers.get("origin");
  if (!origin || !(SITE.test(origin) || localDevPage(origin, env))) return {};
  return { "access-control-allow-origin": origin, "access-control-allow-credentials": "true", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "content-type", "access-control-max-age": "600", vary: "Origin" };
}

export const originOkFor = (request, env) => notFromOtherSite(request) || localDevPage(request.headers.get("origin"), env);
