import vm from "node:vm";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import React from "react";
import { renderToString } from "react-dom/server";

const memoryStorage = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } };
};
const inertElement = () => new Proxy(function () {}, {
  get: (t, k) => (k === Symbol.toPrimitive ? () => "" : k === "dataset" ? {} : k === "style" ? { setProperty() {}, removeProperty() {}, getPropertyValue: () => "" } : k === "classList" ? { add() {}, remove() {}, toggle() {}, contains: () => false } : inertElement()),
  apply: () => inertElement(),
});

const browserLikeGlobals = () => {
  const g = {
    React, console, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, queueMicrotask, URL, URLSearchParams, TextEncoder, TextDecoder, Intl, structuredClone,
    location: { hostname: "bazi.linyii.xin", hash: "", pathname: "/", search: "", href: "https://bazi.linyii.xin/", origin: "https://bazi.linyii.xin", protocol: "https:" },
    navigator: { userAgent: "", language: "zh-CN", onLine: true },
    localStorage: memoryStorage(), sessionStorage: memoryStorage(),
    history: { pushState() {}, replaceState() {}, state: null },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }),
    addEventListener() {}, removeEventListener() {}, dispatchEvent() {},
    requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    innerWidth: 390, innerHeight: 844, scrollY: 0, devicePixelRatio: 2,
    fetch: () => new Promise(() => {}),
    CSS: { supports: () => true, escape: (x) => x },
    getComputedStyle: () => ({ getPropertyValue: () => "" }),
    IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} },
    ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
    MutationObserver: class { observe() {} disconnect() {} },
    Image: class {},
    document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => inertElement(), addEventListener() {}, removeEventListener() {}, documentElement: inertElement(), body: inertElement(), head: inertElement(), cookie: "", visibilityState: "visible", fonts: { ready: Promise.resolve(), addEventListener() {} } },
    ReactDOM: { createRoot: () => ({ render() {} }), hydrateRoot() {}, createPortal: (node) => node, flushSync: (f) => f() },
  };
  g.window = g; g.self = g; g.globalThis = g;
  return g;
};

export async function prerenderIntro({ engineCode, uiCode, vendorDir }) {
  const g = vm.createContext(browserLikeGlobals());
  for (const f of ["htm-3.1.1.umd.js", "dayjs-1.11.13.min.js"]) vm.runInContext(readFileSync(join(vendorDir, f), "utf8"), g, { filename: f });
  vm.runInContext(engineCode, g, { filename: "engine-bundle.js" });
  let app = null;
  g.BaziPrerender = (element) => { app = element; };
  await vm.runInContext(`(async () => {\n${uiCode}\n})()`, g, { filename: "ui.js" });
  if (!app) throw new Error("界面脚本没有把 App 交出来");
  const warn = console.error;
  console.error = (msg, ...rest) => { if (!String(msg).includes("useLayoutEffect does nothing on the server")) warn(msg, ...rest); };
  try { return renderToString(app); } finally { console.error = warn; }
}
