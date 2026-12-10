export function isLocalHost(hostname) {
  const h = hostname ?? (typeof location !== "undefined" ? location.hostname : "");
  return h === "localhost" || h === "127.0.0.1";
}

export function getBaziOrigin() {
  if (typeof location === "undefined") return "https://bazi.linyii.xin";
  if (isLocalHost(location.hostname)) {
    let port = "8794";
    try {
      port = localStorage.getItem("tmIdPort") || port;
    } catch {}
    return `http://${location.hostname}:${port}`;
  }
  return "https://bazi.linyii.xin";
}

export function getMainOrigin() {
  if (typeof location === "undefined") return "https://linyii.xin";
  if (isLocalHost(location.hostname)) {
    return `http://${location.hostname}:8793`;
  }
  return "https://linyii.xin";
}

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
    if (h === "linyii.xin" || h === "www.linyii.xin" || h === "bazi.linyii.xin") return true;
    if (isLocalHost(h) && (url.port === "8793" || url.port === "8794")) return true;
  } catch {}
  return false;
}
