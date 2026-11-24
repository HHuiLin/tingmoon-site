// 生成要放到 Cloudflare Pages 上的网站文件夹 dist/：只放试算页和它读的排盘引擎，工具、本地数据库都不放上去。
// 用法：node tools/build-site.mjs（会自动先跑 tools/build-ui.mjs 和 tools/inline-engine.mjs）
// 线上产物做了两件事（仓库里的 try.html 仍保持内联，方便双击离线打开）：
//   1. 把很少变动的排盘引擎拆成带内容指纹的 engine/bundle.<hash>.js，配一年不可变缓存，回访不用重复下载；
//   2. 装了 esbuild 时自动压缩 dist/ 里的引擎、省市区表、内联样式和界面脚本，不改源码。
// functions/ 不用复制，Pages 会从项目根目录直接读。

import { createHash } from "node:crypto";
import { rmSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = join(root, "dist");

let esbuild = null;
try { esbuild = await import("esbuild"); } catch {}
const minify = async (code, kind) => {
  if (!esbuild) return code;
  const opts = kind === "css"
    ? { loader: "css", minify: true }
    : { loader: "js", minify: true, target: "es2022", ...(kind === "module" ? { format: "esm" } : {}) };
  return (await esbuild.transform(code, opts)).code.trim();
};

// 线上只用试算页里打包的引擎（见 try.html 的 loadEngine），所以每次生成前先把 engine/ 重新打包进去，免得打包落后于引擎
// 样式先从 src/ 拼进试算页，再打包引擎
(await import("./build-ui.mjs")).buildUi();
await import("./inline-engine.mjs");
// 全站账号组件：以主站那份为准，同步一份到 vendor/ 再发布
await import("./sync-zhanghao.mjs");

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
mkdirSync(join(dist, "engine"));

// 从 try.html 里把内联引擎拆成带内容指纹的独立文件，插到 <script type="module"> 前面（保证 defer 按文档顺序先执行）
const ENG_START = "<!-- 引擎打包：开始（由 tools/inline-engine.mjs 生成，不要手改） -->";
const ENG_END = "<!-- 引擎打包：结束 -->";
let indexHtml = readFileSync(join(root, "try.html"), "utf8");
const eStart = indexHtml.indexOf(ENG_START);
const eEnd = indexHtml.indexOf(ENG_END);
if (eStart < 0 || eEnd < eStart) throw new Error("try.html 里找不到引擎打包标记");
const rawBlock = indexHtml.slice(eStart + ENG_START.length, eEnd);
const scriptMatch = rawBlock.match(/<script>\s*([\s\S]*?)\s*<\/script>/);
if (!scriptMatch) throw new Error("try.html 的引擎打包块里找不到脚本");
const bundleCode = await minify(scriptMatch[1], "js");
const bundleHash = createHash("sha256").update(bundleCode).digest("hex").slice(0, 10);
const bundlePath = `engine/bundle.${bundleHash}.js`;
writeFileSync(join(dist, bundlePath), bundleCode);

indexHtml = (indexHtml.slice(0, eStart) + indexHtml.slice(eEnd + ENG_END.length).replace(/^\r?\n/, ""))
  .replace(
    /(<link rel="preload" href="vendor\/react-dom-[^"]+" as="script">)/,
    `$1\n<link rel="preload" href="${bundlePath}" as="script">`,
  )
  .replace(
    /<script type="module">/,
    `<script defer src="${bundlePath}"></script>\n<script type="module">`,
  );

if (esbuild) {
  const styleMatch = indexHtml.match(/<style>([\s\S]*?)<\/style>/);
  if (styleMatch) {
    const css = await minify(styleMatch[1], "css");
    indexHtml = indexHtml.replace(styleMatch[0], () => `<style>${css}</style>`);
  }
  const modMatch = indexHtml.match(/<script type="module">([\s\S]*?)<\/script>/);
  if (modMatch) {
    const js = (await minify(modMatch[1], "module")).replace(/<\/script/gi, "<\\/script");
    indexHtml = indexHtml.replace(modMatch[0], () => `<script type="module">${js}</script>`);
  }
}
writeFileSync(join(dist, "index.html"), indexHtml);

// 线上引擎只读 bundle.<hash>.js 和按需懒加载的 regions.js，不再把其余 12 个散文件放进 dist/engine/
const regionsCode = await minify(readFileSync(join(root, "engine/regions.js"), "utf8"), "module");
writeFileSync(join(dist, "engine/regions.js"), regionsCode);

copyFileSync(join(root, "legal.html"), join(dist, "legal.html"));
copyFileSync(join(root, "mark.html"), join(dist, "mark.html"));
copyFileSync(join(root, "ci.html"), join(dist, "ci.html")); // 八字词典，静态页
for (const f of ["favicon.svg", "favicon-32.png", "apple-touch-icon.png"]) copyFileSync(join(root, f), join(dist, f)); // 网站图标，和主站同一套
// admin.html 不再发布：开通改在 Telegram 机器人里点按钮，网上不留任何开通入口
// 分享图要用的国风底图和日主印章
mkdirSync(join(dist, "share"));
for (const f of readdirSync(join(root, "share"))) {
  copyFileSync(join(root, "share", f), join(dist, "share", f));
}
// 用到的库（React、dayjs 等）也放自己网站上，国内访客只用连这一个网站
mkdirSync(join(dist, "vendor"));
for (const f of readdirSync(join(root, "vendor"))) {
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

// 主站首页的卡片要把 /mark.html 嵌进去（只用来递一小份四柱记号），所以这一页允许 linyii.xin 嵌入，其他页仍然谁都不许嵌
const markCsp = csp.replace("frame-ancestors 'none'", "frame-ancestors https://linyii.xin https://www.linyii.xin");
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
# engine/ 里的 bundle.<hash>.js 和 regions.js?v=<hash> 都带内容指纹，可以缓存一年
/engine/*
  Cache-Control: public, max-age=31536000, immutable
/share/*
  Cache-Control: public, max-age=86400
/favicon.svg
  Cache-Control: public, max-age=86400
/favicon-32.png
  Cache-Control: public, max-age=86400
/apple-touch-icon.png
  Cache-Control: public, max-age=86400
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
writeFileSync(join(dist, "robots.txt"), `${AI_BOTS.map((b) => `User-agent: ${b}`).join("\n")}\nAllow: /ci\nDisallow: /\n\nUser-agent: *\nDisallow: /api/\nDisallow: /admin.html\n\nSitemap: https://bazi.linyii.xin/sitemap.xml\n`);
writeFileSync(join(dist, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>https://bazi.linyii.xin/</loc></url>\n  <url><loc>https://bazi.linyii.xin/ci</loc></url>\n</urlset>\n`);

// 旧链接 /try.html 跳到首页
writeFileSync(join(dist, "_redirects"), "/try.html / 301\n/try / 301\n");

console.log(`已生成 dist/（index.html ${(Buffer.byteLength(indexHtml) / 1024).toFixed(0)} KB，${bundlePath} ${(Buffer.byteLength(bundleCode) / 1024).toFixed(0)} KB${esbuild ? "，已压缩" : "，未安装 esbuild 跳过压缩"}）`);
