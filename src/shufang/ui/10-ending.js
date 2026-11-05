  /* 移步换景：滑到哪里，哪里才浮出来（assets/yibu.js） */
  window.tmYiBu("0px 0px -8% 0px");

  /* 静静待一会儿：停在门头二十秒不动，浮出一句话。只出现一次 */
  const tou = document.getElementById("tou");
  let dengDai;
  const chongLai = () => {
    clearTimeout(dengDai);
    dengDai = setTimeout(() => {
      if (scrollY < tou.offsetHeight && document.visibilityState === "visible" && !xiang.open) {
        tou.classList.add("jing");
        ["pointermove", "scroll", "keydown", "touchstart"].forEach(t => removeEventListener(t, chongLai));
      } else chongLai();
    }, 20000);
  };
  ["pointermove", "scroll", "keydown", "touchstart"].forEach(t => addEventListener(t, chongLai, { passive: true }));
  chongLai();

  banShu();
})();
