-- Kinelux Studios Full Analytics + OAuth Whitelist Schema (Cloudflare D1 / SQLite)

CREATE TABLE IF NOT EXISTS analytics_events (
  id TEXT PRIMARY KEY,
  event TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  session_id TEXT NOT NULL,
  visitor_id TEXT NOT NULL,
  path TEXT NOT NULL,
  locale TEXT NOT NULL DEFAULT 'pt',
  device TEXT NOT NULL DEFAULT 'desktop',
  viewport TEXT NOT NULL DEFAULT '',
  referrer TEXT NOT NULL DEFAULT 'direct',
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  country TEXT,
  meta_json TEXT
);

CREATE INDEX IF NOT EXISTS idx_events_timestamp ON analytics_events(timestamp);
CREATE INDEX IF NOT EXISTS idx_events_event_ts ON analytics_events(event, timestamp);
CREATE INDEX IF NOT EXISTS idx_events_path ON analytics_events(path);

CREATE TABLE IF NOT EXISTS oauth_whitelist (
  email TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'viewer')),
  active INTEGER NOT NULL DEFAULT 1,
  added_by TEXT NOT NULL DEFAULT 'bootstrap',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_audit_log (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'google',
  allowed INTEGER NOT NULL,
  reason TEXT NOT NULL,
  timestamp TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_ts ON auth_audit_log(timestamp);

-- Initial OAuth Whitelist seed (update Caio's exact email if different before applying)
INSERT OR IGNORE INTO oauth_whitelist (email, display_name, role, active, added_by, created_at)
VALUES
  ('gmunaro@gmail.com', 'gmunaro', 'owner', 1, 'bootstrap', datetime('now')),
  ('caio@kinelux.com.br', 'Caio Alves (COO Kinelux)', 'admin', 1, 'bootstrap', datetime('now'));
