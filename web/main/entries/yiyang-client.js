import "../../shared/styles/tokens.css";
import "../../shared/styles/base.css";
import YiyangPage from "../pages/YiyangPage.svelte";
import data from "virtual:tingmoon-yiyang-data";
import { mountPage } from "./mount-page.js";

mountPage(YiyangPage, data);
