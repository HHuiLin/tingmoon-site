-- 邀请换额度。email_key 是去掉别名后的邮箱（见 paid/account.js 的 inviteKey），同一个邮箱只算一次。
-- 每一步都能重复执行。
CREATE TABLE IF NOT EXISTS invite_codes (
  user_id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS invites (
  invitee_id TEXT PRIMARY KEY,
  inviter_id TEXT NOT NULL,
  email_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS invites_inviter ON invites (inviter_id);
CREATE TABLE IF NOT EXISTS invite_redeems (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  month TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS invite_redeems_user ON invite_redeems (user_id, month);
