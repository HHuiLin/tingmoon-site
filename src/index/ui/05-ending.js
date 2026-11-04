  /* 静静待一会儿：停在首屏二十秒不动，再落一滴墨，浮出一句话。只出现一次 */
  const menJ = document.querySelector(".gate");
  let dengDai;
  const chongLai = () => {
    clearTimeout(dengDai);
    if (menJ.classList.contains("jing")) return;
    dengDai = setTimeout(() => {
      if (scrollY < menJ.offsetHeight * 0.4 && document.visibilityState === "visible") {
        menJ.classList.add("jing");
        if (window.shuiBo) window.shuiBo();
        ["pointermove", "scroll", "keydown", "touchstart"].forEach(t => removeEventListener(t, chongLai));
      } else chongLai();
    }, 20000);
  };
  ["pointermove", "scroll", "keydown", "touchstart"].forEach(t => addEventListener(t, chongLai, { passive: true }));
  chongLai();

  /* 在空白处点一下：涟漪交给整站共用的 moyi.js，这里只在雨声开着时敲一声磬 */
  document.addEventListener("lz-dian", qing);
})();
