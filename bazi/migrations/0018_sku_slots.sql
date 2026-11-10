-- 家人包的次数。每用一次，记一张命盘。
-- 不设期限，用过的这张一直能看。撤回家人包订单时一并删掉。
CREATE TABLE IF NOT EXISTS sku_slots (
  holder_hash TEXT NOT NULL,
  chart_key TEXT NOT NULL,
  order_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (holder_hash, chart_key)
);
CREATE INDEX IF NOT EXISTS sku_slots_order ON sku_slots (order_id);
