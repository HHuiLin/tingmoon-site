<section id="guanyu" class="about-act" aria-labelledby="about-heading">
  <div class="about-inner">
    <p class="eyebrow">关于</p>
    <div class="about-grid">
      <h2 id="about-heading" class="about-name serif">阿霖</h2>
      <div class="about-copy">
        <p class="about-lead">心理疗愈师，做个人情绪和家庭关系方面的陪伴。</p>
        <p class="about-body">
          这里放着平日里用得上的几样东西：按节气读古人关于起居的句子，把读过的书放上书架，再留一处按传统八字整理的白话命书。
        </p>
      </div>
    </div>
  </div>
</section>

<style>
  .about-act {
    position: relative;
    z-index: 2;
    padding: 88px 0 80px;
    border-top: 1px solid var(--line);
    background: var(--bg);
  }

  .about-inner {
    max-width: var(--container-max);
    margin: 0 auto;
    padding: 0 28px;
  }

  .eyebrow {
    font-size: 12.5px;
    letter-spacing: 0.22em;
    color: var(--ink-3);
    margin-bottom: 18px;
  }

  .about-grid {
    display: grid;
    grid-template-columns: minmax(0, 3fr) minmax(0, 9fr);
    gap: 24px 48px;
    align-items: baseline;
  }

  .about-name {
    font-size: clamp(26px, 3vw, 34px);
    font-weight: 500;
    letter-spacing: 0.2em;
    color: var(--ink);
  }

  .about-copy {
    max-width: var(--reading-max);
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .about-lead {
    font-size: 17px;
    line-height: 1.8;
    color: var(--ink);
  }

  .about-body {
    font-size: 15.5px;
    line-height: 1.9;
    color: var(--ink-2);
  }

  @media (max-width: 767px) {
    .about-act {
      padding: 60px 0 56px;
    }

    .about-inner {
      padding: 0 18px;
    }

    .about-grid {
      grid-template-columns: 1fr;
      gap: 14px;
    }

    .about-lead {
      font-size: 16px;
    }

    .about-body {
      font-size: 15px;
    }
  }
</style>
