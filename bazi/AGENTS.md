# 白话命书（bazi.tingmoon.com）

Cloudflare Pages：静态试算页 + `functions/` 服务端接口 + D1 数据库。这是 `tingmoon-site` 仓库里的 `bazi/` 目录，主站在上一级。动手前先读上一级的 `README.md`。

## 哪些文件是生成的，不要手改

- `try.html`：样式在 `src/styles/` 改，界面脚本在 `src/ui/` 改，然后 `node tools/build-ui.mjs` 拼回去。脚本和样式特意拼在页面里，不要改成外链（浏览器缓存新页面配旧文件，曾让整页空白）。
- `dist/`：`node tools/build-site.mjs` 生成，是真正发布的内容。
- `vendor/zhanghao.*`：从上一级 `assets/zhanghao.*` 同步，不要在这里改；`server/shelf-books.js` 从上一级 `assets/shufang.json` 同步，用 `node tools/sync-shelf-books.mjs`。
- `sample.html` 是手写的静态样张，不是产品页。

## 目录

- `engine/`：排盘引擎（日历、节气、四柱用 tyme4ts）。
- `paid/`：付费逻辑，只在服务器上跑，不会发到网站。结构见 `paid/README.md`。
- `functions/api/`：接口。`server/`：服务端共用代码。
- `migrations/`：数据库迁移。

## 怎么跑、怎么测

```bash
node tools/dev-server.mjs        # 本机预览，打开 http://localhost:8792/try.html
node tools/run-tests.mjs         # 全部测试（在 bazi/ 里跑），约 7 分钟，最慢的是 account 和 security
```

## 写文字和做设计

**动手前先读完**上一级 `README.md` 的“写文字和做设计的规则”整节，包括“补充：写作和设计细则”和“踩过的坑”；写任何文字、改任何页面之前都要读，写完逐条对照。这里是三条要点：

1. 使用自然、日常的中文，避免过度拟人化或网感过强的动词。禁止吃（参考图/输入）、吐（结果/输出）、盯（功能/特性）、画面撞、筛（结果/图片）、喂、啃、喷等身体感强的动词。过程用读取、生成、输入、输出、筛选、冲突。语气清晰、平实，不追求生动或种草感。真的在说吃饭时照常写。
2. 像 Linear 的网站或 Apple Notes 一样：简单目的，简单架构，简单设计，简单实现。删除标语、辅助文本和次要标签。页面要靠它们才有意义，就修复布局。付费按钮上的字数、12356 热线和免责声明、付款金额和订单号要保留。
3. 每个决定都同时提升用户体验（UX）、开发者体验（DX）和代理体验（AX），而不破坏任何东西。

## 不许动

框架、字体、颜色不许变。

## 上线

随主站一起推 `HHuiLin/tingmoon-site`（旧的 `bazi-cece` 仓库已停用）。部署：`node tools/build-site.mjs`，再 `wrangler pages deploy dist --project-name bazi-cece --branch main`。
