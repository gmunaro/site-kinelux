import {
  canRemoveWhitelistRecord,
  canUpsertWhitelistRecord,
  evaluateOAuthWhitelist,
  isValidEmailFormat,
  normalizeEmail,
  parseBootstrapEmails,
  type WhitelistRecord,
  type WhitelistRole,
} from './whitelist';

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<{ success: boolean }>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

export interface Env {
  DB: D1Database;
  ALLOWED_ORIGINS: string;
  ADMIN_CONSOLE_URL: string;
  OAUTH_BOOTSTRAP_EMAILS: string;
  BLOCKED_TRACKING_PATHS?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  SESSION_SECRET: string;
}

export interface SessionPayload {
  jti: string;
  email: string;
  name: string;
  picture?: string;
  role: WhitelistRole;
  exp: number;
}

const SESSION_COOKIE = 'kinelux_ops_session';
const STATE_COOKIE = 'kinelux_oauth_state';
const PKCE_COOKIE = 'kinelux_oauth_pkce';
const RETURN_COOKIE = 'kinelux_oauth_return';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const MAX_COLLECT_BYTES = 8192;
const MAX_LEAD_BYTES = 8192;
const BLOCKED_TRACKING_SEGMENTS = ['/ops-console', '/__studio-ops'];

const ALLOWED_EVENTS = new Set([
  'page_view',
  'showreel_play',
  'video_play',
  'project_open',
  'filter_change',
  'breakdown_interact',
  'packshot_open',
  'briefing_open',
  'briefing_submit',
  'briefing_copy',
  'email_copy',
  'outbound_click',
  'locale_change',
  'scroll_depth',
]);

const encoder = new TextEncoder();

// Per-isolate sliding-window rate limiter (defense-in-depth alongside Cloudflare WAF)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function resetRateLimiterForTests(): void {
  rateBuckets.clear();
}

function checkRateLimit(key: string, limit: number, windowMs = 60_000): boolean {
  const now = Date.now();
  const current = rateBuckets.get(key);
  if (!current || current.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    if (rateBuckets.size > 2000) {
      for (const [k, v] of rateBuckets) {
        if (v.resetAt <= now) rateBuckets.delete(k);
      }
    }
    return true;
  }
  if (current.count >= limit) return false;
  current.count += 1;
  return true;
}

function getClientIp(request: Request): string {
  return request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'unknown';
}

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

function constantTimeEqual(a: string, b: string): boolean {
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  if (aBytes.length !== bBytes.length) return false;
  let diff = 0;
  for (let i = 0; i < aBytes.length; i++) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}

async function sha256Base64Url(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(input));
  return base64UrlEncode(new Uint8Array(digest));
}

