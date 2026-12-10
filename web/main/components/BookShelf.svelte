<script>
  import { onMount, tick } from "svelte";
  import Button from "../../shared/ui/Button.svelte";
  import SegmentedControl from "../../shared/ui/SegmentedControl.svelte";
  import { shelfCall, listShelf, accountOpen, login, charCount, ago, NOTE_MAX, COMMENT_MAX } from "../lib/shelf.js";

  let { bookId } = $props();

  let data = $state(null);
  let failed = $state(false);
  let open = $state(true);
  let sort = $state("hot");
  let replyTo = $state(null);
  let drafts = $state({ note: "", comment: "", reply: "" });
  let errors = $state({ note: "", comment: "", reply: "" });
  let held = $state({ note: false, comment: false });
  let busy = $state("");
  let sure = $state("");
  let reported = $state(new Set());
  let rootEl = $state(null);
  let seq = 0;
  let sureTimer = null;

  const me = $derived(data?.me ?? null);
  const notes = $derived(data?.notes ?? []);
  const tops = $derived(data?.comments ?? []);
  const talkCount = $derived(tops.reduce((n, c) => n + 1 + c.replies.length, 0));
  const hasMine = $derived(notes.some((n) => n.mine));
  const canWrite = $derived(Boolean(me && !me.banned));

  async function load() {
    const mine = ++seq;
    try {
      const json = await listShelf(bookId, sort);
      if (mine !== seq) return;
      data = json;
      failed = false;
    } catch {
      if (mine !== seq) return;
      failed = true;
    }
  }

  async function focusEditor(kind) {
    await tick();
    rootEl?.querySelector(`[data-editor="${kind}"] textarea`)?.focus({ preventScroll: true });
  }

  async function act(key, fn, kind) {
    if (busy) return;
    busy = key;
    if (kind) errors[kind] = "";
    try {
      await fn();
    } catch (e) {
      if (kind) errors[kind] = e.message;
      if (e.status === 401) login("登录后才能这样做");
    } finally {
      busy = "";
    }
  }

  function needUser() {
    if (me) return false;
    login("登录后才能这样做");
    return true;
  }

  function confirmTwice(key, run) {
    clearTimeout(sureTimer);
    if (sure === key) {
      sure = "";
      run();
      return;
    }
    sure = key;
    sureTimer = setTimeout(() => (sure = ""), 3000);
  }

  function setSort(value) {
    sort = value;
    load();
  }

  function markRead(on) {
    if (needUser()) return;
    act(on ? "read" : "unread", async () => {
      await shelfCall("read", on ? { book: bookId } : { book: bookId, on: false });
      await load();
      if (on) focusEditor("note");
    }, "note");
  }

  function send(kind) {
    if (needUser()) return;
    act(`send:${kind}`, async () => {
      const body = { book: bookId, body: drafts[kind] };
      if (kind === "reply") body.parent = replyTo;
      const r = await shelfCall(kind === "note" ? "note" : "comment", body);
      drafts[kind] = "";
      if (kind === "reply") replyTo = null;
      held[kind === "note" ? "note" : "comment"] = Boolean(r.review);
      await load();
    }, kind);
  }

  function toggleReply(id) {
    if (needUser()) return;
    replyTo = replyTo === id ? null : id;
    drafts.reply = "";
    errors.reply = "";
    if (replyTo) focusEditor("reply");
  }

  function like(target) {
    if (needUser()) return;
    act(`like:${target}`, async () => {
      const r = await shelfCall("like", { target });
      const [kind, id] = [target[0], target.slice(2)];
      const pool = kind === "n" ? notes : tops.flatMap((c) => [c, ...c.replies]);
      const item = pool.find((x) => x.id === id);
      if (item) Object.assign(item, { liked: r.liked, likes: r.likes });
    });
  }

  function remove(target) {
    confirmTwice(`del:${target}`, () =>
      act(`del:${target}`, async () => {
        await shelfCall(target[0] === "n" ? "note-del" : "comment-del", { id: target.slice(2) });
        await load();
      })
    );
  }

  function report(target) {
    if (needUser()) return;
    confirmTwice(`report:${target}`, () =>
      act(`report:${target}`, async () => {
        await shelfCall("report", { target });
        reported = new Set([...reported, target]);
      })
    );
  }

  onMount(() => {
    open = accountOpen();
    load();
    const onAccount = (e) => {
      open = accountOpen();
      if (["login", "logout", "ready"].includes(e.detail?.type)) load();
    };
    window.addEventListener("tm-id", onAccount);
    return () => {
      seq++;
      clearTimeout(sureTimer);
      window.removeEventListener("tm-id", onAccount);
    };
  });
