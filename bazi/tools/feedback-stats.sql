-- 看反馈统计。用法：双击 tools/看反馈.cmd，或 node tools/feedback-stats.mjs
-- 别用 wrangler 的 --remote --file：会当成导入，执行期间数据库暂停服务

-- 先看每天新增多少条：某天突然暴涨（或正好卡在每日上限 2000），那天的数据先当可疑，别拿来改命书
SELECT substr(created_at, 1, 10) AS 日期, COUNT(*) AS 新增
FROM feedback GROUP BY 日期 ORDER BY 日期 DESC LIMIT 14;

-- 每一节：对得上 / 一半 / 对不上 各多少人（段落和选项换成页面上的说法）
SELECT CASE part WHEN 'summary' THEN '性格' WHEN 'stages' THEN '走过的大运' WHEN 'year' THEN '今年' WHEN 'themes' THEN '四个生活主题' WHEN 'voices' THEN '10 种倾向' WHEN 'comfort' THEN '缓一缓' WHEN 'combos' THEN '完整版·十神组合' WHEN 'council' THEN '完整版·遇到难事' WHEN 'months' THEN '完整版·今年 12 个月' WHEN 'pair' THEN '和一个人比一比' WHEN 'sample' THEN '样章' WHEN 'report' THEN '整份解读' ELSE part END AS 段落,
  CASE answer WHEN 'yes' THEN '对得上' WHEN 'half' THEN '一半对得上' ELSE '对不上' END AS 选项, COUNT(*) AS 人数
FROM feedback GROUP BY part, answer ORDER BY part, answer;

-- 每一节：对不上的原因各多少次
SELECT CASE f.part WHEN 'summary' THEN '性格' WHEN 'stages' THEN '走过的大运' WHEN 'year' THEN '今年' WHEN 'themes' THEN '四个生活主题' WHEN 'voices' THEN '10 种倾向' WHEN 'comfort' THEN '缓一缓' WHEN 'combos' THEN '完整版·十神组合' WHEN 'council' THEN '完整版·遇到难事' WHEN 'months' THEN '完整版·今年 12 个月' WHEN 'pair' THEN '和一个人比一比' WHEN 'sample' THEN '样章' WHEN 'report' THEN '整份解读' ELSE part END AS 段落, r.value AS 原因, COUNT(*) AS 次数
FROM feedback f, json_each(f.reasons) r GROUP BY f.part, r.value ORDER BY f.part, 次数 DESC;

-- 匿名漏斗：最近 14 天，每一步有多少台浏览器走到（同一台每天每步只算一次）
SELECT day AS 日期,
  SUM(CASE event WHEN 'new' THEN n ELSE 0 END) AS 新来,
  SUM(CASE WHEN event IN ('back_7','back_30','back_old') THEN n ELSE 0 END) AS 回来,
  SUM(CASE event WHEN 'report' THEN n ELSE 0 END) AS 排盘,
  SUM(CASE event WHEN 'price_open' THEN n ELSE 0 END) AS 看价格,
  SUM(CASE event WHEN 'pay_step' THEN n ELSE 0 END) AS 到付款页,
  SUM(CASE event WHEN 'paid_click' THEN n ELSE 0 END) AS 点已付款,
  SUM(CASE event WHEN 'opened' THEN n ELSE 0 END) AS 已开通
FROM funnel_daily GROUP BY day ORDER BY day DESC LIMIT 14;
