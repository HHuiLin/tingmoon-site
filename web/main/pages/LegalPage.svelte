<script>
  import { onMount } from "svelte";
  import PageShell from "../components/PageShell.svelte";

  let { data } = $props();

  const TOC = [
    { id: "about", label: "这是什么" },
    { id: "privacy", label: "只留在这台设备上的" },
    { id: "upload", label: "会不会上传到服务器" },
    { id: "train", label: "会不会用来训练" },
    { id: "share", label: "会不会和别人共享" },
    { id: "pay", label: "付款" },
    { id: "stats", label: "访问统计" },
    { id: "content", label: "你写的内容和页面上的文字" },
    { id: "delete", label: "怎么删除" },
    { id: "contact", label: "联系" },
  ];

  let active = $state("about");
  let bodyEl = $state(null);

  onMount(() => {
    if (!bodyEl || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (hit) active = hit.target.id;
      },
      { rootMargin: "-20% 0px -70% 0px" }
    );
    bodyEl.querySelectorAll("section[id]").forEach((s) => io.observe(s));
    return () => io.disconnect();
  });
</script>

<PageShell channel={data.channel}>
  <div class="page-wrap legal">
    <header class="page-head">
      <h1 class="page-title">隐私说明</h1>
      <p class="legal-date num">更新于 2026 年 11 月 7 日。</p>
    </header>

    <div class="axis legal-grid">
      <nav class="axis-rail toc" aria-label="本页目录">
        <ol>
          {#each TOC as item}
            <li>
              <a href={`#${item.id}`} class:is-active={active === item.id} aria-current={active === item.id ? "location" : undefined}>{item.label}</a>
            </li>
          {/each}
        </ol>
      </nav>

      <div class="axis-main legal-body" bind:this={bodyEl}>
        <section id="about">
          <h2 class="serif">这是什么</h2>
          <p>安时是读书、看古人怎么养生，也听一听自己的地方。继续使用，即表示你读过本页。</p>
          <p>颐养讲的是古人的看法，<b>不治病，也不开方</b>。身体不舒服，先去看医生。</p>
          <p>白话命书是认识自己的工具，会写到性格、情绪和关系。它<b>不作为医疗、投资、婚姻或重大决定的依据</b>，也不是心理评估或治疗。完整约定在<a href="/bazi/legal">白话命书的服务条款和隐私说明</a>。</p>
          <p>心理小知识还在筹备，现在不收集任何性格或情绪回答。以后若收集，会先改本页，写清存什么、存在哪里。</p>
          <p>心里难受、一个人承受不住时，请找信任的人说说，或拨打心理援助热线 <a href="tel:12356">12356</a>。</p>
        </section>

        <section id="privacy">
          <h2 class="serif">只留在这台设备上的</h2>
          <p>下面几项<b>只存在这台设备的浏览器里，不上传，不分析，不分享</b>。</p>
          <ul>
            <li>你选的浅色或深色。</li>
            <li>上次打开首页、书房的日期。用来知道你是不是又来了，不记录你看了什么。</li>
            <li>登录按钮上“已经登录 / 还没登录”的显示提示。这不是密码，也不是登录凭证。</li>
            <li>从旧地址搬过白话命书记录的日期。用来只搬一次。</li>
          </ul>
          <p>想清掉：在浏览器设置里清除 linyii.xin 的网站数据。再换一次主题，或再打开一次页面，对应的那一条也会被改写。</p>
        </section>

        <section id="upload">
          <h2 class="serif">会不会上传到服务器</h2>
          <p>只浏览、不登录、不留言时，打开页面的请求会到达托管网站的服务器，否则网页打不开。<b>这种浏览不会把性格、情绪或出生信息存下来</b>，因为这些页面本来就不收这些内容。</p>
          <ul>
            <li><b>登录：</b>邮箱和加密后的密码存在账号服务器。登录凭证放在浏览器的 cookie 里，网页脚本读不到。安时各页（主站、书房、颐养、白话命书）认同一个账号。</li>
            <li><b>书房：</b>你标记“读过”、写读后感、参加讨论、点同感或举报，会存到同一套账号服务器，和账号绑在一起。已经上架的文字，别人在书房里能看到。不要在里面写不想公开的事，也不要写身份证号、银行卡、病历或别人的隐私。自己写的，可以自己删除。</li>
            <li><b>首页上的四柱：</b>白话命书卡片里的四柱、十神和起运岁数，由你的浏览器从本机读出。首页和白话命书在同一个网站，这几个字不经过服务器，不放在 cookie 或网址里，别的网站读不到。</li>
            <li><b>换地址：</b>白话命书原来在 bazi.linyii.xin。打开首页或白话命书时，你在那里存过的命盘、合盘和购买凭证由你的浏览器从旧地址复制过来，不经过服务器，不放在 cookie 或网址里。旧地址上的那份不删。</li>
          </ul>
          <p>白话命书里的生日、命盘、订单，按<a href="/bazi/legal#privacy">白话命书的隐私说明</a>处理。主站不另存一份命盘。</p>
        </section>

        <section id="train">
          <h2 class="serif">会不会用来训练</h2>
          <p><b>不会。</b>不把你的浏览、账号、留言或命盘拿去训练人工智能。</p>
        </section>

        <section id="share">
          <h2 class="serif">会不会和别人共享</h2>
          <p><b>不出售，也不交给广告商。</b></p>
          <ul>
            <li>和白话命书共用登录。命盘不交给主站保存，首页那一张卡片只在你的浏览器里读出四柱。</li>
            <li>托管网站会用到网站托管服务。发验证码邮件时，邮件发送服务能看到邮箱。</li>
            <li>你点页面上的联系方式，是离开本站去聊。那些对话不在本站服务器上。</li>
          </ul>
        </section>

        <section id="pay">
          <h2 class="serif">付款</h2>
          <p>主站不收款。付款只发生在白话命书，在第三方支付平台完成。<b>主站不接收、不保存支付账号、银行卡号或支付密码。</b>订单只记订单号、项目、金额和命盘摘要，不记生日。细节见<a href="/bazi/legal#pay">白话命书的付款和退款</a>。</p>
        </section>

        <section id="stats">
          <h2 class="serif">访问统计</h2>
          <p>网站用托管服务商自带的访问统计，看有多少人来、哪些页被打开。不用 cookie，不记录你输入的内容，也不能据此认出你是谁。不拿这些数字去做广告。</p>
        </section>

        <section id="content">
          <h2 class="serif">你写的内容和页面上的文字</h2>
          <ul>
            <li>留言和读后感由你负责。不要写别人不愿公开的事。</li>
            <li>安时的页面文字和版式归安时。你可以阅读。不要把整站复制成自己的产品。</li>
            <li>你自己写的文字仍归你。删掉之后，不再留在书房里。</li>
          </ul>
        </section>

        <section id="delete">
          <h2 class="serif">怎么删除</h2>
          <ul>
            <li><b>这台设备上的：</b>在浏览器设置里清除 linyii.xin 的网站数据。</li>
            <li><b>书房里自己写的：</b>在那一条上删除。</li>
            <li><b>账号和服务器上的记录：</b>站内还没有自助删除。到<a href="/">首页</a>底部联系我，说明注册邮箱。我会删除账号，以及能一并删除的记录。白话命书里的命盘和订单，按<a href="/bazi/legal#delete">白话命书的删除说明</a>办理。有订单请带上订单号。</li>
          </ul>
        </section>

        <section id="contact">
          <h2 class="serif">联系</h2>
          <p>到<a href="/">安时首页</a>底部的联系方式联系我。</p>
        </section>
      </div>
    </div>
  </div>
</PageShell>

<style>
  .legal {
    padding-bottom: 104px;
  }

  .legal-date {
    font-size: 13px;
    color: var(--ink-3);
  }

  .legal-grid {
    padding-top: 48px;
  }

  .toc {
    position: sticky;
    top: calc(var(--header-h) + 32px);
  }

  .toc a {
    display: flex;
    align-items: center;
    min-height: 40px;
    padding: 6px 0 6px 14px;
    border-left: 1px solid var(--line);
    font-size: 14px;
    color: var(--ink-3);
    transition: color var(--dur-fast) var(--ease-move), border-color var(--dur-fast) var(--ease-move);
  }

  .toc a.is-active {
    color: var(--ink);
    border-left-color: var(--ink);
  }

  .legal-body {
    display: flex;
    flex-direction: column;
  }

  .legal-body section {
    padding: 8px 0 40px;
    scroll-margin-top: calc(var(--header-h) + 24px);
  }

  .legal-body section + section {
    padding-top: 40px;
    border-top: 1px solid var(--line-subtle);
  }

  .legal-body h2 {
    margin-bottom: 16px;
    font-size: 22px;
    font-weight: 500;
    letter-spacing: 0.08em;
  }

  .legal-body p,
  .legal-body li {
    font-size: 15.5px;
    line-height: 1.9;
    color: var(--ink-2);
  }

  .legal-body p + p,
  .legal-body p + ul,
  .legal-body ul + p {
    margin-top: 12px;
  }

  .legal-body ul {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .legal-body li {
    position: relative;
    padding-left: 18px;
  }

  .legal-body li::before {
    content: "";
    position: absolute;
    left: 2px;
    top: 0.85em;
    width: 6px;
    height: 1px;
    background: var(--ink-3);
  }

  .legal-body b {
    font-weight: 600;
    color: var(--ink);
  }

  .legal-body a {
    color: var(--ink);
    text-decoration: underline;
    text-decoration-color: var(--accent-line);
    text-underline-offset: 4px;
  }

  @media (hover: hover) and (pointer: fine) {
    .toc a:hover {
      color: var(--ink);
    }
    .legal-body a:hover {
      text-decoration-color: var(--accent);
    }
  }

  @media (max-width: 960px) {
    .legal-grid {
      padding-top: 32px;
    }
    .toc {
      display: none;
    }
  }

  @media (max-width: 767px) {
    .legal {
      padding-bottom: 72px;
    }
  }
</style>
