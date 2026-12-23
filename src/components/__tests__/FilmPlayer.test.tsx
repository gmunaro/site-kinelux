import fs from 'node:fs';
import path from 'node:path';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FilmPlayer, formatSmpte } from '../FilmPlayer';
import { BREAKDOWNS, buildFilmItem, FILM_MASTERS, FILM_MASTERS_LARGE, filmMasterPath } from '../../data/films';
import { CLIENT_LOGOS, INHOUSE_PROJECTS, PROJECTS, SHOWREEL } from '../../data/kinelux';

const MEDIA_WORKER = 'https://kinelux-media.openstrut-relato.workers.dev';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('Self-hosted film masters', () => {
  it('ships every film as a faststart mp4', () => {
    const paths = [
      ...Object.values(FILM_MASTERS),
      ...Object.values(FILM_MASTERS_LARGE),
      ...BREAKDOWNS.map((b) => b.src),
      ...CLIENT_LOGOS.flatMap((c) => (c.film ? [c.film.src, c.film.breakdown?.src] : [])),
    ];
    for (const rel of paths) {
      // The long films stay outside git; workers/media/build-prebuilt.mjs refuses to run without them
      if (!rel?.startsWith('media/films/')) continue;
      const full = path.resolve(rel.replace(/^media/, 'videos'));
      expect(fs.existsSync(full), `Missing film master: ${rel}`).toBe(true);
      // moov before mdat lets the player start before the whole file downloads
      const head = fs.readFileSync(full).subarray(0, 64 * 1024).toString('latin1');
      const moov = head.indexOf('moov');
      expect(moov, `${rel} is not faststart`).toBeGreaterThan(-1);
      const mdat = head.indexOf('mdat');
      expect(mdat === -1 || moov < mdat, `${rel} has mdat before moov`).toBe(true);
    }
  });

  it('only maps videos that exist in the catalog', () => {
    const catalogKeys = new Set(
      [...PROJECTS.map((p) => p.video), ...INHOUSE_PROJECTS.flatMap((i) => (i.video ? [i.video] : []))]
        .map((v) => (v.kind === 'still-only' ? '' : v.id))
        .filter(Boolean),
    );
    catalogKeys.add(SHOWREEL.id); // showreel lives outside PROJECTS
    for (const key of Object.keys(FILM_MASTERS)) {
      expect(catalogKeys.has(key), `${key} is not in the catalog`).toBe(true);
    }
  });

  it('has the file of every film the site offers to play', () => {
    const videos = [...PROJECTS.map((p) => p.video), ...INHOUSE_PROJECTS.flatMap((i) => i.video ?? [])];
    for (const video of videos) if (video.kind === 'own') expect(filmMasterPath(video), video.id).not.toBeNull();
  });

  it('plays films from our own video server, with the still from the site', () => {
    const shippa = buildFilmItem({ kind: 'own', id: 'bauducco-shippa' }, 'SHIPPA', 'Bauducco', '16/9');
    expect(shippa.src).toBe(`${MEDIA_WORKER}/films/bauducco-shippa.mp4`);
    expect(shippa.poster).toBe(`${import.meta.env.BASE_URL}media/projects/vimeo-1194135287.jpg`);

    const helga = buildFilmItem({ kind: 'own', id: 'helga' }, 'HELGA');
    expect(helga.src).toBe(`${MEDIA_WORKER}/helga.mp4`);
    expect(helga.largeSrc).toBe(`${MEDIA_WORKER}/helga-2350.mp4`);
  });

  it('formats 24fps SMPTE timecode', () => {
    expect(formatSmpte(63.5)).toBe('00:01:03:12');
    expect(formatSmpte(Number.NaN)).toBe('00:00:00:00');
  });
});

describe('FilmPlayer dialog', () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    // jsdom has no media playback or matchMedia
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    window.matchMedia ??= ((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.restoreAllMocks();
  });

  it('plays the own master natively with localized controls and closes on Escape', () => {
    const onClose = vi.fn();
    const film = buildFilmItem({ kind: 'own', id: 'hbo-champions' }, 'CHAMPIONS', 'HBO');
    act(() => root.render(<FilmPlayer film={film} locale="en" onClose={onClose} />));

    const video = host.querySelector('video');
    expect(video?.getAttribute('src')).toBe(`${MEDIA_WORKER}/films/hbo-champions.mp4`);
    expect(host.querySelector('iframe')).toBeNull();
    expect(host.querySelector('[aria-label="Close player"]')).not.toBeNull();
    expect(host.querySelector('[aria-label="Timeline"]')).not.toBeNull();

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('focuses Play on open so Space toggles playback instead of hitting Close', async () => {
    const film = buildFilmItem({ kind: 'own', id: 'hbo-champions' }, 'CHAMPIONS', 'HBO');
    act(() => root.render(<FilmPlayer film={film} locale="pt" onClose={() => {}} />));
    await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Play');
  });

  it('plays the 4K master on a large screen and drops to 1080p when it fails', () => {
    vi.spyOn(window.screen, 'width', 'get').mockReturnValue(3840);
    vi.spyOn(window.screen, 'height', 'get').mockReturnValue(2160);
    const film = buildFilmItem({ kind: 'own', id: 'esportes-da-sorte-corinthians' }, 'CORINTHIANS', 'Esportes da Sorte');
    act(() => root.render(<FilmPlayer film={film} locale="pt" onClose={() => {}} />));
    expect(host.querySelector('video')?.getAttribute('src')).toContain('corinthians-4k.mp4');
    act(() => {
      host.querySelector('video')?.dispatchEvent(new Event('error'));
    });
    expect(host.querySelector('video')?.getAttribute('src')).toContain('corinthians.mp4');
    expect(host.querySelector('iframe')).toBeNull();
  });

  it('offers another try when the film does not load', () => {
    const film = buildFilmItem({ kind: 'own', id: 'hbo-champions' }, 'CHAMPIONS', 'HBO');
    act(() => root.render(<FilmPlayer film={film} locale="pt" onClose={() => {}} />));
    act(() => {
      host.querySelector('video')?.dispatchEvent(new Event('error'));
    });
    expect(host.querySelector('video, iframe')).toBeNull();
    const alert = host.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('O filme não carregou.');
    act(() => alert?.querySelector('button')?.click());
    expect(host.querySelector('video')?.getAttribute('src')).toBe(film.src);
  });
});
