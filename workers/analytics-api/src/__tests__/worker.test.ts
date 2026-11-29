import { beforeEach, describe, expect, it } from 'vitest';
import worker, {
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
      'gmunaro@gmail.com',
      {
        email: 'gmunaro@gmail.com',
        display_name: 'gmunaro',
        role: 'owner',
        active: 1,
        added_by: 'bootstrap',
        created_at: '2026-11-29T00:00:00.000Z',
      },
    ],
    [
      'caio@kinelux.com.br',
      {
        email: 'caio@kinelux.com.br',
        display_name: 'Caio Alves',
        role: 'admin',
        active: 1,
        added_by: 'bootstrap',
        created_at: '2026-11-29T00:00:00.000Z',
      },
    ],
    [
      'viewer@kinelux.com.br',
      {
        email: 'viewer@kinelux.com.br',
        display_name: 'Viewer',
        role: 'viewer',
        active: 1,
        added_by: 'gmunaro@gmail.com',
        created_at: '2026-11-29T00:01:00.000Z',
      },
    ],
  ]);
  const events: MockEventRow[] = [];
  const leads: MockLeadRow[] = [];
  const audit: MockAuditRow[] = [];
  const revokedSessions = new Set<string>();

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
          if (query.includes('FROM analytics_events')) {
            const cutoff = String(args[0] || '');
            const rows = events
              .filter((e) => e.timestamp >= cutoff)
              .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
            return { results: rows as unknown as T[] };
          }
          if (query.includes('FROM project_leads')) {
            const rows = [...leads].sort((a, b) => b.created_at.localeCompare(a.created_at));
            return { results: rows as unknown as T[] };
          }
          if (query.includes('FROM auth_audit_log')) {
            const rows = [...audit].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
            return { results: rows as unknown as T[] };
          }
          return { results: [] };
        },
        async first<T = Record<string, unknown>>() {
          if (query.includes('FROM revoked_sessions')) {
            const jti = String(args[0] || '');
            return revokedSessions.has(jti) ? ({ jti } as unknown as T) : null;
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
            revokedSessions.add(String(args[0]));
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

  return { db, whitelist, events, leads, audit, revokedSessions };
}

const TEST_SECRET = 'super-secret-signing-key-32chars-minimum';
const ALLOWED_ORIGIN = 'https://gmunaro.github.io';

function buildEnv(db: D1Database, overrides: Partial<Env> = {}): Env {
  return {
    DB: db,
    ALLOWED_ORIGINS: 'https://gmunaro.github.io,https://kinelux.com.br',
    ADMIN_CONSOLE_URL: 'https://gmunaro.github.io/site-kinelux/ops-console',
    OAUTH_BOOTSTRAP_EMAILS: 'gmunaro@gmail.com,midiamunaro@gmail.com',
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
  return `kinelux_ops_session=${encodeURIComponent(token)}`;
}

describe('Analytics & OAuth Worker HTTP security suite', () => {
  beforeEach(() => {
    resetRateLimiterForTests();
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
    const json = (await res.json()) as { ok: boolean; oauthConfigured: boolean };
    expect(json.ok).toBe(true);
    expect(json.oauthConfigured).toBe(false);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ALLOWED_ORIGIN);
  });

  it('protects /api/collect against bad origins, bad payloads, admin path leaks and flooding', async () => {
    const { db, events } = createMockD1();
    const env = buildEnv(db);

    // Evil origin rejected
    const badOrigin = await worker.fetch(
      new Request('https://api.example.workers.dev/api/collect', {
        method: 'POST',
        headers: { Origin: 'https://evil.example.com', 'Content-Type': 'text/plain' },
        body: JSON.stringify({ event: 'page_view', path: '/' }),
      }),
      env,
    );
    expect(badOrigin.status).toBe(403);

    // Missing origin rejected
    const noOrigin = await worker.fetch(
      new Request('https://api.example.workers.dev/api/collect', {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ event: 'page_view', path: '/' }),
      }),
      env,
    );
    expect(noOrigin.status).toBe(403);

    // Malformed JSON -> 400
    const badJson = await worker.fetch(
      new Request('https://api.example.workers.dev/api/collect', {
        method: 'POST',
        headers: { Origin: ALLOWED_ORIGIN, 'Content-Type': 'text/plain' },
        body: '{not-json',
      }),
      env,
    );
    expect(badJson.status).toBe(400);

    // Hidden admin route silently dropped (202, zero rows inserted)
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

    // Valid text/plain beacon accepted with server-generated ID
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

    // Oversized payload -> 413
    const huge = await worker.fetch(
      new Request('https://api.example.workers.dev/api/collect', {
        method: 'POST',
        headers: { Origin: ALLOWED_ORIGIN, 'Content-Type': 'text/plain' },
        body: 'x'.repeat(9000),
      }),
      env,
    );
    expect(huge.status).toBe(413);
  });

  it('persists leads via POST /api/leads and enforces validation + rate limiting', async () => {
    const { db, leads } = createMockD1();
    const env = buildEnv(db);

    const invalid = await worker.fetch(
      new Request('https://api.example.workers.dev/api/leads', {
        method: 'POST',
        headers: {
          Origin: ALLOWED_ORIGIN,
          'Content-Type': 'text/plain',
          'CF-Connecting-IP': '198.51.100.1',
        },
        body: JSON.stringify({ name: 'A', contact: 'x' }),
      }),
      env,
    );
    expect(invalid.status).toBe(400);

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
          notes: 'Packshot 3D 30s',
          locale: 'pt',
          sourcePath: '/contato',
        }),
      }),
      env,
    );
    expect(ok.status).toBe(201);
    const data = (await ok.json()) as { ok: boolean; id: string };
    expect(data.id.startsWith('KLX-')).toBe(true);
    expect(leads.length).toBe(1);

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
        env,
      );
      lastStatus = r.status;
    }
    expect(lastStatus).toBe(429);
  });

  it('blocks CSRF attacks on POST/DELETE admin endpoints and logout', async () => {
    const { db, whitelist } = createMockD1();
    const env = buildEnv(db);
    const ownerCookie = await makeSessionCookie('gmunaro@gmail.com', 'owner');

    // Classic <form enctype="text/plain"> CSRF from attacker site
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

    // Same allowed origin but missing X-Requested-With: fetch -> 403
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

    // Wrong Content-Type even with allowed origin & header -> 403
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

    // Logout CSRF without header -> 403
    const logoutCsrf = await worker.fetch(
      new Request('https://api.example.workers.dev/api/auth/logout', {
        method: 'POST',
        headers: { Cookie: ownerCookie, Origin: 'https://evil.example.com' },
      }),
      env,
    );
    expect(logoutCsrf.status).toBe(403);
  });

  it('revokes session jti server-side on logout so replaying the cookie fails with 401', async () => {
    const { db } = createMockD1();
    const env = buildEnv(db);
    const ownerCookie = await makeSessionCookie('gmunaro@gmail.com', 'owner', 'jti-logout-test');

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

    // Replaying the old valid JWT cookie now fails immediately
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
    const ownerCookie = await makeSessionCookie('gmunaro@gmail.com', 'owner');
    const adminCookie = await makeSessionCookie('caio@kinelux.com.br', 'admin');

    // Admin tries to create an owner -> 403
    const escalateNew = await worker.fetch(
      new Request('https://api.example.workers.dev/api/admin/whitelist', {
        method: 'POST',
        headers: {
          Cookie: adminCookie,
          Origin: ALLOWED_ORIGIN,
          'X-Requested-With': 'fetch',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email: 'friend@kinelux.com.br', role: 'owner' }),
      }),
      env,
    );
    expect(escalateNew.status).toBe(403);

    // Admin tries to promote self to owner -> 403
    const escalateSelf = await worker.fetch(
      new Request('https://api.example.workers.dev/api/admin/whitelist', {
        method: 'POST',
        headers: {
          Cookie: adminCookie,
          Origin: ALLOWED_ORIGIN,
          'X-Requested-With': 'fetch',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email: 'caio@kinelux.com.br', role: 'owner' }),
      }),
      env,
    );
    expect(escalateSelf.status).toBe(403);

    // Admin tries to delete owner -> 403
    const deleteOwner = await worker.fetch(
      new Request('https://api.example.workers.dev/api/admin/whitelist/gmunaro%40gmail.com', {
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

    // Malformed URI in DELETE -> 400 (no uncaught 500)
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

    // Owner revokes Caio -> 200 + audit log + Caio's existing session immediately rejected with 401
    const revokeCaio = await worker.fetch(
      new Request('https://api.example.workers.dev/api/admin/whitelist/caio%40kinelux.com.br', {
        method: 'DELETE',
        headers: {
          Cookie: ownerCookie,
          Origin: ALLOWED_ORIGIN,
          'X-Requested-With': 'fetch',
        },
      }),
      env,
    );
    expect(revokeCaio.status).toBe(200);
    expect(audit.some((a) => a.reason.startsWith('whitelist_revoked:by_gmunaro@gmail.com'))).toBe(
      true,
    );

    const caioAfterRevoke = await worker.fetch(
      new Request('https://api.example.workers.dev/api/auth/me', {
        headers: { Cookie: adminCookie, Origin: ALLOWED_ORIGIN },
      }),
      env,
    );
    expect(caioAfterRevoke.status).toBe(401);
  });

  it('handles invalid days query, DESC ordering and returns leads on /api/admin/analytics', async () => {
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
      reference_url: '',
      notes: 'VFX 45s',
      locale: 'pt',
      source_path: '/',
      created_at: now,
    });

    const ownerCookie = await makeSessionCookie('gmunaro@gmail.com', 'owner');
    const res = await worker.fetch(
      new Request('https://api.example.workers.dev/api/admin/analytics?days=not-a-number', {
        headers: { Cookie: ownerCookie, Origin: ALLOWED_ORIGIN },
      }),
      env,
    );
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      rangeDays: number;
      recentEvents: Array<{ id: string }>;
      leads: Array<{ id: string }>;
    };
    expect(data.rangeDays).toBe(30);
    expect(data.recentEvents[0]!.id).toBe('evt_new');
    expect(data.leads.length).toBe(1);
    expect(data.leads[0]!.id).toBe('KLX-12345678');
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

    // Hit rate limit (12/min)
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
});
