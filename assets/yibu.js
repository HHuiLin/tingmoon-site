/* 移步换景：滑到哪里，带 .jian 的那一块才浮出来。首页、书房、颐养共用。
   页面里写一句 window.tmYiBu("0px 0px -8% 0px")：括号里是“进到屏幕多深才浮出来”（底部负得越多，要滑得越深）。
   这个文件要比各页的内联脚本先执行，所以引用它时不能加 defer。
   万一它没加载到：页头那段“保险”会在 2.5 秒后撤掉 js 标记，所有内容直接显示，不会留空白。 */
window.tmYiBu = (margin = "0px 0px -8% 0px") => {
  document.documentElement.classList.add("lz-ok"); // 告诉“保险”：脚本走到这里了，没出错
  const items = [...document.querySelectorAll(".jian")];
  const show = el => el.classList.add("dao");
  if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const kan = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { show(e.target); kan.unobserve(e.target); }
    }), { rootMargin: margin });
    items.forEach(el => kan.observe(el));
  } else items.forEach(show);
};
