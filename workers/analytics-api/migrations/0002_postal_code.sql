-- Postal code Cloudflare estimates from the IP, and the street it stands for. Additive only: earlier
-- rows keep it NULL. Apply before deploying the Worker that writes it.

ALTER TABLE analytics_events ADD COLUMN postal_code TEXT;

-- One row per postal code already looked up. A NULL address means it covers a whole city
CREATE TABLE IF NOT EXISTS postal_addresses (
  postal_code TEXT PRIMARY KEY,
  address TEXT
) WITHOUT ROWID;
