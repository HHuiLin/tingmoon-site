<script>
  import CopyButton from "../ui/CopyButton.svelte";
  import Button from "../ui/Button.svelte";
  import Icon from "../ui/Icon.svelte";
  import BrandSeal from "../ui/BrandSeal.svelte";
  import { BRAND } from "../lib/brand.js";

  let { channel = [] } = $props();

  const WECHAT_ID = "Lyric_HL";
  const SITE_LINKS = [
    { href: "/bazi/", label: "白话命书" },
    { href: "/shufang", label: "书房" },
    { href: "/yiyang", label: "颐养" },
    { href: "/#jieqi", label: "节气" },
    { href: "/#guanyu", label: "关于" },
    { href: "/gengxin", label: "更新" },
  ];
  const UI_LINKS = [
    { href: "https://linyiui.cn/components", label: "组件" },
    { href: "https://linyiui.cn/blocks", label: "区块" },
    { href: "https://linyiui.cn/charts", label: "图表" },
    { href: "https://linyiui.cn/sounds", label: "音效" },
    { href: "https://linyiui.cn/templates", label: "模板" },
  ];
  const keys = [...BRAND];

  let pressed = $state(-1);
  let pressTimer;

  function onKeyDown(event) {
    const i = Number(event.target.closest("[data-key]")?.dataset.key);
    if (!Number.isInteger(i)) return;
    pressed = i;
    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => (pressed = -1), 160);
  }
</script>

