<script>
  import { onMount } from "svelte";
  import Icon from "./Icon.svelte";
  import {
    createSpringNumber,
    createVelocityTracker,
    getFocusable,
    handleFocusTrap,
    SPRING_DRAWER,
  } from "../lib/spring.js";
  import { isReducedMotion } from "../lib/reduced-motion.js";

  let {
    open = $bindable(false),
    side = "right",
    title = "",
    ariaLabel = "面板",
    triggerEl = null,
    onclose = undefined,
    children,
  } = $props();

  let mounted = $state(false);
  let stateAttr = $state("closed");
  let panelEl = $state(null);
  let dragOffset = $state(0);
  let dragging = $state(false);

  const springOffset = createSpringNumber(0, SPRING_DRAWER);
  const tracker = createVelocityTracker(100, 1800);

  let closeTimer = null;
  let pushedHistory = false;
  let pointerId = null;
  let startX = 0;
  let startY = 0;
  let dragCommitted = false;

  const isBottom = $derived(side === "bottom");

  function finishClose() {
    mounted = false;
    dragOffset = 0;
    dragging = false;
    document.documentElement.style.overflow = "";
    queueMicrotask(() => {
      triggerEl?.focus?.({ preventScroll: true });
    });
  }

  function requestClose(fromPop = false) {
    if (!open && stateAttr === "closed") return;
    open = false;
    stateAttr = "closed";
    onclose?.();
    if (!fromPop && pushedHistory && history.state?.tmSheet) {
      pushedHistory = false;
      try {
        history.back();
      } catch {}
    } else {
      pushedHistory = false;
    }
    clearTimeout(closeTimer);
    closeTimer = setTimeout(finishClose, isReducedMotion() ? 20 : 210);
  }

  $effect(() => {
    if (open) {
      clearTimeout(closeTimer);
      mounted = true;
      springOffset.set(0, { hard: true });
      dragOffset = 0;
      document.documentElement.style.overflow = "hidden";
      if (!pushedHistory) {
        try {
          history.pushState({ tmSheet: true }, "");
          pushedHistory = true;
        } catch {}
      }
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          stateAttr = "open";
          if (panelEl && window.matchMedia?.("(hover: hover)").matches) {
            getFocusable(panelEl)[0]?.focus?.({ preventScroll: true });
          } else {
            panelEl?.focus?.({ preventScroll: true });
          }
        });
      });
    } else if (mounted && stateAttr !== "closed") {
      requestClose(false);
    }
  });

  onMount(() => {
    const unsub = springOffset.subscribe((v) => {
      if (!dragging) dragOffset = v;
    });

    const onKey = (e) => {
      if (!mounted || stateAttr !== "open") return;
      if (e.key === "Escape") {
        e.preventDefault();
        requestClose(false);
        return;
      }
      handleFocusTrap(panelEl, e);
    };

    const onPop = () => {
      if (open || stateAttr === "open") {
        pushedHistory = false;
        requestClose(true);
      }
    };

    document.addEventListener("keydown", onKey, true);
    window.addEventListener("popstate", onPop);

    return () => {
      unsub();
      clearTimeout(closeTimer);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("popstate", onPop);
      document.documentElement.style.overflow = "";
    };
  });

  function onPointerDown(e) {
    if (e.button !== 0 || !panelEl) return;
    pointerId = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    dragCommitted = false;
    tracker.reset();
  }

  function onPointerMove(e) {
    if (pointerId !== e.pointerId) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    const primary = isBottom ? dy : dx;
    const cross = isBottom ? dx : dy;

    if (!dragCommitted) {
      if (Math.abs(primary) < 6 && Math.abs(cross) < 6) return;
      if (Math.abs(cross) > Math.abs(primary)) {
        pointerId = null;
        return;
      }
      if (isBottom && panelEl.scrollTop > 0 && primary > 0) {
        pointerId = null;
        return;
      }
      dragCommitted = true;
      dragging = true;
      panelEl.setPointerCapture?.(e.pointerId);
    }

    const damped = primary >= 0 ? primary : primary * 0.16;
    dragOffset = damped;
    tracker.push(damped);
  }

  function onPointerEnd(e) {
    if (pointerId !== e.pointerId) return;
    pointerId = null;
    if (!dragCommitted) return;
    dragging = false;
    dragCommitted = false;

    const span = isBottom ? panelEl?.clientHeight || 360 : panelEl?.clientWidth || 320;
    const vel = tracker.velocity();
    if (dragOffset > span * 0.3 || vel > 550) {
      requestClose(false);
    } else {
      springOffset.set(dragOffset, { hard: true });
      springOffset.set(0, { initialVelocity: vel });
    }
  }

  const panelTransform = $derived(
    dragOffset !== 0
      ? isBottom
        ? `transform: translateY(${dragOffset.toFixed(1)}px); transition: none;`
        : `transform: translateX(${dragOffset.toFixed(1)}px); transition: none;`
      : ""
  );
