import { themesFull, themesFor, themesPeek, paidSize, todayOf } from "./themes-full.js";
import { yearbookSample, yearbookFull, yearbookFor, yearbookPeek, yearbookSize } from "./yearbook.js";
import { plateFull, plateFor, platePeek, plateSize } from "./plate-full.js";
import { lifeFull, lifeFor, lifePeek, lifeSize } from "./life-book.js";
import { dayLine } from "./peek.js";

export const MODULES = {
  dayLine: { title: "日柱第一句", open: true, build: dayLine },
  todayOpen: { title: "今天", open: true, trial: true, build: (rep, sex, chart, opts) => todayOf(rep, opts) },
  themes: { title: "四个生活主题 · 完整版", build: themesFull, forSkus: themesFor, peek: themesPeek, size: paidSize },
  plate: { title: "完整命盘", build: plateFull, forSkus: plateFor, peek: platePeek, size: plateSize },
  yearBook: { title: "2027 丁未年书", build: yearbookFull, forSkus: yearbookFor, peek: yearbookPeek, size: yearbookSize },
  life: { title: "一生命书", build: lifeFull, forSkus: lifeFor, peek: lifePeek, size: lifeSize },
  sample: { title: "年书样章", open: true, build: yearbookSample },
};
