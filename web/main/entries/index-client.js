import "../../shared/styles/tokens.css";
import "../../shared/styles/base.css";
import { hydrate } from "svelte";
import LandingPage from "../pages/LandingPage.svelte";
import data from "virtual:tingmoon-main-data";
import { skipPageTransitionIntoBazi } from "../../shared/lib/env.js";

skipPageTransitionIntoBazi(window);

const root = document.getElementById("app");
const buildYmd = root?.dataset.buildYmd || "2026-12-07";

if (root) {
  const zhCss = root.dataset.zhCss;
  if (zhCss && !document.querySelector('link[data-zh-css]')) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = zhCss;
    link.dataset.zhCss = "1";
    document.head.appendChild(link);
  }
  hydrate(LandingPage, {
    target: root,
    props: { data, buildYmd },
  });
}
