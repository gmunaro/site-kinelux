import type { Locale } from '../types';
import { isReplayFrame } from './replay';
import { forgetReplay, noteReplay, startReplay } from './replayRecorder';
import { HIDDEN_ADMIN_PATH } from './router';

export type AnalyticsEventName =
  | 'page_view'
  | 'showreel_play'
  | 'video_play'
  | 'project_open'
  | 'filter_change'
  | 'breakdown_interact'
  | 'packshot_open'
  | 'briefing_open'
  | 'briefing_submit'
  | 'briefing_copy'
  | 'email_copy'
  | 'outbound_click'
  | 'locale_change'
  | 'scroll_depth';

export type DeviceCategory = 'mobile' | 'tablet' | 'desktop';

export interface AnalyticsEventPayload {
  id: string;
  event: AnalyticsEventName;
  timestamp: string;
  sessionId: string;
  visitorId: string;
  path: string;
  locale: Locale;
  device: DeviceCategory;
  viewport: string;
  referrer: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  meta?: Record<string, string | number | boolean>;
}

const VISITOR_KEY = 'kinelux_vid_v1';
const SESSION_KEY = 'kinelux_sid_v1';
const LOCAL_BUFFER_KEY = 'kinelux_analytics_buffer_v1';
const OPT_OUT_KEY = 'kinelux_analytics_optout_v1';
const MAX_LOCAL_EVENTS = 500;

export const ANALYTICS_API_BASE =
  (import.meta.env.VITE_ANALYTICS_API_URL as string | undefined)?.replace(/\/+$/, '') || '';

export function isAnalyticsOptedOut(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(OPT_OUT_KEY) === '1';
  } catch {
    return false;
  }
}

export function setAnalyticsOptOut(optOut: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (optOut) {
      window.localStorage.setItem(OPT_OUT_KEY, '1');
      window.localStorage.removeItem(VISITOR_KEY);
      window.localStorage.removeItem(LOCAL_BUFFER_KEY);
      window.sessionStorage.removeItem(SESSION_KEY);
      forgetReplay();
    } else {
      window.localStorage.removeItem(OPT_OUT_KEY);
    }
  } catch {
    // ignore
  }
}

function randomId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 12)}`;
}

function getOrCreateStorageId(storage: Storage | undefined, key: string, prefix: string): string {
  if (!storage) return randomId(prefix);
  try {
    const existing = storage.getItem(key);
    if (existing) return existing;
    const created = randomId(prefix);
    storage.setItem(key, created);
    return created;
  } catch {
    return randomId(prefix);
  }
}

export function detectDeviceCategory(width: number): DeviceCategory {
  if (width < 640) return 'mobile';
  if (width < 1024) return 'tablet';
  return 'desktop';
}

function parseUtmParams(search: string): {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
} {
  try {
    const params = new URLSearchParams(search);
    const utmSource = params.get('utm_source') || undefined;
    const utmMedium = params.get('utm_medium') || undefined;
    const utmCampaign = params.get('utm_campaign') || undefined;
    return { utmSource, utmMedium, utmCampaign };
  } catch {
    return {};
  }
}

function parseReferrerHost(rawReferrer: string): string {
  if (!rawReferrer) return 'direct';
  try {
    const u = new URL(rawReferrer);
    if (typeof window !== 'undefined' && u.hostname === window.location.hostname) {
      return 'internal';
    }
    return u.hostname.replace(/^www\./, '');
  } catch {
    return 'direct';
  }
}

export function readLocalEvents(): AnalyticsEventPayload[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_BUFFER_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AnalyticsEventPayload[]) : [];
  } catch {
    return [];
  }
}

function persistLocalEvent(payload: AnalyticsEventPayload): void {
  if (typeof window === 'undefined') return;
  try {
    const current = readLocalEvents();
    const next = [...current.slice(-(MAX_LOCAL_EVENTS - 1)), payload];
    window.localStorage.setItem(LOCAL_BUFFER_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function clearLocalEvents(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LOCAL_BUFFER_KEY);
  } catch {
    // ignore
  }
}

export function trackEvent(
  event: AnalyticsEventName,
  options: {
    path: string;
    locale: Locale;
    meta?: Record<string, string | number | boolean>;
  },
): void {
  if (typeof window === 'undefined') return;
  if (isAnalyticsOptedOut() || isReplayFrame()) return;
  if (
    options.path.includes(HIDDEN_ADMIN_PATH) ||
    options.path.includes('__studio-ops') ||
    options.path.includes('/lab')
  ) {
    return;
  }

  const width = window.innerWidth || 1440;
  const height = window.innerHeight || 900;
  const utm = parseUtmParams(window.location.search);

  const payload: AnalyticsEventPayload = {
    id: randomId('evt'),
    event,
    timestamp: new Date().toISOString(),
    sessionId: getOrCreateStorageId(window.sessionStorage, SESSION_KEY, 'ses'),
    visitorId: getOrCreateStorageId(window.localStorage, VISITOR_KEY, 'vis'),
    path: options.path,
    locale: options.locale,
    device: detectDeviceCategory(width),
    viewport: `${width}x${height}`,
    referrer: parseReferrerHost(document.referrer),
    ...utm,
    meta: options.meta,
  };

  persistLocalEvent(payload);

  if (!ANALYTICS_API_BASE) return;

  startReplay({
    endpoint: `${ANALYTICS_API_BASE}/api/replay`,
    sessionId: payload.sessionId,
    visitorId: payload.visitorId,
    isAllowed: () => !isAnalyticsOptedOut(),
  });
  if (event === 'showreel_play' || event === 'video_play') {
    noteReplay('film', String(options.meta?.title ?? ''));
  } else if (event === 'briefing_open') {
    noteReplay('open');
  } else if (event === 'briefing_submit') {
    noteReplay('send');
  } else if (event === 'briefing_copy') {
    noteReplay('copy');
  }

  const endpoint = `${ANALYTICS_API_BASE}/api/collect`;
  const body = JSON.stringify(payload);
  try {
    // Use text/plain to avoid CORS preflight OPTIONS on every telemetry beacon
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([body], { type: 'text/plain;charset=UTF-8' });
      navigator.sendBeacon(endpoint, blob);
      return;
    }
    void fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body,
      keepalive: true,
    });
  } catch {
    // non-blocking
  }
}
