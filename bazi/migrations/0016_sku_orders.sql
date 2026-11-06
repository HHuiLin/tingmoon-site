-- 不登录的付款单。页面上的订单号让客人填进支付宝备注，人工对照金额和备注后开通。
-- 不存生日，只存命盘摘要。holder_hash 是这台浏览器的凭证，原文不入库。
-- status：pending 待核对，paid 已开通，revoked 已撤回。
-- 每一步都能重复执行。
CREATE TABLE IF NOT EXISTS sku_orders (
  id TEXT PRIMARY KEY,
  holder_hash TEXT NOT NULL,
  sku TEXT NOT NULL,
  amount_fen INTEGER NOT NULL,
  chart_key TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'revoked')),
  claimed_at TEXT,
  created_at TEXT NOT NULL,
  paid_at TEXT
);
CREATE INDEX IF NOT EXISTS sku_orders_holder ON sku_orders (holder_hash, sku, status);
CREATE INDEX IF NOT EXISTS sku_orders_pending ON sku_orders (status, created_at);
