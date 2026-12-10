import { createHash, createHmac } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, extname, join, relative, sep } from "node:path";

export const COS_BUCKET = "anshi-site-1453079418";
export const COS_REGION = "ap-guangzhou";
export const COS_HOST = `${COS_BUCKET}.cos.${COS_REGION}.myqcloud.com`;
export const SITE_HOST = "linyii.xin";
export const MOVE_URL = { host: "bazi.linyii.xin", path: "/move", file: "bazi/move.html" };
export const PAGES_DEFAULT_CACHE = "public, max-age=0, must-revalidate";

const NOT_SERVED = new Set(["_headers", "_redirects"]);
const SERVED_AS_ERROR_PAGE = "404.html";

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript",
  ".mjs": "application/javascript",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml",
  ".ics": "text/calendar; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".ogg": "audio/ogg",
  ".wasm": "application/wasm",
};

export function contentTypeOf(file) {
  return CONTENT_TYPES[extname(file).toLowerCase()] || "application/octet-stream";
}

export function parseHeadersFile(text) {
  const rules = [];
  let rule = null;
  for (const raw of text.split("\n")) {
    if (!raw.trim() || raw.trim().startsWith("#")) continue;
    if (!/^\s/.test(raw)) {
      rule = { pattern: raw.trim(), set: [], detach: [] };
      rules.push(rule);
      continue;
    }
    if (!rule) throw new Error(`_headers 第一行要是路径：${raw}`);
    const line = raw.trim();
    if (line.startsWith("!")) {
      rule.detach.push(line.slice(1).trim().toLowerCase());
      continue;
    }
    const colon = line.indexOf(":");
    if (colon < 1) throw new Error(`_headers 里看不懂这一行：${raw}`);
    rule.set.push([line.slice(0, colon).trim(), line.slice(colon + 1).trim()]);
  }
  return rules;
}

function patternMatches(pattern, path) {
  const re = new RegExp(`^${pattern.split("*").map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`);
  return re.test(path);
}

export function headersFor(rules, path) {
  const out = new Map();
  for (const rule of rules) {
    if (!patternMatches(rule.pattern, path)) continue;
    for (const name of rule.detach) out.delete(name);
    for (const [name, value] of rule.set) {
      const key = name.toLowerCase();
      out.set(key, out.has(key) ? `${out.get(key)}, ${value}` : value);
    }
  }
  return out;
}

export function parseRedirectsFile(text) {
  return text.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#")).map((l) => {
    const [from, to, status = "302"] = l.split(/\s+/);
    return { from, to, status: Number(status) };
  });
}

function filesUnder(dir) {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...filesUnder(p));
    else out.push(p);
  }
  return out;
}

export function urlPathOf(rel) {
  if (rel === "index.html") return "/";
  if (rel.endsWith("/index.html")) return `/${rel.slice(0, -"index.html".length)}`;
  if (rel.endsWith(".html")) return `/${rel.slice(0, -".html".length)}`;
  return `/${rel}`;
}

export function cleanUrlRedirects(rel) {
  if (!rel.endsWith(".html") || rel === SERVED_AS_ERROR_PAGE) return [];
  const to = urlPathOf(rel);
  const froms = to.endsWith("/") ? [`/${rel}`] : [`/${rel}`, `${to}/`];
  return froms.map((from) => ({ from, to, status: 301 }));
}

export function cosKeysOf(rel) {
  if (rel.endsWith(".html") && basename(rel) !== "index.html" && rel !== SERVED_AS_ERROR_PAGE) return [rel, rel.slice(0, -".html".length)];
  return [rel];
}

export function siteFiles(distDir) {
  const rules = parseHeadersFile(readFileSync(join(distDir, "_headers"), "utf8"));
  return filesUnder(distDir)
    .map((abs) => relative(distDir, abs).split(sep).join("/"))
    .filter((rel) => !NOT_SERVED.has(rel) && !rel.split("/").some((part) => part.startsWith(".")))
    .map((rel) => {
      const body = readFileSync(join(distDir, rel));
      const urlPath = rel === SERVED_AS_ERROR_PAGE ? null : urlPathOf(rel);
      const headers = headersFor(rules, urlPath || `/${rel}`);
      return {
        rel,
        body,
        md5: createHash("md5").update(body).digest("hex"),
        sha256: createHash("sha256").update(body).digest("hex"),
        urlPath,
        keys: cosKeysOf(rel),
        isPage: rel.endsWith(".html"),
        contentType: headers.get("content-type") || contentTypeOf(rel),
        cacheControl: headers.get("cache-control") || PAGES_DEFAULT_CACHE,
        headers,
      };
    });
}

export function versionedUrls(files) {
  const byName = new Map(files.filter((f) => !f.isPage && f.urlPath).map((f) => [basename(f.rel), f]));
  const textFiles = files.filter((f) => /\.(html|js|css)$/.test(f.rel));
  const seen = new Set();
  const out = [];
  for (const t of textFiles) {
    for (const m of t.body.toString("utf8").matchAll(/([\w.-]+\.(?:js|css|json))\?v=([0-9a-f]{6,})/g)) {
      const f = byName.get(m[1]);
      const url = f && `${f.urlPath}?v=${m[2]}`;
      if (!url || seen.has(url)) continue;
      seen.add(url);
      out.push({ ...f, urlPath: url });
    }
  }
  return out;
}

const cosEncode = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const hmacSha1 = (key, text) => createHmac("sha1", key).update(text).digest("hex");
const sha1 = (text) => createHash("sha1").update(text).digest("hex");

export function cosStringToSign({ method, path, headers = {}, query = {}, keyTime }) {
  const pairs = (obj) => Object.entries(obj).map(([k, v]) => [cosEncode(k.toLowerCase()), cosEncode(String(v))]).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const hp = pairs(headers);
  const qp = pairs(query);
  const httpString = `${method.toLowerCase()}\n${path}\n${qp.map(([k, v]) => `${k}=${v}`).join("&")}\n${hp.map(([k, v]) => `${k}=${v}`).join("&")}\n`;
  return {
    stringToSign: `sha1\n${keyTime}\n${sha1(httpString)}\n`,
    headerList: hp.map(([k]) => k).join(";"),
    paramList: qp.map(([k]) => k).join(";"),
  };
}

export const cosSignKey = (secretKey, keyTime) => hmacSha1(secretKey, keyTime);
export const cosSignature = (signKey, stringToSign) => hmacSha1(signKey, stringToSign);

export function cosAuthorization({ secretId, secretKey, method, path, headers = {}, query = {}, now = Math.floor(Date.now() / 1000), ttl = 600 }) {
  const keyTime = `${now};${now + ttl}`;
  const { stringToSign, headerList, paramList } = cosStringToSign({ method, path, headers, query, keyTime });
  return [
    "q-sign-algorithm=sha1",
    `q-ak=${secretId}`,
    `q-sign-time=${keyTime}`,
    `q-key-time=${keyTime}`,
    `q-header-list=${headerList}`,
    `q-url-param-list=${paramList}`,
    `q-signature=${cosSignature(cosSignKey(secretKey, keyTime), stringToSign)}`,
  ].join("&");
}
