export const BAZI_MOVED_KEY = "bazi-moved-v1";
const HOLDER_KEY = "bazi-pay-holder";
const PAY_KEYS_FOLLOW_HOLDER = ["bazi-own-v1", "bazi-pay-wait", "bazi-pay-out"];
const FIRST_SEEN_KEY = "bazi-first-seen";
const FIRST_SEEN_UNKNOWN = "old";
const MOVE_MESSAGE_TYPE = "bazi-move";
const MOVE_WAIT_MS = 2000;
const HOSTS_WITH_OLD_ADDRESS = /^(www\.)?linyii\.xin$|^localhost$|\.test$/;
const FUNNEL_BY_RESULT = { moved: "move_ok", empty: "move_empty", timeout: "move_timeout", failed: "move_timeout", unreadable: "move_timeout" };

export function oldBaziOrigin(loc) {
  return `${loc.protocol}//bazi.${loc.hostname.replace(/^www\./, "")}${loc.port ? `:${loc.port}` : ""}`;
}

function readJson(store, key) {
  try {
    return JSON.parse(store.getItem(key));
  } catch {
    return null;
  }
}

function boughtSomethingHere(store) {
  const own = readJson(store, "bazi-own-v1");
  const waits = readJson(store, "bazi-pay-wait");
  const owned = own && typeof own === "object" && (
    (Number(own.memberUntil) || 0) > 0 ||
    (Number(own.slotsTotal) || 0) > 0 ||
    Boolean(own.bookGift) ||
    Object.keys(own.charts || {}).length > 0 ||
    Object.keys(own.pairs || {}).length > 0
  );
  return Boolean(owned) || (Array.isArray(waits) && waits.length > 0);
}

function earlierFirstSeen(a, b) {
  if (!a) return b || null;
  if (!b) return a;
  if (a === FIRST_SEEN_UNKNOWN || b === FIRST_SEEN_UNKNOWN) return FIRST_SEEN_UNKNOWN;
  return a < b ? a : b;
}

export function mergeOldBaziKeys(store, old) {
  const oldHolder = typeof old[HOLDER_KEY] === "string" ? old[HOLDER_KEY] : "";
  const takeOldHolder = Boolean(oldHolder) && (!store.getItem(HOLDER_KEY) || !boughtSomethingHere(store));
  if (takeOldHolder) {
    store.setItem(HOLDER_KEY, oldHolder);
    for (const key of PAY_KEYS_FOLLOW_HOLDER) {
      if (typeof old[key] === "string") store.setItem(key, old[key]);
      else store.removeItem(key);
    }
  }
  const firstSeen = earlierFirstSeen(store.getItem(FIRST_SEEN_KEY), typeof old[FIRST_SEEN_KEY] === "string" ? old[FIRST_SEEN_KEY] : null);
  if (firstSeen) store.setItem(FIRST_SEEN_KEY, firstSeen);
  const handledAbove = new Set([HOLDER_KEY, FIRST_SEEN_KEY, BAZI_MOVED_KEY, ...PAY_KEYS_FOLLOW_HOLDER]);
  for (const [key, value] of Object.entries(old)) {
    if (!key.startsWith("bazi-") || handledAbove.has(key) || typeof value !== "string") continue;
    if (store.getItem(key) == null) store.setItem(key, value);
  }
}

function beijingDay() {
  return new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
}

function countMoveResult(win, result) {
  try {
    win.fetch("/api/funnel", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ e: FUNNEL_BY_RESULT[result] }), keepalive: true }).catch(() => {});
  } catch {}
}

export function moveBaziData(win) {
  let store;
  try {
    store = win.localStorage;
    if (store.getItem(BAZI_MOVED_KEY)) return Promise.resolve("moved-before");
  } catch {
    return Promise.resolve("skip");
  }
  if (!HOSTS_WITH_OLD_ADDRESS.test(win.location.hostname)) return Promise.resolve("skip");
  if (win.baziMoveRunning) return win.baziMoveRunning;
  const from = oldBaziOrigin(win.location);
  win.baziMoveRunning = new Promise((resolve) => {
    const frame = win.document.createElement("iframe");
    let timer = 0;
    const finish = (result) => {
      win.clearTimeout(timer);
      win.removeEventListener("message", onMessage);
      frame.remove();
      if (result === "moved" || result === "empty") {
        try {
          store.setItem(BAZI_MOVED_KEY, beijingDay());
        } catch {}
      }
      countMoveResult(win, result);
      win.baziMoveRunning = null;
      resolve(result);
    };
    const onMessage = (e) => {
      if (e.origin !== from || e.source !== frame.contentWindow) return;
      const d = e.data;
      if (!d || d.type !== MOVE_MESSAGE_TYPE || d.v !== 1) return;
      if (d.unreadable === true) return finish("unreadable");
      if (!d.keys || typeof d.keys !== "object") return;
      if (!Object.keys(d.keys).length) return finish("empty");
      try {
        mergeOldBaziKeys(store, d.keys);
      } catch {
        return finish("failed");
      }
      finish("moved");
    };
    win.addEventListener("message", onMessage);
    frame.src = `${from}/move`;
    frame.title = "";
    frame.setAttribute("aria-hidden", "true");
    frame.setAttribute("tabindex", "-1");
    frame.style.cssText = "position:fixed;width:0;height:0;border:0;opacity:0;pointer-events:none;";
    win.document.body.appendChild(frame);
    timer = win.setTimeout(() => finish("timeout"), MOVE_WAIT_MS);
  });
  return win.baziMoveRunning;
}
