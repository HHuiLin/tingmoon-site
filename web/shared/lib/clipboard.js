const listeners = new Set();

export function announce(message, politeness = "polite") {
  if (typeof window === "undefined" || !message) return;
  for (const fn of listeners) {
    try {
      fn({ message, politeness, id: Date.now() + Math.random() });
    } catch {}
  }
}

export function subscribeAnnouncements(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export async function copyText(text, successAnnouncement) {
  if (typeof window === "undefined") return false;
  let ok = false;
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {}
  }
  if (!ok) {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.setAttribute("data-selectable", "true");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      ta.style.pointerEvents = "none";
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      ok = document.execCommand("copy");
      ta.remove();
    } catch {}
  }
  if (ok && successAnnouncement) {
    announce(successAnnouncement, "polite");
  }
  return ok;
}
