import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import vm from "node:vm";
import { gzipSync } from "node:zlib";
import { build } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { themeBootInline } from "../web/shared/lib/theme.js";
import { BRAND } from "../web/shared/lib/brand.js";
import { fetchChannelPosts } from "./channel-feed.mjs";
import { rssOf } from "../web/main/lib/gengxin.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const devBuild = process.argv.includes("--dev");
const distDir = resolve(root, devBuild ? "dist-dev" : "dist");
const ssrTmpDir = resolve(distDir, ".ssr");
const inkFontBuf = readFileSync(resolve(root, "web/main/assets/fonts/lty-ink.woff2"));
const inkFontHref = `/assets/lty-ink.${hashFile(inkFontBuf)}.woff2`;
const defines = { __DIAL_FIXTURE__: JSON.stringify(devBuild), __INK_FONT__: JSON.stringify(inkFontHref) };
const KB = 1024;
const BUDGET = {
  critical: 82 * KB,
  waterScene: 12 * KB,
  lazyTotal: 30 * KB,
  inkFont: 30 * KB,
};

function readWindowScript(relPath, key) {
  const code = readFileSync(resolve(root, relPath), "utf8");
  const sandbox = { window: {} };
  vm.runInNewContext(code, sandbox);
  return sandbox.window[key];
}

function loadMainData() {
  const jieqi = readWindowScript("assets/jieqi-data.js", "JIEQI_DATA");
  const yiyangRaw = readWindowScript("assets/yiyang-data.js", "YIYANG");
  const shufangRaw = JSON.parse(readFileSync(resolve(root, "assets/shufang.json"), "utf8"));

  const baihua = {};
  for (const [k, v] of Object.entries(yiyangRaw.WEN || {})) {
    if (v && typeof v.baihua === "string") baihua[k] = v.baihua;
  }

  const desk = (shufangRaw.shu || [])
    .filter((b) => b.tui)
    .map((b) => ({
      id: b.id,
      ming: b.ming,
      zuozhe: b.zuozhe,
      shidai: b.shidai,
      lei: b.lei,
      jieshao: b.jieshao,
    }));

  return {
    jieqi,
    yiyang: {
      jq: yiyangRaw.JQ,
      ceng: yiyangRaw.CENG,
      baihua,
    },
    shufang: {
      total: (shufangRaw.shu || []).length,
      desk,
    },
    gengxin: loadGengxin().map((x, i) => (i === 0 ? { ri: x.ri, ti: x.ti, dizhi: x.dizhi } : { ri: x.ri })),
  };
}

function loadGengxin() {
  const raw = JSON.parse(readFileSync(resolve(root, "assets/gengxin.json"), "utf8"));
  return (raw.xin || []).map((x) => ({ ri: x.ri, ti: x.ti, wen: x.wen, biao: x.biao, dizhi: x.dizhi }));
}

function loadShufangData() {
  const raw = JSON.parse(readFileSync(resolve(root, "assets/shufang.json"), "utf8"));
  return {
    books: (raw.shu || []).map((b) => ({
      id: b.id,
      ming: b.ming,
      zuozhe: b.zuozhe,
      shidai: b.shidai,
      jieshao: b.jieshao,
      hua: b.hua || "",
      lei: b.lei,
      tui: Boolean(b.tui),
      ri: b.ri || "",
      du: b.du || [],
      ping: b.ping || null,
    })),
  };
}

function loadYiyangData() {
  const raw = readWindowScript("assets/yiyang-data.js", "YIYANG");
  return {
    jq: raw.JQ,
    ceng: raw.CENG,
    wen: raw.WEN,
    jieqi: readWindowScript("assets/jieqi-data.js", "JIEQI_DATA"),
  };
}

function createVirtualDataPlugin(modules) {
  const codeById = new Map(Object.entries(modules).map(([id, payload]) => ["\0" + id, `export default ${JSON.stringify(payload)};`]));

  return {
    name: "tingmoon-main-data",
    resolveId(id) {
      if (codeById.has("\0" + id)) return "\0" + id;
    },
    load(id) {
      return codeById.get(id);
    },
  };
}

