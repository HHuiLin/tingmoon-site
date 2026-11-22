-- 合盘的关系：看之前选好，第一次打开详细解读时按“这一对命盘”定下来，之后不能换（functions/api/pair/[[path]].js）。
-- pair_key 和解锁用的是同一串摘要：两张命盘各算一串、排序后拼起来再算一次。不存生日。
-- 每一步都能重复执行。
CREATE TABLE IF NOT EXISTS pair_locks (
  pair_key TEXT PRIMARY KEY,
  relation TEXT NOT NULL,
  created_at TEXT NOT NULL
);
