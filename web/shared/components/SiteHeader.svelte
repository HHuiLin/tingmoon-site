<script>
  import { onMount } from "svelte";
  import ThemeToggle from "./ThemeToggle.svelte";
  import Icon from "../ui/Icon.svelte";
  import Button from "../ui/Button.svelte";
  import Sheet from "../ui/Sheet.svelte";
  import BrandSeal from "../ui/BrandSeal.svelte";
  import { BRAND } from "../lib/brand.js";

  let { current = "home" } = $props();

  let authUser = $state(false);
  let authVisible = $state(true);
  let unreadCount = $state(0);
  let menuOpen = $state(false);
  let menuTrigger = $state(null);

  const navItems = $derived([
    { key: "home", label: "首页", href: "/" },
    { key: "bazi", label: "白话命书", href: current === "home" ? "#bazi" : "/#bazi" },
    { key: "shufang", label: "书房", href: "/shufang" },
    { key: "yiyang", label: "颐养", href: "/yiyang" },
    { key: "guanyu", label: "关于", href: current === "home" ? "#guanyu" : "/#guanyu" },
  ]);

  function syncAuthState() {
    const api = typeof window !== "undefined" ? window.TmId : null;
    if (!api) {
      try {
        authUser = localStorage.getItem("tm-id-hint") === "1";
      } catch {
        authUser = false;
      }
      return;
    }
    const st = api.state;
    if (st.ready && !st.stale) {
      authVisible = Boolean(st.open);
      authUser = Boolean(st.user);
      unreadCount = st.user ? Number(st.notice || 0) : 0;
    } else {
      authVisible = true;
      try {
        authUser = localStorage.getItem("tm-id-hint") === "1";
      } catch {}
    }
  }

  async function onAccountClick() {
    const api = typeof window !== "undefined" ? window.TmId : null;
    if (!api) return;
    if (!api.state.ready) {
      try {
        await api.refresh("ready");
      } catch {}
    }
    if (api.state.user) api.panel();
    else api.login();
  }

  onMount(() => {
    syncAuthState();
    const onTmId = () => syncAuthState();
    window.addEventListener("tm-id", onTmId);
    return () => {
      window.removeEventListener("tm-id", onTmId);
    };
  });
</script>

<header class="site-header">
  <div class="header-inner">
    <a class="brand pressable" href="/" aria-label="{BRAND} 首页">
      <BrandSeal size={24} />
      <span class="brand-name serif">{BRAND}</span>
    </a>

    <nav class="desktop-nav" aria-label="主导航">
      {#each navItems as item}
        {#if item.key !== "home"}
          <a
            href={item.href}
            class="nav-link pressable"
            aria-current={current === item.key ? "page" : undefined}
            data-nav-label={item.label}
          >
            {item.label}
          </a>
        {/if}
      {/each}
    </nav>

    <div class="header-tools">
      <ThemeToggle />

      {#if authVisible}
        <Button
          variant="default"
          size="sm"
          class="account-btn"
          onclick={onAccountClick}
          ariaLabel={authUser ? (unreadCount > 0 ? `我的账号，${unreadCount} 条未读消息` : "我的账号") : "登录"}
        >
          <span>{authUser ? "我的" : "登录"}</span>
          {#if authUser && unreadCount > 0}
            <span class="unread-badge num" aria-hidden="true">{unreadCount > 99 ? "99+" : unreadCount}</span>
          {/if}
        </Button>
      {/if}

      <div class="menu-wrap">
        <Button
          bind:el={menuTrigger}
          variant="ghost"
          size="icon"
          ariaLabel="打开导航菜单"
          ariaExpanded={menuOpen}
          onclick={() => (menuOpen = true)}
        >
          <Icon name="menu" size={20} />
        </Button>
      </div>
    </div>
  </div>
</header>

<Sheet bind:open={menuOpen} side="right" title={BRAND} ariaLabel="网站导航" triggerEl={menuTrigger}>
  {#snippet children({ close })}
    <nav class="drawer-links" aria-label="移动主导航">
      {#each navItems as item}
        <a
          href={item.href}
          class="drawer-link pressable"
          aria-current={current === item.key ? "page" : undefined}
          data-nav-label={item.label}
          onclick={() => close()}
        >
          <span class="serif">{item.label}</span>
          <span class="drawer-arrow" aria-hidden="true">
            <Icon name="arrow-right" size={16} />
          </span>
        </a>
      {/each}
    </nav>
  {/snippet}
</Sheet>

<style>
  .site-header {
    position: sticky;
    top: 0;
    z-index: 400;
    height: var(--header-h);
    background: var(--surface-overlay);
    border-bottom: 1px solid var(--line);
  }

  .header-inner {
    max-width: var(--container-max);
    height: 100%;
    margin: 0 auto;
    padding: 0 28px;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    gap: 16px;
  }

  .brand {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
    padding-right: 6px;
    grid-column: 1;
    justify-self: start;
    color: var(--ink);
  }

  .brand-name {
    font-size: 18px;
    font-weight: 500;
    letter-spacing: 0.22em;
    color: var(--ink);
    line-height: 1;
    white-space: nowrap;
  }

  .desktop-nav {
    grid-column: 2;
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .nav-link {
    position: relative;
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 0 14px;
    font-size: 14.5px;
    letter-spacing: 0.1em;
    color: var(--ink-2);
    white-space: nowrap;
    border-radius: var(--r-sm);
  }

  .nav-link[aria-current="page"] {
    color: var(--ink);
  }

  .nav-link[aria-current="page"]::after {
    content: "";
    position: absolute;
    left: 14px;
    right: 14px;
    bottom: 8px;
    height: 1.5px;
    background: var(--accent);
  }

  @media (hover: hover) and (pointer: fine) {
    .nav-link:hover {
      color: var(--ink);
      background: var(--surface-2);
    }
  }

  .header-tools {
    grid-column: 3;
    justify-self: end;
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .header-tools :global(.account-btn) {
    position: relative;
  }

  .unread-badge {
    position: absolute;
    top: -5px;
    right: -5px;
    display: inline-grid;
    place-items: center;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: var(--r-full);
    background: var(--accent);
    color: #FFFFFF;
    font-size: 11px;
    line-height: 1;
    letter-spacing: 0;
  }

  .menu-wrap {
    display: none;
  }

  .drawer-links {
    display: flex;
    flex-direction: column;
  }

  .drawer-link {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 54px;
    padding: 0 4px;
    font-size: 17px;
    letter-spacing: 0.14em;
    border-bottom: 1px solid var(--line-subtle);
    color: var(--ink);
  }

  .drawer-link[aria-current="page"] {
    color: var(--accent);
  }

  .drawer-arrow {
    color: var(--ink-3);
    display: inline-flex;
  }

  @media (max-width: 767px) {
    .header-inner {
      padding: 0 20px;
      gap: 6px;
    }

    .desktop-nav {
      display: none;
    }

    .menu-wrap {
      display: inline-flex;
    }
  }
</style>
