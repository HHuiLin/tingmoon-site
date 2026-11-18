# 付费内容

这个文件夹里的代码**只在服务器上运行**（Cloudflare Pages Functions），不会发到网站上。`tools/build-site.mjs` 只复制试算页、`engine/`、`vendor/`，不复制这里。

## 结构

| 文件 | 做什么 |
|---|---|
| `registry.js` | 付费模块登记表。加一种新的付费分析，就在这里登记一个模块 |
| `entitlement.js` | 权限检查。所有模块都只走这一个口子，登录和额度都在这里判断 |
| `account.js` | 账号和额度：登录状态、密码、验证码、订单、加减额度 |
| `themes-full.js` | 第一个模块：四个生活主题的完整版 |
| `plate-full.js` | 模块 `plate`：完整命盘的解释文字 |
| `content/` | 写好的固定文字，这是唯一的来源。每条有 `id`、`body`、`src`、`ok`，没审定的不上线。审稿用 `tools/content-md.mjs` 导出、导入和审定，规则见 `content/index.js` 和 `tools/check-content.mjs` |
| `yearbook.js` | 模块 `sample`（免费样章）和 `yearBook`（整本年书） |
| `../functions/api/content/[module].js` | 统一入口 `POST /api/content/<模块>`：检查命盘格式 → 检查权限 → 生成内容 |

免费内容在 `engine/themes.js`（公开）。完整版的文字只在这里，页面源代码里看不到。

## 免费和付费的分界

- **免费**：说"你是什么样"。每个主题一句倾向 + 两句日常表现和能做的一步 + 一条命盘依据；另有"你性格里的 10 种倾向"（10 种十神各占多少分量、最重的两个用得好和用过头时什么样）和"不顺的时候"一节（通常卡在哪、先做什么、做什么能缓过来、现在这段大运在哪），让客户看出是按自己的命盘写的，难的时候也有一点安慰。
- **付费**：说"具体怎么做、什么时候"。每天一句“今天”（买了以后放在页面最上面）；不顺的时候每一种难事都能选来看（免费只能选一种，走免费模块 `scene`）；遇到难事你会怎么想（按 10 种十神的分量）；今年 12 个月逐月宜什么（按节气分月，只说力气花在哪，不预言事件）；每个主题展开细讲、不顺的时候怎么办、优势、留意、建议、重点大运、今年；每 10 年的事业、感情和心态；"不顺的时候"完整版（哪几段要多花些力气、怎么准备、写给你的话）。
- 很多人是在不顺的时候来看的。写"不顺的时候"相关文字：只陪着想，不打包票说"会好起来"；页面上始终留着心理援助热线。
- 以后新模块也按这条线分：免费部分要能证明"这是你的"，付费部分给深度和时间点。

## 账号和额度

代码在 `account.js`（登录、验证码、额度、订单）和 `../functions/api/account/[action].js`（接口），数据表在 `../migrations/0006_accounts.sql`，测试是 `tools/test-account.mjs`。

- **规则**：开放后所有功能都要登录（排盘、选难事、完整版、双人匹配；示例命盘不用）。解锁一张命盘的完整版扣 1 次额度，之后这张命盘一直能看，换设备也行。只有点“解锁”才扣。
- **登录方式**：邮箱 + 6 位验证码注册，邮箱 + 密码登录，验证码重设密码。连错 5 次锁 15 分钟。
- **旧套餐已停售（2026-11）**：现在只卖 `engine/catalog.js` 里的项目。`POST order` 默认回 410，只有测试环境设 `LEGACY_PACKS=1` 才放行。已买的次数和积分照常能用，下面保留的是旧规则。
- **旧套餐的价格**：都在 `account.js` 的 `PACKS`。八字次数在 `users.credits`，合盘次数在 `extra_credits`（kind = pair）。
- **月会员（共享积分）**：旧会员有普通和高级两档（积分和价格见 `PACKS` 的 `m1`、`m2`），账号第一次开通时按 `firstFen` 的首充价，之后恢复原价。一个月一个周期（`member_periods`），到期积分作废不累积；提前续费新周期接在当前周期结束后。解锁时先扣积分（积分数见 `COSTS`），不够再扣对应次数，都不够才提示购买。首充资格：没成功付过会员的钱，也没有“说付好了”的会员单；重新下单会作废没付款的旧会员单。
- **合盘的付费内容**：`pair-full.js`，由 `functions/api/pair/[[path]].js` 调用（不走 registry），权限和额度同样走 `entitled`，`COSTS.pair`。测试：`node tools/test-member.mjs`。
- **页面上的门和服务器上的门**：排盘和双人匹配在浏览器里计算，登录只拦在页面上，懂技术的人绕得过去；完整版和选难事的文字在服务器上，绕不过去。

