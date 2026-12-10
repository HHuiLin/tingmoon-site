import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { cleanUrlRedirects, cosKeysOf, cosStringToSign, headersFor, parseHeadersFile, parseRedirectsFile, siteFiles, urlPathOf, versionedUrls } from "./cos-site.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const bad = [];
const ok = (name, cond) => { if (!cond) bad.push(name); };

const rules = parseHeadersFile(`/*
  X-Content-Type-Options: nosniff
# 注释行不算
/assets/*.jpg
  Cache-Control: public, max-age=31536000, immutable
/assets/share.jpg
  ! Cache-Control
  Cache-Control: public, max-age=86400
`);
ok("全站的头每个地址都有", headersFor(rules, "/shufang").get("x-content-type-options") === "nosniff");
ok("通配符按段匹配", headersFor(rules, "/assets/a.1b2c.jpg").get("cache-control") === "public, max-age=31536000, immutable");
ok("! 去掉前面规则给的头，再换成新的", headersFor(rules, "/assets/share.jpg").get("cache-control") === "public, max-age=86400");
ok("没写的地址没有 cache-control", !headersFor(rules, "/bazi/").has("cache-control"));

const redirects = parseRedirectsFile("/bazi /bazi/ 301\n\n/a /b\n");
ok("转址读出来源、去处和状态码，没写状态码按 302", redirects.length === 2 && redirects[0].status === 301 && redirects[1].status === 302 && redirects[1].to === "/b");

ok("首页是 /", urlPathOf("index.html") === "/");
ok("子目录的 index.html 是以斜杠结尾的地址", urlPathOf("bazi/index.html") === "/bazi/");
ok("页面去掉 .html", urlPathOf("bazi/legal.html") === "/bazi/legal");
ok("别的文件原样", urlPathOf("bazi/engine/regions.js") === "/bazi/engine/regions.js");
ok("页面在桶里另存一份不带 .html 的", cosKeysOf("shufang.html").join() === "shufang.html,shufang");
ok("index.html 和 404.html 只存一份", cosKeysOf("bazi/index.html").length === 1 && cosKeysOf("404.html").length === 1);
ok("页面的 .html 和末尾斜杠都转到不带 .html 的地址", cleanUrlRedirects("shufang.html").map((r) => `${r.from}>${r.to}`).join() === "/shufang.html>/shufang,/shufang/>/shufang");
ok("index.html 转到目录地址", cleanUrlRedirects("bazi/index.html").map((r) => `${r.from}>${r.to}`).join() === "/bazi/index.html>/bazi/");
ok("404.html 和别的文件不转", !cleanUrlRedirects("404.html").length && !cleanUrlRedirects("favicon.svg").length);

const { stringToSign, headerList } = cosStringToSign({
  method: "PUT",
  path: "/exampleobject(腾讯云)",
  keyTime: "1557989151;1557996351",
  headers: {
    Date: "Thu, 16 May 2019 06:45:51 GMT",
    Host: "examplebucket-1250000000.cos.ap-beijing.myqcloud.com",
    "Content-Type": "text/plain",
    "Content-Length": "13",
    "Content-MD5": "mQ/fVh815F3k6TAUm8m0eg==",
    "x-cos-acl": "private",
    "x-cos-grant-read": 'uin="100000000011"',
  },
});
ok("签名的 StringToSign 和腾讯云文档“示例一：上传对象”一致", stringToSign === "sha1\n1557989151;1557996351\n8b2751e77f43a0995d6e9eb9477f4b685cca4172\n");
ok("签名的头列表和文档一致", headerList === "content-length;content-md5;content-type;date;host;x-cos-acl;x-cos-grant-read");

const dist = resolve(root, "dist");
if (existsSync(resolve(dist, "_headers"))) {
  const files = siteFiles(dist);
  ok("_headers、_redirects 不上传", !files.some((f) => f.rel.startsWith("_")));
  ok("每个文件都有类型和缓存时间", files.every((f) => f.contentType && f.cacheControl));
  ok("八字站页面在 /bazi/", files.some((f) => f.urlPath === "/bazi/"));
  ok("带 ?v= 的地址也查（regions.js）", versionedUrls(files).some((f) => /^\/bazi\/engine\/regions\.js\?v=[0-9a-f]+$/.test(f.urlPath)));
}

if (bad.length) {
  console.error(`没通过：\n${bad.map((b) => `- ${b}`).join("\n")}`);
  process.exit(1);
}
console.log("COS 上传和节点检查的规则都对");
