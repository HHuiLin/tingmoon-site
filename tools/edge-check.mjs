import { createHash } from "node:crypto";
import { Resolver } from "node:dns/promises";
import { existsSync, readFileSync } from "node:fs";
import { request } from "node:https";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { MOVE_URL, SITE_HOST, cleanUrlRedirects, parseRedirectsFile, siteFiles, versionedUrls } from "./cos-site.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
const distDir = resolve(root, "dist");
const MAINLAND_DNS = ["223.5.5.5", "119.29.29.29", "114.114.114.114", "180.76.76.76"];
const SLOW_MS = 3000;
const TIMEOUT_MS = 25000;
const PARALLEL = 3;
const MISSING_PATH = "/__edge-check-missing";

if (!existsSync(resolve(distDir, "_headers"))) {
  console.error("dist/ 里没有 _headers，先在仓库根目录跑 node tools/build-main.mjs，要和线上部署的是同一份");
  process.exit(2);
}

const files = siteFiles(distDir);
const served = [...files.filter((f) => f.urlPath), ...versionedUrls(files)];
const moveBody = readFileSync(resolve(root, MOVE_URL.file));

if (args.includes("--urls")) {
  for (const f of served) console.log(`https://${SITE_HOST}${f.urlPath}`);
  console.log(`https://${MOVE_URL.host}${MOVE_URL.path}`);
  process.exit(0);
}

async function nodeIps(host) {
  const fixed = (process.env.IPS || "").split(/\s+/).filter(Boolean);
  if (fixed.length) return fixed;
  const found = new Set();
  for (const server of MAINLAND_DNS) {
    const r = new Resolver({ timeout: 3000, tries: 1 });
    r.setServers([server]);
    try {
      for (const ip of await r.resolve4(host)) found.add(ip);
    } catch {}
  }
  return [...found].sort();
}

function fetchVia(ip, host, path) {
  return new Promise((done) => {
    const t0 = Date.now();
    const lookup = (_h, opts, cb) => (opts && opts.all ? cb(null, [{ address: ip, family: 4 }]) : cb(null, ip, 4));
    const req = request({ hostname: host, path, method: "GET", lookup, agent: false, headers: { "accept-encoding": "identity", "user-agent": "edge-check" } }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => done({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks), ms: Date.now() - t0 }));
      res.on("error", (e) => done({ error: e.message, ms: Date.now() - t0 }));
    });
    req.setTimeout(TIMEOUT_MS, () => req.destroy(new Error(`${TIMEOUT_MS / 1000} 秒没取完`)));
    req.on("error", (e) => done({ error: e.message, ms: Date.now() - t0 }));
    req.end();
  });
}

const hit = (r) => String(r.headers?.["eo-cache-status"] || "").toUpperCase() === "HIT";
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const mime = (v) => String(v || "").split(";")[0].trim().toLowerCase();
const directives = (v) => String(v || "").split(",").map((d) => d.trim().toLowerCase()).filter(Boolean).sort().join(", ");

async function fetchWarm(ip, host, path) {
  const first = await fetchVia(ip, host, path);
  if (first.error || hit(first)) return first;
  return fetchVia(ip, host, path);
}

function headerProblems(r, expected) {
  const out = [];
  for (const [name, want] of expected) {
    const got = r.headers[name];
    if (name === "content-type" ? mime(got) !== mime(want) : name === "cache-control" ? directives(got) !== directives(want) : got !== want) out.push(`${name} 应是“${want}”，线上是“${got ?? "没有"}”`);
  }
  return out;
}

const problems = [];
const say = (ip, path, what) => problems.push(`${ip}  ${path}  ${what}`);

