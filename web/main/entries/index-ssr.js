import { render } from "svelte/server";
import LandingPage from "../pages/LandingPage.svelte";
import data from "virtual:tingmoon-main-data";

export function renderLanding(buildYmd) {
  return render(LandingPage, { props: { data, buildYmd } });
}
