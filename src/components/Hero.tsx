import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUpRight, Play, Sparkles } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { Locale } from '../types';
import { getCopy } from '../data/i18n';
import { HERO_HIGHLIGHTS, SHOWREEL } from '../data/kinelux';
import { assetUrl } from '../lib/assets';

interface HeroProps {
  locale: Locale;
  onPlayShowreel: (vimeoId?: string, title?: string) => void;
  onOpenBriefing: () => void;
  onScrollToWork: () => void;
}

export function Hero({
  locale,
  onPlayShowreel,
  onOpenBriefing,
  onScrollToWork,
}: HeroProps) {
  const copy = getCopy(locale);
  const reducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [allowAmbientVideo, setAllowAmbientVideo] = useState(false);
  const [iframeLoaded, setIframeLoaded] = useState(false);

  const activeSlide = HERO_HIGHLIGHTS[activeIndex] ?? HERO_HIGHLIGHTS[0];

  useEffect(() => {
    if (reducedMotion) {
      setAllowAmbientVideo(false);
      return;
    }
    const mq = window.matchMedia('(min-width: 768px) and (hover: hover)');
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const update = () => {
      setAllowAmbientVideo(mq.matches && !connection?.saveData);
    };
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [reducedMotion]);

  const handleSlideChange = (index: number) => {
    if (index === activeIndex) return;
    setIframeLoaded(false);
    setActiveIndex(index);
  };

  return (
    <section
      id="top"
      className="relative flex min-h-[100svh] w-full flex-col justify-end overflow-hidden bg-[#070709]"
      style={{
        paddingTop: 'calc(5rem + var(--safe-top))',
        paddingBottom: 'calc(1.75rem + var(--safe-bottom))',
      }}
    >
      {/* Background media layer: instant local HD poster + progressive Vimeo ambient reel on desktop */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.img
            key={activeSlide.id}
            src={assetUrl(activeSlide.thumbnail)}
            alt={activeSlide.title}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.7 }}
            className="animate-slow-drift h-full w-full object-cover object-center"
            fetchPriority="high"
          />
        </AnimatePresence>

        {allowAmbientVideo && (
          <div
            className={`absolute inset-0 transition-opacity duration-1000 ${
              iframeLoaded ? 'opacity-90' : 'opacity-0'
            }`}
          >
            <iframe
              key={activeSlide.vimeoId}
              src={`https://player.vimeo.com/video/${activeSlide.vimeoId}?background=1&autoplay=1&loop=1&muted=1&quality=720p&dnt=1`}
              title={`Ambient preview ${activeSlide.title}`}
              allow="autoplay; fullscreen; picture-in-picture"
              referrerPolicy="strict-origin-when-cross-origin"
              onLoad={() => setIframeLoaded(true)}
              className="absolute left-1/2 top-1/2 h-[56.25vw] min-h-full w-[177.78svh] min-w-full -translate-x-1/2 -translate-y-1/2 border-0"
            />
          </div>
        )}

        {/* Cinematic dark scrims for guaranteed WCAG AA contrast across every frame */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#070709] via-[#070709]/58 to-[#070709]/35" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#070709]/88 via-[#070709]/35 to-transparent" />
        <div className="film-grain absolute inset-0" />
      </div>

      {/* Main editorial foreground */}
      <div className="relative z-10 mx-auto flex w-full max-w-[1600px] flex-1 flex-col justify-end px-4 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 items-end gap-8 pb-4 lg:grid-cols-12 lg:gap-10 lg:pb-8">
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-8"
          >
            <div className="mb-4 inline-flex items-center gap-2 rounded-[2px] border border-white/15 bg-[#070709]/70 px-3 py-1.5 backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-[#F7A828]" />
              <span className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#F5F3EE]">
                {copy.hero.eyebrow}
              </span>
            </div>

            <h1 className="font-display text-[clamp(3rem,9.2vw,7.4rem)] font-semibold uppercase leading-[0.92] tracking-[-0.015em] text-[#F5F3EE]">
              <span className="block">{copy.hero.headlineLine1}</span>
              <span className="block text-[#F5F3EE]/92">{copy.hero.headlineLine2}</span>
            </h1>

            <p className="mt-5 max-w-2xl text-[clamp(0.98rem,1.4vw,1.18rem)] leading-relaxed text-[#D2CFC7]">
              {copy.hero.subheadline}
            </p>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={() => onPlayShowreel(SHOWREEL.id, SHOWREEL.title)}
                className="group inline-flex min-h-[52px] cursor-pointer items-center justify-center gap-3 rounded-[2px] bg-[#F7A828] px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#070709] transition-colors hover:bg-[#ffba47] sm:w-auto"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#070709] text-[#F7A828] transition-transform group-hover:scale-105">
                  <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                </span>
                <span>{copy.hero.watchReel}</span>
                <span className="border-l border-[#070709]/25 pl-2.5 font-mono text-[11px]">
                  {copy.hero.reelDuration}
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenBriefing}
                className="inline-flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-[2px] border border-white/25 bg-[#0F1014]/75 px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#F5F3EE] backdrop-blur-sm transition-colors hover:border-[#F7A828] hover:text-[#F7A828] sm:w-auto"
              >
                <span>{copy.hero.startProject}</span>
                <ArrowUpRight className="h-4 w-4" />
              </button>
            </div>
          </motion.div>

          {/* Right column: reel strip selector to switch Hero showcase film */}
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col gap-3 lg:col-span-4 lg:items-end"
          >
            <div className="w-full max-w-md rounded-[2px] border border-white/12 bg-[#070709]/78 p-3 backdrop-blur-md">
              <div className="mb-2.5 flex items-center justify-between gap-2 px-1">
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[#B8B5AD]">
                  <Sparkles className="h-3 w-3 text-[#F7A828]" />
                  <span>NOW PLAYING</span>
                </span>
                <button
                  type="button"
                  onClick={() => onPlayShowreel(activeSlide.vimeoId, activeSlide.title)}
                  className="cursor-pointer font-mono text-[10px] uppercase tracking-[0.14em] text-[#F7A828] hover:underline"
                >
                  {activeSlide.duration} · FULLSCREEN
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {HERO_HIGHLIGHTS.map((slide, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      onClick={() => handleSlideChange(idx)}
                      aria-pressed={isActive}
                      className={`group relative cursor-pointer overflow-hidden rounded-[2px] border text-left transition-all ${
                        isActive
                          ? 'border-[#F7A828] ring-1 ring-[#F7A828]/40'
                          : 'border-white/12 opacity-75 hover:opacity-100'
                      }`}
                    >
                      <div className="aspect-video w-full overflow-hidden bg-[#0F1014]">
                        <img
                          src={assetUrl(slide.thumbnail)}
                          alt={slide.title}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="bg-[#0F1014]/95 px-1.5 py-1.5">
                        <p className="truncate font-mono text-[9px] uppercase tracking-[0.1em] text-[#F5F3EE]">
                          {slide.title}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={onScrollToWork}
              className="hidden cursor-pointer items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#B8B5AD] transition-colors hover:text-[#F5F3EE] lg:inline-flex"
            >
              <span>{copy.hero.scrollCue}</span>
              <ArrowDown className="h-3.5 w-3.5 text-[#F7A828]" />
            </button>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
