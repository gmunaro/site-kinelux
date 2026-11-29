import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseRoute, stripBasePath } from '../router';
import { buildMailtoHref, formatBriefingSummary, isBriefingValid } from '../briefing';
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
  evaluateOAuthWhitelist,
  parseBootstrapEmails,
  type WhitelistRecord,
} from '../../../workers/analytics-api/src/whitelist';

describe('Router and legacy Wix redirects', () => {
  it('parses main and project routes with base path', () => {
    expect(parseRoute('/site-kinelux/', '/site-kinelux')).toEqual({ page: 'home' });
    expect(parseRoute('/site-kinelux/projetos', '/site-kinelux')).toEqual({ page: 'work' });
    expect(parseRoute('/site-kinelux/projeto/mujira', '/site-kinelux')).toEqual({
      page: 'project',
      slug: 'mujira',
    });
    expect(parseRoute('/site-kinelux/ops-console', '/site-kinelux')).toEqual({ page: 'admin' });
  });

  it('maps broken legacy Wix slugs to clean routes', () => {
    expect(parseRoute('/quem-somos', '')).toEqual({ page: 'studio' });
    expect(parseRoute('/copy-of-phenomena', '')).toEqual({ page: 'project', slug: 'karcher-bot' });
    expect(parseRoute('/atevocechegar', '')).toEqual({ page: 'project', slug: 'subway-sub-insano' });
    expect(parseRoute('/jobs', '')).toEqual({ page: 'careers' });
    expect(stripBasePath('/site-kinelux/estudio/', '/site-kinelux')).toBe('/estudio');
  });
});

describe('Mini-briefing builder', () => {
  it('validates and builds structured summary and mailto link', () => {
    const sample = {
      projectType: 'commercial-3d' as const,
      timeline: 'urgent' as const,
      name: 'Caio Silva',
      company: 'Modernista',
      contact: 'caio@produtora.com.br',
      referenceUrl: 'https://vimeo.com/1210631934',
      notes: 'Packshot 3D 30s com simulacao de liquidos.',
    };
    expect(isBriefingValid(sample)).toBe(true);
    expect(isBriefingValid({ ...sample, name: '' })).toBe(false);

    const summary = formatBriefingSummary(sample, 'pt');
    expect(summary).toContain('Modernista');
    expect(summary).toContain('Urgente');

    const href = buildMailtoHref(sample, 'en');
    expect(href).toContain('mailto:contato@kinelux.com.br');
    expect(href).toContain('Project%20Brief');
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

describe('OAuth Whitelist security policy', () => {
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
      parseBootstrapEmails('gmunaro@gmail.com,caio@kinelux.com.br'),
    );
    expect(stranger.allowed).toBe(false);
    expect(stranger.reason).toBe('not_whitelisted');
  });

  it('prevents self-removal and removing the last active owner', () => {
    expect(canRemoveWhitelistRecord('gmunaro@gmail.com', 'gmunaro@gmail.com', records).ok).toBe(
      false,
    );
    expect(canRemoveWhitelistRecord('gmunaro@gmail.com', 'caio@kinelux.com.br', records).ok).toBe(
      false,
    );
    expect(canRemoveWhitelistRecord('caio@kinelux.com.br', 'gmunaro@gmail.com', records).ok).toBe(
      true,
    );
  });
});

describe('Catalog media asset integrity', () => {
  it('ensures every referenced local media file exists on disk', () => {
    const publicDir = path.resolve('public');
    const paths = [
      'media/brand/kinelux-logo-darkbg.png',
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
