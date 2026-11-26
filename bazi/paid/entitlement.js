import { paidSkus, holderHasPaid, trialOpen } from "./sku-pay.js";
import { chartKeyOf } from "../engine/bazi-core.js";

export { chartKeyOf };
export const preview = (env) => env.PAID_PREVIEW === "1";

export const skusFor = (env, holder, chartKey) => (preview(env) ? null : paidSkus(env, holder, chartKey));

export const hasPaid = async (env, holder, skus, chartKeys) => preview(env) || holderHasPaid(env, holder, skus, chartKeys);

export const trial = (env, holder, ip) => (preview(env) ? { ok: true } : trialOpen(env, holder, ip));
