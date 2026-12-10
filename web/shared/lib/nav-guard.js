import { isSiteInternalHref } from "./env.js";

const SLOW_MS = 3000;
const STUCK_MS = 12000;

export function createSlowNavGuard(onChange) {
  let slowTimer = null;
  let stuckTimer = null;
  let pendingHref = "";
  let pendingLabel = "";

  const clearTimers = () => {
    if (slowTimer) {
      clearTimeout(slowTimer);
      slowTimer = null;
    }
    if (stuckTimer) {
      clearTimeout(stuckTimer);
      stuckTimer = null;
    }
  };

  const reset = () => {
    clearTimers();
    pendingHref = "";
    pendingLabel = "";
    onChange({ phase: "idle", href: "", label: "" });
  };

  const begin = (href, label) => {
    clearTimers();
    pendingHref = href;
    pendingLabel = label || "页面";
    onChange({ phase: "pending", href: pendingHref, label: pendingLabel });

    slowTimer = setTimeout(() => {
      onChange({ phase: "slow", href: pendingHref, label: pendingLabel });
    }, SLOW_MS);

    stuckTimer = setTimeout(() => {
      onChange({ phase: "stuck", href: pendingHref, label: pendingLabel });
    }, STUCK_MS);
  };

  const retry = () => {
    if (!pendingHref) return;
    const target = pendingHref;
    const label = pendingLabel;
    begin(target, label);
    window.location.assign(target);
  };

  const stay = () => {
    try {
      window.stop();
    } catch {}
    reset();
  };

  const onClick = (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target?.closest?.("a[href]");
    if (!a) return;
    if (a.hasAttribute("download") || (a.target && a.target !== "_self")) return;
    const href = a.href;
    if (!isSiteInternalHref(href)) return;
    const label = a.dataset.navLabel || a.textContent?.trim().slice(0, 14) || "页面";
    begin(href, label);
  };

  const onPageHide = () => reset();
  const onPageShow = () => reset();

  const attach = () => {
    if (typeof window === "undefined") return () => {};
    document.addEventListener("click", onClick);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      clearTimers();
      document.removeEventListener("click", onClick);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
    };
  };

  return { attach, begin, retry, stay, reset };
}
