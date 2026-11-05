// 用法：node tools/slim/build.mjs → 生成 vendor/antd-slim-5.24.9.min.js
// react / react-dom / dayjs 不打进去，直接用页面已经加载的全局那份
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
const here = fileURLToPath(new URL(".", import.meta.url));
const globals = { react: "React", "react-dom": "ReactDOM", dayjs: "dayjs" };
// 表格的“筛选/树选择”功能我们不用，但 antd 会把菜单和树整包带进来（约 100KB）；换成空壳
const stub = {
  name: "stub-unused",
  setup(b) {
    b.onLoad({ filter: /index[.]js$/ }, (a) => !/node_modules[/](antd[/]es[/](menu|tree)|rc-menu[/]es|rc-tree[/]es)[/]index[.]js$/.test(a.path.split(String.fromCharCode(92)).join("/")) ? undefined : ({
      contents: "const N=()=>null;N.Item=N;N.SubMenu=N;N.Divider=N;N.ItemGroup=N;N.DirectoryTree=N;N.TreeNode=N;export default N;export const Item=N,SubMenu=N,Divider=N,ItemGroup=N,MenuItem=N,MenuItemGroup=N,TreeNode=N,UnstableContext=N,Tree=N,DirectoryTree=N;",
      loader: "js",
    }));
  },
};
const shim = {
  name: "globals",
  setup(b) {
    b.onResolve({ filter: /^(react|react-dom|dayjs)$/ }, (a) => ({ path: a.path, namespace: "g" }));
    b.onResolve({ filter: /^react\/jsx-(dev-)?runtime$/ }, (a) => ({ path: a.path, namespace: "jsx" }));
    b.onLoad({ filter: /.*/, namespace: "g" }, (a) => ({ contents: `module.exports = window.${globals[a.path]};`, loader: "js" }));
    b.onLoad({ filter: /.*/, namespace: "jsx" }, () => ({ contents: `var R=window.React;exports.jsx=exports.jsxs=exports.jsxDEV=function(t,p,k){p=p||{};if(k!==undefined)p=Object.assign({},p,{key:k});var c=p.children;if(c===undefined)return R.createElement(t,p);var q=Object.assign({},p);delete q.children;return Array.isArray(c)?R.createElement.apply(R,[t,q].concat(c)):R.createElement(t,q,c)};exports.Fragment=R.Fragment;`, loader: "js" }));
  },
};
await build({
  entryPoints: [join(here, "entry.js")], outfile: join(here, "..", "..", "vendor", "antd-slim-5.24.9.min.js"),
  bundle: true, minify: true, format: "iife", globalName: "antd", target: "es2019",
  plugins: [stub, shim], define: { "process.env.NODE_ENV": '"production"' }, legalComments: "none", logLevel: "info",
});
