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
import { cleanMeta, parseMeta } from '../../../src/lib/eventMeta';
import { REPLAY_MAX_CHUNK_BYTES } from '../../../src/lib/replay';
import { pruneReplays, readReplay, saveReplayChunk } from './replays';
import {
  countReturningVisitors,
  listTopPlaces,
  listVisitors,
  readVisitor,
  readVisitorOrigin,
  savePostalAddress,
  type VisitorKind,
} from './visitors';

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<{ success: boolean }>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

export interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

export interface Env {
  DB: D1Database;
  ALLOWED_ORIGINS: string;
  ADMIN_CONSOLE_URL: string;
  OAUTH_BOOTSTRAP_EMAILS: string;
  BLOCKED_TRACKING_PATHS?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  LEAD_WEBHOOK_URL?: string;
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

export const SESSION_COOKIE = '__Host-kinelux_ops_session';
const STATE_COOKIE = 'kinelux_oauth_state';
const PKCE_COOKIE = 'kinelux_oauth_pkce';
const RETURN_COOKIE = 'kinelux_oauth_return';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const RETENTION_DAYS = 365;
const MAX_COLLECT_BYTES = 8192;
const MAX_LEAD_BYTES = 8192;
const BLOCKED_TRACKING_SEGMENTS = ['/ops-console', '/__studio-ops', '/lab'];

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

/** Whole number from the query string, kept inside [min, max]. */
function intParam(url: URL, name: string, fallback: number, min: number, max: number): number {
  const value = Number(url.searchParams.get(name) || fallback);
  return Number.isFinite(value) ? Math.min(max, Math.max(min, Math.trunc(value))) : fallback;
}

/** Last segment of the path, or null when it is not a plain id. */
function idFromPath(url: URL, prefix: string): string | null {
  const id = url.pathname.slice(prefix.length);
  return /^[\w-]{1,80}$/.test(id) ? id : null;
}

async function readBoundedBody(
  request: Request,
  maxBytes: number,
): Promise<{ ok: true; text: string } | { ok: false; status: number }> {
  const clHeader = request.headers.get('Content-Length');
  if (clHeader !== null) {
    const declared = Number(clHeader);
    if (!Number.isFinite(declared) || declared <= 0 || declared > maxBytes) {
      return { ok: false, status: 413 };
    }
  }
  if (request.body) {
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > maxBytes) {
            await reader.cancel().catch(() => {});
            return { ok: false, status: 413 };
          }
          chunks.push(value);
        }
      }
    } finally {
      reader.releaseLock();
    }
    if (totalBytes === 0) return { ok: false, status: 413 };
    const merged = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return { ok: true, text: new TextDecoder().decode(merged) };
  }

  const text = await request.text();
  const byteLength = encoder.encode(text).byteLength;
  if (byteLength === 0 || byteLength > maxBytes) {
    return { ok: false, status: 413 };
  }
  return { ok: true, text };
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

/**
 * Uses __Host- prefix (Path=/; Secure; no Domain) for cookie-tossing protection.
 * Uses SameSite=Lax when console and API share the same registrable domain (e.g. kinelux.com.br + api.kinelux.com.br).
 * Uses SameSite=None (without Partitioned, because CHIPS cookies written on top-level callback navigation on workers.dev
 * would not be visible to subresource fetches from github.io).
 */