弹窗（`AcctDialog`）：电脑上居中，从点击的位置由模糊展开，关闭时反向；手机上从底部升起，和日期选择面板一致。

## 现在的价格

价目只改 `engine/catalog.js`，页面和服务器都读它，这里不抄金额。2026-11-11 前按旧价开通的月会员，到期前照旧多含完整命盘、今年每个月、四主题和现在这段，见 `LEGACY.monthOld`。家人包不设期限。上线前先对远程 D1 跑 `0018`、`0019`。

## 现在的状态

- 线上：`wrangler.jsonc` 里 `ACCOUNT_OPEN` 是 `1`，登录已开放。排盘、阅读和付款不用登录（付款走 `sku-pay.js` 的设备凭证）；书房发言、反馈、邀请要登录。
- 本机默认：`PAID_PREVIEW=1`，不用登录，有"预览完整版"按钮。
- 本机走真实流程：launch.json 的 `bazi-pay`（环境变量 `ACCOUNT=1`，端口 8797）。主站的本机预览要连它时，在控制台设 `localStorage.tmIdPort = "8797"`（账号组件默认连 8794）。验证码打印在服务器窗口里，有"模拟付款"。

## 全站统一登录（2026-11-04）

一个账号管临听月所有页面：主站、书房、颐养、八字。账号后台还是这套（`account.js` + `functions/api/account/[action].js`），变的是三件事：

- **登录凭证全站通用**：cookie 改名 `tm_session`，`Path=/`，线上由环境变量 `COOKIE_DOMAIN=.tingmoon.com` 加上 `Domain`，所有子站都带着它。本机不设就只认当前地址。
- **允许主站跨页面调用**：`server/origin.js` 的 `corsHeaders`，只对 `https://*.tingmoon.com` 回 `Allow-Origin` 并允许带凭证；本机测试模式（`MAIL_DEV=1`）才放行 localhost。账号接口会回应 OPTIONS 预检。
- **登录界面只有一份**：源文件在主站 `tingmoon-site/assets/zhanghao.js` + `zhanghao.css`（原生写法，不依赖 React/antd）。主站三页各引用一行；八字站用 `node tools/sync-zhanghao.mjs` 同步到 `vendor/`（`build-site.mjs` 会自动先同步）。**改了组件，主站和八字站都要重新部署。**

八字页（`try.html`）不再有自己的登录弹窗：`askLogin` 直接调 `TmId.login()`，顶栏账号按钮调 `TmId.panel()`，买额度弹窗留在八字里（面板里的“买额度”调 `TmId.onBuy`；主站上则跳 `bazi.tingmoon.com/?mai=1`）。

“我的账号”面板（`TmId.panel()`）：额度、邀请朋友（进度、专属链接、换额度）、账号设置（改密码、改邮箱，都要再输现在的密码）、条款与隐私链接（指向 `legal.html` 的锚点 `#account` `#privacy` `#refund`）、退出登录。改密码会让其他设备退出；改邮箱的验证码发到新邮箱，复用注册验证码的规则（新邮箱已被注册时不发信、回复一样）。

### 安全加固（2026-11-04 安全检查后）

