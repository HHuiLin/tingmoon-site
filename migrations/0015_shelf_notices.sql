-- 书房的消息：有人回复了你、对你的读后感表示同感、你的话通过了审核或被折叠。
-- kind：reply 回复；like 同感（同一条只留一行，数字往上涨）；pass 通过审核；fold 被多人举报先折叠。
-- target 写成 n:<读后感id> 或 c:<讨论id>。unread 为 1 是没看过。
-- 每一步都能重复执行。
CREATE TABLE IF NOT EXISTS shelf_notices (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  book_id TEXT NOT NULL,
  target TEXT NOT NULL,
  from_nick TEXT,
  snippet TEXT,
  n INTEGER NOT NULL DEFAULT 1,
  unread INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS shelf_notices_one ON shelf_notices (user_id, kind, target);
CREATE INDEX IF NOT EXISTS shelf_notices_user ON shelf_notices (user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS shelf_notices_unread ON shelf_notices (user_id, unread);
