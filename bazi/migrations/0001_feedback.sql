-- 试算页的“和你对得上吗”反馈。只存哪一段、选了什么、原因、时间；不存生日、出生地、IP。
-- id 是浏览器随机生成的，和出生信息无关；同一个人改选时用同一个 id 覆盖，不重复计数。
CREATE TABLE IF NOT EXISTS feedback (
  id TEXT PRIMARY KEY,
  part TEXT NOT NULL CHECK (part IN ('summary', 'stages', 'year')),
  answer TEXT NOT NULL CHECK (answer IN ('yes', 'half', 'no')),
  reasons TEXT NOT NULL DEFAULT '[]', -- JSON 数组，如 ["说得太笼统","没看懂"]
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS feedback_part ON feedback (part, answer);