- **登录失败按邮箱统一计数**（`loginBlocked` / `noteLoginFail`，存在 `rate_limits`，只存摘要）：连错 5 次锁 15 分钟，注册过没有都一样，没法靠“被锁了”探测谁注册过；重设密码成功后清零。
- **提醒邮件**（`sendNotice`）：改密码、重设密码、改邮箱成功后发给邮箱（改邮箱发给旧邮箱，新邮箱只露前两位）。不写验证码、不放链接，发不出去不影响操作。
- **退出其他设备**：`logout-others`，只留当前这一台。
- **`ORIGIN_SECRET` 必须设**：没设时请求头里的客户端 IP 能被伪造，按来源限流形同虚设（实测）。`admin-orders` 的回复里有 `guard`，是 `false` 就说明线上没设。
- **三个口令分开（2026-11-12）**：`ADMIN_TOKEN` 只管开通和撤回；书房后台用 `SHELF_ADMIN_TOKEN`；限流摘要的盐用 `RATE_SALT`。后两个没设时沿用 `ADMIN_TOKEN`，所以先部署再加变量也不会出错。加了 `RATE_SALT` 的那一刻，限流和登录失败的计数会从零开始。
- **前 7 天的“今天”由服务器记（2026-11-12）**：`sku-pay.js` 的 `trialOpen`，表是 `migrations/0020_today_trials.sql`。`todayOpen` 要带设备凭证 `holder`，过了 7 天回 402、`need: "sku"`。改浏览器里的日期不管用；清掉浏览器数据会换一个凭证，等于一台新设备，不登录拦不住，所以每个来源每天最多开始 20 个新试用。**上线前先对远程 D1 跑 `0020`**；忘了跑也不会打不开，只是不限天数。
- **同时最多 2 台设备（2026-11-18，原来是累计 5 台）**：`engine/catalog.js` 的 `DEVICES`，页面提醒、条款和服务器都读它。一组购买＝下单那台加上凭订单号、兑换码并进来的设备。新设备找回后超过 2 台，最早打开的那台自动退出（`sku-pay.js` 的 `takeSeat`），不用人工清；被顶掉的设备下次打开网页，会弹出“兑换或找回”并说明原因（`mine.outAt`），再输一次订单号或兑换码就能回来，这时又顶掉另一台。下单那台被顶掉时，组名换成留下的那台（`renamePurse`）。每张订单每天最多并进 4 次（`SEAT_DAY`），超了回 409、代码 `device_limit`。每台设备什么时候并进来记在 `migrations/0022_sku_seats.sql`；没跑这条迁移时不限设备数，找回照常。有新设备并进来时给留的邮箱发提醒，顶掉了设备会写明。怀疑订单号被人拿去用时，人工清：`curl -X POST https://bazi.tingmoon.com/api/account/reset-devices -H "authorization: Bearer <ADMIN_TOKEN>" -H "content-type: application/json" -d '{"orderId":"订单号"}'`，只留组名那台。

### 上线要多做的配置（顺序别反）

1. **DNS**：Cloudflare 里给 `id` 加记录，指向和 `bazi` 一样的 EdgeOne 域名；EdgeOne 里加 `id.tingmoon.com` 站点，规则和 `bazi.tingmoon.com` 一样（回源 `bazi-cece.pages.dev`、写入 `X-Tm-Origin-Secret` 和 `X-Tm-Client-IP`，`/api/*` 不缓存）。
2. **Cloudflare 的 `wrangler.jsonc`**：`vars` 里加 `"COOKIE_DOMAIN": ".tingmoon.com"`。
3. 部署八字站（`bazi-cece`），EdgeOne 清缓存；再部署主站（`tingmoon-site`，`_headers` 的 `connect-src` 已加 `https://id.tingmoon.com`）。
4. 实测：主站登录 → 去八字站不用再登；退出后两边都退出；手机上 Safari 也试一次（`SameSite=Lax` 在同一个 tingmoon.com 下的子站之间照常带）。
5. 主站先部署、`id` 还没通时，登录按钮会连不上（按钮会隐藏，因为读不到账号状态），不会弄坏页面。

