import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Play } from 'lucide-react';
import type { ClientLogo, Locale } from '../types';
import { filmPreviewPath } from '../data/films';
import { getCopy } from '../data/i18n';
import { PROJECTS } from '../data/kinelux';
import { assetUrl } from '../lib/assets';
import { localizePath } from '../lib/router';
import { AppLink } from './AppLink';
import { LoopVideo } from './LoopVideo';

interface ClientLogosProps {
  clients: ClientLogo[];
  locale: Locale;
  onNavigate: (path: string) => void;
  /** Plays the film, or its breakdown, of a client that has no project page. */
  onPlayFilm: (client: ClientLogo, part: 'film' | 'breakdown') => void;
  className?: string;
}

/** Long enough to cross the gap from the logo to its preview. */
const CLOSE_DELAY_MS = 220;
/** Short enough to feel immediate, but a pointer passing by opens nothing. */
const OPEN_DELAY_MS = 110;

/**
 * One-color client marks on a plain grid. Every file shares one canvas size with the mark already
 * balanced inside it, so they all take the same box. Hover, tap or Enter on a mark previews the
 * work done for that client.
 */
export function ClientLogos({
  clients,
  locale,
  onNavigate,
  onPlayFilm,
  className = '',
}: ClientLogosProps) {
  const copy = getCopy(locale);
  const listRef = useRef<HTMLUListElement>(null);
  const timer = useRef(0);
  const [openId, setOpenId] = useState<string | null>(null);

  const schedule = (id: string | null, delay: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpenId(id), delay);
  };
  const show = (id: string | null) => {
    window.clearTimeout(timer.current);
    setOpenId(id);
  };

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    if (!openId) return;
    const listeners = new AbortController();
    const { signal } = listeners;
    document.addEventListener(
      'pointerdown',
      (event) => {
        const item = (event.target as Element | null)?.closest('[data-client]');
        if (item?.getAttribute('data-client') !== openId) setOpenId(null);
      },
      { signal },
    );
    document.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Escape') return;
        const item = listRef.current?.querySelector(`[data-client="${openId}"]`);
        if (item?.contains(document.activeElement)) item.querySelector('button')?.focus();
        setOpenId(null);
      },
      { signal },
    );
    return () => listeners.abort();
  }, [openId]);

  return (
    <ul
      ref={listRef}
      className={`relative grid items-center justify-items-center gap-x-5 gap-y-6 sm:gap-x-8 sm:gap-y-8 ${className}`}
    >
      {clients.map((client) => {
        const mark = client.logo ? (
          <img
            src={assetUrl(client.logo)}
            alt={client.name}
            width={600}
            height={250}
            loading="lazy"
            className="h-auto w-full max-w-[11rem]"
          />
        ) : (
          <span className="text-lg font-semibold">{client.name}</span>
        );
        const open = openId === client.id;
        if (!client.projects && !client.film) {
          return (
            <li
              key={client.id}
              className={`flex w-full items-center justify-center transition-opacity duration-200 ${
                openId ? 'opacity-40' : 'opacity-85'
              }`}
            >
              {mark}
            </li>
          );
        }
        return (
          <li
            key={client.id}
            data-client={client.id}
            className="flex w-full items-center justify-center"
            onPointerEnter={(event) => {
              if (event.pointerType === 'mouse') schedule(client.id, openId ? 0 : OPEN_DELAY_MS);
            }}
            onPointerLeave={(event) => {
              if (event.pointerType === 'mouse') schedule(null, CLOSE_DELAY_MS);
            }}
            onBlur={(event) => {
              if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) show(null);
            }}
          >
            <button
              type="button"
              aria-expanded={open}
              onClick={(event) => {
                // With a mouse the hover has already opened it, so a click only closes it by touch or key
                const byMouse = (event.nativeEvent as PointerEvent).pointerType === 'mouse';
                show(open && !byMouse ? null : client.id);
              }}
              className={`flex w-full cursor-pointer items-center justify-center text-ink transition-opacity duration-200 hover:opacity-100 ${
                openId && !open ? 'opacity-40' : open ? 'opacity-100' : 'opacity-85'
              }`}
            >
              {mark}
              <span className="sr-only">, {copy.hero.clientPreview}</span>
            </button>
            {open && (
              <ClientPreview
                client={client}
                locale={locale}
                onNavigate={onNavigate}
                onPlayFilm={(part) => {
                  show(null);
                  onPlayFilm(client, part);
                }}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}

interface ClientPreviewProps {
  client: ClientLogo;
  locale: Locale;
  onNavigate: (path: string) => void;
  onPlayFilm: (part: 'film' | 'breakdown') => void;
}

/** Card beside the logo: below it, or above when the screen ends first, and never off the sides. */
function ClientPreview({ client, locale, onNavigate, onPlayFilm }: ClientPreviewProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const { film } = client;
  const projects = (client.projects ?? []).flatMap((slug) => PROJECTS.find((p) => p.slug === slug) ?? []);
  const [first] = projects;

  useLayoutEffect(() => {
    const card = cardRef.current;
    const logo = card?.parentElement?.getBoundingClientRect();
    const list = card?.closest('ul')?.getBoundingClientRect();
    if (!card || !logo || !list) return;
    const gap = 10;
    const left = Math.min(
      Math.max(logo.left + logo.width / 2 - card.offsetWidth / 2, list.left),
      Math.max(list.left, list.right - card.offsetWidth),
    );
    const fitsBelow = logo.bottom + gap + card.offsetHeight <= window.innerHeight - gap;
    const header = document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 0;
    const fitsAbove = logo.top - gap - card.offsetHeight >= header;
    const top = !fitsBelow && fitsAbove ? logo.top - gap - card.offsetHeight : logo.bottom + gap;
    setPlace({ left: left - list.left, top: top - list.top });
  }, []);

  const loop = film ? film.loop : first && filmPreviewPath(first.slug);
  const poster = film ? film.poster : first?.thumbnail;
  const media = (
    <span className="relative block aspect-video overflow-hidden bg-canvas">
      {poster && (
        <img src={assetUrl(poster)} alt="" className="absolute inset-0 h-full w-full object-cover" />
      )}
      {loop && <LoopVideo src={assetUrl(loop)} />}
    </span>
  );

  return (
    <div
      ref={cardRef}
      style={place ?? { left: 0, top: 0, visibility: 'hidden' }}
      className="absolute z-20 w-[min(22rem,100%)] border border-line bg-surface"
    >
      {film ? (
        <>
          <button
            type="button"
            onClick={() => onPlayFilm('film')}
            className="group block w-full cursor-pointer text-left"
          >
            {media}
            <span className="flex min-h-14 items-center justify-between gap-4 px-4 py-3">
              <span className="display text-lg transition-colors group-hover:text-accent">{film.title}</span>
              <span className="inline-flex shrink-0 items-center gap-2 text-ink">
                <Play aria-hidden="true" className="h-4 w-4 fill-current" />
                <span className="sr-only">{getCopy(locale).work.watchFilm}</span>
                <span className="timecode">{film.duration}</span>
              </span>
            </span>
          </button>
          {film.breakdown && (
            <button
              type="button"
              onClick={() => onPlayFilm('breakdown')}
              className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-4 border-t border-line px-4 py-2.5 text-left text-body transition-colors hover:text-ink"
            >
              {getCopy(locale).work.watchBreakdown}
              <span className="timecode">{film.breakdown.duration}</span>
            </button>
          )}
        </>
      ) : (
        projects.map((project, index) => (
          <AppLink
            key={project.slug}
            to={localizePath({ page: 'project', slug: project.slug }, locale)}
            onNavigate={onNavigate}
            className={`group block ${index > 0 ? 'border-t border-line' : ''}`}
          >
            {index === 0 && media}
            <span className="flex min-h-12 items-center justify-between gap-4 px-4 py-2.5">
              <span className="display text-lg transition-colors group-hover:text-accent">{project.title}</span>
              {project.client !== client.name && (
                <span className="shrink-0 text-sm text-body">{project.client}</span>
              )}
            </span>
          </AppLink>
        ))
      )}
    </div>
  );
}
