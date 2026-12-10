<script>
  import { onMount } from "svelte";
  import { THEME_MODES, THEME_LABELS, readStoredTheme, setThemeMode, watchSkyTheme } from "../lib/theme.js";
  import { announce } from "../lib/clipboard.js";
  import SegmentedControl from "../ui/SegmentedControl.svelte";
  import Icon from "../ui/Icon.svelte";

  let mode = $state("sky");

  const ITEMS = [
    { value: "sky", label: "天色", icon: "theme-sky" },
    { value: "light", label: "浅色", icon: "theme-sun" },
    { value: "dark", label: "深色", icon: "theme-night" },
  ];

  const activeIndex = $derived(Math.max(0, THEME_MODES.indexOf(mode)));
  const nextMode = $derived(THEME_MODES[(activeIndex + 1) % THEME_MODES.length]);

  onMount(() => {
    mode = readStoredTheme();
    const stopWatch = watchSkyTheme();
    const onSync = (e) => {
      if (e.detail?.mode) mode = e.detail.mode;
    };
    window.addEventListener("tm-theme-change", onSync);
    return () => {
      stopWatch();
      window.removeEventListener("tm-theme-change", onSync);
    };
  });

  function choose(next) {
    mode = next;
    setThemeMode(next);
    announce(`主题已切换为${THEME_LABELS[next]}`);
  }

  function cycle() {
    choose(nextMode);
  }
</script>

<div class="theme-desktop">
  <SegmentedControl items={ITEMS} value={mode} label="界面主题" onchange={choose} />
</div>

<button
  type="button"
  class="theme-cycle"
  aria-label={`当前主题：${THEME_LABELS[mode]}，点按切换为${THEME_LABELS[nextMode]}`}
  onclick={cycle}
>
  <span class="cycle-stack" aria-hidden="true">
    {#each ITEMS as item}
      <span class="cycle-layer" data-visible={mode === item.value}>
        <Icon name={item.icon} size={17} />
      </span>
    {/each}
  </span>
</button>

<style>
  .theme-desktop {
    display: inline-flex;
  }

  .theme-cycle {
    display: none;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    border-radius: var(--r-full);
    color: var(--ink-2);
    transition: background-color var(--dur-fast) var(--ease-move), color var(--dur-fast) var(--ease-move), transform 120ms var(--ease-move);
  }

  .theme-cycle:active {
    transform: scale(0.94);
  }

  @media (hover: hover) and (pointer: fine) {
    .theme-cycle:hover {
      color: var(--ink);
      background: var(--surface-2);
    }
  }

  .cycle-stack {
    position: relative;
    width: 18px;
    height: 18px;
    display: inline-block;
  }

  .cycle-layer {
    position: absolute;
    inset: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    transition:
      opacity 200ms var(--ease-enter),
      transform 240ms var(--ease-enter),
      filter 200ms var(--ease-enter);
  }

  .cycle-layer[data-visible="false"] {
    opacity: 0;
    transform: scale(0.55) rotate(-18deg);
    filter: blur(2.5px);
    pointer-events: none;
  }

  .cycle-layer[data-visible="true"] {
    opacity: 1;
    transform: scale(1) rotate(0deg);
    filter: blur(0);
  }

  @media (prefers-reduced-motion: reduce) {
    .cycle-layer {
      filter: none !important;
      transform: none !important;
    }
  }

  @media (max-width: 960px) {
    .theme-desktop {
      display: none;
    }

    .theme-cycle {
      display: inline-flex;
    }
  }
</style>
