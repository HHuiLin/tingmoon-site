# 白话命书（linyii.xin/bazi/）

Cloudflare Pages：静态试算页 + `functions/` 服务端接口 + D1 数据库，和主站部署在同一个项目里（地址 `/bazi/`，接口 `/api/`）。这是 `tingmoon-site` 仓库里的 `bazi/` 目录，主站在上一级。动手前先读上一级的 `README.md`。

## 哪些文件是生成的，不要手改

- `try.html`：样式在 `src/styles/` 改，界面脚本在 `src/ui/` 改，然后 `node tools/build-ui.mjs` 拼回去。脚本和样式特意拼在页面里，不要改成外链（浏览器缓存新页面配旧文件，曾让整页空白）。
- 发布的内容在仓库根目录的 `dist/bazi/`：在根目录 `node tools/build-main.mjs` 时一起生成（只要白话命书就 `node tools/build-site.mjs`）。构建时在应用前面加上搬入脚本（`web/shared/lib/bazi-move.js`），界面脚本等它搬完再启动。
- 登录组件用主站那一份 `/assets/zhanghao.js`，这里没有副本；`server/shelf-books.js` 从上一级 `assets/shufang.json` 同步，用 `node tools/sync-shelf-books.mjs`。

## 目录

- `engine/`：排盘引擎（日历、节气、四柱用 tyme4ts）。
- `paid/`：付费逻辑，只在服务器上跑，不会发到网站。结构见 `paid/README.md`。
- `functions/api/`：接口。`server/`：服务端共用代码；接口的回复、读请求、跨站头都用 `server/http.js`，命盘格式检查用 `server/chart-check.js`。
- 付费内容能不能看只在 `paid/entitlement.js` 判断，只认这台设备买过的项目（旧的次数、积分、会员积分、邀请换次数 2026-11-24 已删）。
- 页面调接口只用 `src/ui/10-account.js` 的 `api()`；命盘摘要只用 `engine/bazi-core.js` 的 `chartKeyOf`（页面和服务器同一个）。
- `src/ui/02-hooks.js`：`useEffect` 只写在这里、`03-controls.js` 和 `35-motion.js`。业务代码按用途用这里的函数（取数据 `useAsync`、订阅事件 `useListen`、参数变了清状态 `useResetWhen` 等），都不合适就在这里加一个名字说清用途的新函数。`tools/test-ui-build.mjs` 会查。
- `src/ui/35-motion.js`：动效组件；弹簧、虚化阶梯、错峰封顶、拖动的起手阈值和松手速度在仓库根目录的 `assets/tanhuang.js`（两个站共用，构建时拼在界面脚本最前面）；`src/styles/00-motion.css`：换内容的进场配方和全站的按下缩放。新界面的动效从这两处取，写法见上一级 README“界面”一节。
- `src/ui/03-controls.js`：全站的按钮、输入框、选择器、标签、弹窗、滚轮选择器（`Wheel`）、底部面板（`Sheet`）、折叠（`Fold`）、提示条、卡片、表单（样式 `src/styles/00-controls.css`）。不用组件库，新界面先用这里的。
- `migrations/`：数据库迁移。

## 怎么跑、怎么测

每个功能怎么点到、要准备什么状态（有命盘、买过某项、在本机批单），查上一级的 `功能地图.md`。

```bash
node tools/dev-server.mjs        # 只开白话命书，打开 http://localhost:8792/bazi/（和主站一起看用根目录的 npm run preview）
node tools/run-tests.mjs         # 全部测试（在 bazi/ 里跑），各文件同时跑，约 15 秒
node tools/run-tests.mjs page    # 只跑页面检查：用电脑上的 Chrome/Edge 打开页面，手机、电脑宽度各点一遍
```

