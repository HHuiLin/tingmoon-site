-- 改邮箱的验证码单独一类（purpose = 'email'），不再和注册验证码共用一行。
-- 以前共用 'register'：新邮箱一分钟内收过注册码时，改邮箱发码会被当成“刚发过”拒掉，而那张注册码却能直接拿来改邮箱。
-- SQLite 改不了已有的 CHECK，只能建新表、搬数据、换名字。表里只有 10 分钟内有效的验证码，搬过去即可。
CREATE TABLE IF NOT EXISTS email_codes_v2 (
  email TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('register', 'reset', 'email')),
  code_hash TEXT NOT NULL,
  tries INTEGER NOT NULL DEFAULT 0,
  sent_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  PRIMARY KEY (email, purpose)
);
INSERT OR IGNORE INTO email_codes_v2 (email, purpose, code_hash, tries, sent_at, expires_at)
  SELECT email, purpose, code_hash, tries, sent_at, expires_at FROM email_codes;
DROP TABLE email_codes;
ALTER TABLE email_codes_v2 RENAME TO email_codes;
