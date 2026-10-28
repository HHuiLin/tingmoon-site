-- 看反馈统计。用法（数据库建好以后）：
--   npx wrangler d1 execute bazi-feedback --remote --file tools/feedback-stats.sql

-- 先看每天新增多少条：某天突然暴涨（或正好卡在每日上限 2000），那天的数据先当可疑，别拿来改命书
SELECT substr(created_at, 1, 10) AS 日期, COUNT(*) AS 新增
FROM feedback GROUP BY 日期 ORDER BY 日期 DESC LIMIT 14;

-- 每一节：对得上 / 一半 / 对不上 各多少人
SELECT part AS 段落, answer AS 选项, COUNT(*) AS 人数
FROM feedback GROUP BY part, answer ORDER BY part, answer;

-- 每一节：对不上的原因各多少次
SELECT f.part AS 段落, r.value AS 原因, COUNT(*) AS 次数
FROM feedback f, json_each(f.reasons) r GROUP BY f.part, r.value ORDER BY f.part, 次数 DESC;
