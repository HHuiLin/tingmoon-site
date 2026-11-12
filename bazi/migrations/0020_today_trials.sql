-- 新用户前 7 天看完整的“今天”：第一次打开的日期记在服务器上，不再只记在浏览器里。
-- holder_hash 是这台浏览器凭证的摘要，原文凭证不入库。first_day 是北京时间的日期。
-- 清掉浏览器数据会换一个凭证，等于换了一台新设备，这一点靠不登录拦不住；每个来源每天能开始的新试用有上限。
CREATE TABLE IF NOT EXISTS today_trials (
  holder_hash TEXT PRIMARY KEY,
  first_day TEXT NOT NULL
);
