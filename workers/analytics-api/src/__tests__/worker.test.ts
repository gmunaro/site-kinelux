import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker, {
  SESSION_COOKIE,
  createSessionToken,
  getRegistrableDomain,
  isSameSiteDomain,
  resetRateLimiterForTests,
  verifySessionToken,
  type D1Database,
  type D1PreparedStatement,
  type Env,
} from '../index';

interface MockWhitelistRow {
  email: string;
  display_name: string;
  role: 'owner' | 'admin' | 'viewer';
  active: number;
  added_by: string;
  created_at: string;
}

interface MockEventRow {
  id: string;
  event: string;
  timestamp: string;
  session_id: string;
  visitor_id: string;
  path: string;
  locale: 'pt' | 'en';
  device: 'mobile' | 'tablet' | 'desktop';
  viewport: string;
  referrer: string;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  country: string | null;
  meta_json: string | null;
}

interface MockLeadRow {
  id: string;
  project_type: string;
  timeline: string;
  name: string;
  company: string;
  contact: string;
  reference_url: string;
  notes: string;
  locale: string;
  source_path: string;
  created_at: string;
}

interface MockAuditRow {
  id: string;
  email: string;
  provider: string;
  allowed: number;
  reason: string;
  timestamp: string;
}

function createMockD1() {
  const whitelist = new Map<string, MockWhitelistRow>([
    [
      'owner@example.com',
      {
        email: 'owner@example.com',
        display_name: 'Owner',
        role: 'owner',
        active: 1,
        added_by: 'bootstrap',
        created_at: '2026-11-29T00:00:00.000Z',
      },
    ],
    [
      'admin@example.com',
      {
        email: 'admin@example.com',
        display_name: 'Admin',
        role: 'admin',
        active: 1,
        added_by: 'bootstrap',
        created_at: '2026-11-29T00:00:00.000Z',
      },
    ],
    [
      'viewer@example.com',
      {
        email: 'viewer@example.com',
        display_name: 'Viewer',
        role: 'viewer',
        active: 1,
        added_by: 'owner@example.com',
        created_at: '2026-11-29T00:01:00.000Z',
      },
    ],
  ]);
  const events: MockEventRow[] = [];
  const leads: MockLeadRow[] = [];
  const labVotes: Array<Record<string, unknown>> = [];
  const audit: MockAuditRow[] = [];
  const revokedSessions = new Map<string, number>();

  const db: D1Database = {
    prepare(query: string): D1PreparedStatement {
      let args: unknown[] = [];
      const stmt: D1PreparedStatement = {
        bind(...values: unknown[]) {
          args = values;
          return stmt;
        },
        async all<T = Record<string, unknown>>() {
          if (query.includes('FROM oauth_whitelist')) {
            return { results: [...whitelist.values()] as unknown as T[] };
          }
          if (query.includes('GROUP BY day')) {
            const cutoff = String(args[0] || '');
            const map = new Map<string, { day: string; views: number; leads: number }>();
            for (const e of events.filter((ev) => ev.timestamp >= cutoff)) {
              const day = e.timestamp.slice(0, 10);
              const cur = map.get(day) ?? { day, views: 0, leads: 0 };
              if (e.event === 'page_view') cur.views += 1;
              if (e.event === 'briefing_submit' || e.event === 'briefing_copy' || e.event === 'email_copy') {
                cur.leads += 1;
              }
              map.set(day, cur);
            }
            return { results: [...map.values()] as unknown as T[] };
          }
          if (query.includes('GROUP BY device')) {
            const cutoff = String(args[0] || '');
            const map = new Map<string, number>();
            for (const e of events.filter((ev) => ev.timestamp >= cutoff && ev.event === 'page_view')) {
              map.set(e.device, (map.get(e.device) || 0) + 1);
            }
            return {
              results: [...map.entries()].map(([device, count]) => ({ device, count })) as unknown as T[],
            };
          }
          if (query.includes('GROUP BY locale')) {
            const cutoff = String(args[0] || '');
            const map = new Map<string, number>();
            for (const e of events.filter((ev) => ev.timestamp >= cutoff && ev.event === 'page_view')) {
              map.set(e.locale, (map.get(e.locale) || 0) + 1);
            }
            return {
              results: [...map.entries()].map(([locale, count]) => ({ locale, count })) as unknown as T[],
            };
          }
          if (query.includes('GROUP BY path')) {
            const cutoff = String(args[0] || '');
            const map = new Map<string, number>();
            for (const e of events.filter((ev) => ev.timestamp >= cutoff && ev.event === 'page_view')) {
              map.set(e.path, (map.get(e.path) || 0) + 1);
            }
            return {
              results: [...map.entries()]
                .sort((a, b) => b[1] - a[1])
                .slice(0, 8)
                .map(([p, views]) => ({ path: p, views })) as unknown as T[],
            };
          }
          if (query.includes('GROUP BY source')) {
            const cutoff = String(args[0] || '');
            const map = new Map<string, number>();
            for (const e of events.filter((ev) => ev.timestamp >= cutoff && ev.event === 'page_view')) {
              const source = e.utm_source || e.referrer || 'direct';
              map.set(source, (map.get(source) || 0) + 1);
            }
            return {
              results: [...map.entries()]
                .sort((a, b) => b[1] - a[1])
                .slice(0, 8)
                .map(([source, count]) => ({ source, count })) as unknown as T[],
            };
          }
          if (query.includes('GROUP BY event, path, meta_json')) {
            const cutoff = String(args[0] || '');
            const map = new Map<
              string,
              { event: string; path: string; meta_json: string | null; count: number }
            >();
            for (const e of events.filter(
              (ev) =>
                ev.timestamp >= cutoff &&
                (ev.event === 'showreel_play' || ev.event === 'video_play' || ev.event === 'project_open'),
            )) {
              const key = `${e.event}|${e.path}|${e.meta_json ?? ''}`;
              const cur = map.get(key) ?? {
                event: e.event,
                path: e.path,
                meta_json: e.meta_json,
                count: 0,
              };
              cur.count += 1;
              map.set(key, cur);
            }
            return { results: [...map.values()] as unknown as T[] };
          }
          if (query.includes('FROM analytics_events')) {
            const cutoff = String(args[0] || '');
            const rows = events
              .filter((e) => e.timestamp >= cutoff)
              .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
              .slice(0, 40);
            return { results: rows as unknown as T[] };
          }
          if (query.includes('FROM project_leads')) {
            const limit = Number(args[0] ?? 50);
            const offset = Number(args[1] ?? 0);
            const rows = [...leads]
              .sort((a, b) => b.created_at.localeCompare(a.created_at))
              .slice(offset, offset + limit);
            return { results: rows as unknown as T[] };
          }
          if (query.includes('FROM auth_audit_log')) {
            const rows = [...audit].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
            return { results: rows as unknown as T[] };
          }
          if (query.includes('FROM lab_votes')) {
            return { results: [...labVotes].reverse() as unknown as T[] };
          }
          return { results: [] };
        },
        async first<T = Record<string, unknown>>() {
          if (query.includes('FROM revoked_sessions')) {
            const jti = String(args[0] || '');
            return revokedSessions.has(jti) ? ({ jti } as unknown as T) : null;
          }
          if (query.includes('COUNT(DISTINCT visitor_id)')) {
            const cutoff = String(args[0] || '');
            const matching = events.filter((e) => e.timestamp >= cutoff);
            return {
              unique_visitors: new Set(matching.map((e) => e.visitor_id)).size,
              sessions: new Set(matching.map((e) => e.session_id)).size,
              page_views: matching.filter((e) => e.event === 'page_view').length,
              showreel_plays: matching.filter((e) => e.event === 'showreel_play').length,
              video_plays: matching.filter((e) => e.event === 'video_play').length,
              briefing_opens: matching.filter((e) => e.event === 'briefing_open').length,
              briefing_submits: matching.filter(
                (e) => e.event === 'briefing_submit' || e.event === 'briefing_copy',
              ).length,
              email_copies: matching.filter((e) => e.event === 'email_copy').length,
              breakdown_interactions: matching.filter((e) => e.event === 'breakdown_interact').length,
            } as unknown as T;
          }
          if (query.includes('SELECT COUNT(*) AS total FROM project_leads')) {
            return { total: leads.length } as unknown as T;
          }
          return null;
        },
        async run() {
          if (query.includes('INSERT INTO analytics_events')) {
            events.push({
              id: String(args[0]),
              event: String(args[1]),
              timestamp: String(args[2]),
              session_id: String(args[3]),
              visitor_id: String(args[4]),
              path: String(args[5]),
              locale: args[6] === 'en' ? 'en' : 'pt',
              device:
                args[7] === 'mobile' || args[7] === 'tablet' || args[7] === 'desktop'
                  ? args[7]
                  : 'desktop',
              viewport: String(args[8]),
              referrer: String(args[9]),
              utm_source: args[10] ? String(args[10]) : null,
              utm_medium: args[11] ? String(args[11]) : null,
              utm_campaign: args[12] ? String(args[12]) : null,
              country: args[13] ? String(args[13]) : null,
              meta_json: args[14] ? String(args[14]) : null,
            });
          } else if (query.includes('DELETE FROM analytics_events WHERE timestamp < ?')) {
            const cutoff = String(args[0]);
            for (let i = events.length - 1; i >= 0; i--) {
              if (events[i]!.timestamp < cutoff) events.splice(i, 1);
            }
          } else if (query.includes('INSERT INTO project_leads')) {
            leads.push({
              id: String(args[0]),
              project_type: String(args[1]),
              timeline: String(args[2]),
              name: String(args[3]),
              company: String(args[4]),
              contact: String(args[5]),
              reference_url: String(args[6]),
              notes: String(args[7]),
              locale: String(args[8]),
              source_path: String(args[9]),
              created_at: String(args[10]),
            });
          } else if (query.includes('INSERT INTO lab_votes')) {
            labVotes.push({
              id: String(args[0]),
              voter_name: String(args[1]),
              favorite_direction: String(args[2]),
              ratings_json: String(args[3]),
              selected_effects_json: String(args[4]),
              player_preference: String(args[5]),
              palette_preference: String(args[6]),
              remove_notes: String(args[7]),
              references_notes: String(args[8]),
              general_notes: String(args[9]),
              created_at: String(args[10]),
            });
          } else if (query.includes('INSERT INTO auth_audit_log')) {
            audit.push({
              id: String(args[0]),
              email: String(args[1]),
              provider: String(args[2]),
              allowed: Number(args[3]),
              reason: String(args[4]),
              timestamp: String(args[5]),
            });
          } else if (query.includes('INSERT OR IGNORE INTO revoked_sessions')) {
            revokedSessions.set(String(args[0]), Number(args[2]));
          } else if (query.includes('DELETE FROM revoked_sessions WHERE expires_at < ?')) {
            const nowSec = Number(args[0]);
            for (const [jti, exp] of revokedSessions) {
              if (exp < nowSec) revokedSessions.delete(jti);
            }
          } else if (query.includes('INSERT INTO oauth_whitelist')) {
            const email = String(args[0]);
            const existing = whitelist.get(email);
            whitelist.set(email, {
              email,
              display_name: String(args[1]),
              role: args[2] as 'owner' | 'admin' | 'viewer',
              active: 1,
              added_by: String(args[3]),
              created_at: existing?.created_at ?? String(args[4]),
            });
          } else if (query.includes('UPDATE oauth_whitelist SET active = 0')) {
            const email = String(args[0]);
            const row = whitelist.get(email);
            if (row) row.active = 0;
          }
          return { success: true };
        },
      };
      return stmt;
    },
  };

  return { db, whitelist, events, leads, labVotes, audit, revokedSessions };
}

