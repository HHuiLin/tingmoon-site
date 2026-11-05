# 临听月主站（tingmoon.com）

纯静态网站：`index.html`（首页）、`shufang.html`（书房）、`yiyang.html`（颐养）、`404.html`。

## 改东西前先看

- **页面里的样式和脚本是生成的，不要手改。** 样式改 `src/<页>/styles/`，脚本改 `src/<页>/ui/`，然后运行 `node tools/build-ui.mjs` 拼回页面。页面文字（标题、段落）直接改 `.html`。
- 为什么不分开加载：脚本、样式文件名不带版本号，浏览器会缓存，新页面配旧文件曾让八字站整页空白。所以拼进页面，不要改回外链。
- `assets/zhanghao.js`、`assets/zhanghao.css` 是八字站的账号组件，从八字站同步过来，不要在这里改。
- `refs/` 和 `preview-*.html`、`_phone-preview.html` 只是本机参考页，已在 `.gitignore` 里，不上线。

## 怎么跑、怎么测

```bash
python tools/serve.py 8793      # 本机预览，规则和线上一致
node tools/run-tests.mjs        # 自动检查，改完先跑
```

改了动画和交互，再按 `tools/验收清单.md` 在浏览器里点一遍。

## 上线

先推 GitHub（HHuiLin/tingmoon-site），再手动组装文件夹部署。收款码不推。
