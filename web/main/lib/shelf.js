export const NOTE_MAX = 140;
export const COMMENT_MAX = 300;
const NETWORK = "网络不太好，过一会儿再试";

function shelfBase() {
  if (typeof window !== "undefined" && window.TmId && window.TmId.base != null) return window.TmId.base;
  return "";
}

const READ_WAIT_MS = 8000;
const WRITE_WAIT_MS = 15000;

async function askWithin(url, init, ms) {
  const stop = typeof AbortController === "function" ? new AbortController() : null;
  const timer = stop && setTimeout(() => stop.abort(), ms);
  try {
    const res = await fetch(url, stop ? { ...init, signal: stop.signal } : init);
    const json = await res.json().catch(() => ({}));
    if (stop?.signal.aborted) throw new Error("timeout");
    return { res, json };
  } finally {
    clearTimeout(timer);
  }
}

export async function shelfCall(path, body) {
  const init = { credentials: "include" };
  const readOnly = body === undefined;
  if (!readOnly) Object.assign(init, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const once = () => askWithin(`${shelfBase()}/api/shelf/${path}`, init, readOnly ? READ_WAIT_MS : WRITE_WAIT_MS);
  let got = await once().catch(() => null);
  if (readOnly && (!got || got.res.status >= 500)) got = await once().catch(() => got);
  if (!got) throw Object.assign(new Error(NETWORK), { status: 0 });
  const { res, json } = got;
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
