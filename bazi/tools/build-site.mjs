import { createHash } from "node:crypto";
import { rmSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { fingerprint, danglingRefs } from "../../tools/zhiwen.mjs";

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

(await import("./build-ui.mjs")).buildUi();
await import("./inline-engine.mjs");
await import("./sync-zhanghao.mjs");

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
mkdirSync(join(dist, "engine"));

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

const { prerenderIntro } = await import("./prerender.mjs");
const uiSource = indexHtml.match(/<script type="module">([\s\S]*?)<\/script>/)?.[1];
if (!uiSource) throw new Error("try.html 里找不到界面脚本");
const introHtml = await prerenderIntro({ engineCode: scriptMatch[1], uiCode: uiSource, vendorDir: join(root, "vendor") });
const ROOT_OPEN = '<div id="root">';
const ROOT_CLOSE = "\n</div>\n<script>\n(function showSkeletonWhenNotFirstVisitIntro";
const rootStart = indexHtml.indexOf(ROOT_OPEN);
const rootEnd = indexHtml.indexOf(ROOT_CLOSE, rootStart);
if (rootStart < 0 || rootEnd < 0) throw new Error("try.html 里找不到 #root 和后面的骨架脚本");
const bootMarkup = indexHtml.slice(rootStart + ROOT_OPEN.length, rootEnd);
indexHtml = indexHtml.slice(0, rootStart)
  + `<div id="root" data-yu="intro">${introHtml}</div>\n<template id="boot-ke">${bootMarkup}\n</template>`
  + indexHtml.slice(rootEnd + "\n</div>".length);

if (esbuild) {
  for (const styleMatch of [...indexHtml.matchAll(/<style>([\s\S]*?)<\/style>/g)]) {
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

const regionsCode = await minify(readFileSync(join(root, "engine/regions.js"), "utf8"), "module");
writeFileSync(join(dist, "engine/regions.js"), regionsCode);

copyFileSync(join(root, "legal.html"), join(dist, "legal.html"));
copyFileSync(join(root, "mark.html"), join(dist, "mark.html"));
copyFileSync(join(root, "ci.html"), join(dist, "ci.html"));
for (const f of ["favicon.svg", "favicon-32.png", "apple-touch-icon.png"]) copyFileSync(join(root, f), join(dist, f));
mkdirSync(join(dist, "share"));
for (const f of readdirSync(join(root, "share"))) {
  copyFileSync(join(root, "share", f), join(dist, "share", f));
}
mkdirSync(join(dist, "vendor"));
for (const f of readdirSync(join(root, "vendor"))) {
  copyFileSync(join(root, "vendor", f), join(dist, "vendor", f));
}

fingerprint(dist, { hash: (f) => /^vendor\/[^/]+\.(js|css)$/.test(f), rewriteIn: (f) => f.endsWith(".html") });
const dangling = danglingRefs(dist, { pattern: /["'(=](\/?(?:vendor|engine)\/[^"'`)\s>]+\.(?:json|js|css))(?=["'`)\s>?])/g, inFiles: (f) => f.endsWith(".html") });
if (dangling.length) { console.error("页面里引用了 dist/ 里没有的文件：\n  " + dangling.join("\n  ")); process.exit(1); }

const CLOUDFLARE_BEACON = ["https://static.cloudflareinsights.com/beacon.min.js", "https://static.cloudflareinsights.com/beacon.min.js/"];
const MAIN_SITE_ORIGINS = ["https://linyii.xin", "https://www.linyii.xin"];
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${CLOUDFLARE_BEACON.join(" ")}`,
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self' https://cloudflareinsights.com",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join("; ");

const markCsp = csp.replace("frame-ancestors 'none'", `frame-ancestors ${MAIN_SITE_ORIGINS.join(" ")}`);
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
# vendor/ 里的文件构建时按内容改名（tools/zhiwen.mjs），内容变了名字才变
/vendor/*
  Cache-Control: public, max-age=31536000, immutable
/legal.html
  X-Robots-Tag: noindex
`);
const AI_BOTS = ["GPTBot", "ChatGPT-User", "OAI-SearchBot", "ClaudeBot", "Claude-Web", "anthropic-ai", "CCBot", "Google-Extended", "Bytespider", "PerplexityBot", "Amazonbot", "Applebot-Extended", "meta-externalagent", "FacebookBot", "cohere-ai", "Diffbot", "Omgilibot", "YouBot"];
writeFileSync(join(dist, "robots.txt"), `${AI_BOTS.map((b) => `User-agent: ${b}`).join("\n")}\nAllow: /ci\nDisallow: /\n\nUser-agent: *\nDisallow: /api/\nDisallow: /admin.html\n\nSitemap: https://bazi.linyii.xin/sitemap.xml\n`);
writeFileSync(join(dist, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>https://bazi.linyii.xin/</loc></url>\n  <url><loc>https://bazi.linyii.xin/ci</loc></url>\n</urlset>\n`);

writeFileSync(join(dist, "_redirects"), "/try.html / 301\n/try / 301\n");

console.log(`已生成 dist/（index.html ${(Buffer.byteLength(indexHtml) / 1024).toFixed(0)} KB，${bundlePath} ${(Buffer.byteLength(bundleCode) / 1024).toFixed(0)} KB${esbuild ? "，已压缩" : "，未安装 esbuild 跳过压缩"}）`);