<footer id="site-footer" class="site-footer">
  <section class="community" aria-label="社群">
    <div class="community-inner">
      <div class="col">
        <h2 class="col-title serif">加微信，解锁更多八字和 AI 知识</h2>
        <CopyButton
          text={WECHAT_ID}
          variant="solid"
          label="复制微信号"
          copiedLabel="已复制，去微信添加"
          announcement="微信号已复制，去微信添加"
          ariaLabel="复制微信号"
          class="col-action"
        />
      </div>

      <div class="col col-wide">
        <h2 class="col-title serif">每天几条 AI 快讯</h2>
        {#if channel.length}
          <ul class="feed">
            {#each channel as post (post.url)}
              <li>
                <a class="feed-row" href={post.url} target="_blank" rel="noopener noreferrer">
                  <span class="feed-date num">{post.date}</span>
                  <span class="feed-title">{post.title}</span>
                </a>
              </li>
            {/each}
          </ul>
        {/if}
        <Button href="https://t.me/lintingyi" target="_blank" rel="noopener noreferrer" variant="outline" size="md" class="col-action">
          <span>进 Telegram 频道</span>
          <Icon name="arrow-up-right" size={15} />
        </Button>
      </div>

      <div class="col">
        <h2 class="col-title serif">合作或其他事，都可以私信</h2>
        <Button href="https://t.me/LinTingMoon_bot" target="_blank" rel="noopener noreferrer" variant="outline" size="md" class="col-action">
          <span>Telegram 私信</span>
          <Icon name="arrow-up-right" size={15} />
        </Button>
      </div>
    </div>
  </section>

  <div class="footer-inner">
    <div class="footer-top">
      <a class="footer-brand" href="/" aria-label={`${BRAND} 首页`}>
        <BrandSeal size={28} />
        <span class="footer-brand-name serif">{BRAND}</span>
      </a>

      <nav class="footer-nav" aria-label="站内">
        {#each SITE_LINKS as link}
          <a class="footer-link" href={link.href} data-nav-label={link.label}>{link.label}</a>
        {/each}
      </nav>

      <nav class="footer-nav" aria-label="Linyi UI">
        <a class="footer-link footer-link-head" href="https://linyiui.cn" target="_blank" rel="noopener noreferrer">
          Linyi UI
          <Icon name="arrow-up-right" size={15} />
        </a>
        {#each UI_LINKS as link}
          <a class="footer-link" href={link.href} target="_blank" rel="noopener noreferrer">{link.label}</a>
        {/each}
      </nav>
    </div>

    <div class="footer-meta">
      <span>© 2026 {BRAND}</span>
      <a class="meta-link" href="/legal" data-nav-label="隐私说明">隐私说明</a>
      <a class="meta-link num" href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">粤ICP备2026193867号-1</a>
    </div>

    <div class="keys" aria-hidden="true" onpointerdown={onKeyDown}>
      {#each keys as key, i}
        <span class="key" data-key={i}>
          <span class="key-face serif" class:is-down={pressed === i}>{key}</span>
        </span>
      {/each}
    </div>
  </div>
</footer>

<style>
  .site-footer {
    background: var(--bg);
    color: var(--ink);
  }

  .community {
    border-top: 1px solid var(--line);
  }

  .community-inner,
  .footer-inner {
    max-width: var(--container-max);
    margin: 0 auto;
    padding-left: 28px;
    padding-right: 28px;
  }

  .community-inner {
    display: flex;
    flex-wrap: wrap;
    gap: 40px 36px;
    padding-top: 80px;
    padding-bottom: 72px;
  }

  .col {
    flex: 1 1 280px;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 20px;
    padding-top: 22px;
    border-top: 1px solid var(--line-strong);
  }

  .col-wide {
    flex: 1.25 1 320px;
  }

  .col-title {
    margin: 0;
    font-size: 22px;
    font-weight: 500;
    line-height: 1.45;
    letter-spacing: 0.04em;
    color: var(--ink);
  }

  .col :global(.col-action) {
    margin-top: auto;
    align-self: flex-start;
  }

  .feed {
    list-style: none;
    margin: 4px 0 0;
    padding: 0;
    border-top: 1px solid var(--line);
  }

  .feed-row {
    display: grid;
    grid-template-columns: 38px minmax(0, 1fr);
    gap: 10px;
    align-items: center;
    min-height: 44px;
    padding: 0 6px;
    border-bottom: 1px solid var(--line);
    color: var(--ink);
    transition: background-color var(--dur-fast) var(--ease-move);
  }

  .feed-date {
    font-size: 12px;
    color: var(--ink-3);
  }

  .feed-title {
    font-size: 14px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .footer-inner {
    display: flex;
    flex-direction: column;
    gap: 56px;
    padding-top: 64px;
    border-top: 1px solid var(--line);
  }

  .footer-top {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 40px 48px;
  }

  .footer-brand {
    flex: 4 1 260px;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
    color: var(--ink);
  }

  .footer-brand-name {
    font-size: 20px;
    letter-spacing: 0.2em;
  }

  .footer-nav {
    flex: 2 1 140px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .footer-link {
    display: inline-flex;
    align-items: center;
    align-self: flex-start;
    gap: 6px;
    min-height: 34px;
    font-size: 14.5px;
    color: var(--ink-2);
    transition: color var(--dur-fast) var(--ease-move);
  }

  .footer-link-head {
    color: var(--ink);
  }

  .footer-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 18px;
    padding: 4px 0;
    border-top: 1px solid var(--line);
    font-size: 13px;
    color: var(--ink-3);
  }

  .meta-link {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    color: var(--ink-3);
    transition: color var(--dur-fast) var(--ease-move);
  }

  .keys {
    --key-well: var(--surface-2);
    --key-face: var(--bg);
    --key-edge: var(--line-strong);
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 20px;
    margin-top: -24px;
    padding-bottom: calc(64px + env(safe-area-inset-bottom, 0px));
    user-select: none;
    -webkit-user-select: none;
    touch-action: manipulation;
  }

  :global(:root[data-theme="dark"]) .keys {
    --key-well: var(--surface);
    --key-face: var(--surface-2);
    --key-edge: rgba(0, 0, 0, 0.55);
  }

  .key {
    height: 200px;
    padding: 10px;
    box-sizing: border-box;
    border: 1px solid var(--line);
    border-radius: 30px;
    background: var(--key-well);
    cursor: pointer;
  }

  .key-face {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 100%;
    border-radius: 22px;
    background: var(--key-face);
    color: var(--ink);
    font-size: 92px;
    line-height: 1;
    box-shadow: 0 7px 0 var(--key-edge);
    transition:
      transform 140ms var(--ease-move),
      box-shadow 140ms var(--ease-move);
  }

  .key-face.is-down {
    transform: translateY(6px);
    box-shadow:
      0 1px 0 var(--key-edge),
      inset 0 2px 6px var(--line-subtle);
  }

  @media (hover: hover) and (pointer: fine) {
    .feed-row:hover {
      background: var(--line-subtle);
    }

    .footer-link:hover,
    .meta-link:hover {
      color: var(--ink);
    }

    .key:hover .key-face:not(.is-down) {
      transform: translateY(-2px);
    }
  }

  @media (pointer: coarse) {
    .footer-nav {
      gap: 0;
    }

    .footer-link {
      min-height: 44px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .key-face,
    .feed-row,
    .footer-link,
    .meta-link {
      transition: none;
    }
  }

  @media (max-width: 767px) {
    .community-inner,
    .footer-inner {
      padding-left: 18px;
      padding-right: 18px;
    }

    .community-inner {
      gap: 36px;
      padding-top: 56px;
      padding-bottom: 48px;
    }

    .col-title {
      font-size: 19px;
    }

    .footer-inner {
      gap: 40px;
      padding-top: 48px;
    }

    .keys {
      gap: 12px;
      margin-top: -16px;
      padding-bottom: calc(40px + env(safe-area-inset-bottom, 0px));
    }

    .key {
      height: 132px;
      padding: 8px;
      border-radius: 22px;
    }

    .key-face {
      border-radius: 16px;
      font-size: 60px;
      box-shadow: 0 5px 0 var(--key-edge);
    }

    .key-face.is-down {
      transform: translateY(4px);
    }
  }
</style>
