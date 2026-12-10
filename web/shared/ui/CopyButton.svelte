<script>
  import Icon from "./Icon.svelte";
  import { copyText } from "../lib/clipboard.js";

  let {
    text,
    label = "复制",
    copiedLabel = "已复制",
    prefix = "",
    valueText = "",
    announcement = "",
    ariaLabel = undefined,
    variant = "default",
    class: className = "",
  } = $props();

  let copied = $state(false);
  let timer = null;

  async function onCopy() {
    const ok = await copyText(text, announcement || `${copiedLabel} ${text}`);
    if (!ok) return;
    copied = true;
    clearTimeout(timer);
    timer = setTimeout(() => {
      copied = false;
    }, 2400);
  }
</script>

<button
  type="button"
  class={`ui-copy ui-copy-${variant} ${className}`}
  data-state={copied ? "copied" : "idle"}
  aria-label={ariaLabel || `${label} ${valueText || text}`}
  onclick={onCopy}
>
  {#if prefix}
    <span class="copy-prefix">{prefix}</span>
  {/if}
  {#if valueText}
    <span class="copy-val num">{valueText}</span>
  {/if}
  <span class="copy-status" class:has-sep={Boolean(prefix || valueText)}>
    <span class="icon-morph" aria-hidden="true">
      <span class="morph-layer is-idle" data-visible={!copied}>
        <Icon name="copy" size={15} />
      </span>
      <span class="morph-layer is-done" data-visible={copied}>
        <Icon name="check" size={15} />
      </span>
    </span>
    <span class="label-morph">
      <span class="label-measure" aria-hidden="true">{label.length >= copiedLabel.length ? label : copiedLabel}</span>
      <span class="label-layer" data-visible={!copied}>{label}</span>
      <span class="label-layer" data-visible={copied}>{copiedLabel}</span>
    </span>
  </span>
</button>

<style>
  .ui-copy {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    min-height: 44px;
    padding: 0 16px;
    border-radius: var(--r-full);
    border: 1px solid var(--line-strong);
    background: var(--surface);
    color: var(--ink);
    font-size: 14px;
    letter-spacing: 0.04em;
    white-space: nowrap;
    transition:
      transform 140ms var(--ease-move),
      border-color var(--dur-fast) var(--ease-move),
      background-color var(--dur-fast) var(--ease-move),
      color var(--dur-fast) var(--ease-move);
  }

  .ui-copy:active {
    transform: scale(0.97);
    transition-duration: 90ms;
  }

  .ui-copy-soft {
    background: var(--bg);
  }

  .ui-copy-solid {
    border-color: var(--ink);
    background: var(--ink);
    color: var(--bg);
  }

  .ui-copy-solid .copy-status {
    color: inherit;
  }

  .ui-copy[data-state="copied"] {
    border-color: var(--accent);
    background: var(--accent-soft);
    color: var(--accent);
  }

  @media (hover: hover) and (pointer: fine) {
    .ui-copy:hover {
      border-color: var(--ink-2);
      background: var(--surface-2);
    }

    .ui-copy-solid:hover {
      border-color: var(--ink-2);
      background: var(--ink-2);
    }

    .ui-copy[data-state="copied"]:hover {
      border-color: var(--accent);
      background: var(--accent-soft);
    }
  }

  .copy-prefix {
    font-size: 13px;
    color: var(--ink-3);
    transition: color var(--dur-fast) var(--ease-move);
  }

  .ui-copy[data-state="copied"] .copy-prefix {
    color: var(--accent);
  }

  .copy-val {
    letter-spacing: 0.02em;
  }

  .copy-status {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    color: var(--ink-2);
  }

  .copy-status.has-sep {
    padding-left: 10px;
    border-left: 1px solid var(--line);
  }

  .ui-copy[data-state="copied"] .copy-status {
    color: var(--accent);
    border-left-color: var(--accent-line);
  }

  .icon-morph {
    position: relative;
    width: 15px;
    height: 15px;
    display: inline-block;
  }

  .morph-layer {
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

  .morph-layer[data-visible="false"] {
    opacity: 0;
    transform: scale(0.55);
    filter: blur(2.5px);
    pointer-events: none;
  }

  .morph-layer[data-visible="true"] {
    opacity: 1;
    transform: scale(1);
    filter: blur(0);
  }

  .label-morph {
    position: relative;
    display: inline-grid;
    align-items: center;
  }

  .label-measure {
    visibility: hidden;
    grid-area: 1 / 1;
  }

  .label-layer {
    grid-area: 1 / 1;
    transition:
      opacity 180ms var(--ease-enter),
      transform 220ms var(--ease-enter),
      filter 180ms var(--ease-enter);
  }

  .label-layer[data-visible="false"] {
    opacity: 0;
    transform: translateY(3px);
    filter: blur(2px);
    pointer-events: none;
  }

  .label-layer[data-visible="true"] {
    opacity: 1;
    transform: translateY(0);
    filter: blur(0);
  }

  @media (prefers-reduced-motion: reduce) {
    .morph-layer,
    .label-layer {
      filter: none !important;
      transform: none !important;
    }
  }
</style>