const PAGES = [
  { key: "index", file: "index.html", client: "web/main/entries/index-client.js" },
  { key: "shufang", file: "shufang.html", client: "web/main/entries/shufang-client.js", title: `书房 · ${BRAND}`, description: "案头与书架：养生、文史、心理。", path: "/shufang" },
  { key: "yiyang", file: "yiyang.html", client: "web/main/entries/yiyang-client.js", title: `颐养 · ${BRAND}`, description: "一年 24 个节气，古人怎么养生。", path: "/yiyang" },
  { key: "gengxin", file: "gengxin.html", client: "web/main/entries/gengxin-client.js", title: `更新 · ${BRAND}`, description: `${BRAND}新添和改动的东西，按日期排。`, path: "/gengxin" },
  { key: "legal", file: "legal.html", client: "web/main/entries/legal-client.js", title: `隐私说明 · ${BRAND}`, description: `${BRAND}的隐私说明。`, path: "/legal", noindex: true },
  { key: "notfound", file: "404.html", client: "web/main/entries/notfound-client.js", title: `没有这一页 · ${BRAND}`, description: "", path: "/", noindex: true },
];

function cssChainOf(manifest, key, seen = new Set()) {
  const info = manifest[key];
  if (!info || seen.has(key)) return [];
  seen.add(key);
  return [...(info.imports || []).flatMap((k) => cssChainOf(manifest, k, seen)), ...(info.css || [])];
}

function staticImportFiles(manifest, key, seen = new Set()) {
  const info = manifest[key];
  if (!info) return [];
  const out = [];
  for (const imp of info.imports || []) {
    if (seen.has(imp)) continue;
    seen.add(imp);
    out.push(manifest[imp].file, ...staticImportFiles(manifest, imp, seen));
  }
  return out;
}

function hashFile(buf) {
  return createHash("sha256").update(buf).digest("hex").slice(0, 10);
}

function copyHashedAsset(srcRel, outBase, ext) {
  const buf = readFileSync(resolve(root, srcRel));
  const h = hashFile(buf);
  const name = `${outBase}.${h}.${ext}`;
  mkdirSync(resolve(distDir, "assets"), { recursive: true });
  writeFileSync(resolve(distDir, "assets", name), buf);
  return `/assets/${name}`;
}

