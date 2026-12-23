// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker, {
  SESSION_COOKIE,
  createSessionToken,
  resetRateLimiterForTests,
  type D1Database,
  type D1PreparedStatement,
  type Env,
  type ExecutionContext,
} from '../index';
import { REPLAY_MAX_CHUNK_BYTES } from '../../../../src/lib/replay';
import {
  pruneReplays,
  quotaScope,
  REPLAY_DAILY_BYTES,
  REPLAY_DAILY_BYTES_PER_IP,
} from '../replays';
import { describeUserAgent, maskIp } from '../visitors';

const ORIGIN = 'https://gmunaro.github.io';
const API = 'https://api.example.workers.dev';
const SECRET = 'test-secret-with-more-than-16-chars';
const root = path.resolve(import.meta.dirname, '../..');
const schemaSql = fs.readFileSync(path.join(root, 'schema.sql'), 'utf8');
const migrationSql = ['0001_visitors_and_replays.sql', '0002_postal_code.sql']
  .map((file) => fs.readFileSync(path.join(root, 'migrations', file), 'utf8'))
  .join('\n');
const CHROME_WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36';

/** D1 over real SQLite, so the SQL itself is what gets tested. */
function toD1(sqlite: DatabaseSync): D1Database {
  return {
    prepare(query: string): D1PreparedStatement {
      let args: SQLInputValue[] = [];
      const statement: D1PreparedStatement = {
        bind(...values: unknown[]) {
          args = values as SQLInputValue[];
          return statement;
        },
        async all<T>() {
          return { results: sqlite.prepare(query).all(...args) as T[] };
        },
        async first<T>() {
          return (sqlite.prepare(query).get(...args) as T | undefined) ?? null;
        },
        async run() {
          sqlite.prepare(query).run(...args);
          return { success: true };
        },
      };
      return statement;
    },
  };
}

let sqlite: DatabaseSync;
let env: Env;

beforeEach(() => {
  resetRateLimiterForTests();
  sqlite = new DatabaseSync(':memory:');
  sqlite.exec(schemaSql);
  const addUser = sqlite.prepare(
    "INSERT INTO oauth_whitelist VALUES (?, ?, ?, 1, 'bootstrap', '2026-11-29T00:00:00.000Z')",
  );
  for (const role of ['owner', 'admin', 'viewer']) addUser.run(`${role}@example.com`, role, role);
  env = {
    DB: toD1(sqlite),
    ALLOWED_ORIGINS: ORIGIN,
    ADMIN_CONSOLE_URL: `${ORIGIN}/site-kinelux/ops-console`,
    OAUTH_BOOTSTRAP_EMAILS: '',
    SESSION_SECRET: SECRET,
  };
});

afterEach(() => {
  vi.restoreAllMocks();
});

interface Visit {
  visitor: string;
  session: string;
  event?: string;
  path?: string;
  meta?: unknown;
  ip?: string;
  city?: string;
  postalCode?: string;
  referrer?: string;
}

/** Sends an event the way the site does, with the data Cloudflare adds at the edge. */
async function collect(visit: Visit, ctx?: ExecutionContext) {
  const request = new Request(`${API}/api/collect`, {
    method: 'POST',
    headers: {
      Origin: ORIGIN,
      'Content-Type': 'text/plain',
      'CF-Connecting-IP': visit.ip ?? '189.45.12.7',
      'User-Agent': CHROME_WINDOWS,
    },
    body: JSON.stringify({
      event: visit.event ?? 'page_view',
      path: visit.path ?? '/',
      sessionId: visit.session,
      visitorId: visit.visitor,
      referrer: visit.referrer ?? 'google.com',
      device: 'desktop',
      viewport: '1440x900',
      meta: visit.meta,
      // A visitor cannot choose what is stored about the connection
      ip: '6.6.6.6',
      city: 'Forjada',
    }),
  });
  Object.defineProperty(request, 'cf', {
    value: {
      city: visit.city ?? 'São Paulo',
      region: 'São Paulo',
      country: 'BR',
      postalCode: visit.postalCode ?? '01310-100',
      timezone: 'America/Sao_Paulo',
      asOrganization: 'Vivo',
      latitude: '-23.5',
      longitude: '-46.6',
    },
  });
  const response = await worker.fetch(request, env, ctx);
  expect(response.status).toBe(202);
}

