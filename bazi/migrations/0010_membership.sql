-- 月会员（共享积分）和合盘次数。每一步都能重复执行。
-- member_periods：一行是一个“会员周期”。有效期一个月，积分只在本周期内有效，到期作废，不累积；
-- 提前续费时新周期从上一个周期结束后开始（starts_at 在未来），所以排队中的周期也是这张表里的行。
CREATE TABLE IF NOT EXISTS member_periods (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  order_id TEXT NOT NULL UNIQUE,
  plan TEXT NOT NULL,
  points_total INTEGER NOT NULL,
  points_left INTEGER NOT NULL CHECK (points_left >= 0),
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS member_periods_user ON member_periods (user_id, ends_at);
-- extra_credits：按功能分开的次数。kind = 'pair' 是合盘（八字的次数还在 users.credits 里）
CREATE TABLE IF NOT EXISTS extra_credits (
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  credits INTEGER NOT NULL DEFAULT 0 CHECK (credits >= 0),
  PRIMARY KEY (user_id, kind)
);