</script>

{#snippet editor(kind, placeholder, label, max)}
  <div class="editor" data-editor={kind}>
    <textarea
      bind:value={drafts[kind]}
      maxlength={max}
      rows={kind === "note" ? 3 : 2}
      {placeholder}
      aria-label={label}
    ></textarea>
    <div class="editor-row">
      <span class="editor-err" role="alert">{errors[kind]}</span>
      <span class="editor-n num">{charCount(drafts[kind])}/{max}</span>
      <Button variant="study" size="sm" disabled={busy === `send:${kind}`} onclick={() => send(kind)}>
        {kind === "note" ? "留下" : "发出"}
      </Button>
    </div>
  </div>
{/snippet}

{#snippet meta(item, kind)}
  {@const target = `${kind}:${item.id}`}
  <div class="meta">
    <span class="who">
      {item.nick}{#if item.author}<span class="author">作者</span>{/if}
      <span class="when">{item.review ? "审核中，通过后别人才看得到" : ago(item.at)}</span>
    </span>
    {#if !item.review}
      <span class="acts">
        {#if item.mine}
          {#if item.likes}<span class="act-static num">同感 {item.likes}</span>{/if}
        {:else}
          <button type="button" class="act num" class:is-on={item.liked} aria-pressed={item.liked} disabled={busy === `like:${target}`} onclick={() => like(target)}>
            同感{item.likes ? ` ${item.likes}` : ""}
          </button>
        {/if}
        {#if kind === "c" && !item.parent && canWrite}
          <button type="button" class="act" aria-expanded={replyTo === item.id} onclick={() => toggleReply(item.id)}>回复</button>
        {/if}
        {#if item.mine}
          <button type="button" class="act" class:is-sure={sure === `del:${target}`} onclick={() => remove(target)}>
            {sure === `del:${target}` ? "再点一下删除" : "删除"}
          </button>
        {:else if reported.has(target)}
          <span class="act-static">已举报</span>
        {:else}
          <button type="button" class="act" class:is-sure={sure === `report:${target}`} onclick={() => report(target)}>
            {sure === `report:${target}` ? "再点一下举报" : "举报"}
          </button>
        {/if}
      </span>
    {:else if item.mine}
      <span class="acts">
        <button type="button" class="act" class:is-sure={sure === `del:${target}`} onclick={() => remove(target)}>
          {sure === `del:${target}` ? "再点一下删除" : "删除"}
        </button>
      </span>
    {/if}
  </div>
{/snippet}

{#if open && (data || failed)}
  <div class="shelf" bind:this={rootEl}>
    {#if data}
      <section class="block">
        <div class="block-bar">
          <h3 class="block-name">读者读后</h3>
          {#if data.readers}<span class="block-count num">{data.readers} 人读过</span>{/if}
        </div>

        {#each notes as n (n.id)}
          <figure class="note">
            <blockquote>{n.body}</blockquote>
            {@render meta(n, "n")}
          </figure>
        {/each}

        {#if held.note}
          <p class="hint" role="status">收到了。机器拿不准，等我看一眼再上架。</p>
        {/if}

        {#if canWrite && !hasMine}
          {#if !me.read}
            <div class="row">
              <Button variant="outline" size="sm" disabled={busy === "read"} onclick={() => markRead(true)}>我读过这本</Button>
            </div>
          {:else}
            {@render editor("note", `读过之后，留一句你的感悟（6～${NOTE_MAX} 字）`, "读后感", NOTE_MAX)}
            <div class="row">
              <button type="button" class="act" disabled={busy === "unread"} onclick={() => markRead(false)}>取消读过</button>
            </div>
          {/if}
        {/if}
      </section>
    {/if}

    <section class="block">
      <div class="block-bar">
        <h3 class="block-name">讨论<span class="num">{talkCount ? ` · ${talkCount}` : ""}</span></h3>
        {#if tops.length > 1}
          <SegmentedControl
            items={[
              { value: "hot", label: "最热" },
              { value: "new", label: "最新" },
            ]}
            value={sort}
            label="讨论排序"
            onchange={setSort}
          />
        {/if}
      </div>

      {#if !data}
        <div class="row">
          <p class="hint">读后感和讨论暂时没连上。</p>
          <Button variant="ghost" size="sm" onclick={load}>重试</Button>
        </div>
      {:else}
        {#if !me}
          <div class="gate">
            <p>登录后能标记读过、写读后感和发言，一个账号全站通用。</p>
            <Button variant="study" size="md" onclick={() => login("登录后就能在书房留言")}>登录</Button>
          </div>
        {:else if me.banned}
          <p class="hint">这个账号暂时不能在书房发言。</p>
        {:else}
          {@render editor("comment", "聊聊你读到的……", "发言", COMMENT_MAX)}
          {#if held.comment}
            <p class="hint" role="status">收到了。机器拿不准，等我看一眼再上架。</p>
          {/if}
        {/if}

        {#each tops as c (c.id)}
          <div class="comment">
            {@render meta(c, "c")}
            <p class="body">{c.body}</p>
            {#if replyTo === c.id && canWrite}
              {@render editor("reply", `回复 ${c.nick}`, "回复", COMMENT_MAX)}
            {/if}
            {#each c.replies as r (r.id)}
              <div class="reply">
                {@render meta(r, "c")}
                <p class="body">{r.body}</p>
              </div>
            {/each}
          </div>
        {:else}
          <p class="hint">还没有人发言。</p>
        {/each}
      {/if}
    </section>
  </div>
{/if}

<style>
  .shelf {
    display: flex;
    flex-direction: column;
    gap: 40px;
  }

  .block {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding-top: 24px;
    border-top: 1px solid var(--line);
  }

  .block-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 44px;
    margin-top: -10px;
  }

  .block-name {
    font-size: 12.5px;
    font-weight: 400;
    letter-spacing: 0.22em;
    color: var(--lei-color);
  }

  .block-count {
    font-size: 12.5px;
    color: var(--ink-3);
  }

  .note {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-left: 18px;
    border-left: 2px solid var(--lei-line);
  }

  .note blockquote,
  .body {
    font-size: 15px;
    line-height: 1.85;
    overflow-wrap: anywhere;
  }

  .comment {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-bottom: 16px;
    border-bottom: 1px solid var(--line);
  }

  .reply {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-left: 18px;
    padding: 10px 0 0 14px;
    border-left: 1px solid var(--line-strong);
  }

  .meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 4px 12px;
    font-size: 12.5px;
    color: var(--ink-3);
  }

  .who {
    display: inline-flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 8px;
    color: var(--ink-2);
  }

  .author {
    margin-left: 6px;
    padding: 0 6px;
    border: 1px solid var(--accent-line);
    border-radius: var(--r-xs);
    color: var(--accent);
    font-size: 11px;
    letter-spacing: 0.1em;
  }

  .when {
    color: var(--ink-3);
  }

  .acts {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    margin-right: -10px;
  }

  .act,
  .act-static {
    display: inline-flex;
    align-items: center;
    min-height: 36px;
    padding: 0 10px;
    font-size: 12.5px;
    color: var(--ink-3);
    white-space: nowrap;
  }

  .act {
    border-radius: var(--r-full);
  }

  .act.is-on {
    color: var(--accent);
  }

  .act.is-sure {
    color: var(--accent);
  }

  .act:disabled {
    opacity: 0.5;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .row > .act {
    margin-left: -10px;
  }

  .hint {
    font-size: 14px;
    color: var(--ink-2);
  }

  .gate {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 16px;
    padding: 24px;
    border: 1px dashed var(--line-strong);
    border-radius: var(--r-xs);
  }

  .gate p {
    font-size: 14.5px;
    color: var(--ink-2);
  }

  .editor {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .editor textarea {
    width: 100%;
    padding: 12px 14px;
    border: 1px solid var(--line-strong);
    border-radius: var(--r-xs);
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    font-size: 15px;
    line-height: 1.75;
    resize: vertical;
  }

  .editor textarea:focus-visible {
    outline: 2px solid var(--lei-line);
    outline-offset: 1px;
    border-color: var(--lei-color);
  }

  .editor-row {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .editor-err {
    flex: 1;
    min-width: 0;
    font-size: 12.5px;
    color: var(--accent);
  }

  .editor-n {
    font-size: 12px;
    color: var(--ink-3);
  }

  @media (hover: hover) and (pointer: fine) {
    .act:not(:disabled):hover {
      background: var(--surface-2);
      color: var(--ink);
    }
  }
</style>
