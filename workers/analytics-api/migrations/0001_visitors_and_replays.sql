-- Visitor history (IP, place, provider, browser) and visit replays. Additive only.
-- Apply before deploying the Worker that writes these columns. Rows recorded earlier keep them NULL.

ALTER TABLE analytics_events ADD COLUMN ip TEXT;
ALTER TABLE analytics_events ADD COLUMN city TEXT;
ALTER TABLE analytics_events ADD COLUMN region TEXT;
ALTER TABLE analytics_events ADD COLUMN timezone TEXT;
ALTER TABLE analytics_events ADD COLUMN provider TEXT;
ALTER TABLE analytics_events ADD COLUMN browser TEXT;
ALTER TABLE analytics_events ADD COLUMN os TEXT;

CREATE INDEX IF NOT EXISTS idx_events_visitor_ts ON analytics_events(visitor_id, timestamp);
CREATE INDEX IF NOT EXISTS idx_events_session_ts ON analytics_events(session_id, timestamp);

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
