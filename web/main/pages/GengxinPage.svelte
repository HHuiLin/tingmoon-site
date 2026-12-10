<script>
  import PageShell from "../components/PageShell.svelte";
  import { groupByDay } from "../lib/gengxin.js";

  let { data } = $props();

  const days = groupByDay(data.items);
</script>

<PageShell channel={data.channel}>
  <div class="page-wrap gengxin">
    <header class="page-head">
      <h1 class="page-title">更新</h1>
      <a class="rss" href="/gengxin.xml">RSS 订阅</a>
    </header>

    {#each days as day (day.ri)}
      <section class="axis day" aria-labelledby={`d-${day.ri}`}>
        <h2 class="axis-rail day-date num" id={`d-${day.ri}`}>{day.text}</h2>
        <ol class="axis-main entries">
          {#each day.items as item (item.id)}
            <li class="entry" id={item.id}>
              <h3 class="entry-title serif">
                {#if item.dizhi}
                  <a href={item.dizhi}>{item.ti}</a>
                {:else}
                  {item.ti}
                {/if}
              </h3>
              <p class="entry-wen">{item.wen}</p>
              <p class="entry-biao">{item.biao.join(" · ")}</p>
            </li>
          {/each}
        </ol>
      </section>
    {/each}
  </div>
</PageShell>

<style>
  .gengxin {
    padding-bottom: 96px;
  }

  .rss {
    display: inline-flex;
    align-items: center;
    min-height: 40px;
    font-size: 14px;
    color: var(--ink-3);
    text-decoration: underline;
    text-decoration-color: var(--line);
    text-underline-offset: 4px;
    transition: color var(--dur-fast) var(--ease-move), text-decoration-color var(--dur-fast) var(--ease-move);
  }

  .day {
    padding: 40px 0;
    border-bottom: 1px solid var(--line-subtle);
  }

  .day-date {
    position: sticky;
    top: calc(var(--header-h) + 24px);
    font-size: 14px;
    font-weight: 400;
    line-height: 1.9;
    color: var(--ink-3);
  }

  .entries {
    display: flex;
    flex-direction: column;
    gap: 32px;
  }

  .entry {
    scroll-margin-top: calc(var(--header-h) + 24px);
  }

  .entry-title {
    font-size: 20px;
    font-weight: 500;
    line-height: 1.5;
    letter-spacing: 0.04em;
  }

  .entry-title a {
    color: var(--ink);
    text-decoration: underline;
    text-decoration-color: var(--accent-line);
    text-underline-offset: 5px;
  }

  .entry-wen {
    margin-top: 8px;
    font-size: 15.5px;
    line-height: 1.9;
    color: var(--ink-2);
  }

  .entry-biao {
    margin-top: 8px;
    font-size: 13px;
    color: var(--ink-3);
  }

  @media (hover: hover) and (pointer: fine) {
    .rss:hover {
      color: var(--ink);
      text-decoration-color: var(--ink-3);
    }
    .entry-title a:hover {
      text-decoration-color: var(--accent);
    }
  }

  @media (max-width: 960px) {
    .day {
      padding: 32px 0;
    }
    .day-date {
      position: static;
    }
  }

  @media (max-width: 767px) {
    .gengxin {
      padding-bottom: 72px;
    }
  }
</style>