async function adminGet(route: string, role?: 'owner' | 'admin' | 'viewer') {
  const headers: Record<string, string> = { Origin: ORIGIN };
  if (role) {
    const token = await createSessionToken(
      {
        jti: crypto.randomUUID(),
        email: `${role}@example.com`,
        name: role,
        role,
        exp: Math.floor(Date.now() / 1000) + 3600,
      },
      SECRET,
    );
    headers.Cookie = `${SESSION_COOKIE}=${encodeURIComponent(token)}`;
  }
  const response = await worker.fetch(new Request(`${API}/api/admin/${route}`, { headers }), env);
  return { status: response.status, text: await response.text() };
}

interface ListedVisitor {
  id: string;
  visits: number;
  pages: number;
  films: number;
  ip: string | null;
  ipCount: number;
  city: string | null;
  isLead: boolean;
  copiedEmail: boolean;
  source: string;
}

async function listVisitors(query = '', role: 'owner' | 'viewer' = 'owner') {
  const { status, text } = await adminGet(`visitors?${query}`, role);
  expect(status).toBe(200);
  return JSON.parse(text) as { visitors: ListedVisitor[]; total: number; ipMasked: boolean };
}

describe('visitor data', () => {
  it('stores IP, place, provider and a short user agent taken from the edge, not from the body', async () => {
    await collect({ visitor: 'vis_a', session: 'ses_a1' });
    const row = sqlite.prepare('SELECT * FROM analytics_events').get();
    expect(row).toMatchObject({
      ip: '189.45.12.7',
      city: 'São Paulo',
      region: 'São Paulo',
      country: 'BR',
      postal_code: '01310-100',
      timezone: 'America/Sao_Paulo',
      provider: 'Vivo',
      browser: 'Chrome',
      os: 'Windows',
    });
    expect(JSON.stringify(row)).not.toMatch(/6\.6\.6\.6|Forjada|-23\.5|AppleWebKit/);
  });

  it('writes out the address of a postal code, looks each one up once and retries after a failure', async () => {
    const lookup = vi.fn(async (url: string) => {
      if (lookup.mock.calls.length === 1) throw new Error('offline');
      return Response.json(
        url.includes('01310100')
          ? { logradouro: 'Avenida Paulista', bairro: 'Bela Vista' }
          : { erro: 'true' },
      );
    });
    vi.stubGlobal('fetch', lookup);
    const pending: Promise<unknown>[] = [];
    const ctx = { waitUntil: (work: Promise<unknown>) => pending.push(work) } as ExecutionContext;
    const visit = async (visitor: string, postalCode?: string) => {
      await collect({ visitor, session: `ses_${visitor}`, postalCode }, ctx);
      await Promise.all(pending);
    };
    try {
      for (let i = 0; i < 3; i++) await visit('vis_a');
      // São Paulo as a whole, which is what Cloudflare sends for most connections there
      for (let i = 0; i < 2; i++) await visit('vis_b', '01000-000');
    } finally {
      vi.unstubAllGlobals();
    }
    expect(lookup).toHaveBeenCalledTimes(3);
    expect(lookup.mock.calls[1]?.[0]).toBe('https://viacep.com.br/ws/01310100/json/');

    const read = async (id: string) =>
      JSON.parse((await adminGet(`visitors/${id}`, 'owner')).text);
    for (const [id, address] of [
      ['vis_a', 'Avenida Paulista, Bela Vista'],
      ['vis_b', null],
    ] as const) {
      const detail = await read(id);
      for (const part of [detail.visitor, detail.sessions[0], detail.places[0]]) {
        expect(part.address).toBe(address);
      }
    }
  });

  it('counts sessions as visits, so more than one makes a returning visitor', async () => {
    await collect({ visitor: 'vis_a', session: 'ses_a1' });
    await collect({ visitor: 'vis_a', session: 'ses_a1', path: '/projetos' });
    await collect({ visitor: 'vis_a', session: 'ses_a2', ip: '177.8.9.10', city: 'Campinas' });
    for (const path of ['/', '/projetos']) {
      await collect({
        visitor: 'vis_a',
        session: 'ses_a2',
        event: 'video_play',
        path,
        meta: { title: 'Shell' },
      });
    }
    await collect({ visitor: 'vis_a', session: 'ses_a2', event: 'briefing_submit' });
    await collect({ visitor: 'vis_b', session: 'ses_b1', event: 'email_copy' });

    const all = await listVisitors();
    expect(all.total).toBe(2);
    expect(all.visitors.find((v) => v.id === 'vis_a')).toMatchObject({
      visits: 2,
      pages: 3,
      films: 1,
      ipCount: 2,
      isLead: true,
      copiedEmail: false,
      source: 'google.com',
    });
    expect((await listVisitors('kind=returning')).visitors.map((v) => v.id)).toEqual(['vis_a']);
    expect((await listVisitors('kind=new')).visitors.map((v) => v.id)).toEqual(['vis_b']);

    const summary = JSON.parse((await adminGet('analytics?days=30', 'owner')).text) as {
      totals: { uniqueVisitors: number; returningVisitors: number; sessions: number };
      places: Array<{ city: string; visitors: number }>;
      dailySeries: Array<{ visits: number }>;
    };
    expect(summary.totals).toMatchObject({ uniqueVisitors: 2, returningVisitors: 1, sessions: 3 });
    expect(summary.places[0]).toMatchObject({ city: 'São Paulo', visitors: 2 });
    expect(summary.dailySeries).toHaveLength(30);
    expect(summary.dailySeries.at(-1)?.visits).toBe(3);
  });

  it('still counts an old visit when only the latest one is inside the period', async () => {
    await collect({ visitor: 'vis_a', session: 'ses_old' });
    sqlite
      .prepare('UPDATE analytics_events SET timestamp = ?')
      .run(new Date(Date.now() - 100 * 86400000).toISOString());
    expect((await listVisitors('days=7')).total).toBe(0);
    await collect({ visitor: 'vis_a', session: 'ses_new' });
    expect((await listVisitors('days=7')).visitors[0]).toMatchObject({ visits: 2 });
  });

  it('finds by IP, by city without accents and by id, and treats the search as plain text', async () => {
    await collect({ visitor: 'vis_a', session: 'ses_a1' });
    await collect({ visitor: 'vis_b', session: 'ses_b1', ip: '200.1.2.3', city: 'Curitiba' });
    const ids = async (q: string) =>
      (await listVisitors(`q=${encodeURIComponent(q)}`)).visitors.map((v) => v.id);
    expect(await ids('189.45')).toEqual(['vis_a']);
    expect(await ids('sao paulo')).toEqual(['vis_a']);
    expect(await ids('CURITIBA')).toEqual(['vis_b']);
    expect(await ids('vis_b')).toEqual(['vis_b']);
    expect(await ids('%')).toEqual([]);
    expect(await ids("' OR 1=1 --")).toEqual([]);
  });

  it('pages the list on the server', async () => {
    for (let i = 0; i < 5; i++) await collect({ visitor: `vis_${i}`, session: `ses_${i}` });
    const first = await listVisitors('limit=2&page=1');
    const last = await listVisitors('limit=2&page=3');
    expect([first.total, first.visitors.length, last.visitors.length]).toEqual([5, 2, 1]);
  });

  it('gives one visitor the full history of sessions, events, IPs and places', async () => {
    await collect({ visitor: 'vis_a', session: 'ses_a1' });
    await collect({ visitor: 'vis_a', session: 'ses_a2', ip: '177.8.9.10', city: 'Campinas' });
    const { status, text } = await adminGet('visitors/vis_a', 'admin');
    expect(status).toBe(200);
    const detail = JSON.parse(text) as {
      sessions: Array<{ id: string }>;
      events: unknown[];
      places: Array<{ ip: string; city: string; visits: number }>;
    };
    expect(detail.sessions.map((s) => s.id).sort()).toEqual(['ses_a1', 'ses_a2']);
    expect(detail.events).toHaveLength(2);
    expect(detail.places.map((p) => [p.ip, p.city, p.visits]).sort()).toEqual([
      ['177.8.9.10', 'Campinas', 1],
      ['189.45.12.7', 'São Paulo', 1],
    ]);
    expect((await adminGet('visitors/vis_none', 'admin')).status).toBe(404);
  });

  it('masks the IP for viewer in every answer and ignores a viewer searching by IP', async () => {
    await collect({ visitor: 'vis_a', session: 'ses_a1' });
    const list = await listVisitors('', 'viewer');
    expect(list.ipMasked).toBe(true);
    expect(list.visitors[0]?.ip).toBe('189.45.*.*');
    for (const route of ['visitors', 'visitors/vis_a', 'analytics']) {
      const { status, text } = await adminGet(route, 'viewer');
      expect(status).toBe(200);
      expect(text).not.toContain('189.45.12.7');
    }
    expect((await listVisitors('q=189.45.12.7', 'viewer')).total).toBe(0);
    expect((await listVisitors('', 'owner')).visitors[0]?.ip).toBe('189.45.12.7');
    expect(maskIp('2804:14c:1:2::3')).toBe('2804:14c:*');
  });

  it('refuses visitors and replays without a login', async () => {
    await collect({ visitor: 'vis_a', session: 'ses_a1' });
    for (const route of ['visitors', 'visitors/vis_a', 'replays/ses_a1']) {
      const { status, text } = await adminGet(route);
      expect(status).toBe(401);
      expect(text).not.toContain('189.45');
    }
  });

  it('reads rows written before the migration, and the migration matches schema.sql', async () => {
    const columns = (db: DatabaseSync, table: string) =>
      db.prepare(`SELECT name, type FROM pragma_table_info('${table}')`).all();
    const migrated = new DatabaseSync(':memory:');
    // The table exactly as it was created in production
    migrated.exec(`CREATE TABLE analytics_events (
      id TEXT PRIMARY KEY, event TEXT NOT NULL, timestamp TEXT NOT NULL, session_id TEXT NOT NULL,
      visitor_id TEXT NOT NULL, path TEXT NOT NULL, locale TEXT NOT NULL DEFAULT 'pt',
      device TEXT NOT NULL DEFAULT 'desktop', viewport TEXT NOT NULL DEFAULT '',
      referrer TEXT NOT NULL DEFAULT 'direct', utm_source TEXT, utm_medium TEXT,
      utm_campaign TEXT, country TEXT, meta_json TEXT)`);
    migrated
      .prepare(
        "INSERT INTO analytics_events VALUES ('e1','page_view',?,'ses_old','vis_old','/','pt','mobile','','direct',NULL,NULL,NULL,'BR','{broken')",
      )
      .run(new Date().toISOString());
    migrated.exec(migrationSql);
    for (const table of ['analytics_events', 'visit_replays', 'replay_usage', 'postal_addresses']) {
      expect(columns(migrated, table)).toEqual(columns(sqlite, table));
    }

    sqlite.exec('DROP TABLE analytics_events; DROP TABLE visit_replays; DROP TABLE replay_usage; DROP TABLE postal_addresses');
    migrated.exec(schemaSql);
    migrated.exec(
      "INSERT INTO oauth_whitelist VALUES ('owner@example.com','o','owner',1,'b','2026-11-29')",
    );
    env = { ...env, DB: toD1(migrated) };
    expect((await listVisitors()).visitors[0]).toMatchObject({ id: 'vis_old', ip: null, city: null });
    expect((await adminGet('visitors/vis_old', 'owner')).status).toBe(200);
    expect((await adminGet('analytics', 'owner')).status).toBe(200);
  });

  it('keeps only plain values in the event details, so a hostile event cannot break the console', async () => {
    const poison = { toString: 1, valueOf: 1 };
    await collect({
      visitor: 'vis_a',
      session: 'ses_a1',
      event: 'video_play',
      meta: { title: poison, slug: 'shell', list: [1], none: null, ok: true, percent: 50 },
    });
    await collect({ visitor: 'vis_a', session: 'ses_a1', meta: [poison] });
    const saved = sqlite.prepare('SELECT meta_json FROM analytics_events ORDER BY event').all();
    expect(saved.map((row) => row.meta_json)).toEqual([
      null,
      '{"slug":"shell","ok":true,"percent":50}',
    ]);

    const vote = await worker.fetch(
      new Request(`${API}/api/lab/votes`, {
        method: 'POST',
        headers: { Origin: ORIGIN, 'Content-Type': 'application/json' },
        body: JSON.stringify({ favoriteDirection: 'A', ratings: { A: poison, B: 5 } }),
      }),
      env,
    );
    expect(vote.status).toBe(201);
    expect(sqlite.prepare('SELECT ratings_json FROM lab_votes').get()?.ratings_json).toBe('{"B":5}');

    // The same data, recorded before the check existed
    sqlite
      .prepare("UPDATE analytics_events SET meta_json = ? WHERE event = 'video_play'")
      .run(JSON.stringify({ title: poison, slug: poison }));
    sqlite.prepare('UPDATE lab_votes SET ratings_json = ?').run(JSON.stringify({ A: poison, B: 5 }));
    for (const route of ['analytics', 'visitors', 'visitors/vis_a', 'lab-votes']) {
      const { status, text } = await adminGet(route, 'owner');
      expect([route, status]).toEqual([route, 200]);
      expect(text).not.toContain('valueOf');
    }
    expect((await adminGet('lab-votes', 'owner')).text).toContain('"ratings":{"B":5}');
  });

  it('names browsers and systems', () => {
    expect(describeUserAgent(CHROME_WINDOWS)).toEqual({ browser: 'Chrome', os: 'Windows' });
    expect(describeUserAgent(`${CHROME_WINDOWS} Edg/142.0`)).toMatchObject({ browser: 'Edge' });
    expect(
      describeUserAgent(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Version/19.0 Mobile/15E148 Safari/604.1',
      ),
    ).toEqual({ browser: 'Safari', os: 'iOS' });
    expect(describeUserAgent('')).toEqual({ browser: null, os: null });
  });
});

