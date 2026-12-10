<script>
  let {
    href = undefined,
    type = "button",
    variant = "default",
    size = "md",
    disabled = false,
    pressed = undefined,
    active = false,
    download = undefined,
    target = undefined,
    rel = undefined,
    navLabel = undefined,
    ariaLabel = undefined,
    ariaExpanded = undefined,
    ariaControls = undefined,
    ariaHaspopup = undefined,
    el = $bindable(null),
    class: className = "",
    onclick = undefined,
    children,
  } = $props();

  const classes = $derived(`ui-btn ui-btn-${variant} ui-btn-${size} ${className}`);
</script>

{#if href}
  <a
    bind:this={el}
    {href}
    {download}
    {target}
    {rel}
    class={classes}
    data-state={active ? "active" : "idle"}
    data-nav-label={navLabel}
    aria-label={ariaLabel}
    {onclick}
  >
    {@render children?.()}
  </a>
{:else}
  <button
    bind:this={el}
    {type}
    {disabled}
    class={classes}
    data-state={pressed ? "on" : active ? "active" : "idle"}
    aria-label={ariaLabel}
    aria-pressed={pressed}
    aria-expanded={ariaExpanded}
    aria-controls={ariaControls}
    aria-haspopup={ariaHaspopup}
    {onclick}
  >
    {@render children?.()}
  </button>
{/if}

<style>
  .ui-btn {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    border-radius: var(--r-full);
    font-size: 14px;
    letter-spacing: 0.08em;
    white-space: nowrap;
    border: 1px solid transparent;
    cursor: pointer;
    user-select: none;
    transition:
      transform 140ms var(--ease-move),
      background-color var(--dur-fast) var(--ease-move),
      border-color var(--dur-fast) var(--ease-move),
      color var(--dur-fast) var(--ease-move),
      box-shadow var(--dur-fast) var(--ease-move);
  }

  .ui-btn:active:not(:disabled) {
    transform: scale(0.97);
    transition-duration: 90ms;
  }

  .ui-btn:disabled {
    opacity: 0.48;
    cursor: not-allowed;
  }

  .ui-btn-sm {
    min-height: 44px;
    padding: 0 14px;
    font-size: 13px;
  }

  .ui-btn-md {
    min-height: 44px;
    padding: 0 18px;
    font-size: 14px;
  }

  .ui-btn-lg {
    min-height: 48px;
    padding: 0 24px;
    font-size: 15px;
    letter-spacing: 0.1em;
  }

  .ui-btn-icon {
    width: 44px;
    height: 44px;
    padding: 0;
  }

  .ui-btn-default {
    background: var(--surface);
    border-color: var(--line-strong);
    color: var(--ink);
  }

  .ui-btn-outline {
    background: transparent;
    border-color: var(--line-strong);
    color: var(--ink);
  }

  .ui-btn-ghost {
    background: transparent;
    border-color: transparent;
    color: var(--ink-2);
  }

  .ui-btn-accent {
    background: var(--accent-soft);
    border-color: var(--accent-line);
    color: var(--accent);
  }

  .ui-btn-sky {
    background: var(--accent-sky-soft);
    border-color: color-mix(in srgb, var(--accent-sky) 36%, transparent);
    color: var(--accent-sky);
  }

  .ui-btn-study {
    background: var(--accent-study-soft);
    border-color: color-mix(in srgb, var(--accent-study) 36%, transparent);
    color: var(--accent-study);
  }

  @media (hover: hover) and (pointer: fine) {
    .ui-btn-default:hover:not(:disabled),
    .ui-btn-outline:hover:not(:disabled) {
      border-color: var(--ink-2);
      background: var(--surface-2);
    }

    .ui-btn-ghost:hover:not(:disabled) {
      color: var(--ink);
      background: var(--surface-2);
    }

    .ui-btn-accent:hover:not(:disabled) {
      border-color: var(--accent);
      background: var(--accent);
      color: #FFFFFF;
    }

    .ui-btn-sky:hover:not(:disabled) {
      border-color: var(--accent-sky);
    }

    .ui-btn-study:hover:not(:disabled) {
      border-color: var(--accent-study);
    }
  }
</style>
