-- 付款时自愿留的邮箱。按购买凭证摘要存，不和命盘放在一起。
CREATE TABLE IF NOT EXISTS sku_contacts (
  holder_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 匿名漏斗：只有“哪天、哪一步、多少次”，没有用户、IP 或命盘。
CREATE TABLE IF NOT EXISTS funnel_daily (
  day TEXT NOT NULL,
  event TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, event)
);
