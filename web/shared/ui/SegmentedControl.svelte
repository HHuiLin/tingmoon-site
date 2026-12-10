<script>
  import { onMount } from "svelte";
  import Icon from "./Icon.svelte";
  import { createSpringNumber, nextRovingIndex, SPRING_INDICATOR } from "../lib/spring.js";

  let { items = [], value = "", label = "选项", onchange = undefined, class: className = "" } = $props();

  let groupEl = $state(null);
  let thumbX = $state(0);
  let thumbW = $state(0);
  let measured = $state(false);

  const springX = createSpringNumber(0, SPRING_INDICATOR);
  const springW = createSpringNumber(0, SPRING_INDICATOR);

  const activeIndex = $derived(Math.max(0, items.findIndex((item) => item.value === value)));

  function measure(hard = false) {
    if (!groupEl) return;
    const btns = groupEl.querySelectorAll('[role="radio"]');
    const activeBtn = btns[activeIndex];
    if (!activeBtn) return;
    const nextX = activeBtn.offsetLeft;
    const nextW = activeBtn.offsetWidth;
    if (nextW <= 0) return;
    springX.set(nextX, { hard: hard || !measured });
    springW.set(nextW, { hard: hard || !measured });
    measured = true;
  }

  onMount(() => {
    const unsubX = springX.subscribe((v) => (thumbX = v));
    const unsubW = springW.subscribe((v) => (thumbW = v));

    requestAnimationFrame(() => measure(true));

    let ro = null;
    if (typeof ResizeObserver !== "undefined" && groupEl) {
      ro = new ResizeObserver(() => measure(true));
      ro.observe(groupEl);
    }

    return () => {
      unsubX();
      unsubW();
      ro?.disconnect();
    };
  });

  $effect(() => {
    void activeIndex;
    void items.length;
    if (measured) measure(false);
  });

  function select(nextVal) {
    if (nextVal === value) return;
    onchange?.(nextVal);
  }

  function onKeydown(e) {
    const nextIdx = nextRovingIndex(activeIndex, items.length, e.key, "horizontal");
    if (nextIdx === -1) return;
    e.preventDefault();
    const nextItem = items[nextIdx];
    if (!nextItem) return;
    select(nextItem.value);
    const btns = groupEl?.querySelectorAll('[role="radio"]');
    btns?.[nextIdx]?.focus();
  }
</script>

<div
  bind:this={groupEl}
  class={`ui-seg ${className}`}
  role="radiogroup"
  aria-label={label}
  onkeydown={onKeydown}
>
  {#if measured}
    <span
      class="seg-thumb"
      style={`transform: translateX(${thumbX}px); width: ${thumbW}px;`}
      aria-hidden="true"
    ></span>
  {/if}

  {#each items as item, idx}
    {@const checked = item.value === value}
    <button
      type="button"
      class="seg-item"
      role="radio"
      aria-checked={checked}
      data-state={checked ? "active" : "inactive"}
      tabindex={idx === activeIndex ? 0 : -1}
      onclick={() => select(item.value)}
    >
      {#if item.icon}
        <Icon name={item.icon} size={16} />
      {/if}
      <span>{item.label}</span>
    </button>
  {/each}
</div>

<style>
  .ui-seg {
    position: relative;
    display: inline-flex;
    align-items: center;
    padding: 3px;
    min-height: 44px;
    border-radius: var(--r-full);
    background: var(--surface-2);
    border: 1px solid var(--line);
  }

  .seg-thumb {
    position: absolute;
    top: 3px;
    bottom: 3px;
    left: 0;
    border-radius: var(--r-full);
    background: var(--surface);
    border: 1px solid var(--line);
    box-shadow: var(--shadow-sm);
    pointer-events: none;
    will-change: transform, width;
  }

  .seg-item {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 36px;
    padding: 0 12px;
    border-radius: var(--r-full);
    font-size: 12.5px;
    letter-spacing: 0.06em;
    color: var(--ink-3);
    white-space: nowrap;
    transition: color var(--dur-fast) var(--ease-move), transform 120ms var(--ease-move);
  }

  .seg-item:active {
    transform: scale(0.96);
  }

  .seg-item[data-state="active"] {
    color: var(--ink);
  }

  @media (hover: hover) and (pointer: fine) {
    .seg-item:hover {
      color: var(--ink);
    }
  }
</style>
