-- 换设备认领。不登录，订单号就是收据。
-- holder_hash 是这台浏览器凭证的摘要，purse 是它认领的那一组购买（那组订单上的 holder_hash）。
-- 一台设备只认一组。原文凭证不入库。
CREATE TABLE IF NOT EXISTS sku_links (
  holder_hash TEXT PRIMARY KEY,
  purse TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sku_links_purse ON sku_links (purse);
