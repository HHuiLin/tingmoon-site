export const PACE_RATIOS = [1.5, 1.25, 1];

const FAST = 1000 / 60;
const SLOW = 1000 / 30;

export function createPace({ mobile, reduced }) {
  let last = -Infinity;
  let activeUntil = -Infinity;
  let dragging = false;
  let dirty = false;
  let level = 0;
  let failed = false;
  let lastRec = -Infinity;
  let winStart = 0;
  let winFrames = 0;
  let winTarget = 0;

  const interval = (t) => (mobile ? SLOW : dragging || t < activeUntil ? FAST : SLOW);

  return {
    wantFrame(t) {
      if (reduced) {
        if (!dirty) return false;
        dirty = false;
        last = t;
        return true;
      }
      if (t - last < interval(t) - 2) return false;
      last = t;
      return true;
    },
    markActive(t, kind) {
      if (kind === "hand" || kind === "cross") activeUntil = t + 2000;
    },
    setDragging(on) {
      dragging = on;
    },
    invalidate() {
      dirty = true;
    },
    record(t) {
      const target = interval(t);
      if (t - lastRec > 250 || target !== winTarget) {
        lastRec = winStart = t;
        winFrames = 0;
        winTarget = target;
        return;
      }
      lastRec = t;
      winFrames++;
      if (t - winStart < 2000) return;
      if ((t - winStart) / winFrames > 1.5 * target) {
        if (level < PACE_RATIOS.length - 1) level++;
        else failed = true;
      }
      winStart = t;
      winFrames = 0;
    },
    get ratio() {
      return PACE_RATIOS[level];
    },
    get failed() {
      return failed;
    },
  };
}
