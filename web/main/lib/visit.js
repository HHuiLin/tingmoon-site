import { formatYmd, countTermsBetween } from "./solar.js";

const VISIT_KEY = "tingmoon:lai";

export function checkReturnVisit(gengxinItems, jieqiData, now = new Date()) {
  if (typeof window === "undefined") return null;
  const today = formatYmd(now);
  let prev = null;
  try {
    prev = window.localStorage.getItem(VISIT_KEY);
    window.localStorage.setItem(VISIT_KEY, today);
  } catch {
    return null;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(prev || "") || prev >= today) return null;

  const added = (gengxinItems || []).filter((item) => typeof item.ri === "string" && item.ri > prev);
  if (!added.length) return null;

  const gap = countTermsBetween(prev, today, jieqiData);
  const elapsedText =
    gap.terms >= 2
      ? `距上次来过了 ${gap.terms} 个节气`
      : `距上次来过了 ${gap.days} 天`;

  return {
    elapsedText,
    count: added.length,
    first: added[0],
  };
}
