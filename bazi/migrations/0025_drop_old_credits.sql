-- 删掉旧的次数、积分、月会员积分、邀请换次数、新账号送次数（2026-11-24 用户决定，代码已经不读写这些表）。
-- 付款和开通只在 sku_orders 这一套（paid/sku-pay.js）。删了不能恢复。
-- 上线顺序：先部署不再读这些表的新代码，再对远程 D1 跑这一条；反过来，旧代码会读到不存在的表而报错。
-- 每一步都能重复执行。
DROP TABLE IF EXISTS credit_log;
DROP TABLE IF EXISTS unlocks;
DROP TABLE IF EXISTS extra_credits;
DROP TABLE IF EXISTS member_periods;
DROP TABLE IF EXISTS order_revokes;
DROP TABLE IF EXISTS order_claims;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS invite_redeems;
DROP TABLE IF EXISTS invites;
DROP TABLE IF EXISTS invite_codes;
DROP TABLE IF EXISTS welcome_gifts;
-- users.credits 是八字次数。SQLite 删列不能写 IF EXISTS，所以这一句只能跑一次；再跑会报“没有这一列”，可以不管
ALTER TABLE users DROP COLUMN credits;
