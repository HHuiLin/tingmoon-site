import { isReducedMotion } from "./reduced-motion.js";

export const SPRING_PRESS = { stiffness: 520, damping: 32, mass: 0.9 };
export const SPRING_INDICATOR = { stiffness: 420, damping: 34, mass: 1 };
export const SPRING_DRAWER = { stiffness: 360, damping: 34, mass: 1 };
export const SPRING_SWAP = { stiffness: 440, damping: 30, mass: 0.9 };
export const SPRING_DIAL = { stiffness: 180, damping: 32, mass: 1.4 };
export const SPRING_PRESS_DIAL = { stiffness: 300, damping: 30, mass: 1 };
export const DIAL_DETENT = 0.34;

export function createSpringNumber(initial, config = SPRING_INDICATOR) {
  let value = initial;
  let target = initial;
  let velocity = 0;
  let raf = 0;
  let lastTime = 0;
  const subs = new Set();

  const notify = () => {
    for (const fn of subs) fn(value);
  };

  const stop = () => {
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    lastTime = 0;
  };

  const step = (now) => {
    raf = 0;
    const dt = lastTime ? Math.min(0.032, (now - lastTime) / 1000) : 0.016;
    lastTime = now;

    const displacement = value - target;
    const springForce = -config.stiffness * displacement;
    const dampingForce = -config.damping * velocity;
    const accel = (springForce + dampingForce) / (config.mass || 1);

    velocity += accel * dt;
    value += velocity * dt;

    if (Math.abs(velocity) < 0.08 && Math.abs(target - value) < 0.15) {
      value = target;
      velocity = 0;
      lastTime = 0;
      notify();
      return;
    }

    notify();
    raf = requestAnimationFrame(step);
  };

  return {
    get() {
      return value;
    },
    set(next, { hard = false, initialVelocity = null } = {}) {
      target = next;
      if (hard || isReducedMotion() || typeof requestAnimationFrame === "undefined") {
        stop();
        value = next;
        velocity = 0;
        notify();
        return;
      }
      if (typeof initialVelocity === "number") {
        velocity = initialVelocity;
      }
      if (!raf) {
        lastTime = 0;
        raf = requestAnimationFrame(step);
      }
    },
    subscribe(fn) {
      subs.add(fn);
      fn(value);
      return () => {
        subs.delete(fn);
        if (subs.size === 0) stop();
      };
    },
    destroy: stop,
  };
}

export function createVelocityTracker(windowMs = 100, maxSpeed = 1800) {
  const samples = [];

  return {
    push(pos, time = performance.now()) {
      samples.push({ pos, time });
      const cutoff = time - windowMs;
      while (samples.length > 2 && samples[0].time < cutoff) {
        samples.shift();
      }
    },
    velocity() {
      if (samples.length < 2) return 0;
      const first = samples[0];
      const last = samples[samples.length - 1];
      const dt = (last.time - first.time) / 1000;
      if (dt <= 0.001) return 0;
      const raw = (last.pos - first.pos) / dt;
      return Math.max(-maxSpeed, Math.min(maxSpeed, raw));
    },
    reset() {
      samples.length = 0;
    },
  };
}

export function getFocusable(container) {
  if (!container) return [];
  return [
    ...container.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    ),
  ].filter((el) => el.offsetParent !== null || el === document.activeElement);
}

export function handleFocusTrap(container, e) {
  if (e.key !== "Tab" || !container) return;
  const list = getFocusable(container);
  if (!list.length) return;
  const idx = list.indexOf(document.activeElement);
  if (e.shiftKey && idx <= 0) {
    e.preventDefault();
    list[list.length - 1].focus();
  } else if (!e.shiftKey && (idx === -1 || idx === list.length - 1)) {
    e.preventDefault();
    list[0].focus();
  }
}

export function nextRovingIndex(current, length, key, orientation = "horizontal") {
  if (length <= 0) return -1;
  const prevKey = orientation === "vertical" ? "ArrowUp" : "ArrowLeft";
  const nextKey = orientation === "vertical" ? "ArrowDown" : "ArrowRight";
  if (key === nextKey) return (current + 1) % length;
  if (key === prevKey) return (current - 1 + length) % length;
  if (key === "Home") return 0;
  if (key === "End") return length - 1;
  return -1;
}
