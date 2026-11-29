import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname);
const outBase = path.join(root, '.cloudflare', 'output', 'v0');
const workerDir = path.join(outBase, 'workers', 'default');
const bundleDir = path.join(workerDir, 'bundle');

fs.rmSync(path.join(root, '.cloudflare'), { recursive: true, force: true });
fs.mkdirSync(bundleDir, { recursive: true });

execSync(
  `bun build "${path.join(root, 'src', 'index.ts')}" --outfile "${path.join(bundleDir, 'index.js')}" --target browser --format esm`,
  { stdio: 'inherit' },
);

const includeGoogleSecrets = process.env.INCLUDE_GOOGLE_OAUTH_SECRETS === '1';
const includeLeadWebhook = process.env.INCLUDE_LEAD_WEBHOOK === '1';
const bootstrapEmails = (process.env.OAUTH_BOOTSTRAP_EMAILS || '').trim();

const rootConfig = {
  buildContext: {
    isPreview: false,
  },
};

const envBindings = {
  DB: {
    type: 'd1',
    id: '3d78d4ef-a609-4f40-96f2-ef932734f6df',
    name: 'kinelux-analytics',
  },
  ALLOWED_ORIGINS: {
    type: 'text',
    value: 'https://gmunaro.github.io,https://kinelux.com.br,https://www.kinelux.com.br',
  },
  ADMIN_CONSOLE_URL: {
    type: 'text',
    value: 'https://gmunaro.github.io/site-kinelux/ops-console',
  },
  OAUTH_BOOTSTRAP_EMAILS: {
    type: 'text',
    value: bootstrapEmails,
  },
  SESSION_SECRET: {
    type: 'secret',
  },
  ...(includeGoogleSecrets
    ? {
        GOOGLE_CLIENT_ID: { type: 'secret' },
        GOOGLE_CLIENT_SECRET: { type: 'secret' },
      }
    : {}),
  ...(includeLeadWebhook ? { LEAD_WEBHOOK_URL: { type: 'secret' } } : {}),
};

const workerConfig = {
  name: 'kinelux-analytics-api',
  compatibilityDate: '2026-01-01',
  workersDev: true,
  env: envBindings,
  manifest: {
    type: 'complete',
    mainModule: 'index.js',
    modules: {
      'index.js': { type: 'esm' },
    },
  },
};

fs.writeFileSync(path.join(outBase, 'config.json'), JSON.stringify(rootConfig, null, 2));
fs.writeFileSync(path.join(workerDir, 'worker.config.json'), JSON.stringify(workerConfig, null, 2));
console.log('Prebuilt Cloudflare Build Output v0 generated successfully.');
