const ON_LOCALHOST = ["localhost", "127.0.0.1"].includes(location.hostname);
const bundledEngine = () => Object.assign({}, ...Object.entries(window.BaziEngine).filter(([k]) => k !== "tyme4ts").map(([, v]) => v));
const importEngineFiles = async () => Object.assign({}, ...await Promise.all(["catalog", "terms", "bazi", "cities", "bazi-core", "solar-time", "report", "themes", "pair", "luck"]
  .map((n) => import(`./engine/${n}.js`))));
async function loadEngine() {
  if (!ON_LOCALHOST && window.BaziEngine) return bundledEngine();
  try {
    return await importEngineFiles();
  } catch (e) {
    if (window.BaziEngine) return bundledEngine();
    throw e;
  }
}
const {
  chartKeyOf, CATALOG, OPEN_BY, opensWith, saleOpen, priceOf, normCode, showCode, DEVICES, TERMS, MEMBER_PERKS, paiPan, CITIES, GAN, ZHI, lunarToSolar, removeChinaDst,
  buildReport, ganEl, zhiEl, ELEMENTS, SHENG, KE, SHENG_PICTURE, KE_PICTURE,
  themesFree, THEMES, gzGods, chongWith, comfortFree, godVoices, SCENE_ASK, SCENE_KEYS, ageBand,
  pairMatch, repOfChart, VOICES, PAIR_RELATIONS, shishenOf, CANGGAN, liuyueOf, monthIndexAt, luckRelations, liunianGz,
} = await loadEngine();

let regionsLoad = null;
const loadRegions = () => regionsLoad || (regionsLoad = import("./" + (window.BaziRegionsAt || "engine/regions.js"))
  .then((m) => m.REGIONS).catch((e) => { regionsLoad = null; throw e; }));

const { useState, useEffect, useLayoutEffect, useMemo, useRef, useContext, useCallback } = React;
const html = htm.bind(React.createElement);
const IN_WECHAT = /MicroMessenger/i.test(navigator.userAgent);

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
const clockOf = (h, m, s = 0) => dayjs().hour(h).minute(m).second(s).millisecond(0);

/*! 山水：share/shanshui.webp 由 LingDong- 的 {Shan, Shui}* 画出（github.com/LingDong-/shan-shui-inf，MIT，Copyright (c) 2018 Lingdong Huang） */
