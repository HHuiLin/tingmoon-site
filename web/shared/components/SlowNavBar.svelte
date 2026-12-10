<script>
  import { onMount } from "svelte";
  import { createSlowNavGuard } from "../lib/nav-guard.js";
  import Button from "../ui/Button.svelte";

  let nav = $state({ phase: "idle", href: "", label: "" });
  let guard = null;

  onMount(() => {
    guard = createSlowNavGuard((next) => {
      nav = next;
    });
    return guard.attach();
  });
</script>

{#if nav.phase === "pending" || nav.phase === "slow" || nav.phase === "stuck"}
  <div class="nav-progress" aria-hidden="true">
    <span class="nav-progress-bar"></span>
  </div>
{/if}

{#if nav.phase === "slow" || nav.phase === "stuck"}
  <aside
    class="slow-banner"
    role={nav.phase === "stuck" ? "alert" : "status"}
    aria-live={nav.phase === "stuck" ? "assertive" : "polite"}
  >
    <div class="slow-inner">
      <p class="slow-text">
        {#if nav.phase === "slow"}
          网络连接较慢，正在打开「{nav.label}」……
        {:else}
          等待时间较长，「{nav.label}」暂时没有响应。
        {/if}
      </p>
      {#if nav.phase === "stuck"}
        <div class="slow-actions">
          <Button variant="accent" size="sm" onclick={() => guard?.retry()}>
            再试一次
          </Button>
          <Button variant="default" size="sm" onclick={() => guard?.stay()}>
            留在这里
          </Button>
        </div>
      {/if}
    </div>
  </aside>
{/if}

<style>
  .nav-progress {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    height: 2px;
    z-index: 1600;
    pointer-events: none;
    overflow: hidden;
  }

  .nav-progress-bar {
    display: block;
    width: 45%;
    height: 100%;
    background: var(--accent);
    animation: slow-glide 1.4s var(--ease-move) infinite;
  }

  @keyframes slow-glide {
    0% {
      transform: translateX(-110%);
    }
    100% {
      transform: translateX(310%);
    }
  }

  .slow-banner {
    position: fixed;
    left: 16px;
    right: 16px;
    top: calc(var(--header-h) + 10px);
    z-index: 1500;
    display: flex;
    justify-content: center;
    pointer-events: none;
  }

  .slow-inner {
    pointer-events: auto;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px 18px;
    max-width: 560px;
    width: 100%;
    padding: 12px 16px;
    background: var(--surface);
    color: var(--ink);
    border: 1px solid var(--line-strong);
    border-radius: var(--r-md);
    box-shadow: var(--shadow-md);
    animation: banner-in var(--dur-enter) var(--ease-enter);
  }

  @keyframes banner-in {
    from {
      opacity: 0;
      transform: translateY(-8px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .slow-text {
    font-size: 14px;
    color: var(--ink-2);
  }

  .slow-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }
</style>
