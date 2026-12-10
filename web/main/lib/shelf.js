import { isLocalHost } from "../../shared/lib/env.js";

export const NOTE_MAX = 140;
export const COMMENT_MAX = 300;
const NETWORK = "网络不太好，过一会儿再试";

function shelfBase() {
  if (typeof window !== "undefined" && window.TmId && window.TmId.base != null) return window.TmId.base;
  if (isLocalHost()) {
    let port = "8794";
    try {
      port = localStorage.getItem("tmIdPort") || port;
    } catch {}
    return `http://${location.hostname}:${port}`;
  }
  return "https://id.linyii.xin";
}

export async function shelfCall(path, body) {
  const init = { credentials: "include" };
  if (body !== undefined) Object.assign(init, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  let res;
  try {
    res = await fetch(`${shelfBase()}/api/shelf/${path}`, init);
  } catch {
    throw Object.assign(new Error(NETWORK), { status: 0 });
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.error || NETWORK), { status: res.status });
  return json;
}

export const listShelf = (book, sort) => shelfCall(`list?book=${encodeURIComponent(book)}&sort=${sort}`);

export function accountOpen() {
  const s = typeof window !== "undefined" ? window.TmId?.state : null;
  return !(s && s.ready && !s.open);
}

export function login(why) {
  window.TmId?.login?.(why);
}

export const charCount = (text) => Array.from(text).length;

export function ago(iso, now = Date.now()) {
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000);
  if (s < 90) return "刚刚";
  if (s < 3600) return `${Math.round(s / 60)} 分钟前`;
  if (s < 86400) return `${Math.round(s / 3600)} 小时前`;
  if (s < 86400 * 30) return `${Math.round(s / 86400)} 天前`;
  return iso.slice(0, 10);
}
