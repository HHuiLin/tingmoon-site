# 白话命书（bazi.tingmoon.com）

Cloudflare Pages：静态试算页 + `functions/` 服务端接口 + D1 数据库。动手前先看 `../出过的问题与避坑清单.md`。

## 哪些文件是生成的，不要手改

- `try.html`：样式在 `src/styles/` 改，界面脚本在 `src/ui/` 改，然后 `node tools/build-ui.mjs` 拼回去。脚本和样式特意拼在页面里，不要改成外链（浏览器缓存新页面配旧文件，曾让整页空白）。
- `dist/`：`node tools/build-site.mjs` 生成，是真正发布的内容。
- `vendor/zhanghao.*`：从主站账号组件同步，不要在这里改。
- `sample.html` 是手写的静态样张，不是产品页。

## 目录

- `engine/`：排盘引擎（日历、节气、四柱用 tyme4ts）。
- `paid/`：付费逻辑，只在服务器上跑，不会发到网站。结构见 `paid/README.md`。
- `functions/api/`：接口。`server/`：服务端共用代码。
- `migrations/`：数据库迁移。

## 怎么跑、怎么测

```bash
node tools/dev-server.mjs        # 本机预览，打开 http://localhost:8792/try.html
cd tools && npm test             # 全部测试，约 7 分钟，最慢的是 account 和 security
```

## 不许动

框架、字体、颜色不许变。改界面文字之前，先想这段文字是否真的需要。

## 上线

只推 GitHub `HHuiLin/bazi-cece`。文件在最外层，不要提交到本地空 main。
