# 临听月（tingmoon.com 主站 + bazi.tingmoon.com 八字站）

一个仓库，两个网站，各自独立部署：

| 位置 | 是什么 | 部署到 |
|---|---|---|
| 根目录（`index.html`、`shufang.html`、`yiyang.html`、`404.html`、`assets/`） | 主站，纯静态页 | Cloudflare Pages 项目 `tingmoon-site` |
| `bazi/` | 八字站（白话命书）：试算页 + 服务端接口 + 数据库 | Cloudflare Pages 项目 `bazi-cece` |

八字站的说明在 `bazi/AGENTS.md`。动手前先看 `../出过的问题与避坑清单.md`。

## 两边共用的东西（只在一处改）

- 颜色和字体：只改 `assets/sheji.css`。改完在仓库根目录跑一次 `node tools/build-ui.mjs`，主站和八字站一起拼好。
- 账号组件：改 `assets/zhanghao.{js,css}`，再在 `bazi/` 里跑 `node tools/sync-zhanghao.mjs`。
- 微信号：`assets/lianxi.js` 的 `WEIXIN` 和 `bazi/wrangler.jsonc` 的 `SUPPORT_WECHAT` 要一样。
- 书房书单：改 `assets/shufang.json` 后，在 `bazi/` 里跑 `node tools/sync-shelf-books.mjs`，再部署八字站。
- 节气和干支：来源是 `bazi/engine`，主站的 `tools/make-jieqi.mjs` 从那里算。

这几样有没有对上，`npm test` 里的 `shared` 一项会检查，不一致会直接说怎么补。

## 改主站前先看

- **页面里的样式和脚本是生成的，不要手改。** 样式改 `src/<页>/styles/`，脚本改 `src/<页>/ui/`，然后运行 `node tools/build-ui.mjs` 拼回页面。页面文字（标题、段落）直接改 `.html`。
- 为什么不分开加载：脚本、样式文件名不带版本号，浏览器会缓存，新页面配旧文件曾让八字站整页空白。所以拼进页面，不要改成外链。改了 `assets/` 里单独引用的脚本或样式，要在页面里的引用地址后加版本号（如 `yue.js?v=3`），否则腾讯云 EdgeOne 会继续给访客旧文件。
- `refs/` 和 `preview-*.html`、`_phone-preview.html` 只是本机参考页，已在 `.gitignore` 里，不上线。

## 怎么跑、怎么测

```bash
python tools/serve.py 8793      # 主站本机预览，规则和线上一致
npm test                        # 主站检查 + 两边共用文件是否一致 + 慢字体检查（要用电脑上的 Edge/Chrome），约 20 秒
npm run test:bazi               # 八字站全部测试，约 7 分钟
npm run test:all                # 两边都测
```

改了动画和交互，再按 `tools/验收清单.md` 在浏览器里点一遍。

## 上线

先推 GitHub（`HHuiLin/tingmoon-site`，一个仓库管两个站），再分别部署：

- 主站：手动组装“该上线的文件”文件夹（根目录页面、`_headers`、图标、`jieqi.ics`、整个 `assets/`；不要 `src/`、`tools/`、`refs/`、`bazi/`、`.md`），用 `wrangler pages deploy` 发到 `tingmoon-site`。
- 八字站：在 `bazi/` 里 `node tools/build-site.mjs`，再 `wrangler pages deploy dist --project-name bazi-cece`。
- 收款码 `bazi/share/alipay-qr.png` 不推 GitHub（已在 `bazi/.gitignore`）。部署后在 EdgeOne 点“清除缓存”。
- 旧的 `HHuiLin/bazi-cece` 仓库已停用，只作存档，别再往里推。

## 字体

- 正文宋体切成“常用字”和“其余字”两份，所有字体文件名里带内容指纹，缓存一年（`_headers`）。**不要手改 `assets/` 里的字体文件。**
- 改了页面文字，或换了字体原件：`python tools/split-fonts.py`（原件在 `tools/fonts/`，不上线）。要重新从谷歌取字，用 `python tools/make-fonts.py`，它结束时会自动跑切分。
- 页面里的字体声明、预加载标签都是这个脚本改写的，改完记得 `npm test`。
