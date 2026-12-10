<script>
  import { onMount, untrack } from "svelte";
  import { classifyMove, dragMinutes, inkLook, inkProgress } from "../lib/water-geometry.js";
  import { INK_FAMILY, loadInkFont } from "../lib/ink-font.js";
  import { SHICHEN_LIST, getShichenIndex, normalizeMinute, shortestMinuteDelta } from "../lib/shichen.js";
  import { DIAL_DETENT, SPRING_DIAL, createSpringNumber, createVelocityTracker } from "../../shared/lib/spring.js";
  import { isReducedMotion, watchReducedMotion } from "../../shared/lib/reduced-motion.js";
  import { announce } from "../../shared/lib/clipboard.js";

  let {
    heroEl,
    layout,
    glint,
    light,
    shichen,
    liveMinute,
    isPreviewing,
    heroVisible,
    sceneMode = "auto",
    mode,
    waterDay,
    waterSky,
    stone,
    sky,
    shadowKey,
    onScrubMinute,
    onCrossShichen,
    onCrossKe,
    onResetNow,
  } = $props();

  const KE_MINUTES = 15;
  const HAPTIC_GAP_MS = 40;
  const AUTO_RETURN_MS = 15000;
  const STILL_AFTER_MS = 20000;

  let mounted = $state(false);
  let inkReady = $state(false);
  let water = $state("static");
  let dragging = $state(false);
  let perfText = $state("");
  let surfaceEl = $state(null);
  let hostEl = $state(null);
  let sceneOn = $state(false);
  let pageVisible = $state(true);

  let scene = null;
  let sceneGlyph = -2;
  let loadSeq = 0;
  let layoutKey = "";
  let hovered = false;
  let gesture = null;
  let lastCrossIndex = -1;
  let lastKe = null;
  let lastHapticAt = 0;
  let returningToLive = false;
  let springDriven = false;
  let springTarget = null;
  let autoReturnTimer = 0;
  let stillTimer = 0;
  let lastActiveAt = 0;
  let still = false;

  const velocityTracker = createVelocityTracker(90, 2600);
  const minuteSpring = createSpringNumber(720, SPRING_DIAL);

  const glyph = $derived(layout.glyph);
  const look = $derived(inkLook(inkProgress(shichen.minute), waterDay));
  const inkShown = $derived(mounted && inkReady && glyph.size > 0);
  const valueText = $derived(`${shichen.label}·${shichen.ancient}，${shichen.clockText}`);

  export function returnToNow() {
    triggerReturnToLive();
  }

  function ripple(x, y) {
    scene?.ripple(x, y);
  }

  function glyphCross(index, fast) {
    if (!scene) return;
    const want = inkReady && layout.glyph.size > 0 ? index : -1;
    if (want === sceneGlyph) return;
    sceneGlyph = want;
    scene.setGlyph(want, want < 0 ? 0 : fast ? 0.8 : 4);
  }

  const keyOf = (l) => `${l.W}|${l.H}|${l.glyph.x}|${l.glyph.y}|${l.glyph.size}`;

  function sceneState() {
    return {
      minute: shichen.minute,
      sunAlt: sky.sunAlt,
      lightRgb: sky.lightRgb,
      lightI: sky.lightI,
      sunVis: sky.sunVis,
      zenRgb: waterSky.zenRgb,
      horRgb: waterSky.horRgb,
      night: waterSky.night,
      waterDay,
      stone,
      ink: look.rgb,
      glint,
      light,
      layout,
    };
  }

  function dropScene() {
    loadSeq++;
    scene?.destroy();
    scene = null;
    sceneOn = false;
    water = "static";
    layoutKey = "";
  }

  function failScene() {
    dropScene();
    try {
      sessionStorage.setItem("water-off", "1");
    } catch {}
  }

  function sceneAllowed() {
    if (sceneMode === "static") return false;
    const conn = navigator.connection;
    if (conn?.saveData || /2g/.test(conn?.effectiveType || "")) return false;
    try {
      return !sessionStorage.getItem("water-off");
    } catch {
      return true;
    }
  }

  function loadScene() {
    const id = ++loadSeq;
    whenIdle(async () => {
      if (id !== loadSeq || !hostEl || !sceneAllowed()) return;
      let ctl = null;
      try {
        const { mountWaterScene } = await import("../lib/water-scene.js");
        if (id !== loadSeq) return;
        ctl = await mountWaterScene({
          host: hostEl,
          shadowFrom: heroEl,
          mobile: window.matchMedia("(pointer: coarse)").matches,
          reduced: isReducedMotion(),
          fixture: sceneMode === "gl",
          onLost: () => (water = "static"),
          onRestored: () => (water = "gl"),
          onFailed: failScene,
        });
        if (!ctl || id !== loadSeq) {
          ctl?.destroy();
          return;
        }
        layoutKey = keyOf(layout);
        const ok = await ctl.prepare(sceneState());
        if (!ok || id !== loadSeq) {
          ctl.destroy();
          return;
        }
      } catch {
        ctl?.destroy();
        return;
      }
      scene = ctl;
      if (still) ctl.setCalm(true);
      sceneGlyph = -2;
      water = "gl";
      sceneOn = true;
    });
  }

  function clearAutoReturn() {
    if (autoReturnTimer) {
      clearTimeout(autoReturnTimer);
      autoReturnTimer = 0;
    }
  }

  function scheduleAutoReturn() {
    clearAutoReturn();
    autoReturnTimer = window.setTimeout(() => {
      autoReturnTimer = 0;
      if (!dragging && !hovered && isPreviewing) triggerReturnToLive();
    }, AUTO_RETURN_MS);
  }

  function waitForStill(delay = STILL_AFTER_MS) {
    clearTimeout(stillTimer);
    stillTimer = window.setTimeout(() => {
      stillTimer = 0;
      const left = STILL_AFTER_MS - (performance.now() - lastActiveAt);
      if (left > 0) return waitForStill(left);
      if (!heroVisible || !pageVisible || dragging || isPreviewing) return waitForStill();
      still = true;
      scene?.setCalm(true);
    }, delay);
  }

  function stir() {
    lastActiveAt = performance.now();
    if (!still) return;
    still = false;
    scene?.setCalm(false);
    waitForStill();
  }

  function haptic(ms) {
    const now = performance.now();
    if (now - lastHapticAt < HAPTIC_GAP_MS) return;
    lastHapticAt = now;
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    if (typeof navigator.vibrate === "function") {
      try {
        navigator.vibrate(ms);
      } catch {}
    }
  }

  function resetCrossings(minuteValue) {
    lastCrossIndex = getShichenIndex(minuteValue);
    lastKe = Math.floor(minuteValue / KE_MINUTES);
  }

  function emitCrossings(minuteValue, speed) {
    const ke = Math.floor(minuteValue / KE_MINUTES);
    const idx = getShichenIndex(minuteValue);
    if (lastCrossIndex !== -1 && idx !== lastCrossIndex) {
      lastCrossIndex = idx;
      lastKe = ke;
      haptic(8);
      onCrossShichen?.(idx, speed);
      glyphCross(idx, dragging);
      return;
    }
    if (lastKe !== null && ke !== lastKe) {
      lastKe = ke;
      haptic(4);
      onCrossKe?.(speed);
    }
  }

  function withDetent(minuteValue) {
    const phase = (2 * Math.PI * minuteValue) / KE_MINUTES;
    return minuteValue - (DIAL_DETENT * KE_MINUTES * Math.sin(phase)) / (2 * Math.PI);
  }

  function springTo(next, options) {
    springDriven = true;
    springTarget = next;
    minuteSpring.set(next, options);
  }

  function animateToMinute(targetMinute, { velocity = 0, returnLive = false } = {}) {
    returningToLive = returnLive;
    const current = minuteSpring.get();
    springTo(current + shortestMinuteDelta(current, targetMinute), { hard: isReducedMotion(), initialVelocity: velocity });
  }

  function triggerReturnToLive() {
    clearAutoReturn();
    if (!isPreviewing) return;
    if (isReducedMotion()) {
      returningToLive = false;
      springDriven = false;
      onResetNow?.();
      return;
    }
    animateToMinute(liveMinute, { returnLive: true });
  }

  function selectShichen(item) {
    clearAutoReturn();
    resetCrossings(minuteSpring.get());
    animateToMinute(item.centerMinute);
    scheduleAutoReturn();
  }

  function stepShichen(deltaSteps) {
    selectShichen(SHICHEN_LIST[(shichen.index + deltaSteps + 12) % 12]);
  }

  function local(e) {
    const box = surfaceEl.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  }

  function beginDrag() {
    gesture.phase = "drag";
    clearAutoReturn();
    returningToLive = false;
    springDriven = false;
    minuteSpring.set(gesture.startMinute, { hard: true });
    resetCrossings(gesture.startMinute);
    velocityTracker.reset();
    velocityTracker.push(gesture.startMinute, performance.now());
    dragging = true;
    document.documentElement.setAttribute("data-dial-busy", "");
    try {
      gesture.target.setPointerCapture(gesture.id);
    } catch {}
  }

  function endGesture() {
    const g = gesture;
    gesture = null;
    dragging = false;
    document.documentElement.removeAttribute("data-dial-busy");
    try {
      g.target.releasePointerCapture(g.id);
    } catch {}
    return g;
  }

  function settleAt(minuteValue, velocity = 0) {
    const projected = minuteValue + velocity * 0.16;
    springTo(Math.round(projected / KE_MINUTES) * KE_MINUTES, {
      hard: isReducedMotion(),
      initialVelocity: isReducedMotion() ? 0 : velocity * 0.55,
    });
    scheduleAutoReturn();
  }

  function onSurfaceDown(e) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (gesture) return;
    const p = local(e);
    if (p.y >= layout.shore) return;
    gesture = {
      id: e.pointerId,
      touch: e.pointerType !== "mouse",
      x0: e.clientX,
      y0: e.clientY,
      px: p.x,
      py: p.y,
      phase: "pending",
      startMinute: minuteSpring.get(),
      raw: 0,
      target: e.currentTarget,
    };
  }

  function onSurfaceMove(e) {
    if (!gesture) {
      if (e.pointerType !== "mouse") return;
      const p = local(e);
      if (p.y < layout.shore) ripple(p.x, p.y);
      return;
    }
    if (e.pointerId !== gesture.id) return;
    if (gesture.phase === "pending") {
      const move = classifyMove(e.clientX - gesture.x0, e.clientY - gesture.y0);
      if (move === "pending") return;
      if (move === "scroll" && gesture.touch) {
        endGesture();
        return;
      }
      beginDrag();
    }
    const raw = gesture.startMinute + dragMinutes(e.clientX - gesture.x0, layout.W);
    const shown = withDetent(raw);
    gesture.raw = raw;
    velocityTracker.push(raw, performance.now());
    minuteSpring.set(shown, { hard: true });
    emitCrossings(shown, Math.abs(velocityTracker.velocity()));
    onScrubMinute?.(normalizeMinute(shown));
  }

  function onSurfaceUp(e) {
    if (!gesture || e.pointerId !== gesture.id) return;
    const g = endGesture();
    if (g.phase === "drag") {
      velocityTracker.push(g.raw, performance.now());
      settleAt(minuteSpring.get(), velocityTracker.velocity());
    } else ripple(g.px, g.py);
  }

  function onSurfaceCancel(e) {
    if (!gesture || e.pointerId !== gesture.id) return;
    const g = endGesture();
    if (g.phase === "drag") settleAt(minuteSpring.get());
  }

  function onDialWheel(e) {
    const horizontalIntent = Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.2 && Math.abs(e.deltaX) > 2;
    if (!horizontalIntent && !e.shiftKey) return;
    e.preventDefault();
    clearAutoReturn();
    returningToLive = false;
    const raw = horizontalIntent ? e.deltaX : e.deltaY;
    const base = minuteSpring.get();
    const next = Math.round((base + (raw > 0 ? KE_MINUTES : -KE_MINUTES)) / KE_MINUTES) * KE_MINUTES;
    resetCrossings(base);
    springTo(next, { hard: isReducedMotion() });
    scheduleAutoReturn();
  }

  function onDialKeydown(e) {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      stepShichen(1);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      stepShichen(-1);
    } else if ((e.key === "Escape" || e.key === "Home") && isPreviewing) {
      e.preventDefault();
      triggerReturnToLive();
    }
  }

  $effect(() => {
    const l = layout;
    if (!sceneOn) return;
    const key = keyOf(l);
    if (key !== layoutKey) {
      layoutKey = key;
      untrack(() => scene.resize(l));
    }
  });

  $effect(() => {
    const st = sceneState();
    if (sceneOn) untrack(() => scene.update(st));
  });

  $effect(() => {
    const idx = shichen.index;
    inkReady;
    layout.glyph.size;
    if (sceneOn) untrack(() => glyphCross(idx, dragging));
  });

  $effect(() => {
    shadowKey;
    if (sceneOn) untrack(() => scene.repaintShadow());
  });

  $effect(() => {
    const on = heroVisible && pageVisible;
    if (sceneOn) untrack(() => scene.setVisible(on));
  });

  $effect(() => {
    const on = dragging;
    if (sceneOn) untrack(() => scene.setDragging(on));
  });

  $effect(() => {
    const targetLive = liveMinute;
    if (!dragging && !isPreviewing && !springDriven) {
      minuteSpring.set(targetLive, { hard: true });
      resetCrossings(targetLive);
    }
  });

  function whenIdle(fn) {
    if ("requestIdleCallback" in window) return window.requestIdleCallback(fn, { timeout: 1500 });
    return window.setTimeout(fn, 600);
  }

  onMount(() => {
    mounted = true;
    let alive = true;
    minuteSpring.set(shichen.minute, { hard: true });
    resetCrossings(shichen.minute);

    const unsubMinute = minuteSpring.subscribe((val) => {
      if (dragging || !springDriven) return;
      if (returningToLive) {
        if (Math.abs(shortestMinuteDelta(val, liveMinute)) < 0.8) {
          returningToLive = false;
          springDriven = false;
          springTarget = null;
          onResetNow?.();
          return;
        }
        onScrubMinute?.(normalizeMinute(val));
        return;
      }
      emitCrossings(val, 180);
      onScrubMinute?.(normalizeMinute(val));
      if (val === springTarget) {
        springTarget = null;
        announce(valueText);
      }
    });

    surfaceEl.addEventListener("wheel", onDialWheel, { passive: false });
    const STIR_EVENTS = ["pointermove", "pointerdown", "keydown", "wheel", "scroll", "touchstart"];
    for (const type of STIR_EVENTS) window.addEventListener(type, stir, { passive: true });
    lastActiveAt = performance.now();
    waitForStill();

    const onVisibility = () => {
      pageVisible = document.visibilityState === "visible";
    };
    const onPageHide = () => dropScene();
    const onPageShow = (e) => {
      if (e.persisted) loadScene();
    };
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    const unwatchReduce = watchReducedMotion((on) => scene?.setReducedMotion(on));
    document.fonts?.ready.then(() => {
      if (alive) scene?.repaintShadow();
    });
    loadScene();
    let perfTimer = 0;
    if (__DIAL_FIXTURE__) {
      window.__water = { info: () => scene?.info(), bench: (n) => scene?.bench(n), coords: () => scene?.coords() };
      if (new URLSearchParams(location.search).has("perf")) {
        let lastFrames = 0;
        perfTimer = setInterval(() => {
          const i = scene?.info();
          if (!i) {
            perfText = "静态版";
            lastFrames = 0;
            return;
          }
          const fps = Math.max(0, i.frames - lastFrames);
          lastFrames = i.frames;
          perfText = `${fps} 帧 · ${i.ratio} 倍 · 脚本 ${i.scriptMs.toFixed(1)} ms · ${i.textureMB.toFixed(1)} MB`;
        }, 1000);
      }
    }

    whenIdle(() => {
      loadInkFont(__INK_FONT__).then((ok) => {
        if (alive) inkReady = ok;
      });
    });
    return () => {
      alive = false;
      clearInterval(perfTimer);
      dropScene();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
      unwatchReduce();
      clearAutoReturn();
      clearTimeout(stillTimer);
      for (const type of STIR_EVENTS) window.removeEventListener(type, stir);
      unsubMinute();
      surfaceEl?.removeEventListener("wheel", onDialWheel);
      document.documentElement.removeAttribute("data-dial-busy");
    };
  });
