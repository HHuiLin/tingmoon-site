import "../../shared/styles/tokens.css";
import "../../shared/styles/base.css";
import ShufangPage from "../pages/ShufangPage.svelte";
import data from "virtual:tingmoon-shufang-data";
import { mountPage } from "./mount-page.js";

mountPage(ShufangPage, data);
