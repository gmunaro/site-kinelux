import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  detectLocaleFromPath,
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
} from '../briefing';
import { buildCanonicalUrl, buildOrganizationJsonLd, buildProjectJsonLd } from '../seo';
import { aggregateEvents } from '../adminApi';
import type { AnalyticsEventPayload } from '../analytics';
import {
  BREAKDOWN_SCENES,
  CLIENT_LOGOS,
  INHOUSE_PROJECTS,
  PACKSHOTS,
  PROJECTS,
  TEAM_MEMBERS,
} from '../../data/kinelux';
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
    expect(parseRoute('/site-kinelux/pagina-inexistente', '/site-kinelux')).toEqual({
      page: 'not-found',
      requestedPath: '/pagina-inexistente',
    });
  });

  it('detects locale prefix and localizes routes cleanly', () => {
    expect(detectLocaleFromPath('/en/work/mujira', '')).toBe('en');
    expect(detectLocaleFromPath('/projeto/mujira', '')).toBeNull();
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

describe('SEO URL and JSON-LD builders', () => {
  it('builds trailing-slash canonical URLs and valid absolute JSON-LD assets', () => {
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
    expect(videoLd.embedUrl).toBe('https://player.vimeo.com/video/1249460549');
    expect(videoLd.thumbnailUrl).toBe('https://kinelux.com.br/media/projects/vimeo-1249460549.jpg');

    const expocine = PROJECTS.find((p) => p.slug === 'expocine-23')!;
    const stillLd = buildProjectJsonLd(
      expocine,
      'pt',
      'https://kinelux.com.br/projeto/expocine-23/',
      'https://kinelux.com.br',
    );
    expect(stillLd['@type']).toBe('CreativeWork');
  });
});

describe('Mini-briefing builder', () => {
  it('validates and builds structured summary, mailto and gated WhatsApp link', () => {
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
      email: 'gmunaro@gmail.com',
      displayName: 'gmunaro',
      role: 'owner',
      active: true,
      addedBy: 'bootstrap',
      createdAt: '2026-11-29T00:00:00Z',
    },
    {
      email: 'caio@kinelux.com.br',
      displayName: 'Caio Alves',
      role: 'admin',
      active: true,
      addedBy: 'bootstrap',
      createdAt: '2026-11-29T00:00:00Z',
    },
  ];

  it('allows verified whitelisted accounts and rejects strangers or unverified emails', () => {
    const okOwner = evaluateOAuthWhitelist(
      { email: '  GMUNARO@gmail.com ', emailVerified: true },
      records,
      [],
    );
    expect(okOwner.allowed).toBe(true);
    expect(okOwner.role).toBe('owner');

    const okCaio = evaluateOAuthWhitelist(
      { email: 'caio@kinelux.com.br', emailVerified: true },
      records,
      [],
    );
    expect(okCaio.allowed).toBe(true);
    expect(okCaio.role).toBe('admin');

    const unverified = evaluateOAuthWhitelist(
      { email: 'gmunaro@gmail.com', emailVerified: false },
      records,
      [],
    );
    expect(unverified.allowed).toBe(false);
    expect(unverified.reason).toBe('unverified_email');

    const stranger = evaluateOAuthWhitelist(
      { email: 'intruso@example.com', emailVerified: true },
      records,
      parseBootstrapEmails('gmunaro@gmail.com'),
    );
    expect(stranger.allowed).toBe(false);
    expect(stranger.reason).toBe('not_whitelisted');
  });

  it('enforces revocation even if email is in bootstrap, and restricts bootstrap to zero-owner DB', () => {
    const withRevoked = [
      records[0]!,
      { ...records[1]!, active: false },
    ];
    const revokedCheck = evaluateOAuthWhitelist(
      { email: 'caio@kinelux.com.br', emailVerified: true },
      withRevoked,
      ['caio@kinelux.com.br', 'gmunaro@gmail.com'],
    );
    expect(revokedCheck.allowed).toBe(false);
    expect(revokedCheck.reason).toBe('revoked');

    // Bootstrap email not in DB is ignored while an active DB owner exists
    const nonEmergency = evaluateOAuthWhitelist(
      { email: 'backup@gmail.com', emailVerified: true },
      records,
      ['backup@gmail.com'],
    );
    expect(nonEmergency.allowed).toBe(false);

    // Bootstrap emergency kicks in only when DB has zero active owners
    const emergency = evaluateOAuthWhitelist(
      { email: 'backup@gmail.com', emailVerified: true },
      [],
      ['backup@gmail.com'],
    );
    expect(emergency.allowed).toBe(true);
    expect(emergency.role).toBe('owner');
    expect(emergency.reason).toBe('bootstrap_emergency_match');
  });

  it('enforces strict RBAC for upsert and removal', () => {
    const ownerActor = { email: 'gmunaro@gmail.com', role: 'owner' as const };
    const adminActor = { email: 'caio@kinelux.com.br', role: 'admin' as const };
    const viewerActor = { email: 'viewer@kinelux.com.br', role: 'viewer' as const };

    // Upsert rules
    expect(canUpsertWhitelistRecord(viewerActor, 'new@kinelux.com.br', 'viewer', records).ok).toBe(
      false,
    );
    expect(canUpsertWhitelistRecord(adminActor, 'caio@kinelux.com.br', 'owner', records).ok).toBe(
      false,
    );
    expect(canUpsertWhitelistRecord(adminActor, 'evil@example.com', 'owner', records).ok).toBe(
      false,
    );
    expect(canUpsertWhitelistRecord(adminActor, 'gmunaro@gmail.com', 'viewer', records).ok).toBe(
      false,
    );
    expect(canUpsertWhitelistRecord(adminActor, 'prod@kinelux.com.br', 'viewer', records).ok).toBe(
      true,
    );
    expect(canUpsertWhitelistRecord(ownerActor, 'partner@kinelux.com.br', 'owner', records).ok).toBe(
      true,
    );

    // Removal rules
    expect(canRemoveWhitelistRecord('gmunaro@gmail.com', ownerActor, records).ok).toBe(false);
    expect(canRemoveWhitelistRecord('gmunaro@gmail.com', adminActor, records).ok).toBe(false);
    expect(canRemoveWhitelistRecord('caio@kinelux.com.br', viewerActor, records).ok).toBe(false);
    expect(canRemoveWhitelistRecord('caio@kinelux.com.br', ownerActor, records).ok).toBe(true);
  });
});

describe('Catalog media asset integrity', () => {
  it('ensures every referenced local media file exists on disk', () => {
    const publicDir = path.resolve('public');
    const paths = [
      'media/brand/kinelux-logo-darkbg.png',
      'media/brand/kinelux-logo-color.png',
      'media/team/studio-bts.jpg',
      ...PROJECTS.map((p) => p.thumbnail),
      ...CLIENT_LOGOS.map((c) => c.logo),
      ...TEAM_MEMBERS.map((t) => t.photo),
      ...BREAKDOWN_SCENES.map((b) => b.image),
      ...PACKSHOTS.map((p) => p.image),
      ...INHOUSE_PROJECTS.map((i) => i.image),
    ];

    for (const rel of paths) {
      const full = path.join(publicDir, rel);
      expect(fs.existsSync(full), `Missing media asset: ${rel}`).toBe(true);
    }
  });
});
