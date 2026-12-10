<script>
  import { onMount, tick } from "svelte";
  import Icon from "../../shared/ui/Icon.svelte";
  import BookShelf from "./BookShelf.svelte";
  import { createVelocityTracker, handleFocusTrap } from "../../shared/lib/spring.js";
  import { isReducedMotion } from "../../shared/lib/reduced-motion.js";
  import { classifyMove } from "../lib/water-geometry.js";

  let { books, openId, newIds, leiKey, onnavigate, onclose, returnFocus } = $props();

  let mounted = $state(false);
  let stateAttr = $state("closed");
  let dir = $state(0);
  let panelEl = $state(null);
  let bodyEl = $state(null);
  let closeTimer = null;
  let swipe = null;
  let swipeX = $state(0);
  let swiping = $state(false);

  const SWIPE_COMMIT_PX = 72;
  const SWIPE_FLICK = 480;
  const SWIPE_EDGE_PULL = 0.25;
  const swipeVelocity = createVelocityTracker(100, 3000);

  const index = $derived(books.findIndex((b) => b.id === openId));
  const book = $derived(index >= 0 ? books[index] : null);
  const prev = $derived(index > 0 ? books[index - 1] : null);
  const next = $derived(index >= 0 && index < books.length - 1 ? books[index + 1] : null);

  let shownBook = $state(null);

  $effect(() => {
    if (book) {
      clearTimeout(closeTimer);
      shownBook = book;
      if (!mounted) {
        mounted = true;
        document.documentElement.style.overflow = "hidden";
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            stateAttr = "open";
            panelEl?.focus({ preventScroll: true });
          })
        );
      }
    } else if (mounted) {
      stateAttr = "closed";
      clearTimeout(closeTimer);
      closeTimer = setTimeout(
        () => {
          mounted = false;
          shownBook = null;
          document.documentElement.style.overflow = "";
          returnFocus?.()?.focus?.({ preventScroll: true });
        },
        isReducedMotion() ? 20 : 220
      );
    }
  });

  async function go(target, step) {
    if (!target) return;
    dir = step;
    onnavigate(target.id);
    await tick();
    bodyEl?.scrollTo({ top: 0 });
  }

  function onSwipeDown(e) {
    if (e.pointerType === "mouse" || swipe) return;
    if (e.target.closest?.("input, textarea, select, button, a, [contenteditable]")) return;
    swipe = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, phase: "pending" };
  }

  function onSwipeMove(e) {
    if (!swipe || e.pointerId !== swipe.id) return;
    const dx = e.clientX - swipe.x0;
    if (swipe.phase === "pending") {
      const move = classifyMove(dx, e.clientY - swipe.y0, 8);
      if (move === "pending") return;
      if (move === "scroll") {
        swipe = null;
        return;
      }
      swipe.phase = "drag";
      swiping = true;
      swipeVelocity.reset();
    }
    swipe.dx = dx;
    swipeVelocity.push(dx, performance.now());
    const target = dx > 0 ? prev : next;
    swipeX = isReducedMotion() ? 0 : target ? dx : dx * SWIPE_EDGE_PULL;
  }

  function onSwipeEnd(e) {
    if (!swipe || e.pointerId !== swipe.id) return;
    const { dx, phase } = swipe;
    swipe = null;
    if (phase !== "drag") return;
    swiping = false;
    swipeX = 0;
    if (e.type === "pointercancel") return;
    const v = swipeVelocity.velocity();
    const step = dx < 0 ? 1 : -1;
    const target = step > 0 ? next : prev;
    const flick = Math.abs(v) > SWIPE_FLICK && Math.sign(v) === Math.sign(dx);
    if (target && (Math.abs(dx) > SWIPE_COMMIT_PX || flick)) go(target, step);
  }

  onMount(() => {
    const onKey = (e) => {
      if (!mounted || stateAttr !== "open") return;
      if (e.key === "Escape") {
        e.preventDefault();
        onclose();
        return;
      }
      if (e.target?.closest?.("input, textarea, [role='radiogroup']")) return;
      if (e.key === "ArrowLeft") go(prev, -1);
      else if (e.key === "ArrowRight") go(next, 1);
      else handleFocusTrap(panelEl, e);
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      clearTimeout(closeTimer);
      document.removeEventListener("keydown", onKey, true);
      document.documentElement.style.overflow = "";
    };
  });
</script>

