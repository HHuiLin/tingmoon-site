-- 撤回开通：开错了、退款了，把一张订单加的额度扣回去。只新增这张表，不动 orders（它的 status 只允许 pending/paid）。
-- order_id 是主键，所以同一张订单只能撤回一次。rid 是这一次撤回的随机编号，用来让后面的几句只在“先取到撤回”的那一次里执行。
-- deducted 是真的扣回了多少，shortfall 是已经被用掉、没法扣回的数量。
CREATE TABLE IF NOT EXISTS order_revokes (
  order_id TEXT PRIMARY KEY,
  rid TEXT NOT NULL,
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  credits INTEGER NOT NULL,
  deducted INTEGER NOT NULL,
  shortfall INTEGER NOT NULL,
  note TEXT,
  revoked_at TEXT NOT NULL
);