const TEST_SECRET = 'super-secret-signing-key-32chars-minimum';
const ALLOWED_ORIGIN = 'https://gmunaro.github.io';

function buildEnv(db: D1Database, overrides: Partial<Env> = {}): Env {
  return {
    DB: db,
    ALLOWED_ORIGINS: 'https://gmunaro.github.io,https://kinelux.com.br',
    ADMIN_CONSOLE_URL: 'https://gmunaro.github.io/site-kinelux/ops-console',
    OAUTH_BOOTSTRAP_EMAILS: 'owner@example.com',
    SESSION_SECRET: TEST_SECRET,
    ...overrides,
  };
}

async function makeSessionCookie(
  email: string,
  role: 'owner' | 'admin' | 'viewer',
  jti = crypto.randomUUID(),
): Promise<string> {
  const token = await createSessionToken(
    {
      jti,
      email,
      name: email,
      role,
      exp: Math.floor(Date.now() / 1000) + 3600,
    },
    TEST_SECRET,
  );
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}`;
}

describe('Analytics & OAuth Worker HTTP security suite', () => {
  beforeEach(() => {
    resetRateLimiterForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('computes registrable domains accurately for .com.br, .github.io and .workers.dev', () => {
    expect(getRegistrableDomain('api.kinelux.com.br')).toBe('kinelux.com.br');
    expect(getRegistrableDomain('other.com.br')).toBe('other.com.br');
    expect(isSameSiteDomain('https://kinelux.com.br', 'https://api.kinelux.com.br')).toBe(true);
    expect(isSameSiteDomain('https://kinelux.com.br', 'https://other.com.br')).toBe(false);
    expect(
      isSameSiteDomain(
        'https://gmunaro.github.io',
        'https://kinelux-analytics-api.openstrut-relato.workers.dev',
      ),
    ).toBe(false);
  });

  it('fails closed when SESSION_SECRET is missing or too short', async () => {
    await expect(
      createSessionToken(
        { jti: '1', email: 'a@b.com', name: 'a', role: 'owner', exp: 9999999999 },
        '',
      ),
    ).rejects.toThrow();
    expect(await verifySessionToken('abc.def', '')).toBeNull();
    expect(await verifySessionToken('abc.def', 'short')).toBeNull();
  });

  it('serves /api/health with safe metadata', async () => {
    const { db } = createMockD1();
    const res = await worker.fetch(
      new Request('https://api.example.workers.dev/api/health', {
        headers: { Origin: ALLOWED_ORIGIN },
      }),
      buildEnv(db),
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      ok: boolean;
      oauthConfigured: boolean;
      leadWebhookConfigured: boolean;
    };
    expect(json.ok).toBe(true);
    expect(json.oauthConfigured).toBe(false);
    expect(json.leadWebhookConfigured).toBe(false);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ALLOWED_ORIGIN);
  });

  it('protects /api/collect against bad origins, UTF-8 byte overflows, bad payloads and admin leaks', async () => {
    const { db, events } = createMockD1();
    const env = buildEnv(db);

    const badOrigin = await worker.fetch(
      new Request('https://api.example.workers.dev/api/collect', {
        method: 'POST',
        headers: { Origin: 'https://evil.example.com', 'Content-Type': 'text/plain' },
        body: JSON.stringify({ event: 'page_view', path: '/' }),
      }),
      env,
    );
    expect(badOrigin.status).toBe(403);

    const noOrigin = await worker.fetch(
      new Request('https://api.example.workers.dev/api/collect', {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ event: 'page_view', path: '/' }),
      }),
      env,
    );
    expect(noOrigin.status).toBe(403);

    const badJson = await worker.fetch(
      new Request('https://api.example.workers.dev/api/collect', {
        method: 'POST',
        headers: { Origin: ALLOWED_ORIGIN, 'Content-Type': 'text/plain' },
        body: '{not-json',
      }),
      env,
    );
    expect(badJson.status).toBe(400);

    const adminPath = await worker.fetch(
      new Request('https://api.example.workers.dev/api/collect', {
        method: 'POST',
        headers: { Origin: ALLOWED_ORIGIN, 'Content-Type': 'text/plain' },
        body: JSON.stringify({ event: 'page_view', path: '/ops-console' }),
      }),
      env,
    );
    expect(adminPath.status).toBe(202);
    expect(events.length).toBe(0);

    const valid = await worker.fetch(
      new Request('https://api.example.workers.dev/api/collect', {
        method: 'POST',
        headers: {
          Origin: ALLOWED_ORIGIN,
          'Content-Type': 'text/plain;charset=UTF-8',
          'CF-Connecting-IP': '203.0.113.10',
        },
        body: JSON.stringify({
          id: 'client-forged-id',
          event: 'page_view',
          path: '/projetos',
          locale: 'pt',
          device: 'mobile',
        }),
      }),
      env,
    );
    expect(valid.status).toBe(202);
    expect(events.length).toBe(1);
    expect(events[0]!.id.startsWith('evt_')).toBe(true);
    expect(events[0]!.id).not.toBe('client-forged-id');

    // Multi-byte UTF-8 overflow (3000 x 4-byte emoji = 12000 bytes > 8192 bytes even though .length = 6000)
    const multiByteHuge = await worker.fetch(
      new Request('https://api.example.workers.dev/api/collect', {
        method: 'POST',
        headers: { Origin: ALLOWED_ORIGIN, 'Content-Type': 'text/plain' },
        body: '🎬'.repeat(3000),
      }),
      env,
    );
    expect(multiByteHuge.status).toBe(413);
  });

  it('persists leads, drops honeypot bots, fires webhook via waitUntil and enforces rate limits', async () => {
    const { db, leads } = createMockD1();
    const webhookCalls: string[] = [];
    const webhookBodies: string[] = [];
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      webhookCalls.push(String(input));
      webhookBodies.push(String(init?.body || ''));
      return new Response('ok', { status: 200 });
    });

    const env = buildEnv(db, { LEAD_WEBHOOK_URL: 'https://hooks.example.com/leads' });

    // Bot fills hidden honeypot -> silent 202, zero rows written
    const bot = await worker.fetch(
      new Request('https://api.example.workers.dev/api/leads', {
        method: 'POST',
        headers: {
          Origin: ALLOWED_ORIGIN,
          'Content-Type': 'text/plain',
          'CF-Connecting-IP': '198.51.100.1',
        },
        body: JSON.stringify({
          name: 'Spam Bot',
          contact: 'bot@spam.example',
          website: 'https://spam.example',
        }),
      }),
      env,
    );
    expect(bot.status).toBe(202);
    expect(leads.length).toBe(0);

    // Valid lead triggers D1 insert + waitUntil webhook
    const pending: Promise<unknown>[] = [];
    const ctx = { waitUntil: (p: Promise<unknown>) => pending.push(p) };
    const ok = await worker.fetch(
      new Request('https://api.example.workers.dev/api/leads', {
        method: 'POST',
        headers: {
          Origin: ALLOWED_ORIGIN,
          'Content-Type': 'text/plain;charset=UTF-8',
          'CF-Connecting-IP': '198.51.100.2',
        },
        body: JSON.stringify({
          projectType: 'commercial-3d',
          timeline: 'urgent',
          name: 'Ana Produtora',
          company: 'Modernista',
          contact: 'ana@modernista.tv',
          referenceUrl: 'https://vimeo.com/1210631934',
          notes: 'Packshot 3D 30s',
          locale: 'pt',
          sourcePath: '/contato',
        }),
      }),
      env,
      ctx,
    );
    expect(ok.status).toBe(201);
    const data = (await ok.json()) as { ok: boolean; id: string; notified: boolean };
    expect(data.id.startsWith('KLX-')).toBe(true);
    expect(data.notified).toBe(true);
    await Promise.all(pending);
    expect(webhookCalls).toEqual(['https://hooks.example.com/leads']);
    expect(JSON.parse(webhookBodies[0]!).allowed_mentions).toEqual({ parse: [] });
    expect(leads.length).toBe(1);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // Exhaust 6/min rate limit on same IP -> 7th gets 429
    let lastStatus = 201;
    for (let i = 0; i < 6; i++) {
      const r = await worker.fetch(
        new Request('https://api.example.workers.dev/api/leads', {
          method: 'POST',
          headers: {
            Origin: ALLOWED_ORIGIN,
            'Content-Type': 'text/plain',
            'CF-Connecting-IP': '198.51.100.2',
          },
          body: JSON.stringify({ name: 'Lead Test', contact: 'lead@test.com' }),
        }),
        buildEnv(db),
      );
      lastStatus = r.status;
    }
    expect(lastStatus).toBe(429);
  });

  it('blocks CSRF attacks on POST/DELETE admin endpoints and logout', async () => {
    const { db, whitelist } = createMockD1();
    const env = buildEnv(db);
    const ownerCookie = await makeSessionCookie('owner@example.com', 'owner');

    const formCsrf = await worker.fetch(
      new Request('https://api.example.workers.dev/api/admin/whitelist', {
        method: 'POST',
        headers: {
          Cookie: ownerCookie,
          Origin: 'https://evil.example.com',
          'Content-Type': 'text/plain',
        },
        body: JSON.stringify({ email: 'attacker@evil.com', role: 'owner' }),
      }),
      env,
    );
    expect(formCsrf.status).toBe(403);
    expect(whitelist.has('attacker@evil.com')).toBe(false);

    const missingHeader = await worker.fetch(
      new Request('https://api.example.workers.dev/api/admin/whitelist', {
        method: 'POST',
        headers: {
          Cookie: ownerCookie,
          Origin: ALLOWED_ORIGIN,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email: 'attacker@evil.com', role: 'owner' }),
      }),
      env,
    );
    expect(missingHeader.status).toBe(403);

    const wrongCt = await worker.fetch(
      new Request('https://api.example.workers.dev/api/admin/whitelist', {
        method: 'POST',
        headers: {
          Cookie: ownerCookie,
          Origin: ALLOWED_ORIGIN,
          'X-Requested-With': 'fetch',
          'Content-Type': 'text/plain',
        },
        body: JSON.stringify({ email: 'attacker@evil.com', role: 'owner' }),
      }),
      env,
    );
    expect(wrongCt.status).toBe(403);

    const logoutCsrf = await worker.fetch(
      new Request('https://api.example.workers.dev/api/auth/logout', {
        method: 'POST',
        headers: { Cookie: ownerCookie, Origin: 'https://evil.example.com' },
      }),
      env,
    );
    expect(logoutCsrf.status).toBe(403);
  });

  it('revokes session jti server-side on logout and purges expired revocations', async () => {
    const { db, revokedSessions } = createMockD1();
    revokedSessions.set('expired-jti', Math.floor(Date.now() / 1000) - 3600);
    const env = buildEnv(db);
    const ownerCookie = await makeSessionCookie('owner@example.com', 'owner', 'jti-logout-test');

    const meBefore = await worker.fetch(
      new Request('https://api.example.workers.dev/api/auth/me', {
        headers: { Cookie: ownerCookie, Origin: ALLOWED_ORIGIN },
      }),
      env,
    );
    expect(meBefore.status).toBe(200);

    const logoutRes = await worker.fetch(
      new Request('https://api.example.workers.dev/api/auth/logout', {
        method: 'POST',
        headers: {
          Cookie: ownerCookie,
          Origin: ALLOWED_ORIGIN,
          'X-Requested-With': 'fetch',
        },
      }),
      env,
    );
    expect(logoutRes.status).toBe(200);
    expect(revokedSessions.has('expired-jti')).toBe(false);
    expect(revokedSessions.has('jti-logout-test')).toBe(true);

    const meAfter = await worker.fetch(
      new Request('https://api.example.workers.dev/api/auth/me', {
        headers: { Cookie: ownerCookie, Origin: ALLOWED_ORIGIN },
      }),
      env,
    );
    expect(meAfter.status).toBe(401);
  });

  it('prevents privilege escalation on whitelist mutations and enforces revocation immediately', async () => {
    const { db, audit } = createMockD1();
    const env = buildEnv(db);
    const ownerCookie = await makeSessionCookie('owner@example.com', 'owner');
    const adminCookie = await makeSessionCookie('admin@example.com', 'admin');

    const escalateNew = await worker.fetch(
      new Request('https://api.example.workers.dev/api/admin/whitelist', {
        method: 'POST',
        headers: {
          Cookie: adminCookie,
          Origin: ALLOWED_ORIGIN,
          'X-Requested-With': 'fetch',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email: 'friend@example.com', role: 'owner' }),
      }),
      env,
    );
    expect(escalateNew.status).toBe(403);

    const escalateSelf = await worker.fetch(
      new Request('https://api.example.workers.dev/api/admin/whitelist', {
        method: 'POST',
        headers: {
          Cookie: adminCookie,
          Origin: ALLOWED_ORIGIN,
          'X-Requested-With': 'fetch',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email: 'admin@example.com', role: 'owner' }),
      }),
      env,
    );
    expect(escalateSelf.status).toBe(403);

    const deleteOwner = await worker.fetch(
      new Request('https://api.example.workers.dev/api/admin/whitelist/owner%40example.com', {
        method: 'DELETE',
        headers: {
          Cookie: adminCookie,
          Origin: ALLOWED_ORIGIN,
          'X-Requested-With': 'fetch',
        },
      }),
      env,
    );
    expect(deleteOwner.status).toBe(403);

    const badUri = await worker.fetch(
      new Request('https://api.example.workers.dev/api/admin/whitelist/%E0%A4%A', {
        method: 'DELETE',
        headers: {
          Cookie: ownerCookie,
          Origin: ALLOWED_ORIGIN,
          'X-Requested-With': 'fetch',
        },
      }),
      env,
    );
    expect(badUri.status).toBe(400);

    const revokeAdmin = await worker.fetch(
      new Request('https://api.example.workers.dev/api/admin/whitelist/admin%40example.com', {
        method: 'DELETE',
        headers: {
          Cookie: ownerCookie,
          Origin: ALLOWED_ORIGIN,
          'X-Requested-With': 'fetch',
        },
      }),
      env,
    );
    expect(revokeAdmin.status).toBe(200);
    expect(audit.some((a) => a.reason.startsWith('whitelist_revoked:by_owner@example.com'))).toBe(
      true,
    );

    const adminAfterRevoke = await worker.fetch(
      new Request('https://api.example.workers.dev/api/auth/me', {
        headers: { Cookie: adminCookie, Origin: ALLOWED_ORIGIN },
      }),
      env,
    );
    expect(adminAfterRevoke.status).toBe(401);
  });

  it('aggregates analytics via SQL, redacts leads for viewer and paginates leads for owner', async () => {
    const { db, events, leads } = createMockD1();
    const env = buildEnv(db);
    const now = new Date().toISOString();
    events.push({
      id: 'evt_old',
      event: 'page_view',
      timestamp: new Date(Date.now() - 10_000).toISOString(),
      session_id: 's1',
      visitor_id: 'v1',
      path: '/',
      locale: 'pt',
      device: 'desktop',
      viewport: '1440x900',
      referrer: 'direct',
      utm_source: null,
      utm_medium: null,
      utm_campaign: null,
      country: 'BR',
      meta_json: null,
    });
    events.push({
      id: 'evt_new',
      event: 'showreel_play',
      timestamp: now,
      session_id: 's1',
      visitor_id: 'v1',
      path: '/',
      locale: 'pt',
      device: 'desktop',
      viewport: '1440x900',
      referrer: 'direct',
      utm_source: null,
      utm_medium: null,
      utm_campaign: null,
      country: 'BR',
      meta_json: '{"title":"KINELUX: 10 YEARS!"}',
    });
    leads.push({
      id: 'KLX-12345678',
      project_type: 'vfx-film',
      timeline: 'this-month',
      name: 'Diretor',
      company: 'NoCandy',
      contact: 'dir@nocandy.film',
      reference_url: 'https://vimeo.com/1249460549',
      notes: 'VFX 45s',
      locale: 'pt',
      source_path: '/',
      created_at: now,
    });

    const ownerCookie = await makeSessionCookie('owner@example.com', 'owner');
    const ownerRes = await worker.fetch(
      new Request('https://api.example.workers.dev/api/admin/analytics?days=not-a-number', {
        headers: { Cookie: ownerCookie, Origin: ALLOWED_ORIGIN },
      }),
      env,
    );
    expect(ownerRes.status).toBe(200);
    const ownerData = (await ownerRes.json()) as {
      rangeDays: number;
      totals: { pageViews: number; showreelPlays: number };
      recentEvents: Array<{ id: string }>;
      leads: Array<{ id: string; referenceUrl: string }>;
      leadsTotal: number;
      leadsRedacted: boolean;
    };
    expect(ownerData.rangeDays).toBe(30);
    expect(ownerData.totals.pageViews).toBe(1);
    expect(ownerData.totals.showreelPlays).toBe(1);
    expect(ownerData.recentEvents[0]!.id).toBe('evt_new');
    expect(ownerData.leadsRedacted).toBe(false);
    expect(ownerData.leadsTotal).toBe(1);
    expect(ownerData.leads[0]!.referenceUrl).toBe('https://vimeo.com/1249460549');

    // Viewer must NOT receive lead PII
    const viewerCookie = await makeSessionCookie('viewer@example.com', 'viewer');
    const viewerRes = await worker.fetch(
      new Request('https://api.example.workers.dev/api/admin/analytics?days=30', {
        headers: { Cookie: viewerCookie, Origin: ALLOWED_ORIGIN },
      }),
      env,
    );
    expect(viewerRes.status).toBe(200);
    const viewerData = (await viewerRes.json()) as {
      leads: unknown[];
      leadsRedacted: boolean;
      leadsTotal: number;
    };
    expect(viewerData.leadsRedacted).toBe(true);
    expect(viewerData.leads).toEqual([]);
    expect(viewerData.leadsTotal).toBe(0);

    // Viewer is also forbidden from reading PII in /api/admin/audit
    const viewerAudit = await worker.fetch(
      new Request('https://api.example.workers.dev/api/admin/audit', {
        headers: { Cookie: viewerCookie, Origin: ALLOWED_ORIGIN },
      }),
      env,
    );
    expect(viewerAudit.status).toBe(403);
  });

  it('handles full /api/auth/callback flow (happy path, SameSite without Partitioned, cancel, state mismatch)', async () => {
    const { db, audit } = createMockD1();
    const env = buildEnv(db, {
      GOOGLE_CLIENT_ID: 'client-id-123',
      GOOGLE_CLIENT_SECRET: 'client-secret-456',
    });

    // Cancelled by user
    const cancelled = await worker.fetch(
      new Request('https://api.example.workers.dev/api/auth/callback?error=access_denied', {
        headers: { Cookie: 'kinelux_oauth_state=s1; kinelux_oauth_pkce=v1' },
      }),
      env,
    );
    expect(cancelled.status).toBe(302);
    expect(cancelled.headers.get('Location')).toContain('auth_error=oauth_cancelled');

    // State mismatch
    const badState = await worker.fetch(
      new Request('https://api.example.workers.dev/api/auth/callback?code=abc&state=wrong', {
        headers: { Cookie: 'kinelux_oauth_state=expected; kinelux_oauth_pkce=v1' },
      }),
      env,
    );
    expect(badState.status).toBe(302);
    expect(badState.headers.get('Location')).toContain('auth_error=invalid_state');

    // Happy path with mocked Google OAuth token + userinfo endpoints
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const target = String(input);
      if (target.includes('oauth2.googleapis.com/token')) {
        return new Response(JSON.stringify({ access_token: 'mock-access-token' }), { status: 200 });
      }
      if (target.includes('googleapis.com/oauth2/v3/userinfo')) {
        return new Response(
          JSON.stringify({
            email: 'owner@example.com',
            email_verified: true,
            name: 'Owner User',
          }),
          { status: 200 },
        );
      }
      return new Response('not found', { status: 404 });
    });

    // Cross-site staging (workers.dev -> github.io): __Host- cookie with SameSite=None and NO Partitioned
    const crossSiteRes = await worker.fetch(
      new Request('https://api.example.workers.dev/api/auth/callback?code=good&state=st123', {
        headers: {
          Cookie: `kinelux_oauth_state=st123; kinelux_oauth_pkce=pkce-verifier-xyz; kinelux_oauth_return=${encodeURIComponent('https://gmunaro.github.io/site-kinelux/ops-console')}`,
        },
      }),
      env,
    );
    expect(crossSiteRes.status).toBe(302);
    expect(crossSiteRes.headers.get('Location')).toBe(
      'https://gmunaro.github.io/site-kinelux/ops-console',
    );
    const crossCookie = crossSiteRes.headers.get('Set-Cookie') || '';
    expect(crossCookie).toContain(`${SESSION_COOKIE}=`);
    expect(crossCookie).toContain('SameSite=None');
    expect(crossCookie).not.toContain('Partitioned');
    expect(audit.some((a) => a.email === 'owner@example.com' && a.allowed === 1)).toBe(true);

    // Same-site custom domain (api.kinelux.com.br -> kinelux.com.br): SameSite=Lax
    const sameSiteRes = await worker.fetch(
      new Request('https://api.kinelux.com.br/api/auth/callback?code=good&state=st456', {
        headers: {
          Cookie: `kinelux_oauth_state=st456; kinelux_oauth_pkce=pkce-verifier-xyz; kinelux_oauth_return=${encodeURIComponent('https://kinelux.com.br/ops-console')}`,
        },
      }),
      env,
    );
    expect(sameSiteRes.status).toBe(302);
    expect(sameSiteRes.headers.get('Set-Cookie') || '').toContain('SameSite=Lax');
  });

  it('sanitizes returnTo and rate-limits /api/auth/login', async () => {
    const { db } = createMockD1();
    const env = buildEnv(db, {
      GOOGLE_CLIENT_ID: 'client-id-123',
      GOOGLE_CLIENT_SECRET: 'client-secret-456',
    });

    const res = await worker.fetch(
      new Request(
        'https://api.example.workers.dev/api/auth/login?returnTo=https://evil.example.com/ops-console',
        { headers: { 'CF-Connecting-IP': '192.0.2.50' } },
      ),
      env,
    );
    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toContain('https://accounts.google.com/o/oauth2/v2/auth');
    const cookies = res.headers.get('Set-Cookie') || '';
    expect(cookies).not.toContain('evil.example.com');
    expect(cookies).toContain('gmunaro.github.io');

    let status = 302;
    for (let i = 0; i < 12; i++) {
      const r = await worker.fetch(
        new Request('https://api.example.workers.dev/api/auth/login', {
          headers: { 'CF-Connecting-IP': '192.0.2.50' },
        }),
        env,
      );
      status = r.status;
    }
    expect(status).toBe(429);
  });

  it('persists creative direction lab votes and restricts reading votes to authenticated admins', async () => {
    const { db, labVotes } = createMockD1();
    const env = buildEnv(db);

    const badOrigin = await worker.fetch(
      new Request('https://api.example.workers.dev/api/lab/votes', {
        method: 'POST',
        headers: { Origin: 'https://evil.example.com', 'Content-Type': 'text/plain' },
        body: JSON.stringify({ favoriteDirection: 'A' }),
      }),
      env,
    );
    expect(badOrigin.status).toBe(403);

    const badDir = await worker.fetch(
      new Request('https://api.example.workers.dev/api/lab/votes', {
        method: 'POST',
        headers: { Origin: ALLOWED_ORIGIN, 'Content-Type': 'text/plain' },
        body: JSON.stringify({ favoriteDirection: 'Z' }),
      }),
      env,
    );
    expect(badDir.status).toBe(400);

    const ok = await worker.fetch(
      new Request('https://api.example.workers.dev/api/lab/votes', {
        method: 'POST',
        headers: {
          Origin: ALLOWED_ORIGIN,
          'Content-Type': 'text/plain;charset=UTF-8',
          'CF-Connecting-IP': '198.51.100.77',
        },
        body: JSON.stringify({
          voterName: 'Caio Alves',
          favoriteDirection: 'B',
          ratings: { A: 4, B: 5, C: 3 },
          selectedEffects: ['hero-fluid', 'fluid-brush-breakdown'],
          playerPreference: 'custom-r2',
          palettePreference: 'mono-black',
          removeNotes: 'Tirar badges amarelas',
        }),
      }),
      env,
    );
    expect(ok.status).toBe(201);
    const created = (await ok.json()) as { ok: boolean; id: string };
    expect(created.ok).toBe(true);
    expect(created.id.startsWith('LAB-')).toBe(true);
    expect(labVotes.length).toBe(1);

    const unauthRead = await worker.fetch(
      new Request('https://api.example.workers.dev/api/admin/lab-votes', {
        headers: { Origin: ALLOWED_ORIGIN },
      }),
      env,
    );
    expect(unauthRead.status).toBe(401);

    const ownerCookie = await makeSessionCookie('owner@example.com', 'owner');
    const authRead = await worker.fetch(
      new Request('https://api.example.workers.dev/api/admin/lab-votes', {
        headers: { Cookie: ownerCookie, Origin: ALLOWED_ORIGIN },
      }),
      env,
    );
    expect(authRead.status).toBe(200);
    const list = (await authRead.json()) as {
      votes: Array<{ id: string; voterName: string; favoriteDirection: string }>;
    };
    expect(list.votes.length).toBe(1);
    expect(list.votes[0]!.voterName).toBe('Caio Alves');
    expect(list.votes[0]!.favoriteDirection).toBe('B');
  });
});