{#if mounted && shownBook}
  {@const b = shownBook}
  <div
    class="reader-backdrop"
    data-state={stateAttr}
    role="presentation"
    onclick={(e) => {
      if (e.target === e.currentTarget) onclose();
    }}
  >
    <div
      bind:this={panelEl}
      class="reader lei-{leiKey[b.lei] || 'wen'}"
      data-state={stateAttr}
      role="dialog"
      aria-modal="true"
      aria-label={`《${b.ming}》`}
      tabindex="-1"
    >
      <div class="reader-bar">
        <span class="bar-lei">{b.lei}</span>
        <div class="bar-tools">
          <button type="button" class="tool pressable flip" aria-label="上一本" disabled={!prev} onclick={() => go(prev, -1)}>
            <Icon name="chevron-right" size={18} />
          </button>
          <button type="button" class="tool pressable" aria-label="下一本" disabled={!next} onclick={() => go(next, 1)}>
            <Icon name="chevron-right" size={18} />
          </button>
          <button type="button" class="tool pressable" aria-label="合上" onclick={onclose}>
            <Icon name="close" size={18} />
          </button>
        </div>
      </div>

      <div
        class="reader-body"
        bind:this={bodyEl}
        onpointerdown={onSwipeDown}
        onpointermove={onSwipeMove}
        onpointerup={onSwipeEnd}
        onpointercancel={onSwipeEnd}
      >
        <div class="swipe" class:is-swiping={swiping} style:transform={swipeX ? `translateX(${swipeX}px)` : null}>
          {#key b.id}
            <article class="reader-page" style={`--dir: ${dir}`}>
              <header class="book-head">
                <div class="head-text">
                  <h2 class="book-name serif">
                    《{b.ming}》
                    {#if newIds.has(b.id)}<span class="new-dot" aria-label="新上架"></span>{/if}
                  </h2>
                  <p class="book-by">{b.zuozhe} · {b.shidai}</p>
                  <p class="book-intro">{b.jieshao}</p>
                </div>
                <span class="head-slip serif" aria-hidden="true">{b.ming}</span>
              </header>

              {#if b.du.length}
                <section class="block">
                  <h3 class="block-name">读后</h3>
                  <div class="du">
                    {#each b.du as line}
                      <p>{line}</p>
                    {/each}
                  </div>
                </section>
              {/if}

              {#if b.hua}
                <section class="block">
                  <h3 class="block-name">站长的话</h3>
                  <p class="hua serif">{b.hua}</p>
                </section>
              {/if}

              {#if b.ping?.hua?.length}
                <section class="block">
                  <h3 class="block-name num">{b.ping.chu || "读者划线"}</h3>
                  <ol class="marks">
                    {#each b.ping.hua.slice(0, 3) as mark}
                      <li class="mark">
                        <p class="mark-text serif">{mark.t}</p>
                        <p class="mark-n num">{mark.n} 人划线</p>
                        {#if mark.xiang?.length}
                          <ul class="xiang">
                            {#each mark.xiang.slice(0, 2) as x}
                              <li>{x.t}</li>
                            {/each}
                          </ul>
                        {/if}
                      </li>
                    {/each}
                  </ol>
                </section>
              {/if}

              <BookShelf bookId={b.id} />
            </article>
          {/key}
        </div>
      </div>
    </div>
  </div>
{/if}

<style>
  .reader-backdrop {
    position: fixed;
    inset: 0;
    z-index: 900;
    display: flex;
    justify-content: flex-end;
    background: rgb(24 26 28 / 0.18);
    opacity: 0;
    transition: opacity var(--dur-move) var(--ease-move);
  }

  :global(:root[data-theme="dark"]) .reader-backdrop {
    background: rgb(0 0 0 / 0.45);
  }

  .reader-backdrop[data-state="open"] {
    opacity: 1;
  }

  .reader {
    position: relative;
    width: min(600px, 100%);
    height: 100%;
    display: flex;
    flex-direction: column;
    background: var(--bg);
    border-left: 1px solid var(--line);
    box-shadow: var(--shadow-lg);
    outline: none;
    transform: translateX(32px);
    opacity: 0;
    transition: transform var(--dur-exit) var(--ease-exit), opacity var(--dur-exit) var(--ease-exit);
  }

  .reader[data-state="open"] {
    transform: none;
    opacity: 1;
    transition: transform var(--dur-slow) var(--ease-enter), opacity var(--dur-move) var(--ease-enter);
  }

  .reader-bar {
    display: flex;
    align-items: center;
    gap: 14px;
    min-height: 60px;
    padding: 0 16px 0 32px;
    border-bottom: 1px solid var(--line);
  }

  .bar-lei {
    font-size: 12.5px;
    letter-spacing: 0.22em;
    color: var(--lei-color);
  }

  .bar-tools {
    margin-left: auto;
    display: flex;
    gap: 4px;
  }

  .tool {
    width: 44px;
    height: 44px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--r-full);
    color: var(--ink-2);
  }

  .tool:disabled {
    opacity: 0.3;
    cursor: default;
  }

  .flip :global(svg) {
    transform: scaleX(-1);
  }

  .reader-body {
    flex: 1;
    overflow-y: auto;
    overscroll-behavior: contain;
    touch-action: pan-y;
  }

  .swipe {
    transition: transform var(--dur-base) var(--ease-move);
  }

  .swipe.is-swiping {
    transition: none;
  }

  .reader-page {
    padding: 40px 32px 72px;
    display: flex;
    flex-direction: column;
    gap: 40px;
    animation: page-swap var(--dur-slow) var(--ease-enter) both;
  }

  @keyframes page-swap {
    from {
      opacity: 0;
      transform: translateX(calc(var(--dir) * 16px));
    }
    to {
      opacity: 1;
      transform: none;
    }
  }

  .book-head {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 28px;
    align-items: start;
  }

  .head-text {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .book-name {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    margin-left: -0.5em;
    font-size: clamp(26px, 3.4vw, 34px);
    font-weight: 500;
    letter-spacing: 0.08em;
    line-height: 1.3;
  }

  .book-by {
    font-size: 13.5px;
    color: var(--ink-3);
  }

  .book-intro {
    margin-top: 12px;
    font-size: 15.5px;
    line-height: 1.85;
    color: var(--ink-2);
  }

  .head-slip {
    writing-mode: vertical-rl;
    padding: 16px 9px;
    border: 1px solid var(--line-strong);
    border-top: 3px solid var(--lei-color);
    background: var(--surface);
    font-size: 20px;
    letter-spacing: 0.32em;
    line-height: 1;
  }

  .block {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding-top: 24px;
    border-top: 1px solid var(--line);
  }

  .block-name {
    font-size: 12.5px;
    font-weight: 400;
    letter-spacing: 0.22em;
    color: var(--lei-color);
  }

  .du {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding-left: 18px;
    border-left: 2px solid var(--lei-line);
  }

  .du p,
  .hua {
    font-size: 15.5px;
    line-height: 1.85;
  }

  .marks {
    display: flex;
    flex-direction: column;
    gap: 26px;
  }

  .mark {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .mark-text {
    font-size: 16px;
    line-height: 1.9;
    letter-spacing: 0.03em;
  }

  .mark-n {
    font-size: 12.5px;
    color: var(--ink-3);
  }

  .xiang {
    margin-top: 4px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .xiang li {
    padding: 8px 12px;
    border-radius: var(--r-xs);
    background: var(--surface-2);
    font-size: 13.5px;
    line-height: 1.7;
    color: var(--ink-2);
  }

  .new-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--accent);
  }

  .lei-yang {
    --lei-color: var(--accent-sky);
    --lei-line: color-mix(in srgb, var(--accent-sky) 35%, transparent);
  }

  .lei-wen {
    --lei-color: var(--accent-study);
    --lei-line: color-mix(in srgb, var(--accent-study) 35%, transparent);
  }

  .lei-xin {
    --lei-color: var(--wx-mu);
    --lei-line: color-mix(in srgb, var(--wx-mu) 35%, transparent);
  }

  @media (hover: hover) and (pointer: fine) {
    .tool:not(:disabled):hover {
      background: var(--surface-2);
      color: var(--ink);
    }
  }

  @media (max-width: 767px) {
    .reader-backdrop {
      align-items: flex-end;
    }
    .reader {
      width: 100%;
      height: 92svh;
      border-left: 0;
      border-top: 1px solid var(--line);
      border-radius: var(--r-lg) var(--r-lg) 0 0;
      transform: translateY(100%);
      opacity: 1;
    }
    .reader-bar {
      padding-left: 20px;
      padding-right: 8px;
    }
    .reader-page {
      padding: 28px 20px 56px;
      gap: 32px;
    }
    .head-slip {
      font-size: 17px;
      padding: 12px 7px;
    }
  }
</style>
