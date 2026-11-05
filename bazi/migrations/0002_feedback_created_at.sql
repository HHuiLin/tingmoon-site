-- 每日上限要数“今天新增了几条”，按创建时间建索引，数据多了也不用整表扫
CREATE INDEX IF NOT EXISTS feedback_created_at ON feedback (created_at);
