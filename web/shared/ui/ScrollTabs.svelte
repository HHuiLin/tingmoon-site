<script>
  import { onMount } from "svelte";
  import { createSpringNumber, nextRovingIndex, SPRING_INDICATOR } from "../lib/spring.js";

  let {
    items = [],
    value = "",
    currentMark = "",
    label = "标签列表",
    onchange = undefined,
    class: className = "",
  } = $props();

  let stripEl = $state(null);
  let pillX = $state(0);
  let pillW = $state(0);
  let measured = $state(false);

  const springX = createSpringNumber(0, SPRING_INDICATOR);
  const springW = createSpringNumber(0, SPRING_INDICATOR);

  const activeIndex = $derived(Math.max(0, items.findIndex((i) => i.value === value)));

  function updatePill(hard = false, scrollIntoView = false) {
    if (!stripEl) return;
    const tabs = stripEl.querySelectorAll('[role="tab"]');
    const el = tabs[activeIndex];
    if (!el) return;
    springX.set(el.offsetLeft, { hard: hard || !measured });
    springW.set(el.offsetWidth, { hard: hard || !measured });
    measured = true;

    if (scrollIntoView) {
      const targetLeft = el.offsetLeft - stripEl.clientWidth / 2 + el.clientWidth / 2;
      stripEl.scrollTo({
        left: Math.max(0, targetLeft),
        behavior: hard ? "auto" : "smooth",
      });
    }
  }

  onMount(() => {
    const unsubX = springX.subscribe((v) => (pillX = v));
    const unsubW = springW.subscribe((v) => (pillW = v));

    requestAnimationFrame(() => updatePill(true, true));

    let ro = null;
    if (typeof ResizeObserver !== "undefined" && stripEl) {
      ro = new ResizeObserver(() => updatePill(true, false));
      ro.observe(stripEl);
    }

    return () => {
      unsubX();
      unsubW();
      ro?.disconnect();
    };
  });

  $effect(() => {
    void activeIndex;
    if (measured) updatePill(false, true);
  });

  function onKeydown(e) {
    const nextIdx = nextRovingIndex(activeIndex, items.length, e.key, "horizontal");
    if (nextIdx === -1) return;
    e.preventDefault();
    const nextItem = items[nextIdx];
    if (!nextItem) return;
    onchange?.(nextItem.value);
    const tabs = stripEl?.querySelectorAll('[role="tab"]');
    tabs?.[nextIdx]?.focus();
  }
</script>

<div
  bind:this={stripEl}
  class={`ui-scroll-tabs ${className}`}
  role="tablist"
  aria-label={label}
  onkeydown={onKeydown}
>
  {#if measured}
    <span
      class="tabs-indicator"
      class:is-accent={value === currentMark}
      style={`transform: translateX(${pillX}px); width: ${pillW}px;`}
      aria-hidden="true"
    ></span>
  {/if}

  {#each items as item, idx}
    {@const selected = item.value === value}
    {@const isCurrent = item.value === currentMark}
    <button
      type="button"
      role="tab"
      class="tab-btn"
      class:is-current={isCurrent}
      aria-selected={selected}
      data-state={selected ? "active" : "inactive"}
      tabindex={idx === activeIndex ? 0 : -1}
      onclick={() => onchange?.(item.value)}
    >
      <span class="tab-tick" aria-hidden="true"></span>
      <span class="tab-title serif">{item.label}</span>
      {#if item.sub}
        <span class="tab-sub num">{item.sub}</span>
      {/if}
    </button>
  {/each}
</div>

<style>
  .ui-scroll-tabs {
    position: relative;
    display: flex;
    gap: 6px;
    overflow-x: auto;
    padding: 8px 2px 10px;
    border-top: 1px solid var(--line);
    border-bottom: 1px solid var(--line);
    scrollbar-width: none;
    scroll-snap-type: x proximity;
  }

  .ui-scroll-tabs::-webkit-scrollbar {
    display: none;
  }

  .tabs-indicator {
    position: absolute;
    top: 8px;
    bottom: 10px;
    left: 0;
    border-radius: var(--r-sm);
    background: var(--surface);
    border: 1px solid var(--line-strong);
    box-shadow: var(--shadow-sm);
    pointer-events: none;
    will-change: transform, width;
    transition: background-color var(--dur-fast) var(--ease-move), border-color var(--dur-fast) var(--ease-move);
  }

  .tabs-indicator.is-accent {
    background: var(--accent-soft);
    border-color: var(--accent-line);
  }

  .tab-btn {
    position: relative;
    z-index: 1;
    flex: none;
    min-width: 66px;
    min-height: 62px;
    padding: 8px 10px;
    border-radius: var(--r-sm);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    color: var(--ink-2);
    scroll-snap-align: center;
    transition: color var(--dur-fast) var(--ease-move), transform 120ms var(--ease-move);
  }

  .tab-btn:active {
    transform: scale(0.96);
  }

  .tab-btn[data-state="active"] {
    color: var(--ink);
  }

  .tab-btn.is-current {
    color: var(--accent);
  }

  @media (hover: hover) and (pointer: fine) {
    .tab-btn:hover {
      color: var(--ink);
    }
    .tab-btn.is-current:hover {
      color: var(--accent);
    }
  }

  .tab-tick {
    width: 1px;
    height: 7px;
    background: currentColor;
    opacity: 0.45;
  }

  .tab-btn.is-current .tab-tick {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    opacity: 1;
  }

  .tab-title {
    font-size: 15px;
    letter-spacing: 0.08em;
  }

  .tab-sub {
    font-size: 11.5px;
    color: var(--ink-3);
  }
</style>