function formatKb(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function todayBeijingYmd() {
  const bj = new Date(Date.now() + 8 * 3600e3);
  return bj.toISOString().slice(0, 10);
}

async function run() {
  const data = loadMainData();
  data.channel = await fetchChannelPosts();
  console.log(`  频道快讯：${data.channel.length ? `取到 ${data.channel.length} 条` : "没取到，页脚不显示列表"}`);
  const buildYmd = process.env.BUILD_YMD || todayBeijingYmd();
  const channel = data.channel;
  const dataPlugin = () =>
    createVirtualDataPlugin({
      "virtual:tingmoon-main-data": data,
      "virtual:tingmoon-shufang-data": { ...loadShufangData(), channel },
      "virtual:tingmoon-yiyang-data": { ...loadYiyangData(), channel },
      "virtual:tingmoon-plain-data": { channel },
      "virtual:tingmoon-gengxin-data": { items: loadGengxin(), channel },
    });

  rmSync(distDir, { recursive: true, force: true });
  mkdirSync(distDir, { recursive: true });

  await build({
    root,
    logLevel: "silent",
    define: defines,
    plugins: [dataPlugin(), svelte()],
    build: {
      outDir: distDir,
      emptyOutDir: false,
      manifest: true,
      cssCodeSplit: true,
      target: ["es2020", "safari15"],
      assetsDir: "assets",
      assetsInlineLimit: (file) => (file.endsWith("seal.svg") ? false : undefined),
      rollupOptions: {
        input: Object.fromEntries(PAGES.map((p) => [p.key, resolve(root, p.client)])),
        output: {
          entryFileNames: "assets/[name].[hash].js",
          chunkFileNames: "assets/[name].[hash].js",
          assetFileNames: "assets/[name].[hash][extname]",
        },
      },
    },
  });

  await build({
    root,
    logLevel: "silent",
    define: defines,
    plugins: [dataPlugin(), svelte({ compilerOptions: { generate: "server" } })],
    build: {
      outDir: ssrTmpDir,
      emptyOutDir: true,
      ssr: true,
      rollupOptions: {
        input: {
          "index-ssr": resolve(root, "web/main/entries/index-ssr.js"),
          "pages-ssr": resolve(root, "web/main/entries/pages-ssr.js"),
        },
        output: {
          format: "es",
          entryFileNames: "[name].mjs",
        },
      },
    },
  });

  const ssrMod = await import(pathToFileURL(resolve(ssrTmpDir, "index-ssr.mjs")).href);
  const pagesSsrMod = await import(pathToFileURL(resolve(ssrTmpDir, "pages-ssr.mjs")).href);

  const manifest = JSON.parse(readFileSync(resolve(distDir, ".vite/manifest.json"), "utf8"));
  const entryInfo = manifest["web/main/entries/index-client.js"];
  const inlinedCssFiles = new Set();

  const zhanghaoJs = copyHashedAsset("assets/zhanghao.js", "zhanghao", "js");
  const zhanghaoCss = copyHashedAsset("assets/zhanghao.css", "zhanghao", "css");
  writeFileSync(resolve(distDir, inkFontHref.slice(1)), inkFontBuf);
  copyFileSync(resolve(root, "web/main/assets/fonts/OFL.txt"), resolve(distDir, "assets/lty-ink-OFL.txt"));

  let shareHref = "/assets/share.jpg";
  if (existsSync(resolve(root, "web/main/assets/share.jpg"))) {
    shareHref = copyHashedAsset("web/main/assets/share.jpg", "share", "jpg");
    copyFileSync(resolve(root, "web/main/assets/share.jpg"), resolve(distDir, "assets/share.jpg"));
  }

  for (const staticFile of [
    "jieqi.ics",
    "favicon.svg",
    "favicon-32.png",
    "apple-touch-icon.png",
    "icon-512.png",
    "robots.txt",
    "sitemap.xml",
  ]) {
    const p = resolve(root, staticFile);
    if (existsSync(p)) copyFileSync(p, resolve(distDir, staticFile));
  }

  writeFileSync(
    resolve(distDir, "gengxin.xml"),
    rssOf(loadGengxin(), { site: "https://linyii.xin", title: `更新 · ${BRAND}`, description: `${BRAND}新添和改动的东西，按日期排。` }),
    "utf8"
  );

  const bazi = await import("../bazi/tools/build-site.mjs");
  const headersContent = `/*
  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self' https://cloudflareinsights.com; frame-src https://bazi.linyii.xin; frame-ancestors 'none'; base-uri 'none'; form-action 'self'
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()

/jieqi.ics
  Content-Type: text/calendar; charset=utf-8
  Cache-Control: public, max-age=3600

/gengxin.xml
  Content-Type: application/rss+xml; charset=utf-8
  Cache-Control: public, max-age=3600

/assets/*.js
  Cache-Control: public, max-age=31536000, immutable
/assets/*.css
  Cache-Control: public, max-age=31536000, immutable
/assets/*.jpg
  Cache-Control: public, max-age=31536000, immutable
/assets/*.woff2
  Cache-Control: public, max-age=31536000, immutable
/assets/share.jpg
  ! Cache-Control
  Cache-Control: public, max-age=86400
/favicon.svg
  Cache-Control: public, max-age=86400
/favicon-32.png
  Cache-Control: public, max-age=86400
/apple-touch-icon.png
  Cache-Control: public, max-age=86400
/icon-512.png
  Cache-Control: public, max-age=86400
${bazi.BAZI_HEADER_RULES}`;
  writeFileSync(resolve(distDir, "_headers"), headersContent, "utf8");
  writeFileSync(resolve(distDir, "_redirects"), bazi.BAZI_REDIRECTS, "utf8");

  function pageHtml(page, rendered) {
    const info = manifest[page.client];
    const cssFiles = [...new Set(cssChainOf(manifest, page.client))];
    cssFiles.forEach((f) => inlinedCssFiles.add(f));
    const css = cssFiles.map((f) => readFileSync(resolve(distDir, f), "utf8")).join("\n");
    const preloads = [...new Set(staticImportFiles(manifest, page.client))].map((f) => `<link rel="modulepreload" href="/${f}">`).join("\n  ");
    const isLanding = page.key === "index";
    const title = page.title || BRAND;
    const description = isLanding ? "节气与物候、白话命书、书房与颐养。" : page.description;
    const url = `https://linyii.xin${page.path || "/"}`;
    return `<!doctype html>
<html lang="zh-CN" ${isLanding ? 'data-page="landing" data-over-water' : `data-page="${page.key}"`}>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <link rel="expect" href="#site-footer" blocking="render">
  <title>${title}</title>
  ${page.noindex ? '<meta name="robots" content="noindex">' : `<meta name="description" content="${description}">`}
  ${page.key === "notfound" ? "" : `<link rel="canonical" href="${url}">`}
  <meta name="theme-color" content="#F6F4EF">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="zh_CN">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="https://linyii.xin${shareHref}">
  <meta itemprop="name" content="${title}">
  <meta itemprop="image" content="https://linyii.xin${shareHref}">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="alternate" type="application/rss+xml" title="更新 · ${BRAND}" href="/gengxin.xml">
  <script>${themeBootInline({ fixture: devBuild })}</script>
  <style>${css}</style>
  ${preloads}
  ${rendered.head || ""}
</head>
<body>
  <div id="app" data-build-ymd="${buildYmd}" data-zh-css="${zhanghaoCss}">${rendered.body}</div>
  <script type="module" src="/${info.file}"></script>
  <script src="${zhanghaoJs}" data-mount="manual" defer></script>
</body>
</html>`;
  }

  let html = "";
  for (const page of PAGES) {
    const rendered = page.key === "index" ? ssrMod.renderLanding(buildYmd) : pagesSsrMod.renderPage(page.key, buildYmd);
    const out = pageHtml(page, rendered);
    if (page.key === "index") html = out;
    writeFileSync(resolve(distDir, page.file), out, "utf8");
  }

  rmSync(ssrTmpDir, { recursive: true, force: true });
  rmSync(resolve(distDir, ".vite"), { recursive: true, force: true });
  if (!devBuild) await bazi.buildBazi({ outDir: resolve(distDir, "bazi") });
  const jsText = Object.values(manifest)
    .filter((v) => v.file.endsWith(".js"))
    .map((v) => readFileSync(resolve(distDir, v.file), "utf8"))
    .join("\n");
  for (const cssFile of inlinedCssFiles) {
    if (!jsText.includes(cssFile)) rmSync(resolve(distDir, cssFile), { force: true });
  }

  const htmlBuf = Buffer.from(html, "utf8");
  const landingJsFiles = new Set([entryInfo.file, ...staticImportFiles(manifest, "web/main/entries/index-client.js")]);
  const mainJsBuf = Buffer.concat([...landingJsFiles].map((f) => readFileSync(resolve(distDir, f))));
  const gzOf = (file) => gzipSync(readFileSync(resolve(distDir, file))).length;
  const lazyFiles = new Set();
  for (const v of Object.values(manifest)) {
    if (!v.isDynamicEntry) continue;
    lazyFiles.add(v.file);
    for (const imp of v.imports || []) {
      const dep = manifest[imp];
      if (dep && !landingJsFiles.has(dep.file)) lazyFiles.add(dep.file);
    }
  }
  const lazyChunks = [...lazyFiles].map((file) => ({ file, gz: gzOf(file) }));
  const chunkNamed = (prefix) => lazyChunks.find((c) => c.file.startsWith(`assets/${prefix}.`));

  const htmlGz = gzipSync(htmlBuf).length;
  const jsGz = gzipSync(mainJsBuf).length;
  const criticalGz = htmlGz + jsGz;
  const waterGz = chunkNamed("water-scene")?.gz ?? 0;
  const lazyGz = lazyChunks.reduce((sum, c) => sum + c.gz, 0);

  const rows = [
    ["首屏（HTML + 内联 CSS + 首屏 JS）", criticalGz, BUDGET.critical],
    ["水面分包", waterGz, BUDGET.waterScene],
    ["懒加载合计", lazyGz, BUDGET.lazyTotal],
    ["墨字字体（woff2 原大小）", inkFontBuf.length, BUDGET.inkFont, true],
  ];
  console.log(`Built main landing page (date=${buildYmd}${devBuild ? ", dev fixture on" : ""}) → ${distDir.slice(root.length)}:`);
  console.log(`  index.html (incl. inline CSS): ${formatKb(htmlBuf.length)} raw / ${formatKb(htmlGz)} gzip`);
  console.log(`  ${entryInfo.file}: ${formatKb(mainJsBuf.length)} raw / ${formatKb(jsGz)} gzip`);
  for (const chunk of lazyChunks) {
    console.log(`  Lazy chunk ${chunk.file}: ${formatKb(chunk.gz)} gzip`);
  }
  const over = rows.filter(([, size, budget]) => size > budget);
  for (const [name, size, budget, raw] of rows) {
    console.log(`  ${size > budget ? "超出" : "通过"}  ${name}：${formatKb(size)}${raw ? "" : " gzip"}（预算 ${formatKb(budget)}）`);
  }
  if (over.length && devBuild) {
    console.log("  开发版多带截图用的固定时刻代码，体积只看正式版");
  } else if (over.length) {
    console.error(`体积超出预算：${over.map(([name]) => name).join("、")}`);
    process.exit(1);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
