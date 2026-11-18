// 排盘引擎：线上一律用页面底部打包好的那份（tools/inline-engine.mjs 生成），它和页面永远是同一版。
// 不能读 engine/*.js：Cloudflare 让浏览器把这些文件缓存 4 小时，上线新版后，访问过的人会拿到“新页面 + 旧引擎”，
// 格式对不上整页空白（2026-10-28 出过一次）。只有本机测试（localhost）才读 engine/ 里最新的文件，改了引擎不用先打包
async function loadEngine() {
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  if (!local && window.BaziEngine) return Object.assign({}, ...Object.entries(window.BaziEngine).filter(([k]) => k !== "tyme4ts").map(([, v]) => v));
  try {
    const mods = await Promise.all(["catalog", "terms", "bazi", "cities", "regions", "bazi-core", "solar-time", "report", "themes", "pair", "luck"]
      .map((n) => import(`./engine/${n}.js`)));
    return Object.assign({}, ...mods);
  } catch (e) {
    if (window.BaziEngine) return Object.assign({}, ...Object.entries(window.BaziEngine).filter(([k]) => k !== "tyme4ts").map(([, v]) => v));
    throw e;
  }
}
const {
  CATALOG, OPEN_BY, opensWith, saleOpen, priceOf, normCode, showCode, DEVICES, TERMS, MEMBER_PERKS, paiPan, CITIES, REGIONS, GAN, ZHI, lunarToSolar, removeChinaDst,
  buildReport, ganEl, zhiEl, ELEMENTS, SHENG, KE, SHENG_PICTURE, KE_PICTURE,
  themesFree, THEMES, gzGods, chongWith, comfortFree, godVoices, SCENE_ASK, SCENE_KEYS, ageBand,
  pairMatch, repOfChart, VOICES, PAIR_RELATIONS, shishenOf, CANGGAN, liuyueOf, monthIndexAt, luckRelations, liunianGz,
} = await loadEngine();

const { useState, useEffect, useLayoutEffect, useMemo, useRef, useContext, useCallback } = React;
const {
  ConfigProvider, theme, Form, Segmented, InputNumber, Checkbox, Select, Input,
  Button, Card, Tag, Alert, Collapse, Popover, Timeline, Table, Space, Tabs, Skeleton,
  Modal,
} = antd;
const html = htm.bind(React.createElement);
// 在哪儿打开的：微信里的网页调不起系统分享；手机浏览器里能直接跳微信（分享邀请、联系微信都用）
const IN_WECHAT = /MicroMessenger/i.test(navigator.userAgent);
const IS_PHONE = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

// ---------------------------------------------------------------------------
// 主题：颜色从 assets/sheji.css 读，不在这里再写一遍。按钮用浅底朱字，不用大块深色
// ---------------------------------------------------------------------------
function cssColor(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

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
const useDark = () => useMedia("(prefers-color-scheme: dark)");

function themeFor(dark) {
  const copper = cssColor("--zhu"), ink = cssColor("--ink"), paper = cssColor("--paper");
  const surface = cssColor("--card"), line = cssColor("--line"), ink3 = cssColor("--ink-mute");
  return {
    algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: {
      colorPrimary: copper, colorInfo: copper, colorLink: copper,
      colorText: ink, colorBgLayout: paper, colorBgContainer: surface, colorBorder: line,
      colorBorderSecondary: line, borderRadius: 4,
      fontFamily: cssColor("--sans"),
      fontSize: 15,
    },
    components: {
      Card: { headerFontSize: 16 },
      // 选择器的滑块默认滑 0.3 秒、慢起步，滑完新选项才变白，点下去像卡了一下：缩短，并改成一点就走、快到才减速
      Segmented: { itemSelectedColor: ink, motionDurationSlow: "0.16s", motionEaseInOut: "cubic-bezier(0.2, 0, 0, 1)" },
      Table: { headerBg: "transparent", headerColor: ink3, cellPaddingBlockSM: 8 },
      // 标签下的横线和选择器滑块同一个节奏：0.2 秒，一点就走
      Tabs: { motionDurationSlow: "0.2s", motionEaseInOut: "cubic-bezier(0.2, 0, 0, 1)", inkBarColor: copper, itemColor: ink3, itemHoverColor: copper, itemSelectedColor: ink, itemActiveColor: copper, titleFontSize: 15 },
      Timeline: { dotBg: "transparent", tailColor: line },
      Modal: { contentBg: surface, headerBg: surface },
    },
  };
}

// ---------------------------------------------------------------------------
// 山水：share/shanshui.webp 是 LingDong- 的 {Shan, Shui}*（github.com/LingDong-/shan-shui-inf，MIT，Copyright (c) 2018 Lingdong Huang）
// 画出来的，tools/make-shanshui.py 去掉了纸色。它只当遮罩用，墨色走 CSS 变量，所以融得进白天和夜间的底色
