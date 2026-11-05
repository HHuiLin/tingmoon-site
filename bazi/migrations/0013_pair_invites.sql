-- 合盘邀请：A 把自己的命盘（四柱、性别、大运）放在服务器上，发一个链接给 B；B 填好自己的，两个人都能看合盘结果。
-- 不存生日、出生地。四柱能大致倒推出生的两小时，和订单表一样当敏感数据管，不对外。
-- 链接里只有一个随机编号；a_hash、b_hash 是各自凭证（只存在各自浏览器里）的摘要，服务器不存凭证原文。
-- 30 天后过期，过期的行在有人访问时顺手删掉；A 可以随时删除。
CREATE TABLE IF NOT EXISTS pair_invites (
  id TEXT PRIMARY KEY,
  a_hash TEXT NOT NULL,
  relation TEXT NOT NULL,
  a_name TEXT NOT NULL,
  a_chart TEXT NOT NULL,
  b_hash TEXT,
  b_name TEXT,
  b_chart TEXT,
  joined_at TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS pair_invites_expires ON pair_invites (expires_at);
