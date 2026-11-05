-- 防刷。rate_limits 按来源计次：key 是 IP 或邮箱的摘要（当天的盐，算不回原文），一两天后删掉，不存 IP 原文。
-- scene_picks 记免费版每张命盘选的是哪种难事，服务器按它限制，不然脚本能把全部文字抓走。
-- 每一步都能重复执行。
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  n INTEGER NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS rate_limits_expires ON rate_limits (expires_at);
CREATE TABLE IF NOT EXISTS scene_picks (
  user_id TEXT NOT NULL,
  chart_key TEXT NOT NULL,
  scene TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, chart_key)
);
CREATE INDEX IF NOT EXISTS scene_picks_user ON scene_picks (user_id, created_at);
