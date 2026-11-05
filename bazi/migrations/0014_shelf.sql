-- 书房：读后感（书评）和每本书的讨论区。全站账号发言，读不用登录。
-- 每一步都能重复执行。
-- status：ok 已上架；hold 机器拿不准、等我看（只有作者本人看得到“审核中”）；hidden 被举报多次或被我隐藏。
-- 作者自己删掉的直接 DELETE，不留。

CREATE TABLE IF NOT EXISTS shelf_profiles (
  user_id TEXT PRIMARY KEY,
  nick TEXT NOT NULL,
  banned INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

-- “我读过”：只有读过的人能写读后感
CREATE TABLE IF NOT EXISTS shelf_reads (
  user_id TEXT NOT NULL,
  book_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, book_id)
);
CREATE INDEX IF NOT EXISTS shelf_reads_book ON shelf_reads (book_id);

-- 读后感：一人一本书一条
CREATE TABLE IF NOT EXISTS shelf_notes (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL,
  hold_reason TEXT,
  likes INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS shelf_notes_one ON shelf_notes (book_id, user_id);
CREATE INDEX IF NOT EXISTS shelf_notes_book ON shelf_notes (book_id, status, likes DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS shelf_notes_status ON shelf_notes (status, created_at);

-- 讨论：回复只一层（parent_id 指向顶层那一条）
CREATE TABLE IF NOT EXISTS shelf_comments (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  parent_id TEXT,
  body TEXT NOT NULL,
  status TEXT NOT NULL,
  hold_reason TEXT,
  likes INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS shelf_comments_book ON shelf_comments (book_id, status, created_at);
CREATE INDEX IF NOT EXISTS shelf_comments_status ON shelf_comments (status, created_at);

-- 同感：target 写成 n:<读后感id> 或 c:<讨论id>
CREATE TABLE IF NOT EXISTS shelf_likes (
  target TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (target, user_id)
);

-- 举报：不同的人举报满 3 个，自动折叠
CREATE TABLE IF NOT EXISTS shelf_reports (
  target TEXT NOT NULL,
  user_id TEXT NOT NULL,
  reason TEXT,
  created_at TEXT NOT NULL,
  PRIMARY KEY (target, user_id)
);
