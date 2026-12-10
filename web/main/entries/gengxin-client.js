import "../../shared/styles/tokens.css";
import "../../shared/styles/base.css";
import GengxinPage from "../pages/GengxinPage.svelte";
import data from "virtual:tingmoon-gengxin-data";
import { mountPage } from "./mount-page.js";

mountPage(GengxinPage, data);