## 邀请换额度

- 每个账号有一条专属链接 `https://bazi.tingmoon.com/?yq=邀请码`，分享卡的二维码和“邀请好友填写”也都带上它。
- 朋友通过链接注册、验证邮箱才算一位。同一个邮箱只算一次（去掉 `+别名`，Gmail 还去掉点）。
- 每 3 位换 1 次额度，每月最多换 5 次（北京时间），在 `account.js` 的 `INVITE_NEED`、`INVITE_MONTH_MAX` 改。没换完的人数留到下月。
- 发出去的文字不提奖励：微信不让诱导分享。
- 防不住换不同邮箱刷，所以有每月上限；真被刷了，查 `invites` 表，按条款取消额度。

## 防刷和防抓取

攻击测试是 `tools/test-security.mjs`（假的邮件服务，不会真发信），改了账号、付款或内容接口都要跑。

- **限流：** 同一来源每小时：验证码 5 次、登录 20 次、注册 10 次、内容 120 次、反馈 60 次。同一邮箱每天最多 5 封。限流表只存摘要，不存 IP 和邮箱原文。
- **选难事：** 服务器限制每张命盘一种、每账号每天 10 张新命盘。
- **反馈：** 开放后只收登录用户的，只接受固定选项，没有自由文本。网站本身不接 AI，用户的话不会进任何模型，所以“投毒”主要防假反馈。
- **robots.txt：** 声明拒绝 AI 爬虫，只有守规矩的会听。
- **只收 EdgeOne 转来的：** `functions/api/_middleware.js` 要求请求带 `X-Tm-Origin-Secret`，值等于加密变量 `ORIGIN_SECRET`。EdgeOne 规则引擎对 `bazi.tingmoon.com`、`bazi-cn.tingmoon.com` 用“修改 HTTP 回源请求头 → 设置”写入这个头，并把 `X-Tm-Client-IP` 设成客户端 IP 变量。**顺序不能反：** 先配 EdgeOne，再设变量并部署，否则正式网址的接口全被拒。出问题就删掉 `ORIGIN_SECRET` 再部署。
- **已知缺口：** 免费内容在浏览器里，本来就能被抓；真正保护的是付费文字。换不同真实邮箱的批量注册只能靠每月兑换上限和每天发信总量兜底。

## 开放步骤

没配好发信时，`ACCOUNT_OPEN=1` 也不生效（`accountOpen`），因为开放后所有功能都要登录，发不出验证码等于整站不能用。

1. 对远程 D1 跑 `migrations/` 里的 `0006` 到 `0009`。
2. 部署一次，开关先不开，确认线上和以前一样。
3. 密钥在 Cloudflare 后台加（Workers & Pages → bazi-cece → Settings → Variables and Secrets → Add，选 Encrypt）：`RESEND_API_KEY`、`ADMIN_TOKEN`（长随机串）。
4. 不保密的设置在 `wrangler.jsonc` 的 `vars`（后台改不了）：`MAIL_FROM`（发件域名是 Resend 上验证的 `mail.tingmoon.com`）、`DAILY_MAIL_MAX`、付款联系方式。在这里加 `"ACCOUNT_OPEN": "1"` 后部署，到 EdgeOne 清缓存。
5. **开放后马上实测**，本机测不出来：真实邮件能否收到（QQ、163 邮箱都试，看垃圾箱）；PBKDF2 10 万次在 Cloudflare 免费版的 CPU 限额下能否跑完；Set-Cookie 经过 EdgeOne 能否到浏览器；有问题就从 `wrangler.jsonc` 删掉 `ACCOUNT_OPEN` 再部署一次，立刻退回不用登录。

条款页是 `legal.html`，初稿，开放前要确认退款规则和联系方式。

## 人工开通额度

下单页显示支付宝收款码（`ALIPAY_QR`，图片放 `share/alipay-qr.png`，不进仓库，只随部署上传）。用户付款并备注订单号，点“我已付款”后发信通知 `NOTIFY_EMAIL`（加密变量）。点“我已付款”不加额度，开通只能由人确认。

