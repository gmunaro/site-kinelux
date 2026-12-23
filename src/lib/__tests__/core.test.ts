import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildHref,
  detectLocaleFromPath,
  LEGACY_REDIRECTS,
  localizePath,
  parseRoute,
  resolveLegacyRedirect,
  stripBasePath,
} from '../router';
import {
  buildMailtoHref,
  buildWhatsappHref,
  formatBriefingSummary,
  isBriefingValid,
  submitBriefingLead,
} from '../briefing';
import { buildCanonicalUrl, buildOrganizationJsonLd, buildProjectJsonLd } from '../seo';
import { aggregateEvents } from '../adminApi';
import type { AnalyticsEventPayload } from '../analytics';
import {
  CLIENT_LOGOS,
  INHOUSE_PROJECTS,
  PACKSHOTS,
  PROJECTS,
  TEAM_MEMBERS,
} from '../../data/kinelux';
import type { ProjectItem } from '../../types';
import { BREAKDOWNS, filmPreviewPath, HERO_SHOTS, packshotFiles } from '../../data/films';
import { largeLoopPath } from '../ambientVideo';
import { ROUTE_SEO } from '../../data/seoCopy';
import {
  canRemoveWhitelistRecord,
  canUpsertWhitelistRecord,
  evaluateOAuthWhitelist,
  parseBootstrapEmails,
  type WhitelistRecord,
} from '../../../workers/analytics-api/src/whitelist';

describe('Router, bilingual paths and legacy Wix redirects', () => {
  it('parses main PT, EN, privacy, admin and unknown routes with base path', () => {
    expect(parseRoute('/site-kinelux/', '/site-kinelux')).toEqual({ page: 'home' });
    expect(parseRoute('/site-kinelux/en', '/site-kinelux')).toEqual({ page: 'home' });
    expect(parseRoute('/site-kinelux/projetos', '/site-kinelux')).toEqual({ page: 'work' });
    expect(parseRoute('/site-kinelux/en/work', '/site-kinelux')).toEqual({ page: 'work' });
    expect(parseRoute('/site-kinelux/projeto/mujira', '/site-kinelux')).toEqual({
      page: 'project',
      slug: 'mujira',
    });
    expect(parseRoute('/site-kinelux/en/work/mujira', '/site-kinelux')).toEqual({
      page: 'project',
      slug: 'mujira',
    });
    expect(parseRoute('/site-kinelux/privacidade', '/site-kinelux')).toEqual({ page: 'privacy' });
    expect(parseRoute('/site-kinelux/en/privacy', '/site-kinelux')).toEqual({ page: 'privacy' });
    expect(parseRoute('/site-kinelux/ops-console', '/site-kinelux')).toEqual({ page: 'admin' });
    expect(parseRoute('/site-kinelux/lab', '/site-kinelux')).toEqual({ page: 'lab' });
    expect(parseRoute('/site-kinelux/pagina-inexistente', '/site-kinelux')).toEqual({
      page: 'not-found',
      requestedPath: '/pagina-inexistente',
    });
  });

  it('restores PT and EN locales strictly from URL and emits trailing-slash hrefs', () => {
    expect(detectLocaleFromPath('/en/work/mujira', '')).toBe('en');
    expect(detectLocaleFromPath('/en', '')).toBe('en');
    expect(detectLocaleFromPath('/projeto/mujira', '')).toBe('pt');
    expect(detectLocaleFromPath('/projetos', '')).toBe('pt');
    expect(detectLocaleFromPath('/', '')).toBe('pt');
    expect(detectLocaleFromPath('/ops-console', '')).toBeNull();
    expect(detectLocaleFromPath('/unknown-route', '')).toBeNull();

    expect(buildHref('/', '/site-kinelux')).toBe('/site-kinelux/');
    expect(buildHref('/projetos', '/site-kinelux')).toBe('/site-kinelux/projetos/');
    expect(buildHref('/en/work/mujira', '/site-kinelux')).toBe('/site-kinelux/en/work/mujira/');

    expect(localizePath({ page: 'project', slug: 'mujira' }, 'pt')).toBe('/projeto/mujira');
    expect(localizePath({ page: 'project', slug: 'mujira' }, 'en')).toBe('/en/work/mujira');
    expect(localizePath({ page: 'privacy' }, 'en')).toBe('/en/privacy');
  });

  it('maps broken legacy Wix slugs to clean routes', () => {
    expect(parseRoute('/quem-somos', '')).toEqual({ page: 'studio' });
    expect(parseRoute('/copy-of-phenomena', '')).toEqual({ page: 'project', slug: 'karcher-bot' });
    expect(parseRoute('/atevocechegar', '')).toEqual({
      page: 'project',
      slug: 'subway-sub-insano',
    });
    expect(parseRoute('/valda', '')).toEqual({ page: 'work' });
    expect(parseRoute('/jobs', '')).toEqual({ page: 'careers' });
    expect(resolveLegacyRedirect('/about', '')).toBe('/en/studio');
    expect(resolveLegacyRedirect('/join-us', '')).toBe('/en/careers');
    expect(resolveLegacyRedirect('/projetos', '')).toBeNull();
    expect(stripBasePath('/site-kinelux/estudio/', '/site-kinelux')).toBe('/estudio');
  });
});

