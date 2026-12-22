// Usage: bun build-prebuilt.mjs <folder with the .mp4 films>, then: cf deploy --prebuilt
// The deploy replaces everything, so the folder must hold every film the site uses.
import fs from 'node:fs';
import path from 'node:path';
import { MAX_PART_BYTES, MAX_PARTS, partBytes, partPath } from './src/index.ts';

const source = process.argv[2];
const names = source ? fs.readdirSync(source).filter((name) => name.endsWith('.mp4')) : [];
if (names.length === 0) throw new Error('Usage: bun build-prebuilt.mjs <folder with the .mp4 films>');

const root = import.meta.dirname;
const outBase = path.join(root, '.cloudflare', 'output', 'v0');
const workerDir = path.join(outBase, 'workers', 'default');
fs.rmSync(path.join(root, '.cloudflare'), { recursive: true, force: true });

const films = {};
for (const name of names) {
  const file = fs.openSync(path.join(source, name), 'r');
  const size = fs.fstatSync(file).size;
  const length = partBytes(size);
  if (length > MAX_PART_BYTES) {
    throw new Error(`${name} has ${size} bytes, over the limit of ${MAX_PARTS * MAX_PART_BYTES}: encode it smaller`);
  }
  fs.mkdirSync(path.join(workerDir, 'assets', name), { recursive: true });
  for (let index = 0; index * length < size; index++) {
    const part = Buffer.alloc(Math.min(length, size - index * length));
    fs.readSync(file, part, 0, part.length, index * length);
    fs.writeFileSync(path.join(workerDir, 'assets', partPath(name, index)), part);
  }
  fs.closeSync(file);
  films[name] = size;
}

const build = await Bun.build({
  entrypoints: [path.join(root, 'src', 'index.ts')],
  outdir: path.join(workerDir, 'bundle'),
  target: 'browser',
  define: { FILMS: JSON.stringify(films) },
});
if (!build.success) throw new AggregateError(build.logs, 'bundle failed');

fs.writeFileSync(
  path.join(outBase, 'config.json'),
  JSON.stringify({ buildContext: { isPreview: false } }, null, 2),
);
fs.writeFileSync(
  path.join(workerDir, 'worker.config.json'),
  JSON.stringify(
    {
      name: 'kinelux-media',
      compatibilityDate: '2026-01-01',
      workersDev: true,
      assets: { htmlHandling: 'none', notFoundHandling: 'none', runWorkerFirst: true },
      env: { ASSETS: { type: 'assets' } },
      manifest: { type: 'complete', mainModule: 'index.js', modules: { 'index.js': { type: 'esm' } } },
    },
    null,
    2,
  ),
);
console.log(films);
