  /* 节气日历：电脑上订阅（以后自动更新）。
     iPhone 用普通链接直接打开日历文件，Safari 会弹“添加到日历”（订阅链接在部分 iPhone 上会变成下载）。
     安卓不能一点就加进日历：点了先弹说明，由人决定要不要下载。本机预览没有 https，也走普通链接 */
  {
    const r = $("rili"), UA = navigator.userAgent, an = /Android/i.test(UA);
    const pg = /iPhone|iPad|iPod/.test(UA) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (!an && !pg && location.protocol === "https:") r.href = `webcal://${location.host}/jieqi.ics`;
    else if (an) {
      const bi = document.createElement("p");
      bi.className = "rili-bi"; bi.hidden = true;
      bi.innerHTML = '安卓手机不能一点就加进日历：要先下载一个日历文件，再点开它、选“日历”导入。<a href="jieqi.ics" download>下载日历文件</a><button type="button">先不了</button>';
      r.closest(".rili-hang").after(bi);
      r.addEventListener("click", ev => { ev.preventDefault(); bi.hidden = !bi.hidden; });
      bi.querySelector("button").addEventListener("click", () => { bi.hidden = true; r.focus(); });
    }
  }

  /* 移步换景（assets/yibu.js） */
  window.tmYiBu("0px 0px -8% 0px");
})();
