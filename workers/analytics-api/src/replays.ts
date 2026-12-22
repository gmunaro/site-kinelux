import {
  parseReplayEvents,
  REPLAY_MAX_CHUNKS,
  REPLAY_MAX_VISIT_BYTES,
  type ReplayEvent,
} from '../../../src/lib/replay';
import type { D1Database } from './index';

export const REPLAY_RETENTION_DAYS = 90;
/**
 * The session id comes from the client, so the limit per visit alone does not protect the database.
 * 3 MB a day for 90 days is about 270 MB, against the 500 MB a D1 database holds on the free plan.
 */
export const REPLAY_DAILY_BYTES = 3_000_000;
/** About three visits recorded to the end */
export const REPLAY_DAILY_BYTES_PER_IP = 600_000;
/** What a small block costs at least: thousands of tiny ones would use up the daily row writes */
const MIN_BLOCK_COST = 1000;
const ID_PATTERN = /^[\w-]{4,80}$/;

/** The IP itself, or the /64 network for IPv6, because one connection owns all of its addresses. */
export function quotaScope(ip: string): string {
  if (!ip.includes(':')) return `ip:${ip}`;
  const groups = (part = '') => part.split(':').filter(Boolean);
  const [head, tail] = ip.toLowerCase().split('::');
  const start = groups(head);
  const end = groups(tail);
  const zeros = Array<string>(Math.max(0, 8 - start.length - end.length)).fill('0');
  return `ip:${[...start, ...zeros, ...end].slice(0, 4).join(':')}`;
}

/** Counts the block against today's limits (UTC). Both counters move together, or neither does. */
async function reserveQuota(db: D1Database, ip: string, bytes: number): Promise<boolean> {
  const day = new Date().toISOString().slice(0, 10);
  const scope = quotaScope(ip);
  const cost = Math.max(bytes, MIN_BLOCK_COST);
  const { results } = await db
    .prepare(
      `INSERT INTO replay_usage (day, scope, bytes)
       SELECT ?, scope, ? FROM (SELECT 'all' AS scope UNION ALL SELECT ?)
       WHERE NOT EXISTS (
         SELECT 1 FROM replay_usage
         WHERE day = ? AND ((scope = 'all' AND bytes + ? > ?) OR (scope = ? AND bytes + ? > ?)))
       ON CONFLICT (day, scope) DO UPDATE SET bytes = bytes + excluded.bytes
       RETURNING scope`,
    )
    .bind(
      day,
      cost,
      scope,
      day,
      cost,
      REPLAY_DAILY_BYTES,
      scope,
      cost,
      REPLAY_DAILY_BYTES_PER_IP,
    )
    .all();
  return results.length > 0;
}

/**
 * Stores one block of a visit, unless it is malformed or today's limits were reached.
 * A repeated sequence number, or a visit over its total size, is dropped without an error.
 */
export async function saveReplayChunk(
  db: D1Database,
  raw: string,
  ip: string,
): Promise<'ok' | 'invalid' | 'over_quota'> {
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return 'invalid';
    body = parsed as Record<string, unknown>;
  } catch {
    return 'invalid';
  }
  const { sessionId, visitorId, seq } = body;
  const events = parseReplayEvents(body.events);
  if (
    !events ||
    typeof sessionId !== 'string' ||
    !ID_PATTERN.test(sessionId) ||
    typeof visitorId !== 'string' ||
    !ID_PATTERN.test(visitorId) ||
    typeof seq !== 'number' ||
    !Number.isInteger(seq) ||
    seq < 0 ||
    seq >= REPLAY_MAX_CHUNKS
  ) {
    return 'invalid';
  }

  const data = JSON.stringify(events);
  const bytes = new TextEncoder().encode(data).byteLength;
  if (!(await reserveQuota(db, ip, bytes))) return 'over_quota';
  await db
    .prepare(
      `INSERT OR IGNORE INTO visit_replays (session_id, seq, visitor_id, data, bytes, created_at)
       SELECT ?, ?, ?, ?, ?, ?
       WHERE (SELECT COALESCE(SUM(bytes), 0) FROM visit_replays WHERE session_id = ?) + ? <= ?`,
    )
    .bind(
      sessionId,
      seq,
      visitorId,
      data,
      bytes,
      new Date().toISOString(),
      sessionId,
      bytes,
      REPLAY_MAX_VISIT_BYTES,
    )
    .run();
  return 'ok';
}

/** The whole visit in time order, or null when nothing was recorded. */
export async function readReplay(db: D1Database, sessionId: string): Promise<ReplayEvent[] | null> {
  const { results } = await db
    .prepare('SELECT data FROM visit_replays WHERE session_id = ? ORDER BY seq LIMIT ?')
    .bind(sessionId, REPLAY_MAX_CHUNKS)
    .all<{ data: string }>();
  if (results.length === 0) return null;
  return results
    .flatMap((row) => JSON.parse(row.data) as ReplayEvent[])
    .sort((a, b) => a[0] - b[0]);
}

export async function pruneReplays(db: D1Database): Promise<void> {
  const cutoff = new Date(Date.now() - REPLAY_RETENTION_DAYS * 86400000).toISOString();
  await db.prepare('DELETE FROM visit_replays WHERE created_at < ?').bind(cutoff).run();
  const today = new Date().toISOString().slice(0, 10);
  await db.prepare('DELETE FROM replay_usage WHERE day < ?').bind(today).run();
}
