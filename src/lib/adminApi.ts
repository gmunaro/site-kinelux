import type { AnalyticsEventPayload, DeviceCategory } from './analytics';
import { ANALYTICS_API_BASE, readLocalEvents } from './analytics';

export type WhitelistRole = 'owner' | 'admin' | 'viewer';

export interface WhitelistEntry {
  email: string;
  displayName: string;
  role: WhitelistRole;
  active: boolean;
  addedBy: string;
  createdAt: string;
}

export interface AuthAuditEntry {
  id: string;
  email: string;
  provider: string;
  allowed: boolean;
  reason: string;
  timestamp: string;
}

export interface LeadRecord {
  id: string;
  projectType: string;
  timeline: string;
  name: string;
  company: string;
  contact: string;
  referenceUrl: string;
  notes: string;
  locale: string;
  sourcePath: string;
  createdAt: string;
}

export interface AdminUser {
  email: string;
  name: string;
  picture?: string;
  role: WhitelistRole;
  mode: 'oauth-live' | 'local-preview';
}

export interface AnalyticsSummary {
  rangeDays: number;
  totals: {
    pageViews: number;
    uniqueVisitors: number;
    sessions: number;
    showreelPlays: number;
    videoPlays: number;
    briefingOpens: number;
    briefingSubmits: number;
    emailCopies: number;
    breakdownInteractions: number;
    conversionRate: number;
  };
  dailySeries: Array<{ date: string; views: number; leads: number }>;
  topPages: Array<{ path: string; views: number }>;
  topProjects: Array<{ label: string; count: number }>;
  devices: Record<DeviceCategory, number>;
  locales: { pt: number; en: number };
  referrers: Array<{ source: string; count: number }>;
  recentEvents: AnalyticsEventPayload[];
  leads?: LeadRecord[];
  leadsTotal?: number;
  leadsRedacted?: boolean;
}

