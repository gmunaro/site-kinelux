import fs from 'node:fs';
import path from 'node:path';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FilmPlayer, formatSmpte } from '../FilmPlayer';
import { buildFilmItem, FILM_MASTERS, FILM_MASTERS_LARGE, filmMasterPath } from '../../data/films';
import { INHOUSE_PROJECTS, PROJECTS } from '../../data/kinelux';
import { embedUrlFor } from '../../lib/videoUrls';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('Self-hosted film masters', () => {
  it('ships every mapped master as a faststart mp4 under public/', () => {
    for (const rel of [...Object.values(FILM_MASTERS), ...Object.values(FILM_MASTERS_LARGE)]) {
      // The ones on the media Worker are checked by its own tests and after each deploy
      if (!rel || rel.startsWith('https://')) continue;
      const full = path.join(path.resolve('public'), rel);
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
        .map((v) => (v.kind === 'still-only' ? '' : `${v.kind}:${v.id}`))
        .filter(Boolean),
    );
    catalogKeys.add('vimeo:1210631934'); // showreel lives outside PROJECTS
    for (const key of Object.keys(FILM_MASTERS)) {
      expect(catalogKeys.has(key), `${key} is not in the catalog`).toBe(true);
    }
  });

  it('builds BASE_URL-relative sources and always keeps the embed fallback', () => {
    const withMaster = buildFilmItem({ kind: 'vimeo', id: '1194135287' }, 'SHIPPA', 'Bauducco', '16/9');
    expect(withMaster.src).toBe(`${import.meta.env.BASE_URL}media/films/bauducco-shippa.mp4`);
    expect(withMaster.poster).toBe(`${import.meta.env.BASE_URL}media/projects/vimeo-1194135287.jpg`);
    expect(withMaster.embed).toEqual({ kind: 'vimeo', id: '1194135287' });

    const embedOnly = buildFilmItem({ kind: 'vimeo', id: '1144668042' }, 'BLACKHAWK');
    expect(filmMasterPath({ kind: 'vimeo', id: '1144668042' })).toBeNull();
    expect(embedOnly.src).toBeUndefined();
    expect(embedOnly.embed).toEqual({ kind: 'vimeo', id: '1144668042' });

    // On the media Worker: the URL must not get the site's base in front of it
    const helga = buildFilmItem({ kind: 'youtube', id: 'QWZNMsBeMEA' }, 'HELGA');
    expect(helga.src).toMatch(/^https:\/\/[^/]+\/helga\.mp4$/);
    expect(helga.largeSrc).toMatch(/^https:\/\/[^/]+\/helga-2350\.mp4$/);
    expect(helga.embed).toEqual({ kind: 'youtube', id: 'QWZNMsBeMEA' });
  });

  it('formats 24fps SMPTE timecode and embed autoplay flags', () => {
    expect(formatSmpte(63.5)).toBe('00:01:03:12');
    expect(formatSmpte(Number.NaN)).toBe('00:00:00:00');
    expect(embedUrlFor({ kind: 'vimeo', id: '1' })).toContain('autoplay=1');
    expect(embedUrlFor({ kind: 'youtube', id: 'x' })).toContain('youtube-nocookie.com/embed/x?autoplay=1');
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
    const film = buildFilmItem({ kind: 'vimeo', id: '1194135747' }, 'CHAMPIONS', 'HBO');
    act(() => root.render(<FilmPlayer film={film} locale="en" onClose={onClose} />));

    const video = host.querySelector('video');
    expect(video?.getAttribute('src')).toBe(`${import.meta.env.BASE_URL}media/films/hbo-champions.mp4`);
    expect(host.querySelector('iframe')).toBeNull();
    expect(host.querySelector('[aria-label="Close player"]')).not.toBeNull();
    expect(host.querySelector('[aria-label="Timeline"]')).not.toBeNull();

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('focuses Play on open so Space toggles playback instead of hitting Close', async () => {
    const film = buildFilmItem({ kind: 'vimeo', id: '1194135747' }, 'CHAMPIONS', 'HBO');
    act(() => root.render(<FilmPlayer film={film} locale="pt" onClose={() => {}} />));
    await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Play');
  });

  it('falls back to the embed when there is no master, in Portuguese', () => {
    const film = buildFilmItem({ kind: 'vimeo', id: '1144668042' }, 'BLACKHAWK', 'Jeep');
    act(() => root.render(<FilmPlayer film={film} locale="pt" onClose={() => {}} />));

    expect(host.querySelector('video')).toBeNull();
    expect(host.querySelector('iframe')?.getAttribute('src')).toContain('player.vimeo.com/video/1144668042');
    expect(host.querySelector('[aria-label="Fechar player"]')).not.toBeNull();
    expect(host.querySelector('a[href="https://vimeo.com/1144668042"]')?.textContent).toContain('Abrir no Vimeo');
  });

  it('plays the 4K master on a large screen and drops to 1080p when it fails', () => {
    vi.spyOn(window.screen, 'width', 'get').mockReturnValue(3840);
    vi.spyOn(window.screen, 'height', 'get').mockReturnValue(2160);
    const film = buildFilmItem({ kind: 'vimeo', id: '1204338678' }, 'CORINTHIANS', 'Esportes da Sorte');
    act(() => root.render(<FilmPlayer film={film} locale="pt" onClose={() => {}} />));
    expect(host.querySelector('video')?.getAttribute('src')).toContain('corinthians-4k.mp4');
    act(() => {
      host.querySelector('video')?.dispatchEvent(new Event('error'));
    });
    expect(host.querySelector('video')?.getAttribute('src')).toContain('corinthians.mp4');
    expect(host.querySelector('iframe')).toBeNull();
  });

  it('switches to the embed when the master fails to load', () => {
    const film = buildFilmItem({ kind: 'vimeo', id: '1194135747' }, 'CHAMPIONS', 'HBO');
    act(() => root.render(<FilmPlayer film={film} locale="pt" onClose={() => {}} />));
    act(() => {
      host.querySelector('video')?.dispatchEvent(new Event('error'));
    });
    expect(host.querySelector('video')).toBeNull();
    expect(host.querySelector('iframe')?.getAttribute('src')).toContain('player.vimeo.com/video/1194135747');
  });
});
