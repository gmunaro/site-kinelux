import { useEffect } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Locale, VideoSource } from '../types';
import { getCopy } from '../data/i18n';

export interface ActiveVideoModal {
  title: string;
  subtitle?: string;
  video: VideoSource;
  aspectRatio?: '16/9' | '2.35/1' | '4/3';
}

interface VideoLightboxProps {
  modal: ActiveVideoModal | null;
  locale: Locale;
  onClose: () => void;
}

export function VideoLightbox({ modal, locale, onClose }: VideoLightboxProps) {
  const copy = getCopy(locale);

  useEffect(() => {
    if (!modal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [modal, onClose]);

  const externalUrl =
    modal?.video.kind === 'vimeo'
      ? `https://vimeo.com/${modal.video.id}`
      : modal?.video.kind === 'youtube'
        ? `https://www.youtube.com/watch?v=${modal.video.id}`
        : null;

  const embedUrl =
    modal?.video.kind === 'vimeo'
      ? `https://player.vimeo.com/video/${modal.video.id}?autoplay=1&title=0&byline=0&portrait=0&dnt=1`
      : modal?.video.kind === 'youtube'
        ? `https://www.youtube.com/embed/${modal.video.id}?autoplay=1&rel=0`
        : null;

  return (
    <AnimatePresence>
      {modal && embedUrl && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={modal.title}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#070709]/95 p-3 backdrop-blur-md sm:p-6 lg:p-10"
          style={{
            paddingTop: 'calc(1rem + var(--safe-top))',
            paddingBottom: 'calc(1rem + var(--safe-bottom))',
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="flex w-full max-w-6xl flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                {modal.subtitle && (
                  <p className="truncate font-mono text-[11px] uppercase tracking-[0.14em] text-[#F7A828]">
                    {modal.subtitle}
                  </p>
                )}
                <h2 className="truncate font-display text-2xl font-semibold uppercase tracking-tight text-[#F5F3EE] sm:text-3xl">
                  {modal.title}
                </h2>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {externalUrl && (
                  <a
                    href={externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hidden min-h-[42px] items-center gap-1.5 rounded-[2px] border border-white/15 bg-[#0F1014] px-3 py-2 font-mono text-[11px] uppercase tracking-[0.12em] text-[#B8B5AD] transition-colors hover:border-white/35 hover:text-[#F5F3EE] sm:inline-flex"
                  >
                    <span>
                      {modal.video.kind === 'vimeo'
                        ? copy.work.openOnVimeo
                        : copy.work.openOnYoutube}
                    </span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={copy.briefing.close}
                  className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-[2px] border border-white/20 bg-[#0F1014] text-[#F5F3EE] transition-colors hover:border-[#F7A828] hover:text-[#F7A828]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div
              className="relative w-full overflow-hidden rounded-[2px] border border-white/15 bg-black shadow-2xl"
              style={{
                aspectRatio: modal.aspectRatio === '2.35/1' ? '2.35 / 1' : '16 / 9',
                maxHeight: '78svh',
              }}
            >
              <iframe
                src={embedUrl}
                title={modal.title}
                allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                className="h-full w-full border-0"
              />
            </div>

            {externalUrl && (
              <div className="flex justify-end sm:hidden">
                <a
                  href={externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[#B8B5AD]"
                >
                  <span>
                    {modal.video.kind === 'vimeo'
                      ? copy.work.openOnVimeo
                      : copy.work.openOnYoutube}
                  </span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
