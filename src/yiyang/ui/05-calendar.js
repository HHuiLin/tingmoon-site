  {
    const r = $("rili"), UA = navigator.userAgent, an = /Android/i.test(UA);
    const pg = /iPhone|iPad|iPod/.test(UA) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const webcalSubscribeWorks = !an && !pg && location.protocol === "https:";
    if (webcalSubscribeWorks) r.href = `webcal://${location.host}/jieqi.ics`;
    else if (an) {
      const bi = document.createElement("p");
      bi.className = "rili-bi"; bi.hidden = true;
      bi.innerHTML = '安卓手机不能一点就加进日历：要先下载一个日历文件，再点开它、选“日历”导入。<a href="jieqi.ics" download>下载日历文件</a><button type="button">先不了</button>';
      r.closest(".rili-hang").after(bi);
      r.addEventListener("click", ev => { ev.preventDefault(); bi.hidden = !bi.hidden; });
      bi.querySelector("button").addEventListener("click", () => { bi.hidden = true; r.focus(); });
    }
  }

  window.tmYiBu("0px 0px -8% 0px");
})();
