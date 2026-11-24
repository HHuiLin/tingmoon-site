// 排盘引擎：线上一律用页面底部打包好的那份（tools/inline-engine.mjs 生成），它和页面永远是同一版。
// 不能读 engine/*.js：Cloudflare 让浏览器把这些文件缓存 4 小时，上线新版后，访问过的人会拿到“新页面 + 旧引擎”，
// 格式对不上整页空白（2026-10-28 出过一次）。只有本机测试（localhost）才读 engine/ 里最新的文件，改了引擎不用先打包
async function loadEngine() {
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  if (!local && window.BaziEngine) return Object.assign({}, ...Object.entries(window.BaziEngine).filter(([k]) => k !== "tyme4ts").map(([, v]) => v));
  try {
    const mods = await Promise.all(["catalog", "terms", "bazi", "cities", "bazi-core", "solar-time", "report", "themes", "pair", "luck"]
      .map((n) => import(`./engine/${n}.js`)));
    return Object.assign({}, ...mods);
  } catch (e) {
    if (window.BaziEngine) return Object.assign({}, ...Object.entries(window.BaziEngine).filter(([k]) => k !== "tyme4ts").map(([, v]) => v));
    throw e;
  }
}
const {
  chartKeyOf, CATALOG, OPEN_BY, opensWith, saleOpen, priceOf, normCode, showCode, DEVICES, TERMS, MEMBER_PERKS, paiPan, CITIES, GAN, ZHI, lunarToSolar, removeChinaDst,
  buildReport, ganEl, zhiEl, ELEMENTS, SHENG, KE, SHENG_PICTURE, KE_PICTURE,
  themesFree, THEMES, gzGods, chongWith, comfortFree, godVoices, SCENE_ASK, SCENE_KEYS, ageBand,
  pairMatch, repOfChart, VOICES, PAIR_RELATIONS, shishenOf, CANGGAN, liuyueOf, monthIndexAt, luckRelations, liunianGz,
} = await loadEngine();

// 出生地的省市区表（约 78 KB）不随页面打包，第一次要选出生地时才下载。
// 地址带内容指纹 ?v=…（tools/inline-engine.mjs 算好写进页面），上线新版不会拿到旧表；下载失败下次再试
let regionsLoad = null;
const loadRegions = () => regionsLoad || (regionsLoad = import("./" + (window.BaziRegionsAt || "engine/regions.js"))
  .then((m) => m.REGIONS).catch((e) => { regionsLoad = null; throw e; }));

const { useState, useEffect, useLayoutEffect, useMemo, useRef, useContext, useCallback } = React;
const html = htm.bind(React.createElement);
// 在哪儿打开的：微信里的网页调不起系统分享；手机浏览器里能直接跳微信（分享邀请、联系微信都用）
const IN_WECHAT = /MicroMessenger/i.test(navigator.userAgent);
const IS_PHONE = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

// ---------------------------------------------------------------------------
// 主题：颜色和圆角从 assets/sheji.css 读，不在这里再写一遍。按钮用浅底朱字，不用大块深色
// ---------------------------------------------------------------------------
function cssColor(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

// 屏宽只分三档，样式表的 @media 用同样的数（媒体查询里用不了 CSS 变量，test-ui-build.mjs 在检查）：
// 小屏手机 ≤420，手机 ≤599（600 起是平板和电脑：弹窗居中、侧边面板），宽屏 ≥1024
const MQ = { small: "(max-width: 420px)", phone: "(max-width: 599px)", wide: "(min-width: 600px)", desk: "(min-width: 1024px)" };
function useMedia(query) {
  const mq = matchMedia(query);
  const [hit, setHit] = useState(mq.matches);
  useEffect(() => {
    const f = (e) => setHit(e.matches);
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, [query]);
  return hit;
}
// 出生时间存成 dayjs，只用到几点几分。不用 dayjs 的“按格式读字符串”（那要另装插件，原来是 Ant Design 顺带装的）
const clockOf = (h, m, s = 0) => dayjs().hour(h).minute(m).second(s).millisecond(0);

// ---------------------------------------------------------------------------
// 山水：share/shanshui.webp 是 LingDong- 的 {Shan, Shui}*（github.com/LingDong-/shan-shui-inf，MIT，Copyright (c) 2018 Lingdong Huang）
// 画出来的，tools/make-shanshui.py 去掉了纸色。它只当遮罩用，墨色走 CSS 变量，所以融得进白天和夜间的底色
