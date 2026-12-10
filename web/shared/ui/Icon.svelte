<script>
  import { ICONS, ICON_SECONDARY_OPACITY } from "./icons-data.js";

  let { name, size = 16, label = "", class: className = "" } = $props();

  const icon = $derived(ICONS[name]);
</script>

<svg
  class={`ui-icon ${className}`}
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  role={label ? "img" : undefined}
  aria-label={label || undefined}
  aria-hidden={label ? undefined : "true"}
>
  {#if icon?.s}
    <path
      d={icon.s}
      fill="currentColor"
      fill-opacity={ICON_SECONDARY_OPACITY}
      fill-rule="evenodd"
    />
  {/if}
  {#if icon?.p}
    <path d={icon.p} fill="currentColor" fill-rule="evenodd" />
  {/if}
</svg>

<style>
  .ui-icon {
    display: inline-block;
    flex: none;
    vertical-align: middle;
  }
</style>
