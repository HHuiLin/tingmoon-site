// 生成要放到 Cloudflare Pages 上的网站文件夹 dist/：只放试算页和它读的排盘引擎，工具、本地数据库都不放上去。
// 用法：node tools/build-site.mjs（改了 engine/ 先跑 node tools/inline-engine.mjs）
// functions/ 不用复制，Pages 会从项目根目录直接读。

import { rmSync, mkdirSync, copyFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = join(root, "dist");

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
copyFileSync(join(root, "try.html"), join(dist, "index.html"));
// 试算页先读 ./engine/*.js，读不到才用页面里打包的那份
mkdirSync(join(dist, "engine"));
for (const f of readdirSync(join(root, "engine")).filter((f) => f.endsWith(".js"))) {
  copyFileSync(join(root, "engine", f), join(dist, "engine", f));
}

// 安全响应头：只允许加载页面实际用到的字体和脚本来源，不许别的网站把页面嵌进去
const csp = [
  "default-src 'self'",
  // jsdelivr 只放行页面用到的那几个包的那个版本，不是整个 jsdelivr
  // 最后一个是 Cloudflare 访问统计：Cloudflare 自动插进页面，不用 cookie；有时带版本路径有时不带，两种都放行；版本会变，所以没法加 integrity
  "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net/npm/react@18.3.1/ https://cdn.jsdelivr.net/npm/react-dom@18.3.1/ https://cdn.jsdelivr.net/npm/dayjs@1.11.13/ https://cdn.jsdelivr.net/npm/antd@5.24.9/ https://cdn.jsdelivr.net/npm/htm@3.1.1/ https://static.cloudflareinsights.com/beacon.min.js https://static.cloudflareinsights.com/beacon.min.js/",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net/npm/antd@5.24.9/",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data:",
  "connect-src 'self' https://cloudflareinsights.com",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join("; ");

writeFileSync(join(dist, "_headers"), `/*
  Content-Security-Policy: ${csp}
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
`);

// 旧链接 /try.html 跳到首页
writeFileSync(join(dist, "_redirects"), "/try.html / 301\n/try / 301\n");

console.log("已生成 dist/");
