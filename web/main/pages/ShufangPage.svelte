<script>
  import { onMount } from "svelte";
  import PageShell from "../components/PageShell.svelte";
  import BookReader from "../components/BookReader.svelte";
  import SegmentedControl from "../../shared/ui/SegmentedControl.svelte";
  import Icon from "../../shared/ui/Icon.svelte";
  import { formatYmd } from "../lib/solar.js";

  let { data } = $props();

  const LEI_KEY = { 养生: "yang", 文史: "wen", 心理: "xin" };
  const books = data.books;
  const leis = [...new Set(books.map((b) => b.lei))];
  const deskBooks = books.filter((b) => b.tui);
  const groups = leis.map((lei) => ({ lei, key: LEI_KEY[lei] || "wen", books: books.filter((b) => b.lei === lei) }));
  const filterItems = [
    { value: "all", label: `全部 ${books.length}` },
    ...groups.map((g) => ({ value: g.lei, label: `${g.lei} ${g.books.length}` })),
  ];

  let filter = $state("all");
  let openId = $state(null);
  let newIds = $state(new Set());
  let pushedHash = false;
  let lastTrigger = null;

  const shownGroups = $derived(filter === "all" ? groups : groups.filter((g) => g.lei === filter));
  const readerOrder = $derived(shownGroups.flatMap((g) => g.books));

  function idFromHash() {
    const id = decodeURIComponent(location.hash.slice(1));
    return books.some((b) => b.id === id) ? id : null;
  }

  function openBook(id, trigger) {
    lastTrigger = trigger || null;
    if (!openId) {
      history.pushState({ shufangBook: id }, "", `#${id}`);
      pushedHash = true;
    } else {
      history.replaceState(history.state, "", `#${id}`);
    }
    openId = id;
  }

  function closeBook() {
    if (pushedHash) {
      pushedHash = false;
      history.back();
      return;
    }
    history.replaceState(null, "", location.pathname + location.search);
    openId = null;
  }

  onMount(() => {
    const today = formatYmd(new Date());
    try {
      const prev = localStorage.getItem("tingmoon:shufang");
      localStorage.setItem("tingmoon:shufang", today);
      if (/^\d{4}-\d{2}-\d{2}$/.test(prev || "")) newIds = new Set(books.filter((b) => b.ri > prev).map((b) => b.id));
    } catch {}

    openId = idFromHash();
    const onPop = () => {
      pushedHash = false;
      openId = idFromHash();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  });
</script>

<PageShell current="shufang" channel={data.channel}>
  <div class="page-wrap shufang">
    <header class="page-head">
      <h1 class="page-title">书房</h1>
    </header>

    <section class="axis axis-wide desk" aria-labelledby="desk-heading">
      <h2 id="desk-heading" class="axis-rail rail-title">案头</h2>
      <ul class="axis-main desk-row">
        {#each deskBooks as book}
          <li>
            <button type="button" class="desk-book pressable lei-{LEI_KEY[book.lei]}" onclick={(e) => openBook(book.id, e.currentTarget)}>
              <span class="cover" aria-hidden="true">
                <span class="slip serif">{book.ming}</span>
                <span class="cover-lei">{book.lei}</span>
              </span>
              <span class="desk-meta">
                <span class="desk-name serif">《{book.ming}》{#if newIds.has(book.id)}<span class="new-dot" aria-label="新上架"></span>{/if}</span>
                <span class="desk-by">{book.zuozhe} · {book.shidai}</span>
                <span class="desk-desc">{book.jieshao}</span>
              </span>
            </button>
          </li>
        {/each}
      </ul>
    </section>

    <section class="shelf" aria-labelledby="shelf-heading">
      <div class="axis axis-wide shelf-bar">
        <h2 id="shelf-heading" class="axis-rail rail-title">书架</h2>
        <div class="axis-main">
          <SegmentedControl items={filterItems} value={filter} label="按类别看" onchange={(v) => (filter = v)} />
        </div>
      </div>

      {#each shownGroups as group (group.lei)}
        <div class="axis axis-wide shelf-group lei-{group.key}">
          <h3 class="axis-rail rail-title group-name">
            <span>{group.lei}</span>
            <span class="group-count num">{group.books.length}</span>
          </h3>
          <ul class="axis-main group-books">
            {#each group.books as book (book.id)}
              <li>
                <button type="button" class="book-row pressable" onclick={(e) => openBook(book.id, e.currentTarget)}>
                  <span class="spine" aria-hidden="true"></span>
                  <span class="row-main">
                    <span class="row-top">
                      <span class="row-name serif">《{book.ming}》</span>
                      {#if newIds.has(book.id)}<span class="new-dot" aria-label="新上架"></span>{/if}
                    </span>
                    <span class="row-by">{book.zuozhe} · {book.shidai}</span>
                    <span class="row-desc">{book.jieshao}</span>
                  </span>
                  <span class="row-go" aria-hidden="true"><Icon name="chevron-right" size={16} /></span>
                </button>
              </li>
            {/each}
          </ul>
        </div>
      {/each}
    </section>
  </div>
</PageShell>

<BookReader
  books={readerOrder.some((b) => b.id === openId) ? readerOrder : books}
  {openId}
  {newIds}
  leiKey={LEI_KEY}
  onnavigate={(id) => openBook(id)}
  onclose={closeBook}
  returnFocus={() => lastTrigger}
/>

<style>
  .shufang {
    padding-bottom: 104px;
  }

  .desk {
    padding: 48px 0 72px;
  }

  .desk-row {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 28px;
  }

  .desk-book {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 18px;
    text-align: left;
  }

  .desk-book:active:not(:disabled),
  .book-row:active:not(:disabled) {
    transform: scale(0.99);
  }

  .cover {
    position: relative;
    display: block;
    aspect-ratio: 16 / 10;
    min-height: 210px;
    border-radius: var(--r-xs);
    background:
      linear-gradient(90deg, var(--lei-soft) 0 14px, transparent 14px),
      var(--surface);
    border: 1px solid var(--line);
    box-shadow: var(--shadow-sm);
    transition: box-shadow var(--dur-move) var(--ease-move), border-color var(--dur-fast) var(--ease-move);
  }

  .cover::before {
    content: "";
    position: absolute;
    left: 14px;
    top: 0;
    bottom: 0;
    width: 1px;
    background: var(--lei-line);
  }

  .slip {
    position: absolute;
    top: 22px;
    right: 26px;
    writing-mode: vertical-rl;
    white-space: nowrap;
    padding: 14px 8px;
    border: 1px solid var(--line-strong);
    background: var(--bg);
    font-size: 19px;
    letter-spacing: 0.32em;
    line-height: 1;
    color: var(--ink);
  }

  .cover-lei {
    position: absolute;
    left: 32px;
    bottom: 18px;
    font-size: 12px;
    letter-spacing: 0.22em;
    color: var(--lei-color);
  }

  .desk-meta {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }

  .desk-name,
  .row-name {
    margin-left: -0.5em;
  }

  .desk-name {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 19px;
    font-weight: 500;
    letter-spacing: 0.08em;
  }

  .desk-by,
  .row-by {
    font-size: 13px;
    color: var(--ink-3);
  }

  .desk-desc {
    margin-top: 6px;
    font-size: 14px;
    line-height: 1.7;
    color: var(--ink-2);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .shelf {
    border-top: 1px solid var(--line);
  }

  .shelf-bar {
    align-items: center;
    padding: 40px 0 8px;
  }

  .shelf-group {
    padding: 36px 0;
    border-bottom: 1px solid var(--line);
  }

  .group-name {
    position: sticky;
    top: calc(var(--header-h) + 24px);
    display: flex;
    align-items: baseline;
    gap: 10px;
    color: var(--lei-color);
  }

  .group-count {
    font-family: var(--font-sans);
    font-size: 13px;
    letter-spacing: 0.06em;
    color: var(--ink-3);
  }

  .group-books {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: 32px;
  }

  .book-row {
    width: 100%;
    display: grid;
    grid-template-columns: 3px minmax(0, 1fr) auto;
    align-items: center;
    gap: 16px;
    min-height: 92px;
    padding: 14px 8px 14px 0;
    border-bottom: 1px solid var(--line-subtle);
    text-align: left;
  }

  .spine {
    width: 3px;
    height: 44px;
    border-radius: 2px;
    background: var(--lei-color);
    opacity: 0.7;
    transition: opacity var(--dur-fast) var(--ease-move);
  }

  .row-main {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .row-top {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .row-name {
    font-size: 17px;
    font-weight: 500;
    letter-spacing: 0.06em;
  }

  .row-desc {
    font-size: 13.5px;
    color: var(--ink-2);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .row-go {
    display: inline-flex;
    color: var(--ink-3);
    transition: color var(--dur-fast) var(--ease-move);
  }

  .new-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--accent);
    flex: none;
  }

  .lei-yang {
    --lei-color: var(--accent-sky);
    --lei-soft: var(--accent-sky-soft);
    --lei-line: color-mix(in srgb, var(--accent-sky) 30%, transparent);
  }

  .lei-wen {
    --lei-color: var(--accent-study);
    --lei-soft: var(--accent-study-soft);
    --lei-line: color-mix(in srgb, var(--accent-study) 30%, transparent);
  }

  .lei-xin {
    --lei-color: var(--wx-mu);
    --lei-soft: color-mix(in srgb, var(--wx-mu) 10%, transparent);
    --lei-line: color-mix(in srgb, var(--wx-mu) 30%, transparent);
  }

  @media (hover: hover) and (pointer: fine) {
    .desk-book:hover .cover {
      box-shadow: var(--shadow-md);
      border-color: var(--line-strong);
    }
    .book-row:hover .spine {
      opacity: 1;
    }
    .book-row:hover .row-go {
      color: var(--lei-color);
    }
  }

  @media (max-width: 960px) {
    .shelf-group {
      padding: 28px 0;
    }
    .group-name {
      position: static;
    }
  }

  @media (max-width: 767px) {
    .shufang {
      padding-bottom: 72px;
    }
    .desk {
      padding: 28px 0 48px;
    }
    .desk-row {
      display: flex;
      gap: 16px;
      margin: 0 -20px;
      padding: 0 20px 4px;
      overflow-x: auto;
      scroll-snap-type: x mandatory;
      scroll-padding: 0 20px;
    }
    .desk-row > li {
      flex: 0 0 72%;
      scroll-snap-align: start;
    }
    .group-books {
      grid-template-columns: minmax(0, 1fr);
    }
    .book-row {
      min-height: 80px;
    }
  }
</style>