describe('SEO URL, JSON-LD and postbuild parity', () => {
  it('builds trailing-slash canonical URLs and honest uploadDate JSON-LD', () => {
    expect(buildCanonicalUrl({ page: 'work' }, 'pt', 'https://kinelux.com.br')).toBe(
      'https://kinelux.com.br/projetos/',
    );
    expect(buildCanonicalUrl({ page: 'work' }, 'en', 'https://kinelux.com.br')).toBe(
      'https://kinelux.com.br/en/work/',
    );

    const org = buildOrganizationJsonLd('https://kinelux.com.br');
    expect(org.logo).toBe('https://kinelux.com.br/media/brand/kinelux-logo-color.png');
    expect(org.sameAs).not.toContain('https://www.linkedin.com/company/kinotec/');

    const mujira = PROJECTS.find((p) => p.slug === 'mujira')!;
    const videoLd = buildProjectJsonLd(
      mujira,
      'pt',
      'https://kinelux.com.br/projeto/mujira/',
      'https://kinelux.com.br',
    );
    expect(videoLd['@type']).toBe('VideoObject');
    expect(videoLd.uploadDate).toBe('2026-07-16');
    expect(videoLd.contentUrl).toMatch(/^https:\/\/[^/]+\/films\/mujira\.mp4$/);
    expect(videoLd.embedUrl).toBeUndefined();
    expect(videoLd.thumbnailUrl).toBe('https://kinelux.com.br/media/projects/vimeo-1249460549.jpg');

    const pietro = PROJECTS.find((p) => p.slug === 'expocine-23')!;
    const ownLd = buildProjectJsonLd(
      pietro,
      'pt',
      'https://kinelux.com.br/projeto/expocine-23/',
      'https://kinelux.com.br',
    );
    expect(ownLd['@type']).toBe('VideoObject');
    expect(ownLd.contentUrl).toMatch(/^https:\/\/[^/]+\/pietro\.mp4$/);

    const still: ProjectItem = { ...pietro, slug: 'only-a-still', year: '2024', video: { kind: 'still-only' } };
    const stillLd = buildProjectJsonLd(
      still,
      'pt',
      'https://kinelux.com.br/projeto/only-a-still/',
      'https://kinelux.com.br',
    );
    expect(stillLd['@type']).toBe('CreativeWork');
    expect(stillLd.dateCreated).toBe('2024');
  });

  it('builds postbuild pages from the app catalog and keeps its legacy redirects in sync', () => {
    const postbuildSrc = fs.readFileSync(path.resolve('scripts/postbuild.mjs'), 'utf8');
    expect(postbuildSrc).toContain("import { PROJECTS } from '../src/data/kinelux.ts'");
    expect(postbuildSrc).toContain("import { ROUTE_SEO } from '../src/data/seoCopy.ts'");

    for (const legacyKey of Object.keys(LEGACY_REDIRECTS)) {
      const bare = legacyKey.replace(/^\//, '');
      expect(
        postbuildSrc.includes(`['${bare}',`),
        `Legacy redirect '${bare}' missing from scripts/postbuild.mjs`,
      ).toBe(true);
    }
  });
});

describe('Mini-briefing builder', () => {
  it('validates, builds summary/mailto, gates WhatsApp and never fakes local submission', async () => {
    const sample = {
      projectType: 'commercial-3d' as const,
      timeline: 'urgent' as const,
      name: 'Caio Silva',
      company: 'Modernista',
      contact: 'caio@produtora.com.br',
      referenceUrl: 'https://vimeo.com/1210631934',
      notes: 'Packshot 3D 30s com simulação de líquidos.',
    };
    expect(isBriefingValid(sample)).toBe(true);
    expect(isBriefingValid({ ...sample, name: '' })).toBe(false);

    const summary = formatBriefingSummary(sample, 'pt');
    expect(summary).toContain('Modernista');
    expect(summary).toContain('Urgente');

    const href = buildMailtoHref(sample, 'en');
    expect(href).toContain('mailto:contato@kinelux.com.br');
    expect(href).toContain('Project%20Brief');

    // Never emit a broken wa.me/?text= link without a configured destination phone
    expect(buildWhatsappHref(sample, 'pt', '')).toBeNull();
    expect(buildWhatsappHref(sample, 'pt', '12345')).toBeNull();
    const waHref = buildWhatsappHref(sample, 'pt', '+55 (11) 99999-8888');
    expect(waHref).toContain('https://wa.me/5511999998888?text=');
    expect(waHref).toContain('Modernista');

    // Without VITE_ANALYTICS_API_URL in test env, submitBriefingLead reports api_unconfigured cleanly
    const res = await submitBriefingLead(sample, 'pt', '/contato');
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('api_unconfigured');
  });
});

describe('Analytics aggregator', () => {
  it('computes funnel, conversion rate, devices and top projects', () => {
    const now = new Date().toISOString();
    const events: AnalyticsEventPayload[] = [
      {
        id: '1',
        event: 'page_view',
        timestamp: now,
        sessionId: 's1',
        visitorId: 'v1',
        path: '/',
        locale: 'pt',
        device: 'mobile',
        viewport: '390x844',
        referrer: 'instagram.com',
      },
      {
        id: '2',
        event: 'showreel_play',
        timestamp: now,
        sessionId: 's1',
        visitorId: 'v1',
        path: '/',
        locale: 'pt',
        device: 'mobile',
        viewport: '390x844',
        referrer: 'instagram.com',
        meta: { title: 'KINELUX: 10 YEARS!' },
      },
      {
        id: '3',
        event: 'briefing_submit',
        timestamp: now,
        sessionId: 's1',
        visitorId: 'v1',
        path: '/',
        locale: 'pt',
        device: 'mobile',
        viewport: '390x844',
        referrer: 'instagram.com',
      },
      {
        id: '4',
        event: 'page_view',
        timestamp: now,
        sessionId: 's2',
        visitorId: 'v2',
        path: '/projetos',
        locale: 'en',
        device: 'desktop',
        viewport: '1440x900',
        referrer: 'direct',
      },
    ];

    const summary = aggregateEvents(events, 30);
    expect(summary.totals.pageViews).toBe(2);
    expect(summary.totals.uniqueVisitors).toBe(2);
    expect(summary.totals.showreelPlays).toBe(1);
    expect(summary.totals.briefingSubmits).toBe(1);
    expect(summary.totals.conversionRate).toBe(50);
    expect(summary.devices.mobile).toBe(1);
    expect(summary.devices.desktop).toBe(1);
    expect(summary.locales.pt).toBe(1);
    expect(summary.locales.en).toBe(1);
  });
});

describe('OAuth Whitelist security policy & RBAC', () => {
  const records: WhitelistRecord[] = [
    {
      email: 'owner@example.com',
      displayName: 'Studio Owner',
      role: 'owner',
      active: true,
      addedBy: 'bootstrap',
      createdAt: '2026-11-29T00:00:00Z',
    },
    {
      email: 'admin@example.com',
      displayName: 'Studio Admin',
      role: 'admin',
      active: true,
      addedBy: 'bootstrap',
      createdAt: '2026-11-29T00:00:00Z',
    },
  ];

  it('allows verified whitelisted accounts and rejects strangers or unverified emails', () => {
    const okOwner = evaluateOAuthWhitelist(
      { email: '  OWNER@example.com ', emailVerified: true },
      records,
      [],
    );
    expect(okOwner.allowed).toBe(true);
    expect(okOwner.role).toBe('owner');

    const okAdmin = evaluateOAuthWhitelist(
      { email: 'admin@example.com', emailVerified: true },
      records,
      [],
    );
    expect(okAdmin.allowed).toBe(true);
    expect(okAdmin.role).toBe('admin');

    const unverified = evaluateOAuthWhitelist(
      { email: 'owner@example.com', emailVerified: false },
      records,
      [],
    );
    expect(unverified.allowed).toBe(false);
    expect(unverified.reason).toBe('unverified_email');

    const stranger = evaluateOAuthWhitelist(
      { email: 'intruso@example.com', emailVerified: true },
      records,
      parseBootstrapEmails('owner@example.com'),
    );
    expect(stranger.allowed).toBe(false);
    expect(stranger.reason).toBe('not_whitelisted');
  });

  it('enforces revocation even if email is in bootstrap, and restricts bootstrap to zero-owner DB', () => {
    const withRevoked = [records[0]!, { ...records[1]!, active: false }];
    const revokedCheck = evaluateOAuthWhitelist(
      { email: 'admin@example.com', emailVerified: true },
      withRevoked,
      ['admin@example.com', 'owner@example.com'],
    );
    expect(revokedCheck.allowed).toBe(false);
    expect(revokedCheck.reason).toBe('revoked');

    const nonEmergency = evaluateOAuthWhitelist(
      { email: 'backup@example.com', emailVerified: true },
      records,
      ['backup@example.com'],
    );
    expect(nonEmergency.allowed).toBe(false);

    const emergency = evaluateOAuthWhitelist(
      { email: 'backup@example.com', emailVerified: true },
      [],
      ['backup@example.com'],
    );
    expect(emergency.allowed).toBe(true);
    expect(emergency.role).toBe('owner');
    expect(emergency.reason).toBe('bootstrap_emergency_match');
  });

  it('enforces strict RBAC for upsert and removal', () => {
    const ownerActor = { email: 'owner@example.com', role: 'owner' as const };
    const adminActor = { email: 'admin@example.com', role: 'admin' as const };
    const viewerActor = { email: 'viewer@example.com', role: 'viewer' as const };

    expect(canUpsertWhitelistRecord(viewerActor, 'new@example.com', 'viewer', records).ok).toBe(
      false,
    );
    expect(canUpsertWhitelistRecord(adminActor, 'admin@example.com', 'owner', records).ok).toBe(
      false,
    );
    expect(canUpsertWhitelistRecord(adminActor, 'evil@example.com', 'owner', records).ok).toBe(
      false,
    );
    expect(canUpsertWhitelistRecord(adminActor, 'owner@example.com', 'viewer', records).ok).toBe(
      false,
    );
    expect(canUpsertWhitelistRecord(adminActor, 'prod@example.com', 'viewer', records).ok).toBe(
      true,
    );
    expect(canUpsertWhitelistRecord(ownerActor, 'partner@example.com', 'owner', records).ok).toBe(
      true,
    );

    expect(canRemoveWhitelistRecord('owner@example.com', ownerActor, records).ok).toBe(false);
    expect(canRemoveWhitelistRecord('owner@example.com', adminActor, records).ok).toBe(false);
    expect(canRemoveWhitelistRecord('admin@example.com', viewerActor, records).ok).toBe(false);
    expect(canRemoveWhitelistRecord('admin@example.com', ownerActor, records).ok).toBe(true);
  });
});

describe('Catalog media asset integrity', () => {
  it('credits every shot of the opening edit to a film in the catalog, in order', () => {
    const slugs = PROJECTS.map((p) => p.slug);
    for (const shot of HERO_SHOTS) expect(slugs).toContain(shot.slug);
    const starts = HERO_SHOTS.map((shot) => shot.start);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
  });

  it('opens an existing project from every client logo that lists one', () => {
    const slugs = PROJECTS.map((p) => p.slug);
    for (const slug of CLIENT_LOGOS.flatMap((c) => c.projects ?? [])) expect(slugs).toContain(slug);
  });

  it('ensures every referenced local media file exists on disk', () => {
    const loops = [
      'media/loops/goblin-pair.mp4',
      ...BREAKDOWNS.map((b) => b.loop),
      ...PROJECTS.flatMap((p) => filmPreviewPath(p.slug) ?? []),
      ...CLIENT_LOGOS.flatMap((c) => c.film?.loop ?? []),
    ];
    const paths = [
      ...loops,
      ...loops.map(largeLoopPath),
      'media/brand/kinelux-logo-darkbg.png',
      'media/brand/kinelux-logo-color.png',
      'media/team/studio-bts.jpg',
      ...PROJECTS.map((p) => p.thumbnail),
      ...CLIENT_LOGOS.flatMap((c) => [c.logo ?? [], c.film?.poster ?? []].flat()),
      ...TEAM_MEMBERS.map((t) => t.photo),
      ...BREAKDOWNS.flatMap((b) => [b.src, b.poster]),
      ...Object.values(ROUTE_SEO).map((r) => r.image),
      ...['hero-wide.mp4', 'hero-tall.mp4', 'hero-wide.jpg', 'hero-tall.jpg'].map(
        (file) => `media/loops/${file}`,
      ),
      ...['goblin-final.jpg', 'kinelux-neon.jpg'].map((file) => `media/loops/${file}`),
      ...PACKSHOTS.map((p) => packshotFiles(p.id).poster),
      ...INHOUSE_PROJECTS.map((i) => i.image),
    ];

    for (const rel of paths) {
      if (rel === null) continue;
      // Videos go to our video server; the long ones (media/<name>.mp4) stay outside git
      if (/^media\/[^/]+\.mp4$/.test(rel)) continue;
      const full = rel.endsWith('.mp4') ? path.resolve(rel.replace(/^media/, 'videos')) : path.resolve('public', rel);
      expect(fs.existsSync(full), `Missing media asset: ${rel}`).toBe(true);
    }
  });
});
