import http from "node:http";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { extname, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const distDir = resolve(root, "dist-dev");
const args = process.argv.slice(2);
const port = Number(args.find((a) => /^\d+$/.test(a)) || 8793);
const lan = args.includes("--lan");
if (!args.includes("--no-build")) {
  execFileSync(process.execPath, [resolve(root, "tools/build-main.mjs"), "--dev"], { cwd: root, stdio: "inherit" });
}
const { createBaziDev } = await import("../bazi/tools/dev-server.mjs");
const bazi = await createBaziDev();

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".ics": "text/calendar; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
};

const LOCAL_CSP =
  `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; frame-src http://bazi.localhost:${port}; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`;
const MOVE_PAGE_CSP = `default-src 'none'; script-src 'unsafe-inline'; frame-ancestors http://localhost:${port}`;

function resolvePath(urlPath) {
  const clean = decodeURIComponent(urlPath.split("?")[0]);
  let rel = clean === "/" ? "index.html" : clean.replace(/^\/+/, "");
  const safe = normalize(rel).replace(/^(\.\.[/\\])+/, "");
  let full = resolve(distDir, safe);
  if (!full.startsWith(distDir)) return null;
  if (existsSync(full) && statSync(full).isFile()) return full;
  if (!extname(full)) {
    const htmlCandidate = full + ".html";
    if (existsSync(htmlCandidate) && statSync(htmlCandidate).isFile()) return htmlCandidate;
  }
  return null;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host}`);
  res.setHeader("Content-Security-Policy", /^\/move(\.html)?$/.test(url.pathname) ? MOVE_PAGE_CSP : LOCAL_CSP);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  if (await bazi.handle(req, res, url)) return;
  const file = resolvePath(req.url || "/");

  if (!file) {
    const fallback404 = resolve(distDir, "404.html");
    res.statusCode = 404;
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    if (existsSync(fallback404)) res.end(readFileSync(fallback404));
    else res.end("<!doctype html><meta charset=utf-8><title>404</title><p>页面不存在</p>");
    return;
  }

  const ext = extname(file).toLowerCase();
  res.statusCode = 200;
  res.setHeader("Content-Type", MIME[ext] || "application/octet-stream");
  if (file.includes("/assets/") && /\.[0-9a-f]{8,10}\./.test(file)) {
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  } else {
    res.setHeader("Cache-Control", "no-cache");
  }
  res.end(readFileSync(file));
});

server.listen(port, lan ? "0.0.0.0" : "127.0.0.1", () => {
  console.log(`本机预览：主站 http://localhost:${port}/，白话命书 http://localhost:${port}/bazi/，接口在同一个端口`);
  if (!lan) return;
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list || []) {
      if (a.family === "IPv4" && !a.internal) console.log(`手机打开 http://${a.address}:${port}/?perf=1`);
    }
  }
});
