// 生成要放到 Cloudflare Pages 上的网站文件夹 dist/：只放试算页和它读的排盘引擎，工具、本地数据库都不放上去。
// 用法：node tools/build-site.mjs（会自动先跑 tools/inline-engine.mjs，把引擎打包进试算页）
// functions/ 不用复制，Pages 会从项目根目录直接读。

import { rmSync, mkdirSync, copyFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = join(root, "dist");

// 线上只用试算页里打包的引擎（见 try.html 的 loadEngine），所以每次生成前先把 engine/ 重新打包进去，免得打包落后于引擎
// 样式先从 src/ 拼进试算页，再打包引擎
(await import("./build-ui.mjs")).buildUi();
await import("./inline-engine.mjs");
// 全站账号组件：以主站那份为准，同步一份到 vendor/ 再发布
await import("./sync-zhanghao.mjs");

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
copyFileSync(join(root, "try.html"), join(dist, "index.html"));
copyFileSync(join(root, "legal.html"), join(dist, "legal.html"));
copyFileSync(join(root, "mark.html"), join(dist, "mark.html"));
copyFileSync(join(root, "ci.html"), join(dist, "ci.html")); // 八字词典，静态页
for (const f of ["favicon.svg", "favicon-32.png", "apple-touch-icon.png"]) copyFileSync(join(root, f), join(dist, f)); // 网站图标，和主站同一套
// admin.html 不再发布：开通改在 Telegram 机器人里点按钮，网上不留任何开通入口
// 试算页先读 ./engine/*.js，读不到才用页面里打包的那份
mkdirSync(join(dist, "engine"));
for (const f of readdirSync(join(root, "engine")).filter((f) => f.endsWith(".js"))) {
  copyFileSync(join(root, "engine", f), join(dist, "engine", f));
}
// 分享图要用的国风底图和日主印章
mkdirSync(join(dist, "share"));
for (const f of readdirSync(join(root, "share"))) {
  copyFileSync(join(root, "share", f), join(dist, "share", f));
}
// 组件库（React、Ant Design 等）也放自己网站上，国内访客只用连这一个网站
mkdirSync(join(dist, "vendor"));
// antd-5.24.9.min.js 是整包原版（1.5MB），页面改用精简版 antd-slim（tools/slim/build.mjs 生成），整包不发布
for (const f of readdirSync(join(root, "vendor")).filter((f) => f !== "antd-5.24.9.min.js")) {
  copyFileSync(join(root, "vendor", f), join(dist, "vendor", f));
}

// 安全响应头：页面只许读自己网站的文件，不许别的网站把页面嵌进去
const csp = [
  "default-src 'self'",
  // 除了自己网站，只放行 Cloudflare 访问统计：Cloudflare 自动插进页面，不用 cookie；有时带版本路径有时不带，两种都放行
  "script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com/beacon.min.js https://static.cloudflareinsights.com/beacon.min.js/",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self' https://cloudflareinsights.com",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join("; ");

// 主站首页的卡片要把 /mark.html 嵌进去（只用来递一小份四柱记号），所以这一页允许 tingmoon.com 嵌入，其他页仍然谁都不许嵌
const markCsp = csp.replace("frame-ancestors 'none'", "frame-ancestors https://tingmoon.com https://www.tingmoon.com");
writeFileSync(join(dist, "_headers"), `/*
  Content-Security-Policy: ${csp}
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
/mark
  ! Content-Security-Policy
  Content-Security-Policy: ${markCsp}
  Cache-Control: no-store
/mark.html
  ! Content-Security-Policy
  Content-Security-Policy: ${markCsp}
  Cache-Control: no-store
/vendor/*
  Cache-Control: public, max-age=31536000, immutable
# 登录组件是我们自己的代码、文件名不带版本号，不能长缓存（新页面配旧脚本会出事）：去掉上一条的长缓存，每次都问一下有没有更新
/vendor/zhanghao.js
  ! Cache-Control
  Cache-Control: no-cache
/vendor/zhanghao.css
  ! Cache-Control
  Cache-Control: no-cache
/legal.html
  X-Robots-Tag: noindex
`);
// 搜索引擎可以收录首页；声明不许拿来训练 AI。只有守规矩的爬虫会听，真正的内容保护靠服务器上的登录、解锁和限流
const AI_BOTS = ["GPTBot", "ChatGPT-User", "OAI-SearchBot", "ClaudeBot", "Claude-Web", "anthropic-ai", "CCBot", "Google-Extended", "Bytespider", "PerplexityBot", "Amazonbot", "Applebot-Extended", "meta-externalagent", "FacebookBot", "cohere-ai", "Diffbot", "Omgilibot", "YouBot"];
// 例外是词典页 /ci：免费的白话解释，本来就想让人和代理查到
writeFileSync(join(dist, "robots.txt"), `${AI_BOTS.map((b) => `User-agent: ${b}`).join("\n")}\nAllow: /ci\nDisallow: /\n\nUser-agent: *\nDisallow: /api/\nDisallow: /admin.html\n`);
// vendor/ 的文件名带版本号，内容永远不变，所以让浏览器缓存一年：客户第二次打开不用再跨境下载这 1.6MB

// 旧链接 /try.html 跳到首页
writeFileSync(join(dist, "_redirects"), "/try.html / 301\n/try / 301\n");

console.log("已生成 dist/");
