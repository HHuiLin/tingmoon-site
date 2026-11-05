-- 用户点了“我已付款”的记录。只是提醒人工去核对，不代表真的收到钱：开通只走 grantOrder。
-- 每一步都能重复执行。
CREATE TABLE IF NOT EXISTS order_claims (
  order_id TEXT PRIMARY KEY,
  claimed_at TEXT NOT NULL
);
