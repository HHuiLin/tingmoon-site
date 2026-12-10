<script>
  import { onMount } from "svelte";
  import { isReducedMotion } from "../lib/reduced-motion.js";

  let {
    open = $bindable(false),
    align = "start",
    ariaLabel = "说明浮层",
    trigger,
    content,
  } = $props();

  let wrapEl = $state(null);
  let mounted = $state(false);
  let stateAttr = $state("closed");
  let side = $state("bottom");
  let timer = null;

  function computeSide() {
    if (!wrapEl) return;
    const rect = wrapEl.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    side = spaceBelow < 220 && rect.top > spaceBelow ? "top" : "bottom";
  }

  function close(returnFocus = false) {
    if (!open && stateAttr === "closed") return;
    open = false;
    stateAttr = "closed";
    clearTimeout(timer);
    timer = setTimeout(() => {
      mounted = false;
      if (returnFocus) {
        wrapEl?.querySelector("button, a")?.focus?.({ preventScroll: true });
      }
    }, isReducedMotion() ? 20 : 150);
  }

  function toggle() {
    open = !open;
  }

  $effect(() => {
    if (open) {
      clearTimeout(timer);
      computeSide();
      mounted = true;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          stateAttr = "open";
        });
      });
    } else if (mounted && stateAttr !== "closed") {
      close(false);
    }
  });

  onMount(() => {
    const onPointerDown = (e) => {
      if (!open || !wrapEl) return;
      if (!wrapEl.contains(e.target)) close(false);
    };
    const onKeyDown = (e) => {
      if (!open) return;
      if (e.key === "Escape") {
        e.preventDefault();
        close(true);
      }
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  });
</script>

<span class="ui-popover-wrap" bind:this={wrapEl}>
  {@render trigger?.({ open, toggle })}

  {#if mounted}
    <div
      class={`ui-popover align-${align}`}
      data-state={stateAttr}
      data-side={side}
      role="dialog"
      aria-label={ariaLabel}
    >
      {@render content?.({ close: () => close(true) })}
    </div>
  {/if}
</span>

<style>
  .ui-popover-wrap {
    position: relative;
    display: inline-flex;
    align-items: center;
  }

  .ui-popover {
    position: absolute;
    z-index: 600;
    min-width: 240px;
    max-width: min(320px, calc(100vw - 32px));
    padding: 14px 16px;
    border-radius: var(--r-md);
    background: var(--surface);
    color: var(--ink);
    border: 1px solid var(--line-strong);
    box-shadow: var(--shadow-md);
    opacity: 0;
    filter: blur(3px);
    transform: scale(0.96) translateY(-4px);
    transition:
      opacity 180ms var(--ease-enter),
      transform 220ms var(--ease-enter),
      filter 180ms var(--ease-enter);
  }

  .ui-popover[data-side="bottom"] {
    top: calc(100% + 8px);
    transform-origin: top center;
  }

  .ui-popover[data-side="top"] {
    bottom: calc(100% + 8px);
    transform-origin: bottom center;
    transform: scale(0.96) translateY(4px);
  }

  .ui-popover.align-start {
    left: 0;
  }

  .ui-popover.align-end {
    right: 0;
  }

  .ui-popover[data-state="open"] {
    opacity: 1;
    filter: blur(0);
    transform: scale(1) translateY(0);
  }

  .ui-popover[data-state="closed"] {
    opacity: 0;
    filter: blur(2px);
    transition-duration: 130ms;
    transition-timing-function: var(--ease-exit);
  }

  @media (prefers-reduced-motion: reduce) {
    .ui-popover {
      filter: none !important;
      transform: none !important;
    }
  }
</style>
