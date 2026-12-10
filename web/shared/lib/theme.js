import { altitudeAt, isSkyDark, minutesToSkySwitch, stoneRgb, sunAltitude, sunDeclination, sunTimes, waterDay } from "./sky-clock.js";

export const THEME_KEY = "tm-theme";
export const THEME_MODES = ["sky", "light", "dark"];
export const THEME_LABELS = { sky: "天色", light: "浅色", dark: "深色" };
export const THEME_COLORS = { light: "#F6F4EF", dark: "#0F1114" };

let unsavedMode = null;
let stoneHex = null;

export function normalizeThemeMode(raw) {
  return raw === "light" || raw === "dark" ? raw : "sky";
}

export function readStoredTheme() {
  if (unsavedMode) return unsavedMode;
  if (typeof window === "undefined") return "sky";
  try {
    return normalizeThemeMode(window.localStorage.getItem(THEME_KEY));
  } catch {
    return "sky";
  }
}

export function themeNow() {
  const fixed = typeof document === "undefined" ? null : document.documentElement.dataset.fixtureNow;
  return fixed ? new Date(Number(fixed)) : new Date();
}

function dayParts(date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate(), date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60];
}

export function resolveTheme(mode, date = themeNow()) {
  const m = normalizeThemeMode(mode);
  if (m !== "sky") return m;
  return isSkyDark(...dayParts(date)) ? "dark" : "light";
}

export function writeThemeColor() {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const resolved = root.dataset.theme === "dark" ? "dark" : "light";
  const color = root.dataset.themeMode === "sky" && stoneHex ? stoneHex : THEME_COLORS[resolved];
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
}

export function setStoneColor(hex) {
  stoneHex = hex || null;
  writeThemeColor();
}

export function applyThemeDom(mode, date = themeNow()) {
  const m = normalizeThemeMode(mode);
  const resolved = resolveTheme(m, date);
  if (typeof document === "undefined") return resolved;
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.dataset.themeMode = m;
  root.style.colorScheme = resolved;
  writeThemeColor();
  return resolved;
}

function prefersReducedMotion() {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function switchTheme(commit, animate) {
  if (!animate || prefersReducedMotion()) return commit();
  if (typeof document.startViewTransition === "function") {
    try {
      document.startViewTransition(commit);
      return;
    } catch {}
  }
  const classes = document.documentElement.classList;
  classes.add("theme-transitioning");
  commit();
  window.setTimeout(() => classes.remove("theme-transitioning"), 320);
}

function announceTheme(mode, resolved, auto) {
  window.dispatchEvent(new CustomEvent("tm-theme-change", { detail: { mode, resolved, auto } }));
}

export function setThemeMode(mode) {
  const m = normalizeThemeMode(mode);
  if (typeof window === "undefined") return resolveTheme(m);
  try {
    window.localStorage.setItem(THEME_KEY, m);
    unsavedMode = null;
  } catch {
    unsavedMode = m;
  }
  const date = themeNow();
  const resolved = resolveTheme(m, date);
  const before = document.documentElement.dataset.theme;
  switchTheme(() => {
    applyThemeDom(m, date);
    announceTheme(m, resolved, false);
  }, before !== resolved);
  return resolved;
}

export function watchSkyTheme({ now = themeNow, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  if (typeof window === "undefined") return () => {};
  let timer = null;
  let shownAt = Date.now();

  const settle = () => {
    const mode = readStoredTheme();
    const date = now();
    const resolved = resolveTheme(mode, date);
    const root = document.documentElement;
    if (root.dataset.theme === resolved && root.dataset.themeMode === mode) return;
    const steady = document.visibilityState !== "hidden" && Date.now() - shownAt > 1000 && !root.hasAttribute("data-dial-busy");
    switchTheme(() => {
      applyThemeDom(mode, date);
      announceTheme(mode, resolved, true);
    }, steady && root.dataset.theme !== resolved);
  };
  const schedule = () => {
    clearTimer(timer);
    const minutes = minutesToSkySwitch(...dayParts(now()));
    timer = setTimer(tick, minutes * 60000 + 1000);
  };
  const tick = () => {
    settle();
    schedule();
  };
  const onVisibility = () => {
    if (document.visibilityState === "hidden") return;
    shownAt = Date.now();
    tick();
  };
  const onStorage = (e) => {
    if (e.key === THEME_KEY) tick();
  };

  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pageshow", onVisibility);
  window.addEventListener("storage", onStorage);
  tick();
  return () => {
    clearTimer(timer);
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("pageshow", onVisibility);
    window.removeEventListener("storage", onStorage);
  };
}

const sources = (...fns) => fns.map((fn) => fn.toString()).join("\n");

const FIXTURE_BOOT = `var q=new URLSearchParams(location.search),qd=q.get("date"),qs=q.get("shike"),qt=q.get("theme");
if(qt==="sky"||qt==="light"||qt==="dark"){try{localStorage.setItem("tm-theme",qt)}catch(e){}}
if(/^\\d{4}-\\d{2}-\\d{2}$/.test(qd||"")&&(qs==="dusk"||/^\\d{4}$/.test(qs||""))){var fd=qd.split("-").map(Number),fm=qs==="dusk"?Math.ceil(sunTimes(fd[0],fd[1],fd[2]).set+20):Number(qs.slice(0,2))*60+Number(qs.slice(2));now=new Date(fd[0],fd[1]-1,fd[2],0,fm);r.setAttribute("data-fixture-now",String(now.getTime()))}`;

export function themeBootInline({ fixture = false } = {}) {
  return `(function(){
${sources(sunDeclination, altitudeAt, sunTimes, sunAltitude, isSkyDark, stoneRgb, waterDay)}
var r=document.documentElement,now=new Date(),m=null;
try{
${fixture ? FIXTURE_BOOT : ""}
try{m=localStorage.getItem("tm-theme")}catch(e){}
if(m!=="light"&&m!=="dark")m="sky";
var y=now.getFullYear(),mo=now.getMonth()+1,d=now.getDate(),mi=now.getHours()*60+now.getMinutes()+now.getSeconds()/60;
var alt=sunAltitude(y,mo,d,mi),dk=m==="sky"?isSkyDark(y,mo,d,mi):m==="dark",th=dk?"dark":"light";
r.dataset.theme=th;r.dataset.themeMode=m;r.style.colorScheme=th;
var c=stoneRgb(m,dk,alt,mi<720);
r.style.setProperty("--water-stone",c.join(" "));
r.style.setProperty("--water-day",waterDay(m,y,mo,d,mi).toFixed(3));
var mt=document.querySelector('meta[name="theme-color"]');
if(mt)mt.setAttribute("content",m==="sky"?"#"+c.map(function(v){return(v<16?"0":"")+v.toString(16)}).join(""):dk?"${THEME_COLORS.dark}":"${THEME_COLORS.light}");
}catch(e){}
})();`;
}

export const THEME_BOOT_OLD_INLINE = `(function(){
${sources(sunDeclination, sunTimes, isSkyDark)}
window.tmSkyDark=function(){var n=new Date();return isSkyDark(n.getFullYear(),n.getMonth()+1,n.getDate(),n.getHours()*60+n.getMinutes()+n.getSeconds()/60)};
var m=null;try{m=localStorage.getItem("tm-theme")}catch(e){}
document.documentElement.setAttribute("data-theme",m==="light"||m==="dark"?m:window.tmSkyDark()?"dark":"light");
})();`;
