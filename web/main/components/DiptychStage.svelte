<script>
  import { onMount } from "svelte";
  import Button from "../../shared/ui/Button.svelte";
  import Icon from "../../shared/ui/Icon.svelte";

  let { yiyangItem, deskBooks, totalBooks } = $props();

  let quoteEl = $state(null);
  let lineDrawn = $state(false);

  onMount(() => {
    if (!quoteEl || typeof IntersectionObserver === "undefined") {
      lineDrawn = true;
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          lineDrawn = true;
          io.disconnect();
        }
      },
      { threshold: 0.35 }
    );
    io.observe(quoteEl);
    return () => io.disconnect();
  });
</script>

<section id="yiyang-shufang" class="diptych-act" aria-label="颐养与书房">
  <div class="diptych-inner">
    <article class="panel-yiyang" aria-labelledby="yiyang-heading">
      <div class="panel-head">
        <span class="eyebrow sky">
          <Icon name="leaf-season" size={16} />
          <span>颐养 · {yiyangItem.term}当令</span>
        </span>
        <span class="layer-tag">{yiyangItem.layer} · {yiyangItem.category}</span>
      </div>

      <h2 id="yiyang-heading" class="yiyang-title serif">{yiyangItem.title}</h2>

      <figure class="quote-block" bind:this={quoteEl}>
        <blockquote class="quote-text serif">{yiyangItem.quote}</blockquote>
        <span class="quote-rule" class:is-drawn={lineDrawn} aria-hidden="true"></span>
        <figcaption class="quote-src">{yiyangItem.source}</figcaption>
      </figure>

      {#if yiyangItem.baihua}
        <p class="yiyang-plain">{yiyangItem.baihua}</p>
      {/if}

      <div class="panel-foot">
        <Button variant="sky" size="md" href="/yiyang#dangling-qu" navLabel="颐养">
          <span>读{yiyangItem.term}这一篇</span>
          <Icon name="arrow-right" size={15} />
        </Button>
      </div>
    </article>

    <article class="panel-shufang" aria-labelledby="shufang-heading">
      <div class="panel-head">
        <span class="eyebrow study">
          <Icon name="book-open" size={16} />
          <span>书房 · 案头</span>
        </span>
        <span class="layer-tag num">共 {totalBooks} 本</span>
      </div>

      <h2 id="shufang-heading" class="shufang-title serif">案头放着的三本书</h2>

      <ul class="desk-list">
        {#each deskBooks as book}
          <li class="desk-item">
            <a class="desk-link pressable" href={`/shufang#${book.id}`} data-nav-label={book.ming}>
              <span class="spine-bar" aria-hidden="true"></span>
              <span class="desk-body">
                <span class="desk-top">
                  <strong class="desk-name serif">《{book.ming}》</strong>
                  <span class="desk-cat">{book.lei}</span>
                </span>
                <span class="desk-author">{book.zuozhe} · {book.shidai}</span>
                <span class="desk-desc">{book.jieshao}</span>
              </span>
              <span class="desk-go" aria-hidden="true">
                <Icon name="arrow-right" size={15} />
              </span>
            </a>
          </li>
        {/each}
      </ul>

      <div class="panel-foot">
        <Button variant="study" size="md" href="/shufang" navLabel="书房">
          <span>逛书房，看全部 {totalBooks} 本</span>
          <Icon name="arrow-right" size={15} />
        </Button>
      </div>
    </article>
  </div>
</section>

<style>
  .diptych-act {
    position: relative;
    z-index: 2;
    padding: 96px 0;
    border-top: 1px solid var(--line);
  }

  .diptych-inner {
    max-width: var(--container-max);
    margin: 0 auto;
    padding: 0 28px;
    display: grid;
    grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
    gap: 56px;
    align-items: start;
  }

  .panel-yiyang {
    padding-right: 40px;
    border-right: 1px solid var(--line);
    display: flex;
    flex-direction: column;
    gap: 24px;
  }

  .panel-shufang {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .panel-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .eyebrow {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-size: 12.5px;
    letter-spacing: 0.22em;
  }

  .eyebrow.sky {
    color: var(--accent-sky);
  }

  .eyebrow.study {
    color: var(--accent-study);
  }

  .layer-tag {
    font-size: 12.5px;
    color: var(--ink-3);
    padding: 3px 10px;
    border-radius: var(--r-full);
    border: 1px solid var(--line);
    background: var(--surface);
  }

  .yiyang-title {
    font-size: clamp(24px, 3vw, 34px);
    font-weight: 500;
    letter-spacing: 0.08em;
    line-height: 1.35;
  }

  .quote-block {
    padding: 28px 26px;
    border-radius: var(--r-md);
    background: var(--surface);
    border: 1px solid var(--line);
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .quote-text {
    font-size: clamp(22px, 2.6vw, 30px);
    line-height: 1.55;
    letter-spacing: 0.1em;
    color: var(--ink);
  }

  .quote-rule {
    display: block;
    width: 100%;
    height: 1px;
    background: var(--accent-sky);
    opacity: 0.45;
    transform-origin: left center;
    transform: scaleX(0.18);
    transition: transform 720ms var(--ease-enter);
  }

  .quote-rule.is-drawn {
    transform: scaleX(1);
  }

  .quote-src {
    font-size: 13.5px;
    color: var(--ink-3);
    letter-spacing: 0.06em;
  }

  .yiyang-plain {
    font-size: 15.5px;
    line-height: 1.85;
    color: var(--ink-2);
    max-width: var(--reading-max);
  }

  .shufang-title {
    font-size: clamp(22px, 2.5vw, 28px);
    font-weight: 500;
    letter-spacing: 0.1em;
    line-height: 1.35;
  }

  .desk-list {
    display: flex;
    flex-direction: column;
    border-top: 1px solid var(--line);
  }

  .desk-item {
    border-bottom: 1px solid var(--line);
  }

  .desk-link {
    display: grid;
    grid-template-columns: 3px minmax(0, 1fr) auto;
    gap: 14px;
    align-items: start;
    padding: 16px 4px;
    min-height: 82px;
  }

  .spine-bar {
    width: 3px;
    height: 100%;
    min-height: 46px;
    border-radius: 2px;
    background: var(--accent-study);
    opacity: 0.55;
    transition: opacity var(--dur-fast) var(--ease-move);
  }

  .desk-body {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .desk-top {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
  }

  .desk-name {
    font-size: 17px;
    font-weight: 500;
    letter-spacing: 0.06em;
    color: var(--ink);
  }

  .desk-cat {
    font-size: 12px;
    color: var(--accent-study);
    flex: none;
  }

  .desk-author {
    font-size: 12.5px;
    color: var(--ink-3);
  }

  .desk-desc {
    font-size: 13.5px;
    line-height: 1.65;
    color: var(--ink-2);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .desk-go {
    display: inline-flex;
    color: var(--ink-3);
    padding-top: 4px;
    transition: transform var(--dur-fast) var(--ease-move), color var(--dur-fast) var(--ease-move);
  }

  @media (hover: hover) and (pointer: fine) {
    .desk-link:hover .spine-bar {
      opacity: 1;
    }
    .desk-link:hover .desk-go {
      color: var(--accent-study);
      transform: translateX(3px);
    }
  }

  .panel-foot {
    padding-top: 4px;
  }

  @media (max-width: 960px) {
    .diptych-inner {
      grid-template-columns: 1fr;
      gap: 48px;
    }

    .panel-yiyang {
      padding-right: 0;
      padding-bottom: 44px;
      border-right: 0;
      border-bottom: 1px solid var(--line);
    }
  }

  @media (max-width: 767px) {
    .diptych-act {
      padding: 60px 0;
    }

    .diptych-inner {
      padding: 0 18px;
      gap: 40px;
    }

    .quote-block {
      padding: 20px 18px;
    }
  }
</style>
