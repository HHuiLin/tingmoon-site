import { render } from "svelte/server";
import ShufangPage from "../pages/ShufangPage.svelte";
import YiyangPage from "../pages/YiyangPage.svelte";
import LegalPage from "../pages/LegalPage.svelte";
import NotFoundPage from "../pages/NotFoundPage.svelte";
import GengxinPage from "../pages/GengxinPage.svelte";
import shufangData from "virtual:tingmoon-shufang-data";
import yiyangData from "virtual:tingmoon-yiyang-data";
import plainData from "virtual:tingmoon-plain-data";
import gengxinData from "virtual:tingmoon-gengxin-data";

const PAGES = {
  shufang: [ShufangPage, shufangData],
  yiyang: [YiyangPage, yiyangData],
  legal: [LegalPage, plainData],
  gengxin: [GengxinPage, gengxinData],
  notfound: [NotFoundPage, plainData],
};

export function renderPage(key, buildYmd) {
  const [Page, data] = PAGES[key];
  return render(Page, { props: { data, buildYmd } });
}