function buildSessionCookieHeader(
  value: string,
  maxAge: number,
  targetConsoleUrl: string,
  workerOrigin: string,
): string {
  const sameSite = isSameSiteDomain(targetConsoleUrl, workerOrigin)
    ? 'SameSite=Lax'
    : 'SameSite=None';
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

async function pruneExpiredData(db: D1Database, pruneEvents = false): Promise<void> {
  const nowSec = Math.floor(Date.now() / 1000);
  await db.prepare('DELETE FROM revoked_sessions WHERE expires_at < ?').bind(nowSec).run();
  if (pruneEvents) {
    const retentionCutoff = new Date(Date.now() - RETENTION_DAYS * 86400000).toISOString();
    await db
      .prepare('DELETE FROM analytics_events WHERE timestamp < ?')
      .bind(retentionCutoff)
      .run();
    await pruneReplays(db);
  }
}

async function notifyLeadWebhook(
  webhookUrl: string,
  lead: {
    id: string;
    name: string;
    company: string;
    contact: string;
    projectType: string;
    timeline: string;
    referenceUrl: string;
    notes: string;
    locale: string;
  },
): Promise<boolean> {
  const summary = [
    `Novo briefing Kinelux (${lead.id})`,
    `Nome: ${lead.name}${lead.company ? ` (${lead.company})` : ''}`,
    `Contato: ${lead.contact}`,
    `Tipo: ${lead.projectType} | Prazo: ${lead.timeline}`,
    lead.referenceUrl ? `Referencia: ${lead.referenceUrl}` : '',
    lead.notes ? `Escopo: ${lead.notes}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const signal =
      typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
        ? AbortSignal.timeout(2500)
        : undefined;
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        text: summary,
        content: summary,
        allowed_mentions: { parse: [] },
        lead,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function requireAuthenticatedAdmin(
  request: Request,
  env: Env,
): Promise<SessionPayload | null> {
  const cookies = parseCookies(request.headers.get('Cookie'));
  const session = await verifySessionToken(cookies[SESSION_COOKIE], env.SESSION_SECRET);
  if (!session) return null;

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
  async fetch(request: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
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
          leadWebhookConfigured: Boolean(env.LEAD_WEBHOOK_URL),
          callbackUri: `${url.origin}/api/auth/callback`,
        },
        200,
        request,
        env,
      );
    }

    // 1. Public telemetry collection endpoint (origin-checked, byte-bounded, server-generated ID, rate-limited)
    if (url.pathname === '/api/collect' && request.method === 'POST') {
      const origin = request.headers.get('Origin');
      if (!isOriginAllowed(origin, env)) {
        return jsonResponse({ error: 'origin_not_allowed' }, 403, request, env);
      }
      if (!checkRateLimit(`collect:${clientIp}`, 60, 60_000)) {
        return jsonResponse({ error: 'rate_limited' }, 429, request, env, { 'Retry-After': '60' });
      }
      try {
        const bounded = await readBoundedBody(request, MAX_COLLECT_BYTES);
        if (!bounded.ok) {
          return jsonResponse({ error: 'payload_size_invalid' }, bounded.status, request, env);
        }
        const body = JSON.parse(bounded.text) as Record<string, unknown>;
        const event = String(body.event || '').slice(0, 60);
        const path = String(body.path || '/').slice(0, 240);
        const blockedSegments = getBlockedTrackingSegments(env);

        if (!ALLOWED_EVENTS.has(event) || blockedSegments.some((seg) => path.includes(seg))) {
          return jsonResponse({ ok: true }, 202, request, env);
        }

        const locale = body.locale === 'en' ? 'en' : 'pt';
        const device =
          body.device === 'mobile' || body.device === 'tablet' || body.device === 'desktop'
            ? body.device
            : 'desktop';
        const visitor = readVisitorOrigin(request);
        const meta = cleanMeta(body.meta);

        await env.DB.prepare(
          `INSERT INTO analytics_events
            (id, event, timestamp, session_id, visitor_id, path, locale, device, viewport, referrer, utm_source, utm_medium, utm_campaign, country, meta_json, ip, city, region, timezone, provider, browser, os, postal_code)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
            visitor.country,
            Object.keys(meta).length ? JSON.stringify(meta) : null,
            visitor.ip,
            visitor.city,
            visitor.region,
            visitor.timezone,
            visitor.provider,
            visitor.browser,
            visitor.os,
            visitor.postalCode,
          )
          .run();

        ctx?.waitUntil(
          savePostalAddress(env.DB, visitor.country, visitor.postalCode).catch(() => {}),
        );
        if (ctx && Math.random() < 0.02) {
          ctx.waitUntil(pruneExpiredData(env.DB, true).catch(() => {}));
        }

        return jsonResponse({ ok: true }, 202, request, env);
      } catch {
        return jsonResponse({ error: 'invalid_payload' }, 400, request, env);
      }
    }

    // 1a. Visit replay blocks (origin-checked, byte-bounded, validated event by event, rate-limited)
    if (url.pathname === '/api/replay' && request.method === 'POST') {
      if (!isOriginAllowed(request.headers.get('Origin'), env)) {
        return jsonResponse({ error: 'origin_not_allowed' }, 403, request, env);
      }
      if (!checkRateLimit(`replay:${clientIp}`, 60, 60_000)) {
        return jsonResponse({ error: 'rate_limited' }, 429, request, env, { 'Retry-After': '60' });
      }
      const bounded = await readBoundedBody(request, REPLAY_MAX_CHUNK_BYTES);
      if (!bounded.ok) {
        return jsonResponse({ error: 'payload_size_invalid' }, bounded.status, request, env);
      }
      try {
        const result = await saveReplayChunk(env.DB, bounded.text, clientIp);
        if (result === 'invalid') {
          return jsonResponse({ error: 'invalid_payload' }, 400, request, env);
        }
        if (result === 'over_quota') {
          return jsonResponse({ error: 'replay_quota_reached' }, 429, request, env);
        }
        return jsonResponse({ ok: true }, 202, request, env);
      } catch {
        // For example, the migration that creates the tables was not applied yet
        return jsonResponse({ error: 'replay_unavailable' }, 503, request, env);
      }
    }

    // 1b. Public server-side lead capture endpoint (honeypot + byte-bounded + optional webhook notification)
    if (url.pathname === '/api/leads' && request.method === 'POST') {
      const origin = request.headers.get('Origin');
      if (!isOriginAllowed(origin, env)) {
        return jsonResponse({ error: 'origin_not_allowed' }, 403, request, env);
      }
      if (!checkRateLimit(`leads:${clientIp}`, 6, 60_000)) {
        return jsonResponse({ error: 'rate_limited' }, 429, request, env, { 'Retry-After': '60' });
      }
      try {
        const bounded = await readBoundedBody(request, MAX_LEAD_BYTES);
        if (!bounded.ok) {
          return jsonResponse({ error: 'payload_size_invalid' }, bounded.status, request, env);
        }
        const body = JSON.parse(bounded.text) as Record<string, unknown>;

        // Anti-spam honeypot: bots filling hidden `website` field get silent 202 without polluting D1
        if (String(body.website || '').trim().length > 0) {
          return jsonResponse({ ok: true }, 202, request, env);
        }

        const name = String(body.name || '').trim().slice(0, 120);
        const contact = String(body.contact || '').trim().slice(0, 160);
        if (name.length < 2 || contact.length < 5) {
          return jsonResponse({ error: 'invalid_lead_fields' }, 400, request, env);
        }

        const lead = {
          id: `KLX-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
          projectType: String(body.projectType || 'commercial-3d').slice(0, 40),
          timeline: String(body.timeline || 'this-month').slice(0, 40),
          name,
          company: String(body.company || '').trim().slice(0, 120),
          contact,
          referenceUrl: String(body.referenceUrl || '').trim().slice(0, 300),
          notes: String(body.notes || '').trim().slice(0, 1500),
          locale: body.locale === 'en' ? 'en' : 'pt',
          sourcePath: String(body.sourcePath || '/').slice(0, 200),
        };
        const now = new Date().toISOString();

        await env.DB.prepare(
          `INSERT INTO project_leads
            (id, project_type, timeline, name, company, contact, reference_url, notes, locale, source_path, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
          .bind(
            lead.id,
            lead.projectType,
            lead.timeline,
            lead.name,
            lead.company,
            lead.contact,
            lead.referenceUrl,
            lead.notes,
            lead.locale,
            lead.sourcePath,
            now,
          )
          .run();

        let notified = false;
        if (env.LEAD_WEBHOOK_URL) {
          notified = await notifyLeadWebhook(env.LEAD_WEBHOOK_URL, lead);
        }

        return jsonResponse({ ok: true, id: lead.id, createdAt: now, notified }, 201, request, env);
      } catch {
        return jsonResponse({ error: 'invalid_payload' }, 400, request, env);
      }
    }

    // 1c. Creative Direction Lab voting endpoint (origin-checked, byte-bounded, rate-limited)
    if (url.pathname === '/api/lab/votes' && request.method === 'POST') {
      const origin = request.headers.get('Origin');
      if (!isOriginAllowed(origin, env)) {
        return jsonResponse({ error: 'origin_not_allowed' }, 403, request, env);
      }
      if (!checkRateLimit(`lab_votes:${clientIp}`, 10, 60_000)) {
        return jsonResponse({ error: 'rate_limited' }, 429, request, env, { 'Retry-After': '60' });
      }
      try {
        const bounded = await readBoundedBody(request, MAX_LEAD_BYTES);
        if (!bounded.ok) {
          return jsonResponse({ error: 'payload_size_invalid' }, bounded.status, request, env);
        }
        const body = JSON.parse(bounded.text) as Record<string, unknown>;
        const voterName = String(body.voterName || 'Caio Alves').trim().slice(0, 80) || 'Caio Alves';
        const rawDir = String(body.favoriteDirection || '').trim();
        const favoriteDirection =
          rawDir === 'A' || rawDir === 'B' || rawDir === 'C' || rawDir === 'hybrid' ? rawDir : '';
        if (!favoriteDirection) {
          return jsonResponse({ error: 'invalid_direction' }, 400, request, env);
        }
        const ratings = JSON.stringify(cleanMeta(body.ratings, 200));
        const selectedEffects = Array.isArray(body.selectedEffects)
          ? JSON.stringify(body.selectedEffects.map((item) => String(item).slice(0, 60)).slice(0, 12))
          : '[]';
        const playerPreference = String(body.playerPreference || 'custom-r2').slice(0, 60);
        const palettePreference = String(body.palettePreference || 'mono-black').slice(0, 60);
        const removeNotes = String(body.removeNotes || '').trim().slice(0, 1000);
        const referencesNotes = String(body.referencesNotes || '').trim().slice(0, 1000);
        const generalNotes = String(body.generalNotes || '').trim().slice(0, 1500);

        const id = `LAB-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
        const now = new Date().toISOString();

        await env.DB.prepare(
          `INSERT INTO lab_votes
            (id, voter_name, favorite_direction, ratings_json, selected_effects_json, player_preference, palette_preference, remove_notes, references_notes, general_notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
          .bind(
            id,
            voterName,
            favoriteDirection,
            ratings,
            selectedEffects,
            playerPreference,
            palettePreference,
            removeNotes,
            referencesNotes,
            generalNotes,
            now,
          )
          .run();

        return jsonResponse({ ok: true, id, createdAt: now }, 201, request, env);
      } catch {
        return jsonResponse({ error: 'invalid_payload' }, 400, request, env);
      }
    }

    // 1d. Protected Admin Lab Votes listing
    if (url.pathname === '/api/admin/lab-votes' && request.method === 'GET') {
      const admin = await requireAuthenticatedAdmin(request, env);
      if (!admin) return jsonResponse({ error: 'unauthorized' }, 401, request, env);
      const { results } = await env.DB.prepare(
        `SELECT id, voter_name, favorite_direction, ratings_json, selected_effects_json, player_preference, palette_preference, remove_notes, references_notes, general_notes, created_at
         FROM lab_votes ORDER BY created_at DESC LIMIT 50`,
      ).all<{
        id: string;
        voter_name: string;
        favorite_direction: string;
        ratings_json: string;
        selected_effects_json: string;
        player_preference: string;
        palette_preference: string;
        remove_notes: string;
        references_notes: string;
        general_notes: string;
        created_at: string;
      }>();
      return jsonResponse(
        {
          votes: results.map((r) => ({
            id: r.id,
            voterName: r.voter_name,
            favoriteDirection: r.favorite_direction,
            ratings: parseMeta(r.ratings_json),
            selectedEffects: (() => {
              try {
                const parsed: unknown = JSON.parse(r.selected_effects_json);
                return Array.isArray(parsed) ? parsed : [];
              } catch {
                return [];
              }
            })(),
            playerPreference: r.player_preference,
            palettePreference: r.palette_preference,
            removeNotes: r.remove_notes,
            referencesNotes: r.references_notes,
            generalNotes: r.general_notes,
            createdAt: r.created_at,
          })),
        },
        200,
        request,
        env,
      );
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

      let tokens: { access_token?: string };
      try {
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
        tokens = (await tokenRes.json()) as { access_token?: string };
      } catch {
        return redirectError('token_exchange_failed');
      }
      if (!tokens.access_token) {
        return redirectError('missing_token');
      }

      let profile: {
        email?: string;
        email_verified?: boolean;
        name?: string;
        picture?: string;
      };
      try {
        const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${tokens.access_token}` },
        });
        if (!userRes.ok) {
          return redirectError('userinfo_failed');
        }
        profile = (await userRes.json()) as {
          email?: string;
          email_verified?: boolean;
          name?: string;
          picture?: string;
        };
      } catch {
        return redirectError('userinfo_failed');
      }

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

      // Opportunistically clean expired revoked sessions and events beyond retention policy
      const pruneTask = pruneExpiredData(env.DB, true).catch(() => {});
      if (ctx) {
        ctx.waitUntil(pruneTask);
      } else {
        await pruneTask;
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

    // 5. Logout (CSRF-checked + server-side jti revocation + expired revocation cleanup)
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
      await pruneExpiredData(env.DB, false);
      const clearTarget = request.headers.get('Origin') || env.ADMIN_CONSOLE_URL;
      return jsonResponse({ ok: true }, 200, request, env, {
        'Set-Cookie': buildSessionCookieHeader('', 0, clearTarget, url.origin),
      });
    }

    // 6. Protected Admin Analytics endpoint (true SQL aggregation, never truncated + paginated leads + viewer PII redaction)
    if (url.pathname === '/api/admin/analytics' && request.method === 'GET') {
      const admin = await requireAuthenticatedAdmin(request, env);
      if (!admin) return jsonResponse({ error: 'unauthorized' }, 401, request, env);

      const rawDays = Number(url.searchParams.get('days') || '30');
      const days = Number.isFinite(rawDays) ? Math.min(90, Math.max(1, Math.trunc(rawDays))) : 30;
      const cutoff = new Date(Date.now() - days * 86400000).toISOString();

      const rawLeadsPage = Number(url.searchParams.get('leadsPage') || '1');
      const leadsPage = Number.isFinite(rawLeadsPage) ? Math.max(1, Math.trunc(rawLeadsPage)) : 1;
      const rawLeadsLimit = Number(url.searchParams.get('leadsLimit') || '50');
      const leadsLimit = Number.isFinite(rawLeadsLimit)
        ? Math.min(100, Math.max(1, Math.trunc(rawLeadsLimit)))
        : 50;
      const leadsOffset = (leadsPage - 1) * leadsLimit;

      const canViewLeads = admin.role !== 'viewer';

      const [
        totalsRow,
        dailyRows,
        deviceRows,
        localeRows,
        pageRows,
        referrerRows,
        projectRows,
        recentRows,
        leadsCountRow,
        leadRows,
        returningVisitors,
        places,
      ] = await Promise.all([
        env.DB.prepare(
          `SELECT
            COUNT(DISTINCT visitor_id) AS unique_visitors,
            COUNT(DISTINCT session_id) AS sessions,
            COALESCE(SUM(CASE WHEN event = 'page_view' THEN 1 ELSE 0 END), 0) AS page_views,
            COALESCE(SUM(CASE WHEN event = 'showreel_play' THEN 1 ELSE 0 END), 0) AS showreel_plays,
            COALESCE(SUM(CASE WHEN event = 'video_play' THEN 1 ELSE 0 END), 0) AS video_plays,
            COALESCE(SUM(CASE WHEN event = 'briefing_open' THEN 1 ELSE 0 END), 0) AS briefing_opens,
            COALESCE(SUM(CASE WHEN event IN ('briefing_submit', 'briefing_copy') THEN 1 ELSE 0 END), 0) AS briefing_submits,
            COALESCE(SUM(CASE WHEN event = 'email_copy' THEN 1 ELSE 0 END), 0) AS email_copies,
            COALESCE(SUM(CASE WHEN event = 'breakdown_interact' THEN 1 ELSE 0 END), 0) AS breakdown_interactions
           FROM analytics_events WHERE timestamp >= ?`,
        )
          .bind(cutoff)
          .first<{
            unique_visitors: number;
            sessions: number;
            page_views: number;
            showreel_plays: number;
            video_plays: number;
            briefing_opens: number;
            briefing_submits: number;
            email_copies: number;
            breakdown_interactions: number;
          }>(),
        env.DB.prepare(
          `SELECT
            date(timestamp, '-3 hours') AS day,
            COUNT(DISTINCT session_id) AS visits,
            COUNT(DISTINCT visitor_id) AS visitors,
            COALESCE(SUM(CASE WHEN event = 'page_view' THEN 1 ELSE 0 END), 0) AS views,
            COALESCE(SUM(CASE WHEN event IN ('briefing_submit', 'briefing_copy', 'email_copy') THEN 1 ELSE 0 END), 0) AS leads
           FROM analytics_events WHERE timestamp >= ? GROUP BY day`,
        )
          .bind(cutoff)
          .all<{
            day: string;
            visits: number;
            visitors: number;
            views: number;
            leads: number;
          }>(),
        env.DB.prepare(
          `SELECT device, COUNT(*) AS count FROM analytics_events WHERE timestamp >= ? AND event = 'page_view' GROUP BY device`,
        )
          .bind(cutoff)
          .all<{ device: 'mobile' | 'tablet' | 'desktop'; count: number }>(),
        env.DB.prepare(
          `SELECT locale, COUNT(*) AS count FROM analytics_events WHERE timestamp >= ? AND event = 'page_view' GROUP BY locale`,
        )
          .bind(cutoff)
          .all<{ locale: 'pt' | 'en'; count: number }>(),
        env.DB.prepare(
          `SELECT path, COUNT(*) AS views FROM analytics_events WHERE timestamp >= ? AND event = 'page_view' GROUP BY path ORDER BY views DESC LIMIT 8`,
        )
          .bind(cutoff)
          .all<{ path: string; views: number }>(),
        env.DB.prepare(
          `SELECT COALESCE(NULLIF(utm_source, ''), NULLIF(referrer, ''), 'direct') AS source, COUNT(*) AS count
           FROM analytics_events WHERE timestamp >= ? AND event = 'page_view'
           GROUP BY source ORDER BY count DESC LIMIT 8`,
        )
          .bind(cutoff)
          .all<{ source: string; count: number }>(),
        env.DB.prepare(
          `SELECT event, path, meta_json, COUNT(*) AS count
           FROM analytics_events
           WHERE timestamp >= ? AND event IN ('showreel_play', 'video_play', 'project_open')
           GROUP BY event, path, meta_json`,
        )
          .bind(cutoff)
          .all<{ event: string; path: string; meta_json: string | null; count: number }>(),
        env.DB.prepare(
          'SELECT * FROM analytics_events WHERE timestamp >= ? ORDER BY timestamp DESC LIMIT 40',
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
            meta_json: string | null;
          }>(),
        canViewLeads
          ? env.DB.prepare('SELECT COUNT(*) AS total FROM project_leads').first<{ total: number }>()
          : Promise.resolve(null),
        canViewLeads
          ? env.DB.prepare(
              'SELECT id, project_type, timeline, name, company, contact, reference_url, notes, locale, source_path, created_at FROM project_leads ORDER BY created_at DESC LIMIT ? OFFSET ?',
            )
              .bind(leadsLimit, leadsOffset)
              .all<{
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
              }>()
          : Promise.resolve({ results: [] }),
        countReturningVisitors(env.DB, cutoff),
        listTopPlaces(env.DB, cutoff),
      ]);

      // Days are counted in Sao Paulo time (UTC-3, no daylight saving)
      const dailyMap = new Map<
        string,
        { visits: number; visitors: number; views: number; leads: number }
      >();
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000 - 3 * 3600000).toISOString().slice(0, 10);
        dailyMap.set(d, { visits: 0, visitors: 0, views: 0, leads: 0 });
      }
      for (const row of dailyRows.results) {
        if (dailyMap.has(row.day)) {
          dailyMap.set(row.day, {
            visits: Number(row.visits || 0),
            visitors: Number(row.visitors || 0),
            views: Number(row.views || 0),
            leads: Number(row.leads || 0),
          });
        }
      }

      const devices = { mobile: 0, tablet: 0, desktop: 0 };
      for (const row of deviceRows.results) {
        if (row.device in devices) devices[row.device] = Number(row.count || 0);
      }

      const locales = { pt: 0, en: 0 };
      for (const row of localeRows.results) {
        if (row.locale in locales) locales[row.locale] = Number(row.count || 0);
      }

      const projectCounts = new Map<string, number>();
      const filmCounts = new Map<string, number>();
      const caseCounts = new Map<string, number>();
      for (const row of projectRows.results) {
        const meta = parseMeta(row.meta_json);
        const label =
          row.event === 'showreel_play'
            ? String(meta.title || 'Showreel 10 Years')
            : String(meta.title || meta.slug || row.path);
        const byKind = row.event === 'project_open' ? caseCounts : filmCounts;
        for (const counts of [projectCounts, byKind]) {
          counts.set(label, (counts.get(label) || 0) + Number(row.count || 0));
        }
      }
      const topOf = (counts: Map<string, number>) =>
        [...counts.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8)
          .map(([label, count]) => ({ label, count }));

      const sessionsCount = Number(totalsRow?.sessions || 0);
      const briefingSubmits = Number(totalsRow?.briefing_submits || 0);
      const emailCopies = Number(totalsRow?.email_copies || 0);
      const totalLeads = briefingSubmits + emailCopies;
      const conversionRate =
        sessionsCount > 0 ? Number(((totalLeads / sessionsCount) * 100).toFixed(1)) : 0;

      return jsonResponse(
        {
          rangeDays: days,
          totals: {
            pageViews: Number(totalsRow?.page_views || 0),
            uniqueVisitors: Number(totalsRow?.unique_visitors || 0),
            returningVisitors,
            sessions: sessionsCount,
            showreelPlays: Number(totalsRow?.showreel_plays || 0),
            videoPlays: Number(totalsRow?.video_plays || 0),
            briefingOpens: Number(totalsRow?.briefing_opens || 0),
            briefingSubmits,
            emailCopies,
            breakdownInteractions: Number(totalsRow?.breakdown_interactions || 0),
            conversionRate,
          },
          dailySeries: [...dailyMap.entries()].map(([date, val]) => ({ date, ...val })),
          topPages: pageRows.results.map((r) => ({ path: r.path, views: Number(r.views || 0) })),
          topProjects: topOf(projectCounts),
          topFilms: topOf(filmCounts),
          topCases: topOf(caseCounts),
          places,
          devices,
          locales,
          referrers: referrerRows.results.map((r) => ({
            source: r.source,
            count: Number(r.count || 0),
          })),
          recentEvents: recentRows.results.map((r) => ({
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
            meta: r.meta_json ? parseMeta(r.meta_json) : undefined,
          })),
          leadsRedacted: !canViewLeads,
          leadsTotal: canViewLeads ? Number(leadsCountRow?.total || 0) : 0,
          leads: canViewLeads
            ? leadRows.results.map((l) => ({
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
              }))
            : [],
        },
        200,
        request,
        env,
      );
    }

    // 6b. Visitors: paginated list, one visitor's history and visit replays
    if (url.pathname === '/api/admin/visitors' && request.method === 'GET') {
      const admin = await requireAuthenticatedAdmin(request, env);
      if (!admin) return jsonResponse({ error: 'unauthorized' }, 401, request, env);
      const days = intParam(url, 'days', 30, 1, RETENTION_DAYS);
      const kind = url.searchParams.get('kind');
      const data = await listVisitors(env.DB, {
        cutoff: new Date(Date.now() - days * 86400000).toISOString(),
        kind: kind === 'new' || kind === 'returning' ? kind : ('all' satisfies VisitorKind),
        search: url.searchParams.get('q') ?? '',
        page: intParam(url, 'page', 1, 1, 10_000),
        limit: intParam(url, 'limit', 25, 1, 100),
        fullIp: admin.role !== 'viewer',
      });
      return jsonResponse(data, 200, request, env);
    }

    if (url.pathname.startsWith('/api/admin/visitors/') && request.method === 'GET') {
      const admin = await requireAuthenticatedAdmin(request, env);
      if (!admin) return jsonResponse({ error: 'unauthorized' }, 401, request, env);
      const id = idFromPath(url, '/api/admin/visitors/');
      const data = id ? await readVisitor(env.DB, id, admin.role !== 'viewer') : null;
      return data
        ? jsonResponse(data, 200, request, env)
        : jsonResponse({ error: 'not_found' }, 404, request, env);
    }

    if (url.pathname.startsWith('/api/admin/replays/') && request.method === 'GET') {
      const admin = await requireAuthenticatedAdmin(request, env);
      if (!admin) return jsonResponse({ error: 'unauthorized' }, 401, request, env);
      if (admin.role === 'viewer') return jsonResponse({ error: 'forbidden' }, 403, request, env);
      const id = idFromPath(url, '/api/admin/replays/');
      const events = id ? await readReplay(env.DB, id) : null;
      return events
        ? jsonResponse({ events }, 200, request, env)
        : jsonResponse({ error: 'not_found' }, 404, request, env);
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
        const status =
          check.error?.includes('Apenas owners') || check.error?.includes('Permissão') ? 403 : 400;
        return jsonResponse({ error: check.error }, status, request, env);
      }

      const normalizedTarget = normalizeEmail(targetEmail);
      await env.DB.prepare('UPDATE oauth_whitelist SET active = 0 WHERE email = ?')
        .bind(normalizedTarget)
        .run();

      await logAudit(
        env.DB,
        normalizedTarget,
        false,
        `whitelist_revoked:by_${admin.email}`,
        'admin_action',
      );
      const entries = (await listAllDbWhitelist(env.DB)).filter((e) => e.active);
      return jsonResponse({ entries }, 200, request, env);
    }

    // 8. OAuth & Admin Audit Log (restricted to admin/owner to protect PII from viewer)
    if (url.pathname === '/api/admin/audit' && request.method === 'GET') {
      const admin = await requireAuthenticatedAdmin(request, env);
      if (!admin) return jsonResponse({ error: 'unauthorized' }, 401, request, env);
      if (admin.role === 'viewer') return jsonResponse({ error: 'forbidden' }, 403, request, env);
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
