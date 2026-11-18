-- 一组购买同时最多在 2 台设备上看（paid/sku-pay.js 的 DEVICE_MAX）。新设备并进来超出时，最早打开的那台退出。
-- 每台设备一行：at 是它什么时候并进这一组的，用来排谁最早；out_at 是它被顶掉的时间，页面据此告诉它怎么找回。
-- holder_hash 是设备凭证的摘要，原文不入库。没有这张表里记录的老设备算最早的。
-- 每一步都能重复执行。
CREATE TABLE IF NOT EXISTS sku_seats (
  holder_hash TEXT PRIMARY KEY,
  purse TEXT NOT NULL,
  at TEXT NOT NULL,
  out_at TEXT
);
CREATE INDEX IF NOT EXISTS sku_seats_purse ON sku_seats (purse, out_at);
