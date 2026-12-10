<script>
  import { onMount } from "svelte";
  import SiteHeader from "../../shared/components/SiteHeader.svelte";
  import SiteFooter from "../../shared/components/SiteFooter.svelte";
  import SlowNavBar from "../../shared/components/SlowNavBar.svelte";
  import LiveAnnouncer from "../../shared/components/LiveAnnouncer.svelte";
  import { installCopyGuard } from "../../shared/lib/copy-guard.js";

  let { current = "", channel = [], children } = $props();

  onMount(() => installCopyGuard());
</script>

<a class="skip-link" href="#main-content">跳到主要内容</a>
<LiveAnnouncer />
<SlowNavBar />

<div class="page-shell">
  <SiteHeader {current} />
  <main id="main-content" class="page-main">
    {@render children?.()}
  </main>
  <SiteFooter {channel} />
</div>

<style>
  .page-shell {
    min-height: 100svh;
    display: flex;
    flex-direction: column;
  }

  .page-main {
    flex: 1;
  }

  :global(.page-wrap) {
    max-width: var(--container-max);
    margin: 0 auto;
    padding: 0 28px;
  }

  :global(.page-head) {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
    padding-top: 56px;
    padding-bottom: 28px;
    border-bottom: 1px solid var(--line);
  }

  :global(.page-title) {
    font-family: var(--font-serif);
    font-size: clamp(40px, 5vw, 60px);
    font-weight: 500;
    letter-spacing: 0.26em;
    line-height: 1.1;
  }

  :global(.axis) {
    --axis-w: var(--reading-max);
    --rail-w: 200px;
    display: grid;
    grid-template-columns: minmax(var(--rail-w), 1fr) minmax(0, var(--axis-w)) minmax(0, 1fr);
    column-gap: 40px;
    align-items: start;
  }

  :global(.axis-wide) {
    --axis-w: 780px;
    --rail-w: 120px;
  }

  :global(.axis-rail) {
    grid-column: 1;
    min-width: 0;
  }

  :global(.axis-main) {
    grid-column: 2;
    min-width: 0;
  }

  :global(.rail-title) {
    font-family: var(--font-serif);
    font-size: 22px;
    font-weight: 500;
    letter-spacing: 0.2em;
    line-height: 1.4;
  }

  @media (max-width: 960px) {
    :global(.axis) {
      grid-template-columns: minmax(0, 1fr);
      row-gap: 20px;
    }
    :global(.axis-rail),
    :global(.axis-main) {
      grid-column: 1;
    }
  }

  @media (max-width: 767px) {
    :global(.page-wrap) {
      padding: 0 20px;
    }
    :global(.page-head) {
      padding-top: 32px;
      padding-bottom: 20px;
    }
  }
</style>
