-- 新账号赠送 1 次八字额度。email_key 和邀请用同一套规则（去掉 +别名，Gmail 去掉点），同一个人换写法注册也只送一次。
-- 每一步都能重复执行。
CREATE TABLE IF NOT EXISTS welcome_gifts (
  email_key TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS welcome_gifts_created ON welcome_gifts (created_at);