function generatePkceVerifier(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

async function hmacSign(data: string, secret: string): Promise<string> {
  if (!secret || secret.length < 16) {
    throw new Error('SESSION_SECRET is missing or too short');
  }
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

export async function createSessionToken(payload: SessionPayload, secret: string): Promise<string> {
  if (!secret || secret.length < 16) {
    throw new Error('SESSION_SECRET must be configured (>= 16 chars)');
  }
  const body = base64UrlEncode(encoder.encode(JSON.stringify(payload)));
  const sig = await hmacSign(body, secret);
  return `${body}.${sig}`;
}

export async function verifySessionToken(
  token: string | undefined,
  secret: string | undefined,
): Promise<SessionPayload | null> {
  if (!token || !secret || secret.length < 16 || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const expected = await hmacSign(body, secret);
  if (!constantTimeEqual(sig, expected)) return null;
  try {
    const json = new TextDecoder().decode(base64UrlDecode(body));
    const parsed = JSON.parse(json) as SessionPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000) || !parsed.jti) return null;
    return parsed;
  } catch {
    return null;
  }
}

function safeJsonParse(raw: string | null): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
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
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

function parseAllowedOrigins(env: Env): string[] {
  return (env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
}

function isOriginAllowed(origin: string | null, env: Env): boolean {
  if (!origin) return false;
  return parseAllowedOrigins(env).includes(origin);
}

function resolveSafeReturnUrl(candidate: string | null | undefined, env: Env): string {
  if (!candidate) return env.ADMIN_CONSOLE_URL;
  try {
    const parsed = new URL(candidate);
    if (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      isOriginAllowed(parsed.origin, env) &&
      parsed.pathname.includes('ops-console')
    ) {
      return `${parsed.origin}${parsed.pathname}`;
    }
  } catch {
    // ignore invalid returnTo
  }
  return env.ADMIN_CONSOLE_URL;
}

const TWO_PART_SUFFIXES = new Set([
  'com.br',
  'net.br',
  'org.br',
  'gov.br',
  'edu.br',
  'co.uk',
  'org.uk',
  'com.au',
  'co.jp',
  'github.io',
  'workers.dev',
  'pages.dev',
]);

export function getRegistrableDomain(hostname: string): string {
  const parts = hostname.toLowerCase().split('.').filter(Boolean);
  if (parts.length <= 2) return parts.join('.');
  const lastTwo = parts.slice(-2).join('.');
  if (TWO_PART_SUFFIXES.has(lastTwo)) {
    return parts.slice(-3).join('.');
  }
  return lastTwo;
}

export function isSameSiteDomain(targetUrl: string, workerUrl: string): boolean {
  try {
    const a = getRegistrableDomain(new URL(targetUrl).hostname);
    const b = getRegistrableDomain(new URL(workerUrl).hostname);
    return a.length > 0 && a === b;
  } catch {
    return false;
  }
}

function getBlockedTrackingSegments(env: Env): string[] {
  const custom = (env.BLOCKED_TRACKING_PATHS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return custom.length > 0 ? custom : BLOCKED_TRACKING_SEGMENTS;
}

function buildSessionCookieHeader(
  value: string,
  maxAge: number,
  targetConsoleUrl: string,
  workerOrigin: string,
): string {
  const sameSite = isSameSiteDomain(targetConsoleUrl, workerOrigin)
    ? 'SameSite=Lax'
    : 'SameSite=None; Partitioned';
  return `${SESSION_COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; ${sameSite}; Max-Age=${maxAge}`;
}

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin');
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Requested-With',
    Vary: 'Origin',
  };
  if (origin && isOriginAllowed(origin, env)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Credentials'] = 'true';
  }
  return headers;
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
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...corsHeaders(request, env),
      ...extraHeaders,
    },
  });
}

function checkCsrfForMutation(request: Request, env: Env, requireJsonBody: boolean): boolean {
  const origin = request.headers.get('Origin');
  if (!isOriginAllowed(origin, env)) return false;
  const requestedWith = request.headers.get('X-Requested-With');
  if (requestedWith !== 'fetch') return false;
  if (requireJsonBody) {
    const ct = (request.headers.get('Content-Type') || '').toLowerCase();
    if (!ct.startsWith('application/json')) return false;
  }
  return true;
}

