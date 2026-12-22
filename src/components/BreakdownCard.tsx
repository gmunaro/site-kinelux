import { Play } from 'lucide-react';
import type { Locale } from '../types';
import type { FilmBreakdown } from '../data/films';
import { getCopy } from '../data/i18n';
import { assetUrl } from '../lib/assets';
import { LoopVideo } from './LoopVideo';

interface BreakdownCardProps {
  breakdown: FilmBreakdown;
  /** Film name, shown above the note. Left out on the film's own page. */
  title?: string;
  locale: Locale;
  onPlay: (breakdown: FilmBreakdown) => void;
}

/** Cover of a breakdown reel that opens in the player. */
export function BreakdownCard({ breakdown, title, locale, onPlay }: BreakdownCardProps) {
  const copy = getCopy(locale);
  return (
    <button
      type="button"
      onClick={() => onPlay(breakdown)}
      className="group block w-full cursor-pointer self-start text-left"
    >
      <span className="sr-only">{copy.work.watchBreakdown}: </span>
      <span className="relative block aspect-video overflow-hidden bg-surface">
        <img
          src={assetUrl(breakdown.poster)}
          alt=""
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <LoopVideo src={assetUrl(breakdown.loop)} />
        <span
          aria-hidden="true"
          className="absolute bottom-3 left-3 flex h-11 w-11 items-center justify-center rounded-full bg-canvas/80 text-ink transition-colors group-hover:bg-ink group-hover:text-canvas"
        >
          <Play className="ml-0.5 h-4 w-4 fill-current" />
        </span>
      </span>
      {title && <span className="mt-3 block font-medium text-ink">{title}</span>}
      <span className={`block text-body ${title ? 'mt-0.5' : 'mt-3'}`}>
        {breakdown.note[locale]}
      </span>
    </button>
  );
}
