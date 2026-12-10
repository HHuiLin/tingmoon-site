<script>
  import { onMount } from "svelte";
  import PageShell from "../components/PageShell.svelte";
  import Button from "../../shared/ui/Button.svelte";
  import Icon from "../../shared/ui/Icon.svelte";
  import { getBaziOrigin } from "../../shared/lib/env.js";

  let { data } = $props();

  let baziUrl = $state("https://bazi.linyii.xin/");

  onMount(() => {
    baziUrl = `${getBaziOrigin()}/`;
  });
</script>

<PageShell channel={data.channel}>
  <div class="page-wrap lost">
    <div class="pond" aria-hidden="true">
      <span class="ring"></span>
      <span class="ring"></span>
      <span class="ring"></span>
      <span class="stone"></span>
    </div>

    <h1 class="lost-title serif">没有这一页</h1>

    <Button variant="accent" size="lg" href="/" navLabel="首页">
      <span>回首页</span>
      <Icon name="arrow-right" size={16} />
    </Button>

    <nav class="lost-links" aria-label="其他去处">
      <a href={baziUrl} data-nav-label="白话命书">白话命书</a>
      <a href="/shufang" data-nav-label="书房">书房</a>
      <a href="/yiyang" data-nav-label="颐养">颐养</a>
    </nav>
  </div>
</PageShell>

<style>
  .lost {
    min-height: calc(100svh - var(--header-h));
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 20px;
    padding-top: 48px;
    padding-bottom: 96px;
    text-align: center;
  }

  .pond {
    position: relative;
    width: 220px;
    height: 88px;
    margin-bottom: 12px;
  }

  .ring {
    position: absolute;
    inset: 0;
    border: 1px solid var(--accent-sky);
    border-radius: 50%;
    opacity: 0;
    animation: ripple 5.4s var(--ease-move) infinite;
  }

  .ring:nth-child(2) {
    animation-delay: 1.8s;
  }

  .ring:nth-child(3) {
    animation-delay: 3.6s;
  }

  @keyframes ripple {
    0% {
      transform: scale(0.08);
      opacity: 0.7;
    }
    100% {
      transform: scale(1);
      opacity: 0;
    }
  }

  .stone {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 8px;
    height: 4px;
    border-radius: 50%;
    background: var(--accent-sky);
    transform: translate(-50%, -50%);
  }

  .lost-title {
    font-size: clamp(32px, 4vw, 44px);
    font-weight: 500;
    letter-spacing: 0.2em;
    margin-right: -0.2em;
    margin-bottom: 16px;
  }

  .lost-links {
    display: flex;
    gap: 8px;
    margin-top: 4px;
  }

  .lost-links a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 0 14px;
    font-size: 14px;
    letter-spacing: 0.1em;
    color: var(--ink-2);
    transition: color var(--dur-fast) var(--ease-move);
  }

  @media (hover: hover) and (pointer: fine) {
    .lost-links a:hover {
      color: var(--ink);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .ring {
      animation: none;
      opacity: 0.4;
    }
    .ring:nth-child(1) {
      transform: scale(0.35);
    }
    .ring:nth-child(2) {
      transform: scale(0.65);
    }
    .ring:nth-child(3) {
      transform: scale(1);
    }
  }
</style>