async function listAllDbWhitelist(db: D1Database): Promise<WhitelistRecord[]> {
  const { results } = await db
    .prepare(
      'SELECT email, display_name, role, active, added_by, created_at FROM oauth_whitelist ORDER BY created_at ASC',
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
  provider = 'google',
): Promise<void> {
  await db
    .prepare(
      'INSERT INTO auth_audit_log (id, email, provider, allowed, reason, timestamp) VALUES (?, ?, ?, ?, ?, ?)',
    )
    .bind(crypto.randomUUID(), email, provider, allowed ? 1 : 0, reason, new Date().toISOString())
    .run();
}

async function requireAuthenticatedAdmin(
  request: Request,
  env: Env,
): Promise<SessionPayload | null> {
  const cookies = parseCookies(request.headers.get('Cookie'));
  const session = await verifySessionToken(cookies[SESSION_COOKIE], env.SESSION_SECRET);
  if (!session) return null;

  // Check if session was explicitly revoked on logout
  const revoked = await env.DB.prepare('SELECT jti FROM revoked_sessions WHERE jti = ?')
    .bind(session.jti)
    .first<{ jti: string }>();
  if (revoked) return null;

  const allRecords = await listAllDbWhitelist(env.DB);
  const bootstrap = parseBootstrapEmails(env.OAUTH_BOOTSTRAP_EMAILS);
  const check = evaluateOAuthWhitelist(
    { email: session.email, emailVerified: true },
    allRecords,
    bootstrap,
  );
  if (!check.allowed) return null;
  return { ...session, role: check.role ?? session.role };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const clientIp = getClientIp(request);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }

    // 0. Healthcheck (safe metadata only)
    if (url.pathname === '/api/health' && request.method === 'GET') {
      return jsonResponse(
        {
          ok: true,
          service: 'kinelux-analytics-api',
          oauthConfigured: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
          callbackUri: `${url.origin}/api/auth/callback`,
        },
        200,
        request,
        env,
      );
    }

    // 1. Public telemetry collection endpoint (origin-checked, server-generated ID, rate-limited)
    if (url.pathname === '/api/collect' && request.method === 'POST') {
      const origin = request.headers.get('Origin');
      if (!isOriginAllowed(origin, env)) {
        return jsonResponse({ error: 'origin_not_allowed' }, 403, request, env);
      }
      if (!checkRateLimit(`collect:${clientIp}`, 60, 60_000)) {
        return jsonResponse({ error: 'rate_limited' }, 429, request, env, { 'Retry-After': '60' });
      }
      try {
        const rawBody = await request.text();
        if (rawBody.length === 0 || rawBody.length > MAX_COLLECT_BYTES) {
          return jsonResponse({ error: 'payload_size_invalid' }, 413, request, env);
        }
        const body = JSON.parse(rawBody) as Record<string, unknown>;
        const event = String(body.event || '').slice(0, 60);
        const path = String(body.path || '/').slice(0, 240);
        const blockedSegments = getBlockedTrackingSegments(env);

        if (
          !ALLOWED_EVENTS.has(event) ||
          blockedSegments.some((seg) => path.includes(seg))
        ) {
          return jsonResponse({ ok: true }, 202, request, env);
        }

        const locale = body.locale === 'en' ? 'en' : 'pt';
        const device =
          body.device === 'mobile' || body.device === 'tablet' || body.device === 'desktop'
            ? body.device
            : 'desktop';
        const country = request.headers.get('CF-IPCountry') || 'BR';

        await env.DB.prepare(
          `INSERT INTO analytics_events
            (id, event, timestamp, session_id, visitor_id, path, locale, device, viewport, referrer, utm_source, utm_medium, utm_campaign, country, meta_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
          .bind(
            `evt_${crypto.randomUUID().slice(0, 16)}`,
            event,
            new Date().toISOString(),
            String(body.sessionId || 'anon').slice(0, 80),
            String(body.visitorId || 'anon').slice(0, 80),
            path,
            locale,
            device,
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

    // 1b. Public server-side lead capture endpoint (so briefings never depend solely on mailto)
    if (url.pathname === '/api/leads' && request.method === 'POST') {
      const origin = request.headers.get('Origin');
      if (!isOriginAllowed(origin, env)) {
        return jsonResponse({ error: 'origin_not_allowed' }, 403, request, env);
      }
      if (!checkRateLimit(`leads:${clientIp}`, 6, 60_000)) {
        return jsonResponse({ error: 'rate_limited' }, 429, request, env, { 'Retry-After': '60' });
      }
      try {
        const rawBody = await request.text();
        if (rawBody.length === 0 || rawBody.length > MAX_LEAD_BYTES) {
          return jsonResponse({ error: 'payload_size_invalid' }, 413, request, env);
        }
        const body = JSON.parse(rawBody) as Record<string, unknown>;
        const name = String(body.name || '').trim().slice(0, 120);
        const contact = String(body.contact || '').trim().slice(0, 160);
        if (name.length < 2 || contact.length < 5) {
          return jsonResponse({ error: 'invalid_lead_fields' }, 400, request, env);
        }

        const leadId = `KLX-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
        const now = new Date().toISOString();
        await env.DB.prepare(
          `INSERT INTO project_leads
            (id, project_type, timeline, name, company, contact, reference_url, notes, locale, source_path, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
          .bind(
            leadId,
            String(body.projectType || 'commercial-3d').slice(0, 40),
            String(body.timeline || 'this-month').slice(0, 40),
            name,
            String(body.company || '').trim().slice(0, 120),
            contact,
            String(body.referenceUrl || '').trim().slice(0, 300),
            String(body.notes || '').trim().slice(0, 1500),
            body.locale === 'en' ? 'en' : 'pt',
            String(body.sourcePath || '/').slice(0, 200),
            now,
          )
          .run();

        return jsonResponse({ ok: true, id: leadId, createdAt: now }, 201, request, env);
      } catch {
        return jsonResponse({ error: 'invalid_payload' }, 400, request, env);
      }
    }

    // 2. Start Google OAuth 2.0 + PKCE flow
    if (url.pathname === '/api/auth/login' && request.method === 'GET') {
      if (!checkRateLimit(`oauth_login:${clientIp}`, 12, 60_000)) {
        return new Response('Too many login attempts. Retry in 60 seconds.', {
          status: 429,
          headers: { 'Retry-After': '60' },
        });
      }
      const safeReturn = resolveSafeReturnUrl(url.searchParams.get('returnTo'), env);
      if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
        return Response.redirect(`${safeReturn}?auth_error=oauth_not_configured`, 302);
      }
      if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 16) {
        return Response.redirect(`${safeReturn}?auth_error=session_secret_missing`, 302);
      }

      const state = crypto.randomUUID();
      const verifier = generatePkceVerifier();
      const challenge = await sha256Base64Url(verifier);
      const callbackUrl = `${url.origin}/api/auth/callback`;

      const googleAuth = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      googleAuth.searchParams.set('client_id', env.GOOGLE_CLIENT_ID);
      googleAuth.searchParams.set('redirect_uri', callbackUrl);
      googleAuth.searchParams.set('response_type', 'code');
      googleAuth.searchParams.set('scope', 'openid email profile');
      googleAuth.searchParams.set('state', state);
      googleAuth.searchParams.set('code_challenge', challenge);
      googleAuth.searchParams.set('code_challenge_method', 'S256');
      googleAuth.searchParams.set('prompt', 'select_account');

      const headers = new Headers({ Location: googleAuth.toString() });
      headers.append(
        'Set-Cookie',
        `${STATE_COOKIE}=${state}; Path=/api/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
      );
      headers.append(
        'Set-Cookie',
        `${PKCE_COOKIE}=${verifier}; Path=/api/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
      );
      headers.append(
        'Set-Cookie',
        `${RETURN_COOKIE}=${encodeURIComponent(safeReturn)}; Path=/api/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
      );
      return new Response(null, { status: 302, headers });
    }

    // 3. Google OAuth 2.0 callback + PKCE + server-side Whitelist check
    if (url.pathname === '/api/auth/callback' && request.method === 'GET') {
      if (!checkRateLimit(`oauth_cb:${clientIp}`, 15, 60_000)) {
        return new Response('Too many callback attempts.', {
          status: 429,
          headers: { 'Retry-After': '60' },
        });
      }
      const code = url.searchParams.get('code');
      const state = url.searchParams.get('state');
      const cookies = parseCookies(request.headers.get('Cookie'));
      const consoleUrl = resolveSafeReturnUrl(cookies[RETURN_COOKIE], env);

      const clearTempCookies = (headers: Headers) => {
        headers.append(
          'Set-Cookie',
          `${STATE_COOKIE}=; Path=/api/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=0`,
        );
        headers.append(
          'Set-Cookie',
          `${PKCE_COOKIE}=; Path=/api/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=0`,
        );
        headers.append(
          'Set-Cookie',
          `${RETURN_COOKIE}=; Path=/api/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=0`,
        );
      };

      const redirectError = (codeName: string) => {
        const headers = new Headers({ Location: `${consoleUrl}?auth_error=${codeName}` });
        clearTempCookies(headers);
        return new Response(null, { status: 302, headers });
      };

      if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
        return redirectError('oauth_not_configured');
      }
      if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 16) {
        return redirectError('session_secret_missing');
      }
      if (url.searchParams.get('error')) {
        return redirectError('oauth_cancelled');
      }
      if (!code || !state || !cookies[STATE_COOKIE] || !constantTimeEqual(state, cookies[STATE_COOKIE]!)) {
        return redirectError('invalid_state');
      }
      const verifier = cookies[PKCE_COOKIE];
      if (!verifier) {
        return redirectError('missing_pkce');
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
          code_verifier: verifier,
        }),
      });
      if (!tokenRes.ok) {
        return redirectError('token_exchange_failed');
      }
      const tokens = (await tokenRes.json()) as { access_token?: string };
      if (!tokens.access_token) {
        return redirectError('missing_token');
      }

      const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
      if (!userRes.ok) {
        return redirectError('userinfo_failed');
      }
      const profile = (await userRes.json()) as {
        email?: string;
        email_verified?: boolean;
        name?: string;
        picture?: string;
      };

      const allRecords = await listAllDbWhitelist(env.DB);
      const bootstrap = parseBootstrapEmails(env.OAUTH_BOOTSTRAP_EMAILS);
      const decision = evaluateOAuthWhitelist(
        {
          email: profile.email || '',
          emailVerified: Boolean(profile.email_verified),
          name: profile.name,
          picture: profile.picture,
        },
        allRecords,
        bootstrap,
      );

      await logAudit(env.DB, decision.email || 'unknown', decision.allowed, decision.reason);

      if (!decision.allowed) {
        return redirectError(decision.reason);
      }

      const sessionToken = await createSessionToken(
        {
          jti: crypto.randomUUID(),
          email: decision.email,
          name: profile.name || decision.email,
          picture: profile.picture,
          role: decision.role ?? 'admin',
          exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
        },
        env.SESSION_SECRET,
      );

      const headers = new Headers({ Location: consoleUrl });
      clearTempCookies(headers);
      headers.append(
        'Set-Cookie',
        buildSessionCookieHeader(sessionToken, SESSION_TTL_SECONDS, consoleUrl, url.origin),
      );
      return new Response(null, { status: 302, headers });
    }

    // 4. Current admin session
    if (url.pathname === '/api/auth/me' && request.method === 'GET') {
      const admin = await requireAuthenticatedAdmin(request, env);
      if (!admin) return jsonResponse({ error: 'unauthorized' }, 401, request, env);
      return jsonResponse({ user: admin }, 200, request, env);
    }

    // 5. Logout (CSRF-checked + server-side jti revocation)
    if (url.pathname === '/api/auth/logout' && request.method === 'POST') {
      if (!checkCsrfForMutation(request, env, false)) {
        return jsonResponse({ error: 'csrf_blocked' }, 403, request, env);
      }
      const cookies = parseCookies(request.headers.get('Cookie'));
      const session = await verifySessionToken(cookies[SESSION_COOKIE], env.SESSION_SECRET);
      if (session) {
        await env.DB.prepare(
          'INSERT OR IGNORE INTO revoked_sessions (jti, revoked_at, expires_at) VALUES (?, ?, ?)',
        )
          .bind(session.jti, new Date().toISOString(), session.exp)
          .run();
      }
      const clearTarget = request.headers.get('Origin') || env.ADMIN_CONSOLE_URL;
      return jsonResponse({ ok: true }, 200, request, env, {
        'Set-Cookie': buildSessionCookieHeader('', 0, clearTarget, url.origin),
      });
    }

    // 6. Protected Admin Analytics endpoint (recent-first DESC + validated days + leads)
    if (url.pathname === '/api/admin/analytics' && request.method === 'GET') {
      const admin = await requireAuthenticatedAdmin(request, env);
      if (!admin) return jsonResponse({ error: 'unauthorized' }, 401, request, env);

      const rawDays = Number(url.searchParams.get('days') || '30');
      const days = Number.isFinite(rawDays) ? Math.min(90, Math.max(1, Math.trunc(rawDays))) : 30;
      const cutoff = new Date(Date.now() - days * 86400000).toISOString();

      const [{ results: descResults }, { results: leads }] = await Promise.all([
        env.DB.prepare(
          'SELECT * FROM analytics_events WHERE timestamp >= ? ORDER BY timestamp DESC LIMIT 5000',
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
          }>(),
        env.DB.prepare(
          'SELECT id, project_type, timeline, name, company, contact, reference_url, notes, locale, source_path, created_at FROM project_leads ORDER BY created_at DESC LIMIT 50',
        ).all<{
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
        }>(),
      ]);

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

      for (const row of descResults) {
        visitors.add(row.visitor_id);
        sessions.add(row.session_id);
        const dayKey = row.timestamp.slice(0, 10);
        const bucket = dailyMap.get(dayKey);
        const meta = safeJsonParse(row.meta_json);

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
          recentEvents: descResults.slice(0, 40).map((r) => ({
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
            meta: r.meta_json ? safeJsonParse(r.meta_json) : undefined,
          })),
          leads: leads.map((l) => ({
            id: l.id,
            projectType: l.project_type,
            timeline: l.timeline,
            name: l.name,
            company: l.company,
            contact: l.contact,
            referenceUrl: l.reference_url,
            notes: l.notes,
            locale: l.locale,
            sourcePath: l.source_path,
            createdAt: l.created_at,
          })),
        },
        200,
        request,
        env,
      );
    }

    // 7. Whitelist Management Endpoints (CSRF + Strict RBAC + Audit Log)
    if (url.pathname === '/api/admin/whitelist' && request.method === 'GET') {
      const admin = await requireAuthenticatedAdmin(request, env);
      if (!admin) return jsonResponse({ error: 'unauthorized' }, 401, request, env);
      const entries = (await listAllDbWhitelist(env.DB)).filter((e) => e.active);
      return jsonResponse({ entries }, 200, request, env);
    }

    if (url.pathname === '/api/admin/whitelist' && request.method === 'POST') {
      if (!checkCsrfForMutation(request, env, true)) {
        return jsonResponse({ error: 'csrf_blocked' }, 403, request, env);
      }
      const admin = await requireAuthenticatedAdmin(request, env);
      if (!admin) return jsonResponse({ error: 'unauthorized' }, 401, request, env);

      let body: { email?: string; displayName?: string; role?: WhitelistRole };
      try {
        body = (await request.json()) as {
          email?: string;
          displayName?: string;
          role?: WhitelistRole;
        };
      } catch {
        return jsonResponse({ error: 'JSON inválido' }, 400, request, env);
      }

      const email = normalizeEmail(body.email || '');
      if (!isValidEmailFormat(email)) {
        return jsonResponse({ error: 'Email inválido' }, 400, request, env);
      }
      const role: WhitelistRole =
        body.role === 'owner' || body.role === 'admin' || body.role === 'viewer'
          ? body.role
          : 'admin';

      const allRecords = await listAllDbWhitelist(env.DB);
      const perm = canUpsertWhitelistRecord(admin, email, role, allRecords);
      if (!perm.ok) {
        return jsonResponse({ error: perm.error || 'forbidden' }, 403, request, env);
      }

      const displayName = (body.displayName || email.split('@')[0] || 'Admin').trim().slice(0, 80);
      await env.DB.prepare(
        `INSERT INTO oauth_whitelist (email, display_name, role, active, added_by, created_at)
         VALUES (?, ?, ?, 1, ?, ?)
         ON CONFLICT(email) DO UPDATE SET display_name = excluded.display_name, role = excluded.role, added_by = excluded.added_by, active = 1`,
      )
        .bind(email, displayName, role, admin.email, new Date().toISOString())
        .run();

      await logAudit(env.DB, email, true, `whitelist_upsert:${role}:by_${admin.email}`, 'admin_action');
      const entries = (await listAllDbWhitelist(env.DB)).filter((e) => e.active);
      return jsonResponse({ entries }, 200, request, env);
    }

    if (url.pathname.startsWith('/api/admin/whitelist/') && request.method === 'DELETE') {
      if (!checkCsrfForMutation(request, env, false)) {
        return jsonResponse({ error: 'csrf_blocked' }, 403, request, env);
      }
      const admin = await requireAuthenticatedAdmin(request, env);
      if (!admin) return jsonResponse({ error: 'unauthorized' }, 401, request, env);

      let targetEmail: string;
      try {
        targetEmail = decodeURIComponent(url.pathname.replace('/api/admin/whitelist/', ''));
      } catch {
        return jsonResponse({ error: 'URI inválida' }, 400, request, env);
      }

      const allRecords = await listAllDbWhitelist(env.DB);
      const check = canRemoveWhitelistRecord(targetEmail, admin, allRecords);
      if (!check.ok) {
        const status = check.error?.includes('Apenas owners') || check.error?.includes('Permissão') ? 403 : 400;
        return jsonResponse({ error: check.error }, status, request, env);
      }

      const normalizedTarget = normalizeEmail(targetEmail);
      await env.DB.prepare('UPDATE oauth_whitelist SET active = 0 WHERE email = ?')
        .bind(normalizedTarget)
        .run();

      await logAudit(env.DB, normalizedTarget, false, `whitelist_revoked:by_${admin.email}`, 'admin_action');
      const entries = (await listAllDbWhitelist(env.DB)).filter((e) => e.active);
      return jsonResponse({ entries }, 200, request, env);
    }

    // 8. OAuth & Admin Audit Log
    if (url.pathname === '/api/admin/audit' && request.method === 'GET') {
      const admin = await requireAuthenticatedAdmin(request, env);
      if (!admin) return jsonResponse({ error: 'unauthorized' }, 401, request, env);
      const { results } = await env.DB.prepare(
        'SELECT id, email, provider, allowed, reason, timestamp FROM auth_audit_log ORDER BY timestamp DESC LIMIT 50',
      ).all<{
        id: string;
        email: string;
        provider: string;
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
