-- 反馈多收两节：样章（sample）和整份解读（report，测算页页尾那一条）。
-- 做法同 0003：SQLite 改不了已有的 CHECK，建新表、搬数据、换名字，再重建索引。每一步都能重复执行。
CREATE TABLE IF NOT EXISTS feedback_v6 (
  id TEXT PRIMARY KEY,
  part TEXT NOT NULL CHECK (part IN ('summary', 'stages', 'year', 'themes', 'voices', 'comfort', 'combos', 'council', 'months', 'pair', 'sample', 'report')),
  answer TEXT NOT NULL CHECK (answer IN ('yes', 'half', 'no')),
  reasons TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
INSERT OR IGNORE INTO feedback_v6 (id, part, answer, reasons, created_at, updated_at)
  SELECT id, part, answer, reasons, created_at, updated_at FROM feedback;
DROP TABLE feedback;
ALTER TABLE feedback_v6 RENAME TO feedback;
CREATE INDEX IF NOT EXISTS feedback_part ON feedback (part, answer);
CREATE INDEX IF NOT EXISTS feedback_created_at ON feedback (created_at);
