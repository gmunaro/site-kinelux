import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Locale, PackshotItem } from '../types';
import { getCopy } from '../data/i18n';
import { PACKSHOTS } from '../data/kinelux';
import { assetUrl } from '../lib/assets';
import { useFocusTrap } from '../lib/useFocusTrap';
import { DepthStill } from './DepthStill';

interface PackshotStripProps {
  locale: Locale;
  onOpen?: (packshotId: string) => void;
}

/** Horizontal strip of 3D stills that runs off the right edge; each one opens full size. */
export function PackshotStrip({ locale, onOpen }: PackshotStripProps) {
  const copy = getCopy(locale);
  const stripRef = useRef<HTMLUListElement>(null);
  const lightboxRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<PackshotItem | null>(null);

  useFocusTrap(lightboxRef, Boolean(active), () => setActive(null));

  const scroll = (direction: -1 | 1) => {
    const strip = stripRef.current;
    strip?.scrollBy({ left: direction * strip.clientWidth * 0.7 });
  };

  return (
    <section className="section overflow-hidden">
      <div className="shell flex items-end justify-between gap-6">
        <div>
          <h2 className="display display-lg">{copy.breakdown.packshotsTitle}</h2>
          <p className="lead mt-3">{copy.breakdown.packshotsSubtitle}</p>
        </div>
        <div className="hidden gap-1 sm:flex">
          <button
            type="button"
            onClick={() => scroll(-1)}
            aria-label={copy.breakdown.previous}
            className="inline-flex h-12 w-12 cursor-pointer items-center justify-center text-ink/80 hover:text-ink"
          >
            <ChevronLeft className="h-7 w-7" />
          </button>
          <button
            type="button"
            onClick={() => scroll(1)}
            aria-label={copy.breakdown.next}
            className="inline-flex h-12 w-12 cursor-pointer items-center justify-center text-ink/80 hover:text-ink"
          >
            <ChevronRight className="h-7 w-7" />
          </button>
        </div>
      </div>

      <ul
        ref={stripRef}
        className="no-scrollbar mt-8 flex snap-x gap-3 overflow-x-auto scroll-smooth sm:gap-5"
        style={{
          paddingInline: 'max(var(--gutter), calc((100vw - 1760px) / 2 + var(--gutter)))',
          scrollPaddingInline: 'max(var(--gutter), calc((100vw - 1760px) / 2 + var(--gutter)))',
        }}
      >
        {PACKSHOTS.map((shot) => (
          <li key={shot.id} className="w-[80vw] shrink-0 snap-start sm:w-[54vw] lg:w-[38vw] 2xl:w-[640px]">
            <button
              type="button"
              onClick={() => {
                setActive(shot);
                onOpen?.(shot.id);
              }}
              aria-label={`${copy.breakdown.enlarge}: ${shot.title[locale]}`}
              className="block w-full cursor-zoom-in text-left focus-visible:outline-offset-[-3px]"
            >
              <span className="relative block aspect-[2.35/1] overflow-hidden bg-surface">
                <img
                  src={assetUrl(shot.image)}
                  alt=""
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <DepthStill id={shot.id} image={shot.image} />
              </span>
              <span className="mt-3 block text-body">{shot.title[locale]}</span>
            </button>
          </li>
        ))}
      </ul>

      <AnimatePresence>
        {active && (
          <motion.div
            ref={lightboxRef}
            role="dialog"
            aria-modal="true"
            aria-label={active.title[locale]}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setActive(null)}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-canvas/95 p-4 sm:p-10"
          >
            <button
              type="button"
              onClick={() => setActive(null)}
              aria-label={copy.breakdown.close}
              className="absolute right-3 flex h-12 w-12 cursor-pointer items-center justify-center text-ink"
              style={{ top: 'calc(0.75rem + var(--safe-top))' }}
            >
              <X className="h-6 w-6" />
            </button>
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full"
              style={{ aspectRatio: active.ratio, maxWidth: `min(1800px, calc(80svh * ${active.ratio}))` }}
            >
              <img
                src={assetUrl(active.image)}
                alt={active.title[locale]}
                className="absolute inset-0 h-full w-full object-contain"
              />
              <DepthStill id={active.id} image={active.image} />
            </div>
            <p className="mt-4 text-ink">{active.title[locale]}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
