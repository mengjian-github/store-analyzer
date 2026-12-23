-- Payment fulfillment: idempotency for provider callbacks, and the project
-- stamp + provider metadata each order records.
CREATE TABLE IF NOT EXISTS shipsite_payment_events (
  provider TEXT NOT NULL,
  order_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (provider, order_id, kind)
);
ALTER TABLE orders ADD COLUMN shipsite_project_id TEXT;
ALTER TABLE orders ADD COLUMN metadata TEXT;