</script>

<div class="water-hero" data-water={water} bind:this={hostEl}>
  <div class="water-static" aria-hidden="true">
    <div class="water-shore"></div>
  </div>
  {#if inkShown}
    {#key shichen.index}
      <div
        class="water-ink"
        aria-hidden="true"
        style:left="{glyph.x}px"
        style:top="{glyph.y}px"
        style:width="{glyph.size}px"
        style:height="{glyph.size}px"
        style:font-size="{glyph.size * 0.6}px"
        style:font-family={`"${INK_FAMILY}"`}
        style:color="rgb({look.rgb.join(' ')})"
        style:opacity={look.opacity}
        style:filter={look.blur > 0 ? `blur(${(look.blur * glyph.size).toFixed(2)}px)` : null}
      >{SHICHEN_LIST[shichen.index].zhi}</div>
    {/key}
  {/if}
  <div
    class="water-surface"
    class:is-dragging={dragging}
    bind:this={surfaceEl}
    role="slider"
    tabindex="0"
    aria-label="时辰"
    aria-valuemin="0"
    aria-valuemax="1439"
    aria-valuenow={Math.round(shichen.minute)}
    aria-valuetext={valueText}
    onkeydown={onDialKeydown}
    onpointerdown={onSurfaceDown}
    onpointermove={onSurfaceMove}
    onpointerup={onSurfaceUp}
    onpointercancel={onSurfaceCancel}
    onpointerenter={() => (hovered = true)}
    onpointerleave={() => {
      hovered = false;
      if (isPreviewing && !dragging) scheduleAutoReturn();
    }}
  ></div>
  {#if __DIAL_FIXTURE__ && perfText}
    <div
      aria-hidden="true"
      style="position: absolute; top: calc(var(--header-h) + 8px); right: 12px; padding: 2px 8px; border-radius: 4px; background: rgb(0 0 0 / 0.5); color: #fff; font: 11px/1.6 ui-monospace, monospace; pointer-events: none"
    >
      {perfText}
    </div>
  {/if}
</div>

<style>
  .water-hero {
    --shore: 93%;
    position: absolute;
    inset: 0;
  }

  .water-static {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      to bottom,
      rgb(16 35 52) calc(var(--shore) * 0.1),
      rgb(34 56 78) calc(var(--shore) * 0.5),
      rgb(39 56 75) calc(var(--shore) * 0.9)
    );
  }

  .water-static::before {
    content: "";
    position: absolute;
    inset: 0;
    opacity: var(--water-day, 1);
    background: linear-gradient(
      to bottom,
      rgb(125 191 192) calc(var(--shore) * 0.1),
      rgb(135 200 198) calc(var(--shore) * 0.5),
      rgb(207 239 223) calc(var(--shore) * 0.9)
    );
  }

  .water-shore {
    position: absolute;
    left: 0;
    right: 0;
    top: var(--shore);
    bottom: 0;
    background: rgb(var(--water-stone));
    border-top: 1px solid rgb(255 255 255 / 0.35);
  }

  :global(:root[data-theme="dark"]) .water-shore {
    border-top-color: rgb(255 255 255 / 0.08);
  }

  [data-water="gl"] .water-static,
  [data-water="gl"] .water-ink {
    visibility: hidden;
    transition: visibility 0s 0.45s;
  }

  .water-surface {
    position: absolute;
    inset: 0;
    touch-action: pan-y pinch-zoom;
    outline: none;
  }

  .water-surface.is-dragging {
    cursor: grabbing;
  }

  .water-surface:focus-visible {
    box-shadow: inset 0 0 0 2px var(--accent);
  }

  .water-ink {
    position: absolute;
    display: grid;
    place-items: center;
    line-height: 1;
    pointer-events: none;
    user-select: none;
    animation: ink-in 0.3s ease-out;
  }

  @keyframes ink-in {
    from {
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .water-ink {
      animation: none;
    }
  }

  @media (max-width: 960px) {
    .water-hero {
      --shore: 66%;
    }
  }
</style>
