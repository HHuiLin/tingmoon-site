/* 字不让选、不让复制和剪切：和主站（tingmoon.com）同一条规矩（阿霖 2026-11-04 要求），八字站、条款页都引用这一个文件。
   只有填写的框照常能选能贴；邀请链接那一小块（.invite-text）也留着能选，因为“复制”按钮失灵时要靠它手动复制。
   这只能拦住普通访客：截图、查看网页源码、关掉样式这些办法拦不住 */
(() => {
  const st = document.createElement("style");
  st.textContent = "html{cursor:default}body{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}" +
    "input,textarea,[contenteditable],.invite-text{-webkit-user-select:text;user-select:text;-webkit-touch-callout:default}" +
    "input[type=text],input[type=search],input[type=email],input[type=password],textarea,[contenteditable]{cursor:text}" +
    "a,img{-webkit-user-drag:none}";
  document.head.append(st);
  const ok = (n) => { const e = n && (n.nodeType === 1 ? n : n.parentElement); return !!(e && e.closest && e.closest("input, textarea, [contenteditable], .invite-text")); };
  document.addEventListener("selectstart", (ev) => { if (!ok(ev.target)) ev.preventDefault(); });
  for (const t of ["copy", "cut"]) document.addEventListener(t, (ev) => { if (!ok(document.activeElement) && !ok(ev.target)) ev.preventDefault(); });
  document.addEventListener("dragstart", (ev) => { if (ev.target.closest && ev.target.closest("a, img")) ev.preventDefault(); });
})();
