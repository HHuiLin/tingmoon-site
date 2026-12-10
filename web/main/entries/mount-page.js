import { hydrate } from "svelte";
import { skipPageTransitionIntoBazi } from "../../shared/lib/env.js";

export function mountPage(Page, data) {
  skipPageTransitionIntoBazi(window);
  const root = document.getElementById("app");
  if (!root) return;
  const zhCss = root.dataset.zhCss;
  if (zhCss && !document.querySelector("link[data-zh-css]")) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = zhCss;
    link.dataset.zhCss = "1";
    document.head.appendChild(link);
  }
  hydrate(Page, {
    target: root,
    props: { data, buildYmd: root.dataset.buildYmd || "2026-12-07" },
  });
}
