import { moveBaziData } from "../../shared/lib/bazi-move.js";

function isValidMark(mark) {
  if (!mark || typeof mark !== "object") return false;
  if (!Array.isArray(mark.cols) || mark.cols.length !== 4) return false;
  if (typeof mark.day !== "string" || !mark.day) return false;
  return mark.cols.every((c) => c && typeof c.l === "string");
}

export function readSizhuMark() {
  if (typeof localStorage === "undefined") return null;
  try {
    const mine = JSON.parse(localStorage.getItem("bazi-mine-v1"));
    return mine && mine.v === 1 && isValidMark(mine.mark) ? mine.mark : null;
  } catch {
    return null;
  }
}

export function markAfterMovingOldData(onMark) {
  if (typeof window === "undefined") return () => {};
  let stopped = false;
  const start = () => {
    moveBaziData(window).then((result) => {
      if (stopped || result !== "moved") return;
      const mark = readSizhuMark();
      if (mark) onMark(mark);
    });
  };
  const idleId = typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(start, { timeout: 1400 }) : window.setTimeout(start, 450);
  return () => {
    stopped = true;
    if (typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idleId);
    else clearTimeout(idleId);
  };
}