</script>

{#if mounted}
  <div
    class={`ui-sheet-backdrop side-${side}`}
    data-state={stateAttr}
    role="presentation"
    onclick={(e) => {
      if (e.target === e.currentTarget) requestClose(false);
    }}
  >
    <div
      bind:this={panelEl}
      class={`ui-sheet-panel side-${side}`}
      class:is-dragging={dragging}
      data-state={stateAttr}
      style={panelTransform}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel || title}
      tabindex="-1"
      onpointerdown={onPointerDown}
      onpointermove={onPointerMove}
      onpointerup={onPointerEnd}
      onpointercancel={onPointerEnd}
    >
      {#if isBottom}
        <div class="sheet-grabber" aria-hidden="true"><span></span></div>
      {/if}

      <div class="sheet-head">
        {#if title}
          <span class="sheet-title serif">{title}</span>
        {:else}
          <span></span>
        {/if}
        <button
          type="button"
          class="sheet-close"
          aria-label="关闭"
          onclick={() => requestClose(false)}
        >
          <Icon name="close" size={18} />
        </button>
      </div>

      <div class="sheet-body">
        {@render children?.({ close: () => requestClose(false) })}
      </div>
    </div>
  </div>
{/if}

<style>
  .ui-sheet-backdrop {
    position: fixed;
    inset: 0;
    z-index: 1200;
    background: rgba(15, 17, 20, 0.44);
    display: flex;
    opacity: 0;
    transition: opacity 220ms var(--ease-enter);
  }

  .ui-sheet-backdrop.side-right {
    justify-content: flex-end;
  }

  .ui-sheet-backdrop.side-bottom {
    align-items: flex-end;
    justify-content: center;
  }

  .ui-sheet-backdrop[data-state="open"] {
    opacity: 1;
  }

  .ui-sheet-backdrop[data-state="closed"] {
    opacity: 0;
    transition: opacity 150ms var(--ease-exit);
  }

  .ui-sheet-panel {
    background: var(--surface);
    color: var(--ink);
    display: flex;
    flex-direction: column;
    outline: none;
    overscroll-behavior: contain;
    touch-action: pan-y;
  }

  .ui-sheet-panel.side-right {
    width: min(336px, 86vw);
    height: 100%;
    border-left: 1px solid var(--line);
    padding: 12px 20px calc(24px + env(safe-area-inset-bottom, 0px));
    transform: translateX(100%);
    transition: transform 300ms var(--ease-enter);
  }

  .ui-sheet-panel.side-bottom {
    width: 100%;
    max-width: 540px;
    max-height: 88dvh;
    border-top: 1px solid var(--line);
    border-radius: var(--r-lg) var(--r-lg) 0 0;
    padding: 10px 20px calc(24px + env(safe-area-inset-bottom, 0px));
    transform: translateY(100%);
    transition: transform 300ms var(--ease-enter);
  }

  .ui-sheet-panel[data-state="open"] {
    transform: translate3d(0, 0, 0);
  }

  .ui-sheet-panel[data-state="closed"] {
    transition-duration: 160ms;
    transition-timing-function: var(--ease-exit);
  }

  .sheet-grabber {
    display: flex;
    justify-content: center;
    padding: 2px 0 10px;
  }

  .sheet-grabber span {
    width: 36px;
    height: 4px;
    border-radius: var(--r-full);
    background: var(--line-strong);
  }

  .sheet-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 44px;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--line);
  }

  .sheet-title {
    font-size: 17px;
    letter-spacing: 0.2em;
  }

  .sheet-close {
    width: 44px;
    height: 44px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--r-full);
    color: var(--ink-2);
    transition: background-color var(--dur-fast) var(--ease-move), color var(--dur-fast) var(--ease-move), transform 120ms var(--ease-move);
  }

  .sheet-close:active {
    transform: scale(0.94);
  }

  @media (hover: hover) and (pointer: fine) {
    .sheet-close:hover {
      background: var(--surface-2);
      color: var(--ink);
    }
  }

  .sheet-body {
    flex: 1;
    overflow-y: auto;
    padding-top: 12px;
  }
</style>