describe('visit replay', () => {
  const chunk = (over: Record<string, unknown> = {}) =>
    JSON.stringify({
      sessionId: 'ses_a1',
      visitorId: 'vis_a',
      seq: 0,
      events: [
        [0, 'v', 1440, 900, 'pt'],
        [0, 'r', '/projetos'],
        [900, 'c', 200, 1400, 0],
      ],
      ...over,
    });
  const post = async (body: string, origin = ORIGIN, ip = '189.45.12.7') =>
    (
      await worker.fetch(
        new Request(`${API}/api/replay`, {
          method: 'POST',
          headers: { Origin: origin, 'Content-Type': 'text/plain', 'CF-Connecting-IP': ip },
          body,
        }),
        env,
      )
    ).status;
  const stored = () =>
    Number(sqlite.prepare('SELECT COUNT(*) AS n FROM visit_replays').get()?.n ?? -1);

  it('stores a valid block, serves it in order to owner and admin, and refuses viewer', async () => {
    expect(await post(chunk({ seq: 1, events: [[5000, 's', 300]] }))).toBe(202);
    expect(await post(chunk())).toBe(202);
    for (const role of ['owner', 'admin'] as const) {
      const { status, text } = await adminGet('replays/ses_a1', role);
      expect(status).toBe(200);
      const { events } = JSON.parse(text) as { events: Array<[number, string]> };
      expect(events.map((event) => event[1])).toEqual(['v', 'r', 'c', 's']);
    }
    const viewer = await adminGet('replays/ses_a1', 'viewer');
    expect(viewer.status).toBe(403);
    expect(viewer.text).not.toContain('projetos');

    await collect({ visitor: 'vis_a', session: 'ses_a1' });
    expect((await adminGet('visitors/vis_a', 'owner')).text).toContain('"hasReplay":true');
    expect((await adminGet('visitors/vis_a', 'viewer')).text).toContain('"hasReplay":false');
  });

  it('refuses blocks that are too big, malformed or from another site', async () => {
    const tooBig = Array.from({ length: 3000 }, (_, i) => [i, 'm', 1000, 100_000]);
    expect(chunk({ events: tooBig }).length).toBeGreaterThan(REPLAY_MAX_CHUNK_BYTES);
    expect(await post(chunk({ events: tooBig }))).toBe(413);
    const malformed = [
      '{',
      'null',
      chunk({ events: [] }),
      chunk({ seq: -1 }),
      chunk({ seq: 200 }),
      chunk({ sessionId: '../x' }),
      chunk({ events: [[0, 'r', 'https://evil.example/']] }),
      chunk({ events: [[0, 'r', '//evil.example']] }),
      chunk({ events: [[0, 'r', '/a/../b']] }),
      chunk({ events: [[0, 'r', '/ops-console']] }),
      chunk({ events: [[0, 'r', 'javascript:alert(1)']] }),
      chunk({ events: [[0, 'k', 'typed text']] }),
      chunk({ events: [[0, 'b', 'open', 'typed text']] }),
      chunk({ events: [[-1, 's', 0]] }),
      chunk({ events: [[0, 'm', 1.5, 2]] }),
    ];
    for (const body of malformed) expect([body, await post(body)]).toEqual([body, 400]);
    expect(await post(chunk(), 'https://evil.example')).toBe(403);
    expect(stored()).toBe(0);
  });

  it('never overwrites a block and stops at the size limit of the visit', async () => {
    await post(chunk());
    await post(chunk({ events: [[0, 's', 1]] }));
    expect(sqlite.prepare('SELECT data FROM visit_replays').get()?.data).toContain('/projetos');
    const block = Array.from({ length: 1000 }, (_, i) => [100_000 + i, 'm', 1000, 100_000]);
    for (let seq = 1; seq < 12; seq++) {
      expect(await post(chunk({ seq, events: block }))).toBe(202);
    }
    const total = Number(
      sqlite.prepare('SELECT SUM(bytes) AS total FROM visit_replays').get()?.total,
    );
    expect(total).toBeGreaterThan(150_000);
    expect(total).toBeLessThanOrEqual(200_000);
  });

  it('limits blocks per IP', async () => {
    const statuses = [];
    for (let seq = 0; seq < 61; seq++) statuses.push(await post(chunk({ seq })));
    expect(statuses.at(59)).toBe(202);
    expect(statuses.at(60)).toBe(429);
  });

  it('deletes recordings after 90 days', async () => {
    await post(chunk());
    await post(chunk({ seq: 1 }));
    sqlite
      .prepare('UPDATE visit_replays SET created_at = ? WHERE seq = 0')
      .run(new Date(Date.now() - 91 * 86400000).toISOString());
    sqlite.exec("INSERT INTO replay_usage VALUES ('2020-01-01', 'all', 5)");
    await pruneReplays(env.DB);
    expect(stored()).toBe(1);
    const days = sqlite.prepare('SELECT DISTINCT day FROM replay_usage').all();
    expect(days.map((row) => row.day)).toEqual([new Date().toISOString().slice(0, 10)]);
  });

  const usage = () =>
    Object.fromEntries(
      sqlite
        .prepare('SELECT scope, bytes FROM replay_usage')
        .all()
        .map((row) => [row.scope, row.bytes]),
    );
  const setUsage = (scope: string, bytes: number) =>
    sqlite
      .prepare('INSERT OR REPLACE INTO replay_usage VALUES (?, ?, ?)')
      .run(new Date().toISOString().slice(0, 10), scope, bytes);

  it('stops at the daily limit of the IP, whatever the session id, and other IPs go on', async () => {
    expect(await post(chunk())).toBe(202);
    expect(usage()).toEqual({ all: 1000, 'ip:189.45.12.7': 1000 });
    setUsage('ip:189.45.12.7', REPLAY_DAILY_BYTES_PER_IP - 1000);
    expect(await post(chunk({ sessionId: 'ses_new1' }))).toBe(202);
    expect(await post(chunk({ sessionId: 'ses_new2' }))).toBe(429);
    expect(usage()).toEqual({ all: 2000, 'ip:189.45.12.7': REPLAY_DAILY_BYTES_PER_IP });
    expect(await post(chunk({ sessionId: 'ses_new3' }), ORIGIN, '177.8.9.10')).toBe(202);
    expect(stored()).toBe(3);
  });

  it('stops at the daily limit of the whole site without touching events or quote requests', async () => {
    setUsage('all', REPLAY_DAILY_BYTES - 999);
    expect(await post(chunk())).toBe(429);
    expect(usage()).toEqual({ all: REPLAY_DAILY_BYTES - 999 });
    expect(stored()).toBe(0);
    await collect({ visitor: 'vis_a', session: 'ses_a1' });
    const lead = await worker.fetch(
      new Request(`${API}/api/leads`, {
        method: 'POST',
        headers: { Origin: ORIGIN, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Ana', contact: 'ana@example.com' }),
      }),
      env,
    );
    expect(lead.status).toBe(201);
  });

  it('counts a whole IPv6 network as one address', () => {
    expect(quotaScope('2804:14c:1:2::3')).toBe('ip:2804:14c:1:2');
    expect(quotaScope('2804:14C:1:2:aaaa:b:c:d')).toBe('ip:2804:14c:1:2');
    expect(quotaScope('2804:14c::1')).toBe(quotaScope('2804:14c::2'));
    expect(quotaScope('2804:14c::1')).toBe('ip:2804:14c:0:0');
  });

  it('answers with an error, not a crash, when the tables do not exist yet', async () => {
    sqlite.exec('DROP TABLE visit_replays; DROP TABLE replay_usage');
    expect(await post(chunk())).toBe(503);
    await collect({ visitor: 'vis_a', session: 'ses_a1' });
  });

  it('deletes expired recordings from a drawn event and from a login', async () => {
    const pending: Promise<unknown>[] = [];
    const ctx = { waitUntil: (task: Promise<unknown>) => void pending.push(task) };
    const expire = async () => {
      sqlite.exec('DELETE FROM visit_replays');
      await post(chunk());
      sqlite.exec("UPDATE visit_replays SET created_at = '2020-01-01T00:00:00.000Z'");
    };
    await expire();
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.02);
    await collect({ visitor: 'vis_a', session: 'ses_a1' }, ctx);
    await Promise.all(pending);
    expect(stored()).toBe(1);
    random.mockReturnValue(0.019);
    await collect({ visitor: 'vis_a', session: 'ses_a1' }, ctx);
    await Promise.all(pending);
    expect(stored()).toBe(0);

    await expire();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) =>
      Response.json(
        String(input).includes('/token')
          ? { access_token: 'token' }
          : { email: 'owner@example.com', email_verified: true, name: 'Owner' },
      ),
    );
    const login = await worker.fetch(
      new Request(`${API}/api/auth/callback?code=good&state=st1`, {
        headers: { Cookie: 'kinelux_oauth_state=st1; kinelux_oauth_pkce=verifier' },
      }),
      { ...env, GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret' },
      ctx,
    );
    expect(login.headers.get('Set-Cookie')).toContain(SESSION_COOKIE);
    await Promise.all(pending);
    expect(stored()).toBe(0);
  });
});