function checkFile(ip, f, r) {
  if (r.error) return say(ip, f.urlPath, `取不到：${r.error}（${r.ms} 毫秒）`);
  if (r.status !== 200) return say(ip, f.urlPath, `HTTP ${r.status}`);
  if (sha256(r.body) !== f.sha256) return say(ip, f.urlPath, `内容和 dist/${f.rel} 不一样（线上 ${r.body.length} 字节，本地 ${f.body.length} 字节）`);
  if (!hit(r)) say(ip, f.urlPath, `取了两次还没命中节点缓存（${r.headers["eo-cache-status"] || "没有 eo-cache-status"}）`);
  else if (r.ms > SLOW_MS) say(ip, f.urlPath, `命中缓存但用了 ${r.ms} 毫秒`);
  const expected = new Map(f.headers);
  expected.set("content-type", f.contentType);
  for (const p of headerProblems(r, expected)) say(ip, f.urlPath, p);
}

async function inBatches(jobs, work) {
  const queue = [...jobs];
  await Promise.all(Array.from({ length: PARALLEL }, async () => {
    while (queue.length) await work(queue.shift());
  }));
}

const siteIps = await nodeIps(SITE_HOST);
const moveIps = await nodeIps(MOVE_URL.host);
if (!siteIps.length) {
  console.error(`用国内 DNS 解析不出 ${SITE_HOST}，这台电脑可能不在国内网络上；也可以用 IPS="节点IP 节点IP" 指定`);
  process.exit(2);
}
console.log(`${SITE_HOST} 的节点：${siteIps.join("、")}；${MOVE_URL.host}：${moveIps.join("、") || "解析不出"}`);

await inBatches(siteIps.flatMap((ip) => served.map((f) => ({ ip, f }))), async ({ ip, f }) => checkFile(ip, f, await fetchWarm(ip, SITE_HOST, f.urlPath)));

for (const ip of moveIps) {
  const r = await fetchWarm(ip, MOVE_URL.host, MOVE_URL.path);
  const at = `${MOVE_URL.host}${MOVE_URL.path}`;
  if (r.error || r.status !== 200) say(ip, at, r.error || `HTTP ${r.status}`);
  else {
    if (sha256(r.body) !== sha256(moveBody)) say(ip, at, `内容和 ${MOVE_URL.file} 不一样`);
    if (!hit(r)) say(ip, at, "取了两次还没命中节点缓存，搬家页要在节点缓存（规则 move-cache-30d）");
    if (directives(r.headers["cache-control"]) !== "no-store") say(ip, at, `cache-control 应是 no-store，线上是“${r.headers["cache-control"]}”`);
    if (!String(r.headers["content-security-policy"] || "").includes("frame-ancestors https://linyii.xin")) say(ip, at, "安全策略里没有 frame-ancestors https://linyii.xin");
  }
}

const ip = siteIps[0];
const PERMANENT = [301, 308];
const sameRedirect = (actual, expected) => actual === expected || (PERMANENT.includes(actual) && PERMANENT.includes(expected));
const declared = parseRedirectsFile(readFileSync(resolve(distDir, "_redirects"), "utf8"));
const cleanUrls = files.flatMap((f) => cleanUrlRedirects(f.rel)).filter((r) => !declared.some((d) => d.from === r.from));
for (const rule of [...declared, ...cleanUrls]) {
  const r = await fetchVia(ip, SITE_HOST, rule.from);
  const location = String(r.headers?.location || "");
  if (r.error) say(ip, rule.from, `取不到：${r.error}`);
  else if (!sameRedirect(r.status, rule.status) || !(location === rule.to || location.endsWith(`${SITE_HOST}${rule.to}`))) say(ip, rule.from, `应 ${rule.status} 转到 ${rule.to}，线上是 ${r.status} ${location || "没有 location"}`);
}
const missing = await fetchVia(ip, SITE_HOST, MISSING_PATH);
if (missing.status !== 404) say(ip, MISSING_PATH, `不存在的地址应回 404，线上是 ${missing.error || missing.status}`);

const total = siteIps.length * served.length + moveIps.length;
if (problems.length) {
  console.log(`\n${problems.length} 处不对：\n${problems.join("\n")}`);
  console.log("\n内容不一样：先确认 dist/ 和线上是同一次构建。坏了或没命中的地址：在 EdgeOne 单独清这个网址的缓存，再跑一遍。");
  process.exit(1);
}
console.log(`\n${total} 个地址都命中节点缓存，内容、响应头、转址和 404 都对`);
