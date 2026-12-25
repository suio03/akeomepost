-- 記念切手セット: each payment that was started. order_id is PayPal's order; ref is ours and is on PayPal's invoice as
-- `akeomepost-<ref>`. kind: card, applepay or paypal. status: created, paid, held (PayPal took it but holds it), failed.
-- reason: why it failed, in PayPal's words. Kept to count tries per network, and to find a payment a buyer asks about.
CREATE TABLE pass_orders (
  order_id TEXT PRIMARY KEY,
  ref TEXT NOT NULL,
  writer_hash TEXT NOT NULL,
  season INTEGER NOT NULL,
  kind TEXT NOT NULL,
  yen INTEGER NOT NULL,
  status TEXT NOT NULL,
  reason TEXT,
  capture TEXT,
  ip_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX pass_orders_ip ON pass_orders (ip_hash, created_at);
CREATE INDEX pass_orders_writer ON pass_orders (writer_hash, created_at);
