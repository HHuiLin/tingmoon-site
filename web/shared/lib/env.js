export const BAZI_HREF = "/bazi/";

export function isSiteInternalHref(href) {
  if (!href || typeof location === "undefined") return false;
  try {
    const url = new URL(href, location.href);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    if (url.origin === location.origin) {
      if (url.pathname === location.pathname && url.search === location.search) return false;
      return true;
    }
    const h = url.hostname;
    if (h === "linyii.xin" || h === "www.linyii.xin") return true;
  } catch {}
  return false;
}
