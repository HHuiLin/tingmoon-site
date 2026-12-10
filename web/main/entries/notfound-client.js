import "../../shared/styles/tokens.css";
import "../../shared/styles/base.css";
import NotFoundPage from "../pages/NotFoundPage.svelte";
import data from "virtual:tingmoon-plain-data";
import { mountPage } from "./mount-page.js";

mountPage(NotFoundPage, data);