// Generic preview-only placeholders so no personal emails ship in the public JS bundle
const PREVIEW_WHITELIST_SEED: WhitelistEntry[] = [
  {
    email: 'owner@example.com',
    displayName: 'Owner (Preview Local)',
    role: 'owner',
    active: true,
    addedBy: 'bootstrap',
    createdAt: '2026-11-29T00:00:00.000Z',
  },
  {
    email: 'admin@example.com',
    displayName: 'Admin (Preview Local)',
    role: 'admin',
    active: true,
    addedBy: 'bootstrap',
    createdAt: '2026-11-29T00:00:00.000Z',
  },
];

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(raw: string): boolean {
  const email = normalizeEmail(raw);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function aggregateEvents(
  events: AnalyticsEventPayload[],
  rangeDays: number,
): AnalyticsSummary {
  const cutoffMs = Date.now() - rangeDays * 24 * 60 * 60 * 1000;
  const filtered = events.filter((e) => {
    const ts = Date.parse(e.timestamp);
    return Number.isNaN(ts) || ts >= cutoffMs;
  });

  const visitors = new Set<string>();
  const sessions = new Set<string>();
  const pageCounts = new Map<string, number>();
  const projectCounts = new Map<string, number>();
  const referrerCounts = new Map<string, number>();
  const dailyMap = new Map<string, { views: number; leads: number }>();

  const devices: Record<DeviceCategory, number> = { mobile: 0, tablet: 0, desktop: 0 };
  const locales = { pt: 0, en: 0 };

  let pageViews = 0;
  let showreelPlays = 0;
  let videoPlays = 0;
  let briefingOpens = 0;
  let briefingSubmits = 0;
  let emailCopies = 0;
  let breakdownInteractions = 0;

  const bucketCount = Math.min(rangeDays, 14);
  for (let i = bucketCount - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    dailyMap.set(d, { views: 0, leads: 0 });
  }

  for (const e of filtered) {
    visitors.add(e.visitorId);
    sessions.add(e.sessionId);

    const dayKey = e.timestamp.slice(0, 10);
    const dayBucket = dailyMap.get(dayKey) ?? { views: 0, leads: 0 };

    if (e.event === 'page_view') {
      pageViews += 1;
      devices[e.device] = (devices[e.device] ?? 0) + 1;
      locales[e.locale] = (locales[e.locale] ?? 0) + 1;
      pageCounts.set(e.path, (pageCounts.get(e.path) ?? 0) + 1);
      const source = e.utmSource || e.referrer || 'direct';
      referrerCounts.set(source, (referrerCounts.get(source) ?? 0) + 1);
      dayBucket.views += 1;
    } else if (e.event === 'showreel_play') {
      showreelPlays += 1;
      const title = String(e.meta?.title || 'Showreel 10 Years');
      projectCounts.set(title, (projectCounts.get(title) ?? 0) + 1);
    } else if (e.event === 'video_play' || e.event === 'project_open') {
      if (e.event === 'video_play') videoPlays += 1;
      const label = String(e.meta?.title || e.meta?.slug || e.path);
      projectCounts.set(label, (projectCounts.get(label) ?? 0) + 1);
    } else if (e.event === 'briefing_open') {
      briefingOpens += 1;
    } else if (e.event === 'briefing_submit' || e.event === 'briefing_copy') {
      briefingSubmits += 1;
      dayBucket.leads += 1;
    } else if (e.event === 'email_copy') {
      emailCopies += 1;
      dayBucket.leads += 1;
    } else if (e.event === 'breakdown_interact') {
      breakdownInteractions += 1;
    }

    if (dailyMap.has(dayKey)) {
      dailyMap.set(dayKey, dayBucket);
    }
  }

  const totalLeads = briefingSubmits + emailCopies;
  const conversionRate =
    sessions.size > 0 ? Number(((totalLeads / sessions.size) * 100).toFixed(1)) : 0;

  return {
    rangeDays,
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
    dailySeries: [...dailyMap.entries()].map(([date, val]) => ({
      date,
      views: val.views,
      leads: val.leads,
    })),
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
    recentEvents: [...filtered].reverse().slice(0, 40),
    leads: [],
  };
}

export function isLiveBackendConfigured(): boolean {
  return Boolean(ANALYTICS_API_BASE);
}

export function getOAuthLoginUrl(returnTo: string): string {
  return `${ANALYTICS_API_BASE}/api/auth/login?returnTo=${encodeURIComponent(returnTo)}`;
}

export async function fetchSessionUser(): Promise<AdminUser | null> {
  if (!ANALYTICS_API_BASE) return null;
  const res = await fetch(`${ANALYTICS_API_BASE}/api/auth/me`, {
    credentials: 'include',
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { user: Omit<AdminUser, 'mode'> };
  return { ...data.user, mode: 'oauth-live' };
}

export async function logoutSession(): Promise<void> {
  if (!ANALYTICS_API_BASE) return;
  await fetch(`${ANALYTICS_API_BASE}/api/auth/logout`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'X-Requested-With': 'fetch' },
  });
}

export async function fetchAnalyticsSummary(
  rangeDays: number,
  leadsPage = 1,
  leadsLimit = 50,
): Promise<AnalyticsSummary> {
  if (!ANALYTICS_API_BASE) {
    return aggregateEvents(readLocalEvents(), rangeDays);
  }
  const res = await fetch(
    `${ANALYTICS_API_BASE}/api/admin/analytics?days=${rangeDays}&leadsPage=${leadsPage}&leadsLimit=${leadsLimit}`,
    {
      credentials: 'include',
    },
  );
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as AnalyticsSummary;
}

export async function fetchWhitelistEntries(): Promise<{
  entries: WhitelistEntry[];
  audit: AuthAuditEntry[];
}> {
  if (!ANALYTICS_API_BASE) {
    const stored = readLocalWhitelist();
    return {
      entries: stored,
      audit: [
        {
          id: 'preview-1',
          email: 'owner@example.com',
          provider: 'google',
          allowed: true,
          reason: 'Preview local (conecte o Cloudflare Worker para auditoria OAuth real)',
          timestamp: new Date().toISOString(),
        },
      ],
    };
  }
  const [wRes, aRes] = await Promise.all([
    fetch(`${ANALYTICS_API_BASE}/api/admin/whitelist`, { credentials: 'include' }),
    fetch(`${ANALYTICS_API_BASE}/api/admin/audit`, { credentials: 'include' }),
  ]);
  if (!wRes.ok) throw new Error(`HTTP ${wRes.status}`);
  const wData = (await wRes.json()) as { entries: WhitelistEntry[] };
  const aData = aRes.ok ? ((await aRes.json()) as { audit: AuthAuditEntry[] }) : { audit: [] };
  return { entries: wData.entries, audit: aData.audit };
}

const LOCAL_WHITELIST_KEY = 'kinelux_preview_whitelist_v2';

export function readLocalWhitelist(): WhitelistEntry[] {
  if (typeof window === 'undefined') return PREVIEW_WHITELIST_SEED;
  try {
    const raw = window.localStorage.getItem(LOCAL_WHITELIST_KEY);
    if (!raw) return PREVIEW_WHITELIST_SEED;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0
      ? (parsed as WhitelistEntry[])
      : PREVIEW_WHITELIST_SEED;
  } catch {
    return PREVIEW_WHITELIST_SEED;
  }
}

export async function addWhitelistEntry(
  email: string,
  displayName: string,
  role: WhitelistRole,
  actorEmail = 'owner@example.com',
): Promise<WhitelistEntry[]> {
  const cleanEmail = normalizeEmail(email);
  if (!isValidEmail(cleanEmail)) {
    throw new Error('Email inválido');
  }

  if (!ANALYTICS_API_BASE) {
    const current = readLocalWhitelist();
    if (current.some((e) => normalizeEmail(e.email) === cleanEmail)) {
      throw new Error('Email já está na whitelist');
    }
    const next: WhitelistEntry[] = [
      ...current,
      {
        email: cleanEmail,
        displayName: displayName.trim() || cleanEmail.split('@')[0] || 'Admin',
        role,
        active: true,
        addedBy: actorEmail,
        createdAt: new Date().toISOString(),
      },
    ];
    window.localStorage.setItem(LOCAL_WHITELIST_KEY, JSON.stringify(next));
    return next;
  }

  const res = await fetch(`${ANALYTICS_API_BASE}/api/admin/whitelist`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'fetch',
    },
    body: JSON.stringify({ email: cleanEmail, displayName, role }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  const data = (await res.json()) as { entries: WhitelistEntry[] };
  return data.entries;
}

export async function removeWhitelistEntry(email: string): Promise<WhitelistEntry[]> {
  const cleanEmail = normalizeEmail(email);

  if (!ANALYTICS_API_BASE) {
    const current = readLocalWhitelist();
    const target = current.find((e) => normalizeEmail(e.email) === cleanEmail);
    const owners = current.filter((e) => e.role === 'owner' && e.active);
    if (target?.role === 'owner' && owners.length <= 1) {
      throw new Error('Não é possível remover o último owner da whitelist');
    }
    const next = current.filter((e) => normalizeEmail(e.email) !== cleanEmail);
    window.localStorage.setItem(LOCAL_WHITELIST_KEY, JSON.stringify(next));
    return next;
  }

  const res = await fetch(
    `${ANALYTICS_API_BASE}/api/admin/whitelist/${encodeURIComponent(cleanEmail)}`,
    {
      method: 'DELETE',
      credentials: 'include',
      headers: { 'X-Requested-With': 'fetch' },
    },
  );
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  const data = (await res.json()) as { entries: WhitelistEntry[] };
  return data.entries;
}
