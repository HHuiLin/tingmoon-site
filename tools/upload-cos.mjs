import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { COS_BUCKET, COS_HOST, cosAuthorization, siteFiles } from "./cos-site.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const distArg = args[args.indexOf("--dist") + 1];
const distDir = resolve(root, args.includes("--dist") && distArg ? distArg : "dist");
const PARALLEL = 4;

if (!existsSync(resolve(distDir, "_headers"))) {
  console.error(`${distDir} 里没有 _headers，先在仓库根目录跑 node tools/build-main.mjs`);
  process.exit(2);
}

const secretId = process.env.COS_SECRET_ID;
const secretKey = process.env.COS_SECRET_KEY;
if (!dryRun && (!secretId || !secretKey)) {
  console.error("要先设好 COS_SECRET_ID 和 COS_SECRET_KEY（只给这个桶写权限的子账号密钥），或者加 --dry-run 只看要传什么");
  process.exit(2);
}

const objectUrl = (key) => `https://${COS_HOST}/${key.split("/").map(encodeURIComponent).join("/")}`;
const signed = (method, key) => cosAuthorization({ secretId, secretKey, method, path: `/${key}`, headers: { host: COS_HOST } });

async function sameAsRemote(key, file) {
  const res = await fetch(objectUrl(key), { method: "HEAD", headers: { authorization: signed("HEAD", key) } });
  if (res.status === 404) return false;
  if (!res.ok) throw new Error(`查 ${key} 失败：HTTP ${res.status}`);
  return (res.headers.get("etag") || "").replaceAll('"', "") === file.md5
    && res.headers.get("content-type") === file.contentType
    && res.headers.get("cache-control") === file.cacheControl;
}

async function put(key, file) {
  const res = await fetch(objectUrl(key), {
    method: "PUT",
    headers: {
      authorization: signed("PUT", key),
      "content-type": file.contentType,
      "cache-control": file.cacheControl,
      "content-md5": Buffer.from(file.md5, "hex").toString("base64"),
    },
    body: file.body,
  });
  if (!res.ok) throw new Error(`传 ${key} 失败：HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
}

async function inBatches(jobs, work) {
  const queue = [...jobs];
  const workers = Array.from({ length: PARALLEL }, async () => {
    while (queue.length) await work(queue.shift());
  });
  await Promise.all(workers);
}

const files = siteFiles(distDir);
const jobsOf = (list) => list.flatMap((file) => file.keys.map((key) => ({ key, file })));
const assetsFirstThenPages = [jobsOf(files.filter((f) => !f.isPage)), jobsOf(files.filter((f) => f.isPage))];

if (dryRun) {
  for (const jobs of assetsFirstThenPages) for (const { key, file } of jobs) console.log(`${key}  ${file.contentType}  ${file.cacheControl}`);
  console.log(`\n共 ${assetsFirstThenPages.flat().length} 个对象，传到 ${COS_BUCKET}；没有传，也没有查桶里现在有什么`);
  process.exit(0);
}

let sent = 0;
let kept = 0;
for (const jobs of assetsFirstThenPages) {
  await inBatches(jobs, async ({ key, file }) => {
    if (await sameAsRemote(key, file)) {
      kept++;
      return;
    }
    await put(key, file);
    sent++;
    console.log(`传了 ${key}`);
  });
}
console.log(`\n${COS_BUCKET}：传了 ${sent} 个，${kept} 个没变。桶里原有的文件都留着`);
