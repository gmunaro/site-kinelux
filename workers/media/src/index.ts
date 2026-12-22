/**
 * Serves films too big for GitHub Pages (100 MB per file). Static assets are limited to 25 MiB each,
 * so build-prebuilt.mjs cuts every film into parts and this Worker plays them back as one file,
 * with the byte ranges a <video> needs to seek.
 */

/** Most a static asset can have. */
export const MAX_PART_BYTES = 25 * 1024 * 1024;
const MIN_PART_BYTES = 5 * 1024 * 1024;

/**
 * Parts one request can read on the Workers free plan. A longer film would stop there, and answering
 * with less than what was asked is no way out: WebKit hangs.
 */
export const MAX_PARTS = 50;

/** Part length for a film of this size. Seeking reads and drops up to one part, so it is as short as MAX_PARTS allows. */
export function partBytes(size: number): number {
  return Math.max(MIN_PART_BYTES, Math.ceil(size / MAX_PARTS));
}

/** File name to size in bytes, filled in by build-prebuilt.mjs. */
declare const FILMS: Record<string, number>;

interface Env {
  ASSETS: { fetch: (input: string) => Promise<Response> };
}

interface Context {
  waitUntil: (work: Promise<unknown>) => void;
}

export interface ByteRange {
  start: number;
  /** Inclusive, as in Content-Range. */
  end: number;
}

/** 'all' when the request has no range we understand (send everything), null when it is out of bounds. */
export function parseRange(header: string | null, size: number): ByteRange | 'all' | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? '');
  if (!match) return 'all';
  const [, first, last] = match;
  if (!first && !last) return 'all';
  if (!first) {
    const length = Math.min(Number(last), size);
    return length > 0 ? { start: size - length, end: size - 1 } : null;
  }
  const start = Number(first);
  const end = last ? Math.min(Number(last), size - 1) : size - 1;
  if (start >= size) return null;
  return start <= end ? { start, end } : 'all';
}

export function partPath(film: string, index: number): string {
  return `/${film}/${String(index).padStart(4, '0')}`;
}

/** Writes the range to `out`, part by part. Whole parts are piped without passing through JavaScript. */
async function writeRange(
  env: Env,
  film: string,
  size: number,
  range: ByteRange,
  out: WritableStream<Uint8Array>,
): Promise<void> {
  const partLength = partBytes(size);
  const firstPart = Math.floor(range.start / partLength);
  const lastPart = Math.floor(range.end / partLength);
  for (let index = firstPart; index <= lastPart; index++) {
    const response = await env.ASSETS.fetch(`https://assets.local${partPath(film, index)}`);
    if (!response.ok || !response.body) throw new Error(`${partPath(film, index)}: ${response.status}`);
    const partStart = index * partLength;
    const from = Math.max(0, range.start - partStart);
    const to = Math.min(partLength, range.end - partStart + 1);
    // The film's last part may be shorter than the others: it is whole as long as nothing is cut off
    if (from === 0 && (index < lastPart || range.end + 1 === size)) {
      await response.body.pipeTo(out, { preventClose: true });
    } else {
      await writeSlice(response.body, from, to, out);
    }
  }
  await out.close();
}

async function writeSlice(
  body: ReadableStream<Uint8Array>,
  from: number,
  to: number,
  out: WritableStream<Uint8Array>,
): Promise<void> {
  const reader = body.getReader();
  const writer = out.getWriter();
  let offset = 0;
  try {
    while (offset < to) {
      const { done, value } = await reader.read();
      if (done) throw new Error('part is shorter than expected');
      const chunk = value.subarray(Math.max(0, from - offset), Math.max(0, to - offset));
      if (chunk.byteLength > 0) await writer.write(chunk);
      offset += value.byteLength;
    }
  } finally {
    writer.releaseLock();
    await reader.cancel().catch(() => {});
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: Context): Promise<Response> {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    const film = new URL(request.url).pathname.slice(1);
    const size = Object.hasOwn(FILMS, film) ? FILMS[film] : undefined;
    if (size === undefined) return new Response('Not found', { status: 404 });

    const headers = new Headers({
      'Accept-Ranges': 'bytes',
      'Access-Control-Allow-Origin': '*',
      // A new cut gets a new file name
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Content-Type': 'video/mp4',
      ETag: `"${film}-${size}"`,
    });
    const range = parseRange(request.headers.get('Range'), size);
    if (range === null) {
      headers.set('Content-Range', `bytes */${size}`);
      return new Response(null, { status: 416, headers });
    }
    const sent = range === 'all' ? { start: 0, end: size - 1 } : range;
    const length = sent.end - sent.start + 1;
    headers.set('Content-Length', String(length));
    if (range !== 'all') headers.set('Content-Range', `bytes ${sent.start}-${sent.end}/${size}`);
    const status = range === 'all' ? 200 : 206;
    if (request.method === 'HEAD') return new Response(null, { status, headers });

    const { readable, writable } = new FixedLengthStream(length);
    ctx.waitUntil(
      // Rejects every time a viewer seeks or leaves. Aborting makes a real failure visible to the player
      writeRange(env, film, size, sent, writable).catch((error) => writable.abort(error).catch(() => {})),
    );
    return new Response(readable, { status, headers });
  },
};

/** Workers runtime stream that sends a Content-Length. */
declare const FixedLengthStream: new (length: number) => TransformStream<Uint8Array, Uint8Array>;