**平时在 Telegram 机器人里点开通**，核对支付宝到账金额和备注后点两下。`admin.html` 不随网站发布（`tools/build-site.mjs`），只在本机用。也可以用命令：

```bash
curl -X POST https://bazi.tingmoon.com/api/account/grant -H "authorization: Bearer <ADMIN_TOKEN>" -H "content-type: application/json" -d '{"orderId":"订单号"}'
```

同一张订单只会加一次。以后接微信支付时，在收款回调里验签后调用 `grantOrder` 就行，其他不用改。

### 撤回开通（开错了、退款了）

- **联系方式只是可选的**：付款后等核对时，页面给“复制微信号”和 Telegram 两个入口（`askLink` 带签名订单号，机器人认出订单、不用答题、开通后告诉对方）。很多人打不开 Telegram，开通不依赖用户联系，网页每 4 秒自己查一次。付款时留了邮箱的，开通时会收到一封开通邮件（`mailGranted`）。
- **网页上的开通提醒**：点“我已付款”后，订单记在浏览器的 `localStorage`（`bazi-pay-wait`，最多 5 张，7 天后不再查）。`src/ui/15-buy.js` 的 `settleWait` 在后台查：头 3 分钟每 4 秒，20 分钟内每 20 秒，之后每分钟，回到网页时马上查。查到开通时付款窗口关着，就打开窗口停在“已开通”那一屏；看过就删掉记录。`sku-status` 每个 IP 每小时 600 次，网页查的次数要远低于它（`test-sku-pay` 会核对），不然等开通时会被拦住、查不到。
- **Telegram 机器人里**：点“核对好了，开通”并确认后，消息下面会留一个“**撤回这次开通**”按钮，点两下（防手滑）就扣回；撤回后会告诉你扣回了多少、有多少已被用掉没法扣回。
- **命令行**：`curl -X POST https://bazi.tingmoon.com/api/account/revoke -H "authorization: Bearer <ADMIN_TOKEN>" -H "content-type: application/json" -d '{"orderId":"订单号","note":"退款"}'`，查单用 `admin-order`，会显示 `revokedAt`。
- **规则**（`paid/account.js` 的 `revokeOrder`）：
  - 同一张订单只能撤回一次，放在一个事务里，连点也只扣一次，所以不会重复扣。
  - 扣回这张订单当初加的额度：八字次数（`users.credits`）、合盘次数（`extra_credits`）；会员单直接删掉那个周期，剩下的积分作废。
  - **额度已经被用掉一部分时，只扣剩下的，不会扣成负数**；没法扣回的数量记在 `order_revokes.shortfall`，机器人也会如实告诉你。
  - 已经用额度解锁的命盘**不会收回**（那是用户已经享受过的）。
  - 撤回的会员单不再算“付过钱”，所以用户恢复首充价资格。
  - 每次撤回都留一条 `credit_log`（`revoke` / `revoke-pair` / `revoke-member`）。
- **没做的**：撤回并不会真的把钱退给用户，退款要你在支付宝里手动退；撤回会员时如果后面还排着续费周期，后面的周期不会自动前移。
- 数据表是 `migrations/0012_order_revokes.sql`（只新增一张表，不改 `orders`）。**上线顺序：先对远程 D1 跑这条迁移，再部署八字站和机器人**，因为首充资格的判断会查这张表。

## 兑换码（2026-11-18）

在小红书、闲鱼卖码，客人在网站上兑换，不用人工核对付款。代码在 `redeem.js`，数据表是 `migrations/0021_redeem_codes.sql`，测试是 `tools/test-redeem.mjs`。

