import {
  canRemoveWhitelistRecord,
  evaluateOAuthWhitelist,
  isValidEmailFormat,
  normalizeEmail,
  parseBootstrapEmails,
  type WhitelistRecord,
  type WhitelistRole,
} from './whitelist';

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<{ success: boolean }>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

interface Env {
  DB: D1Database;
  ALLOWED_ORIGINS: string;
  ADMIN_CONSOLE_URL: string;
  OAUTH_BOOTSTRAP_EMAILS: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  SESSION_SECRET: string;
}

interface SessionPayload {
  email: string;
  name: string;
  picture?: string;
  role: WhitelistRole;
  exp: number;
}

const SESSION_COOKIE = 'kinelux_ops_session';
const STATE_COOKIE = 'kinelux_oauth_state';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

const encoder = new TextEncoder();

function base64UrlEncode(bytes: Uint8Array): string {
  let str = '';
  for (const b of bytes) str += String.fromCharCode(b);
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(input: string): Uint8Array {
  const pad = input.length % 4 === 0 ? '' : '='.repeat(4 - (input.length % 4));
  const raw = atob(input.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function hmacSign(data: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  return base64UrlEncode(new Uint8Array(sig));
}

async function createSessionToken(payload: SessionPayload, secret: string): Promise<string> {
  const body = base64UrlEncode(encoder.encode(JSON.stringify(payload)));
  const sig = await hmacSign(body, secret);
  return `${body}.${sig}`;
}

async function verifySessionToken(
  token: string | undefined,
  secret: string,
): Promise<SessionPayload | null> {
  if (!token || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = await hmacSign(body, secret);
  if (sig !== expected) return null;
  try {
    const json = new TextDecoder().decode(base64UrlDecode(body));
    const parsed = JSON.parse(json) as SessionPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    out[k] = decodeURIComponent(v);
  }
  return out;
}

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin') || '';
  const allowed = (env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const matched = allowed.includes(origin) ? origin : allowed[0] || '';
  return {
    'Access-Control-Allow-Origin': matched,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}

function jsonResponse(
  data: unknown,
  status: number,
  request: Request,
  env: Env,
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders(request, env),
      ...extraHeaders,
    },
  });
}

async function listDbWhitelist(db: D1Database): Promise<WhitelistRecord[]> {
  const { results } = await db
    .prepare(
      'SELECT email, display_name, role, active, added_by, created_at FROM oauth_whitelist WHERE active = 1 ORDER BY created_at ASC',
    )
    .all<{
      email: string;
      display_name: string;
      role: WhitelistRole;
      active: number;
      added_by: string;
      created_at: string;
    }>();
  return results.map((r) => ({
    email: r.email,
    displayName: r.display_name,
    role: r.role,
    active: r.active === 1,
    addedBy: r.added_by,
    createdAt: r.created_at,
  }));
}

async function logAudit(
  db: D1Database,
  email: string,
  allowed: boolean,
  reason: string,
): Promise<void> {
  await db
    .prepare(
      'INSERT INTO auth_audit_log (id, email, provider, allowed, reason, timestamp) VALUES (?, ?, ?, ?, ?, ?)',
    )
    .bind(crypto.randomUUID(), email, 'google', allowed ? 1 : 0, reason, new Date().toISOString())
    .run();
}

async function requireAuthenticatedAdmin(
  request: Request,
  env: Env,
): Promise<SessionPayload | null> {
  const cookies = parseCookies(request.headers.get('Cookie'));
  const session = await verifySessionToken(cookies[SESSION_COOKIE], env.SESSION_SECRET);
  if (!session) return null;

  // Re-verify live against whitelist on every admin request so revoked users lose access immediately
  const records = await listDbWhitelist(env.DB);
  const bootstrap = parseBootstrapEmails(env.OAUTH_BOOTSTRAP_EMAILS);
  const check = evaluateOAuthWhitelist(
    { email: session.email, emailVerified: true },
    records,
    bootstrap,
  );
  if (!check.allowed) return null;
  return { ...session, role: check.role ?? session.role };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }

    // 1. Public telemetry collection endpoint
    if (url.pathname === '/api/collect' && request.method === 'POST') {
      try {
        const body = (await request.json()) as Record<string, unknown>;
        const event = String(body.event || '').slice(0, 60);
        const path = String(body.path || '/').slice(0, 240);
        if (!event || path.includes('ops-console')) {
          return jsonResponse({ ok: true }, 202, request, env);
        }
        const country = request.headers.get('CF-IPCountry') || 'BR';
        await env.DB.prepare(
          `INSERT OR IGNORE INTO analytics_events
            (id, event, timestamp, session_id, visitor_id, path, locale, device, viewport, referrer, utm_source, utm_medium, utm_campaign, country, meta_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
          .bind(
            String(body.id || crypto.randomUUID()),
            event,
            String(body.timestamp || new Date().toISOString()),
            String(body.sessionId || 'anon').slice(0, 80),
            String(body.visitorId || 'anon').slice(0, 80),
            path,
            String(body.locale || 'pt').slice(0, 8),
            String(body.device || 'desktop').slice(0, 16),
            String(body.viewport || '').slice(0, 24),
            String(body.referrer || 'direct').slice(0, 120),
            body.utmSource ? String(body.utmSource).slice(0, 80) : null,
            body.utmMedium ? String(body.utmMedium).slice(0, 80) : null,
            body.utmCampaign ? String(body.utmCampaign).slice(0, 80) : null,
            country,
            body.meta ? JSON.stringify(body.meta).slice(0, 1000) : null,
          )
          .run();

        return jsonResponse({ ok: true }, 202, request, env);
      } catch {
        return jsonResponse({ error: 'invalid_payload' }, 400, request, env);
      }
    }

    // 2. Start Google OAuth 2.0 flow
    if (url.pathname === '/api/auth/login' && request.method === 'GET') {
      const state = crypto.randomUUID();
      const callbackUrl = `${url.origin}/api/auth/callback`;
      const googleAuth = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      googleAuth.searchParams.set('client_id', env.GOOGLE_CLIENT_ID);
      googleAuth.searchParams.set('redirect_uri', callbackUrl);
      googleAuth.searchParams.set('response_type', 'code');
      googleAuth.searchParams.set('scope', 'openid email profile');
      googleAuth.searchParams.set('state', state);
      googleAuth.searchParams.set('prompt', 'select_account');

      return new Response(null, {
        status: 302,
        headers: {
          Location: googleAuth.toString(),
          'Set-Cookie': `${STATE_COOKIE}=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
        },
      });
    }

    // 3. Google OAuth 2.0 callback + server-side Whitelist check
    if (url.pathname === '/api/auth/callback' && request.method === 'GET') {
      const code = url.searchParams.get('code');
      const state = url.searchParams.get('state');
      const cookies = parseCookies(request.headers.get('Cookie'));
      const consoleUrl = env.ADMIN_CONSOLE_URL;

      if (!code || !state || state !== cookies[STATE_COOKIE]) {
        return Response.redirect(`${consoleUrl}?auth_error=invalid_state`, 302);
      }

      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: env.GOOGLE_CLIENT_ID,
          client_secret: env.GOOGLE_CLIENT_SECRET,
          redirect_uri: `${url.origin}/api/auth/callback`,
          grant_type: 'authorization_code',
        }),
      });
      if (!tokenRes.ok) {
        return Response.redirect(`${consoleUrl}?auth_error=token_exchange_failed`, 302);
      }
      const tokens = (await tokenRes.json()) as { access_token?: string };
      if (!tokens.access_token) {
        return Response.redirect(`${consoleUrl}?auth_error=missing_token`, 302);
      }

      const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
      if (!userRes.ok) {
        return Response.redirect(`${consoleUrl}?auth_error=userinfo_failed`, 302);
      }
      const profile = (await userRes.json()) as {
        email?: string;
        email_verified?: boolean;
        name?: string;
        picture?: string;
      };

      const dbRecords = await listDbWhitelist(env.DB);
      const bootstrap = parseBootstrapEmails(env.OAUTH_BOOTSTRAP_EMAILS);
      const decision = evaluateOAuthWhitelist(
        {
          email: profile.email || '',
          emailVerified: Boolean(profile.email_verified),
          name: profile.name,
          picture: profile.picture,
        },
        dbRecords,
        bootstrap,
      );

      await logAudit(env.DB, decision.email || 'unknown', decision.allowed, decision.reason);

      if (!decision.allowed) {
        return Response.redirect(`${consoleUrl}?auth_error=${decision.reason}`, 302);
      }

      const sessionToken = await createSessionToken(
        {
          email: decision.email,
          name: profile.name || decision.email,
          picture: profile.picture,
          role: decision.role ?? 'admin',
          exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
        },
        env.SESSION_SECRET,
      );

      return new Response(null, {
        status: 302,
        headers: {
          Location: consoleUrl,
          'Set-Cookie': `${SESSION_COOKIE}=${encodeURIComponent(sessionToken)}; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=${SESSION_TTL_SECONDS}`,
        },
      });
    }

    // 4. Current admin session
    if (url.pathname === '/api/auth/me' && request.method === 'GET') {
      const admin = await requireAuthenticatedAdmin(request, env);
      if (!admin) return jsonResponse({ error: 'unauthorized' }, 401, request, env);
      return jsonResponse({ user: admin }, 200, request, env);
    }

    // 5. Logout
    if (url.pathname === '/api/auth/logout' && request.method === 'POST') {
      return jsonResponse({ ok: true }, 200, request, env, {
        'Set-Cookie': `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=0`,
      });
    }

    // 6. Protected Admin Analytics endpoint
    if (url.pathname === '/api/admin/analytics' && request.method === 'GET') {
      const admin = await requireAuthenticatedAdmin(request, env);
      if (!admin) return jsonResponse({ error: 'unauthorized' }, 401, request, env);

      const days = Math.min(90, Math.max(1, Number(url.searchParams.get('days') || '30')));
      const cutoff = new Date(Date.now() - days * 86400000).toISOString();

      const { results } = await env.DB.prepare(
        'SELECT * FROM analytics_events WHERE timestamp >= ? ORDER BY timestamp ASC LIMIT 5000',
      )
        .bind(cutoff)
        .all<{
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
          meta_json: string | null;
        }>();

      // Aggregate metrics on the edge
      const visitors = new Set<string>();
      const sessions = new Set<string>();
      const pageCounts = new Map<string, number>();
      const projectCounts = new Map<string, number>();
      const referrerCounts = new Map<string, number>();
      const dailyMap = new Map<string, { views: number; leads: number }>();
      const devices = { mobile: 0, tablet: 0, desktop: 0 };
      const locales = { pt: 0, en: 0 };
      let pageViews = 0;
      let showreelPlays = 0;
      let videoPlays = 0;
      let briefingOpens = 0;
      let briefingSubmits = 0;
      let emailCopies = 0;
      let breakdownInteractions = 0;

      const bucketCount = Math.min(days, 14);
      for (let i = bucketCount - 1; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
        dailyMap.set(d, { views: 0, leads: 0 });
      }

      for (const row of results) {
        visitors.add(row.visitor_id);
        sessions.add(row.session_id);
        const dayKey = row.timestamp.slice(0, 10);
        const bucket = dailyMap.get(dayKey);
        const meta = row.meta_json ? (JSON.parse(row.meta_json) as Record<string, unknown>) : {};

        if (row.event === 'page_view') {
          pageViews++;
          if (row.device in devices) devices[row.device]++;
          if (row.locale in locales) locales[row.locale]++;
          pageCounts.set(row.path, (pageCounts.get(row.path) || 0) + 1);
          const src = row.utm_source || row.referrer || 'direct';
          referrerCounts.set(src, (referrerCounts.get(src) || 0) + 1);
          if (bucket) bucket.views++;
        } else if (row.event === 'showreel_play') {
          showreelPlays++;
          const title = String(meta.title || 'Showreel 10 Years');
          projectCounts.set(title, (projectCounts.get(title) || 0) + 1);
        } else if (row.event === 'video_play' || row.event === 'project_open') {
          if (row.event === 'video_play') videoPlays++;
          const title = String(meta.title || meta.slug || row.path);
          projectCounts.set(title, (projectCounts.get(title) || 0) + 1);
        } else if (row.event === 'briefing_open') {
          briefingOpens++;
        } else if (row.event === 'briefing_submit' || row.event === 'briefing_copy') {
          briefingSubmits++;
          if (bucket) bucket.leads++;
        } else if (row.event === 'email_copy') {
          emailCopies++;
          if (bucket) bucket.leads++;
        } else if (row.event === 'breakdown_interact') {
          breakdownInteractions++;
        }
      }

      const totalLeads = briefingSubmits + emailCopies;
      const conversionRate =
        sessions.size > 0 ? Number(((totalLeads / sessions.size) * 100).toFixed(1)) : 0;

      return jsonResponse(
        {
          rangeDays: days,
          totals: {
            pageViews,
            uniqueVisitors: visitors.size,
            sessions: sessions.size,
            showreelPlays,
            videoPlays,
            briefingOpens,
            briefingSubmits,
            emailCopies,
            breakdownInteractions,
            conversionRate,
          },
          dailySeries: [...dailyMap.entries()].map(([date, val]) => ({ date, ...val })),
          topPages: [...pageCounts.entries()]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 8)
            .map(([path, views]) => ({ path, views })),
          topProjects: [...projectCounts.entries()]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 8)
            .map(([label, count]) => ({ label, count })),
          devices,
          locales,
          referrers: [...referrerCounts.entries()]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 8)
            .map(([source, count]) => ({ source, count })),
          recentEvents: results
            .slice(-40)
            .reverse()
            .map((r) => ({
              id: r.id,
              event: r.event,
              timestamp: r.timestamp,
              sessionId: r.session_id,
              visitorId: r.visitor_id,
              path: r.path,
              locale: r.locale,
              device: r.device,
              viewport: r.viewport,
              referrer: r.referrer,
              meta: r.meta_json ? JSON.parse(r.meta_json) : undefined,
            })),
        },
        200,
        request,
        env,
      );
    }

    // 7. Whitelist Management Endpoints
    if (url.pathname === '/api/admin/whitelist' && request.method === 'GET') {
      const admin = await requireAuthenticatedAdmin(request, env);
      if (!admin) return jsonResponse({ error: 'unauthorized' }, 401, request, env);
      const entries = await listDbWhitelist(env.DB);
      return jsonResponse({ entries }, 200, request, env);
    }

    if (url.pathname === '/api/admin/whitelist' && request.method === 'POST') {
      const admin = await requireAuthenticatedAdmin(request, env);
      if (!admin || admin.role === 'viewer') {
        return jsonResponse({ error: 'forbidden' }, 403, request, env);
      }
      const body = (await request.json()) as {
        email?: string;
        displayName?: string;
        role?: WhitelistRole;
      };
      const email = normalizeEmail(body.email || '');
      if (!isValidEmailFormat(email)) {
        return jsonResponse({ error: 'Email invalido' }, 400, request, env);
      }
      const role: WhitelistRole =
        body.role === 'owner' || body.role === 'admin' || body.role === 'viewer'
          ? body.role
          : 'admin';
      const displayName = (body.displayName || email.split('@')[0] || 'Admin').trim().slice(0, 80);

      await env.DB.prepare(
        `INSERT INTO oauth_whitelist (email, display_name, role, active, added_by, created_at)
         VALUES (?, ?, ?, 1, ?, ?)
         ON CONFLICT(email) DO UPDATE SET display_name = excluded.display_name, role = excluded.role, active = 1`,
      )
        .bind(email, displayName, role, admin.email, new Date().toISOString())
        .run();

      const entries = await listDbWhitelist(env.DB);
      return jsonResponse({ entries }, 200, request, env);
    }

    if (url.pathname.startsWith('/api/admin/whitelist/') && request.method === 'DELETE') {
      const admin = await requireAuthenticatedAdmin(request, env);
      if (!admin || admin.role === 'viewer') {
        return jsonResponse({ error: 'forbidden' }, 403, request, env);
      }
      const targetEmail = decodeURIComponent(url.pathname.replace('/api/admin/whitelist/', ''));
      const records = await listDbWhitelist(env.DB);
      const check = canRemoveWhitelistRecord(targetEmail, admin.email, records);
      if (!check.ok) {
        return jsonResponse({ error: check.error }, 400, request, env);
      }
      await env.DB.prepare('UPDATE oauth_whitelist SET active = 0 WHERE email = ?')
        .bind(normalizeEmail(targetEmail))
        .run();
      const entries = await listDbWhitelist(env.DB);
      return jsonResponse({ entries }, 200, request, env);
    }

    // 8. OAuth Login Audit Log
    if (url.pathname === '/api/admin/audit' && request.method === 'GET') {
      const admin = await requireAuthenticatedAdmin(request, env);
      if (!admin) return jsonResponse({ error: 'unauthorized' }, 401, request, env);
      const { results } = await env.DB.prepare(
        'SELECT id, email, provider, allowed, reason, timestamp FROM auth_audit_log ORDER BY timestamp DESC LIMIT 50',
      ).all<{
        id: string;
        email: string;
        provider: 'google';
        allowed: number;
        reason: string;
        timestamp: string;
      }>();
      return jsonResponse(
        {
          audit: results.map((r) => ({
            ...r,
            allowed: r.allowed === 1,
          })),
        },
        200,
        request,
        env,
      );
    }

    return jsonResponse({ error: 'not_found' }, 404, request, env);
  },
};
