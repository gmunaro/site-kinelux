export type EventMeta = Record<string, string | number | boolean>;

const MAX_KEY_LENGTH = 40;
const MAX_TEXT_LENGTH = 200;
export const EVENT_META_MAX_CHARS = 1000;

/**
 * Keeps only short text, finite numbers and booleans, up to `maxChars` of JSON.
 * Anyone can post event details, and an object such as {"toString":1} throws as soon as it is shown.
 * Used by the Worker before writing and after reading, and again by the console.
 */
export function cleanMeta(raw: unknown, maxChars = EVENT_META_MAX_CHARS): EventMeta {
  const clean: EventMeta = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return clean;
  let size = 2;
  for (const [key, value] of Object.entries(raw)) {
    const kept =
      typeof value === 'string'
        ? value.slice(0, MAX_TEXT_LENGTH)
        : typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))
          ? value
          : null;
    if (kept === null || key.length > MAX_KEY_LENGTH) continue;
    size += JSON.stringify({ [key]: kept }).length;
    if (size > maxChars) break;
    clean[key] = kept;
  }
  return clean;
}

/** Reads a stored details column. Checked again here because older rows were written unchecked. */
export function parseMeta(raw: string | null): EventMeta {
  try {
    return cleanMeta(raw ? JSON.parse(raw) : null);
  } catch {
    return {};
  }
}
