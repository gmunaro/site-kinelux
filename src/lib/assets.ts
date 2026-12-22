/** URL of a file under `public/`. Absolute URLs (films on the media Worker) come back untouched. */
export function assetUrl(relativePath: string): string {
  if (/^https?:\/\//.test(relativePath)) return relativePath;
  const clean = relativePath.replace(/^\/+/, '');
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${clean}`;
}
