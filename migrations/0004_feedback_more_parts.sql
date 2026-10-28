-- 反馈多收五节：10 种倾向（voices）、不顺的时候（comfort），完整版里的十神组合（combos）、遇到难事你会怎么想（council）、今年 12 个月（months）。
-- 做法同 0003：SQLite 改不了已有的 CHECK，建新表、搬数据、换名字，再重建索引。每一步都能重复执行。
CREATE TABLE IF NOT EXISTS feedback_v4 (
  id TEXT PRIMARY KEY,
  part TEXT NOT NULL CHECK (part IN ('summary', 'stages', 'year', 'themes', 'voices', 'comfort', 'combos', 'council', 'months')),
  answer TEXT NOT NULL CHECK (answer IN ('yes', 'half', 'no')),
  reasons TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
INSERT OR IGNORE INTO feedback_v4 (id, part, answer, reasons, created_at, updated_at)
  SELECT id, part, answer, reasons, created_at, updated_at FROM feedback;
DROP TABLE feedback;
ALTER TABLE feedback_v4 RENAME TO feedback;
CREATE INDEX IF NOT EXISTS feedback_part ON feedback (part, answer);
CREATE INDEX IF NOT EXISTS feedback_created_at ON feedback (created_at);
