import { getBaziOrigin } from "../../shared/lib/env.js";

function isValidMark(mark) {
  if (!mark || typeof mark !== "object") return false;
  if (!Array.isArray(mark.cols) || mark.cols.length !== 4) return false;
  if (typeof mark.day !== "string" || !mark.day) return false;
  return mark.cols.every((c) => c && typeof c.l === "string");
}

export function loadSizhuMark(onMark) {
  if (typeof window === "undefined") return () => {};
  const baziOrigin = getBaziOrigin();
  let frame = null;
  let settled = false;
  let timer = null;

  const cleanup = () => {
    window.removeEventListener("message", onMessage);
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (frame && frame.parentNode) {
      frame.parentNode.removeChild(frame);
    }
    frame = null;
  };

  const onMessage = (e) => {
    if (e.origin !== baziOrigin) return;
    const d = e.data;
    if (!d || d.type !== "tm-sizhu" || d.v !== 1) return;
    settled = true;
    const mark = isValidMark(d.mark) ? d.mark : null;
    onMark(mark);
    cleanup();
  };

  const start = () => {
    if (settled) return;
    window.addEventListener("message", onMessage);
    frame = document.createElement("iframe");
    frame.src = `${baziOrigin}/mark.html`;
    frame.setAttribute("aria-hidden", "true");
    frame.setAttribute("tabindex", "-1");
    frame.title = "";
    frame.style.cssText = "position:fixed;width:0;height:0;border:0;opacity:0;pointer-events:none;";
    document.body.appendChild(frame);
    timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        onMark(null);
        cleanup();
      }
    }, 8000);
  };

  let idleId = null;
  if (typeof window.requestIdleCallback === "function") {
    idleId = window.requestIdleCallback(start, { timeout: 1400 });
  } else {
    idleId = window.setTimeout(start, 450);
  }

  return () => {
    settled = true;
    if (idleId != null) {
      if (typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idleId);
      else clearTimeout(idleId);
    }
    cleanup();
  };
}
