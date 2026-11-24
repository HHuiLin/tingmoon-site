// 付费内容能不能读：所有付费内容（/api/content/<模块>、合盘、近期关系、前 7 天的“今天”）只走这一个口子。
// 只认这台设备买过的项目（设备凭证 holder，见 sku-pay.js），不看账号。本机预览（PAID_PREVIEW=1）全部放行。
// 加新商品：价目在 engine/catalog.js，开通哪些内容在 sku-pay.js 的订单，这里不用改。

import { paidSkus, holderHasPaid, trialOpen } from "./sku-pay.js";
import { chartKeyOf } from "../engine/bazi-core.js";

export { chartKeyOf };
export const preview = (env) => env.PAID_PREVIEW === "1";

// 这张命盘开通了哪些项目（单次项目按命盘对，会员按人对）。本机预览回 null，表示全部能看
export const skusFor = (env, holder, chartKey) => (preview(env) ? null : paidSkus(env, holder, chartKey));

// 买过 skus 里的任一项。chartKeys 给出时只认绑在这几张命盘上的单次项目
export const hasPaid = async (env, holder, skus, chartKeys) => preview(env) || holderHasPaid(env, holder, skus, chartKeys);

// 新设备前 7 天的“今天”：天数记在服务器上
export const trial = (env, holder, ip) => (preview(env) ? { ok: true } : trialOpen(env, holder, ip));
