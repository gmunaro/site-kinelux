import {
  parseReplayEvents,
  REPLAY_MAX_CHUNKS,
  REPLAY_MAX_VISIT_BYTES,
  type ReplayEvent,
} from '../../../src/lib/replay';
import type { D1Database } from './index';

export const REPLAY_RETENTION_DAYS = 90;
const ID_PATTERN = /^[\w-]{4,80}$/;

/**
 * Stores one block of a visit. Returns false when the block is malformed.
 * A repeated sequence number, or a visit over its total size, is dropped without an error.
 */
export async function saveReplayChunk(db: D1Database, raw: string): Promise<boolean> {
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return false;
    body = parsed as Record<string, unknown>;
  } catch {
    return false;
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
    return false;
  }

  const data = JSON.stringify(events);
  const bytes = new TextEncoder().encode(data).byteLength;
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
  return true;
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
}
