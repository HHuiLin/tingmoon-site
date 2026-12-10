import "../../shared/styles/tokens.css";
import "../../shared/styles/base.css";
import LegalPage from "../pages/LegalPage.svelte";
import data from "virtual:tingmoon-plain-data";
import { mountPage } from "./mount-page.js";

mountPage(LegalPage, data);
