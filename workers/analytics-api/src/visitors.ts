import { parseMeta } from '../../../src/lib/eventMeta';
import type { D1Database } from './index';

export interface VisitorOrigin {
  ip: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  /** Street and neighborhood of the postal code estimated from the IP. Null when it covers a whole city */
  address: string | null;
  timezone: string | null;
  provider: string | null;
  browser: string | null;
  os: string | null;
}

export type VisitorKind = 'all' | 'new' | 'returning';

const BROWSERS: ReadonlyArray<readonly [RegExp, string]> = [
  [/bot\b|crawl|spider|headless|lighthouse/i, 'Robô'],
  [/Instagram/, 'Instagram'],
  [/FBAN|FBAV/, 'Facebook'],
  [/LinkedInApp/, 'LinkedIn'],
  [/Edg(?:e|A|iOS)?\//, 'Edge'],
  [/OPR\/|Opera/, 'Opera'],
  [/SamsungBrowser/, 'Samsung Internet'],
  [/Firefox|FxiOS/, 'Firefox'],
  [/Chrome|CriOS/, 'Chrome'],
  [/Safari/, 'Safari'],
];

const SYSTEMS: ReadonlyArray<readonly [RegExp, string]> = [
  [/iPhone|iPod/, 'iOS'],
  [/iPad/, 'iPadOS'],
  [/Android/, 'Android'],
  [/Windows/, 'Windows'],
  [/CrOS/, 'ChromeOS'],
  [/Mac OS X|Macintosh/, 'macOS'],
  [/Linux/, 'Linux'],
];

/** Browser and system names only. The full user agent is never stored. */
export function describeUserAgent(userAgent: string): { browser: string | null; os: string | null } {
  const pick = (rules: typeof BROWSERS) =>
    rules.find(([pattern]) => pattern.test(userAgent))?.[1] ?? null;
  return { browser: pick(BROWSERS), os: pick(SYSTEMS) };
}

/** Who is calling, according to Cloudflare's edge. Nothing here comes from the request body. */
export function readVisitorOrigin(
  request: Request,
): Omit<VisitorOrigin, 'address'> & { postalCode: string | null } {
  const cf = (request as Request & { cf?: Record<string, unknown> }).cf ?? {};
  const text = (value: unknown, max = 120) =>
    typeof value === 'string' && value ? value.slice(0, max) : null;
  return {
    ip: text(request.headers.get('CF-Connecting-IP'), 45),
    city: text(cf.city),
    region: text(cf.region),
    country: text(cf.country, 2) ?? text(request.headers.get('CF-IPCountry'), 2),
    postalCode: text(cf.postalCode, 16),
    timezone: text(cf.timezone, 60),
    provider: text(cf.asOrganization),
    ...describeUserAgent(request.headers.get('User-Agent') ?? ''),
  };
}

/**
 * Finds the street of a Brazilian postal code, once per code, and keeps the answer. Only the code
 * leaves the Worker. A failed lookup stores nothing, so the next visit tries again.
 */
export async function savePostalAddress(
  db: D1Database,
  country: string | null,
  postalCode: string | null,
): Promise<void> {
  const digits = postalCode?.replace(/\D/g, '') ?? '';
  if (country !== 'BR' || digits.length !== 8) return;
  const known = await db
    .prepare('SELECT 1 AS found FROM postal_addresses WHERE postal_code = ?')
    .bind(postalCode)
    .first();
  if (known) return;
  const response = await fetch(`https://viacep.com.br/ws/${digits}/json/`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) return;
  const found = (await response.json()) as { logradouro?: string; bairro?: string };
  const address = [found.logradouro, found.bairro].filter(Boolean).join(', ').slice(0, 200);
  await db
    .prepare('INSERT OR IGNORE INTO postal_addresses (postal_code, address) VALUES (?, ?)')
    .bind(postalCode, address || null)
    .run();
}

/** Keeps the network part and hides the rest: 189.45.*.* or 2804:14c:*. */
export function maskIp(ip: string | null): string | null {
  if (!ip) return null;
  if (ip.includes(':')) return `${ip.split(':').slice(0, 2).join(':')}:*`;
  return `${ip.split('.').slice(0, 2).join('.')}.*.*`;
}

const ACCENTS: ReadonlyArray<readonly [string, string]> = [
  ['áàâãäÁÀÂÃÄ', 'a'],
  ['éèêëÉÈÊË', 'e'],
  ['íìîïÍÌÎÏ', 'i'],
  ['óòôõöÓÒÔÕÖ', 'o'],
  ['úùûüÚÙÛÜ', 'u'],
  ['çÇ', 'c'],
  ['ñÑ', 'n'],
];

/** "sao paulo" has to find "São Paulo", and SQLite has no accent folding of its own. */
const FOLDED_CITY = ACCENTS.flatMap(([from, to]) => [...from].map((char) => [char, to])).reduce(
  (sql, [char, to]) => `replace(${sql}, '${char}', '${to}')`,
  'city',
);

function foldText(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

const FILM_TITLE = `CASE WHEN e.event IN ('showreel_play', 'video_play') THEN
  COALESCE(CASE WHEN json_valid(e.meta_json) THEN json_extract(e.meta_json, '$.title') END, e.path) END`;

const KIND_FILTER: Record<VisitorKind, string> = {
  all: '',
  new: 'WHERE visits = 1',
  returning: 'WHERE visits > 1',
};

/**
 * Totals cover the visitor's whole stored history, not only the filtered period, so the number of
 * visits is the real one. `active` picks the visitors; the page is cut before the joins.
 */
function visitorsSql(active: string, kind: VisitorKind): string {
  return `WITH active AS (${active}),
    stats AS (
      SELECT e.visitor_id AS visitor_id,
        MIN(e.timestamp) AS first_seen,
        MAX(e.timestamp) AS last_seen,
        COUNT(DISTINCT e.session_id) AS visits,
        SUM(e.event = 'page_view') AS pages,
        COUNT(DISTINCT ${FILM_TITLE}) AS films,
        COUNT(DISTINCT e.ip) AS ip_count,
        MAX(e.event IN ('briefing_submit', 'briefing_copy')) AS is_lead,
        MAX(e.event = 'email_copy') AS copied_email
      FROM active a CROSS JOIN analytics_events e ON e.visitor_id = a.visitor_id
      GROUP BY e.visitor_id
    ),
    page AS (
      SELECT *, COUNT(*) OVER () AS total FROM stats ${KIND_FILTER[kind]}
      ORDER BY last_seen DESC, visitor_id LIMIT ? OFFSET ?
    )
    SELECT page.*, l.ip, l.city, l.region, l.country, (SELECT address FROM postal_addresses WHERE postal_code = l.postal_code) AS address, l.timezone, l.provider, l.browser, l.os,
      l.device, l.locale, f.referrer, f.utm_source, f.utm_medium, f.utm_campaign
    FROM page
    JOIN analytics_events l ON l.id = (
      SELECT id FROM analytics_events WHERE visitor_id = page.visitor_id
      ORDER BY timestamp DESC LIMIT 1)
    JOIN analytics_events f ON f.id = (
      SELECT id FROM analytics_events WHERE visitor_id = page.visitor_id
      ORDER BY timestamp ASC LIMIT 1)
    ORDER BY page.last_seen DESC, page.visitor_id`;
}

interface SourceRow {
  referrer: string;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
}

interface VisitorRow extends VisitorOrigin, SourceRow {
  visitor_id: string;
  first_seen: string;
  last_seen: string;
  visits: number;
  pages: number;
  films: number;
  ip_count: number;
  is_lead: number;
  copied_email: number;
  total: number;
  device: string;
  locale: string;
}

function sourceOf(row: SourceRow) {
  return {
    source: row.utm_source || row.referrer || 'direct',
    medium: row.utm_medium,
    campaign: row.utm_campaign,
  };
}

function originOf(row: VisitorOrigin, fullIp: boolean): VisitorOrigin {
  return {
    ip: fullIp ? row.ip : maskIp(row.ip),
    city: row.city,
    region: row.region,
    country: row.country,
    address: row.address,
    timezone: row.timezone,
    provider: row.provider,
    browser: row.browser,
    os: row.os,
  };
}

function toVisitor(row: VisitorRow, fullIp: boolean) {
  return {
    id: row.visitor_id,
    firstSeen: row.first_seen,
    lastSeen: row.last_seen,
    visits: Number(row.visits),
    pages: Number(row.pages),
    films: Number(row.films),
    ipCount: Number(row.ip_count),
    isLead: Number(row.is_lead) === 1,
    copiedEmail: Number(row.copied_email) === 1,
    device: row.device,
    locale: row.locale,
    ...originOf(row, fullIp),
    ...sourceOf(row),
  };
}

export async function listVisitors(
  db: D1Database,
  options: {
    cutoff: string;
    kind: VisitorKind;
    search: string;
    page: number;
    limit: number;
    /** Also gates searching by IP: otherwise a viewer could guess a masked address digit by digit */
    fullIp: boolean;
  },
) {
  const search = options.search.trim().slice(0, 80);
  const conditions: string[] = [];
  const params: unknown[] = [options.cutoff];
  // instr() instead of LIKE: no wildcards to escape, and D1 caps LIKE patterns at 50 bytes
  if (search) {
    conditions.push('instr(lower(visitor_id), ?) > 0', `instr(lower(${FOLDED_CITY}), ?) > 0`);
    params.push(search.toLowerCase(), foldText(search));
    if (options.fullIp) {
      conditions.push('instr(ip, ?) = 1');
      params.push(search.toLowerCase());
    }
  }
  const active = `SELECT DISTINCT visitor_id FROM analytics_events WHERE timestamp >= ?${
    conditions.length ? ` AND (${conditions.join(' OR ')})` : ''
  }`;
  const { results } = await db
    .prepare(visitorsSql(active, options.kind))
    .bind(...params, options.limit, (options.page - 1) * options.limit)
    .all<VisitorRow>();
  return {
    visitors: results.map((row) => toVisitor(row, options.fullIp)),
    total: Number(results[0]?.total ?? 0),
    page: options.page,
    limit: options.limit,
    ipMasked: !options.fullIp,
  };
}

const MAX_SESSIONS = 100;
const MAX_EVENTS = 600;

/** Everything known about one visitor, or null when there is no such visitor. */
export async function readVisitor(db: D1Database, visitorId: string, fullIp: boolean) {
  const [profile, sessions, events, places] = await Promise.all([
    db
      .prepare(visitorsSql('SELECT ? AS visitor_id', 'all'))
      .bind(visitorId, 1, 0)
      .first<VisitorRow>(),
    db
      .prepare(
        `WITH s AS (
          SELECT e.session_id AS session_id, MIN(e.timestamp) AS started_at,
            MAX(e.timestamp) AS ended_at, SUM(e.event = 'page_view') AS pages,
            COUNT(DISTINCT ${FILM_TITLE}) AS films
          FROM analytics_events e WHERE e.visitor_id = ?
          GROUP BY e.session_id ORDER BY started_at DESC LIMIT ${MAX_SESSIONS}
        )
        SELECT s.*, f.ip, f.city, f.region, f.country, (SELECT address FROM postal_addresses WHERE postal_code = f.postal_code) AS address, f.timezone, f.provider, f.browser, f.os,
          f.device, f.viewport, f.referrer, f.utm_source, f.utm_medium, f.utm_campaign,
          EXISTS (SELECT 1 FROM visit_replays r WHERE r.session_id = s.session_id) AS has_replay
        FROM s JOIN analytics_events f ON f.id = (
          SELECT id FROM analytics_events WHERE session_id = s.session_id
          ORDER BY timestamp ASC LIMIT 1)
        ORDER BY s.started_at DESC`,
      )
      .bind(visitorId)
      .all<
        VisitorOrigin &
          SourceRow & {
            session_id: string;
            started_at: string;
            ended_at: string;
            pages: number;
            films: number;
            device: string;
            viewport: string;
            has_replay: number;
          }
      >(),
    db
      .prepare(
        `SELECT id, session_id, event, timestamp, path, meta_json FROM analytics_events
         WHERE visitor_id = ? ORDER BY timestamp DESC LIMIT ${MAX_EVENTS + 1}`,
      )
      .bind(visitorId)
      .all<{
        id: string;
        session_id: string;
        event: string;
        timestamp: string;
        path: string;
        meta_json: string | null;
      }>(),
    db
      .prepare(
        `SELECT ip, city, region, country, timezone, provider,
          (SELECT address FROM postal_addresses p WHERE p.postal_code = e.postal_code) AS address,
          MIN(timestamp) AS first_seen, MAX(timestamp) AS last_seen,
          COUNT(DISTINCT session_id) AS visits
         FROM analytics_events e WHERE visitor_id = ?
         GROUP BY ip, city, region, country, postal_code, timezone, provider
         ORDER BY last_seen DESC LIMIT 100`,
      )
      .bind(visitorId)
      .all<
        Omit<VisitorOrigin, 'browser' | 'os'> & {
          first_seen: string;
          last_seen: string;
          visits: number;
        }
      >(),
  ]);
  if (!profile) return null;

  return {
    visitor: toVisitor(profile, fullIp),
    ipMasked: !fullIp,
    sessions: sessions.results.map((row) => ({
      id: row.session_id,
      startedAt: row.started_at,
      endedAt: row.ended_at,
      pages: Number(row.pages),
      films: Number(row.films),
      device: row.device,
      viewport: row.viewport,
      hasReplay: fullIp && Number(row.has_replay) === 1,
      ...originOf(row, fullIp),
      ...sourceOf(row),
    })),
    events: events.results.slice(0, MAX_EVENTS).map((row) => ({
      id: row.id,
      sessionId: row.session_id,
      event: row.event,
      timestamp: row.timestamp,
      path: row.path,
      meta: parseMeta(row.meta_json),
    })),
    eventsTruncated: events.results.length > MAX_EVENTS,
    places: places.results.map((row) => ({
      ip: fullIp ? row.ip : maskIp(row.ip),
      city: row.city,
      region: row.region,
      country: row.country,
      address: row.address,
      timezone: row.timezone,
      provider: row.provider,
      firstSeen: row.first_seen,
      lastSeen: row.last_seen,
      visits: Number(row.visits),
    })),
  };
}

/** New (one visit) against returning (more than one) among the visitors active since `cutoff`. */
export async function countReturningVisitors(db: D1Database, cutoff: string): Promise<number> {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS returning_visitors FROM (
        SELECT e.visitor_id FROM (
          SELECT DISTINCT visitor_id FROM analytics_events WHERE timestamp >= ?
        ) a CROSS JOIN analytics_events e ON e.visitor_id = a.visitor_id
        GROUP BY e.visitor_id HAVING COUNT(DISTINCT e.session_id) > 1
      )`,
    )
    .bind(cutoff)
    .first<{ returning_visitors: number }>();
  return Number(row?.returning_visitors ?? 0);
}

export async function listTopPlaces(db: D1Database, cutoff: string) {
  const { results } = await db
    .prepare(
      `SELECT city, region, country, COUNT(DISTINCT visitor_id) AS place_visitors
       FROM analytics_events WHERE timestamp >= ?
       GROUP BY country, region, city ORDER BY place_visitors DESC LIMIT 10`,
    )
    .bind(cutoff)
    .all<{
      city: string | null;
      region: string | null;
      country: string | null;
      place_visitors: number;
    }>();
  return results.map((row) => ({
    city: row.city,
    region: row.region,
    country: row.country,
    visitors: Number(row.place_visitors),
  }));
}
