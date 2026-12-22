// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from 'vitest';
import worker, { MAX_PARTS, parseRange, partBytes } from '../index';

const PART_BYTES = partBytes(0);
const SIZE = PART_BYTES * 2 + 1000;
const film = new Uint8Array(SIZE).map((_, i) => (i * 31 + (i >> 12)) % 251);

const env = {
  ASSETS: {
    fetch: async (url: string) => {
      const [, name, index] = new URL(url).pathname.split('/');
      const start = Number(index) * PART_BYTES;
      if (name !== 'film.mp4' || start >= SIZE) return new Response(null, { status: 404 });
      return new Response(film.slice(start, start + PART_BYTES));
    },
  },
};

async function get(range?: string, path = 'film.mp4', method = 'GET') {
  const work: Promise<unknown>[] = [];
  const request = new Request(`https://media.test/${path}`, { method, headers: range ? { Range: range } : {} });
  const response = await worker.fetch(request, env, { waitUntil: (p) => work.push(p) });
  const body = new Uint8Array(await response.arrayBuffer());
  await Promise.all(work);
  return { response, body };
}

beforeAll(() => {
  vi.stubGlobal('FILMS', { 'film.mp4': SIZE });
  vi.stubGlobal(
    'FixedLengthStream',
    class extends TransformStream<Uint8Array, Uint8Array> {
      constructor() {
        super();
      }
    },
  );
});

describe('media worker', () => {
  it('joins the parts back into the same file', async () => {
    const { response, body } = await get();
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Length')).toBe(String(SIZE));
    expect(Buffer.compare(body, film)).toBe(0);
  });

  it.each([
    ['the probe Safari sends first', 'bytes=0-1', 0, 1],
    ['an open range from the middle of a part', `bytes=${PART_BYTES + 77}-`, PART_BYTES + 77, SIZE - 1],
    ['a range across two parts', `bytes=${PART_BYTES - 5}-${PART_BYTES + 5}`, PART_BYTES - 5, PART_BYTES + 5],
    ['exactly one whole part', `bytes=${PART_BYTES}-${PART_BYTES * 2 - 1}`, PART_BYTES, PART_BYTES * 2 - 1],
    ['a cut inside the last part', `bytes=${PART_BYTES * 2}-${SIZE - 10}`, PART_BYTES * 2, SIZE - 10],
    ['the last bytes', 'bytes=-300', SIZE - 300, SIZE - 1],
    ['an end past the file', `bytes=${SIZE - 4}-${SIZE + 999}`, SIZE - 4, SIZE - 1],
  ])('serves %s', async (_, header, start, end) => {
    const { response, body } = await get(header);
    expect(response.status).toBe(206);
    expect(response.headers.get('Content-Range')).toBe(`bytes ${start}-${end}/${SIZE}`);
    expect(Buffer.compare(body, film.slice(start, end + 1))).toBe(0);
  });

  it('never needs more parts than one request can read', () => {
    for (const size of [1, 262_144_000, 262_144_001, 564_483_858, 1_310_720_000]) {
      expect(Math.ceil(size / partBytes(size))).toBeLessThanOrEqual(MAX_PARTS);
    }
  });

  it('refuses what it cannot serve', async () => {
    expect((await get(`bytes=${SIZE}-`)).response.status).toBe(416);
    expect((await get(undefined, 'other.mp4')).response.status).toBe(404);
    expect((await get(undefined, 'constructor')).response.status).toBe(404);
    expect((await get(undefined, 'film.mp4/0000')).response.status).toBe(404);
    expect((await get(undefined, 'film.mp4', 'POST')).response.status).toBe(405);
  });

  it('answers HEAD without a body and ignores ranges it does not understand', async () => {
    const head = await get('bytes=0-99', 'film.mp4', 'HEAD');
    expect(head.response.headers.get('Content-Length')).toBe('100');
    expect(head.body.byteLength).toBe(0);
    expect(parseRange('bytes=0-1,5-6', SIZE)).toBe('all');
    expect(parseRange('bytes=9-3', SIZE)).toBe('all');
    expect(parseRange('bytes=-0', SIZE)).toBeNull();
  });
});
