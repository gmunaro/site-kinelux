-- Kinelux Studios Full Analytics + OAuth Whitelist + Leads Schema (Cloudflare D1 / SQLite)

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
  meta_json TEXT,
  ip TEXT,
  city TEXT,
  region TEXT,
  timezone TEXT,
  provider TEXT,
  browser TEXT,
  os TEXT,
  postal_code TEXT
);

CREATE INDEX IF NOT EXISTS idx_events_timestamp ON analytics_events(timestamp);
CREATE INDEX IF NOT EXISTS idx_events_event_ts ON analytics_events(event, timestamp);
CREATE INDEX IF NOT EXISTS idx_events_path ON analytics_events(path);
CREATE INDEX IF NOT EXISTS idx_events_visitor_ts ON analytics_events(visitor_id, timestamp);
CREATE INDEX IF NOT EXISTS idx_events_session_ts ON analytics_events(session_id, timestamp);

-- One row per postal code already looked up. A NULL address means it covers a whole city
CREATE TABLE IF NOT EXISTS postal_addresses (
  postal_code TEXT PRIMARY KEY,
  address TEXT
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS visit_replays (
  session_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  visitor_id TEXT NOT NULL,
  data TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (session_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_replays_created ON visit_replays(created_at);
CREATE INDEX IF NOT EXISTS idx_replays_visitor ON visit_replays(visitor_id);

-- Replay bytes per UTC day, in total ('all') and per IP ('ip:...'). Old days are deleted by the prune
CREATE TABLE IF NOT EXISTS replay_usage (
  day TEXT NOT NULL,
  scope TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  PRIMARY KEY (day, scope)
) WITHOUT ROWID;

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

CREATE TABLE IF NOT EXISTS revoked_sessions (
  jti TEXT PRIMARY KEY,
  revoked_at TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS project_leads (
  id TEXT PRIMARY KEY,
  project_type TEXT NOT NULL,
  timeline TEXT NOT NULL,
  name TEXT NOT NULL,
  company TEXT NOT NULL DEFAULT '',
  contact TEXT NOT NULL,
  reference_url TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  locale TEXT NOT NULL DEFAULT 'pt',
  source_path TEXT NOT NULL DEFAULT '/',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_leads_created ON project_leads(created_at);

CREATE TABLE IF NOT EXISTS lab_votes (
  id TEXT PRIMARY KEY,
  voter_name TEXT NOT NULL,
  favorite_direction TEXT NOT NULL,
  ratings_json TEXT NOT NULL,
  selected_effects_json TEXT NOT NULL,
  player_preference TEXT NOT NULL,
  palette_preference TEXT NOT NULL,
  remove_notes TEXT NOT NULL DEFAULT '',
  references_notes TEXT NOT NULL DEFAULT '',
  general_notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_lab_votes_created ON lab_votes(created_at);

-- Seed your initial OAuth Whitelist in D1 manually after creating the database, e.g.:
-- INSERT OR IGNORE INTO oauth_whitelist (email, display_name, role, active, added_by, created_at)
-- VALUES ('owner@example.com', 'Owner', 'owner', 1, 'bootstrap', datetime('now'));
