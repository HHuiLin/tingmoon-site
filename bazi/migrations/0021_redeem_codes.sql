-- 兑换码：在小红书、闲鱼卖出，客人在网站上兑换。规则见 paid/redeem.js。
-- 只存摘要，原文只在生成那一次给出，存在本机的表格里。tail 是最后 4 位，查单时对得上就行。
-- status：new 没用过，used 已兑换（order_id 是兑换出来的那张已开通订单），void 已作废。
-- sale_fen 是平台上的售价，对账用；兑换出来的订单按网站价记。
-- 每一步都能重复执行。
CREATE TABLE IF NOT EXISTS redeem_codes (
  code_hash TEXT PRIMARY KEY,
  tail TEXT NOT NULL,
  sku TEXT NOT NULL,
  sale_fen INTEGER NOT NULL,
  batch TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('new', 'used', 'void')),
  order_id TEXT,
  created_at TEXT NOT NULL,
  used_at TEXT,
  void_at TEXT,
  note TEXT
);
CREATE INDEX IF NOT EXISTS redeem_codes_batch ON redeem_codes (batch, status);
CREATE INDEX IF NOT EXISTS redeem_codes_order ON redeem_codes (order_id);
