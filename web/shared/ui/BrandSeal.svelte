<script>
  let { size = 24, class: className = "" } = $props();
</script>

<span class={`brand-seal ${className}`} style:--seal-size={`${size}px`} aria-hidden="true"></span>

<style>
  .brand-seal {
    display: inline-block;
    flex: none;
    width: var(--seal-size);
    height: var(--seal-size);
    background-color: var(--accent);
    -webkit-mask: url("/seal.svg") center / contain no-repeat;
    mask: url("/seal.svg") center / contain no-repeat;
    vertical-align: middle;
  }

  @media (forced-colors: active) {
    .brand-seal {
      forced-color-adjust: none;
      background-color: CanvasText;
    }
  }
</style>
