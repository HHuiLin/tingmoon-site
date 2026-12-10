<script>
  import Icon from "./Icon.svelte";

  let { title = "", open = $bindable(false), id = "", children } = $props();

  const panelId = $derived(id || `disc-${Math.random().toString(36).slice(2, 8)}`);
</script>

<div class="ui-disclosure" data-state={open ? "open" : "closed"}>
  <button
    type="button"
    class="disc-head"
    aria-expanded={open}
    aria-controls={panelId}
    onclick={() => (open = !open)}
  >
    <span class="disc-title">{title}</span>
    <span class="disc-chev" aria-hidden="true">
      <Icon name="chevron-down" size={16} />
    </span>
  </button>

  <div id={panelId} class="disc-grid" aria-hidden={!open}>
    <div class="disc-inner">
      <div class="disc-body">
        {@render children?.()}
      </div>
    </div>
  </div>
</div>

<style>
  .ui-disclosure {
    border-top: 1px solid var(--line);
    border-bottom: 1px solid var(--line);
  }

  .disc-head {
    width: 100%;
    min-height: 44px;
    padding: 10px 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    text-align: left;
    font-size: 14px;
    color: var(--ink-2);
    transition: color var(--dur-fast) var(--ease-move);
  }

  @media (hover: hover) and (pointer: fine) {
    .disc-head:hover {
      color: var(--ink);
    }
  }

  .disc-chev {
    display: inline-flex;
    color: var(--ink-3);
    transition: transform 240ms var(--ease-move);
  }

  .ui-disclosure[data-state="open"] .disc-chev {
    transform: rotate(180deg);
  }

  .disc-grid {
    display: grid;
    grid-template-rows: 0fr;
    opacity: 0;
    transition:
      grid-template-rows 260ms var(--ease-enter),
      opacity 200ms var(--ease-enter);
  }

  .ui-disclosure[data-state="open"] .disc-grid {
    grid-template-rows: 1fr;
    opacity: 1;
  }

  .disc-inner {
    overflow: hidden;
  }

  .disc-body {
    padding: 4px 0 16px;
  }
</style>
