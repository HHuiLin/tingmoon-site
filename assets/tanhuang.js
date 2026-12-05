/*! 动效底座：弹簧、松手速度和错峰按 beUI（beui.dev，源码 github.com/starc007/ui-components，MIT 协议，Copyright (c) 2026 Saurabh Chauhan）移植。 */
const tanhuang = (() => {
  const root = document.documentElement;
  const css = (name) => getComputedStyle(root).getPropertyValue(name).trim();
  const ms = (name) => { const v = css(name); return (v.endsWith("ms") ? parseFloat(v) : parseFloat(v) * 1000) || 0; };
  const sec = (name) => ms(name) / 1000;
  const bezier = (name) => {
    const m = css(name).match(/cubic-bezier\(([^)]+)\)/);
    return m ? m[1].split(",").map(Number) : [0.16, 1, 0.3, 1];
  };
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canHover = () => matchMedia("(hover: hover) and (pointer: fine)").matches;

  const SPRING = {
    press: { stiffness: 500, damping: 30, mass: 0.6 },
    tabs: { stiffness: 245, damping: 36, mass: 1.2 },
    layout: { stiffness: 360, damping: 32, mass: 0.6 },
    panel: { stiffness: 420, damping: 40, mass: 0.5 },
    popOpen: { duration: 0.3, bounce: 0.15 },
    popClose: { duration: 0.21, bounce: 0.15 },
    text: { stiffness: 140, damping: 26, mass: 1.2 },
    swap: { stiffness: 460, damping: 30, mass: 0.55 },
    settle: { stiffness: 560, damping: 48, mass: 0.82 },
    open: { duration: 0.58, bounce: 0.08 },
    close: { duration: 0.36, bounce: 0 },
    mouse: { stiffness: 200, damping: 15, mass: 0.3 },
    glide: { stiffness: 700, damping: 50, mass: 0.5 },
  };
  const BLUR = { word: 2, roll: 3, label: 4, panel: 6, leave: 5, ink: 7, max: 10 };
  const LETTER_STEP_MS = 25, LETTER_CAP_MS = 600;
  const staggerMs = (i, n, step = LETTER_STEP_MS, cap = LETTER_CAP_MS) => (n <= 1 || i <= 0 ? 0 : Math.min(i, n - 1) * Math.min(step, cap / (n - 1)));

  const springMemo = new Map();
  const spring = (cfg) => {
    if (springMemo.has(cfg)) return springMemo.get(cfg);
    const zeta = cfg.duration ? 1 - cfg.bounce : cfg.damping / (2 * Math.sqrt(cfg.stiffness * cfg.mass));
    const w = cfg.duration ? 6.9 / (Math.min(zeta, 1) * cfg.duration) : Math.sqrt(cfg.stiffness / cfg.mass);
    let at, settle;
    if (zeta < 1) {
      const wd = w * Math.sqrt(1 - zeta * zeta);
      at = (t) => 1 - Math.exp(-zeta * w * t) * (Math.cos(wd * t) + (zeta * w / wd) * Math.sin(wd * t));
      settle = 6.9 / (zeta * w);
    } else if (zeta === 1) {
      at = (t) => 1 - Math.exp(-w * t) * (1 + w * t);
      settle = 9 / w;
    } else {
      const r = Math.sqrt(zeta * zeta - 1), a = w * (zeta - r), b = w * (zeta + r);
      at = (t) => 1 - (b * Math.exp(-a * t) - a * Math.exp(-b * t)) / (b - a);
      settle = 6.9 / a;
    }
    const secs = cfg.duration || Math.min(settle, 1.1);
    const points = Array.from({ length: 41 }, (_, i) => (i === 40 ? 1 : at((i / 40) * secs)).toFixed(4));
    const easing = CSS.supports("transition-timing-function", "linear(0, 1)") ? `linear(${points.join(",")})` : "cubic-bezier(.16, 1, .3, 1)";
    const out = { duration: Math.round(secs * 1000), easing };
    springMemo.set(cfg, out);
    return out;
  };
  const motionSpring = (cfg) => ({ type: "spring", ...cfg });

  for (const k of ["press", "tabs", "layout", "panel", "swap", "settle"]) {
    const s = spring(SPRING[k]);
    root.style.setProperty(`--spring-${k}`, s.easing);
    root.style.setProperty(`--spring-${k}-dur`, s.duration + "ms");
  }
  for (const [k, px] of Object.entries(BLUR)) root.style.setProperty(`--blur-${k}`, px + "px");

  const DRAG_SLOP = 5, MAX_RELEASE_V = 1500, FLICK_V = 720, FLICK_MIN = 14, RUBBER = 0.04;
  const velocityTracker = (size = 5) => {
    let s = [];
    return {
      reset(t, v) { s = [{ t, v }]; },
      push(t, v) { s.push({ t, v }); if (s.length > size) s.shift(); },
      perSec() {
        const a = s[0], b = s.at(-1);
        if (!a || a === b) return 0;
        return Math.max(-MAX_RELEASE_V, Math.min(MAX_RELEASE_V, ((b.v - a.v) / Math.max(1, b.t - a.t)) * 1000));
      },
    };
  };

  const OUR_HOSTS = /(^|\.)linyii\.xin$|^(localhost|127\.0\.0\.1)$/;
  const arrivedFromOurSite = (() => {
    try {
      if (!document.referrer) return false;
      const from = new URL(document.referrer);
      const nav = performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
      return OUR_HOSTS.test(from.hostname) && from.href !== location.href && (!nav || nav.type === "navigate");
    } catch { return false; }
  })();
  if (arrivedFromOurSite) root.classList.add("lz-daolai");

  return {
    css, ms, sec, bezier, reduced, canHover,
    SPRING, BLUR, spring, motionSpring, staggerMs, LETTER_STEP_MS, LETTER_CAP_MS,
    DRAG_SLOP, MAX_RELEASE_V, FLICK_V, FLICK_MIN, RUBBER, velocityTracker,
    OUR_HOSTS, arrivedFromOurSite,
  };
})();