改完 `engine/` 里的任何文件，跑 `node tools/inline-engine.mjs` 把引擎重新打包进 `try.html`。`run-tests.mjs` 先跑 ui-build，再生成 `dist/`：生成会重写 `try.html`，不能和读 `try.html` 的测试同时跑。`tools/test-kit.mjs` 要是测试文件的第一个 import，它要在产品代码运行前把时钟调好。看反馈用 `wrangler d1 execute --command`，不用 `--file`。

## 排盘口径

- 年柱、月柱按真实时刻（立春、节气）换，日柱、时柱按真太阳时；23 点以后是夜子时，日柱算第二天（都有测试）。
- 夏令时只处理中国 1986–1991 年，1940 年代的不处理。均时差用 NOAA 近似式，误差约半分钟。
- 神煞每种只取一种通行查法：阴干不取羊刃；勾绞取“阳男阴女勾在后三位”；五行正印没做。
- 格局用子平法。扶抑看两个阈值 55% 和 45%，单一五行超过 60% 不下结论。
- `cities.js` 经纬度精度 0.1 度。`regions.js` 由 `tools/build-regions.mjs` 生成（数据来自阿里云 DataV），不要手改。
- `engine/` 里的文件会发到网站上，只放免费内容，付费文字放 `paid/`。
- 页面和服务器共用 `engine/catalog.js` 和 `chartKeyOf`，价目、开通规则、命盘摘要只在这里改。

## 写文字和做设计

**动手前先读完**上一级 `README.md` 的“写文字和做设计的规则”整节，包括“补充：写作和设计细则”和“踩过的坑”；写任何文字、改任何页面之前都要读，写完逐条对照。这里是四条要点：

1. 使用自然、日常的中文，避免过度拟人化或网感过强的动词。禁止吃（参考图/输入）、吐（结果/输出）、盯（功能/特性）、画面撞、筛（结果/图片）、喂、啃、喷等身体感强的动词，扛、砸、拽、咬、揪、掐、捅也算。不用争、竞争、争取、抢、吵、较劲这类对立的说法，写成“对手多”“好胜心强”“想要”“有分歧”“担事”。不教读者怎么看盘：不写“就从这五种里数”“最能看出……”“整份报告都从它出发”这类交代看法、数法的句子，正文和名词解释都一样。过程用读取、生成、输入、输出、筛选、冲突。语气清晰、平实，不追求生动或种草感。真的在说吃饭时照常写。
2. 像 Linear 的网站或 Apple Notes 一样：简单目的，简单架构，简单设计，简单实现。删除标语、辅助文本和次要标签。页面要靠它们才有意义，就修复布局。付费按钮上的字数、12356 热线和免责声明、付款金额和订单号要保留。
3. 写成看过这两张命盘的人在说话：原因确定就说具体的五行、十神，不写“可能”；不交代分析过程，不讲课，不排高下；不布置作业，也不留建议；每一句都要从命盘来，不拿天气、吃饭、睡觉、聚会凑情形；不写做了会怎样、这样算好、以后回头看。交稿前在仓库根目录跑 `node tools/check-writing.mjs <样稿.md>` 验收（词表在 `tools/writing-rules.mjs`，正文验收在 `tools/check-voice.mjs`）。每个命盘依据只在一节讲，用同一个算法（合盘见 `Claude 工作/临听月-合盘依据对照表.md`）。
4. 每个决定都同时提升用户体验（UX）、开发者体验（DX）和代理体验（AX），而不破坏任何东西。
5. 代码不写注释：要解释就改名字、拆函数或写测试，前因后果写进提交说明。例外和清理办法见上一级 README。

## 不许动

框架（React）、字体、颜色不许变，不再加组件库。

## 上线

随主站一起推 `HHuiLin/tingmoon-site`（旧的 `bazi-cece` 仓库已停用），也和主站一起部署：在根目录 `node tools/build-main.mjs`，再在 `bazi/` 里 `wrangler pages deploy --branch main`。旧地址 `bazi.linyii.xin` 只留搬家页 `move.html`，见上一级 README 的“上线”。
