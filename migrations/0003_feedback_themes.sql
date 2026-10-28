-- 反馈多收一节：四个生活主题（themes）。
-- SQLite 改不了已有的 CHECK，只能建一张新表、把数据搬过去、再换名字；索引跟着旧表一起没了，重建。
-- 本机测试每次启动都会把所有迁移重跑一遍，所以这里每一步都能重复执行。
CREATE TABLE IF NOT EXISTS feedback_v3 (
  id TEXT PRIMARY KEY,
  part TEXT NOT NULL CHECK (part IN ('summary', 'stages', 'year', 'themes')),
  answer TEXT NOT NULL CHECK (answer IN ('yes', 'half', 'no')),
  reasons TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
INSERT OR IGNORE INTO feedback_v3 (id, part, answer, reasons, created_at, updated_at)
  SELECT id, part, answer, reasons, created_at, updated_at FROM feedback;
DROP TABLE feedback;
ALTER TABLE feedback_v3 RENAME TO feedback;
CREATE INDEX IF NOT EXISTS feedback_part ON feedback (part, answer);
CREATE INDEX IF NOT EXISTS feedback_created_at ON feedback (created_at);