- **能做码的商品**：`engine/catalog.js` 里带 `shop` 的项目（全部大运、一生命书、年书、年会员、两种家人包）。`shop` 是平台售价，按 0.6% 抽成倒推，扣完不少于网站价；年书预售期内用 `early.shop`。改价格只改这一处。补差价、第二本年书、命盘、合盘、月会员不做码，留在网站上付。
- **码的样子**：`XXXX-XXXX-XXXX`，规则在 `engine/catalog.js` 的 `normCode`，网页和服务器共用。去掉了 0、O、1、I、L，第一位不是 T（不会和订单号混），最后一位是校验位，打错的码在网页上直接提示，不问服务器。服务器只存摘要和最后 4 位。
- **兑换**：定价窗口左下角“兑换或找回”，和订单号找回是同一个框（`TM` 开头的当订单号）。先问一次 `sku-redeem`，只回这是什么、要不要绑盘、这张盘买过低档会多付多少（`credit`），不用掉码；点“兑换到这张盘”才用掉（`confirm: true`）。全部大运、一生命书、年书绑当前这张盘，会员和家人包不绑盘。
- **兑换出来的是一张已开通的订单**，按网站价记账（`amount_fen`），平台售价记在码上（`sale_fen`）。之后年会员领书、家人包、换设备、撤回都和网站上买的一样。
- **换设备**：在新设备上再输一次同一个码，等于用订单号找回，规则和上面“同时最多 2 台设备”一样。
- **后台，平时用 Telegram 机器人**：和 @LinTingMoon_bot 私聊（只认管理者本人，管理群里发会提示去私聊）。
  - `/make 一生命书 20 xhs-life-1`：生成一批，码放在一个 .txt 文件里发过来，一行一个，传到平台的自动发货；传好后点“已上传，删掉这份文件”。消息正文和日志里不写码。一次最多 200 个。
  - `/code 码`：查批次、有没有兑换、兑换出的订单号。没用过的有“作废这个码”按钮（点两次）；已兑换的有“撤回这次开通”按钮。
  - `/voidbatch 批次`：整批作废没用过的码，比如一批码外泄。
  - `/codes`：对账，每批生成、兑换、作废多少，已兑换的按平台售价合计。
  - 机器人代码在 `../../lintingmoon-contact/src/codes.js`，调这里的 `code-make`、`code-find`、`code-void`、`code-stats`，带 `BAZI_ADMIN_TOKEN`。
- **后台，电脑上**：`node tools/codes.mjs make life 50 xhs-life-1`（另有 `find`、`void`、`void-batch`、`stats`）。运行后问口令，输入时不显示；不要把口令写在命令里，会留在终端历史。写出 `<批次>.codes.txt`（一行一个）和 `.codes.csv`（留底），只写在当前文件夹，两个文件都不进仓库。地址必须是 https（本机测试除外）。
- **批次名**：字母、数字、横线、下划线，开头是字母或数字，40 个字以内。建议写平台和商品，对账按批次算。
- **平台退款**：码没用过就作废；已经兑换的不能作废，撤回它的订单（码随之失效，不能再兑）。
- **`CODE_SECRET`（建议设）**：Cloudflare 后台加密变量，随便一长串。设了以后新码用它做 HMAC 摘要，数据库万一泄露也没法离线试出没用的码；之前生成的码照样认得。**设了以后不要改**，改了之前生成的码就认不出了。
- **上线顺序**：先对远程 D1 跑 `0021` 和 `0022`，再部署八字站，最后部署机器人。没跑 `0021` 时兑换会报错，其他付款不受影响；没跑 `0022` 时设备数先不限。
- **没做的**：码没有有效期。


## 以后可以加

- 收款回调（要验签，不能只信浏览器）。
- 退款：撤回开通已经能扣回额度（见上），但钱要你在支付宝里手动退；以后接了收款回调，再把“退款回调 → 自动撤回”接上。
- 会员自动续费（现在是人工开通，到期要自己再买）。
- 定价参考（2026-10-28 看的应用商店标价）：测测会员首月 9.9 元、之后 25 元/月、58 元/季、178 元/年；万年历会员 39 元/月、终身 108 元，“每日一签” 1 元一次。Auracle：八字 1 次 ¥9.99、5 次 ¥39.99。
