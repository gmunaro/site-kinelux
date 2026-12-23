/**
 * Our own video server (workers/media). It starts a film in about 0.1 s; GitHub Pages took 1 to 2 s on a
 * first visit and has no room for the long ones.
 */
const MEDIA_WORKER = 'https://kinelux-media.openstrut-relato.workers.dev';

/** URL of a file under `public/`, or of a video (`media/<path>.mp4`), kept in `videos/<path>.mp4`. */
export function assetUrl(relativePath: string): string {
  if (/^https?:\/\//.test(relativePath)) return relativePath;
  const clean = relativePath.replace(/^\/+/, '');
  if (clean.endsWith('.mp4')) return `${MEDIA_WORKER}/${clean.replace(/^media\//, '')}`;
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${clean}`;
}
