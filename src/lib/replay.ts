/**
 * Visit replay format, shared by the recorder (site), the Worker (validation) and the player (console).
 * Keep it free of Vite and of browser globals at module level: the Worker bundles this file too.
 *
 * Each event is a small array: [milliseconds since the visit started, kind, ...values].
 */
export type ReplayFilmAction = 'open' | 'play' | 'pause' | 'end' | 'close';
export type ReplayBriefingAction = 'open' | 'close' | 'send' | 'copy';

export type ReplayEvent =
  /** Screen: width, height, language */
  | readonly [t: number, kind: 'v', width: number, height: number, lang: 'pt' | 'en']
  /** Route, without the base path or the query string */
  | readonly [t: number, kind: 'r', path: string]
  /** Page scroll */
  | readonly [t: number, kind: 's', y: number]
  /** Pointer, in page coordinates (y counts from the top of the document) */
  | readonly [t: number, kind: 'm', x: number, y: number]
  /** Click (0) or tap (1), in page coordinates */
  | readonly [t: number, kind: 'c', x: number, y: number, touch: 0 | 1]
  /** Film player. Only 'open' carries the title, which comes from the site's own catalog */
  | readonly [t: number, kind: 'f', action: ReplayFilmAction, title: string]
  /** Quote form: only that it was opened, closed, sent or copied */
  | readonly [t: number, kind: 'b', action: ReplayBriefingAction]
  /** Tab hidden (1) or visible again (0) */
  | readonly [t: number, kind: 'h', hidden: 0 | 1];

export const REPLAY_MAX_MS = 15 * 60_000;
export const REPLAY_MAX_VISIT_BYTES = 200_000;
/** One request. sendBeacon refuses more than 64 kB in flight. */
export const REPLAY_MAX_CHUNK_BYTES = 32_000;
export const REPLAY_MAX_CHUNKS = 200;

/** window.name of the console's iframe. It survives navigation, unlike a query string. */
export const REPLAY_FRAME_NAME = 'kinelux-replay';

/** True inside the console's replay iframe, where nothing may be measured or recorded. */
export function isReplayFrame(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.name === REPLAY_FRAME_NAME &&
    window.parent !== window
  );
}

const PRIVATE_ROUTES = ['/ops-console', '/__studio-ops', '/lab', '/direction-lab'];

/** Accepts only a plain path inside the public site: no host, query, dot segments or private page. */
export function isReplayPath(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 200 &&
    /^\/(?:[\w-]+(?:\/[\w-]+)*\/?)?$/.test(value) &&
    !PRIVATE_ROUTES.some((route) => value.toLowerCase().startsWith(route))
  );
}

function isInt(value: unknown, max: number, min = 0): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

const FILM_ACTIONS: readonly unknown[] = ['open', 'play', 'pause', 'end', 'close'];
const BRIEFING_ACTIONS: readonly unknown[] = ['open', 'close', 'send', 'copy'];

function isReplayEvent(value: unknown): value is ReplayEvent {
  if (!Array.isArray(value) || !isInt(value[0], REPLAY_MAX_MS)) return false;
  const [, kind, a, b, c] = value as unknown[];
  switch (kind) {
    case 'v':
      return (
        value.length === 5 &&
        isInt(a, 10_000, 1) &&
        isInt(b, 10_000, 1) &&
        (c === 'pt' || c === 'en')
      );
    case 'r':
      return value.length === 3 && isReplayPath(a);
    case 's':
      return value.length === 3 && isInt(a, 200_000);
    case 'm':
      return value.length === 4 && isInt(a, 10_000) && isInt(b, 200_000);
    case 'c':
      return value.length === 5 && isInt(a, 10_000) && isInt(b, 200_000) && (c === 0 || c === 1);
    case 'f':
      return (
        value.length === 4 && FILM_ACTIONS.includes(a) && typeof b === 'string' && b.length <= 120
      );
    case 'b':
      return value.length === 3 && BRIEFING_ACTIONS.includes(a);
    case 'h':
      return value.length === 3 && (a === 0 || a === 1);
    default:
      return false;
  }
}

/** Returns the events only when every one of them is well formed; otherwise null. */
export function parseReplayEvents(raw: unknown): ReplayEvent[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  return raw.every(isReplayEvent) ? raw : null;
}
